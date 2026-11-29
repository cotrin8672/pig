import { render as renderSolid } from "@solidjs/web";
import {
  createComponent,
  createEffect,
  createStore,
  Errored,
  flush,
  Loading,
} from "solid-js";
import type {
  ArgsStoryFn,
  DecoratorApplicator,
  RenderToCanvas,
  Args as StoryArguments,
  Globals as StoryGlobals,
} from "storybook/internal/types";
import { defaultDecorateStory } from "storybook/preview-api";
import type { SolidRenderer } from "./types";

type CanvasRenderContext = Parameters<RenderToCanvas<SolidRenderer>>[0];
type MountedCanvas = {
  renderContext: CanvasRenderContext;
  failed: boolean;
  synchronize: (context: CanvasRenderContext) => void;
  dispose: () => void;
};
const mountedCanvases = new WeakMap<HTMLElement, MountedCanvas>();
const asError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

export const parameters = { renderer: "solid2" };
export const applyDecorators: DecoratorApplicator<SolidRenderer> =
  defaultDecorateStory;
export const render: ArgsStoryFn<SolidRenderer> = (
  storyArguments,
  storyContext,
) => {
  const StoryComponent = storyContext.component;
  if (!StoryComponent)
    throw new Error(`Story ${storyContext.id} needs a component or render`);
  return createComponent(StoryComponent, storyArguments);
};

function mountCanvas(
  renderContext: CanvasRenderContext,
  canvasElement: HTMLElement,
): MountedCanvas {
  const mounted: MountedCanvas = {
    renderContext,
    failed: false,
    synchronize: () => {},
    dispose: () => {},
  };
  mounted.dispose = renderSolid(() => {
    const initialContext = renderContext.storyContext;
    const [storyArguments, setStoryArguments] = createStore<StoryArguments>({
      ...initialContext.args,
    });
    const [storyGlobals, setStoryGlobals] = createStore<StoryGlobals>({
      ...initialContext.globals,
    });
    const storyContext = {
      ...initialContext,
      args: storyArguments,
      globals: storyGlobals,
    };
    storyContext.context = storyContext;
    mounted.synchronize = (nextContext) => {
      mounted.renderContext = nextContext;
      Object.assign(storyContext, nextContext.storyContext, {
        args: storyArguments,
        globals: storyGlobals,
      });
      storyContext.context = storyContext;
      setStoryArguments(() => ({ ...nextContext.storyContext.args }));
      setStoryGlobals(() => ({ ...nextContext.storyContext.globals }));
    };
    const Story = () => renderContext.unboundStoryFn(storyContext);
    return (
      <Errored
        fallback={(error) => {
          createEffect(error, (failure) => {
            mounted.failed = true;
            mounted.renderContext.showException(asError(failure));
            return () => {
              mounted.failed = false;
            };
          });
          return null;
        }}
      >
        <Loading fallback={null}>
          <Story />
        </Loading>
      </Errored>
    );
  }, canvasElement);
  return mounted;
}

export const renderToCanvas: RenderToCanvas<SolidRenderer> = (
  renderContext,
  canvasElement,
) => {
  let mounted = mountedCanvases.get(canvasElement);
  try {
    if (
      mounted &&
      (renderContext.forceRemount ||
        mounted.renderContext.storyContext.id !==
          renderContext.storyContext.id ||
        mounted.renderContext.unboundStoryFn !== renderContext.unboundStoryFn ||
        mounted.renderContext.storyContext.originalStoryFn !==
          renderContext.storyContext.originalStoryFn)
    ) {
      mountedCanvases.delete(canvasElement);
      mounted.dispose();
      mounted = undefined;
    }
    if (mounted) mounted.synchronize(renderContext);
    else {
      mounted = mountCanvas(renderContext, canvasElement);
      mountedCanvases.set(canvasElement, mounted);
    }
    flush();
    if (!mounted.failed) renderContext.showMain();
  } catch (error) {
    renderContext.showException(asError(error));
    throw error;
  }
  const currentMount = mounted;
  return () => {
    if (mountedCanvases.get(canvasElement) !== currentMount) return;
    mountedCanvases.delete(canvasElement);
    currentMount.dispose();
  };
};
