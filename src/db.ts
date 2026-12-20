import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const HOME = process.env.CHASE_HOME ?? join(homedir(), ".chase");

export type Obs = {
  id: number; ts: number; session: string; project: string;
  kind: string; title: string; body: string; files: string;
};

// node:sqlite is built into Node >= 22.13 (no native build step). Silence its experimental warning
// so hook output stays clean.
const _emit = process.emitWarning;
process.emitWarning = ((w: any, ...a: any[]) =>
  (typeof w === "string" ? w : w?.message ?? "").includes("SQLite") ? undefined : (_emit as any).call(process, w, ...a)) as any;
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
type DB = InstanceType<typeof import("node:sqlite").DatabaseSync>;

let _db: DB | null = null;

export function db(): DB {
  if (_db) return _db;
  mkdirSync(HOME, { recursive: true });
  const d: DB = new DatabaseSync(join(HOME, "chase.db"));
  d.exec("PRAGMA journal_mode = WAL");
  d.exec(`
    CREATE TABLE IF NOT EXISTS obs(
      id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, session TEXT NOT NULL,
      project TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL, files TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS obs_project_ts ON obs(project, ts DESC);
    CREATE VIRTUAL TABLE IF NOT EXISTS obs_fts USING fts5(
      title, body, files, content='obs', content_rowid='id', tokenize='porter unicode61'
    );
    CREATE TRIGGER IF NOT EXISTS obs_ai AFTER INSERT ON obs BEGIN
      INSERT INTO obs_fts(rowid,title,body,files) VALUES (new.id,new.title,new.body,new.files);
    END;
    CREATE TRIGGER IF NOT EXISTS obs_ad AFTER DELETE ON obs BEGIN
      INSERT INTO obs_fts(obs_fts,rowid,title,body,files) VALUES('delete',old.id,old.title,old.body,old.files);
    END;
  `);
  _db = d;
  return d;
}

export function add(o: Omit<Obs, "id" | "ts"> & { ts?: number }): number {
  const r = db().prepare(
    "INSERT INTO obs(ts,session,project,kind,title,body,files) VALUES (?,?,?,?,?,?,?)"
  ).run(o.ts ?? Date.now(), o.session, o.project, o.kind, o.title, o.body, o.files);
  return Number(r.lastInsertRowid);
}

function ftsQuery(q: string): string {
  const t = q.match(/[\p{L}\p{N}_]+/gu) ?? [];
  return t.map((w) => `"${w}"*`).join(" OR ");
}

export function search(q: string, opts: { project?: string; kind?: string; limit?: number } = {}): Obs[] {
  const m = ftsQuery(q);
  if (!m) return [];
  const where: string[] = ["obs_fts MATCH @m"];
  const p: Record<string, any> = { m, limit: opts.limit ?? 10 };
  if (opts.project) { where.push("o.project = @project"); p.project = opts.project; }
  if (opts.kind) { where.push("o.kind = @kind"); p.kind = opts.kind; }
  return db().prepare(
    `SELECT o.* FROM obs_fts JOIN obs o ON o.id = obs_fts.rowid
     WHERE ${where.join(" AND ")} ORDER BY bm25(obs_fts, 4.0, 1.0, 2.0) LIMIT @limit`
  ).all(p) as Obs[];
}

export function timeline(id: number, before = 5, after = 5): Obs[] {
  const row = db().prepare("SELECT * FROM obs WHERE id=?").get(id) as Obs | undefined;
  if (!row) return [];
  const prev = db().prepare(
    "SELECT * FROM obs WHERE project=? AND ts<=? AND id<? ORDER BY ts DESC, id DESC LIMIT ?"
  ).all(row.project, row.ts, id, before) as Obs[];
  const next = db().prepare(
    "SELECT * FROM obs WHERE project=? AND ts>=? AND id>? ORDER BY ts, id LIMIT ?"
  ).all(row.project, row.ts, id, after) as Obs[];
  return [...prev.reverse(), row, ...next];
}

export function get(ids: number[]): Obs[] {
  if (!ids.length) return [];
  return db().prepare(`SELECT * FROM obs WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY ts`).all(...ids) as Obs[];
}

export function recent(project: string, limit: number): Obs[] {
  return db().prepare("SELECT * FROM obs WHERE project=? ORDER BY ts DESC, id DESC LIMIT ?").all(project, limit) as Obs[];
}

export function forget(id: number): boolean {
  return db().prepare("DELETE FROM obs WHERE id=?").run(id).changes > 0;
}

export function stats(): { total: number; projects: number } {
  const r = db().prepare("SELECT COUNT(*) c, COUNT(DISTINCT project) p FROM obs").get() as { c: number; p: number };
  return { total: r.c, projects: r.p };
}
