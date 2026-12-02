import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import type { UIRequest } from "../shared/extension-ui";
import { useTranslationDictionary } from "./i18n";
import BookOpen from "@lucide/solid/icons/book-open";
import FileCode2 from "@lucide/solid/icons/file-code-corner";
import type { LucideIcon } from "@lucide/solid";
import MessageSquareText from "@lucide/solid/icons/message-square-text";
import Settings2 from "@lucide/solid/icons/settings-2";
import ShieldAlert from "@lucide/solid/icons/shield-exclamation-point";
import Sparkles from "@lucide/solid/icons/sparkles";
import { Button } from "./primitives/Button";
import { Switch } from "./primitives/Switch";

type Resource = Extract<
  UIRequest,
  { kind: "project-trust" }
>["resources"][number];
const kindIcons: Record<Resource["kind"], LucideIcon> = {
  code: FileCode2,
  settings: Settings2,
  instructions: BookOpen,
  skill: Sparkles,
  prompt: MessageSquareText,
};

/** Shows a resource relative to the project folder; other paths stay absolute. */
export function projectRelative(cwd: string, path: string) {
  const root = cwd.replace(/[\\/]+$/, "");
  const windows = /^[a-z]:[\\/]|^\\\\/i.test(root);
  const same = windows
    ? path.slice(0, root.length).toLowerCase() === root.toLowerCase()
    : path.startsWith(root);
  return same && /^[\\/]/.test(path.slice(root.length))
    ? path.slice(root.length + 1)
    : path;
}
export function projectName(cwd: string) {
  return cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? cwd;
}

/** Body of the project trust dialog: who asks, what runs, and the choices. */
export function ProjectTrustPrompt(_props: {
  cwd: string;
  resources: Resource[];
  remember: boolean;
  onRemember: (remember: boolean) => void;
  submitting: boolean;
  error?: JSX.Element;
  onCancel: () => void;
  onSafe: () => void;
  onAccept: () => void;
}) {
  const translationDictionary = useTranslationDictionary();
  return (
    <>
      <div class="trust-head">
        <span class="trust-badge" aria-hidden="true">
          <ShieldAlert size={18} />
        </span>
        <div class="trust-head-text">
          <h2>
            {translationDictionary().trustProjectTitle(projectName(_props.cwd))}
          </h2>
          <code>{_props.cwd}</code>
        </div>
      </div>
      <p class="trust-body">{translationDictionary().trustBody}</p>
      {_props.resources.length > 0 && (
        <ul
          class="trust-files"
          aria-label={translationDictionary().trustFiles(
            _props.resources.length,
          )}
        >
          <For
            each={_props.resources}
            keyed={(resource) => `${resource.kind}:${resource.path}`}
          >
            {(_item) => {
              const Icon = createMemo(() => kindIcons[_item().kind]);
              return (
                <li aria-description={_item().path}>
                  <Dynamic component={Icon()} size={14} aria-hidden="true" />
                  <code>{projectRelative(_props.cwd, _item().path)}</code>
                  <span class="trust-kind">
                    {translationDictionary().trustKind[_item().kind]}
                  </span>
                </li>
              );
            }}
          </For>
        </ul>
      )}
      {_props.error}
      <div class="dialog-actions trust-actions">
        <label class="trust-remember">
          <Switch
            checked={_props.remember}
            onChange={(event) => _props.onRemember(event.currentTarget.checked)}
          />
          {translationDictionary().trustRemember}
        </label>
        <button type="button" onClick={_props.onCancel}>
          {translationDictionary().cancel}
        </button>
        <Button disabled={_props.submitting} onClick={_props.onSafe}>
          {translationDictionary().trustOpenSafe}
        </Button>
        <Button
          variant="primary"
          disabled={_props.submitting}
          onClick={_props.onAccept}
        >
          {translationDictionary().trustAccept}
        </Button>
      </div>
    </>
  );
}
