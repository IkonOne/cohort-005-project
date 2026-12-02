import { describe, it, expect, beforeEach } from "vitest";
import * as schema from "~/db/schema";
import { LessonProgressStatus } from "~/db/schema";
import { addLesson, addModule, addOtherCourse, setUp } from "./fixtures";

const NOW = new Date("2026-10-06T12:00:00.000Z");

let world: ReturnType<typeof setUp>;
let lessonId: number;
let otherLessonId: number;

beforeEach(() => {
  world = setUp();
  const mod = addModule(world.db, {
    courseId: world.base.course.id,
    title: "M",
    position: 1,
  });
  lessonId = addLesson(world.db, {
    moduleId: mod.id,
    title: "L1",
    position: 1,
  }).id;
  otherLessonId = addLesson(world.db, {
    moduleId: mod.id,
    title: "L2",
    position: 2,
  }).id;
});

function watch(positionSeconds: number, createdAt: string) {
  world.db
    .insert(schema.videoWatchEvents)
    .values({
      userId: world.base.user.id,
      lessonId,
      eventType: "progress",
      positionSeconds,
      createdAt,
    })
    .run();
}

describe("lesson progress", () => {
  it("has no progress before the Student opens the lesson", () => {
    expect(
      world.page.getLessonProgress(world.base.user.id, lessonId)
    ).toBeUndefined();
  });

  it("marks a lesson in progress, then completes it at the given time", () => {
    const userId = world.base.user.id;
    world.page.markLessonInProgress(userId, lessonId);
    expect(world.page.getLessonProgress(userId, lessonId)?.status).toBe(
      LessonProgressStatus.InProgress
    );

    world.page.markLessonComplete(userId, lessonId, NOW);
    const progress = world.page.getLessonProgress(userId, lessonId);
    expect(progress?.status).toBe(LessonProgressStatus.Completed);
    expect(progress?.completedAt).toBe(NOW.toISOString());
  });

  it("completes a lesson the Student never opened", () => {
    const done = world.page.markLessonComplete(
      world.base.user.id,
      lessonId,
      NOW
    );
    expect(done.status).toBe(LessonProgressStatus.Completed);
    expect(done.completedAt).toBe(NOW.toISOString());
  });

  it("does not move a completed lesson back to in progress", () => {
    const userId = world.base.user.id;
    world.page.markLessonComplete(userId, lessonId, NOW);
    const again = world.page.markLessonInProgress(userId, lessonId);
    expect(again.status).toBe(LessonProgressStatus.Completed);
    expect(world.page.getLessonProgress(userId, lessonId)?.status).toBe(
      LessonProgressStatus.Completed
    );
  });

  it("moves a not-started lesson to in progress", () => {
    // Nothing in this module writes not_started; older rows can hold it.
    world.db
      .insert(schema.lessonProgress)
      .values({
        userId: world.base.user.id,
        lessonId,
        status: LessonProgressStatus.NotStarted,
      })
      .run();
    const row = world.page.markLessonInProgress(world.base.user.id, lessonId);
    expect(row.status).toBe(LessonProgressStatus.InProgress);
  });

  it("keeps one progress row per lesson", () => {
    const userId = world.base.user.id;
    world.page.markLessonInProgress(userId, lessonId);
    world.page.markLessonInProgress(userId, lessonId);
    world.page.markLessonComplete(userId, lessonId, NOW);
    expect(
      world.page.getLessonProgressForCourse(userId, world.base.course.id)
    ).toHaveLength(1);
  });

  it("lists the Student's progress in this course only", () => {
    const { db, base, page } = world;
    const other = addOtherCourse(db, base);
    const otherMod = addModule(db, {
      courseId: other.id,
      title: "X",
      position: 1,
    });
    const elsewhere = addLesson(db, {
      moduleId: otherMod.id,
      title: "X1",
      position: 1,
    });
    page.markLessonInProgress(base.user.id, lessonId);
    page.markLessonComplete(base.user.id, otherLessonId, NOW);
    page.markLessonInProgress(base.user.id, elsewhere.id);
    page.markLessonInProgress(base.instructor.id, lessonId);

    const rows = page.getLessonProgressForCourse(base.user.id, base.course.id);
    expect(rows.map((r) => [r.lessonId, r.status]).sort()).toEqual(
      [
        [lessonId, LessonProgressStatus.InProgress],
        [otherLessonId, LessonProgressStatus.Completed],
      ].sort()
    );
  });

  it("returns no progress for a course with no modules or no lessons", () => {
    const { db, base, page } = world;
    const empty = addOtherCourse(db, base);
    // Progress elsewhere must not leak into an empty course's list.
    page.markLessonInProgress(base.user.id, lessonId);
    expect(page.getLessonProgressForCourse(base.user.id, empty.id)).toEqual([]);
    addModule(db, { courseId: empty.id, title: "Empty", position: 1 });
    expect(page.getLessonProgressForCourse(base.user.id, empty.id)).toEqual([]);
  });
});

describe("video watch state", () => {
  it("resumes from the most recent position, or the start", () => {
    expect(world.page.getLastWatchPosition(world.base.user.id, lessonId)).toBe(
      0
    );
    watch(120, "2026-10-06T10:00:00.000Z");
    watch(30, "2026-10-06T11:00:00.000Z");
    expect(world.page.getLastWatchPosition(world.base.user.id, lessonId)).toBe(
      30
    );
  });

  it("reports the furthest position as a rounded percentage, capped at 100", () => {
    const userId = world.base.user.id;
    expect(world.page.calculateWatchProgress(userId, lessonId, 600)).toBe(0);
    watch(200, "2026-10-06T10:00:00.000Z");
    watch(50, "2026-10-06T11:00:00.000Z");
    expect(world.page.calculateWatchProgress(userId, lessonId, 600)).toBe(33);
    expect(world.page.calculateWatchProgress(userId, lessonId, 100)).toBe(100);
  });

  it("reports no progress for a video with no duration", () => {
    watch(200, "2026-10-06T10:00:00.000Z");
    expect(
      world.page.calculateWatchProgress(world.base.user.id, lessonId, 0)
    ).toBe(0);
  });
});
