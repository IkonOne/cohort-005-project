import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteDraftStatus = "error" | "unsaved" | "saved" | "blank";

export type NoteDraft = {
  /** e.g. "120 / 2,000" */
  counter: string;
  tooLong: boolean;
  canSave: boolean;
  status: NoteDraftStatus;
};

export function describeDraft({
  draft,
  savedBody,
  error,
}: {
  draft: string;
  savedBody: string | null;
  error?: string;
}): NoteDraft {
  // The server stores the trimmed text, so judge the draft the same way.
  const trimmed = draft.trim();
  const tooLong = trimmed.length > MAX_NOTE_LENGTH;
  const blank = trimmed.length === 0;
  const dirty = trimmed !== (savedBody ?? "");

  return {
    counter: `${trimmed.length.toLocaleString("en")} / ${MAX_NOTE_LENGTH.toLocaleString("en")}`,
    tooLong,
    // The server refuses an empty Note, so there is nothing to save.
    canSave: dirty && !blank && !tooLong,
    status: statusOf({ error, dirty, savedBody }),
  };
}

function statusOf({
  error,
  dirty,
  savedBody,
}: {
  error: string | undefined;
  dirty: boolean;
  savedBody: string | null;
}): NoteDraftStatus {
  if (error) return "error";
  if (dirty) return "unsaved";
  if (savedBody !== null) return "saved";
  return "blank";
}
