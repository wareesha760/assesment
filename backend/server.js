const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");

const app = express();
const PORT = process.env.PORT || 3001;
const DB_PATH = path.join(__dirname, "notes.db");

app.use(cors());
app.use(express.json());

let db;

// --- Persist DB to disk after every write ---
function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// --- Bootstrap ---
async function init() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`PRAGMA foreign_keys = ON;`);

  db.run(`
    CREATE TABLE IF NOT EXISTS notes (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      title      TEXT    NOT NULL DEFAULT 'Untitled',
      body       TEXT    NOT NULL DEFAULT '',
      color      TEXT    NOT NULL DEFAULT '#ffffff',
      pinned     INTEGER NOT NULL DEFAULT 0,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tags (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT    NOT NULL UNIQUE COLLATE NOCASE
    );
    CREATE TABLE IF NOT EXISTS note_tags (
      note_id INTEGER NOT NULL,
      tag_id  INTEGER NOT NULL,
      PRIMARY KEY (note_id, tag_id),
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id)  REFERENCES tags(id)  ON DELETE CASCADE
    );
  `);

  saveDb();
  startServer();
}

// --- Helpers ---
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

function getNoteTags(noteId) {
  return queryAll(
    `SELECT t.id, t.name FROM tags t
     JOIN note_tags nt ON nt.tag_id = t.id
     WHERE nt.note_id = ?`,
    [noteId]
  );
}

function getNoteWithTags(id) {
  const note = queryOne("SELECT * FROM notes WHERE id = ?", [id]);
  if (!note) return null;
  return { ...note, pinned: !!note.pinned, tags: getNoteTags(id) };
}

function upsertTag(name) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  db.run("INSERT OR IGNORE INTO tags (name) VALUES (?)", [trimmed]);
  return queryOne("SELECT id FROM tags WHERE name = ? COLLATE NOCASE", [trimmed]);
}

// --- Routes ---

// GET /notes?tag=&search=
app.get("/notes", (req, res) => {
  const { tag, search } = req.query;

  let sql = `SELECT DISTINCT n.* FROM notes n`;
  const params = [];

  if (tag) {
    sql += ` JOIN note_tags nt ON nt.note_id = n.id
             JOIN tags t ON t.id = nt.tag_id AND LOWER(t.name) = LOWER(?)`;
    params.push(tag);
  }

  if (search) {
    const like = `%${search}%`;
    sql += ` WHERE (n.title LIKE ? OR n.body LIKE ?)`;
    params.push(like, like);
  }

  sql += ` ORDER BY n.pinned DESC, n.updated_at DESC`;

  const notes = queryAll(sql, params);
  const result = notes.map((n) => ({ ...n, pinned: !!n.pinned, tags: getNoteTags(n.id) }));
  res.json(result);
});

// GET /notes/:id
app.get("/notes/:id", (req, res) => {
  const note = getNoteWithTags(parseInt(req.params.id));
  if (!note) return res.status(404).json({ error: "Note not found" });
  res.json(note);
});

// POST /notes
app.post("/notes", (req, res) => {
  const { title = "Untitled", body = "", color = "#ffffff", pinned = false, tags = [] } = req.body;

  db.run(
    `INSERT INTO notes (title, body, color, pinned) VALUES (?, ?, ?, ?)`,
    [title.trim() || "Untitled", body, color, pinned ? 1 : 0]
  );

  // Get the last inserted ID
  const row = queryOne("SELECT last_insert_rowid() as id");
  const noteId = row.id;

  for (const tagName of tags) {
    const tag = upsertTag(tagName);
    if (tag) {
      db.run("INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)", [noteId, tag.id]);
    }
  }

  saveDb();
  res.status(201).json(getNoteWithTags(noteId));
});

// PUT /notes/:id
app.put("/notes/:id", (req, res) => {
  const id = parseInt(req.params.id);
  if (!queryOne("SELECT id FROM notes WHERE id = ?", [id])) {
    return res.status(404).json({ error: "Note not found" });
  }

  const { title, body, color, pinned, tags } = req.body;
  const sets = [];
  const vals = [];

  if (title  !== undefined) { sets.push("title = ?");  vals.push(title.trim() || "Untitled"); }
  if (body   !== undefined) { sets.push("body = ?");   vals.push(body); }
  if (color  !== undefined) { sets.push("color = ?");  vals.push(color); }
  if (pinned !== undefined) { sets.push("pinned = ?"); vals.push(pinned ? 1 : 0); }

  if (sets.length) {
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    db.run(`UPDATE notes SET ${sets.join(", ")} WHERE id = ?`, vals);
  }

  if (Array.isArray(tags)) {
    db.run("DELETE FROM note_tags WHERE note_id = ?", [id]);
    for (const tagName of tags) {
      const tag = upsertTag(tagName);
      if (tag) {
        db.run("INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)", [id, tag.id]);
      }
    }
  }

  saveDb();
  res.json(getNoteWithTags(id));
});

// DELETE /notes/:id
app.delete("/notes/:id", (req, res) => {
  const id = parseInt(req.params.id);
  // Edge case: non-existent note returns 404 instead of silently succeeding
  if (!queryOne("SELECT id FROM notes WHERE id = ?", [id])) {
    return res.status(404).json({ error: "Note not found" });
  }
  // Cascade deletes note_tags rows too (FK ON DELETE CASCADE)
  run("DELETE FROM notes WHERE id = ?", [id]);
  res.json({ deleted: id });
});

// GET /tags
app.get("/tags", (_req, res) => {
  const tags = queryAll(
    `SELECT t.id, t.name, COUNT(nt.note_id) as count
     FROM tags t
     LEFT JOIN note_tags nt ON nt.tag_id = t.id
     GROUP BY t.id
     ORDER BY t.name ASC`
  );
  res.json(tags);
});

// PATCH /notes/:id/pin
app.patch("/notes/:id/pin", (req, res) => {
  const id = parseInt(req.params.id);
  const note = queryOne("SELECT id, pinned FROM notes WHERE id = ?", [id]);
  if (!note) return res.status(404).json({ error: "Note not found" });

  const newPinned = note.pinned ? 0 : 1;
  run("UPDATE notes SET pinned = ?, updated_at = datetime('now') WHERE id = ?", [newPinned, id]);
  res.json(getNoteWithTags(id));
});

// Serve built React app
const staticPath = path.join(__dirname, "../frontend/dist");
if (fs.existsSync(staticPath)) {
  app.use(express.static(staticPath));
  app.get("*", (_req, res) => res.sendFile(path.join(staticPath, "index.html")));
}

function startServer() {
  app.listen(PORT, () => {
    console.log(`✅  Noted API → http://localhost:${PORT}`);
    console.log(`   DB → ${DB_PATH}`);
  });
}

init().catch((err) => {
  console.error("Failed to initialise DB:", err);
  process.exit(1);
});

