import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onCleanup,
  Switch,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { WIDGET_MAX_BYTES, type WidgetBlock } from "../shared/widget";
import {
  InteractiveWidgetFrame,
  type McpWidgetData,
} from "./InteractiveWidgetFrame";
import { useTranslationDictionary } from "./i18n";
import {
  measureFrame,
  SIZE_MESSAGE,
  tauriWidgets,
  widgetDocument,
  widgetIsolation,
  widgetSandbox,
  widgetScriptPolicy,
  widgetTheme,
} from "./widget-frame";

export const MAX_LIVE_WIDGETS = 8;
const DEFAULT_HEIGHT = 240,
  STREAM_INTERVAL = 250,
  MAX_HEIGHTS = 256;
const heights = new Map<string, number>(),
  live = new Set<object>(),
  waiting = new Set<() => void>();
function acquire(owner: object) {
  if (live.size >= MAX_LIVE_WIDGETS && !live.has(owner)) return false;
  live.add(owner);
  return true;
}
function release(owner: object) {
  if (!live.delete(owner)) return;
  for (const wake of waiting) wake();
}
function useWidgetScripts(allowed: Accessor<boolean>) {
  const [scripts, setScripts] = createSignal(false);
  const enabled = createMemo(() => allowed() && widgetScriptPolicy.requested);
  createEffect(enabled, (permitted) => {
    setScripts(false);
    if (!permitted) return;
    let alive = true;
    void widgetIsolation().then(
      (isolated) => {
        if (alive) setScripts(isolated);
      },
      () => {
        if (alive) setScripts(false);
      },
    );
    return () => {
      alive = false;
    };
  });
  return createMemo(() => enabled() && scripts());
}
function useThrottled<T>(value: Accessor<T>, active: Accessor<boolean>) {
  const [shown, setShown] = createSignal<{ value: T }>();
  let initialized = false,
    latest: T,
    timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    createMemo(() => [value(), active()] as const, { equals: shallow }),
    ([next, streaming]) => {
      latest = next;
      if (!initialized || !streaming) {
        initialized = true;
        setShown({ value: next });
      }
      if (!streaming) {
        clearTimeout(timer);
        timer = undefined;
        return;
      }
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        setShown({ value: latest });
      }, STREAM_INTERVAL);
    },
  );
  // Resetting the timer on each value would debounce instead of throttle.
  onCleanup(() => clearTimeout(timer));
  return createMemo(() => {
    const current = shown();
    return active() && current ? current.value : value();
  });
}
function useLiveSlot(target: Accessor<HTMLElement | null>) {
  const [mounted, setMounted] = createSignal(false);
  createEffect(target, (element) => {
    setMounted(false);
    if (!element) return;
    const owner = {};
    let near = false,
      alive = true;
    const update = () => {
      if (!alive) return;
      const ok = near && acquire(owner);
      if (!near) release(owner);
      setMounted(ok);
    };
    waiting.add(update);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          near = entry.isIntersecting;
          update();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    return () => {
      alive = false;
      observer.disconnect();
      waiting.delete(update);
      release(owner);
    };
  });
  return mounted;
}
export function WidgetFrame(props: {
  block: WidgetBlock;
  streaming?: boolean;
  /** Lazy source, acquired only while this frame owns a visible slot. */
  load?: (
    interactive: boolean,
  ) => Promise<{ html: string; interactive?: true } | undefined>;
  mcp?: McpWidgetData;
}) {
  const translationDictionary = useTranslationDictionary(),
    [box, setBox] = createSignal<HTMLDivElement | null>(null);
  let frame: HTMLIFrameElement | undefined;
  const mounted = useLiveSlot(box),
    [failedShell, setFailedShell] = createSignal(false);
  const interactive = createMemo(() => tauriWidgets() && !failedShell());
  const scripts = useWidgetScripts(
    () => !interactive() && props.block.origin !== "mcp" && !props.load,
  );
  const throttled = useThrottled(
    () => props.block,
    () => props.streaming ?? false,
  );
  const [loaded, setLoaded] = createSignal<{
    id: string;
    loader: NonNullable<typeof props.load>;
    isolatedRequest: boolean;
    source?: string;
    interactive?: true;
    failed: boolean;
  }>();
  const [attempt, setAttempt] = createSignal(0);
  createEffect(
    createMemo(
      () =>
        [
          mounted(),
          props.load,
          props.block.id,
          attempt(),
          interactive(),
        ] as const,
      { equals: shallow },
    ),
    ([near, loader, id, , isolatedRequest]) => {
      setLoaded(undefined);
      if (!near || !loader) return;
      const controller = new AbortController();
      void Promise.resolve()
        .then(() => {
          controller.signal.throwIfAborted();
          return loader(isolatedRequest);
        })
        .then(
          (result) => {
            if (!controller.signal.aborted)
              setLoaded({
                id,
                loader,
                isolatedRequest,
                source: result?.html,
                interactive: result?.interactive,
                failed: result === undefined,
              });
          },
          () => {
            if (!controller.signal.aborted)
              setLoaded({ id, loader, isolatedRequest, failed: true });
          },
        );
      return () => controller.abort();
    },
  );
  const matchingLoaded = createMemo(() => {
    const value = loaded();
    return value &&
      value.id === props.block.id &&
      value.loader === props.load &&
      value.isolatedRequest === interactive()
      ? value
      : undefined;
  });
  const shown = createMemo(() =>
    props.load
      ? { ...throttled(), source: matchingLoaded()?.source ?? "" }
      : throttled(),
  );
  const available = createMemo(
    () => !props.load || matchingLoaded()?.source !== undefined,
  );
  const failed = createMemo(
    () => !!props.load && matchingLoaded()?.failed === true,
  );
  const preview = createMemo(() => props.block.origin === "mcp");
  const isolated = createMemo(
    () =>
      interactive() &&
      (props.load
        ? matchingLoaded()?.interactive === true
        : shown().interactive && !props.streaming),
  );
  const [height, setHeight] = createSignal(
    heights.get(props.block.id) ?? DEFAULT_HEIGHT,
  );
  const tooLarge = createMemo(
    () =>
      shown().source.length > WIDGET_MAX_BYTES ||
      new TextEncoder().encode(shown().source).length > WIDGET_MAX_BYTES,
  );
  const srcDoc = createMemo(() =>
    mounted() &&
    available() &&
    !tooLarge() &&
    (isolated() || !matchingLoaded()?.interactive)
      ? widgetDocument(shown(), {
          scripts: isolated() || scripts(),
          ...(isolated() && { isolated: true }),
          theme: widgetTheme(getComputedStyle(document.documentElement)),
        })
      : "",
  );
  function remember(value: number) {
    if (!Number.isFinite(value) || value <= 0 || preview()) return;
    heights.delete(shown().id);
    heights.set(shown().id, value);
    while (heights.size > MAX_HEIGHTS) {
      const oldest = heights.keys().next().value;
      if (oldest !== undefined) heights.delete(oldest);
    }
    setHeight(value);
  }
  createEffect(
    createMemo(() => mounted() && scripts()),
    (enabled) => {
      if (!enabled) return;
      const onMessage = (event: MessageEvent) => {
        if (
          event.source === frame?.contentWindow &&
          event.origin === "null" &&
          event.data?.type === SIZE_MESSAGE &&
          event.data.id === shown().id &&
          typeof event.data.height === "number" &&
          Number.isFinite(event.data.height)
        )
          remember(Math.min(event.data.height, 20_000));
      };
      addEventListener("message", onMessage);
      return () => removeEventListener("message", onMessage);
    },
  );
  const onLoad = (event: Event & { currentTarget: HTMLIFrameElement }) => {
    const element = event.currentTarget;
    if (!mounted() || isolated() || preview() || scripts() || element !== frame)
      return;
    const measured = measureFrame(element);
    if (measured !== undefined) remember(measured);
  };
  return (
    <div
      ref={setBox}
      class={`widget-frame${shown().width === "wide" ? " wide" : ""}${preview() ? " preview" : ""}`}
      style={tooLarge() || preview() ? undefined : { height: `${height()}px` }}
      data-widget-id={shown().id}
    >
      <Switch>
        <Match when={tooLarge()}>
          <p class="widget-frame-note">
            {translationDictionary().widgetTooLarge}
          </p>
        </Match>
        <Match when={mounted()}>
          <Switch
            fallback={
              <p class="widget-frame-note">
                {failed()
                  ? translationDictionary().mcpAppUnavailable
                  : translationDictionary()["Loading…"]}
                {failed() && (
                  <button
                    type="button"
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    {translationDictionary().Retry}
                  </button>
                )}
              </p>
            }
          >
            <Match when={isolated() && !!srcDoc()}>
              <For each={[shown().id]}>
                {() => (
                  <InteractiveWidgetFrame
                    html={srcDoc()}
                    label={shown().title ?? translationDictionary().Visualize}
                    onHeight={remember}
                    onUnavailable={() => setFailedShell(true)}
                    mcp={props.mcp}
                  />
                )}
              </For>
            </Match>
            <Match when={available() && !matchingLoaded()?.interactive}>
              <For each={[scripts() ? "scripts" : "static"]}>
                {(mode) => {
                  let ownedFrame: HTMLIFrameElement | undefined;
                  onCleanup(() => {
                    if (frame === ownedFrame) frame = undefined;
                  });
                  return (
                    // biome-ignore lint/a11y/useIframeTitle: Named via aria-label; native title tooltips are banned.
                    <iframe
                      ref={(element) => {
                        ownedFrame = element;
                        frame = element;
                      }}
                      aria-label={
                        shown().title ?? translationDictionary().Visualize
                      }
                      sandbox={widgetSandbox(mode === "scripts")}
                      srcdoc={
                        !isolated() && (mode === "scripts") === scripts()
                          ? srcDoc()
                          : ""
                      }
                      onLoad={onLoad}
                    />
                  );
                }}
              </For>
            </Match>
          </Switch>
        </Match>
      </Switch>
      {preview() &&
        failedShell() &&
        mounted() &&
        available() &&
        !tooLarge() &&
        !isolated() && (
          <span class="sr-only">{translationDictionary().mcpAppStatic}</span>
        )}
    </div>
  );
}
