import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { FILE_RE } from "./filenames";

const DATA_DIR = path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
// 집주인 인증 증빙 서류: 공개 경로로 제공하지 않고 관리자만 열람
export const PROOF_DIR = path.join(DATA_DIR, "proofs");

const g = globalThis as unknown as { __db?: DatabaseSync; __quoteCleanupTimer?: ReturnType<typeof setInterval> };

function open(): DatabaseSync {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(PROOF_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, "interior.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      real_name TEXT,
      company TEXT NOT NULL,
      trade TEXT NOT NULL DEFAULT '',
      identity_hash TEXT UNIQUE,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      apt_name TEXT NOT NULL,
      address TEXT NOT NULL,
      unit_info TEXT NOT NULL DEFAULT '',
      pyeong REAL NOT NULL,
      started_on TEXT,
      finished_on TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_posts_apt ON posts(apt_name);
    CREATE TABLE IF NOT EXISTS work_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      worked_on TEXT,
      sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS as_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      reported_on TEXT,
      issue TEXT NOT NULL,
      action TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT '접수',
      resolved_on TEXT,
      sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      work_item_id INTEGER REFERENCES work_items(id) ON DELETE CASCADE,
      as_record_id INTEGER REFERENCES as_records(id) ON DELETE CASCADE,
      file TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS post_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      editor_id INTEGER NOT NULL,
      snapshot TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT
    );
  `);
  const cols = db.prepare("PRAGMA table_info(users)").all() as unknown as { name: string }[];
  if (!cols.some((c) => c.name === "role")) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'contractor'");
  }
  const ccols = db.prepare("PRAGMA table_info(comments)").all() as unknown as { name: string }[];
  if (!ccols.some((c) => c.name === "kind")) {
    db.exec("ALTER TABLE comments ADD COLUMN kind TEXT NOT NULL DEFAULT 'general'");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS portfolio_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      file TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS schedule_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      start_on TEXT,
      end_on TEXT,
      note TEXT NOT NULL DEFAULT '',
      sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS owner_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      proof_file TEXT NOT NULL,
      memo TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT,
      UNIQUE (post_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS quote_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      contractor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_quote_requests_contractor ON quote_requests(contractor_id, created_at);
    CREATE TABLE IF NOT EXISTS blacklist_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      company TEXT NOT NULL,
      representative TEXT NOT NULL,
      region TEXT NOT NULL,
      category TEXT NOT NULL,
      detail TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      public_summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_blacklist_status ON blacklist_reports(status, id);
    CREATE TABLE IF NOT EXISTS proof_delete_queue (
      file TEXT PRIMARY KEY
    );
  `);
  const pcols = db.prepare("PRAGMA table_info(posts)").all() as unknown as { name: string }[];
  if (!pcols.some((c) => c.name === "portfolio_summary")) {
    db.exec("ALTER TABLE posts ADD COLUMN portfolio_summary TEXT NOT NULL DEFAULT ''");
  }
  if (!pcols.some((c) => c.name === "status")) {
    // 기존 글은 승인된 것으로 간주
    db.exec("ALTER TABLE posts ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
    db.exec("ALTER TABLE posts ADD COLUMN reject_reason TEXT NOT NULL DEFAULT ''");
    db.exec("ALTER TABLE posts ADD COLUMN reviewed_at TEXT");
  }
  return db;
}

export const db = g.__db ?? (g.__db = open());

export function cleanupPendingProofs(onlyFiles?: string[]) {
  const files = onlyFiles ?? (db.prepare("SELECT file FROM proof_delete_queue").all() as { file: string }[]).map((row) => row.file);
  const errors: unknown[] = [];
  for (const file of files) {
    try {
      if (!FILE_RE.test(file)) throw new Error("삭제 대기 중인 증빙 파일명이 올바르지 않습니다.");
      fs.rmSync(path.join(PROOF_DIR, file), { force: true });
      db.prepare("DELETE FROM proof_delete_queue WHERE file=?").run(file);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw new AggregateError(errors, "일부 증빙 파일 삭제에 실패했습니다.");
}

if (!g.__quoteCleanupTimer) {
  const cleanup = () => {
    try {
      db.prepare("DELETE FROM quote_requests WHERE created_at <= datetime('now','-6 months')").run();
      cleanupPendingProofs();
    } catch (error) {
      console.error("개인정보 정리 작업 실패", error);
    }
  };
  cleanup();
  g.__quoteCleanupTimer = setInterval(cleanup, 60 * 60 * 1000);
  g.__quoteCleanupTimer.unref();
}

type Param = string | number | null;

export function all<T>(sql: string, ...p: Param[]): T[] {
  return db.prepare(sql).all(...p) as unknown as T[];
}
export function get<T>(sql: string, ...p: Param[]): T | undefined {
  return db.prepare(sql).get(...p) as unknown as T | undefined;
}
export function run(sql: string, ...p: Param[]) {
  return db.prepare(sql).run(...p);
}
export function tx<T>(fn: () => T): T {
  db.exec("BEGIN");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
