import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Check, ChevronDown } from "./lucide";
import { usePicker } from "./Picker";
import { SearchField } from "./primitives/SearchField";
export function FontPicker(_props: {
  label: string;
  value: string;
  fonts: string[];
  onChange: (family: string) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const { ref, element, close } = usePicker();
  const id = createUniqueId();
  const search = {
    current: null,
  } as {
    current: HTMLInputElement | null;
  };
  const list = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const [query, setQuery] = createSignal("");
  const [active, setActive] = createSignal(0);
  const [open, setOpen] = createSignal(false);
  const options = createMemo(() =>
    ["", ..._props.fonts].filter((family) =>
      (family || translationDictionary()["System default"])
        .toLocaleLowerCase()
        .includes(query().trim().toLocaleLowerCase()),
    ),
  );
  createEffect(
    createMemo(() => [open(), active()], {
      equals: shallow,
    }),
    () => {
      const _current = open(),
        _current2 = active();
      if (_current)
        list.current?.children[_current2]?.scrollIntoView({
          block: "nearest",
        });
    },
  );
  function select(family: string) {
    _props.onChange(family);
    close();
  }
  return (
    <details
      class="picker font-picker"
      ref={ref}
      onBlur={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          event.currentTarget.open = false;
      }}
      onToggle={() => {
        const isOpen = !!element()?.open;
        setOpen(isOpen);
        if (isOpen) {
          setQuery("");
          setActive(Math.max(0, ["", ..._props.fonts].indexOf(_props.value)));
          search.current?.focus();
        }
      }}
    >
      <summary
        class="picker-trigger"
        aria-label={attributeValue(
          `${_props.label}: ${_props.value || translationDictionary()["System default"]}`,
        )}
      >
        <span>{_props.value || translationDictionary()["System default"]}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div class="picker-panel font-picker-panel">
        <SearchField
          variant="inline"
          class="font-picker-search"
          ref={(_element) => (search.current = _element)}
          type="search"
          role="combobox"
          aria-label={attributeValue(
            `${_props.label}: ${translationDictionary()["Search fonts"]}`,
          )}
          placeholder={translationDictionary()["Search fonts"]}
          aria-expanded={attributeValue(open())}
          aria-controls={attributeValue(id)}
          aria-autocomplete="list"
          aria-activedescendant={attributeValue(
            options()[active()] !== undefined ? `${id}-${active()}` : undefined,
          )}
          value={query()}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.isComposing || event.keyCode === 229) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              event.stopPropagation();
              const direction = event.key === "ArrowDown" ? 1 : -1;
              setActive((index) =>
                Math.max(0, Math.min(options().length - 1, index + direction)),
              );
            } else if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              if (options()[active()] !== undefined)
                select(options()[active()]);
            }
          }}
        />
        <div
          id={id}
          ref={(_element2) => (list.current = _element2)}
          role="listbox"
          aria-label={attributeValue(_props.label)}
          class="font-picker-list"
        >
          {
            <For each={options()} keyed={(family) => family}>
              {(_item, _index) => (
                <button
                  id={`${id}-${_index()}`}
                  type="button"
                  role="option"
                  tabindex={-1}
                  aria-selected={attributeValue(_item() === _props.value)}
                  data-active={attributeValue(_index() === active())}
                  onClick={() => select(_item())}
                >
                  <span>
                    {_item() || translationDictionary()["System default"]}
                  </span>
                  {_item() === _props.value && (
                    <Check size={14} aria-hidden="true" />
                  )}
                </button>
              )}
            </For>
          }
        </div>
        {options().length === 0 && (
          <p class="settings-empty" role="status">
            {translationDictionary()["No matching fonts"]}
          </p>
        )}
      </div>
    </details>
  );
}
