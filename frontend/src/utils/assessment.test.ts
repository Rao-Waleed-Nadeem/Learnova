import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateQuestion,
  calculateAssessmentTotalPoints,
  calculateAcademicMastery,
  type QuestionData
} from './assessment.ts';
import {
  isUuid,
  mapBackendAttemptQuestionToQuestionData,
} from '../services/api/assessmentApi.ts';

test('validateQuestion rejects empty prompt', () => {
  const issues = validateQuestion({
    prompt: '',
    courseId: 'c1',
    topicId: 't1',
    type: 'multiple_choice',
  });
  assert.ok(issues.some(i => i.field === 'prompt'));
});

test('validateQuestion verifies multiple choice requirements', () => {
  const noCorrect = validateQuestion({
    prompt: 'What is a variable?',
    courseId: 'c1',
    topicId: 't1',
    type: 'multiple_choice',
    options: [
      { id: '1', text: 'Storage container', isCorrect: false },
      { id: '2', text: 'Loop construct', isCorrect: false }
    ]
  });
  assert.ok(noCorrect.some(i => i.message.includes('marked as correct')));

  const valid = validateQuestion({
    prompt: 'What is a variable?',
    courseId: 'c1',
    topicId: 't1',
    type: 'multiple_choice',
    options: [
      { id: '1', text: 'A named storage location', isCorrect: true },
      { id: '2', text: 'A loop keyword', isCorrect: false }
    ]
  });
  assert.equal(valid.length, 0);
});

test('validateQuestion verifies true/false requires selection', () => {
  const missing = validateQuestion({
    prompt: 'Python is a compiled-only language.',
    courseId: 'c1',
    topicId: 't1',
    type: 'true_false',
  });
  assert.ok(missing.some(i => i.field === 'correctBool'));

  const valid = validateQuestion({
    prompt: 'Python is interpreted.',
    courseId: 'c1',
    topicId: 't1',
    type: 'true_false',
    correctBool: true
  });
  assert.equal(valid.length, 0);
});

test('validateQuestion allows matching question without prompt when pairs are valid', () => {
  const validMatching = validateQuestion({
    prompt: '', // No prompt required for matching questions per Requirement C!
    courseId: 'c1',
    topicId: 't1',
    type: 'matching',
    matchingPairs: [
      { id: '1', left: 'HTML', right: 'Markup language' },
      { id: '2', left: 'CSS', right: 'Styling language' },
    ],
  });
  assert.equal(validMatching.length, 0);

  const invalidMatching = validateQuestion({
    prompt: '',
    courseId: 'c1',
    topicId: 't1',
    type: 'matching',
    matchingPairs: [
      { id: '1', left: 'HTML', right: '' }, // empty right item
    ],
  });
  assert.ok(invalidMatching.some(i => i.field === 'matchingPairs'));
});

test('calculateAssessmentTotalPoints aggregates point totals', () => {
  const qList: QuestionData[] = [
    { id: '1', points: 5 } as any,
    { id: '2', points: 10 } as any,
    { id: '3', points: 2 } as any,
  ];
  assert.equal(calculateAssessmentTotalPoints(qList), 17);
});

test('calculateAcademicMastery strictly ignores in_progress attempts', () => {
  const attempts = [
    { topicId: 't1', status: 'completed' as const, scorePercent: 80 },
    { topicId: 't1', status: 'completed' as const, scorePercent: 90 },
    { topicId: 't1', status: 'in_progress' as const, scorePercent: 30 }, // must NOT be counted!
    { topicId: 't2', status: 'completed' as const, scorePercent: 50 },
  ];
  const result = calculateAcademicMastery(attempts, 't1');
  assert.equal(result.completedCount, 2);
  assert.equal(result.masteryPercent, 85);
});

test('isUuid recognizes valid UUID strings only', () => {
  assert.equal(isUuid('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isUuid('asm-1700000000000'), false);
  assert.equal(isUuid(''), false);
  assert.equal(isUuid(null), false);
});

test('mapBackendAttemptQuestionToQuestionData maps MCQ and matching projections without answer keys', () => {
  const mcq = mapBackendAttemptQuestionToQuestionData(
    {
      id: 'q-mcq-1',
      type: 'multiple_choice',
      difficulty: 'medium',
      points: 3,
      prompt: 'Select all prime numbers.',
      payload: {
        is_multiple_correct_allowed: true,
        options: [
          { id: 'o1', text: '2' },
          { id: 'o2', text: '4' },
        ],
      },
    },
    'course-1',
    'topic-1'
  );
  assert.equal(mcq.id, 'q-mcq-1');
  assert.equal(mcq.isMultipleCorrectAllowed, true);
  assert.equal(mcq.options?.length, 2);
  assert.equal(mcq.options?.every((o) => o.isCorrect === false), true);

  const matching = mapBackendAttemptQuestionToQuestionData(
    {
      id: 'q-match-1',
      type: 'matching',
      difficulty: 'hard',
      points: 4,
      prompt: 'Match protocols',
      payload: {
        left_items: [
          { id: 'p1', text: 'HTTP' },
          { id: 'p2', text: 'SSH' },
        ],
        right_items: [
          { id: 'p1', text: 'Web traffic' },
          { id: 'p2', text: 'Encrypted shell' },
        ],
      },
    },
    'course-1'
  );
  assert.deepEqual(matching.matchingLeftItems, [
    { id: 'p1', text: 'HTTP' },
    { id: 'p2', text: 'SSH' },
  ]);
  // Sorted alphabetically so order never leaks answer pairing
  assert.deepEqual(matching.matchingRightOptions, ['Encrypted shell', 'Web traffic']);
  assert.equal(matching.matchingPairs, undefined);

  const tf = mapBackendAttemptQuestionToQuestionData(
    {
      id: 'q-tf-1',
      type: 'true_false',
      difficulty: 'easy',
      points: 1,
      prompt: 'Water boils at 100C at 1 atm.',
      payload: {},
    },
    'course-1'
  );
  assert.equal(tf.type, 'true_false');
  assert.equal(tf.correctBool, undefined);
});
