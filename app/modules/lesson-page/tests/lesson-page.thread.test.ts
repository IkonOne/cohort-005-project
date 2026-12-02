import { describe, it, expect, beforeEach } from "vitest";
import * as schema from "~/db/schema";
import { UserRole } from "~/db/schema";
import { markdown } from "~/lib/text";
import { addLesson, addModule, setUp } from "./fixtures";

let world: ReturnType<typeof setUp>;
let lessonId: number;
let minute = 0;

beforeEach(() => {
  world = setUp();
  minute = 0;
  const mod = addModule(world.db, {
    courseId: world.base.course.id,
    title: "M",
    position: 1,
  });
  lessonId = addLesson(world.db, {
    moduleId: mod.id,
    title: "L",
    position: 1,
  }).id;
});

// Comments are written through ~/lib/comments.server in the app; that path
// sends notifications, so the fixture writes rows with a fixed clock instead.
function post(
  userId: number,
  body: string,
  { parentId = null, deleted = false, edited = false } = {} as {
    parentId?: number | null;
    deleted?: boolean;
    edited?: boolean;
  }
) {
  minute += 1;
  const at = `2026-10-06T10:${String(minute).padStart(2, "0")}:00.000Z`;
  return world.db
    .insert(schema.comments)
    .values({
      lessonId,
      userId,
      parentId,
      body: markdown(body),
      createdAt: at,
      editedAt: edited ? at : null,
      deletedAt: deleted ? at : null,
    })
    .returning()
    .get();
}

describe("getLessonThread", () => {
  it("nests replies under their question, oldest first", () => {
    const { base, page } = world;
    const first = post(base.user.id, "First?");
    const second = post(base.user.id, "Second?");
    post(base.instructor.id, "Answer to first", { parentId: first.id });
    post(base.user.id, "Thanks", { parentId: first.id });

    const thread = page.getLessonThread(lessonId);

    expect(thread.map((c) => c.id)).toEqual([first.id, second.id]);
    expect(thread[0].replies.map((r) => String(r.body))).toEqual([
      "Answer to first",
      "Thanks",
    ]);
    expect(thread[1].replies).toEqual([]);
  });

  it("marks the course instructor and platform admins on each author", () => {
    const { db, base, page } = world;
    const admin = db
      .insert(schema.users)
      .values({
        name: "Admin",
        email: "admin@example.com",
        role: UserRole.Admin,
      })
      .returning()
      .get();
    post(base.instructor.id, "From the instructor");
    post(admin.id, "From an admin");
    post(base.user.id, "From a student");

    const authors = page.getLessonThread(lessonId).map((c) => c.author);
    expect(
      authors.map((a) => [a.name, a.isInstructor, a.isPlatformAdmin])
    ).toEqual([
      ["Test Instructor", true, false],
      ["Admin", false, true],
      ["Test User", false, false],
    ]);
  });

  it("keeps the edit time of a live comment", () => {
    post(world.base.user.id, "Edited", { edited: true });
    const [comment] = world.page.getLessonThread(lessonId);
    expect(comment.editedAt).not.toBeNull();
    expect(comment.deleted).toBe(false);
  });

  it("blanks a deleted question that still has replies", () => {
    const { base, page } = world;
    const question = post(base.user.id, "Secret", {
      deleted: true,
      edited: true,
    });
    post(base.instructor.id, "Reply", { parentId: question.id });

    const [comment] = page.getLessonThread(lessonId);
    expect(comment).toMatchObject({ deleted: true, editedAt: null });
    expect(String(comment.body)).toBe("");
    expect(comment.replies).toHaveLength(1);
  });

  it("hides a deleted question with no replies left, and deleted replies", () => {
    const { base, page } = world;
    post(base.user.id, "Gone", { deleted: true });
    const kept = post(base.user.id, "Kept");
    post(base.instructor.id, "Deleted reply", {
      parentId: kept.id,
      deleted: true,
    });

    const thread = page.getLessonThread(lessonId);
    expect(thread.map((c) => c.id)).toEqual([kept.id]);
    expect(thread[0].replies).toEqual([]);
  });

  it("is empty for an unknown lesson", () => {
    expect(world.page.getLessonThread(9999)).toEqual([]);
  });
});

describe("getCommentById", () => {
  it("finds a comment, and nothing for an unknown id", () => {
    const comment = post(world.base.user.id, "Hello");
    expect(world.page.getCommentById(comment.id)?.lessonId).toBe(lessonId);
    expect(world.page.getCommentById(9999)).toBeUndefined();
  });
});

describe("renderThread", () => {
  it("renders bodies to HTML, nested, and renders nothing for a deleted body", async () => {
    const { base, page } = world;
    const question = post(base.user.id, "**bold**", { deleted: true });
    post(base.instructor.id, "*reply*", { parentId: question.id });
    post(base.user.id, "<script>alert(1)</script> plain");

    const [deleted, live] = await page.renderThread(
      page.getLessonThread(lessonId)
    );

    expect(deleted.bodyHtml).toBe("");
    expect(deleted.replies[0].bodyHtml).toContain("<em>reply</em>");
    expect(live.bodyHtml).toContain("plain");
    expect(live.bodyHtml).not.toContain("<script>");
  });
});
