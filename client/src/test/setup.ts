import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// Only touch the DOM in jsdom suites; shared/server tests run in node.
afterEach(async () => {
  if (typeof document !== 'undefined') {
    const { cleanup } = await import('@testing-library/react');
    cleanup();
  }
});
