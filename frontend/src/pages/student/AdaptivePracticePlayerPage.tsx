import React, { useState, useEffect, useRef } from 'react';
import { Assessment, QuestionData, Difficulty } from '../../types';
import { AssessmentPlayerShell } from '../../components/student/AssessmentPlayerShell';
import { QuestionRenderer } from '../../components/student/QuestionRenderer';
import { evaluateQuestionAnswer, getNextAdaptiveQuestion, determineMasteryStatus } from '../../utils/studentLogic';
import { authApi } from '../../services/api/authApi';
import {
  assessmentApi,
  isUuid,
  mapBackendAttemptQuestionToQuestionData,
} from '../../services/api/assessmentApi';

interface AdaptivePracticePlayerPageProps {
  assessment: Assessment;
  questions: QuestionData[];
  onFinishPractice: (result: {
    assessmentId: string;
    scorePercent: number;
    totalQuestions: number;
    correctCount: number;
    incorrectCount: number;
    masteryStatus: any;
    xpAwarded: number;
    fromBackend?: boolean;
  }) => void;
  onExit: () => void;
}

function isAnswerProvided(val: any): boolean {
  if (val === undefined || val === null || val === '') return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.values(val).some((v) => v !== undefined && v !== '');
  return true;
}

export const AdaptivePracticePlayerPage: React.FC<AdaptivePracticePlayerPageProps> = ({
  assessment,
  questions,
  onFinishPractice,
  onExit,
}) => {
  const isBackendMode = Boolean(authApi.getAccessToken() && isUuid(assessment?.id));
  const isAdaptiveAssessment = assessment?.type === 'adaptive';

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [attemptLoading, setAttemptLoading] = useState<boolean>(isBackendMode);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [backendDifficulty, setBackendDifficulty] = useState<Difficulty>('medium');
  const startedIdRef = useRef<string | null>(null);

  const [sessionQuestions, setSessionQuestions] = useState<QuestionData[]>(() => {
    if (isBackendMode || !assessment) return [];
    const courseQuestions = questions.filter((q) => q.courseId === assessment.courseId && q.status === 'approved');
    const scopedQuestions = assessment.questionIds?.length
      ? courseQuestions.filter((q) => assessment.questionIds.includes(q.id))
      : courseQuestions;
    const pool = scopedQuestions.length > 0 ? scopedQuestions : courseQuestions;
    const startQ = pool.find((q) => q.difficulty === 'medium') || pool[0];
    return startQ ? [startQ] : [];
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [evaluations, setEvaluations] = useState<Record<string, { isCorrect: boolean; score: number; maxScore: number }>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    if (!isBackendMode || !assessment?.id) {
      setAttemptLoading(false);
      return;
    }
    if (startedIdRef.current === assessment.id) return;
    startedIdRef.current = assessment.id;

    let isMounted = true;
    setAttemptLoading(true);
    setAttemptError(null);

    const initAttempt = async () => {
      const attempt = await assessmentApi.startAttempt(assessment.id, 'medium');
      if (!isMounted) return;
      setAttemptId(attempt.id);
      setBackendDifficulty((attempt.current_difficulty as Difficulty) || 'medium');

      let mapped = (attempt.questions || []).map((sq) =>
        mapBackendAttemptQuestionToQuestionData(sq, assessment.courseId, assessment.topicId || '')
      );

      if (mapped.length === 0 && assessment.type === 'adaptive') {
        const nextRes = await assessmentApi.getNextAdaptiveQuestion(attempt.id);
        if (!isMounted) return;
        setBackendDifficulty(nextRes.current_difficulty);
        if (nextRes.question) {
          mapped = [
            mapBackendAttemptQuestionToQuestionData(
              nextRes.question,
              assessment.courseId,
              assessment.topicId || ''
            ),
          ];
        }
      }

      if (!isMounted) return;
      setSessionQuestions(mapped);

      const restored: Record<string, any> = {};
      for (const r of attempt.responses || []) {
        if (r.student_response !== undefined && r.student_response !== null) {
          restored[r.question_id] = r.student_response;
        }
      }
      setAnswers(restored);
    };

    initAttempt()
      .catch((err: any) => {
        if (!isMounted) return;
        setAttemptError(err?.message || 'Unable to start practice session.');
      })
      .finally(() => {
        if (isMounted) setAttemptLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [assessment?.id, assessment?.type, isBackendMode]);

  const targetSessionLength = isBackendMode
    ? isAdaptiveAssessment
      ? 5
      : Math.max(1, sessionQuestions.length)
    : 5;
  const currentQuestion = sessionQuestions[currentIndex];
  const isLastQuestion = currentIndex >= targetSessionLength - 1;

  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const currentEval = currentQuestion ? evaluations[currentQuestion.id] : undefined;
  const canSubmit = isAnswerProvided(currentAnswer) && !isSubmitting;

  const handleAnswerChange = (val: any) => {
    if (!currentQuestion || showFeedback) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }));
  };

  const finalizeBackendSession = async (activeAttemptId: string) => {
    const result = await assessmentApi.submitAttempt(activeAttemptId);
    const total = result.responses?.length || sessionQuestions.length;
    const corrects = (result.responses || []).filter((r) => r.is_correct === true).length;
    const incorrects = Math.max(0, total - corrects);
    const scorePercent = Math.round(Number(result.score_percent ?? 0));
    const masteryStatus = determineMasteryStatus(scorePercent);

    onFinishPractice({
      assessmentId: assessment.id,
      scorePercent,
      totalQuestions: total,
      correctCount: corrects,
      incorrectCount: incorrects,
      masteryStatus,
      xpAwarded: 120,
      fromBackend: true,
    });
  };

  const handleSubmitOrContinue = async (forceSubmit = false) => {
    if (!forceSubmit && !canSubmit && !showFeedback) return;

    if (isBackendMode && attemptId && assessment) {
      setIsSubmitting(true);
      try {
        if (currentQuestion && isAnswerProvided(currentAnswer)) {
          await assessmentApi.recordResponse(attemptId, currentQuestion.id, currentAnswer);
        }

        if (isLastQuestion || forceSubmit) {
          await finalizeBackendSession(attemptId);
        } else if (isAdaptiveAssessment) {
          const nextRes = await assessmentApi.getNextAdaptiveQuestion(attemptId);
          setBackendDifficulty(nextRes.current_difficulty);
          if (nextRes.question) {
            const nextQ = mapBackendAttemptQuestionToQuestionData(
              nextRes.question,
              assessment.courseId,
              assessment.topicId || ''
            );
            setSessionQuestions((prev) => [...prev, nextQ]);
            setCurrentIndex((prev) => prev + 1);
          } else {
            await finalizeBackendSession(attemptId);
          }
        } else {
          setCurrentIndex((prev) => prev + 1);
        }
      } catch (err: any) {
        setAttemptError(err?.message || 'Failed to record practice response.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!showFeedback && !forceSubmit) {
      // Step 1: Grade current question and show immediate pedagogical feedback (offline mode)
      setIsSubmitting(true);
      setTimeout(() => {
        setIsSubmitting(false);
        const evalResult = evaluateQuestionAnswer(currentQuestion, currentAnswer);
        setEvaluations((prev) => ({ ...prev, [currentQuestion.id]: evalResult }));
        setShowFeedback(true);
      }, 300);
    } else {
      // Step 2: Advance to next question or complete session
      setShowFeedback(false);

      if (isLastQuestion || forceSubmit) {
        let earned = 0;
        let possible = 0;
        let corrects = 0;
        let incorrects = 0;

        for (const q of sessionQuestions) {
          const ev = evaluations[q.id];
          if (ev) {
            earned += ev.score;
            possible += ev.maxScore;
            if (ev.isCorrect) corrects += 1;
            else incorrects += 1;
          }
        }

        const scorePercent = possible > 0 ? Math.round((earned / possible) * 100) : 0;
        const masteryStatus = determineMasteryStatus(scorePercent);

        onFinishPractice({
          assessmentId: assessment.id,
          scorePercent,
          totalQuestions: sessionQuestions.length,
          correctCount: corrects,
          incorrectCount: incorrects,
          masteryStatus,
          xpAwarded: 120,
        });
      } else {
        const lastEval = evaluations[currentQuestion.id];
        const usedIds = sessionQuestions.map((q) => q.id);
        const nextQ = getNextAdaptiveQuestion(
          questions.filter((q) => q.courseId === assessment.courseId && q.status === 'approved'),
          currentQuestion.difficulty as Difficulty,
          lastEval?.isCorrect || false,
          usedIds
        );

        if (nextQ) {
          setSessionQuestions((prev) => [...prev, nextQ]);
          setCurrentIndex((prev) => prev + 1);
        } else {
          onFinishPractice({
            assessmentId: assessment.id,
            scorePercent: 85,
            totalQuestions: sessionQuestions.length,
            correctCount: sessionQuestions.length,
            incorrectCount: 0,
            masteryStatus: 'mastered',
            xpAwarded: 120,
          });
        }
      }
    }
  };

  if (attemptLoading) {
    return (
      <div className="p-12 text-center bg-white dark:bg-[#181C24] rounded-2xl border border-gray-200 dark:border-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">Initializing practice session...</p>
      </div>
    );
  }

  if (attemptError) {
    return (
      <div className="p-12 text-center bg-white dark:bg-[#181C24] rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
        <p className="text-sm font-medium text-red-600 dark:text-red-400">{attemptError}</p>
        <button type="button" onClick={onExit} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer">
          Return to Course
        </button>
      </div>
    );
  }

  if (!assessment || !currentQuestion) {
    return (
      <div className="p-12 text-center bg-white dark:bg-[#181C24] rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">No questions available for this practice session.</p>
        <button type="button" onClick={onExit} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer">
          Return to Course
        </button>
      </div>
    );
  }

  return (
    <AssessmentPlayerShell
      title={assessment.title}
      type="adaptive"
      currentQuestionIndex={currentIndex}
      totalQuestions={targetSessionLength}
      timeLimitMinutes={assessment.timeLimitMinutes}
      onTimerExpire={() => handleSubmitOrContinue(true)}
      onExit={onExit}
      onSubmitAnswer={() => handleSubmitOrContinue(false)}
      isSubmitting={isSubmitting}
      canSubmit={showFeedback || canSubmit}
      isLastQuestion={isBackendMode ? isLastQuestion : isLastQuestion && showFeedback}
    >
      <div className="space-y-4">
        {/* Adaptive Difficulty Indicator Pill */}
        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 pb-2 border-b border-gray-100 dark:border-gray-800">
          <span>
            Current Engine Tier:{' '}
            <strong className="text-indigo-600 dark:text-indigo-400 capitalize">
              {(isBackendMode && isAdaptiveAssessment ? backendDifficulty : currentQuestion.difficulty)} Difficulty
            </strong>
          </span>
          <span className="text-[11px] bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-800">
            {isAdaptiveAssessment ? 'SSD-04 Dynamic Selection' : 'Formative Practice'}
          </span>
        </div>

        <QuestionRenderer
          question={currentQuestion}
          answer={currentAnswer}
          onChangeAnswer={handleAnswerChange}
          disabled={isSubmitting || showFeedback}
          showFeedback={!isBackendMode && showFeedback}
          isCorrect={currentEval?.isCorrect}
        />
      </div>
    </AssessmentPlayerShell>
  );
};
