import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  Show,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { isFileLink, isLocalImageLink } from "../shared/file-links";
import { ImageGallery } from "./ImageGallery";
import { useTranslationDictionary } from "./i18n";
import { rpc } from "./rpc";

export const MarkdownCwd = createContext<Accessor<string | undefined>>(
  () => undefined,
);
export const MarkdownImageOrigin = createContext<
  Accessor<{ host: string; view: string } | undefined>
>(() => undefined);
let remoteImages = Promise.resolve();

export function MarkdownImage(props: { src?: string; alt?: string }) {
  const origin = useContext(MarkdownImageOrigin);
  const cwd = useContext(MarkdownCwd);
  const dictionary = useTranslationDictionary();
  const request = createMemo(
    () => {
      const value = origin();
      return {
        href: props.src ?? "",
        cwd: value ? undefined : cwd(),
        host: value?.host,
        view: value?.view,
      };
    },
    { equals: shallow },
  );
  const [result, setResult] = createSignal<{
    request: ReturnType<typeof request>;
    src: string | null;
  }>();
  let placeholder: HTMLSpanElement | undefined;
  createEffect(request, (input) => {
    if (!isLocalImageLink(input.href)) return;
    let active = true;
    let observer: IntersectionObserver | undefined;
    const finish = (value: unknown) => {
      if (active)
        setResult({
          request: input,
          src:
            typeof value === "string" &&
            /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(
              value,
            )
              ? value
              : null,
        });
    };
    if (input.host && input.view) {
      const { host, view, href } = input;
      // Leave host capacity available for polling and sends.
      const preview = remoteImages.then(() =>
        active
          ? rpc.request.remoteWorkspace({
              id: host,
              query: { op: "image", view, href },
            })
          : null,
      );
      remoteImages = preview.then(
        () => {},
        () => {},
      );
      void preview.then(finish, () => finish(null));
    } else if (input.cwd !== undefined && placeholder) {
      const { href, cwd } = input;
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting || !active) return;
          observer?.disconnect();
          void rpc.request
            .projectImagePreview({ href, cwd })
            .then(finish, () => finish(null));
        },
        { rootMargin: "400px" },
      );
      observer.observe(placeholder);
    }
    return () => {
      active = false;
      observer?.disconnect();
    };
  });
  const source = createMemo(() =>
    isFileLink(request().href)
      ? result()?.request === request()
        ? result()?.src
        : undefined
      : request().href,
  );
  return (
    <Show
      when={source()}
      fallback={
        request().href && (
          <span
            ref={(element) => {
              placeholder = element;
            }}
          >
            {request().host && result()?.request === request() && !result()?.src
              ? dictionary()["Could not read image."]
              : props.alt || dictionary().Image}
          </span>
        )
      }
    >
      {(src) => <ImageGallery sources={[src()]} alt={props.alt} />}
    </Show>
  );
}
