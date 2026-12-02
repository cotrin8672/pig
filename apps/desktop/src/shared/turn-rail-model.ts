import type { Message, TranscriptRecord } from "./transcript";

export type Turn = {
  /** Record ID of the user message; matches `data-record-id` in the thread. */
  id: string;
  order: number;
  /** Jump target (store `jump`). */
  entryId?: string;
  /** Empty for an image-only message. */
  title: string;
  preview: string;
  /** Last assistant entry of the turn; a branch resumes after it. */
  branchEntryId?: string;
};

const plain = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** One entry per user message, previewed by the turn's last assistant text. */
export function collectTurns(
  records: readonly TranscriptRecord[],
  earlier: readonly Turn[] = [],
): Turn[] {
  const turns = earlier.filter(
    (turn) => turn.order < (records[0]?.order ?? Infinity),
  );
  // A byte-limited page can begin inside the last indexed turn.
  if (turns.length) turns[turns.length - 1] = { ...turns[turns.length - 1] };
  for (const record of records) {
    if (record.kind !== "message") continue;
    appendTurnMessage(turns, record, record.message);
  }
  return turns;
}

export function appendTurnMessage(
  turns: Turn[],
  record: Pick<TranscriptRecord, "id" | "entryId" | "order">,
  message: Message,
) {
  if (message.role === "user") {
    const text =
      typeof message.content === "string"
        ? message.content
        : message.content
            .filter((block) => block.type === "text")
            .map((block) => block.text)
            .join("\n");
    turns.push({
      id: record.id,
      order: record.order,
      entryId: record.entryId,
      title: plain(text).slice(0, 512),
      preview: "",
    });
  } else if (message.role === "assistant" && turns.length) {
    const turn = turns[turns.length - 1];
    const text = plain(
      message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n"),
    );
    if (text) turn.preview = text.slice(0, 512);
    turn.branchEntryId = record.entryId ?? turn.branchEntryId;
  }
}
