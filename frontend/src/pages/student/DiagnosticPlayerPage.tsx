import React, { useState, useEffect, useRef } from 'react';
import { Assessment, QuestionData } from '../../types';
import { AssessmentPlayerShell } from '../../components/student/AssessmentPlayerShell';
import { QuestionRenderer } from '../../components/student/QuestionRenderer';
import {
  evaluateQuestionAnswer,
  determineMasteryStatus,
  computeRemainingSeconds,
  findFirstUnansweredIndex,
} from '../../utils/studentLogic';
import { authApi } from '../../services/api/authApi';
import {
  assessmentApi,
  isUuid,
  mapBackendAttemptQuestionToQuestionData,
} from '../../services/api/assessmentApi';

interface DiagnosticPlayerPageProps {
  assessment: Assessment;
  questions: QuestionData[];
  onFinishDiagnostic: (result: {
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

export const DiagnosticPlayerPage: React.FC<DiagnosticPlayerPageProps> = ({
  assessment,
  questions,
  onFinishDiagnostic,
  onExit,
}) => {
  const isBackendMode = Boolean(authApi.getAccessToken() && isUuid(assessment?.id));
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [backendQuestions, setBackendQuestions] = useState<QuestionData[]>([]);
  const [attemptLoading, setAttemptLoading] = useState<boolean>(isBackendMode);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | undefined>(undefined);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const startedIdRef = useRef<string | null>(null);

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

    assessmentApi
      .startAttempt(assessment.id)
      .then((attempt) => {
        if (!isMounted) return;
        setAttemptId(attempt.id);
        setRemainingSeconds(computeRemainingSeconds(attempt.deadline_at));
        const mapped = (attempt.questions || []).map((sq) =>
          mapBackendAttemptQuestionToQuestionData(sq, assessment.courseId, assessment.topicId || '')
        );
        setBackendQuestions(mapped);
        const restored: Record<string, any> = {};
        for (const r of attempt.responses || []) {
          if (r.student_response !== undefined && r.student_response !== null) {
            restored[r.question_id] = r.student_response;
          }
        }
        setAnswers(restored);
        setCurrentIndex(findFirstUnansweredIndex(mapped, restored));
      })
      .catch((err: any) => {
        if (!isMounted) return;
        setAttemptError(err?.message || 'Unable to start diagnostic attempt.');
      })
      .finally(() => {
        if (isMounted) setAttemptLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [assessment?.id, isBackendMode]);

  const activeQuestions = isBackendMode
    ? backendQuestions
    : questions.filter((q) => assessment?.questionIds?.includes(q.id));
  const currentQuestion = activeQuestions[currentIndex] || activeQuestions[0];
  const totalQuestions = activeQuestions.length;
  const isLastQuestion = totalQuestions > 0 && currentIndex === totalQuestions - 1;

  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const canSubmit = isAnswerProvided(currentAnswer) && !isSubmitting;

  const handleAnswerChange = (val: any) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }));
  };

  const finalizeBackendAttempt = async (activeAttemptId: string) => {
    const result = await assessmentApi.submitAttempt(activeAttemptId);
    const total = result.responses?.length || totalQuestions;
    const correctCount = (result.responses || []).filter((r) => r.is_correct === true).length;
    const incorrectCount = Math.max(0, total - correctCount);
    const scorePercent = Math.round(Number(result.score_percent ?? 0));
    const masteryStatus = determineMasteryStatus(scorePercent);

    onFinishDiagnostic({
      assessmentId: assessment.id,
      scorePercent,
      totalQuestions: total,
      correctCount,
      incorrectCount,
      masteryStatus,
      xpAwarded: 150,
      fromBackend: true,
    });
  };

  const handleSubmitAnswer = async (forceSubmit = false) => {
    if ((!forceSubmit && !canSubmit) || isSubmitting || !assessment) return;
    setIsSubmitting(true);

    if (isBackendMode && attemptId) {
      try {
        if (currentQuestion && isAnswerProvided(currentAnswer)) {
          await assessmentApi.recordResponse(attemptId, currentQuestion.id, currentAnswer);
        }
        if (isLastQuestion || forceSubmit) {
          await finalizeBackendAttempt(attemptId);
        } else {
          setCurrentIndex((prev) => prev + 1);
        }
      } catch (err: any) {
        setAttemptError(err?.message || 'Failed to save diagnostic response.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setTimeout(() => {
      setIsSubmitting(false);

      if (isLastQuestion || forceSubmit) {
        let earnedPoints = 0;
        let totalPossible = 0;
        let correctCount = 0;
        let incorrectCount = 0;

        for (const q of activeQuestions) {
          const resp = answers[q.id];
          const evalResult = evaluateQuestionAnswer(q, resp);
          earnedPoints += evalResult.score;
          totalPossible += evalResult.maxScore;
          if (evalResult.isCorrect) correctCount += 1;
          else incorrectCount += 1;
        }

        const scorePercent = totalPossible > 0 ? Math.round((earnedPoints / totalPossible) * 100) : 0;
        const masteryStatus = determineMasteryStatus(scorePercent);

        onFinishDiagnostic({
          assessmentId: assessment.id,
          scorePercent,
          totalQuestions,
          correctCount,
          incorrectCount,
          masteryStatus,
          xpAwarded: 150,
        });
      } else {
        setCurrentIndex((prev) => prev + 1);
      }
    }, 350);
  };

  if (attemptLoading) {
    return (
      <div className="p-12 text-center bg-white dark:bg-[#181C24] rounded-2xl border border-gray-200 dark:border-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">Starting diagnostic assessment...</p>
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
      <div className="p-12 text-center bg-white dark:bg-[#181C24] rounded-2xl border border-gray-200 dark:border-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">No questions found in this assessment.</p>
        <button type="button" onClick={onExit} className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer">
          Return to Map
        </button>
      </div>
    );
  }

  return (
    <AssessmentPlayerShell
      title={assessment.title}
      type="diagnostic"
      currentQuestionIndex={currentIndex}
      totalQuestions={totalQuestions}
      timeLimitMinutes={assessment.timeLimitMinutes}
      remainingSeconds={remainingSeconds}
      onTimerExpire={() => handleSubmitAnswer(true)}
      onExit={onExit}
      onSubmitAnswer={() => handleSubmitAnswer(false)}
      isSubmitting={isSubmitting}
      canSubmit={canSubmit}
      isLastQuestion={isLastQuestion}
    >
      <QuestionRenderer
        question={currentQuestion}
        answer={currentAnswer}
        onChangeAnswer={handleAnswerChange}
        disabled={isSubmitting}
      />
    </AssessmentPlayerShell>
  );
};
