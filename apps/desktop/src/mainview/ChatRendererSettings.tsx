/** @jsxImportSource @solidjs/web */

import { createSignal } from "solid-js";
import { reloadChatRenderers } from "./chat-renderer-client";
import { rendererSnapshot, subscribeRenderers } from "./chat-renderer-registry";
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import { useTranslationDictionary } from "./i18n";
import { SettingsCard } from "./patterns/SettingsCard";
import { SettingsRow } from "./patterns/SettingsRow";
import { rpc } from "./rpc";
export function ChatRendererSettings() {
  const translationDictionary = useTranslationDictionary();
  const state = createExternal(subscribeRenderers, rendererSnapshot);
  const [busy, setBusy] = createSignal(false);
  return (
    <SettingsCard
      aria-label={attributeValue(translationDictionary()["Chat renderers"])}
    >
      <SettingsRow
        setting="chat-renderers"
        label={
          <>
            <strong>{translationDictionary()["Chat renderers"]}</strong>
            <p class="muted">
              {
                translationDictionary()[
                  "Load trusted local TSX components. Changes only affect chat display."
                ]
              }
            </p>
            <code>{state().file || "~/.config/pig/chat-renderers.tsx"}</code>
          </>
        }
      >
        <button
          type="button"
          disabled={busy()}
          onClick={async () => {
            setBusy(true);
            try {
              await reloadChatRenderers(() =>
                rpc.request.getChatRendererBundle(),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {translationDictionary()["Reload chat renderers"]}
        </button>
      </SettingsRow>
      {state().error && (
        <p class="error" role="alert">
          {state().error}
        </p>
      )}
      {state().diagnostics.length > 0 && (
        <details>
          <summary>
            {
              translationDictionary()[
                "Renderer errors (built-in display retained)"
              ]
            }
          </summary>
          <pre>{state().diagnostics.join("\n")}</pre>
        </details>
      )}
      <p class="muted">
        {
          translationDictionary()[
            "Arbitrary React code is not sandboxed. Only load components you trust."
          ]
        }
      </p>
    </SettingsCard>
  );
}
