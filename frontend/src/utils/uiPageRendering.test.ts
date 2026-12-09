import { describe, it } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { storage, CURRENT_ADMIN, CURRENT_TEACHER, CURRENT_STUDENT } from '../services/storageService.ts';
import { Course, Topic, Lesson, Assessment, QuestionData, AssessmentAttempt, LearningResource } from '../types/index.ts';
import { mapBackendResourceToResource } from '../services/api/coursesApi.ts';
import { mapBackendProfileToProfile } from '../services/api/gamificationApi.ts';

// Student Portal Pages
import { StudentDashboardPage } from '../pages/student/StudentDashboardPage.tsx';
import { CourseCatalogPage } from '../pages/student/CourseCatalogPage.tsx';
import { CourseLearningMapPage } from '../pages/student/CourseLearningMapPage.tsx';
import { LessonWorkspacePage } from '../pages/student/LessonWorkspacePage.tsx';
import { AdaptivePracticePlayerPage } from '../pages/student/AdaptivePracticePlayerPage.tsx';
import { ProgressAnalyticsPage } from '../pages/student/ProgressAnalyticsPage.tsx';
import { AchievementsBadgesPage } from '../pages/student/AchievementsBadgesPage.tsx';
import { LeaderboardPage } from '../pages/student/LeaderboardPage.tsx';
import { ProfileSettingsPage } from '../pages/student/ProfileSettingsPage.tsx';

// Admin Portal Pages
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage.tsx';
import { UserManagementPage } from '../pages/admin/UserManagementPage.tsx';
import { RolesAccessPage } from '../pages/admin/RolesAccessPage.tsx';
import { SecurityAuditLogPage } from '../pages/admin/SecurityAuditLogPage.tsx';
import { SystemHealthPage } from '../pages/admin/SystemHealthPage.tsx';
import { CourseOversightPage } from '../pages/admin/CourseOversightPage.tsx';
import { AdminProfileSecurityPage } from '../pages/admin/AdminProfileSecurityPage.tsx';

// Teacher Portal Pages & Layout
import { DashboardPage } from '../pages/teacher/DashboardPage.tsx';
import { CoursesPage } from '../pages/teacher/CoursesPage.tsx';
import { CourseOverviewPage } from '../pages/teacher/CourseOverviewPage.tsx';
import { AnalyticsPage } from '../pages/teacher/AnalyticsPage.tsx';
import { TeacherProfilePage } from '../pages/teacher/TeacherProfilePage.tsx';
import { TeacherLayout } from '../components/teacher/TeacherLayout.tsx';
import { StudentLayout } from '../components/student/StudentLayout.tsx';
import { AdminLayout } from '../components/admin/AdminLayout.tsx';

// UI components
import { Button } from '../components/ui/Button.tsx';

