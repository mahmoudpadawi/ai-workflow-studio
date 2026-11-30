// قاعدة بيانات SQLite محلية باستخدام وحدة node:sqlite المدمجة في Node (بدون أي مكتبات خارجية).
import fs from "node:fs";
import path from "node:path";

type DB = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...p: unknown[]): any[];
    get(...p: unknown[]): any;
    run(...p: unknown[]): { lastInsertRowid: number | bigint; changes: number | bigint };
  };
};

const g = globalThis as unknown as { __awsDb?: DB; __awsPath?: string };

export function dbPath() {
  return process.env.AWS_DB_PATH || path.join(process.cwd(), "data", "studio.db");
}

export function db(): DB {
  const p = dbPath();
  if (g.__awsDb && g.__awsPath === p) return g.__awsDb;
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const mod = (process as any).getBuiltinModule("node:sqlite");
  const d: DB = new mod.DatabaseSync(p);
  d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  d.exec(SCHEMA);
  const cols = d.prepare("PRAGMA table_info(agents)").all().map((c: any) => c.name);
  if (!cols.includes("enabled")) d.exec("ALTER TABLE agents ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1");
  if (!cols.includes("is_default")) d.exec("ALTER TABLE agents ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("limit_hit")) d.exec("ALTER TABLE agents ADD COLUMN limit_hit INTEGER NOT NULL DEFAULT 0");
  const pcols = d.prepare("PRAGMA table_info(projects)").all().map((c: any) => c.name);
  if (!pcols.includes("auto_failover")) d.exec("ALTER TABLE projects ADD COLUMN auto_failover INTEGER NOT NULL DEFAULT 0");
  const tcols = d.prepare("PRAGMA table_info(tasks)").all().map((c: any) => c.name);
  if (!tcols.includes("handoffs")) d.exec("ALTER TABLE tasks ADD COLUMN handoffs INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("hidden")) d.exec("ALTER TABLE agents ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("usage_pct")) d.exec("ALTER TABLE agents ADD COLUMN usage_pct REAL");
  if (!pcols.includes("failover_threshold")) d.exec("ALTER TABLE projects ADD COLUMN failover_threshold INTEGER NOT NULL DEFAULT 90");
  g.__awsDb = d;
  g.__awsPath = p;
  seedAgentsIfEmpty(d);
  return d;
}

export function closeDb() {
  const d = g.__awsDb as any;
  if (d?.close) d.close();
  g.__awsDb = undefined;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'mixed', priority TEXT NOT NULL DEFAULT 'medium',
  due_date TEXT, deliverable TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL, final_approved INTEGER NOT NULL DEFAULT 0,
  delivery_md TEXT,
  auto_failover INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL,
  strengths TEXT NOT NULL, weaknesses TEXT NOT NULL, suitable TEXT NOT NULL,
  url TEXT, session_status TEXT NOT NULL DEFAULT 'awaiting_user',
  quality REAL NOT NULL DEFAULT 8, speed REAL NOT NULL DEFAULT 1, skills TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1, is_default INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  skill TEXT NOT NULL DEFAULT 'coordination',
  agent_id TEXT NOT NULL REFERENCES agents(id), support_agent_id TEXT,
  reason TEXT NOT NULL DEFAULT '', est_hours REAL NOT NULL DEFAULT 1, offset_hours REAL NOT NULL DEFAULT 0,
  acceptance TEXT NOT NULL DEFAULT '', prompt TEXT NOT NULL DEFAULT '', inputs TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo', progress INTEGER NOT NULL DEFAULT 0,
  output TEXT NOT NULL DEFAULT '', review_notes TEXT NOT NULL DEFAULT '', block_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT
);
CREATE TABLE IF NOT EXISTS subtasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL, title TEXT NOT NULL, output TEXT NOT NULL DEFAULT '',
  agent_id TEXT, usage_after REAL, done_at TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, message TEXT NOT NULL, link TEXT,
  project_id INTEGER, task_id INTEGER, read INTEGER NOT NULL DEFAULT 0, ts TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS task_deps (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  dep_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, dep_id)
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER, task_id INTEGER, agent_id TEXT,
  message TEXT NOT NULL, ts TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL, size INTEGER NOT NULL, text_content TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  text TEXT NOT NULL, ts TEXT NOT NULL
);
`;

import { AGENT_SEED } from "./agents";
function seedAgentsIfEmpty(d: DB) {
  const n = d.prepare("SELECT COUNT(*) c FROM agents").get().c as number;
  if (n > 0) return;
  const ins = d.prepare(
    "INSERT INTO agents (id,name,role,strengths,weaknesses,suitable,url,session_status,quality,speed,skills,enabled,is_default) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,1)"
  );
  for (const a of AGENT_SEED) {
    ins.run(a.id, a.name, a.role, JSON.stringify(a.strengths), JSON.stringify(a.weaknesses), JSON.stringify(a.suitable),
      a.url, a.id === "instinct" ? "ready" : "awaiting_user", a.quality, a.speed, JSON.stringify(a.skills));
  }
}

export const now = () => new Date().toISOString();
