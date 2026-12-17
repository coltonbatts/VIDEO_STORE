import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const current = 1;

function version(db: DatabaseSync) {
  const value = Number(db.prepare("PRAGMA user_version").get()!.user_version);
  if (value !== 0 && value !== current)
    throw Error(
      `Unsupported Video Store history version ${value}. Open with a compatible release.`,
    );
  return value;
}

// Version zero covers both the jobs-only lab and the unversioned Store.
export function openHistory(root: string) {
  const path = join(root, "history.sqlite");
  if (existsSync(path)) {
    const probe = new DatabaseSync(path, { readOnly: true });
    try {
      version(probe);
    } finally {
      probe.close();
    }
  }
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA foreign_keys=ON; BEGIN IMMEDIATE");
    const old = version(db);
    if (old === 0)
      db.exec(`
 CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, body TEXT);
 CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY,name TEXT NOT NULL,ext TEXT,kind TEXT,at INTEGER,bytes INTEGER,width INTEGER,height INTEGER,duration REAL,codec TEXT,favorite INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS collections(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE NOT NULL);
 CREATE TABLE IF NOT EXISTS members(collection INTEGER REFERENCES collections(id),asset TEXT NOT NULL,PRIMARY KEY(collection,asset));
 CREATE TABLE IF NOT EXISTS image_details(
   asset TEXT PRIMARY KEY REFERENCES imports(id),
   source TEXT NOT NULL, prompt TEXT NOT NULL, notes TEXT NOT NULL,
   parent TEXT REFERENCES imports(id), revision INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS image_parent ON image_details(parent);
CREATE TABLE IF NOT EXISTS titles(asset TEXT PRIMARY KEY REFERENCES imports(id),source TEXT NOT NULL,previous TEXT REFERENCES titles(asset),settings TEXT NOT NULL,manifest TEXT NOT NULL,metadata TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS title_plates(asset TEXT PRIMARY KEY REFERENCES titles(asset),png BLOB NOT NULL);
`);
    // IF NOT EXISTS cannot tell us whether an old table has compatible columns.
    for (const select of [
      "id,body FROM jobs",
      "id,name,ext,kind,at,bytes,width,height,duration,codec,favorite FROM imports",
      "id,name FROM collections",
      "collection,asset FROM members",
      "asset,source,prompt,notes,parent,revision FROM image_details",
      "asset,source,previous,settings,manifest,metadata FROM titles",
      "asset,png FROM title_plates",
    ])
      db.prepare("SELECT " + select + " LIMIT 0");
    if (old === 0) db.exec("PRAGMA user_version=" + current);
    db.exec("COMMIT");
    return db;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    db.close();
    throw error;
  }
}
