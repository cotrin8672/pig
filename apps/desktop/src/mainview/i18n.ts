import { createMemo } from "solid-js";
import { dictionary } from "../shared/i18n";
import { useStore } from "./store";

export function useTranslationDictionary() {
  const language = useStore((state) => state.settings.language);
  return createMemo(() => dictionary(language()));
}
export function getTranslationDictionary() {
  return dictionary(useStore.getState().settings.language);
}
