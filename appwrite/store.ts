import { Query, type TablesDB } from 'node-appwrite';
import type { MockDatabaseState } from '@/src/mock/types/database';
import {
  columnValues,
  DATABASE_ID,
  REVISIONS_TABLE,
  rowIdOf,
  SETTINGS,
  SETTINGS_TABLE,
  SIGNAL_ROW,
  SIGNAL_TABLE,
  TABLES,
  type ListKey,
  type TableSpec,
} from './schema';

/** The parts of Appwrite's database that the store needs, so tests can stand in for it. */
export type Database = Pick<TablesDB, 'listRows' | 'createTransaction' | 'createOperations' | 'updateTransaction'>;

interface StoredRow {
  /** Where the record sits in its list. */
  seq: number;
  data: string;
}

/** Table, row, and whether it was removed. */
type Change = [table: string, rowId: string, removed?: 1];

/** The free plan's limit for one bulk write. */
const BATCH = 100;
/** Past this many missed revisions, reading everything again is cheaper. */
const CATCH_UP_LIMIT = 50;
/** Room for this many new records per list in one revision. */
const SEQ_STEP = 10_000;

/** Someone else saved first. Read again, then run the action again on the new data. */
export class ConflictError extends Error {}

const conflict = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 409;
const chunks = <T,>(items: T[]): T[][] => Array.from({ length: Math.ceil(items.length / BATCH) }, (_, i) => items.slice(i * BATCH, (i + 1) * BATCH));
const specOf = new Map<string, TableSpec>(TABLES.map((t) => [t.key, t]));

/**
 * Keeps the shared dataset in Appwrite tables, with a copy in memory between requests.
 *
 * Every save is one Appwrite transaction that also creates the row `r<number>` in `revisions`. Two
 * saves that started from the same revision want the same row ID, so Appwrite refuses the second
 * one whole, and nobody's change is lost.
 */
export class Store {
  private rows = new Map<string, Map<string, StoredRow>>();
  /** Null until the first read. */
  private revision: number | null = null;

  constructor(private database: Database) {}

  /** Each request brings its own short-lived key. */
  connect(database: Database): void {
    this.database = database;
  }

  get currentRevision(): number {
    return this.revision ?? 0;
  }

