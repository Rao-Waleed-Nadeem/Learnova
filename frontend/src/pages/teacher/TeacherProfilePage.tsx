import React, { useState } from 'react';
import { authApi } from '../../services/api/authApi';
import {
  Shield,
  Lock,
  Save,
  LogOut,
} from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { preventPasswordClipboardHandlers } from '../../utils/passwordClipboard';

export interface TeacherProfileData {
  id?: string;
  name: string;
  email: string;
  department?: string;
  bio?: string;
  avatar?: string;
  joinDate?: string;
  preferences?: {
    aiReviewAlerts?: boolean;
    submissionAlerts?: boolean;
  };
}

interface TeacherProfilePageProps {
  teacherUser: TeacherProfileData;
  assignedCoursesCount?: number;
  onUpdateProfile: (updated: TeacherProfileData) => void;
  onSignOut: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const TeacherProfilePage: React.FC<TeacherProfilePageProps> = ({
  teacherUser,
  assignedCoursesCount = 0,
  onUpdateProfile,
  onSignOut,
  onNotify,
}) => {
  const [name, setName] = useState(teacherUser.name || '');
  const [email] = useState(teacherUser.email || '');
  const [department, setDepartment] = useState(teacherUser.department || 'Department of Computer Science');
  const [bio, setBio] = useState(teacherUser.bio || '');
  const [aiReviewAlerts, setAiReviewAlerts] = useState(
    teacherUser.preferences?.aiReviewAlerts !== undefined ? teacherUser.preferences.aiReviewAlerts : true
  );
  const [submissionAlerts, setSubmissionAlerts] = useState(
    teacherUser.preferences?.submissionAlerts !== undefined ? teacherUser.preferences.submissionAlerts : true
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const initials = (name || 'Teacher')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      if (authApi.getAccessToken()) {
        await authApi.updateProfile({
          full_name: name.trim(),
          department: department.trim(),
          bio: bio.trim(),
        });
        await authApi.updatePreferences({
          aiReviewAlerts,
          submissionAlerts,
        });
      }

      const updated: TeacherProfileData = {
        ...teacherUser,
        name: name.trim(),
        email,
        department: department.trim(),
        bio: bio.trim(),
        preferences: {
          aiReviewAlerts,
          submissionAlerts,
        },
      };

      onUpdateProfile(updated);
      onNotify('success', 'Profile and faculty preferences successfully updated.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update faculty profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      onNotify('error', 'Please provide both current and new password.');
      return;
    }
    if (newPassword.length < 8) {
      onNotify('error', 'New password must be at least 8 characters long.');
      return;
    }

    try {
      if (authApi.getAccessToken()) {
        await authApi.changePassword({
          current_password: currentPassword,
          new_password: newPassword,
        });
      }
      onNotify('success', 'Security credentials updated securely.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update security credentials.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto view-enter-animation">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
          Profile & Account Settings
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Manage your faculty identity, AI governance preferences, and security credentials.
        </p>
      </div>

      {/* Main Profile Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        {/* Section 1: Faculty Identity */}
        <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
            <Avatar
              src={teacherUser.avatar}
              name={name || 'Faculty'}
              fallbackText={initials}
              className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-extrabold text-lg"
            />
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                {name || 'Faculty Instructor'}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {department} • {assignedCoursesCount} Assigned {assignedCoursesCount === 1 ? 'Course' : 'Courses'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="t-name" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Full Display Name
              </label>
              <input
                id="t-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              />
            </div>

            <div>
              <label htmlFor="t-email" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                University Email Address
              </label>
              <input
                id="t-email"
                type="email"
                readOnly
                value={email}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-gray-50/90 dark:bg-[#12161F]/90 text-gray-600 dark:text-gray-400 focus:outline-none shadow-2xs cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label htmlFor="t-dept" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Academic Department
            </label>
            <input
              id="t-dept"
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
            />
          </div>

          <div>
            <label htmlFor="t-bio" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Faculty Bio & Teaching Focus
            </label>
            <textarea
              id="t-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your research areas, office hours, and curriculum focus..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
            />
          </div>
        </div>

        {/* Section 2: Governance & Course Notification Preferences */}
        <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Governance & Course Notifications</span>
          </h3>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={aiReviewAlerts}
                onChange={(e) => setAiReviewAlerts(e.target.checked)}
                className="mt-1 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300"
              />
              <div>
                <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white block">
                  AI candidate quarantine notifications (SSD-08)
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Notify me when newly generated AI question candidates enter the pending review queue.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={submissionAlerts}
                onChange={(e) => setSubmissionAlerts(e.target.checked)}
                className="mt-1 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300"
              />
              <div>
                <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white block">
                  Cohort assessment & mastery alerts
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Receive summary digests when students complete summative exams or fall below topic mastery thresholds.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Save button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition flex items-center gap-2 shadow-xs cursor-pointer active:scale-[0.98]"
          >
            {isSaving ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Saving Changes...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Profile Changes</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Security: Password Change */}
      <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-4">
        <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>Security & Password</span>
        </h3>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="t-curr-pass" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Current Password
              </label>
              <input
                id="t-curr-pass"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                {...preventPasswordClipboardHandlers}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="t-new-pass" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                New Password
              </label>
              <input
                id="t-new-pass"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                {...preventPasswordClipboardHandlers}
                placeholder="At least 8 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300 transition cursor-pointer active:scale-[0.98]"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>

      {/* Account Session & Sign Out */}
      <div className="p-5 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-rose-900 dark:text-rose-200">
            Sign out of Learnova
          </h4>
          <p className="text-xs text-rose-700/80 dark:text-rose-300/80 mt-0.5">
            End your current faculty session safely on this computer.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition flex items-center gap-1.5 self-start sm:self-auto shadow-2xs cursor-pointer active:scale-[0.98]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
