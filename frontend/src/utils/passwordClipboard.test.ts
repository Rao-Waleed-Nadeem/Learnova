import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { preventPasswordClipboardHandlers } from './passwordClipboard.ts';

describe('Password Clipboard Restrictions', () => {
  it('calls preventDefault on copy, cut, paste, contextMenu, and drop events', () => {
    for (const handlerName of ['onCopy', 'onCut', 'onPaste', 'onContextMenu', 'onDrop'] as const) {
      let prevented = false;
      const fakeEvent = {
        preventDefault: () => {
          prevented = true;
        },
      } as any;

      preventPasswordClipboardHandlers[handlerName](fakeEvent);
      assert.equal(prevented, true, `${handlerName} must call preventDefault()`);
    }
  });
});
