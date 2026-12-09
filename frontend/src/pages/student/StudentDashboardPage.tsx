import React from 'react';
import {
  Course,
  Topic,
  Lesson,
  Enrollment,
  GamificationProfile,
  StudentUser,
  MasteryState,
  Badge,
  AssessmentAttempt,
  Assessment,
} from '../../types';
import {
  Play,
  ArrowRight,
  Flame,
  Zap,
  Award,
  CheckCircle2,
  Compass,
  Sparkles,
  Layers,
  ChevronRight,
} from 'lucide-react';
import { StudentNavigationPage } from '../../components/student/StudentLayout';

interface StudentDashboardPageProps {
  currentUser: StudentUser;
  gamificationProfile: GamificationProfile;
  enrollments: Enrollment[];
  courses: Course[];
  topics: Topic[];
  lessons: Lesson[];
  masteryStates: MasteryState[];
  badges: Badge[];
  recentAttempts: AssessmentAttempt[];
  assessments?: Assessment[];
  onNavigate: (page: StudentNavigationPage, params?: Record<string, string>) => void;
}

export const StudentDashboardPage: React.FC<StudentDashboardPageProps> = ({
  currentUser,
  gamificationProfile,
  enrollments,
  courses,
  topics,
  lessons,
  masteryStates,
  badges,
  recentAttempts,
  assessments = [],
  onNavigate,
}) => {
  const activeEnrollments = enrollments.filter((e) => e.status === 'active');
  const activeCourseIds = new Set(activeEnrollments.map((e) => e.courseId));
  const enrolledCourseIds = new Set(enrollments.map((e) => e.courseId));
  const primaryCourse = courses.find((c) => activeCourseIds.has(c.id));

  // Find next lesson to study in primary enrolled course
  const courseTopics = primaryCourse ? topics.filter((t) => t.courseId === primaryCourse.id) : [];
  const primaryTopic =
    courseTopics.find((t) => lessons.some((l) => l.topicId === t.id)) || courseTopics[0];
  const topicLessons = primaryTopic ? lessons.filter((l) => l.topicId === primaryTopic.id) : [];
  const nextLesson = topicLessons[0];

  // Scope learning stats and recommendations to enrolled courses
  const enrolledTopics = topics.filter((t) => enrolledCourseIds.has(t.courseId));
  const enrolledMasteryStates = masteryStates.filter((m) => enrolledCourseIds.has(m.courseId));
  const enrolledAttempts = recentAttempts.filter((a) => enrolledCourseIds.has(a.courseId));

  const assessedTopicsCount = enrolledMasteryStates.filter((m) => m.status !== 'not_assessed').length;
  const masteredTopicsCount = enrolledMasteryStates.filter((m) => m.status === 'mastered').length;
  const recentBadge = badges.filter((b) => b.isUnlocked)[0];
  const latestAttempt = enrolledAttempts[0];

  const practiceAssessments = assessments.filter(
    (a) =>
      enrolledCourseIds.has(a.courseId) &&
      (a.type === 'adaptive' || a.type === 'formative') &&
      a.status !== 'archived'
  );
  const masteredTopicIds = new Set(
    enrolledMasteryStates.filter((m) => m.status === 'mastered').map((m) => m.topicId)
  );
  const recommendedAssessment =
    practiceAssessments.find((a) => !masteredTopicIds.has(a.topicId)) || practiceAssessments[0];
  const recommendedTopic = recommendedAssessment
    ? topics.find((t) => t.id === recommendedAssessment.topicId)
    : undefined;

  return (
    <div className="space-y-6 view-enter-animation">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Welcome back, {currentUser.name}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Resume your active coursework or recalibrate skills with targeted practice.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs hover:bg-gray-50 dark:hover:bg-gray-800 text-sm font-semibold text-gray-800 dark:text-gray-200 transition shadow-2xs self-start sm:self-auto cursor-pointer"
        >
          <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>Course Catalog</span>
        </button>
      </div>

      {/* Main Grid: Left Primary Column (8 cols) & Right Insights Column (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Priority 1: CONTINUE LEARNING CARD */}
          {primaryCourse && nextLesson ? (
            <div className="interactive-card p-6 sm:p-7 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 shadow-xs relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
              
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                  Continue Learning
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                  {primaryCourse.title}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-2">
                {nextLesson.title}
              </h2>

              <p className="text-sm text-gray-600 dark:text-gray-300 mb-6 leading-relaxed max-w-2xl">
                Topic: <strong className="text-gray-800 dark:text-gray-200">{primaryTopic?.title}</strong>. {nextLesson.description}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate('lesson', {
                      courseId: primaryCourse.id,
                      topicId: primaryTopic.id,
                      lessonId: nextLesson.id,
                    })
                  }
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition shadow-sm flex items-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume Lesson</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('course_map', { courseId: primaryCourse.id })}
                  className="px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 font-semibold text-sm transition active:scale-[0.98]"
                >
                  Course Map
                </button>
              </div>
            </div>
          ) : primaryCourse ? (
            <div className="interactive-card p-6 sm:p-7 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                  Continue Learning
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                  {primaryCourse.title}
                </span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {primaryCourse.title}
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                  Open your course map to explore syllabus topics and upcoming lessons.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('course_map', { courseId: primaryCourse.id })}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition cursor-pointer active:scale-[0.98]"
              >
                Open Course Map
              </button>
            </div>
          ) : (
            <div className="interactive-card p-8 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center">
                <Compass className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  Start your learning journey
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Discover available university courses in our catalog to begin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition cursor-pointer active:scale-[0.98]"
              >
                Browse Course Catalog
              </button>
            </div>
          )}

          {/* Recommended Next Activity */}
          {recommendedAssessment && (
            <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-blue-50/70 to-indigo-50/50 dark:from-indigo-950/20 dark:to-blue-950/20 border border-indigo-100 dark:border-indigo-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Adaptive Engine Recommendation
                  </span>
                  <h4 className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {recommendedTopic
                      ? `Recalibrate Mastery: ${recommendedTopic.title}`
                      : recommendedAssessment.title}
                  </h4>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                    Targeted practice questions with dynamic difficulty based on your enrolled coursework.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('practice_player', { assessmentId: recommendedAssessment.id })}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#181C24] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition shrink-0 self-start sm:self-auto shadow-2xs cursor-pointer active:scale-[0.98]"
              >
                Start Practice →
              </button>
            </div>
          )}

          {/* My Active Courses Preview */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Active Enrolled Courses ({activeEnrollments.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('my_learning')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeEnrollments.map((enr) => {
                const course = courses.find((c) => c.id === enr.courseId);
                if (!course) return null;
                const cTopics = topics.filter((t) => t.courseId === course.id);
                return (
                  <div
                    key={enr.id}
                    onClick={() => onNavigate('course_map', { courseId: course.id })}
                    className="interactive-card p-5 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 hover:border-indigo-300 dark:hover:border-indigo-700 transition shadow-xs cursor-pointer group flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-2">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {cTopics.length} Curriculum Topics
                        </span>
                        <span>{enr.progressPercent || 0}% Complete</span>
                      </div>
                      <h4 className="text-base font-bold text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition leading-snug">
                        {course.title}
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 line-clamp-2">
                        {course.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                      <div className="w-full bg-gray-100 dark:bg-gray-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300"
                          style={{ width: `${enr.progressPercent || 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Insights Column (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Gamification Strip */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Gamification Stats
              </span>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                All Badges
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Streak */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60">
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 mb-1">
                  <Flame className="w-4 h-4 fill-current" />
                  <span className="text-xs font-semibold">Active Streak</span>
                </div>
                <div className="text-xl font-black text-amber-900 dark:text-amber-200">
                  {gamificationProfile.streakDays} {gamificationProfile.streakDays === 1 ? 'Day' : 'Days'}
                </div>
              </div>

              {/* XP */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/60">
                <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 mb-1">
                  <Zap className="w-4 h-4 fill-current" />
                  <span className="text-xs font-semibold">Level {gamificationProfile.level}</span>
                </div>
                <div className="text-xl font-black text-indigo-900 dark:text-indigo-200">
                  {gamificationProfile.xp} XP
                </div>
              </div>
            </div>

            {/* Recent Achievement */}
            {recentBadge && (
              <div
                onClick={() => onNavigate('achievements')}
                className="interactive-card p-3.5 rounded-xl border border-gray-200/80 dark:border-gray-800/80 bg-gray-50/60 dark:bg-[#1C212B]/70 flex items-center gap-3 cursor-pointer hover:border-indigo-300 transition"
              >
                <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                    {recentBadge.title}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    {recentBadge.description}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Academic Learning Snapshot */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Mastery Snapshot
              </span>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                View Analytics
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-gray-100 dark:border-gray-800">
                <span className="text-gray-600 dark:text-gray-400">Assessed Topics</span>
                <span className="font-bold text-gray-900 dark:text-white">{assessedTopicsCount} of {enrolledTopics.length}</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-gray-100 dark:border-gray-800">
                <span className="text-gray-600 dark:text-gray-400">Mastered Units (85%+)</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{masteredTopicsCount} Topics</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5">
                <span className="text-gray-600 dark:text-gray-400">Recent Quiz Result</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {latestAttempt ? `${latestAttempt.scorePercent}%` : 'Not assessed yet'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="w-full py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300 transition cursor-pointer active:scale-[0.98]"
            >
              Open Topic Mastery Matrix
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
