import { Database } from "bun:sqlite";
import { join } from "path";

const DB_PATH = process.env.DB_PATH || join(import.meta.dir, "../../data.db");

export const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent performance
db.run("PRAGMA journal_mode = WAL");
db.run("PRAGMA foreign_keys = ON");

// ── Schema ──────────────────────────────────────────────────────────────────

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT    NOT NULL UNIQUE,
    password    TEXT    NOT NULL,
    created_at  INTEGER NOT NULL DEFAULT (unixepoch())
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS classrooms (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    code        TEXT    NOT NULL UNIQUE,
    owner_id    INTEGER NOT NULL REFERENCES users(id),
    created_at  INTEGER NOT NULL DEFAULT (unixepoch())
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS classroom_members (
    classroom_id INTEGER NOT NULL REFERENCES classrooms(id),
    user_id      INTEGER NOT NULL REFERENCES users(id),
    joined_at    INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (classroom_id, user_id)
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS quest_progress (
    user_id       INTEGER NOT NULL REFERENCES users(id),
    quest_index   INTEGER NOT NULL,
    completed     INTEGER NOT NULL DEFAULT 0,
    completed_at  INTEGER,
    PRIMARY KEY (user_id, quest_index)
  )
`);

// ── Query helpers ────────────────────────────────────────────────────────────

export const queries = {
  // Users
  getUserByUsername: db.prepare("SELECT * FROM users WHERE username = ?"),
  getUserById:       db.prepare("SELECT id, username, created_at FROM users WHERE id = ?"),
  createUser:        db.prepare("INSERT INTO users (username, password) VALUES (?, ?) RETURNING id, username, created_at"),

  // Classrooms
  createClassroom:   db.prepare("INSERT INTO classrooms (name, code, owner_id) VALUES (?, ?, ?) RETURNING *"),
  getClassroomByCode: db.prepare("SELECT * FROM classrooms WHERE code = ?"),
  getClassroomById:  db.prepare("SELECT c.*, u.username as owner_name FROM classrooms c JOIN users u ON c.owner_id = u.id WHERE c.id = ?"),
  listClassrooms:    db.prepare("SELECT c.*, u.username as owner_name, (SELECT COUNT(*) FROM classroom_members WHERE classroom_id = c.id) as member_count FROM classrooms c JOIN users u ON c.owner_id = u.id ORDER BY c.created_at DESC"),

  // Membership
  joinClassroom:     db.prepare("INSERT OR IGNORE INTO classroom_members (classroom_id, user_id) VALUES (?, ?)"),
  isMember:          db.prepare("SELECT 1 FROM classroom_members WHERE classroom_id = ? AND user_id = ?"),
  getClassroomMembers: db.prepare(`
    SELECT u.id, u.username,
           COUNT(qp.quest_index) as completed_quests,
           MAX(qp.completed_at) as last_activity
    FROM classroom_members cm
    JOIN users u ON cm.user_id = u.id
    LEFT JOIN quest_progress qp ON qp.user_id = u.id AND qp.completed = 1
    WHERE cm.classroom_id = ?
    GROUP BY u.id, u.username
    ORDER BY completed_quests DESC, last_activity ASC
  `),

  // Quest progress
  getProgress:       db.prepare("SELECT quest_index, completed, completed_at FROM quest_progress WHERE user_id = ?"),
  upsertProgress:    db.prepare(`
    INSERT INTO quest_progress (user_id, quest_index, completed, completed_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, quest_index) DO UPDATE SET
      completed = excluded.completed,
      completed_at = COALESCE(quest_progress.completed_at, excluded.completed_at)
  `),
};
