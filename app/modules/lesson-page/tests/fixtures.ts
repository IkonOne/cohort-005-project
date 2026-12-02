import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { markdown } from "~/lib/text";
import { createLessonPage } from "../index.server";

// Courses, modules and lessons belong to the instructor's authoring flow, not
// to this module, so the fixtures write those rows directly.

export function setUp() {
  const db = createTestDb();
  const base = seedBaseData(db);
  return { db, base, page: createLessonPage(db) };
}

export function addModule(
  db: TestDb,
  {
    courseId,
    title,
    position,
  }: { courseId: number; title: string; position: number }
) {
  return db
    .insert(schema.modules)
    .values({ courseId, title, position })
    .returning()
    .get();
}

export function addLesson(
  db: TestDb,
  {
    moduleId,
    title,
    position,
  }: { moduleId: number; title: string; position: number }
) {
  return db
    .insert(schema.lessons)
    .values({ moduleId, title, position })
    .returning()
    .get();
}

export function addOtherCourse(
  db: TestDb,
  base: ReturnType<typeof seedBaseData>
) {
  return db
    .insert(schema.courses)
    .values({
      title: "Other Course",
      slug: "other-course",
      description: "Another course",
      salesCopy: markdown("Another course"),
      instructorId: base.instructor.id,
      categoryId: base.category.id,
      status: schema.CourseStatus.Published,
    })
    .returning()
    .get();
}