  /** Brings the copy in memory up to date, reading only the records that changed. */
  async refresh(): Promise<void> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const latest = await this.latestRevision();
      if (latest === this.revision) return;
      if (this.revision === null || latest < this.revision || latest - this.revision > CATCH_UP_LIMIT) await this.loadAll();
      else await this.catchUp(this.revision);
      this.revision = latest;
      // Go round again: a save that landed during the read may have been half seen.
    }
    throw new ConflictError('The data kept changing while it was read.');
  }

  /** A private copy of the dataset, free to change. */
  read(clock: string): MockDatabaseState {
    const lists = Object.fromEntries(
      TABLES.map(({ key, newestFirst }) => {
        const rows = [...(this.rows.get(key)?.values() ?? [])].sort((a, b) => (newestFirst ? b.seq - a.seq : a.seq - b.seq));
        return [key, rows.map((r) => JSON.parse(r.data) as unknown)];
      }),
    );
    const settings = Object.fromEntries(
      SETTINGS.map((name) => {
        const row = this.rows.get(SETTINGS_TABLE)?.get(name);
        if (!row) throw new Error('The database has no data yet. Run "npm run appwrite:setup".');
        return [name, JSON.parse(row.data) as unknown];
      }),
    );
    return { ...lists, ...settings, clock, credentials: {}, passwordResets: [] } as unknown as MockDatabaseState;
  }

  /** Saves what differs from the copy in memory, all of it or none of it. */
  async save(state: MockDatabaseState, by: { action: string; actorId: string | null }): Promise<void> {
    const revision = this.currentRevision + 1;
    const { written, removed } = this.difference(state, revision);
    const changed: Change[] = [];
    for (const [table, rows] of written) for (const id of rows.keys()) changed.push([table, id]);
    for (const [table, ids] of removed) for (const id of ids) changed.push([table, id, 1]);
    if (changed.length === 0) return;

    const on = (tableId: string) => ({ databaseId: DATABASE_ID, tableId });
    const operations: object[] = [
      { ...on(REVISIONS_TABLE), action: 'create', rowId: `r${revision}`, data: { number: revision, action: by.action, actorId: by.actorId, changed: JSON.stringify(changed) } },
    ];
    for (const [table, rows] of written) {
      for (const batch of chunks([...rows])) {
        operations.push({ ...on(table), action: 'bulkUpsert', data: batch.map(([id, row]) => this.toAppwriteRow(table, id, row)) });
      }
    }
    for (const [table, ids] of removed) {
      for (const batch of chunks(ids)) operations.push({ ...on(table), action: 'bulkDelete', data: { queries: [Query.equal('$id', batch)] } });
    }
    operations.push({ ...on(SIGNAL_TABLE), action: 'upsert', rowId: SIGNAL_ROW, data: { revision, adminSignUpOpen: state.onboarding.adminSignUpOpen } });

    try {
      const { $id: transactionId } = await this.database.createTransaction({ ttl: 60 });
      await this.database.createOperations({ transactionId, operations });
      await this.database.updateTransaction({ transactionId, commit: true });
    } catch (error) {
      if (conflict(error)) throw new ConflictError('Someone else saved first.');
      // The save may or may not have landed, so the copy in memory can no longer be trusted.
      this.revision = null;
      throw error;
    }

    for (const [table, rows] of written) for (const [id, row] of rows) this.table(table).set(id, row);
    for (const [table, ids] of removed) for (const id of ids) this.table(table).delete(id);
    this.revision = revision;
  }

  private difference(state: MockDatabaseState, revision: number) {
    const written = new Map<string, Map<string, StoredRow>>();
    const removed = new Map<string, string[]>();
    const write = (table: string, id: string, row: StoredRow) => written.set(table, (written.get(table) ?? new Map<string, StoredRow>()).set(id, row));

    for (const { key, newestFirst } of TABLES) {
      const before = this.table(key);
      const items = state[key] as unknown as Array<Record<string, unknown>>;
      const seen = new Set<string>();
      let added = 0;
      for (const item of newestFirst ? [...items].reverse() : items) {
        const id = rowIdOf(key, item);
        const data = JSON.stringify(item);
        const old = before.get(id);
        seen.add(id);
        if (!old) write(key, id, { seq: revision * SEQ_STEP + added++, data });
        else if (old.data !== data) write(key, id, { seq: old.seq, data });
      }
      const gone = [...before.keys()].filter((id) => !seen.has(id));
      if (gone.length > 0) removed.set(key, gone);
    }
    for (const name of SETTINGS) {
      const data = JSON.stringify(state[name]);
      if (this.table(SETTINGS_TABLE).get(name)?.data !== data) write(SETTINGS_TABLE, name, { seq: 0, data });
    }
    return { written, removed };
  }

  private toAppwriteRow(table: string, id: string, row: StoredRow): object {
    const spec = specOf.get(table);
    return { $id: id, data: row.data, ...(spec && { seq: row.seq, ...columnValues(spec, JSON.parse(row.data) as Record<string, unknown>) }) };
  }

  private table(name: string): Map<string, StoredRow> {
    const known = this.rows.get(name);
    if (known) return known;
    const fresh = new Map<string, StoredRow>();
    this.rows.set(name, fresh);
    return fresh;
  }

  private async latestRevision(): Promise<number> {
    const { rows } = await this.database.listRows({ databaseId: DATABASE_ID, tableId: SIGNAL_TABLE, queries: [Query.equal('$id', SIGNAL_ROW)], total: false });
    return rows[0] ? Number(rows[0].revision) : 0;
  }

  private async loadAll(): Promise<void> {
    const names: string[] = [...TABLES.map((t): ListKey => t.key), SETTINGS_TABLE];
    const loaded = await Promise.all(names.map(async (name) => [name, await this.rowsOf(name)] as const));
    this.rows = new Map(loaded);
  }

  private async catchUp(since: number): Promise<void> {
    const { rows } = await this.database.listRows({
      databaseId: DATABASE_ID,
      tableId: REVISIONS_TABLE,
      queries: [Query.greaterThan('number', since), Query.limit(BATCH)],
      total: false,
    });
    const wanted = new Map<string, Set<string>>();
    for (const row of rows) {
      for (const [table, id] of JSON.parse(String(row.changed)) as Change[]) wanted.set(table, (wanted.get(table) ?? new Set<string>()).add(id));
    }
    await Promise.all(
      [...wanted].map(async ([name, ids]) => {
        const table = this.table(name);
        for (const batch of chunks([...ids])) {
          const found = await this.rowsOf(name, [Query.equal('$id', batch)]);
          for (const id of batch) {
            const row = found.get(id);
            // A changed record that is no longer there was removed.
            if (row) table.set(id, row);
            else table.delete(id);
          }
        }
      }),
    );
  }

  private async rowsOf(tableId: string, filter: string[] = []): Promise<Map<string, StoredRow>> {
    const size = 1000;
    const found = new Map<string, StoredRow>();
    let after: string | null = null;
    for (;;) {
      const queries: string[] = [...filter, Query.limit(size), ...(after ? [Query.cursorAfter(after)] : [])];
      const { rows } = await this.database.listRows({ databaseId: DATABASE_ID, tableId, queries, total: false });
      for (const row of rows) found.set(row.$id, { seq: Number(row.seq ?? 0), data: String(row.data) });
      if (rows.length < size) return found;
      after = rows[rows.length - 1].$id;
    }
  }
}
