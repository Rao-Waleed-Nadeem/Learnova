/**
 * Assessment and Server-Authoritative Grading API Client (SSD-04, FR-ASM-01 - FR-ASM-09).
 * Communicates with backend endpoints (/api/v1/assessments/*, /api/v1/attempts/*).
 */

import { authApi } from './authApi.ts';
import type { AssessmentAttempt, QuestionData } from '../../types/index.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

export function mapBackendAttemptQuestionToQuestionData(
  sq: Record<string, any>,
  courseId: string,
  topicId = ''
): QuestionData {
  const payload = sq.payload || {};
  const qType = sq.type || 'multiple_choice';
  const nowIso = new Date().toISOString();

  const options =
    qType === 'multiple_choice' && Array.isArray(payload.options)
      ? payload.options.map((opt: any) => ({
          id: String(opt.id),
          text: String(opt.text || ''),
          isCorrect: false,
        }))
      : undefined;

  const matchingLeftItems =
    qType === 'matching' && Array.isArray(payload.left_items)
      ? payload.left_items.map((item: any) => ({
          id: String(item.id),
          text: String(item.text || ''),
        }))
      : undefined;

  const matchingRightOptions =
    qType === 'matching' && Array.isArray(payload.right_items)
      ? payload.right_items
          .map((item: any) => String(item.text || ''))
          .sort((a: string, b: string) => a.localeCompare(b))
      : undefined;

  return {
    id: String(sq.id),
    courseId: sq.course_id ? String(sq.course_id) : courseId,
    topicId: sq.topic_id ? String(sq.topic_id) : topicId,
    type: qType,
    prompt: String(sq.prompt || ''),
    difficulty: sq.difficulty || 'medium',
    points: Number(sq.points) || 1,
    status: 'approved',
    options,
    isMultipleCorrectAllowed:
      qType === 'multiple_choice' ? Boolean(payload.is_multiple_correct_allowed) : undefined,
    matchingLeftItems,
    matchingRightOptions,
    createdAt: sq.created_at || nowIso,
    updatedAt: sq.updated_at || nowIso,
  };
}

export interface BackendAttemptResponseItem {
  id: string;
  attempt_id: string;
  question_id: string;
  question_version: number;
  student_response: any;
  is_correct?: boolean | null;
  points_awarded?: number | null;
  points_possible: number;
  response_time_seconds?: number | null;
  feedback?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BackendAssessmentAttemptResponse {
  id: string;
  assessment_id: string;
  student_id: string;
  enrollment_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'graded' | 'pending_manual_review' | 'expired';
  started_at: string;
  deadline_at?: string | null;
  current_difficulty?: 'easy' | 'medium' | 'hard' | null;
  max_score: number;
  questions: Array<Record<string, any>>;
  responses: BackendAttemptResponseItem[];
  created_at: string;
}

export interface BackendAssessmentResultResponse {
  id: string;
  assessment_id: string;
  student_id: string;
  enrollment_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'graded' | 'pending_manual_review' | 'expired';
  started_at: string;
  submitted_at?: string | null;
  completed_at?: string | null;
  score?: number | null;
  max_score: number;
  score_percent?: number | null;
  passed?: boolean | null;
  responses: BackendAttemptResponseItem[];
  created_at: string;
}

export interface BackendAdaptiveNextQuestionResponse {
  attempt_id: string;
  current_difficulty: 'easy' | 'medium' | 'hard';
  question?: Record<string, any> | null;
}

export interface BackendStudentAttemptListItem {
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  course_id: string;
  course_title: string;
  score_percent?: number | null;
  status: 'in_progress' | 'submitted' | 'graded' | 'pending_manual_review' | 'expired' | 'abandoned' | string;
  is_passing?: boolean | null;
  attempt_number: number;
  started_at: string;
  submitted_at?: string | null;
}

export interface BackendStudentAttemptsListResponse {
  items: BackendStudentAttemptListItem[];
  total: number;
  limit: number;
  offset: number;
}

export function mapBackendStudentAttemptToAssessmentAttempt(
  item: BackendStudentAttemptListItem,
  learnerId = '',
  learnerName = 'Student',
  topicIdByAssessmentId?: Record<string, string>
): AssessmentAttempt {
  const isInProgress = item.status === 'in_progress';
  return {
    id: String(item.attempt_id),
    learnerId,
    learnerName,
    assessmentId: String(item.assessment_id),
    assessmentTitle: String(item.assessment_title || 'Assessment'),
    courseId: String(item.course_id),
    topicId: (topicIdByAssessmentId && topicIdByAssessmentId[String(item.assessment_id)]) || '',
    scorePercent:
      item.score_percent !== null && item.score_percent !== undefined
        ? Math.round(Number(item.score_percent))
        : 0,
    status: isInProgress ? 'in_progress' : 'completed',
    completedAt: item.submitted_at || item.started_at,
    rawStatus: item.status,
    attemptNumber: item.attempt_number,
    startedAt: item.started_at,
    isPassing: item.is_passing ?? null,
  };
}

class AssessmentApiClient {
  /**
   * List assessments for a course.
   */
  public async listAssessments(courseId: string, topicId?: string, type?: string): Promise<any[]> {
    let url = `/assessments?course_id=${courseId}`;
    if (topicId) url += `&topic_id=${topicId}`;
    if (type) url += `&type=${type}`;
    return authApi.request<any[]>(url, {
      method: 'GET',
    });
  }

