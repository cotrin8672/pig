/** @jsxImportSource @solidjs/web */
import { JSX } from "@solidjs/web";
import { useTranslationDictionary } from "./i18n";
import { ArrowLeft } from "./lucide";
import { navigate } from "./navigation";
import "./content-page.css";
export function ContentPage(_props: {
  title: string;
  description?: JSX.Element;
  actions?: JSX.Element;
  class: string;
  children: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  return (
    <div class={`content-page ${_props.class}`}>
      <div class="content-page-shell">
        <header class="content-page-header">
          <button
            class="back-button"
            type="button"
            onClick={() => navigate("chat")}
          >
            <ArrowLeft size={14} aria-hidden="true" />{" "}
            {translationDictionary()["Back to chat"]}
          </button>
          {_props.actions ? (
            <div class="content-page-title-row">
              <h1>{_props.title}</h1>
              <div class="content-page-actions">{_props.actions}</div>
            </div>
          ) : (
            <h1>{_props.title}</h1>
          )}
          {_props.description && (
            <p class="muted page-description">{_props.description}</p>
          )}
        </header>
        {_props.children}
      </div>
    </div>
  );
}
