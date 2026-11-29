/** @jsxImportSource @solidjs/web */
import { JSX, Portal } from "@solidjs/web";
import { createEffect, createMemo, createSignal, untrack } from "solid-js";
import { useTranslationDictionary } from "./i18n";
import { FileUp } from "./lucide";
import { frameTask, isThreadAtBottom } from "./thread-scroll";

const carriesFiles = (event: DragEvent) =>
  !!event.dataTransfer?.types.includes("Files");
export function ComposerFrame(_props: {
  children: JSX.Element;
  /** Files dropped anywhere on the chat pane. */
  onFiles?: (files: File[]) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const dockRef = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const [shell, setShell] = createSignal<HTMLElement>();
  const [dragging, setDragging] = createSignal(false);
  createEffect(
    () => [],
    () => {
      const dock = dockRef.current;
      const shell = dock?.closest<HTMLElement>(".chat-shell");
      if (!dock || !shell) return;
      setShell(shell);
      let height: number | undefined;
      const measure = () => {
        const nextHeight = dock.getBoundingClientRect().height;
        if (nextHeight === height) return;
        height = nextHeight;
        const thread = shell.querySelector<HTMLElement>(".thread-scroll");
        const follow = thread && isThreadAtBottom(thread);
        shell.style.setProperty("--composer-height", `${height}px`);
        if (follow) thread.scrollTop = thread.scrollHeight;
      };
      measure();
      const resize = frameTask(measure);
      const observer = new ResizeObserver(resize.schedule);
      observer.observe(dock);
      const over = (event: DragEvent) => {
        if (!_props.onFiles || !carriesFiles(event)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        setDragging(true);
      };
      const leave = (event: DragEvent) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !shell.contains(next))
          setDragging(false);
      };
      const drop = (event: DragEvent) => {
        setDragging(false);
        if (!_props.onFiles || !carriesFiles(event)) return;
        event.preventDefault();
        _props.onFiles(Array.from(event.dataTransfer?.files ?? []));
      };
      shell.addEventListener("dragenter", over);
      shell.addEventListener("dragover", over);
      shell.addEventListener("dragleave", leave);
      shell.addEventListener("drop", drop);
      return () => {
        observer.disconnect();
        resize.dispose();
        shell.removeEventListener("dragenter", over);
        shell.removeEventListener("dragover", over);
        shell.removeEventListener("dragleave", leave);
        shell.removeEventListener("drop", drop);
        shell.style.removeProperty("--composer-height");
      };
    },
  );
  return (
    <div class="composer-dock" ref={(_element) => (dockRef.current = _element)}>
      {_props.children}
      {dragging() && shell() && (
        <Portal mount={shell()}>
          {
            <div class="file-drop-overlay" aria-hidden="true">
              <FileUp size={32} />
              <span>{translationDictionary()["Drop files to attach"]}</span>
            </div>
          }
        </Portal>
      )}
    </div>
  );
}
