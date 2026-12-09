import React, { useState, useEffect, useRef } from 'react';
import { Assessment, QuestionData, Difficulty } from '../../types';
import { AssessmentPlayerShell } from '../../components/student/AssessmentPlayerShell';
import { QuestionRenderer } from '../../components/student/QuestionRenderer';
import {
  evaluateQuestionAnswer,
  getNextAdaptiveQuestion,
  determineMasteryStatus,
  isQuestionAnswerProvided,
  computeRemainingSeconds,
  findFirstUnansweredIndex,
  buildInitialAdaptiveSession,
} from '../../utils/studentLogic';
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

  const offlinePool = React.useMemo(() => {
    if (!assessment) return [];
    const courseQuestions = questions.filter((q) => q.courseId === assessment.courseId && q.status === 'approved');
    if (assessment.questionIds && assessment.questionIds.length > 0) {
      const idSet = new Set(assessment.questionIds);
      const scoped = courseQuestions.filter((q) => idSet.has(q.id));
      if (scoped.length > 0) return scoped;
    }
    return courseQuestions;
  }, [assessment, questions]);

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [attemptLoading, setAttemptLoading] = useState<boolean>(isBackendMode);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [backendDifficulty, setBackendDifficulty] = useState<Difficulty>('medium');
  const [totalAttemptQuestions, setTotalAttemptQuestions] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | undefined>(undefined);
  const startedIdRef = useRef<string | null>(null);

  const [sessionQuestions, setSessionQuestions] = useState<QuestionData[]>(() => {
    if (isBackendMode || !assessment) return [];
    const startQ = offlinePool.find((q) => q.difficulty === 'medium') || offlinePool[0];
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
      const initialDiff = (attempt.current_difficulty as Difficulty) || 'medium';
      setBackendDifficulty(initialDiff);
      setRemainingSeconds(computeRemainingSeconds(attempt.deadline_at));

      const restored: Record<string, any> = {};
      for (const r of attempt.responses || []) {
        if (r.student_response !== undefined && r.student_response !== null) {
          restored[r.question_id] = r.student_response;
        }
      }
      setAnswers(restored);

      const allMapped = (attempt.questions || []).map((sq) =>
        mapBackendAttemptQuestionToQuestionData(sq, assessment.courseId, assessment.topicId || '')
      );

      if (allMapped.length === 0 && isAdaptiveAssessment) {
        const nextRes = await assessmentApi.getNextAdaptiveQuestion(attempt.id);
        if (!isMounted) return;
        setBackendDifficulty(nextRes.current_difficulty);
        if (nextRes.question) {
          const firstQ = mapBackendAttemptQuestionToQuestionData(
            nextRes.question,
            assessment.courseId,
            assessment.topicId || ''
          );
          setSessionQuestions([firstQ]);
          setTotalAttemptQuestions(1);
          setCurrentIndex(0);
        } else {
          setSessionQuestions([]);
          setTotalAttemptQuestions(0);
        }
        return;
      }

      if (isAdaptiveAssessment) {
        const { sessionQuestions: initialQueue, currentIndex: resumeIdx } = buildInitialAdaptiveSession(
          allMapped,
          attempt.responses || [],
          initialDiff
        );
        setSessionQuestions(initialQueue);
        setTotalAttemptQuestions(allMapped.length);
        setCurrentIndex(resumeIdx);
      } else {
        setSessionQuestions(allMapped);
        setTotalAttemptQuestions(allMapped.length);
        setCurrentIndex(findFirstUnansweredIndex(allMapped, restored));
      }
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
  }, [assessment?.id, assessment?.type, isAdaptiveAssessment, isBackendMode]);

  const targetSessionLength = isBackendMode
    ? Math.max(1, totalAttemptQuestions)
    : Math.max(1, offlinePool.length);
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
    const total = result.responses?.length || totalAttemptQuestions || sessionQuestions.length;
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

  const finalizeOfflineSession = (
    evaluatedMap: Record<string, { isCorrect: boolean; score: number; maxScore: number }>
  ) => {
    let earned = 0;
    let possible = 0;
    let corrects = 0;
    let incorrects = 0;

    for (const q of offlinePool) {
      const ev = evaluatedMap[q.id];
      if (ev) {
        earned += ev.score;
        possible += ev.maxScore;
        if (ev.isCorrect) corrects += 1;
        else incorrects += 1;
      } else {
        possible += q.points || 1;
        incorrects += 1;
      }
    }

    const scorePercent = possible > 0 ? Math.round((earned / possible) * 100) : 0;
    const masteryStatus = determineMasteryStatus(scorePercent);

    onFinishPractice({
      assessmentId: assessment.id,
      scorePercent,
      totalQuestions: offlinePool.length || sessionQuestions.length,
      correctCount: corrects,
      incorrectCount: incorrects,
      masteryStatus,
      xpAwarded: 120,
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
            setSessionQuestions((prev) => {
              const existingIdx = prev.findIndex((q) => q.id === nextQ.id);
              if (existingIdx >= 0) {
                setCurrentIndex(existingIdx);
                return prev;
              }
              setCurrentIndex(prev.length);
              return [...prev, nextQ];
            });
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
        const updatedEvaluations = { ...evaluations, [currentQuestion.id]: evalResult };
        setEvaluations(updatedEvaluations);
        setShowFeedback(true);
      }, 300);
    } else {
      // Step 2: Advance to next question or complete session (offline mode)
      setShowFeedback(false);
      let activeEvaluations = evaluations;
      if (forceSubmit && currentQuestion && isQuestionAnswerProvided(currentAnswer) && !evaluations[currentQuestion.id]) {
        const evalResult = evaluateQuestionAnswer(currentQuestion, currentAnswer);
        activeEvaluations = { ...evaluations, [currentQuestion.id]: evalResult };
        setEvaluations(activeEvaluations);
      }

      if (isLastQuestion || forceSubmit) {
        finalizeOfflineSession(activeEvaluations);
      } else {
        const lastEval = activeEvaluations[currentQuestion.id];
        const usedIds = sessionQuestions.map((q) => q.id);
        const nextQ = getNextAdaptiveQuestion(
          offlinePool,
          currentQuestion.difficulty as Difficulty,
          lastEval?.isCorrect ?? null,
          usedIds
        );

        if (nextQ) {
          setSessionQuestions((prev) => [...prev, nextQ]);
          setCurrentIndex((prev) => prev + 1);
        } else {
          finalizeOfflineSession(activeEvaluations);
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
      type={assessment.type}
      currentQuestionIndex={currentIndex}
      totalQuestions={targetSessionLength}
      timeLimitMinutes={assessment.timeLimitMinutes}
      remainingSeconds={remainingSeconds}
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
