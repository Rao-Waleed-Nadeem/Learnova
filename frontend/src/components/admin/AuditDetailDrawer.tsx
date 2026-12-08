import React from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck, Clock, User, Info, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';
import { AuditEvent } from '../../types';

interface AuditDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  event: AuditEvent | null;
}

export const AuditDetailDrawer: React.FC<AuditDetailDrawerProps> = ({ isOpen, onClose, event }) => {
  if (!isOpen || !event) return null;

  const normalizedOutcome = (event.outcome || 'success').toLowerCase();

  const getOutcomeBadge = () => {
    switch (normalizedOutcome) {
      case 'success':
      case 'succeeded':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Success
          </span>
        );
      case 'blocked':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Blocked / Guardrail
          </span>
        );
      case 'failure':
      case 'failed':
      case 'error':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            Failure
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border border-gray-200 dark:border-gray-700 capitalize">
            <Info className="w-3.5 h-3.5 text-gray-500" />
            {event.outcome || 'Info'}
          </span>
        );
    }
  };

  const drawerNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Security Audit Event Details"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-transparent backdrop-blur-[1px] animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-[#181C24] h-full shadow-2xl border-l border-gray-200 dark:border-gray-800 flex flex-col overflow-y-auto"
      >
        {/* Header */}
        <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#181C24]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Audit Record Details
              </h2>
              <p className="text-xs font-mono text-gray-500 dark:text-gray-400">
                {event.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg transition cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body: Action Executed, Timestamp, Actor (Initiator) */}
        <div className="p-6 space-y-5 flex-1">
          {/* Action Executed */}
          <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#12161F] border border-gray-200/80 dark:border-gray-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-0.5">
                Action Executed
              </p>
              <p className="text-base font-mono font-bold text-indigo-600 dark:text-indigo-400 break-all">
                {event.action}
              </p>
            </div>
            <div className="shrink-0">{getOutcomeBadge()}</div>
          </div>

          {/* Timestamp */}
          <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1C212B]">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
              <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Timestamp</span>
            </div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              {new Date(event.timestamp).toLocaleString()}
            </p>
            <p className="text-[11px] font-mono text-gray-400 mt-0.5">
              {event.timestamp}
            </p>
          </div>

          {/* Actor (Initiator) */}
          <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1C212B] space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Actor (Initiator)</span>
            </div>
            <div className="pt-1">
              <p className="text-sm font-bold text-gray-900 dark:text-white">{event.actorName}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{event.actorEmail}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-medium">
                  Role: {event.actorRole}
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono">
                  ID: {event.actorId}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#181C24] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800 rounded-xl transition cursor-pointer"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
};
