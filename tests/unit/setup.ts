import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { toHaveNoViolations } from 'jest-axe';
import { resetState } from '@/src/mock/store/database';
import { setMockLatency, setSimulatedOutage } from '@/src/mock/store/network';

expect.extend(toHaveNoViolations);

// jsdom lacks these, and browsers have them.
Object.assign(globalThis, { TextEncoder, TextDecoder });
globalThis.structuredClone ??= (value: unknown) => deserialize(serialize(value));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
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
