import { describeDraft, type NoteDraft } from "./lib/draft";

export type { NoteDraft, NoteDraftStatus } from "./lib/draft";

/**
 * What the Lesson page's note editor shows for the text in the box: the
 * character counter, whether Save is enabled, and which status line to show.
 * `savedBody` is the stored Note, or null when the Student has none yet.
 */
export function describeNoteDraft(input: {
  draft: string;
  savedBody: string | null;
  error?: string;
}): NoteDraft {
  return describeDraft(input);
}
