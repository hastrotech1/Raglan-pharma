import { createSeedState } from '@/src/mock/data';
import type { MockDatabaseState } from '@/src/mock/types/database';

/** Bump the suffix whenever the stored shape changes, so an old browser copy is ignored. */
const STORAGE_KEY = 'raglan-oms-demo-data-v2';
const MINUTES_PER_ACTION = 6;

let current: MockDatabaseState | null = null;
/** The stored text that `current` matches. Different text in storage means another tab saved. */
let currentText: string | null = null;

function storedText(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is blocked, so memory is the only copy.
    return currentText;
  }
}

/**
 * Reads the demo dataset: memory while it is up to date, then browser storage, then a fresh seed.
 * Load, change and save without an `await` in between, or another tab's work can be lost.
 */
export function loadState(): MockDatabaseState {
  const text = storedText();
  if (current && text === currentText) return current;
  currentText = text;
  try {
    if (text) {
      const stored = JSON.parse(text) as MockDatabaseState;
      if (Array.isArray(stored?.orders) && Array.isArray(stored?.users) && stored.sequences) {
        current = stored;
        return current;
      }
    }
  } catch {
    // Unreadable: start from the seed.
  }
  current = createSeedState();
  return current;
}

export function saveState(state: MockDatabaseState): void {
  current = state;
  try {
    const text = JSON.stringify(state);
    window.localStorage.setItem(STORAGE_KEY, text);
    currentText = text;
  } catch {
    // Storage full or blocked. The demo still works for this visit, from memory.
    currentText = storedText();
  }
}

/** Calls back when another tab changes the dataset. Returns a function that stops listening. */
export function onSavedElsewhere(listener: () => void): () => void {
  const handle = (event: StorageEvent) => {
    // The key is null when a tab clears all of its storage.
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', handle);
  return () => window.removeEventListener('storage', handle);
}

export function resetState(): MockDatabaseState {
  const fresh = createSeedState();
  saveState(fresh);
  return fresh;
}

/** Moves the demo clock forward and returns the new time. Call once per simulated action. */
export function tick(state: MockDatabaseState): string {
  state.clock = new Date(Date.parse(state.clock) + MINUTES_PER_ACTION * 60_000).toISOString();
  return state.clock;
}

export function nextId(state: MockDatabaseState, prefix: string): string {
  const id = `${prefix}-n${state.sequences.record}`;
  state.sequences.record += 1;
  return id;
}

type Sequence = 'order' | 'pickList' | 'dispatch' | 'invoice' | 'account';

/** Placeholder number formats. Raglan has not chosen real ones (OD-20). */
const FORMATS: Record<Sequence, { prefix: string; width: number }> = {
  order: { prefix: 'DEMO-', width: 4 },
  pickList: { prefix: 'DEMO-PL-', width: 6 },
  dispatch: { prefix: 'DEMO-DSP-', width: 6 },
  invoice: { prefix: 'DEMO-INV-', width: 6 },
  account: { prefix: 'DEMO-ACC-', width: 5 },
};

export function nextReference(state: MockDatabaseState, sequence: Sequence): string {
  const { prefix, width } = FORMATS[sequence];
  const value = state.sequences[sequence];
  state.sequences[sequence] += 1;
  return `${prefix}${String(value).padStart(width, '0')}`;
}
