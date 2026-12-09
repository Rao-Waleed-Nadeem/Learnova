import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLevelFromXP,
  determineTopicReadiness,
  determineMasteryStatus,
  evaluateQuestionAnswer,
  getNextAdaptiveQuestion,
  computeRemainingSeconds,
  findFirstUnansweredIndex,
  buildInitialAdaptiveSession,
} from './studentLogic.ts';
import { mapBackendStudentAttemptToAssessmentAttempt } from '../services/api/assessmentApi.ts';
import type { QuestionData } from '../types/index.ts';

test('calculateLevelFromXP computes levels and progression correctly', () => {
  const atZero = calculateLevelFromXP(0);
  assert.equal(atZero.level, 1);
  assert.equal(atZero.progressPercent, 0);

  const midLevel1 = calculateLevelFromXP(125);
  assert.equal(midLevel1.level, 1);
  assert.equal(midLevel1.progressPercent, 50);

  const level2Start = calculateLevelFromXP(250);
  assert.equal(level2Start.level, 2);
  assert.equal(level2Start.progressPercent, 0);

  const highXP = calculateLevelFromXP(1200);
  assert.ok(highXP.level >= 3);
});

test('determineTopicReadiness accurately handles prerequisites and mastery requirements', () => {
  const noPrereqs = determineTopicReadiness([], {});
  assert.equal(noPrereqs.isReady, true);
  assert.equal(noPrereqs.unmetPrerequisites.length, 0);

  const masteryMap = {
    'topic-1': { status: 'mastered' as const, scorePercent: 90 },
    'topic-2': { status: 'developing' as const, scorePercent: 55 },
  };

  const checkTopic3 = determineTopicReadiness(['topic-1'], masteryMap);
  assert.equal(checkTopic3.isReady, true);

  const checkTopic4 = determineTopicReadiness(['topic-1', 'topic-2'], masteryMap);
  assert.equal(checkTopic4.isReady, false);
  assert.deepEqual(checkTopic4.unmetPrerequisites, ['topic-2']);
});

test('determineMasteryStatus maps percentage boundaries correctly', () => {
  assert.equal(determineMasteryStatus(-1), 'not_assessed');
  assert.equal(determineMasteryStatus(50), 'developing');
  assert.equal(determineMasteryStatus(75), 'competent');
  assert.equal(determineMasteryStatus(92), 'mastered');
});

test('evaluateQuestionAnswer handles multiple choice questions', () => {
  const mcq: QuestionData = {
    id: 'q1',
    courseId: 'c1',
    topicId: 't1',
    type: 'multiple_choice',
    prompt: 'What is 2+2?',
    difficulty: 'easy',
    points: 2,
    status: 'approved',
    options: [
      { id: 'opt-a', text: '3', isCorrect: false },
      { id: 'opt-b', text: '4', isCorrect: true },
      { id: 'opt-c', text: '5', isCorrect: false },
    ],
    createdAt: '',
    updatedAt: '',
  };

  const correctRes = evaluateQuestionAnswer(mcq, 'opt-b');
  assert.equal(correctRes.isCorrect, true);
  assert.equal(correctRes.score, 2);

  const wrongRes = evaluateQuestionAnswer(mcq, 'opt-a');
  assert.equal(wrongRes.isCorrect, false);
  assert.equal(wrongRes.score, 0);
});

test('evaluateQuestionAnswer handles true/false and fill in blank', () => {
  const tf: QuestionData = {
    id: 'q2',
    courseId: 'c1',
    topicId: 't1',
    type: 'true_false',
    prompt: 'Earth is round',
    difficulty: 'easy',
    points: 1,
    status: 'approved',
    correctBool: true,
    createdAt: '',
    updatedAt: '',
  };

  assert.equal(evaluateQuestionAnswer(tf, true).isCorrect, true);
  assert.equal(evaluateQuestionAnswer(tf, false).isCorrect, false);

  const fib: QuestionData = {
    id: 'q3',
    courseId: 'c1',
    topicId: 't1',
    type: 'fill_blank',
    prompt: 'Python was created by Guido van [blank]',
    difficulty: 'medium',
    points: 3,
    status: 'approved',
    acceptedAnswers: ['Rossum', 'van Rossum'],
    caseSensitive: false,
    createdAt: '',
    updatedAt: '',
  };

  assert.equal(evaluateQuestionAnswer(fib, 'rossum').isCorrect, true);
  assert.equal(evaluateQuestionAnswer(fib, 'Torvalds').isCorrect, false);
});

