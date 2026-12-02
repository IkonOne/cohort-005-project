import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "~/db/schema";
import { QuestionType } from "~/db/schema";
import { addLesson, addModule, setUp } from "./fixtures";

let world: ReturnType<typeof setUp>;
let lessonId: number;

beforeEach(() => {
  world = setUp();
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

// Quizzes are authored on the instructor's quiz page, not through this module.
function addQuiz(questions: Array<{ type: QuestionType; options: boolean[] }>) {
  const { db } = world;
  const quiz = db
    .insert(schema.quizzes)
    .values({ lessonId, title: "Check", passingScore: 0.7 })
    .returning()
    .get();
  const ids = questions.map((q, i) => {
    const question = db
      .insert(schema.quizQuestions)
      .values({
        quizId: quiz.id,
        questionText: `Q${i + 1}`,
        questionType: q.type,
        position: questions.length - i,
      })
      .returning()
      .get();
    const options = q.options.map(
      (isCorrect, j) =>
        db
          .insert(schema.quizOptions)
          .values({ questionId: question.id, optionText: `O${j}`, isCorrect })
          .returning()
          .get().id
    );
    return {
      id: question.id,
      correct: options[q.options.indexOf(true)],
      wrong: options[q.options.indexOf(false)],
    };
  });
  return { quiz, questions: ids };
}

const MC = QuestionType.MultipleChoice;
const TF = QuestionType.TrueFalse;

describe("reading a quiz", () => {
  it("finds the lesson's quiz with its questions in position order and their options", () => {
    const { quiz, questions } = addQuiz([
      { type: MC, options: [false, true, false] },
      { type: TF, options: [true, false] },
    ]);

    expect(world.page.getQuizByLessonId(lessonId)?.id).toBe(quiz.id);
    expect(world.page.getQuizById(quiz.id)?.lessonId).toBe(lessonId);
    const full = world.page.getQuizWithQuestions(quiz.id);
    expect(full?.questions.map((q) => q.id)).toEqual([
      questions[1].id,
      questions[0].id,
    ]);
    expect(full?.questions.map((q) => q.options.length)).toEqual([2, 3]);
  });

  it("finds nothing for a lesson or quiz that has none", () => {
    expect(world.page.getQuizByLessonId(lessonId)).toBeUndefined();
    expect(world.page.getQuizById(9999)).toBeUndefined();
    expect(world.page.getQuizWithQuestions(9999)).toBeNull();
  });
});

describe("computeResult", () => {
  const fourQuestions = () =>
    addQuiz([
      { type: MC, options: [false, true] },
      { type: TF, options: [true, false] },
      { type: MC, options: [true, false] },
      { type: TF, options: [false, true] },
    ]);

  it("scores each answer, grades the attempt and records the chosen options", () => {
    const { quiz, questions } = fourQuestions();
    const [q1, q2, q3] = questions;
    const answers = {
      [q1.id]: q1.correct,
      [q2.id]: q2.correct,
      [q3.id]: q3.wrong,
    };

    const result = world.page.computeResult(
      world.base.user.id,
      quiz.id,
      answers
    );

    expect(result).toMatchObject({
      score: 0.5,
      passed: false,
      grade: "F",
      totalCorrect: 2,
      totalQuestions: 4,
    });
    const byQuestion = new Map(
      result?.questionResults.map((r) => [r.questionId, r])
    );
    expect(byQuestion.get(q1.id)).toEqual({
      questionId: q1.id,
      correct: true,
      selectedOptionId: q1.correct,
      correctOptionId: q1.correct,
    });
    expect(byQuestion.get(q3.id)).toMatchObject({
      correct: false,
      selectedOptionId: q3.wrong,
      correctOptionId: q3.correct,
    });
    expect(byQuestion.get(questions[3].id)).toEqual({
      questionId: questions[3].id,
      correct: false,
      selectedOptionId: null,
      correctOptionId: null,
    });

    const saved = world.db
      .select()
      .from(schema.quizAnswers)
      .where(eq(schema.quizAnswers.attemptId, result?.attemptId ?? 0))
      .all();
    expect(saved).toHaveLength(3);
  });

  it("passes only above 70%", () => {
    const { quiz, questions } = fourQuestions();
    const allRight = Object.fromEntries(
      questions.map((q) => [q.id, q.correct])
    );
    const threeRight = { ...allRight, [questions[0].id]: questions[0].wrong };

    expect(
      world.page.computeResult(world.base.user.id, quiz.id, allRight)
    ).toMatchObject({ score: 1, passed: true, grade: "A" });
    expect(
      world.page.computeResult(world.base.user.id, quiz.id, threeRight)
    ).toMatchObject({ score: 0.75, passed: true, grade: "C" });
  });

  it.each([
    [10, 9, "A"],
    [10, 8, "B"],
    [10, 7, "C"],
    [10, 6, "D"],
    [10, 5, "F"],
  ])("grades %i questions with %i right as %s", (total, right, grade) => {
    const { quiz, questions } = addQuiz(
      Array.from({ length: total }, () => ({
        type: MC,
        options: [true, false],
      }))
    );
    const answers = Object.fromEntries(
      questions.map((q, i) => [q.id, i < right ? q.correct : q.wrong])
    );
    const result = world.page.computeResult(
      world.base.user.id,
      quiz.id,
      answers
    );
    expect(result?.grade).toBe(grade);
    expect(result?.passed).toBe(right / total > 0.7);
  });

  it("scores a quiz with no questions as zero", () => {
    const { quiz } = addQuiz([]);
    expect(
      world.page.computeResult(world.base.user.id, quiz.id, {})
    ).toMatchObject({ score: 0, passed: false, totalQuestions: 0 });
  });

  it("returns null for an unknown quiz", () => {
    expect(world.page.computeResult(world.base.user.id, 9999, {})).toBeNull();
  });

  it("returns null when the attempt cannot be written", () => {
    const { quiz, questions } = fourQuestions();
    expect(
      world.page.computeResult(9999, quiz.id, {
        [questions[0].id]: questions[0].correct,
      })
    ).toBeNull();
  });
});

describe("getBestAttempt", () => {
  it("returns the Student's highest score, and nothing before an attempt", () => {
    const { quiz, questions } = addQuiz([
      { type: MC, options: [true, false] },
      { type: MC, options: [true, false] },
    ]);
    const userId = world.base.user.id;
    expect(world.page.getBestAttempt(userId, quiz.id)).toBeUndefined();

    world.page.computeResult(userId, quiz.id, {
      [questions[0].id]: questions[0].correct,
    });
    world.page.computeResult(
      userId,
      quiz.id,
      Object.fromEntries(questions.map((q) => [q.id, q.correct]))
    );
    world.page.computeResult(userId, quiz.id, {});

    expect(world.page.getBestAttempt(userId, quiz.id)?.score).toBe(1);
    expect(
      world.page.getBestAttempt(world.base.instructor.id, quiz.id)
    ).toBeUndefined();
  });
});