describe('UI Rendering & Studio-Grade Micro-Interactions Verification', () => {
  const mockCourse: Course = {
    id: '44444444-4444-4444-4444-444444444444',
    title: 'Introduction to Computer Science & Python',
    description: 'Foundational programming concepts, algorithmic reasoning, control structures.',
    status: 'published',
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-10-18T08:15:00Z',
  };
  const mockTopic: Topic = {
    id: 'a1111111-1111-1111-1111-111111111111',
    courseId: mockCourse.id,
    title: 'Syntax, Variables & Data Types',
    description: 'Core scalar types and arithmetic operators.',
    order: 1,
    masteryThreshold: 0.75,
    prerequisiteTopicIds: [],
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-10-18T08:15:00Z',
  };
  const mockLesson: Lesson = {
    id: 'b1111111-1111-1111-1111-111111111111',
    topicId: mockTopic.id,
    courseId: mockCourse.id,
    title: 'Variables, Expressions & Statements',
    description: 'Syntax fundamentals and variable definitions.',
    order: 1,
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-10-18T08:15:00Z',
  };

  const mockAssessment: Assessment = {
    id: 'asm-11111111-1111-1111-1111-111111111111',
    courseId: mockCourse.id,
    topicId: mockTopic.id,
    title: 'Diagnostic Quiz: Pre-Course Python Proficiency',
    type: 'diagnostic',
    instructions: 'Complete all baseline questions.',
    timeLimitMinutes: 20,
    passingScorePercent: 70,
    questionIds: [],
    status: 'published',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  };

  const courses: Course[] = [mockCourse];
  const topics: Topic[] = [mockTopic];
  const lessons: Lesson[] = [mockLesson];
  const resources = storage.getResources();
  const enrollments = storage.getEnrollments();
  const masteryStates = storage.getMasteryStates();
  const badges = storage.getBadges();
  const attempts = storage.getAttempts();
  const completions = storage.getLessonCompletions();
  const assessments: Assessment[] = [mockAssessment];
  const users = storage.getUsers();
  const auditEvents = storage.getAuditEvents();
  const serviceHealth = storage.getServiceHealth();
  const gamificationProfile = storage.getGamificationProfile();
  const leaderboard = storage.getLeaderboard();
  const candidates = storage.getCandidates();

  describe('Student Portal UI Rendering', () => {
    it('StudentDashboardPage renders cleanly with view-enter-animation and interactive-card', () => {
      const activeEnrollment = {
        id: 'enr-test-1',
        studentId: CURRENT_STUDENT.id,
        courseId: mockCourse.id,
        status: 'active' as const,
        enrolledAt: '2026-10-01T10:00:00Z',
        progressPercent: 25,
      };
      const html = renderToString(
        React.createElement(StudentDashboardPage, {
          currentUser: CURRENT_STUDENT,
          gamificationProfile,
          enrollments: [activeEnrollment],
          courses,
          topics,
          lessons,
          masteryStates,
          badges,
          recentAttempts: attempts,
          assessments,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Resume Lesson') || html.includes('Continue Learning'), 'Must include CTA');
    });

    it('StudentDashboardPage shows empty state and no unenrolled courses when enrollments is empty', () => {
      const html = renderToString(
        React.createElement(StudentDashboardPage, {
          currentUser: CURRENT_STUDENT,
          gamificationProfile,
          enrollments: [],
          courses,
          topics,
          lessons,
          masteryStates,
          badges,
          recentAttempts: attempts,
          assessments,
          onNavigate: () => {},
        })
      );
      const plainText = html.replace(/<!--[\s\S]*?-->/g, '');
      assert.ok(plainText.includes('Start your learning journey'), 'Must show empty-state heading');
      assert.ok(plainText.includes('Browse Course Catalog'), 'Must show catalog CTA');
      assert.ok(!plainText.includes('Resume Lesson'), 'Must not show Resume Lesson for unenrolled courses');
      assert.ok(!plainText.includes('Conditional Logic &amp; Control Flow'), 'Must not show hardcoded recommendation');
      assert.ok(plainText.includes('0 of 0'), 'Mastery snapshot must show 0 of 0 topics');
    });

    it('CourseCatalogPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(CourseCatalogPage, {
          courses,
          topics,
          enrollments,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Explore Course Catalog'), 'Must include page heading');
    });

    it('CourseLearningMapPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(CourseLearningMapPage, {
          courseId: courses[0]?.id || '',
          courses,
          topics,
          lessons,
          resources,
          enrollments,
          masteryStates,
          assessments,
          completedLessonIds: new Set(['les-1']),
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Course Learning Map'), 'Must include page heading');
    });

    it('ProgressAnalyticsPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(ProgressAnalyticsPage, {
          courses,
          topics,
          lessons,
          enrollments,
          masteryStates,
          attempts,
          completions,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Progress &amp; Mastery Analytics') || html.includes('Progress & Mastery Analytics'), 'Must include page heading');
    });

    it('ProgressAnalyticsPage shows empty state and hides unenrolled course metrics when enrollments is empty', () => {
      const html = renderToString(
        React.createElement(ProgressAnalyticsPage, {
          courses,
          topics,
          lessons,
          enrollments: [],
          masteryStates,
          attempts,
          completions,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('No enrolled courses yet'), 'Must show empty-state heading');
      assert.ok(html.includes('Browse Course Catalog'), 'Must show catalog CTA');
      assert.ok(!html.includes('Topic Mastery Matrix'), 'Must not show mastery matrix for unenrolled courses');
    });

    it('ProgressAnalyticsPage displays Assessment History count for enrolled course attempts', () => {
      const sampleAttempts: AssessmentAttempt[] = [
        {
          id: 'att-hist-1',
          learnerId: CURRENT_STUDENT.id,
          learnerName: CURRENT_STUDENT.name,
          assessmentId: mockAssessment.id,
          assessmentTitle: '3-Question Adaptive Practice',
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          scorePercent: 67,
          status: 'completed',
          rawStatus: 'graded',
          attemptNumber: 1,
          completedAt: '2026-12-09T10:00:00Z',
        },
        {
          id: 'att-hist-2',
          learnerId: CURRENT_STUDENT.id,
          learnerName: CURRENT_STUDENT.name,
          assessmentId: mockAssessment.id,
          assessmentTitle: '3-Question Adaptive Practice',
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          scorePercent: 100,
          status: 'completed',
          rawStatus: 'graded',
          attemptNumber: 2,
          completedAt: '2026-12-09T11:00:00Z',
        },
      ];
      const activeEnrollment = {
        id: 'enr-hist-1',
        studentId: CURRENT_STUDENT.id,
        courseId: mockCourse.id,
        status: 'active' as const,
        enrolledAt: '2026-10-01T10:00:00Z',
        progressPercent: 50,
      };
      const html = renderToString(
        React.createElement(ProgressAnalyticsPage, {
          courses,
          topics,
          lessons,
          enrollments: [activeEnrollment],
          masteryStates,
          attempts: sampleAttempts,
          completions,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('Assessment History (<!-- -->2<!-- -->)') || html.includes('Assessment History (2)'), 'Must display exact course attempt count');
    });

    it('AdaptivePracticePlayerPage renders exact authored question count (3 instead of hardcoded 5)', () => {
      const sampleQuestions: QuestionData[] = [
        {
          id: 'q-ad-1',
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          type: 'true_false',
          prompt: 'Adaptive Question 1',
          difficulty: 'easy',
          points: 1,
          status: 'approved',
          correctBool: true,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'q-ad-2',
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          type: 'true_false',
          prompt: 'Adaptive Question 2',
          difficulty: 'medium',
          points: 1,
          status: 'approved',
          correctBool: true,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'q-ad-3',
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          type: 'true_false',
          prompt: 'Adaptive Question 3',
          difficulty: 'hard',
          points: 1,
          status: 'approved',
          correctBool: true,
          createdAt: '',
          updatedAt: '',
        },
      ];
      const threeQuestionAdaptive: Assessment = {
        id: 'asm-ad-3',
        courseId: mockCourse.id,
        topicId: mockTopic.id,
        title: '3-Question Adaptive Assessment',
        type: 'adaptive',
        instructions: 'Answer all 3 questions.',
        questionIds: sampleQuestions.map((q) => q.id),
        status: 'published',
        createdAt: '2026-10-01T10:00:00Z',
        updatedAt: '2026-10-01T10:00:00Z',
      };
      const html = renderToString(
        React.createElement(AdaptivePracticePlayerPage, {
          assessment: threeQuestionAdaptive,
          questions: sampleQuestions,
          onFinishPractice: () => {},
          onExit: () => {},
        })
      );
      assert.ok(html.includes('Adaptive Practice'));
      assert.ok(html.includes('of <!-- -->3') || html.includes('of 3'));
      assert.ok(!html.includes('of <!-- -->5') && !html.includes('of 5'));
    });

    it('LessonWorkspacePage renders Download & Read actions for uploaded backend media resources', () => {
      const mappedUploaded = mapBackendResourceToResource(
        {
          id: 'res-media-1',
          lesson_id: mockLesson.id,
          course_id: mockCourse.id,
          title: 'Lecture Notes',
          type: 'document',
          content_or_url: 'media://resources/c1/l1/abc123_lecture_notes.pdf',
          file_size_bytes: 20480,
          is_uploaded_file: true,
          original_filename: 'lecture_notes.pdf',
          download_url: '/api/v1/resources/res-media-1/download',
          created_at: '2026-12-09T10:00:00Z',
          updated_at: '2026-12-09T10:00:00Z',
        },
        mockCourse.id,
        mockLesson.id
      );
      assert.equal(mappedUploaded.isUploadedFile, true);
      assert.equal(mappedUploaded.originalFilename, 'lecture_notes.pdf');
      assert.equal(mappedUploaded.fileSize, '20.0 KB');

      const html = renderToString(
        React.createElement(LessonWorkspacePage, {
          courseId: mockCourse.id,
          topicId: mockTopic.id,
          lessonId: mockLesson.id,
          courses,
          topics,
          lessons,
          resources: [mappedUploaded as LearningResource],
          isCompleted: false,
          onMarkComplete: () => {},
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('lecture_notes.pdf'));
      assert.ok(html.includes('Download'));
      assert.ok(html.includes('Read'));
      assert.ok(!html.includes('media://resources/'));
    });

    it('AchievementsBadgesPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(AchievementsBadgesPage, {
          badges,
          gamificationProfile,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Achievements &amp; Badges') || html.includes('Achievements & Badges'), 'Must include page heading');
    });

    it('LeaderboardPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(LeaderboardPage, {
          leaderboard,
          currentStudentId: CURRENT_STUDENT.id,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Academic Leaderboard'), 'Must include page heading');
      assert.ok(html.includes('Top Scholars'), 'Must include table header');
    });

    it('ProfileSettingsPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(ProfileSettingsPage, {
          currentUser: CURRENT_STUDENT,
          gamificationProfile,
          onUpdateProfile: () => {},
          onSignOut: () => {},
          onNotify: () => {},
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Profile &amp; Account Settings') || html.includes('Profile & Account Settings'), 'Must include page heading');
    });
  });

  describe('Administrator Portal UI Rendering', () => {
    it('AdminDashboardPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(AdminDashboardPage, {
          users,
          auditEvents,
          serviceHealth,
          onNavigate: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Administration Overview'), 'Must include page heading');
    });

    it('UserManagementPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(UserManagementPage, {
          users,
          currentAdminId: CURRENT_ADMIN.id,
          onNavigate: () => {},
          onRequestRoleChange: () => {},
          onRequestStatusChange: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('User Management'), 'Must include page heading');
    });

    it('RolesAccessPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(RolesAccessPage, {
          users,
          currentAdminId: CURRENT_ADMIN.id,
          onConfirmRoleChange: async () => ({ success: true }),
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Roles &amp; Access Control') || html.includes('Roles & Access Control'), 'Must include page heading');
    });

    it('SecurityAuditLogPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(SecurityAuditLogPage, {
          auditEvents,
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Security Audit Log'), 'Must include page heading');
    });

    it('SystemHealthPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(SystemHealthPage, {
          serviceHealth,
          onRefreshHealth: async () => serviceHealth,
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('System Health &amp; Telemetry') || html.includes('System Health & Telemetry'), 'Must include page heading');
    });

    it('CourseOversightPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(CourseOversightPage, {
          courses,
          topics,
          lessons,
          users,
          enrollments,
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Course &amp; Content Oversight') || html.includes('Course & Content Oversight'), 'Must include page heading');
    });

    it('AdminProfileSecurityPage renders cleanly with view-enter-animation', () => {
      const html = renderToString(
        React.createElement(AdminProfileSecurityPage, {
          currentAdmin: CURRENT_ADMIN,
          onUpdateAdminProfile: () => {},
          onUpdatePassword: async () => ({ success: true }),
          onSignOut: () => {},
          onNotify: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Profile &amp; Security Credentials') || html.includes('Profile & Security Credentials'), 'Must include page heading');
    });
  });

  describe('Teacher Portal UI Rendering', () => {
    it('DashboardPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(DashboardPage, {
          courses,
          assessments,
          candidates,
          attempts,
          onNavigate: () => {},
          onCreateCourse: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Teacher overview'), 'Must include page heading');
      assert.ok(!html.includes('AI Questions Pending Review'), 'Must hide AI Review Queue card');
    });

    it('CoursesPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(CoursesPage, {
          courses,
          topics,
          lessons,
          onNavigate: () => {},
          onSaveCourse: () => {},
          onDeleteCourse: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('Courses'), 'Must include page heading');
    });

    it('CourseOverviewPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(CourseOverviewPage, {
          course: courses[0],
          topics,
          lessons,
          resources,
          assessments,
          onNavigate: () => {},
          onUpdateCourse: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Introduction to Computer Science'), 'Must include course title');
    });

    it('AnalyticsPage renders cleanly with view-enter-animation and interactive-card', () => {
      const html = renderToString(
        React.createElement(AnalyticsPage, {
          courses,
          topics,
          assessments,
          attempts,
          selectedCourseId: courses[0]?.id,
          onNavigate: () => {},
          onNotify: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(html.includes('interactive-card'), 'Must include interactive-card');
      assert.ok(html.includes('Teacher Analytics'), 'Must include page heading');
    });

    it('TeacherLayout renders top section breadcrumb routing tree and workspace view', () => {
      const html = renderToString(
        React.createElement(
          TeacherLayout,
          {
            currentPage: 'curriculum',
            onNavigate: () => {},
            breadcrumbs: [
              { label: 'Courses', page: 'courses' },
              { label: 'Introduction to Computer Science', page: 'course_overview', params: { courseId: 'c-1' } },
              { label: 'Curriculum Editor' },
            ],
            toasts: [],
            onDismissToast: () => {},
          },
          React.createElement('div', null, 'Curriculum Editor Body')
        )
      );

      // Verify breadcrumb routing tree is present in top header
      assert.ok(html.includes('aria-label="Breadcrumb"'), 'Must have breadcrumb navigation');
      assert.ok(html.includes('Faculty'), 'Must have Faculty root breadcrumb');
      assert.ok(html.includes('Courses'), 'Must include Courses crumb');
      assert.ok(html.includes('Introduction to Computer Science'), 'Must include Course title crumb');
      assert.ok(html.includes('Curriculum Editor'), 'Must include active page crumb');
      assert.ok(!html.includes('>AI Review<'), 'Must hide AI Review tab in TeacherLayout sidebar');
      assert.ok(!html.includes('AI Governance'), 'Must hide AI Governance pill in TeacherLayout header');
    });

    it('TeacherProfilePage renders cleanly with view-enter-animation and unified profile controls', () => {
      const html = renderToString(
        React.createElement(TeacherProfilePage, {
          teacherUser: {
            id: CURRENT_TEACHER.id,
            name: CURRENT_TEACHER.name,
            email: CURRENT_TEACHER.email,
            department: CURRENT_TEACHER.department || 'Department of Computer Science',
          },
          assignedCoursesCount: 2,
          onUpdateProfile: () => {},
          onSignOut: () => {},
          onNotify: () => {},
        })
      );
      assert.ok(html.includes('view-enter-animation'), 'Must include view-enter-animation');
      assert.ok(
        html.includes('Profile &amp; Account Settings') || html.includes('Profile & Account Settings'),
        'Must include unified Profile & Account Settings heading'
      );
      assert.ok(html.includes('Security &amp; Password') || html.includes('Security & Password'), 'Must include password section');
    });

    it('StudentLayout, TeacherLayout, and AdminLayout share unified sidebar typography, Profile tab, and top-right User menu', () => {
      const studentHtml = renderToString(
        React.createElement(
          StudentLayout,
          {
            currentPage: 'dashboard',
            onNavigate: () => {},
            currentUser: CURRENT_STUDENT,
            gamificationProfile,
            toasts: [],
          },
          React.createElement('div', null, 'Student Body')
        )
      );

      const teacherHtml = renderToString(
        React.createElement(
          TeacherLayout,
          {
            currentPage: 'overview',
            onNavigate: () => {},
            teacherUser: {
              name: CURRENT_TEACHER.name,
              email: CURRENT_TEACHER.email,
              department: CURRENT_TEACHER.department,
            },
            toasts: [],
            onDismissToast: () => {},
          },
          React.createElement('div', null, 'Teacher Body')
        )
      );

      const adminHtml = renderToString(
        React.createElement(
          AdminLayout,
          {
            currentPage: 'dashboard',
            onNavigate: () => {},
            currentAdmin: CURRENT_ADMIN,
            toasts: [],
            onDismissToast: () => {},
            onSignOut: () => {},
          },
          React.createElement('div', null, 'Admin Body')
        )
      );

      for (const [label, html] of [
        ['StudentLayout', studentHtml],
        ['TeacherLayout', teacherHtml],
        ['AdminLayout', adminHtml],
      ] as const) {
        assert.ok(html.includes('text-sm font-medium'), `${label} must use text-sm font-medium sidebar nav links`);
        assert.ok(html.includes('>Profile<'), `${label} must render the Profile tab in the sidebar`);
        assert.ok(html.includes('command-dock'), `${label} must render the top-right command-dock`);
        assert.ok(html.includes('aria-label="User menu"'), `${label} must render the clickable top-right User menu avatar`);
        assert.ok(html.includes('aria-label="Notifications"'), `${label} must render the Notifications trigger in top bar`);
        assert.ok(html.includes('aria-label="Toggle Design Studio"'), `${label} must render the Design Studio trigger in top bar`);
      }
    });
  });

  describe('UI Button Theme Token Inheritance', () => {
    it('Button primary variant adopts var(--color-primary-600) and var(--color-focus-ring)', () => {
      const html = renderToString(
        React.createElement(Button, { variant: 'primary' }, 'Save Changes')
      );
      assert.ok(html.includes('var(--color-primary-600)'), 'Primary button uses var(--color-primary-600)');
      assert.ok(html.includes('var(--color-focus-ring)'), 'Primary button uses var(--color-focus-ring)');
    });

    it('Button outline variant adopts var(--color-primary-600) and var(--color-primary-100)', () => {
      const html = renderToString(
        React.createElement(Button, { variant: 'outline' }, 'Cancel')
      );
      assert.ok(html.includes('var(--color-primary-600)'), 'Outline button uses var(--color-primary-600)');
      assert.ok(html.includes('var(--color-primary-100)'), 'Outline button uses var(--color-primary-100)');
    });
  });

  describe('Gamification Streak & Sidebar Level Progress', () => {
    it('mapBackendProfileToProfile preserves empty lastActiveDate when null and maps streakDays', () => {
      const mappedNull = mapBackendProfileToProfile({
        student_id: 'stu-1',
        xp: 0,
        level: 1,
        current_level_floor_xp: 0,
        next_level_xp: 250,
        progress_percent: 0,
        streak_days: 0,
        last_active_date: null,
        is_opted_in_leaderboard: false,
      });
      assert.strictEqual(mappedNull.lastActiveDate, '');
      assert.strictEqual(mappedNull.streakDays, 0);

      const mappedActive = mapBackendProfileToProfile({
        student_id: 'stu-1',
        xp: 300,
        level: 2,
        current_level_floor_xp: 250,
        next_level_xp: 600,
        progress_percent: 14,
        streak_days: 4,
        last_active_date: '2026-12-09',
        is_opted_in_leaderboard: true,
      });
      assert.strictEqual(mappedActive.lastActiveDate, '2026-12-09');
      assert.strictEqual(mappedActive.streakDays, 4);
    });

    it('storageService.awardXP progresses, preserves same-day, unlocks badge-streak, and resets on gap', () => {
      if (typeof globalThis.localStorage === 'undefined') {
        const store = new Map<string, string>();
        (globalThis as any).localStorage = {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
          removeItem: (k: string) => { store.delete(k); },
          clear: () => { store.clear(); },
        };
      }
      localStorage.clear();

      const initial = storage.getGamificationProfile();
      assert.strictEqual(initial.streakDays, 0);
      assert.strictEqual(initial.lastActiveDate, '');

      const today = new Date().toISOString().split('T')[0];
      storage.awardXP('lesson_completed', 50, 'Lesson 1');
      let prof = storage.getGamificationProfile();
      assert.strictEqual(prof.streakDays, 1);
      assert.strictEqual(prof.lastActiveDate, today);

      storage.awardXP('lesson_completed', 50, 'Lesson 2');
      prof = storage.getGamificationProfile();
      assert.strictEqual(prof.streakDays, 1);

      const yesterday = new Date(Date.now() - 86_400_000).toISOString().split('T')[0];
      storage.saveGamificationProfile({ ...prof, streakDays: 2, lastActiveDate: yesterday });
      storage.awardXP('practice_completed', 120, 'Practice 1');
      prof = storage.getGamificationProfile();
      assert.strictEqual(prof.streakDays, 3);
      assert.strictEqual(prof.lastActiveDate, today);
      const streakBadge = storage.getBadges().find((b) => b.id === 'badge-streak');
      assert.strictEqual(streakBadge?.isUnlocked, true);

      const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString().split('T')[0];
      storage.saveGamificationProfile({ ...prof, streakDays: 5, lastActiveDate: threeDaysAgo });
      storage.awardXP('lesson_completed', 50, 'Lesson 3');
      prof = storage.getGamificationProfile();
      assert.strictEqual(prof.streakDays, 1);
      assert.strictEqual(prof.lastActiveDate, today);
    });

    it('StudentLayout uses real level math (250 XP -> Level 2, 0/350 XP) and StudentDashboardPage singularizes 1 Day', () => {
      const profile1Day = {
        id: 'gp-1',
        studentId: 'stu-1',
        xp: 250,
        level: 2,
        streakDays: 1,
        lastActiveDate: '2026-12-09',
      };
      const layoutHtml = renderToString(
        React.createElement(StudentLayout, {
          currentPage: 'dashboard',
          onNavigate: () => {},
          currentUser: CURRENT_STUDENT,
          gamificationProfile: profile1Day,
        })
      );
      const cleanLayoutHtml = layoutHtml.replace(/<!-- -->/g, '');
      assert.ok(cleanLayoutHtml.includes('Level 2'));
      assert.ok(cleanLayoutHtml.includes('0 / 350 XP'));

      const dashHtml = renderToString(
        React.createElement(StudentDashboardPage, {
          currentUser: CURRENT_STUDENT,
          gamificationProfile: profile1Day,
          enrollments: [],
          courses: [],
          topics: [],
          lessons: [],
          masteryStates: [],
          badges: [],
          recentAttempts: [],
          assessments: [],
          onNavigate: () => {},
        })
      ).replace(/<!-- -->/g, '');
      assert.ok(dashHtml.includes('1 Day'));
      assert.ok(!dashHtml.includes('1 Days'));
    });
  });
});