  /**
   * Start a new assessment attempt for an enrolled student.
   */
  public async startAttempt(
    assessmentId: string,
    initialDifficulty?: 'easy' | 'medium' | 'hard'
  ): Promise<BackendAssessmentAttemptResponse> {
    return authApi.request<BackendAssessmentAttemptResponse>(`/assessments/${assessmentId}/attempts`, {
      method: 'POST',
      body: JSON.stringify({
        initial_difficulty: initialDifficulty,
      }),
    });
  }

  /**
   * Retrieve active attempt details and secure questions projection.
   */
  public async getAttempt(attemptId: string): Promise<BackendAssessmentAttemptResponse> {
    return authApi.request<BackendAssessmentAttemptResponse>(`/attempts/${attemptId}`, {
      method: 'GET',
    });
  }

  /**
   * Idempotently record an interim answer for a question during an attempt.
   */
  public async recordResponse(
    attemptId: string,
    questionId: string,
    response: any,
    responseTimeSeconds?: number
  ): Promise<BackendAttemptResponseItem> {
    return authApi.request<BackendAttemptResponseItem>(`/attempts/${attemptId}/responses/${questionId}`, {
      method: 'PUT',
      body: JSON.stringify({
        student_response: response,
        response_time_seconds: responseTimeSeconds || 0,
      }),
    });
  }

  /**
   * Request next adaptive practice question dynamically selected by the backend.
   */
  public async getNextAdaptiveQuestion(attemptId: string): Promise<BackendAdaptiveNextQuestionResponse> {
    return authApi.request<BackendAdaptiveNextQuestionResponse>(`/attempts/${attemptId}/next-question`, {
      method: 'POST',
    });
  }

  /**
   * Finalize and submit attempt for server-authoritative grading.
   */
  public async submitAttempt(attemptId: string): Promise<BackendAssessmentResultResponse> {
    return authApi.request<BackendAssessmentResultResponse>(`/attempts/${attemptId}/submit`, {
      method: 'POST',
    });
  }

  /**
   * Retrieve graded result, scores, and feedback for a finalized attempt.
   */
  public async getAttemptResult(attemptId: string): Promise<BackendAssessmentResultResponse> {
    return authApi.request<BackendAssessmentResultResponse>(`/attempts/${attemptId}/result`, {
      method: 'GET',
    });
  }

  /**
   * Retrieve paginated assessment attempt history for the authenticated student.
   */
  public async listMyAttempts(
    courseId?: string,
    limit = 100,
    offset = 0
  ): Promise<BackendStudentAttemptsListResponse> {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (courseId) {
      params.set('course_id', courseId);
    }
    return authApi.request<BackendStudentAttemptsListResponse>(
      `/students/me/attempts?${params.toString()}`,
      {
        method: 'GET',
      }
    );
  }
}

export const assessmentApi = new AssessmentApiClient();
