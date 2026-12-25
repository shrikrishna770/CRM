/**
 * Local-development document store backed by SQLite (node:sqlite, built into Node 22+).
 *
 * It implements just the subset of the Mongoose Model API that the services use
 * (find / findOne / create / new Model().save() / findOneAndUpdate / deleteOne,
 * with .sort() and .lean()), so the services stay identical for SQLite and MongoDB.
 * Each collection is a table of JSON documents. Data lives in `~/.crm-dev/dev.sqlite`
 * (override with SQLITE_PATH). Only used when DB_DRIVER=sqlite (the default outside production).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyDoc = Record<string, any>;

// Kept on globalThis so hot reloads / multiple route bundles share ONE connection
// (separate connections to the same file cause "database is locked").
const g = globalThis as any;
const ensuredTables: Set<string> = (g.__sqliteTables ??= new Set<string>());

function getDb() {
  if (!g.__sqliteDb) {
    // getBuiltinModule keeps the bundler (Turbopack/webpack) from trying to resolve node:sqlite
    const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
    // Stored OUTSIDE the project folder on purpose: the Next dev server watches the project
    // directory, so a DB file inside it would trigger a page reload on every write.
    const file = process.env.SQLITE_PATH || path.join(os.homedir(), '.crm-dev', 'dev.sqlite');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const conn = new DatabaseSync(file);
    conn.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    g.__sqliteDb = conn;
  }
  return g.__sqliteDb;
}

function ensureTable(table: string) {
  if (!ensuredTables.has(table)) {
    getDb().exec(
      `CREATE TABLE IF NOT EXISTS ${table} (rowid_ INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)`
    );
    ensuredTables.add(table);
  }
}

const norm = (v: any) => (v instanceof Date ? v.getTime() : v ?? null);

// Subset of Mongo query operators: equality, $regex, $in, $nin, $ne, $gt/$gte/$lt/$lte, $or, $and.
function matches(doc: AnyDoc, filter: AnyDoc = {}): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or') return (cond as AnyDoc[]).some((f) => matches(doc, f));
    if (key === '$and') return (cond as AnyDoc[]).every((f) => matches(doc, f));
    const val = norm(doc[key]);
    if (cond instanceof RegExp) return cond.test(String(val ?? ''));
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && Object.keys(cond).some((k) => k.startsWith('$'))) {
      return Object.entries(cond as AnyDoc).every(([op, arg]) => {
        const a = norm(arg);
        switch (op) {
          case '$regex': {
            const re = arg instanceof RegExp ? arg : new RegExp(arg, (cond as AnyDoc).$options);
            return re.test(String(val ?? ''));
          }
          case '$options': return true;
          case '$in': return (arg as any[]).some((x) => norm(x) === val);
          case '$nin': return !(arg as any[]).some((x) => norm(x) === val);
          case '$ne': return val !== a;
          case '$gt': return val !== null && val > a;
          case '$gte': return val !== null && val >= a;
          case '$lt': return val !== null && val < a;
          case '$lte': return val !== null && val <= a;
          default: throw new Error(`SQLite dev shim: unsupported operator ${op}`);
        }
      });
    }
    return val === norm(cond);
  });
}

function reviveDates(obj: AnyDoc): AnyDoc {
  for (const k of ['createdAt', 'updatedAt']) {
    if (typeof obj[k] === 'string') obj[k] = new Date(obj[k]);
  }
  return obj;
}

/** Supports the update forms the app uses: a plain object, `$set` and `$inc`. */
function applyUpdate(doc: AnyDoc, update: AnyDoc): AnyDoc {
  const next: AnyDoc = { ...doc };
  if (update.$set || update.$inc) {
    Object.assign(next, update.$set ?? {});
    for (const [k, v] of Object.entries(update.$inc ?? {})) next[k] = (Number(next[k]) || 0) + Number(v);
  } else {
    Object.assign(next, update);
  }
  next.updatedAt = new Date();
  return next;
}

