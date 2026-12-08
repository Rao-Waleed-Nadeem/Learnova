import React, { useState, useRef } from 'react';
import {
  ArrowRight,
  Mail,
  BookOpen,
  Sparkles,
  CheckCircle2,
  Send,
  ChevronDown,
  Menu,
  X,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';

import { StudentUser } from '../../types';
import { UserResponse } from '../../services/api/authApi';
import { ServiceHealthCheck } from '../../utils/adminLogic';

export interface ContactPageProps {
  currentStudent?: StudentUser | null;
  currentUser?: UserResponse | null;
  serviceHealth?: ServiceHealthCheck[];
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onSwitchToTeacher: () => void;
  onSwitchToAdmin: () => void;
  onEnterPortal?: () => void;
}

interface SubmissionReceipt {
  referenceId: string;
  senderEmail: string;
  subject: string;
  emailDelivered: boolean;
}

export const ContactPage: React.FC<ContactPageProps> = ({
  currentStudent,
  currentUser,
  serviceHealth = [],
  onNavigate,
  onSwitchToTeacher,
  onSwitchToAdmin,
}) => {
  const effectiveStudent = currentStudent || (currentUser ? {
    id: currentUser.id,
    name: currentUser.full_name || currentUser.email,
    email: currentUser.email,
    avatar: currentUser.profile?.avatar_url || undefined,
    role: (currentUser.role || 'student') as any,
    joinDate: currentUser.created_at || new Date().toISOString(),
    preferences: {
      theme: 'dark' as const,
      leaderboardOptIn: true,
      emailNotifications: true,
    },
  } : null);

  const rawRole = currentUser?.role || (currentStudent ? 'student' : null);
  const portalLabel =
    rawRole === 'teacher'
      ? 'Teacher Portal'
      : rawRole === 'administrator'
      ? 'Admin Portal'
      : rawRole === 'student'
      ? 'Student Portal'
      : null;

  const handlePortalButtonClick = () => {
    if (rawRole === 'teacher') {
      if (onSwitchToTeacher) onSwitchToTeacher();
      else onNavigate('teacher_portal');
    } else if (rawRole === 'administrator') {
      if (onSwitchToAdmin) onSwitchToAdmin();
      else onNavigate('admin_portal');
    } else {
      onNavigate('dashboard');
    }
  };

  const [formData, setFormData] = useState({
    name: effectiveStudent?.name || '',
    email: effectiveStudent?.email || '',
    category: 'courses',
    subject: '',
    message: '',
  });

  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const healthyCount = serviceHealth.filter((s) => s.status === 'healthy').length;
  const totalServices = serviceHealth.length;
  const allServicesHealthy = totalServices === 0 || healthyCount === totalServices;

  const focusContactForm = (categoryValue?: string) => {
    if (categoryValue) {
      setFormData((prev) => ({ ...prev, category: categoryValue }));
    }
    setReceipt(null);
    setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();
    const trimmedSubject = formData.subject.trim() || 'Learnova Contact Inquiry';
    const trimmedMessage = formData.message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      setSubmitError('Please fill in your name, email address, and message.');
      return;
    }

    setIsSubmitting(true);
    try {
      const apiRes = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          category: formData.category,
          subject: trimmedSubject,
          message: trimmedMessage,
        }),
      });

      const apiData = await apiRes.json().catch(() => null);
      if (!apiRes.ok || !apiData?.success) {
        throw new Error(apiData?.detail || 'Could not send your message right now. Please try again.');
      }

      setReceipt({
        referenceId: apiData.referenceId,
        senderEmail: trimmedEmail,
        subject: trimmedSubject,
        emailDelivered: Boolean(apiData.emailDelivered),
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to submit your message right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const faqs = [
    {
      q: 'How does Learnova track my topic mastery?',
      a: 'Learnova uses Bayesian Knowledge Tracing (BKT) to calculate your mastery probability across every course topic as you complete diagnostic quizzes, adaptive practice sessions, and final assessments.'
    },
    {
      q: 'How does the Prerequisite Learning Map (DAG) work?',
      a: 'Each course organizes topics as a Directed Acyclic Graph (DAG). Foundational topics must be mastered first before dependent advanced units unlock, preventing knowledge gaps.'
    },
    {
      q: 'What can I do in the AI Simplification Studio?',
      a: 'Students can break down complex lesson concepts into clear 5-layer explanations or interactive Mermaid visual flowcharts, while teachers can generate and review AI candidate questions in the Teacher Studio.'
    },
    {
      q: 'How do Student, Teacher, and Admin portals differ?',
      a: 'Students enroll in courses, follow learning maps, and earn XP/badges. Teachers author courses, topics, lessons, question banks, and assessments. Administrators manage users, roles, system health, and audit logs.'
    }
  ];

  return (
    <div className="min-h-screen bg-[#03050C] text-[#F8FAFC] selection:bg-white/20 selection:text-white relative w-full overflow-x-hidden">
      {/* Background Ambient Glow */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-[700px] h-[700px] bg-gradient-to-tr from-cyan-950/20 via-blue-950/20 to-transparent rounded-full blur-[160px] opacity-60" />
        <div className="absolute bottom-10 right-1/4 w-[600px] h-[600px] bg-blue-950/15 rounded-full blur-[140px] opacity-50" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.06)_0%,transparent_60%)]" />
      </div>

      {/* ========================================================================= */}
      {/* GLOBAL NAVBAR                                                             */}
      {/* ========================================================================= */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#03050C]/85 backdrop-blur-md border-b border-white/10 px-6 sm:px-12 lg:px-20 xl:px-28 h-16 sm:h-20 flex items-center justify-between">
        {/* Brand */}
        <div
          onClick={() => onNavigate('landing')}
          className="cursor-pointer group flex items-center gap-3 shrink-0"
        >
          <img
            src="/learnova-logo.png"
            alt="Learnova"
            className="h-8 w-auto object-contain filter drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]"
          />
          <span className="font-sans text-sm sm:text-base font-bold tracking-[0.25em] uppercase text-white group-hover:text-cyan-300 transition-colors">
            Learnova
          </span>
        </div>

        {/* Clean, Page-Only Navigation Links */}
        <nav className="hidden lg:flex items-center gap-8 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#94A3B8]">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="relative py-1 hover:text-white transition-colors cursor-pointer"
          >
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('landing', { scrollTo: 'curriculum-grid' })}
            className="relative py-1 hover:text-white transition-colors cursor-pointer"
          >
            <span>Courses</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="relative py-1 hover:text-white transition-colors cursor-pointer"
          >
            <span>About</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="relative py-1 text-white transition-colors cursor-pointer"
          >
            <span>Contact</span>
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          </button>
        </nav>

        {/* Right CTA */}
        <div className="flex items-center gap-3 shrink-0">
          {portalLabel ? (
            <button
              type="button"
              onClick={handlePortalButtonClick}
              className="px-5 py-2.5 rounded-full text-xs font-bold btn-primary-pill flex items-center gap-2 cursor-pointer"
            >
              <span>{portalLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('sign_in')}
                className="hidden sm:inline-block text-xs font-semibold uppercase tracking-wider text-[#94A3B8] hover:text-white px-3 py-1.5 transition-colors cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="px-5 py-2 rounded-full text-xs font-semibold uppercase tracking-wider text-white bg-white/10 hover:bg-white/20 border border-white/20 hover:border-white/40 transition-all cursor-pointer backdrop-blur-md shadow-[0_0_15px_rgba(255,255,255,0.06)]"
              >
                Get Started
              </button>
            </>
          )}

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 text-[#94A3B8] hover:text-white rounded-lg hover:bg-white/5 transition cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-[#03050C]/95 backdrop-blur-xl pt-20 px-6 pb-8 flex flex-col justify-between lg:hidden animate-fade-in">
          <div className="space-y-4 pt-6">
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#3B82F6]">Navigation</span>
            <div className="flex flex-col space-y-3 text-sm font-semibold uppercase tracking-wider">
              <button
                type="button"
                onClick={() => {
                  onNavigate('landing');
                  setMobileMenuOpen(false);
                }}
                className="text-left py-2 text-white hover:text-cyan-400 border-b border-white/5"
              >
                01. Home
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('landing', { scrollTo: 'curriculum-grid' });
                  setMobileMenuOpen(false);
                }}
                className="text-left py-2 text-white hover:text-cyan-400 border-b border-white/5"
              >
                02. Courses
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('about');
                  setMobileMenuOpen(false);
                }}
                className="text-left py-2 text-white hover:text-cyan-400 border-b border-white/5"
              >
                03. About Us
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('contact');
                  setMobileMenuOpen(false);
                }}
                className="text-left py-2 text-cyan-300 border-b border-white/5"
              >
                04. Contact Us
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 space-y-3">
            {!portalLabel ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('sign_in');
                    setMobileMenuOpen(false);
                  }}
                  className="py-3 text-center rounded-xl border border-white/20 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('register');
                    setMobileMenuOpen(false);
                  }}
                  className="py-3 text-center rounded-xl bg-[#2563EB] text-xs font-semibold uppercase tracking-wider text-white shadow-md shadow-blue-600/40"
                >
                  Get Started
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handlePortalButtonClick();
                  setMobileMenuOpen(false);
                }}
                className="w-full py-3 text-center rounded-xl bg-[#2563EB] text-xs font-semibold uppercase tracking-wider text-white shadow-md shadow-blue-600/40"
              >
                Enter {portalLabel} →
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONTACT HERO & FORM SECTION                                               */}
      {/* ========================================================================= */}
      <section className="relative pt-36 sm:pt-44 pb-20 px-6 sm:px-12 lg:px-20 xl:px-28 2xl:px-36 w-full z-10">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-cyan-950/40 border border-cyan-400/30 backdrop-blur-md text-[11px] font-mono text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.15)] mb-6">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_6px_#22d3ee]" />
          <span>LEARNOVA SUPPORT &amp; INQUIRIES</span>
        </div>

        <h1 className="font-sans text-[clamp(1.75rem,3.8vw,3.25rem)] font-bold tracking-tight text-white leading-[1.1] w-full max-w-6xl">
          Contact Learnova <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-400 to-white">
            Student &amp; Faculty Support
          </span>
        </h1>

        <p className="mt-6 text-base sm:text-xl text-white/70 font-normal leading-relaxed w-full max-w-4xl">
          Need help with course enrollment, BKT mastery tracking, prerequisite learning maps, AI Simplification Studio, or account access? Submit your message below and our team will respond directly to your email.
        </p>

        {/* 2-Column Contact Interface */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start w-full">

          {/* Left Column: Relevant Learnova Support Channels (5 cols) */}
          <div className="lg:col-span-5 space-y-5 w-full">

            {/* Card 1: General Support & Feedback */}
            <div className="p-7 rounded-3xl bg-[#060813] border border-white/10 hover:border-cyan-400/40 transition-all duration-300 shadow-[0_8px_25px_rgba(0,0,0,0.4)]">
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/10 border border-cyan-400/30 flex items-center justify-center text-cyan-400 mb-4">
                <Mail className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1.5">Platform Support &amp; Feedback</h3>
              <p className="text-sm text-white/60 leading-relaxed mb-4">
                Send account inquiries, bug reports, or platform feedback securely through our private support desk.
              </p>
              <button
                type="button"
                onClick={() => focusContactForm('support')}
                className="text-xs font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-2 transition cursor-pointer"
              >
                <span>Write Support Inquiry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 2: Courses & Learning Map Support */}
            <div className="p-7 rounded-3xl bg-[#060813] border border-white/10 hover:border-blue-400/40 transition-all duration-300 shadow-[0_8px_25px_rgba(0,0,0,0.4)]">
              <div className="w-12 h-12 rounded-2xl bg-blue-400/10 border border-blue-400/30 flex items-center justify-center text-blue-400 mb-4">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1.5">Courses, BKT Mastery &amp; DAG Map</h3>
              <p className="text-sm text-white/60 leading-relaxed mb-4">
                Questions about enrolling in courses, unlocking prerequisite topics, diagnostic assessments, or XP progress.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('landing', { scrollTo: 'curriculum-grid' })}
                className="text-xs font-mono text-blue-400 hover:text-blue-300 flex items-center gap-2 transition cursor-pointer"
              >
                <span>Browse Courses</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 3: Teacher Studio & AI Simplification */}
            <div className="p-7 rounded-3xl bg-[#060813] border border-white/10 hover:border-amber-400/40 transition-all duration-300 shadow-[0_8px_25px_rgba(0,0,0,0.4)]">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400 mb-4">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1.5">Teacher Studio &amp; AI Studio</h3>
              <p className="text-sm text-white/60 leading-relaxed mb-4">
                Assistance with course authoring, Question Bank review, prerequisite rules, or AI lesson simplification.
              </p>
              <button
                type="button"
                onClick={onSwitchToTeacher}
                className="text-xs font-mono text-amber-400 hover:text-amber-300 flex items-center gap-2 transition cursor-pointer"
              >
                <span>Open Teacher Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Platform Status Pill */}
            <div className="p-4 rounded-2xl bg-[#04060E] border border-white/5 flex items-center justify-between text-xs text-white/60 font-mono">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                    allServicesHealthy
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                  }`}
                />
                <span>
                  {totalServices > 0
                    ? `${healthyCount}/${totalServices} Services Healthy`
                    : 'Learnova Support Online'}
                </span>
              </div>
              <span>Private &amp; Encrypted</span>
            </div>
          </div>

          {/* Right Column: Functional Contact Form (7 cols) */}
          <div className="lg:col-span-7 p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-[#090D1C] to-[#04060E] border border-white/15 backdrop-blur-xl shadow-[0_15px_40px_rgba(0,0,0,0.6)] w-full">
            {receipt ? (
              <div className="py-12 text-center space-y-5 animate-fade-in">
                <div className="w-16 h-16 rounded-full bg-cyan-400/10 border border-cyan-400/30 mx-auto flex items-center justify-center text-cyan-400 shadow-[0_0_30px_rgba(34,211,238,0.2)]">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div>
                  <span className="text-[11px] font-mono text-cyan-300 uppercase tracking-widest">
                    Reference: {receipt.referenceId}
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                    {receipt.emailDelivered ? 'Message Sent Successfully' : 'Inquiry Received'}
                  </h3>
                </div>

                <p className="text-sm sm:text-base text-white/75 max-w-lg mx-auto leading-relaxed">
                  {receipt.emailDelivered ? (
                    <>
                      Thank you! Your message has been delivered to the Learnova support team. We will reply to{' '}
                      <span className="text-cyan-300 font-mono font-semibold">{receipt.senderEmail}</span> shortly.
                    </>
                  ) : (
                    <>
                      Your inquiry ({receipt.referenceId}) has been recorded by the Learnova support desk. Our team will review it and follow up at{' '}
                      <span className="text-cyan-300 font-mono font-semibold">{receipt.senderEmail}</span>.
                    </>
                  )}
                </p>

                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setReceipt(null);
                      setFormData({
                        name: effectiveStudent?.name || '',
                        email: effectiveStudent?.email || '',
                        category: 'courses',
                        subject: '',
                        message: '',
                      });
                    }}
                    className="px-8 py-3 rounded-full border border-white/20 hover:border-white/40 text-xs font-semibold uppercase tracking-wider text-white transition cursor-pointer"
                  >
                    Send Another Message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-2xl font-bold text-white mb-1">Send a Direct Message</h3>
                    <p className="text-xs sm:text-sm text-white/55">
                      Submit your question or feedback directly to the Learnova support team.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-[11px] font-mono text-cyan-300 shrink-0 self-start">
                    <Sparkles className="w-3 h-3" />
                    <span>Support Desk</span>
                  </div>
                </div>

                {submitError && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs sm:text-sm text-rose-200 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-[11px] font-mono text-white/70 uppercase tracking-wider">
                      Your Full Name *
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      placeholder="Enter your full name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#03050C] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-mono text-white/70 uppercase tracking-wider">
                      Your Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#03050C] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-mono text-white/70 uppercase tracking-wider">
                    Topic / Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-4 py-3.5 rounded-xl bg-[#03050C] border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition cursor-pointer"
                  >
                    <option value="courses" className="bg-[#03050C]">Course Enrollment &amp; Prerequisite Learning Map</option>
                    <option value="mastery" className="bg-[#03050C]">Adaptive Practice, Quizzes &amp; BKT Mastery</option>
                    <option value="ai_studio" className="bg-[#03050C]">AI Simplification Studio &amp; Lesson Tutor</option>
                    <option value="teacher" className="bg-[#03050C]">Teacher Studio &amp; Course Authoring</option>
                    <option value="support" className="bg-[#03050C]">Account Help, Bug Report or Feedback</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-mono text-white/70 uppercase tracking-wider">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="What is your message about?"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full px-4 py-3.5 rounded-xl bg-[#03050C] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-mono text-white/70 uppercase tracking-wider">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Write your question, course inquiry, or feedback for Learnova..."
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    className="w-full px-4 py-3.5 rounded-xl bg-[#03050C] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black font-semibold text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(34,211,238,0.3)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Sending Message...</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

        </div>
      </section>

      {/* ========================================================================= */}
      {/* FREQUENTLY ASKED QUESTIONS (Relevant to Learnova)                         */}
      {/* ========================================================================= */}
      <section className="relative py-24 px-6 sm:px-12 lg:px-20 xl:px-28 2xl:px-36 w-full z-10 border-t border-white/10">
        <div className="max-w-4xl mb-12">
          <span className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">Platform Guide</span>
          <h2 className="font-sans text-[clamp(1.5rem,3vw,2.5rem)] font-bold text-white mt-2 tracking-tight">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-3xl bg-[#060813] border border-white/10 overflow-hidden transition-all duration-300 h-fit"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-6 flex items-start justify-between text-left cursor-pointer hover:bg-white/[0.02] gap-4"
                >
                  <span className="text-base font-semibold text-white/90">{faq.q}</span>
                  <ChevronDown className={`w-5 h-5 text-cyan-400 transition-transform shrink-0 mt-0.5 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-6 pb-6 pt-2 text-sm text-white/60 leading-relaxed border-t border-white/5">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* FOOTER (Full Width)                                                       */}
      {/* ========================================================================= */}
      <footer className="relative z-10 border-t border-white/10 px-6 sm:px-12 lg:px-20 xl:px-28 2xl:px-36 py-12 w-full flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/50">
        <div className="flex items-center gap-3">
          <span className="font-bold uppercase tracking-widest text-white">Learnova</span>
          <span>&copy; {new Date().getFullYear()} Adaptive Learning &amp; Mastery Platform.</span>
        </div>

        <div className="flex items-center gap-6">
          <button type="button" onClick={() => onNavigate('landing')} className="hover:text-white transition cursor-pointer">Home</button>
          <button type="button" onClick={() => onNavigate('landing', { scrollTo: 'curriculum-grid' })} className="hover:text-white transition cursor-pointer">Courses</button>
          <button type="button" onClick={() => onNavigate('about')} className="hover:text-white transition cursor-pointer">About</button>
          <button type="button" onClick={() => onNavigate('contact')} className="text-white cursor-pointer">Contact</button>
        </div>
      </footer>
    </div>
  );
};

export default ContactPage;
