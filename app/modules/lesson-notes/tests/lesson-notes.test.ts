import { describe, it, expect } from "vitest";
import { describeNoteDraft } from "../index";

describe("describeNoteDraft", () => {
  it("is blank and cannot save when there is no note and no text", () => {
    expect(describeNoteDraft({ draft: "", savedBody: null })).toEqual({
      counter: "0 / 2,000",
      tooLong: false,
      canSave: false,
      status: "blank",
    });
  });

  it("can save new text and calls it unsaved", () => {
    const draft = describeNoteDraft({ draft: "Generics", savedBody: null });
    expect(draft.canSave).toBe(true);
    expect(draft.status).toBe("unsaved");
    expect(draft.counter).toBe("8 / 2,000");
  });

  it("is saved, with nothing to save, when the text matches the stored note", () => {
    const draft = describeNoteDraft({
      draft: "Generics",
      savedBody: "Generics",
    });
    expect(draft.canSave).toBe(false);
    expect(draft.status).toBe("saved");
  });

  it("is saved after a save trims surrounding whitespace off the stored note", () => {
    const draft = describeNoteDraft({
      draft: "Generics\n",
      savedBody: "Generics",
    });
    expect(draft.canSave).toBe(false);
    expect(draft.status).toBe("saved");
  });

  it("measures the limit on the trimmed text, as the server does", () => {
    const draft = describeNoteDraft({
      draft: `${"a".repeat(2000)}  `,
      savedBody: null,
    });
    expect(draft).toMatchObject({ tooLong: false, canSave: true });
    expect(draft.counter).toBe("2,000 / 2,000");
  });

  it("calls an edited note unsaved", () => {
    const draft = describeNoteDraft({
      draft: "Generics!",
      savedBody: "Generics",
    });
    expect(draft.canSave).toBe(true);
    expect(draft.status).toBe("unsaved");
  });

  it("cannot save whitespace only, even though it differs from the stored note", () => {
    const draft = describeNoteDraft({ draft: "   ", savedBody: "Generics" });
    expect(draft.canSave).toBe(false);
    expect(draft.status).toBe("unsaved");
  });

  it("allows exactly the limit and refuses one character more", () => {
    const atLimit = describeNoteDraft({
      draft: "a".repeat(2000),
      savedBody: null,
    });
    expect(atLimit).toMatchObject({ tooLong: false, canSave: true });
    expect(atLimit.counter).toBe("2,000 / 2,000");

    const over = describeNoteDraft({
      draft: "a".repeat(2001),
      savedBody: null,
    });
    expect(over).toMatchObject({ tooLong: true, canSave: false });
    expect(over.counter).toBe("2,001 / 2,000");
  });

  it("shows the error over every other status", () => {
    const draft = describeNoteDraft({
      draft: "Generics",
      savedBody: "Generics",
      error: "Your note is too long",
    });
    expect(draft.status).toBe("error");
  });
});
