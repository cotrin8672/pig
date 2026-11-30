import type { JSX } from "@solidjs/web";
import { createJSXDecorator, type Preview } from "storybook-solidjs-vite";
import { createThemeTokens } from "../src/mainview/dynamic-theme";
import { StoryTurn } from "../src/stories/StoryTurn";
import "katex/dist/katex.min.css";
import "../src/stories/glass-stage.css";
import "../src/mainview/styles.css";

/**
 * Every story runs inside the real window shell over a wallpaper, so glass and
 * translucent surfaces are judged against the acrylic they ship on.
 */
function GlassStage(properties: {
  children: JSX.Element;
  windowPreview?: boolean;
  appPreview?: boolean;
  themeColor?: string;
  neutralWallpaper?: boolean;
}) {
  return (
    <div
      class="glass-stage"
      data-neutral-wallpaper={properties.neutralWallpaper ? "true" : undefined}
      style={
        properties.themeColor
          ? createThemeTokens(properties.themeColor)
          : undefined
      }
    >
      <div class="glass-wallpaper" aria-hidden="true" />
      {properties.appPreview ? (
        properties.children
      ) : (
        <div class="app-shell glass-shell" style={{ "--window-opacity": 0.78 }}>
          {properties.windowPreview ? (
            properties.children
          ) : (
            <div class="glass-scroll">
              <div class="transcript">{properties.children}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default {
  parameters: {
    layout: "fullscreen",
    options: {
      storySort: {
        order: [
          "Design System",
          [
            "Screens",
            "Domain",
            [
              "Sidebar",
              ["Default", "*"],
              "ChatScreen",
              ["Default", "Running", "*"],
              "ComposerUI",
              ["Default", "Running", "*"],
            ],
            "Patterns",
            "Primitives",
            "Foundations",
          ],
          "ChatRenderer",
          "*",
        ],
      },
    },
  },
  decorators: [
    createJSXDecorator((Story, { parameters }) => (
      <GlassStage
        windowPreview={parameters.windowPreview}
        appPreview={parameters.appPreview}
        themeColor={parameters.themeColor}
        neutralWallpaper={parameters.neutralWallpaper}
      >
        {parameters.gallery ||
        parameters.windowPreview ||
        parameters.appPreview ? (
          <Story />
        ) : (
          <StoryTurn>
            <Story />
          </StoryTurn>
        )}
      </GlassStage>
    )),
  ],
} satisfies Preview;
