import { createSeedState } from '@/src/mock/data';
import type { MockDatabaseState } from '@/src/mock/types/database';

/** Bump the suffix whenever the stored shape changes, so an old browser copy is ignored. */
const STORAGE_KEY = 'raglan-oms-data-v3';
const MINUTES_PER_ACTION = 6;

/** Where the dataset lives when it is not this browser. */
export interface StateHost {
  load: () => MockDatabaseState;
  save: (state: MockDatabaseState) => void;
  /** The real time, in place of the simulated clock. */
  now: () => string;
}

let host: StateHost | null = null;

/** The Appwrite function runs these same services on shared data, so the rules exist once. */
export function setStateHost(next: StateHost | null): void {
  host = next;
}

/** True on the server, where people are real and so are their email addresses. */
export const isHosted = (): boolean => host !== null;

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

/** Fills in what data saved by an earlier version lacks, so nobody loses their work to an update. */
function upgrade(stored: MockDatabaseState): MockDatabaseState {
  const seed = createSeedState();
  const knownReasons = new Set(stored.reasonCodes.map((r) => r.id));
  return {
    ...seed,
    ...stored,
    products: stored.products.map((p) => ({ ...p, stockOnHand: p.stockOnHand ?? seed.products.find((s) => s.id === p.id)?.stockOnHand ?? 0 })),
    reasonCodes: [
      ...stored.reasonCodes.map((r) => ({ ...r, outcome: r.outcome ?? seed.reasonCodes.find((s) => s.id === r.id)?.outcome })),
      ...seed.reasonCodes.filter((r) => !knownReasons.has(r.id)),
    ],
    clientFiles: stored.clientFiles.map((f) => ({ ...f, documents: f.documents ?? [] })),
  };
}

/**
 * Reads the dataset: memory while it is up to date, then browser storage, then a fresh seed.
 * Load, change and save without an `await` in between, or another tab's work can be lost.
 */
export function loadState(): MockDatabaseState {
  if (host) return host.load();
  const text = storedText();
  if (current && text === currentText) return current;
  currentText = text;
  try {
    if (text) {
      const stored = JSON.parse(text) as MockDatabaseState;
      if (Array.isArray(stored?.orders) && Array.isArray(stored?.users) && stored.sequences) {
        current = upgrade(stored);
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
  if (host) return host.save(state);
  current = state;
  try {
    const text = JSON.stringify(state);
    window.localStorage.setItem(STORAGE_KEY, text);
    currentText = text;
  } catch {
    // Storage full or blocked. The app still works for this visit, from memory.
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

/** Moves the clock forward and returns the new time. Call once per simulated action. */
export function tick(state: MockDatabaseState): string {
  state.clock = host ? host.now() : new Date(Date.parse(state.clock) + MINUTES_PER_ACTION * 60_000).toISOString();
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
  order: { prefix: 'ORD-', width: 4 },
  pickList: { prefix: 'PL-', width: 6 },
  dispatch: { prefix: 'DSP-', width: 6 },
  invoice: { prefix: 'INV-', width: 6 },
  account: { prefix: 'ACC-', width: 5 },
};

export function nextReference(state: MockDatabaseState, sequence: Sequence): string {
  const { prefix, width } = FORMATS[sequence];
  const value = state.sequences[sequence];
  state.sequences[sequence] += 1;
  return `${prefix}${String(value).padStart(width, '0')}`;
}
