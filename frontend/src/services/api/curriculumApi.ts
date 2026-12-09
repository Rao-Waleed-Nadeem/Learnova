/**
 * Curriculum and Lesson Workspace API Client (SSD-01, SSD-03, FR-CRS-06).
 * Communicates with backend endpoints (/api/v1/lessons/*, /api/v1/resources/*).
 */

import { authApi } from './authApi';
import { LessonCompletion } from '../../types';

export interface BackendLessonCompletionResponse {
  id: string;
  enrollment_id: string;
  student_id: string;
  course_id: string;
  topic_id: string;
  lesson_id: string;
  completed_at: string;
  progress_percent?: number | null;
}

export interface ResourceActivityPayload {
  event_type: 'view' | 'read' | 'watch' | 'complete';
  duration_seconds?: number;
}

export interface BackendResourceActivityResponse {
  id: string;
  enrollment_id?: string | null;
  student_id: string;
  resource_id: string;
  event_type: string;
  duration_seconds: number;
  occurred_at: string;
  created_at: string;
}

export interface BackendLessonDetailResponse {
  id: string;
  topic_id: string;
  course_id?: string | null;
  title: string;
  description?: string | null;
  order: number;
  resources: Array<{
    id: string;
    lesson_id: string;
    course_id?: string | null;
    title: string;
    type: 'document' | 'video' | 'markdown' | 'code' | 'link';
    content_or_url: string;
    file_size_bytes?: number | null;
    is_uploaded_file?: boolean;
    original_filename?: string | null;
    download_url?: string | null;
    created_at: string;
    updated_at?: string | null;
  }>;
  created_at: string;
  updated_at: string;
}

export function mapBackendCompletionToCompletion(c: BackendLessonCompletionResponse): LessonCompletion {
  return {
    id: c.id,
    studentId: c.student_id,
    courseId: c.course_id,
    topicId: c.topic_id,
    lessonId: c.lesson_id,
    completedAt: c.completed_at,
  };
}

export interface ResourcePreviewResponse {
  preview_type: 'pdf' | 'image' | 'text' | 'slides' | 'document' | 'spreadsheet' | 'unsupported';
  filename: string;
  extension: string;
  text?: string;
  slides?: Array<{ slide_number: number; lines: string[] }>;
  paragraphs?: string[];
  sheets?: Array<{ name: string; rows: string[][] }>;
  message?: string;
}

class CurriculumApiClient {
  /**
   * Retrieve all recorded lesson completions for the authenticated student.
   */
  public async getLessonCompletions(courseId?: string): Promise<BackendLessonCompletionResponse[]> {
    const url = courseId
      ? `/students/me/lesson-completions?course_id=${courseId}`
      : '/students/me/lesson-completions';
    return authApi.request<BackendLessonCompletionResponse[]>(url, {
      method: 'GET',
    });
  }

  /**
   * Retrieve authoritative lesson details, introduction, and resources from the database (SSD-03, FR-CRS-06).
   */
  public async getLesson(lessonId: string): Promise<BackendLessonDetailResponse> {
    return authApi.request<BackendLessonDetailResponse>(`/lessons/${lessonId}`, {
      method: 'GET',
    });
  }

  /**
   * Idempotently mark a lesson as completed on the authoritative backend.
   */
  public async completeLesson(lessonId: string): Promise<BackendLessonCompletionResponse> {
    return authApi.request<BackendLessonCompletionResponse>(`/lessons/${lessonId}/complete`, {
      method: 'POST',
    });
  }

  /**
   * Record student study activity/interaction on a learning resource.
   */
  public async recordResourceActivity(
    resourceId: string,
    payload: ResourceActivityPayload
  ): Promise<BackendResourceActivityResponse> {
    return authApi.request<BackendResourceActivityResponse>(`/resources/${resourceId}/activity`, {
      method: 'POST',
      body: JSON.stringify({
        event_type: payload.event_type,
        duration_seconds: payload.duration_seconds || 0,
      }),
    });
  }

  /**
   * Download or preview an uploaded learning resource file with authenticated credentials.
   */
  public async downloadResource(
    resourceId: string,
    inline = false
  ): Promise<{ blob: Blob; filename: string; contentType: string }> {
    const query = inline ? '?inline=true' : '';
    return authApi.requestBlob(`/resources/${resourceId}/download${query}`, {
      method: 'GET',
    });
  }

  /**
   * Fetch structured inline preview data (PPTX slides, DOCX paragraphs, XLSX sheets, text/md/csv, or PDF/image metadata).
   */
  public async previewResource(resourceId: string): Promise<ResourcePreviewResponse> {
    return authApi.request<ResourcePreviewResponse>(`/resources/${resourceId}/preview`, {
      method: 'GET',
    });
  }
}

export const curriculumApi = new CurriculumApiClient();
