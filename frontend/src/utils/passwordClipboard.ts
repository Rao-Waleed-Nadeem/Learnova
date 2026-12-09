import type React from 'react';

/**
 * UX restriction handlers for password fields to block clipboard copy, cut, paste,
 * context-menu clipboard access, and drag-and-drop insertion.
 * Note: This is a client-side UX restriction only; server-side auth remains authoritative.
 */
export const preventPasswordClipboardHandlers = {
  onCopy: (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
  },
  onCut: (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
  },
  onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
  },
  onContextMenu: (e: React.MouseEvent<HTMLInputElement>) => {
    e.preventDefault();
  },
  onDrop: (e: React.DragEvent<HTMLInputElement>) => {
    e.preventDefault();
  },
};