export function createSqliteModel(table: string) {
  ensureTable(table);

  const loadAll = (): { rowid: number; doc: AnyDoc }[] => {
    const rows = getDb().prepare(`SELECT rowid_, data FROM ${table} ORDER BY rowid_ ASC`).all();
    return rows.map((r: any) => ({ rowid: r.rowid_ as number, doc: reviveDates(JSON.parse(r.data)) }));
  };

  const persist = (rowid: number | undefined, doc: AnyDoc): number => {
    const json = JSON.stringify(doc);
    if (rowid === undefined) {
      const res = getDb().prepare(`INSERT INTO ${table} (data) VALUES (?)`).run(json);
      return Number(res.lastInsertRowid);
    }
    getDb().prepare(`UPDATE ${table} SET data = ? WHERE rowid_ = ?`).run(json, rowid);
    return rowid;
  };

  class Doc {
    constructor(data: AnyDoc = {}, rowid?: number) {
      Object.assign(this, data);
      Object.defineProperty(this, '_rowid', { value: rowid, writable: true, enumerable: false });
    }

    async save() {
      const self = this as AnyDoc;
      const now = new Date();
      if (self._rowid === undefined) self.createdAt = self.createdAt ?? now;
      self.updatedAt = now;
      self._rowid = persist(self._rowid, { ...self });
      return this;
    }
  }

  const wrap = (rowid: number, doc: AnyDoc) => new Doc(doc, rowid);

  class Query<T> {
    private sortSpec: AnyDoc | null = null;
    private isLean = false;
    private skipN = 0;
    private limitN: number | null = null;
    constructor(private run: (sortSpec: AnyDoc | null, lean: boolean, skip: number, limit: number | null) => T) {}
    skip(n: number) {
      this.skipN = n;
      return this;
    }
    limit(n: number) {
      this.limitN = n;
      return this;
    }
    sort(spec: AnyDoc) {
      this.sortSpec = spec;
      return this;
    }
    lean() {
      this.isLean = true;
      return this;
    }
    then<R1 = T, R2 = never>(
      onFulfilled?: ((v: T) => R1 | PromiseLike<R1>) | null,
      onRejected?: ((e: unknown) => R2 | PromiseLike<R2>) | null
    ) {
      return new Promise<T>((resolve) => resolve(this.run(this.sortSpec, this.isLean, this.skipN, this.limitN))).then(
        onFulfilled,
        onRejected
      );
    }
  }

  const sortRows = (rows: { rowid: number; doc: AnyDoc }[], spec: AnyDoc | null) => {
    if (!spec) return rows;
    const [[key, dir]] = Object.entries(spec);
    const d = Number(dir) < 0 ? -1 : 1;
    return [...rows].sort((a, b) => {
      const av = a.doc[key] instanceof Date ? a.doc[key].getTime() : a.doc[key];
      const bv = b.doc[key] instanceof Date ? b.doc[key].getTime() : b.doc[key];
      if (av < bv) return -1 * d;
      if (av > bv) return 1 * d;
      return (a.rowid - b.rowid) * d; // stable tie-break: insertion order
    });
  };

  return Object.assign(Doc, {
    find(filter: AnyDoc = {}) {
      return new Query((sortSpec, lean, skip, limit) =>
        sortRows(loadAll().filter((r) => matches(r.doc, filter)), sortSpec)
          .slice(skip, limit === null ? undefined : skip + limit)
          .map((r) => (lean ? r.doc : wrap(r.rowid, r.doc)))
      );
    },

    findOne(filter: AnyDoc = {}) {
      return new Query((sortSpec, lean) => {
        const r = sortRows(loadAll().filter((x) => matches(x.doc, filter)), sortSpec)[0];
        return r ? (lean ? r.doc : wrap(r.rowid, r.doc)) : null;
      });
    },

    async create(data: AnyDoc) {
      return new Doc(data).save();
    },

    findOneAndUpdate(filter: AnyDoc, update: AnyDoc) {
      return new Query((_sort, lean) => {
        const r = loadAll().find((x) => matches(x.doc, filter));
        if (!r) return null;
        const updated = applyUpdate(r.doc, update);
        persist(r.rowid, updated);
        return lean ? updated : wrap(r.rowid, updated);
      });
    },

    async countDocuments(filter: AnyDoc = {}) {
      return loadAll().filter((r) => matches(r.doc, filter)).length;
    },

    async insertMany(docs: AnyDoc[]) {
      const now = new Date();
      const db = getDb();
      db.exec('BEGIN');
      try {
        for (const d of docs) persist(undefined, { ...d, createdAt: now, updatedAt: now });
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return docs;
    },

    async updateMany(filter: AnyDoc, update: AnyDoc) {
      const rows = loadAll().filter((r) => matches(r.doc, filter));
      const db = getDb();
      db.exec('BEGIN');
      try {
        for (const r of rows) persist(r.rowid, applyUpdate(r.doc, update));
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return { modifiedCount: rows.length };
    },

    async deleteOne(filter: AnyDoc) {
      const r = loadAll().find((x) => matches(x.doc, filter));
      if (!r) return { deletedCount: 0 };
      getDb().prepare(`DELETE FROM ${table} WHERE rowid_ = ?`).run(r.rowid);
      return { deletedCount: 1 };
    },
  });
}
