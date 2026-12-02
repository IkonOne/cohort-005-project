import { db } from "~/db";
import type { Db } from "./lib/db";
import {
  flattenCourseLessons,
  getCourseWithDetails,
  getLessonById,
  getModuleById,
  getUserById,
} from "./lib/course";
import {
  calculateWatchProgress,
  getLastWatchPosition,
  getLessonProgress,
  getLessonProgressForCourse,
  markLessonComplete,
  markLessonInProgress,
} from "./lib/progress";
import { getCommentById, getLessonThread, renderThread } from "./lib/thread";
import {
  computeResult,
  getBestAttempt,
  getQuizById,
  getQuizByLessonId,
  getQuizWithQuestions,
} from "./lib/quiz";

export type { FlatLesson } from "./lib/course";
export type { ThreadComment, CommentAuthor } from "./lib/thread";
export type { QuestionResult } from "./lib/quiz";

/**
 * The reads and writes behind a Student's Lesson page, bound to a database.
 * The app uses `lessonPage`; tests build their own against a test database.
 */
export function createLessonPage(database: Db) {
  return {
    getCourseWithDetails: (courseId: number) =>
      getCourseWithDetails(database, courseId),
    getLessonById: (lessonId: number) => getLessonById(database, lessonId),
    getModuleById: (moduleId: number) => getModuleById(database, moduleId),
    getUserById: (userId: number) => getUserById(database, userId),
    flattenCourseLessons,

    getLessonProgress: (userId: number, lessonId: number) =>
      getLessonProgress(database, userId, lessonId),
    getLessonProgressForCourse: (userId: number, courseId: number) =>
      getLessonProgressForCourse(database, userId, courseId),
    markLessonComplete: (userId: number, lessonId: number, now: Date) =>
      markLessonComplete(database, { userId, lessonId, now }),
    /** Never downgrades a completed lesson. */
    markLessonInProgress: (userId: number, lessonId: number) =>
      markLessonInProgress(database, userId, lessonId),
    getLastWatchPosition: (userId: number, lessonId: number) =>
      getLastWatchPosition(database, userId, lessonId),
    /** Furthest position watched, as a whole percentage capped at 100. */
    calculateWatchProgress: (
      userId: number,
      lessonId: number,
      videoDurationSeconds: number
    ) =>
      calculateWatchProgress(database, {
        userId,
        lessonId,
        videoDurationSeconds,
      }),

    getCommentById: (commentId: number) => getCommentById(database, commentId),
    /** Top-level comments with their replies, oldest first. */
    getLessonThread: (lessonId: number) => getLessonThread(database, lessonId),
    renderThread,

    getQuizById: (quizId: number) => getQuizById(database, quizId),
    getQuizByLessonId: (lessonId: number) =>
      getQuizByLessonId(database, lessonId),
    getQuizWithQuestions: (quizId: number) =>
      getQuizWithQuestions(database, quizId),
    getBestAttempt: (userId: number, quizId: number) =>
      getBestAttempt(database, userId, quizId),
    /** Scores and records an attempt. Null when the quiz cannot be scored. */
    computeResult: (
      userId: number,
      quizId: number,
      selectedAnswers: Record<number, number>
    ) => computeResult(database, { userId, quizId, selectedAnswers }),
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const lessonPage = /* @__PURE__ */ createLessonPage(db);