test('getNextAdaptiveQuestion escalates and de-escalates difficulty based on performance', () => {
  const bank: QuestionData[] = [
    { id: 'q-easy-1', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'E1', difficulty: 'easy', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q-med-1', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'M1', difficulty: 'medium', points: 2, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q-hard-1', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'H1', difficulty: 'hard', points: 3, status: 'approved', createdAt: '', updatedAt: '' },
  ];

  // Starting at easy and answering correctly should escalate to medium
  const nextAfterCorrect = getNextAdaptiveQuestion(bank, 'easy', true, ['q-easy-1']);
  assert.equal(nextAfterCorrect?.id, 'q-med-1');

  // Starting at hard and answering incorrectly should de-escalate to medium
  const nextAfterWrong = getNextAdaptiveQuestion(bank, 'hard', false, ['q-hard-1']);
  assert.equal(nextAfterWrong?.id, 'q-med-1');
});

test('computeRemainingSeconds calculates non-negative countdown from UTC deadline', () => {
  const now = Date.parse('2026-12-09T10:00:00Z');
  assert.equal(computeRemainingSeconds('2026-12-09T10:05:30Z', now), 330);
  assert.equal(computeRemainingSeconds('2026-12-09T10:05:30+00:00', now), 330);
  // Naive ISO timestamps without explicit timezone suffix must still be treated as UTC
  assert.equal(computeRemainingSeconds('2026-12-09T10:05:30', now), 330);
  assert.equal(computeRemainingSeconds('2026-12-09T09:59:00Z', now), 0);
  assert.equal(computeRemainingSeconds(null, now), undefined);
  assert.equal(computeRemainingSeconds('not-a-date', now), undefined);
});

test('findFirstUnansweredIndex locates the first unanswered question on resume', () => {
  const questions: QuestionData[] = [
    { id: 'q1', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q1', difficulty: 'easy', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q2', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q2', difficulty: 'medium', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q3', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q3', difficulty: 'hard', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
  ];

  assert.equal(findFirstUnansweredIndex(questions, {}), 0);
  assert.equal(findFirstUnansweredIndex(questions, { q1: true }), 1);
  assert.equal(findFirstUnansweredIndex(questions, { q1: true, q2: false }), 2);
  assert.equal(findFirstUnansweredIndex(questions, { q1: true, q2: false, q3: true }), 0);
});

test('buildInitialAdaptiveSession initializes fresh and resumed 3-question sessions cleanly', () => {
  const questions: QuestionData[] = [
    { id: 'q1', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q1', difficulty: 'easy', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q2', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q2', difficulty: 'medium', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
    { id: 'q3', courseId: 'c1', topicId: 't1', type: 'true_false', prompt: 'Q3', difficulty: 'hard', points: 1, status: 'approved', createdAt: '', updatedAt: '' },
  ];

  // Fresh start at medium -> picks q2 at index 0
  const fresh = buildInitialAdaptiveSession(questions, [], 'medium');
  assert.equal(fresh.sessionQuestions.length, 1);
  assert.equal(fresh.sessionQuestions[0].id, 'q2');
  assert.equal(fresh.currentIndex, 0);

  // Resumed after answering q2 (next target: hard) -> [q2, q3] at index 1
  const resumed = buildInitialAdaptiveSession(
    questions,
    [{ question_id: 'q2', student_response: true, created_at: '2026-12-09T10:00:00Z' }],
    'hard'
  );
  assert.deepEqual(resumed.sessionQuestions.map((q) => q.id), ['q2', 'q3']);
  assert.equal(resumed.currentIndex, 1);

  // All 3 answered -> preserves all 3 and positions at last index
  const completed = buildInitialAdaptiveSession(
    questions,
    [
      { question_id: 'q2', student_response: true, created_at: '2026-12-09T10:00:00Z' },
      { question_id: 'q3', student_response: false, created_at: '2026-12-09T10:01:00Z' },
      { question_id: 'q1', student_response: true, created_at: '2026-12-09T10:02:00Z' },
    ],
    'medium'
  );
  assert.deepEqual(completed.sessionQuestions.map((q) => q.id), ['q2', 'q3', 'q1']);
  assert.equal(completed.currentIndex, 2);
});

test('mapBackendStudentAttemptToAssessmentAttempt maps backend student attempt history items accurately', () => {
  const mapped = mapBackendStudentAttemptToAssessmentAttempt(
    {
      attempt_id: 'att-1',
      assessment_id: 'asm-1',
      assessment_title: '3-Question Adaptive Practice',
      course_id: 'crs-1',
      course_title: 'Distributed Systems',
      score_percent: 67,
      status: 'graded',
      is_passing: false,
      attempt_number: 2,
      started_at: '2026-12-09T09:00:00Z',
      submitted_at: '2026-12-09T09:10:00Z',
    },
    'stu-1',
    'Alex Rivera',
    { 'asm-1': 'top-1' }
  );

  assert.equal(mapped.id, 'att-1');
  assert.equal(mapped.topicId, 'top-1');
  assert.equal(mapped.scorePercent, 67);
  assert.equal(mapped.status, 'completed');
  assert.equal(mapped.rawStatus, 'graded');
  assert.equal(mapped.attemptNumber, 2);
  assert.equal(mapped.isPassing, false);
  assert.equal(mapped.completedAt, '2026-12-09T09:10:00Z');
});
