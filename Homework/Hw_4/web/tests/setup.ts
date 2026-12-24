// Homework/Hw_4/web/tests/setup.ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom has no <dialog>.showModal()/close(). A stand-in for what the app relies on; focus trapping and inertness are
// checked in real Chromium by the Playwright tests.
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    setTimeout(() => this.dispatchEvent(new Event('close')), 0);
  };
}

// jsdom has no object URLs. The optimistic card previews the chosen file with one; tests spy on these two to see them used and freed.
let previewCount = 0;
URL.createObjectURL = () => `blob:http://localhost/preview-${++previewCount}`;
URL.revokeObjectURL = () => {};
