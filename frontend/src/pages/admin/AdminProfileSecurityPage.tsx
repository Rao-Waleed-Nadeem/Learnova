import React, { useState } from 'react';
import {
  UserCog,
  Lock,
  AlertCircle,
  Laptop,
  LogOut,
  Save,
} from 'lucide-react';
import { UserAccount } from '../../types';
import { Avatar } from '../../components/ui/Avatar';
import { preventPasswordClipboardHandlers } from '../../utils/passwordClipboard';

interface AdminProfileSecurityPageProps {
  currentAdmin: UserAccount;
  onUpdateAdminProfile: (updated: UserAccount) => void;
  onUpdatePassword: (newPass: string, currentPass?: string) => Promise<{ success: boolean; error?: string }>;
  onSignOut: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const AdminProfileSecurityPage: React.FC<AdminProfileSecurityPageProps> = ({
  currentAdmin,
  onUpdateAdminProfile,
  onUpdatePassword,
  onSignOut,
  onNotify,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Profile Edit
  const [name, setName] = useState(currentAdmin.name);
  const [department, setDepartment] = useState(currentAdmin.department || 'System Governance & Security');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password rules validation
  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const isPassValid = hasMinLength && hasUpper && hasLower && hasNumber;

  const adminInitials = (name || 'AD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError('Please enter your existing password.');
      return;
    }

    if (!isPassValid) {
      setPasswordError('New password must satisfy all cryptographic policy requirements.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await onUpdatePassword(newPassword, currentPassword);
      if (res.success) {
        onNotify('success', 'Administrative password updated. Recorded in security audit log.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordError(res.error || 'Failed to update credentials.');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      const updated: UserAccount = {
        ...currentAdmin,
        name: name.trim() || currentAdmin.name,
        department: department.trim() || currentAdmin.department,
      };
      onUpdateAdminProfile(updated);
      onNotify('success', 'Profile details updated.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto view-enter-animation">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
          Profile & Security Credentials
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Manage your administrative profile, bcrypt password rotation, and active session tokens.
        </p>
      </div>

      {/* Section 1: Administrator Identity Form (Aligned with Student ProfileSettingsPage) */}
      <form onSubmit={handleProfileSave} className="space-y-6">
        <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-4">
              <Avatar
                src={currentAdmin.avatar}
                name={name || 'Administrator'}
                fallbackText={adminInitials}
                className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-extrabold text-lg"
              />
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <span>{name || 'System Administrator'}</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-0.5">
                  <UserCog className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Administrator Identity • {department}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adm-name" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Full Display Name
              </label>
              <input
                id="adm-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              />
            </div>

            <div>
              <label htmlFor="adm-email" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Primary Email Address
              </label>
              <input
                id="adm-email"
                type="email"
                readOnly
                value={currentAdmin.email}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-gray-50/90 dark:bg-[#12161F]/90 text-gray-600 dark:text-gray-400 focus:outline-none shadow-2xs cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label htmlFor="adm-dept" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Administrative Department
            </label>
            <input
              id="adm-dept"
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingProfile}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition flex items-center gap-2 shadow-xs cursor-pointer active:scale-[0.98]"
          >
            <Save className="w-4 h-4" />
            <span>Save Profile Changes</span>
          </button>
        </div>
      </form>

      {/* Section 2: Password Rotation Card */}
      <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-4">
        <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>Security & Password</span>
        </h3>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div>
            <label htmlFor="adm-curr-pass" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Current Password
            </label>
            <input
              id="adm-curr-pass"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              {...preventPasswordClipboardHandlers}
              placeholder="••••••••••••"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adm-new-pass" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                New Password
              </label>
              <input
                id="adm-new-pass"
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                {...preventPasswordClipboardHandlers}
                placeholder="Minimum 8 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              />
            </div>

            <div>
              <label htmlFor="adm-confirm-pass" className="block text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Confirm New Password
              </label>
              <input
                id="adm-confirm-pass"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                {...preventPasswordClipboardHandlers}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200/90 dark:border-gray-800/90 bg-white/90 dark:bg-[#181C24]/90 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              />
            </div>
          </div>

          {/* Password Strength Checklist */}
          <div className="p-3.5 rounded-xl bg-gray-50/80 dark:bg-[#12161F] border border-gray-200/80 dark:border-gray-800 space-y-1 text-xs">
            <p className="font-semibold text-gray-700 dark:text-gray-300">Password Policy Criteria:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pt-1">
              <span className={`flex items-center gap-1 ${hasMinLength ? 'text-emerald-600 font-bold' : 'text-gray-400'}`}>
                {hasMinLength ? '✓' : '•'} 8+ Characters
              </span>
              <span className={`flex items-center gap-1 ${hasUpper ? 'text-emerald-600 font-bold' : 'text-gray-400'}`}>
                {hasUpper ? '✓' : '•'} Uppercase Letter
              </span>
              <span className={`flex items-center gap-1 ${hasLower ? 'text-emerald-600 font-bold' : 'text-gray-400'}`}>
                {hasLower ? '✓' : '•'} Lowercase Letter
              </span>
              <span className={`flex items-center gap-1 ${hasNumber ? 'text-emerald-600 font-bold' : 'text-gray-400'}`}>
                {hasNumber ? '✓' : '•'} Number (0-9)
              </span>
            </div>
          </div>

          {passwordError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isUpdatingPassword || !isPassValid}
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-gray-700 dark:text-gray-300 transition cursor-pointer active:scale-[0.98]"
            >
              {isUpdatingPassword ? 'Hashing & Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Section 3: Active Session Management */}
      <div className="bg-white/90 dark:bg-[#181C24]/90 backdrop-blur-xs border border-gray-200/80 dark:border-gray-800/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Active Administrative Sessions
            </h3>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800">
            1 Active Session
          </span>
        </div>

        <div className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-[#12161F] flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Laptop className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-sm text-gray-900 dark:text-white">Current Web Browser Session</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                IP: 192.168.1.*** (Masked) • Authenticated via Learnova JWT
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Account Session & Sign Out (Aligned with Student ProfileSettingsPage) */}
      <div className="p-5 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-rose-900 dark:text-rose-200">
            Sign out of Learnova
          </h4>
          <p className="text-xs text-rose-700/80 dark:text-rose-300/80 mt-0.5">
            End your current administrative session safely on this computer.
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
