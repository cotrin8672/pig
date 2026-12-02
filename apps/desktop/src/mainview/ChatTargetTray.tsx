import ChevronDown from "@lucide/solid/icons/chevron-down";
import Folder from "@lucide/solid/icons/folder";
import Laptop from "@lucide/solid/icons/laptop";
import MessageSquare from "@lucide/solid/icons/message-square";
import Plus from "@lucide/solid/icons/plus";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Show,
} from "solid-js";
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import { usePicker } from "./Picker";
import { PickerOption } from "./patterns/PickerOption";
import { SearchField } from "./primitives/SearchField";
import { RemoteFolderIcon, RemotePCIcon } from "./RemoteIcons";
import { usePathTooltip } from "./Tooltip";
import "./chat-target.css";

type TargetOption = {
  id: string;
  name: string;
  detail?: string;
  path?: string;
  icon: () => JSX.Element;
  disabled?: boolean;
};
type TargetGroup = { title?: string; options: readonly TargetOption[] };

/** One tray chip uses the shared picker and the model picker's result layout. */
function TargetPicker(props: {
  label: string;
  description?: string;
  trigger: JSX.Element;
  triggerPath?: string;
  groups: readonly TargetGroup[];
  value: string;
  onSelect: (id: string) => void;
  action?: { label: string; onClick: () => void };
  loading?: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const pathTip = usePathTooltip();
  const { ref, close, open, present, toggle } = usePicker();
  let resultsElement: HTMLDivElement | undefined,
    searchElement: HTMLInputElement | undefined;
  const listId = createUniqueId();
  const [query, setQuery] = createSignal("");
  const [activeIndex, setActiveIndex] = createSignal(0);
  createEffect(open, (isOpen) => {
    if (isOpen) searchElement?.focus();
  });
  const searchQuery = createMemo(() => query().trim().toLowerCase());
  const visibleGroups = createMemo(() =>
    (present() ? props.groups : [])
      .map((group) => ({
        ...group,
        options: group.options.filter((option) =>
          option.name.toLowerCase().includes(searchQuery()),
        ),
      }))
      .filter((group) => group.options.length),
  );
  const selectableOptions = createMemo(() =>
    visibleGroups()
      .flatMap((group) => group.options)
      .filter((option) => !option.disabled),
  );
  const optionPositions = createMemo(
    () => new Map(selectableOptions().map((option, index) => [option, index])),
  );
  function chooseOption(option?: TargetOption) {
    if (!option || option.disabled) return;
    props.onSelect(option.id);
    close();
  }
  return (
    <details
      ref={ref}
      class="picker chat-target-picker"
      data-closing={present() && !open() ? "" : undefined}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open;
        toggle();
        if (isOpen) {
          setQuery("");
          setActiveIndex(
            Math.max(
              0,
              props.groups
                .flatMap((group) => group.options)
                .filter((option) => !option.disabled)
                .findIndex((option) => option.id === props.value),
            ),
          );
        }
      }}
    >
      <summary
        class="picker-trigger"
        aria-label={props.label}
        aria-description={props.description}
        {...pathTip(() => props.triggerPath)}
      >
        {props.trigger}
        <ChevronDown size={12} class="picker-chevron" aria-hidden="true" />
      </summary>
      {present() && (
        <div class="picker-panel model-panel chat-target-panel" inert={!open()}>
          <SearchField
            variant="inline"
            class="model-search"
            ref={(element) => {
              searchElement = element;
            }}
            role="combobox"
            aria-expanded={attributeValue(open())}
            aria-controls={listId}
            aria-activedescendant={
              selectableOptions()[activeIndex()]
                ? `${listId}-${activeIndex()}`
                : undefined
            }
            aria-label={`${translationDictionary().Search}: ${props.label}`}
            placeholder={translationDictionary().Search}
            value={query()}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.isComposing || event.keyCode === 229) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1,
                  count = selectableOptions().length;
                const nextIndex =
                  (Math.max(activeIndex(), 0) + step + count) %
                  Math.max(1, count);
                setActiveIndex(nextIndex);
                resultsElement
                  ?.querySelectorAll('[role="option"]:not(:disabled)')
                  [nextIndex]?.scrollIntoView({ block: "nearest" });
              } else if (event.key === "Enter") {
                event.preventDefault();
                chooseOption(selectableOptions()[activeIndex()]);
              }
            }}
          />
          <div
            id={listId}
            ref={(element) => {
              resultsElement = element;
            }}
            class="model-results chat-target-results"
            role="listbox"
            aria-label={props.label}
          >
            <For each={visibleGroups()} keyed={(group) => group.title ?? "all"}>
              {(group) => (
                <fieldset class="chat-target-group" aria-label={group().title}>
                  <Show when={group().title}>
                    {(title) => <div class="picker-group-title">{title()}</div>}
                  </Show>
                  <For each={group().options} keyed={(option) => option.id}>
                    {(option) => (
                      <PickerOption
                        id={
                          !option().disabled
                            ? `${listId}-${optionPositions().get(option())}`
                            : undefined
                        }
                        label={option().name}
                        icon={option().icon()}
                        detail={
                          option().detail && <small>{option().detail}</small>
                        }
                        selected={option().id === props.value}
                        disabled={option().disabled}
                        highlighted={
                          selectableOptions()[activeIndex()]?.id === option().id
                        }
                        onMouseEnter={() =>
                          setActiveIndex(
                            optionPositions().get(option()) ?? activeIndex(),
                          )
                        }
                        onClick={() => chooseOption(option())}
                        {...pathTip(() => option().path)}
                      />
                    )}
                  </For>
                </fieldset>
              )}
            </For>
            {!visibleGroups().length && (
              <p class="picker-empty">
                {props.loading
                  ? translationDictionary()["Loading…"]
                  : translationDictionary().chatTargetNoMatches}
              </p>
            )}
          </div>
          <Show when={props.action}>
            {(action) => (
              <button
                type="button"
                class="model-option chat-target-action"
                onClick={() => {
                  const selectedAction = props.action;
                  close();
                  selectedAction?.onClick();
                }}
              >
                <Plus size={13} aria-hidden="true" />
                {action().label}
              </button>
            )}
          </Show>
        </div>
      )}
    </details>
  );
}

