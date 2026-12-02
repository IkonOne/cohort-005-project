import { describe, it, expect, beforeEach } from "vitest";
import { addLesson, addModule, addOtherCourse, setUp } from "./fixtures";

let world: ReturnType<typeof setUp>;

beforeEach(() => {
  world = setUp();
});

describe("getCourseWithDetails", () => {
  it("returns the course with its instructor, category and ordered curriculum", () => {
    const { db, base, page } = world;
    const second = addModule(db, {
      courseId: base.course.id,
      title: "Second",
      position: 2,
    });
    const first = addModule(db, {
      courseId: base.course.id,
      title: "First",
      position: 1,
    });
    addLesson(db, { moduleId: first.id, title: "B", position: 2 });
    addLesson(db, { moduleId: first.id, title: "A", position: 1 });
    addLesson(db, { moduleId: second.id, title: "C", position: 1 });

    const course = page.getCourseWithDetails(base.course.id);

    expect(course?.instructorName).toBe("Test Instructor");
    expect(course?.categoryName).toBe("Programming");
    expect(course?.modules.map((m) => m.title)).toEqual(["First", "Second"]);
    expect(course?.modules.map((m) => m.lessons.map((l) => l.title))).toEqual([
      ["A", "B"],
      ["C"],
    ]);
  });

  it("returns a course with no modules", () => {
    const course = world.page.getCourseWithDetails(world.base.course.id);
    expect(course?.modules).toEqual([]);
  });

  it("leaves out another course's lessons", () => {
    const { db, base, page } = world;
    const mine = addModule(db, {
      courseId: base.course.id,
      title: "Mine",
      position: 1,
    });
    addLesson(db, { moduleId: mine.id, title: "Mine 1", position: 1 });
    const other = addOtherCourse(db, base);
    const theirs = addModule(db, {
      courseId: other.id,
      title: "Theirs",
      position: 1,
    });
    addLesson(db, { moduleId: theirs.id, title: "Theirs 1", position: 1 });

    const course = page.getCourseWithDetails(base.course.id);
    expect(
      course?.modules.flatMap((m) => m.lessons.map((l) => l.title))
    ).toEqual(["Mine 1"]);
  });

  it("returns null for an unknown course", () => {
    expect(world.page.getCourseWithDetails(9999)).toBeNull();
  });
});

describe("single-row lookups", () => {
  it("finds a lesson, a module and a user by id, and nothing for an unknown id", () => {
    const { db, base, page } = world;
    const mod = addModule(db, {
      courseId: base.course.id,
      title: "M",
      position: 1,
    });
    const lesson = addLesson(db, { moduleId: mod.id, title: "L", position: 1 });

    expect(page.getLessonById(lesson.id)?.title).toBe("L");
    expect(page.getModuleById(mod.id)?.title).toBe("M");
    expect(page.getUserById(base.user.id)?.name).toBe("Test User");
    expect(page.getLessonById(9999)).toBeUndefined();
    expect(page.getModuleById(9999)).toBeUndefined();
    expect(page.getUserById(9999)).toBeUndefined();
  });
});

describe("flattenCourseLessons", () => {
  it("lists every lesson in curriculum order with its module", () => {
    const flat = world.page.flattenCourseLessons({
      modules: [
        { id: 1, title: "One", lessons: [{ id: 10, title: "a", moduleId: 1 }] },
        {
          id: 2,
          title: "Two",
          lessons: [
            { id: 20, title: "b", moduleId: 2 },
            { id: 21, title: "c", moduleId: 2 },
          ],
        },
      ],
    });
    expect(flat).toEqual([
      { id: 10, title: "a", moduleId: 1, moduleTitle: "One" },
      { id: 20, title: "b", moduleId: 2, moduleTitle: "Two" },
      { id: 21, title: "c", moduleId: 2, moduleTitle: "Two" },
    ]);
  });
});
