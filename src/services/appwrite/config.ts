export interface AppwriteConfig {
  endpoint: string;
  projectId: string;
}

/** Filled in by vite.config.ts from VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID. Neither is secret. */
declare const __APPWRITE__: AppwriteConfig | null;

/** Null without those settings, and the app then runs on its built-in data in this browser. */
export const appwriteConfig: AppwriteConfig | null = typeof __APPWRITE__ === 'undefined' ? null : __APPWRITE__;

/** These must match appwrite/schema.ts. A test checks that they do. */
export const FUNCTION_ID = 'oms-api';
export const SIGNAL_PATH = '/tablesdb/raglan-oms/tables/signal/rows/latest';
export const SIGNAL_CHANNEL = 'tablesdb.raglan-oms.tables.signal.rows';