export type ChatPC = {
  id: string;
  name: string;
  local?: boolean;
  online: boolean;
};
export type ChatTarget = { pc: string; project?: string };

/** A new chat's PC/project are bound when its first message is sent. */
export function ChatTargetTray(props: {
  pcs: readonly ChatPC[];
  /** undefined while a PC's list is still loading. */
  projects: Record<
    string,
    | readonly { id: string; name: string; detail?: string; path?: string }[]
    | undefined
  >;
  value: ChatTarget;
  onChange: (target: ChatTarget) => void;
  onConnect?: () => void;
  onAddProject: (pc: string) => void;
  busy?: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const selectedPC = createMemo(
    () => props.pcs.find((pc) => pc.id === props.value.pc) ?? props.pcs[0],
  );
  const projectsForPC = createMemo(() => props.projects[selectedPC().id] ?? []);
  const selectedProject = createMemo(() =>
    projectsForPC().find((project) => project.id === props.value.project),
  );
  const projectName = createMemo(
    () =>
      selectedProject()?.name ??
      (selectedPC().local
        ? translationDictionary().chatTargetNoProject
        : translationDictionary().chatTargetChooseProject),
  );
  const renderPCIcon = (pc: ChatPC) => (
    <Show when={pc.local} fallback={<RemotePCIcon host={pc.id} />}>
      <Laptop size={13} aria-hidden="true" />
    </Show>
  );
  // Remote projects carry their PC's colour; local ones keep the plain folder.
  const renderProjectIcon = () =>
    selectedPC().local ? (
      <Folder size={13} aria-hidden="true" />
    ) : (
      <RemoteFolderIcon host={selectedPC().id} />
    );
  const addProjectAction = createMemo(() => {
    const currentPC = selectedPC(),
      pcId = currentPC.id,
      onAddProject = props.onAddProject;
    return currentPC.online
      ? {
          label: translationDictionary().chatTargetAddProject(currentPC.name),
          onClick: () => onAddProject(pcId),
        }
      : undefined;
  });
  return (
    <fieldset
      class="message-queue chat-target"
      aria-label={translationDictionary().chatTargetLabel}
      inert={props.busy}
    >
      <TargetPicker
        label={`PC: ${selectedPC().name}`}
        description={
          selectedPC().online
            ? translationDictionary().Connected
            : translationDictionary().chatTargetOffline
        }
        trigger={
          <>
            <span class="chat-target-pc">
              {renderPCIcon(selectedPC())}
              <IndicatorDot
                state={selectedPC().online ? "connected" : "offline"}
                class="chat-target-status"
              />
            </span>
            <span class="chat-target-label">{selectedPC().name}</span>
          </>
        }
        value={selectedPC().id}
        groups={[
          {
            options: props.pcs
              .filter((pc) => pc.local)
              .map((pc) => ({ ...pc, icon: () => renderPCIcon(pc) })),
          },
          {
            title: translationDictionary().chatTargetRemotePcs,
            options: props.pcs
              .filter((pc) => !pc.local)
              .map((pc) => ({
                ...pc,
                icon: () => renderPCIcon(pc),
                detail: pc.online
                  ? translationDictionary().Connected
                  : translationDictionary().chatTargetOffline,
                disabled: !pc.online,
              })),
          },
        ]}
        onSelect={(pcId) => {
          if (pcId !== selectedPC().id)
            props.onChange({
              pc: pcId,
              project: props.projects[pcId]?.[0]?.id,
            });
        }}
        action={
          props.onConnect && {
            label: translationDictionary().chatTargetConnect,
            onClick: props.onConnect,
          }
        }
      />
      <span class="chat-target-sep" aria-hidden="true" />
      <TargetPicker
        label={`Project: ${projectName()}`}
        triggerPath={selectedProject()?.path}
        trigger={
          <For each={[`${selectedPC().id}:${props.value.project}`]}>
            {() => (
              <span class="chat-target-swap">
                {selectedProject() ? (
                  renderProjectIcon()
                ) : (
                  <MessageSquare size={13} aria-hidden="true" />
                )}
                <span class="chat-target-label">{projectName()}</span>
              </span>
            )}
          </For>
        }
        value={props.value.project ?? ""}
        groups={[
          ...(selectedPC().local
            ? [
                {
                  options: [
                    {
                      id: "",
                      name: translationDictionary().chatTargetNoProject,
                      icon: () => (
                        <MessageSquare size={13} aria-hidden="true" />
                      ),
                    },
                  ],
                },
              ]
            : []),
          {
            title: translationDictionary().chatTargetProjects(
              selectedPC().name,
            ),
            options: projectsForPC().map((project) => ({
              ...project,
              icon: renderProjectIcon,
            })),
          },
        ]}
        loading={!props.projects[selectedPC().id]}
        onSelect={(projectId) =>
          props.onChange({
            pc: selectedPC().id,
            project: projectId || undefined,
          })
        }
        action={addProjectAction()}
      />
    </fieldset>
  );
}
