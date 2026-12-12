import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * An in-memory stand-in for a D1 binding: real SQLite with every migration in
 * `migrations/` applied, behind the slice of the D1 API the app uses
 * (prepare → bind → first / run / all, and batch). The route handlers' SQL runs
 * as written, so a typo or a wrong column fails the test.
 */

type Value = string | number | bigint | null | Uint8Array;

const MIGRATIONS = join(__dirname, "..", "..", "migrations");

function toValue(value: unknown): Value {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value;
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return String(value);
}

class Statement {
  constructor(
    private readonly sqlite: DatabaseSync,
    private readonly sql: string,
    private readonly params: Value[] = [],
  ) {}

  bind(...values: unknown[]): Statement {
    return new Statement(this.sqlite, this.sql, values.map(toValue));
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.sqlite.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (column ? row[column] : { ...row }) as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: true; meta: Record<string, unknown> }> {
    const rows = this.sqlite.prepare(this.sql).all(...this.params) as Record<string, unknown>[];
    return { results: rows.map((row) => ({ ...row }) as T), success: true, meta: {} };
  }

  async run(): Promise<{ success: true; meta: { last_row_id: number; changes: number } }> {
    const result = this.sqlite.prepare(this.sql).run(...this.params);
    return { success: true, meta: { last_row_id: Number(result.lastInsertRowid), changes: Number(result.changes) } };
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const rows = this.sqlite.prepare(this.sql).all(...this.params) as Record<string, unknown>[];
    return rows.map((row) => Object.values(row) as T);
  }
}

export type TestD1 = D1Database & {
  /** Synchronous access for assertions and seeding. */
  sqlite: DatabaseSync;
  rows<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[];
};

export function createTestD1(): TestD1 {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }

  const db = {
    sqlite,
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: Statement[]) {
      const results = [];
      sqlite.exec("BEGIN");
      try {
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
      return results;
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    },
    rows<T>(sql: string, ...params: unknown[]): T[] {
      return (sqlite.prepare(sql).all(...params.map(toValue)) as Record<string, unknown>[]).map((row) => ({ ...row }) as T);
    },
  };

  return db as unknown as TestD1;
}
