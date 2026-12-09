import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterLessonResources,
  categorizeQuestionsByLesson,
  categorizeQuestionsByHierarchy,
} from './teacherLogic.ts';
import type {
  Topic,
  Lesson,
  LearningResource,
  QuestionData,
} from '../types/index.ts';

test('filterLessonResources strictly returns resources belonging to the selected lesson', () => {
  const sampleResources: LearningResource[] = [
    {
      id: 'res-1',
      lessonId: 'lesson-1',
      courseId: 'course-1',
      title: 'Python Variables Doc',
      type: 'document',
      contentOrUrl: 'https://docs.python.org',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'res-2',
      lessonId: 'lesson-1',
      courseId: 'course-1',
      title: 'Code Example',
      type: 'code',
      contentOrUrl: 'x = 10',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'res-3',
      lessonId: 'lesson-2',
      courseId: 'course-1',
      title: 'Loops Slides',
      type: 'video',
      contentOrUrl: 'https://video.link',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const l1Res = filterLessonResources(sampleResources, 'lesson-1');
  assert.equal(l1Res.length, 2);
  assert.equal(l1Res[0].id, 'res-1');
  assert.equal(l1Res[1].id, 'res-2');

  const l2Res = filterLessonResources(sampleResources, 'lesson-2');
  assert.equal(l2Res.length, 1);
  assert.equal(l2Res[0].id, 'res-3');

  const emptyRes = filterLessonResources(sampleResources, 'lesson-99');
  assert.equal(emptyRes.length, 0);
});

test('categorizeQuestionsByLesson correctly buckets questions under lesson categories', () => {
  const lessons: Lesson[] = [
    {
      id: 'l-1',
      topicId: 't-1',
      courseId: 'c-1',
      title: 'Lesson 1',
      description: 'Desc 1',
      order: 1,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'l-2',
      topicId: 't-2',
      courseId: 'c-1',
      title: 'Lesson 2',
      description: 'Desc 2',
      order: 2,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const questions: QuestionData[] = [
    {
      id: 'q-1',
      courseId: 'c-1',
      topicId: 't-1',
      lessonId: 'l-1',
      type: 'multiple_choice',
      prompt: 'Q1 prompt',
      difficulty: 'easy',
      points: 1,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'q-2',
      courseId: 'c-1',
      topicId: 't-2',
      lessonId: 'l-2',
      type: 'true_false',
      prompt: 'Q2 prompt',
      difficulty: 'medium',
      points: 2,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'q-3',
      courseId: 'c-1',
      topicId: 't-unmapped',
      type: 'short_answer',
      prompt: 'General course question',
      difficulty: 'hard',
      points: 3,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const { byLesson, generalQuestions } = categorizeQuestionsByLesson(lessons, questions);

  assert.equal(byLesson.get('l-1')?.length, 1);
  assert.equal(byLesson.get('l-1')?.[0].id, 'q-1');
  assert.equal(byLesson.get('l-2')?.length, 1);
  assert.equal(byLesson.get('l-2')?.[0].id, 'q-2');
  assert.equal(generalQuestions.length, 1);
  assert.equal(generalQuestions[0].id, 'q-3');
});

test('categorizeQuestionsByHierarchy strictly enforces Course -> Topic -> Lesson hierarchy', () => {
  const topics: Topic[] = [
    {
      id: 't-1',
      courseId: 'c-1',
      title: 'Topic 1: Syntax',
      description: 'Syntax desc',
      order: 1,
      prerequisiteTopicIds: [],
      masteryThreshold: 75,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 't-2',
      courseId: 'c-1',
      title: 'Topic 2: Control',
      description: 'Control desc',
      order: 2,
      prerequisiteTopicIds: ['t-1'],
      masteryThreshold: 75,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const lessons: Lesson[] = [
    {
      id: 'l-1a',
      topicId: 't-1',
      courseId: 'c-1',
      title: 'Lesson 1A: Variables',
      description: 'Variables',
      order: 1,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'l-1b',
      topicId: 't-1',
      courseId: 'c-1',
      title: 'Lesson 1B: Strings',
      description: 'Strings',
      order: 2,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'l-2a',
      topicId: 't-2',
      courseId: 'c-1',
      title: 'Lesson 2A: Branching',
      description: 'Branching',
      order: 1,
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const questions: QuestionData[] = [
    {
      id: 'q-1a',
      courseId: 'c-1',
      topicId: 't-1',
      lessonId: 'l-1a',
      type: 'multiple_choice',
      prompt: 'Q 1A',
      difficulty: 'easy',
      points: 1,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'q-1b',
      courseId: 'c-1',
      topicId: 't-1',
      lessonId: 'l-1b',
      type: 'true_false',
      prompt: 'Q 1B',
      difficulty: 'medium',
      points: 2,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'q-1-gen',
      courseId: 'c-1',
      topicId: 't-1',
      type: 'fill_blank',
      prompt: 'Q 1 General',
      difficulty: 'easy',
      points: 1,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    {
      id: 'q-2a',
      courseId: 'c-1',
      topicId: 't-2',
      lessonId: 'l-2a',
      type: 'matching',
      prompt: 'Q 2A',
      difficulty: 'hard',
      points: 3,
      status: 'approved',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  ];

  const { topicGroups, generalCourseQuestions } = categorizeQuestionsByHierarchy(
    topics,
    lessons,
    questions
  );

  assert.equal(topicGroups.length, 2);

  // Topic 1
  const tg1 = topicGroups[0];
  assert.equal(tg1.topic.id, 't-1');
  assert.equal(tg1.lessonGroups.length, 2);
  assert.equal(tg1.lessonGroups[0].lesson.id, 'l-1a');
  assert.equal(tg1.lessonGroups[0].questions.length, 1);
  assert.equal(tg1.lessonGroups[0].questions[0].id, 'q-1a');

  assert.equal(tg1.lessonGroups[1].lesson.id, 'l-1b');
  assert.equal(tg1.lessonGroups[1].questions.length, 1);
  assert.equal(tg1.lessonGroups[1].questions[0].id, 'q-1b');

  assert.equal(tg1.topicGeneralQuestions.length, 1);
  assert.equal(tg1.topicGeneralQuestions[0].id, 'q-1-gen');

  // Topic 2
  const tg2 = topicGroups[1];
  assert.equal(tg2.topic.id, 't-2');
  assert.equal(tg2.lessonGroups.length, 1);
  assert.equal(tg2.lessonGroups[0].lesson.id, 'l-2a');
  assert.equal(tg2.lessonGroups[0].questions.length, 1);
  assert.equal(tg2.lessonGroups[0].questions[0].id, 'q-2a');

  assert.equal(generalCourseQuestions.length, 0);
});
