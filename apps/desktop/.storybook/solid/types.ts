import type { JSX } from "@solidjs/web";
import type { StorybookConfigVite } from "@storybook/builder-vite";
import type {
  ArgsFromMeta,
  ArgsStoryFn,
  ComponentAnnotations,
  StorybookConfig as CoreStorybookConfig,
  ProjectAnnotations,
  StoryAnnotations,
  Args as StoryArguments,
  WebRenderer,
} from "storybook/internal/types";

export interface SolidRenderer extends WebRenderer {
  component: (properties: this["T"]) => JSX.Element;
  storyResult: JSX.Element;
}
type NativeComponent = (properties: never) => JSX.Element;
type ComponentProperties<Value> = Value extends (
  properties: infer Properties,
) => JSX.Element
  ? Properties
  : Value;
type OptionalProperties<Value, Keys extends keyof Value> = Omit<Value, Keys> &
  Partial<Pick<Value, Keys>>;
type MetadataArguments<Metadata> = (Metadata extends {
  component: infer Component;
}
  ? ComponentProperties<Component>
  : unknown) &
  ArgsFromMeta<SolidRenderer, Metadata>;

export type Meta<Value = StoryArguments> = ComponentAnnotations<
  SolidRenderer,
  ComponentProperties<Value>
>;
export type StoryObj<Value = StoryArguments> = [Value] extends [
  {
    render?: ArgsStoryFn<SolidRenderer, never>;
    component?: NativeComponent;
    args?: infer DefaultArguments;
  },
]
  ? StoryAnnotations<
      SolidRenderer,
      MetadataArguments<Value>,
      OptionalProperties<
        MetadataArguments<Value>,
        Extract<keyof MetadataArguments<Value>, keyof DefaultArguments>
      >
    >
  : Value extends NativeComponent
    ? StoryAnnotations<SolidRenderer, ComponentProperties<Value>>
    : StoryAnnotations<SolidRenderer, Value>;
export type Preview = ProjectAnnotations<SolidRenderer>;
export type StorybookConfig = CoreStorybookConfig & StorybookConfigVite;
