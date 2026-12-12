/*
 * Types for the slice of `node:sqlite` the D1 stand-in uses. The module ships
 * with Node 22.13+ (CI runs 24), but @types/node 20 does not describe it yet.
 */
declare module "node:sqlite" {
  type SQLValue = string | number | bigint | null | Uint8Array;

  export class StatementSync {
    get(...params: SQLValue[]): unknown;
    all(...params: SQLValue[]): unknown[];
    run(...params: SQLValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }

  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
