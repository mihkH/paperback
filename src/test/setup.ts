import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  // api/* tests run in the node environment, where there is no localStorage.
  if (typeof window !== 'undefined') localStorage.clear();
});
