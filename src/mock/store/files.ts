import type { DocumentContent } from '@/src/services/contracts';

/**
 * Document contents, kept in IndexedDB. Browser storage for the other records is limited to about
 * 5 MB and is rewritten on every action, so files do not belong there.
 */
const DATABASE = 'raglan-oms-files';
const STORE = 'documents';

/** Where documents are kept when that is not this browser. */
export interface FileHost {
  put: (id: string, content: DocumentContent) => Promise<void>;
  get: (id: string) => Promise<DocumentContent | undefined>;
  delete: (id: string) => Promise<void>;
  clear: () => Promise<void>;
}

let host: FileHost | null = null;

export function setFileHost(next: FileHost | null): void {
  host = next;
}

const memory = new Map<string, DocumentContent>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Runs one operation, and waits until it is safely stored. */
async function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** False where the browser blocks IndexedDB. Files then last for this visit only. */
const supported = () => typeof window.indexedDB !== 'undefined';

export async function putFile(id: string, content: DocumentContent): Promise<void> {
  if (host) await host.put(id, content);
  else if (supported()) await run('readwrite', (store) => store.put(content, id));
  else memory.set(id, content);
}

export async function getFile(id: string): Promise<DocumentContent | undefined> {
  if (host) return host.get(id);
  return supported() ? run<DocumentContent | undefined>('readonly', (store) => store.get(id)) : memory.get(id);
}

export async function deleteFile(id: string): Promise<void> {
  if (host) await host.delete(id);
  else if (supported()) await run('readwrite', (store) => store.delete(id));
  else memory.delete(id);
}

export async function clearFiles(): Promise<void> {
  if (host) await host.clear();
  else if (supported()) await run('readwrite', (store) => store.clear());
  else memory.clear();
}
