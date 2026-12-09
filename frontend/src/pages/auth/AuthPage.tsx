import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { authApi, UserResponse } from '../../services/api/authApi';
import { CuteAuthAvatar } from '../../components/auth/CuteAuthAvatar';
import { LearnovaLogo } from '../../components/common/LearnovaLogo';
import { preventPasswordClipboardHandlers } from '../../utils/passwordClipboard';

interface AuthPageProps {
  initialMode?: 'signin' | 'register';
  onAuthSuccess: (user: UserResponse, token: string) => void;
  onBackToHome?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'signin',
  onAuthSuccess,
  onBackToHome,
}) => {
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);
  
  // Sign In State
  const [selectedRole, setSelectedRole] = useState<'student' | 'teacher' | 'administrator'>('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Register State
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Focus tracking for Cute Mascot Avatar
  const [focusField, setFocusField] = useState<'none' | 'email' | 'password' | 'confirm_password'>('none');

  // Status & Error
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isGoogleReady, setIsGoogleReady] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleSubmittingRef = useRef(false);
  const onAuthSuccessRef = useRef(onAuthSuccess);
  useEffect(() => {
    onAuthSuccessRef.current = onAuthSuccess;
  }, [onAuthSuccess]);
  const rememberMeRef = useRef(rememberMe);
  useEffect(() => {
    rememberMeRef.current = rememberMe;
  }, [rememberMe]);

  const googleClientId = (((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID as string) || '').trim();

  // Initialize official Google Identity Services once when VITE_GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId) return;

    const initializeGsi = () => {
      const gsi = (window as any).google?.accounts?.id;
      if (!gsi) return;

      if (!(window as any).__learnovaGsiInitialized) {
        gsi.initialize({
          client_id: googleClientId,
          callback: async (response: any) => {
            if (!response?.credential || googleSubmittingRef.current) return;
            googleSubmittingRef.current = true;
            setError(null);
            setIsGoogleSubmitting(true);
            try {
              authApi.setPersistenceMode(rememberMeRef.current);
              const res = await authApi.loginWithGoogle({
                credential: response.credential,
              });
              let activeUser = res.user;
              if (!activeUser) {
                activeUser = await authApi.getMe();
              }
              onAuthSuccessRef.current(activeUser, res.access_token);
            } catch (err: any) {
              setError(err.message || 'Google verification failed.');
            } finally {
              googleSubmittingRef.current = false;
              setIsGoogleSubmitting(false);
            }
          },
        });
        (window as any).__learnovaGsiInitialized = true;
      }

      if (googleButtonRef.current) {
        googleButtonRef.current.innerHTML = '';
        gsi.renderButton(googleButtonRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: googleButtonRef.current.offsetWidth || 320,
        });
      }
      setIsGoogleReady(true);
    };

    if ((window as any).google?.accounts?.id) {
      initializeGsi();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener('load', initializeGsi);
      return () => existingScript.removeEventListener('load', initializeGsi);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', initializeGsi);
    document.body.appendChild(script);

    return () => {
      script.removeEventListener('load', initializeGsi);
    };
  }, [googleClientId]);

  const ROLE_OPTIONS: Array<{
    id: 'student' | 'teacher' | 'administrator';
    label: string;
    helper: string;
  }> = [
    { id: 'student', label: 'Student', helper: 'Access your learning dashboard' },
    { id: 'teacher', label: 'Teacher', helper: 'Access your teaching workspace' },
    { id: 'administrator', label: 'Administrator', helper: 'Access platform administration' },
  ];

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please provide both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      authApi.setPersistenceMode(rememberMe);
      const res = await authApi.login({
        email: email.trim().toLowerCase(),
        password,
        expected_role: selectedRole,
      });

      let activeUser = res.user;
      if (!activeUser) {
        activeUser = await authApi.getMe();
      }

      onAuthSuccess(activeUser, res.access_token);
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify your email and password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!regFullName.trim() || !regEmail.trim() || !regPassword) {
      setError('Please fill in all required registration fields.');
      return;
    }

    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      authApi.setPersistenceMode(true);
      const res = await authApi.register({
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        full_name: regFullName.trim(),
      });

      let activeUser = res.user;
      if (!activeUser) {
        activeUser = await authApi.getMe();
      }

      onAuthSuccess(activeUser, res.access_token);
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try a different email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Google Sign-In Handler
  const handleGoogleClick = () => {
    if (!googleClientId) {
      setError('Google Sign-In is not configured. Please sign in with your email and password.');
      return;
    }
    if (isGoogleSubmitting || googleSubmittingRef.current) return;
    if ((window as any).google?.accounts?.id) {
      (window as any).google.accounts.id.prompt();
    } else {
      setError('Google Sign-In is still loading. Please try again in a moment.');
    }
  };

  const currentEmailLength = mode === 'signin' ? email.length : regEmail.length;
  const currentShowPassword = mode === 'signin' ? showPassword : showRegPassword;

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0F1218] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      {/* Centered Split-Screen Card with Flexible Responsive Dimensions */}
      <div className="w-full max-w-5xl bg-white dark:bg-[#181C24] rounded-3xl shadow-2xl border border-[#D9DEE7] dark:border-[#2D3545] overflow-hidden flex flex-col md:flex-row min-h-[690px] transition-all duration-300">
        
        {/* ===================== LEFT SECTION: CLEAN EDUCATION IMAGE ===================== */}
        <div className="md:w-1/2 relative overflow-hidden min-h-[300px] md:min-h-[690px] bg-slate-100 dark:bg-slate-900">
          <img
            src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1400&q=85"
            alt="Higher Education & Collaborative Learning"
            className="w-full h-full object-cover"
          />
          {/* Subtle, elegant translucent brand tag in the top corner */}
          <div className="absolute top-6 left-6 flex items-center px-3.5 py-2 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/20 text-white shadow-lg">
            <LearnovaLogo variant="dark" size="sm" />
          </div>
        </div>

        {/* ===================== RIGHT SECTION: INTERACTIVE FORM & CUTE AVATAR ===================== */}
        <div className="md:w-1/2 p-6 sm:p-8 lg:p-10 flex flex-col justify-between bg-white dark:bg-[#181C24] overflow-y-auto">
          <div>
            {onBackToHome && (
              <div className="mb-3">
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-800/70 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Home</span>
                </button>
              </div>
            )}

            {/* Form Toggle Header (Sign In vs Create Account) with Smooth Animated Slider */}
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3 mb-4">
              <div className="relative flex items-center p-1 bg-gray-100 dark:bg-gray-800/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('signin');
                  }}
                  className={`relative z-10 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    mode === 'signin'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {mode === 'signin' && (
                    <motion.div
                      layoutId="activeAuthTab"
                      className="absolute inset-0 bg-white dark:bg-[#1F2937] rounded-lg shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="relative z-10">Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className={`relative z-10 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    mode === 'register'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {mode === 'register' && (
                    <motion.div
                      layoutId="activeAuthTab"
                      className="absolute inset-0 bg-white dark:bg-[#1F2937] rounded-lg shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="relative z-10">Create Account</span>
                </button>
              </div>

              <span className="text-xs text-gray-400 hidden sm:inline">
                {mode === 'signin' ? 'Access your dashboard' : 'Student self-registration'}
              </span>
            </div>

            {/* Interactive Cute Scholar Avatar ("Nova") that Closes Eyes during Password Entry */}
            <CuteAuthAvatar
              focusField={focusField}
              showPassword={currentShowPassword}
              emailLength={currentEmailLength}
              isSubmitting={isSubmitting || isGoogleSubmitting}
              hasError={Boolean(error)}
            />

            {/* Title & Subtitle */}
            <div className="mt-2 mb-4 text-center">
              <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                {mode === 'signin' ? 'Welcome Back' : 'Begin Your Journey'}
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {mode === 'signin'
                  ? 'Sign in with your Google account or email address.'
                  : 'Register a student account to get personalized adaptive learning.'}
              </p>
            </div>

            {/* Error Banner */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-medium"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ===================== GOOGLE / GMAIL SIGN IN BUTTON ===================== */}
            <div className="mb-4">
              {googleClientId ? (
                <div className="space-y-2">
                  <div
                    ref={googleButtonRef}
                    className={`w-full flex justify-center min-h-[42px] ${
                      isSubmitting || isGoogleSubmitting ? 'pointer-events-none opacity-60' : ''
                    }`}
                  />
                  {!isGoogleReady && !isGoogleSubmitting && (
                    <button
                      type="button"
                      onClick={handleGoogleClick}
                      disabled={isSubmitting || isGoogleSubmitting}
                      className="w-full py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] hover:bg-gray-50 dark:hover:bg-[#252B38] text-gray-800 dark:text-gray-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-3 shadow-xs transition-all cursor-pointer disabled:opacity-60"
                    >
                      <span>Continue with Google</span>
                    </button>
                  )}
                  {isGoogleSubmitting && (
                    <div className="w-full py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin" />
                      <span>Verifying Google credentials...</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="w-full py-2.5 px-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#1A1F29] text-gray-400 dark:text-gray-500 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <span>Google Sign-In Unavailable</span>
                  </button>
                  <p className="text-[11px] text-center text-gray-400 dark:text-gray-500">
                    Google Sign-In is not configured for this environment. Use email and password below.
                  </p>
                </div>
              )}

              {/* Aesthetic Divider */}
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-gray-200 dark:border-gray-800 flex-1 min-w-0" />
                <span className="bg-white dark:bg-[#181C24] px-3 text-[11px] font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap shrink-0">
                  or with email
                </span>
                <div className="border-t border-gray-200 dark:border-gray-800 flex-1 min-w-0" />
              </div>
            </div>

            {/* ===================== FORM SLOT: SIGN IN / REGISTER ===================== */}
            <div className="flex flex-col justify-center">
              {/* SIGN IN FORM */}
              {mode === 'signin' && (
                <form key="signin" onSubmit={handleSignIn} className="space-y-3.5">
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                      Portal Role
                    </span>
                    <div
                      role="tablist"
                      aria-label="Select portal role"
                      className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-xl"
                    >
                      {ROLE_OPTIONS.map((roleOpt) => {
                        const isSelected = selectedRole === roleOpt.id;
                        return (
                          <button
                            key={roleOpt.id}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            onClick={() => {
                              setError(null);
                              setSelectedRole(roleOpt.id);
                            }}
                            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-white dark:bg-[#1F2937] text-indigo-600 dark:text-indigo-400 shadow-xs'
                                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                            }`}
                          >
                            {roleOpt.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                      {ROLE_OPTIONS.find((r) => r.id === selectedRole)?.helper}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Email Address
                    </label>
                    <div className="relative rounded-xl">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onFocus={() => setFocusField('email')}
                        onBlur={() => setFocusField('none')}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="block w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300"
                      >
                        Password
                      </label>
                    </div>
                    <div className="relative rounded-xl">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onFocus={() => setFocusField('password')}
                        onBlur={() => setFocusField('none')}
                        onChange={(e) => setPassword(e.target.value)}
                        {...preventPasswordClipboardHandlers}
                        placeholder="••••••••"
                        className="block w-full pl-10 pr-10 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                      />
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </motion.button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300 dark:border-gray-700 cursor-pointer"
                      />
                      <span className="text-gray-600 dark:text-gray-400 font-medium">
                        Stay signed in across reloads
                      </span>
                    </label>
                  </div>

                  {/* Animated Submit Button */}
                  <motion.button
                    type="submit"
                    disabled={isSubmitting || isGoogleSubmitting}
                    whileHover={{ scale: 1.015, y: -1 }}
                    whileTap={{ scale: 0.985 }}
                    className="relative overflow-hidden w-full mt-1 py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In to Learnova</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </motion.button>
                </form>
              )}

              {/* CREATE ACCOUNT FORM */}
              {mode === 'register' && (
                <form key="register" onSubmit={handleRegister} className="space-y-3">
                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Full Name
                    </label>
                    <div className="relative rounded-xl">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        id="reg-fullname"
                        type="text"
                        required
                        value={regFullName}
                        onFocus={() => setFocusField('none')}
                        onChange={(e) => setRegFullName(e.target.value)}
                        placeholder="e.g. Alex Rivera"
                        className="block w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Email Address
                    </label>
                    <div className="relative rounded-xl">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onFocus={() => setFocusField('email')}
                        onBlur={() => setFocusField('none')}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="block w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="reg-pass"
                        className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1"
                      >
                        Password
                      </label>
                      <div className="relative rounded-xl">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                        <input
                          id="reg-pass"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={regPassword}
                          onFocus={() => setFocusField('password')}
                          onBlur={() => setFocusField('none')}
                          onChange={(e) => setRegPassword(e.target.value)}
                          {...preventPasswordClipboardHandlers}
                          placeholder="Min 8 chars"
                          className="block w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                        />
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.88 }}
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute inset-y-0 right-0 pr-2 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        >
                          {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </motion.button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-confirm-pass"
                        className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1"
                      >
                        Confirm
                      </label>
                      <div className="relative rounded-xl">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                        <input
                          id="reg-confirm-pass"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onFocus={() => setFocusField('confirm_password')}
                          onBlur={() => setFocusField('none')}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          {...preventPasswordClipboardHandlers}
                          placeholder="Re-enter password"
                          className="block w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E232E] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Animated Submit Button */}
                  <motion.button
                    type="submit"
                    disabled={isSubmitting || isGoogleSubmitting}
                    whileHover={{ scale: 1.015, y: -1 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full mt-1 py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Student Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </motion.button>
                </form>
              )}
            </div>
          </div>

          {/* Bottom Switch Link */}
          <div className="mt-5 text-center text-xs text-gray-500 dark:text-gray-400">
            {mode === 'signin' ? (
              <p>
                Don't have an account yet?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Create student account
                </button>
              </p>
            ) : (
              <p>
                Already registered with Learnova?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('signin');
                  }}
                  className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Sign in here
                </button>
              </p>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
