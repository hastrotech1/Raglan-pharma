import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { webcrypto } from 'node:crypto';
import { toHaveNoViolations } from 'jest-axe';
import { resetState } from '@/src/mock/store/database';
import { setMockLatency, setSimulatedOutage } from '@/src/mock/store/network';

expect.extend(toHaveNoViolations);

// jsdom lacks these, and browsers have them.
Object.assign(globalThis, { TextEncoder, TextDecoder });
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
globalThis.structuredClone ??= (value: unknown) => deserialize(serialize(value));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// The router wraps each move in a Request. Node's own refuses jsdom's AbortSignal, and only these parts are read.
globalThis.Request ??= class {
  url: string;
  signal?: AbortSignal | null;
  method: string;
  constructor(url: string | URL, init?: RequestInit) {
    this.url = String(url);
    this.signal = init?.signal;
    this.method = init?.method ?? 'GET';
  }
} as unknown as typeof Request;
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;
window.matchMedia ??= (query: string) =>
  ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }) as unknown as MediaQueryList;

beforeEach(() => {
  setMockLatency(0);
  setSimulatedOutage(false);
  localStorage.clear();
  sessionStorage.clear();
  resetState();
});
