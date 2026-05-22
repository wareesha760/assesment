# ANSWERS.md

---

## 1. How to run

**Requirements:** Node.js ≥ 18 (no global installs needed beyond Node).

```bash
cd noted
npm run setup   # installs deps + builds frontend (once)
npm start       # starts the app on http://localhost:3001
```

That's it — two commands on a fresh machine, one from then on.

For development with hot-reload, run `npm run dev:backend` and `npm run dev:frontend` in two terminals, then open `http://localhost:5173`.

---

## 2. Stack choice

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite | Component model maps naturally to the three-pane UI (sidebar, list, editor). Vite's dev-server proxy removes CORS friction during development. |
| Backend | Node.js + Express | Same language as the frontend; zero context-switching. Express is thin enough that the API stays readable without a framework's overhead. |
| Database | sql.js (SQLite compiled to WASM) | Pure-JavaScript SQLite — no native compilation step (no `node-gyp`, no system dependencies). The DB is a single `notes.db` file; persistence is as simple as writing bytes to disk after each write. |

**A worse choice:** MongoDB with Mongoose. A document store is a reasonable fit for notes, but it requires a running daemon, a connection string, and adds operational overhead (memory, port) that is completely unjustified for a local personal notes tool. Relational structure (notes ↔ tags via a join table) is also cleaner in SQL than in a document model. Another bad option: `localStorage` in the browser — it doesn't persist across different browsers/devices, has a 5 MB cap, and would make the app non-runnable as a "fresh machine" test.

---

## 3. One real edge case

**Edge case: deleting a non-existent note returns 404, not a silent no-op.**

**File:** `backend/server.js`, lines around the `DELETE /notes/:id` handler.

```js
// DELETE /notes/:id
app.delete("/notes/:id", (req, res) => {
  const id = parseInt(req.params.id);
  // Edge case: non-existent note returns 404 instead of silently succeeding
  if (!queryOne("SELECT id FROM notes WHERE id = ?", [id])) {
    return res.status(404).json({ error: "Note not found" });
  }
  run("DELETE FROM notes WHERE id = ?", [id]);
  res.json({ deleted: id });
});
```

**Without this handling:** `DELETE /notes/9999` would return `200 OK` with `{ deleted: 9999 }`, giving the client false confidence that a note existed and was removed. This matters in practice when two browser tabs are open — if tab A deletes a note and tab B (with a stale list) tries to delete it again, tab B should receive a clear error rather than a spurious success. The same guard exists in the `PUT /notes/:id` route for updates.

**Bonus — related edge case in the tags editor (`frontend/src/App.jsx`, `TagsEditor` component):** pressing Backspace on an empty tag-input field removes the last tag. Without the `e.key === "Backspace" && !input` guard, the keydown handler would never fire and users would have no keyboard-first way to undo an accidentally added tag.

---

## 4. AI usage

| # | Tool | What I asked | What it gave | What I changed |
|---|---|---|---|---|
| 1 | Claude | "Design a 3-pane notes UI in React — sidebar (tags), note list, editor. Editorial newspaper aesthetic, warm paper tones, Playfair Display serif headings." | A full App.jsx + CSS scaffold with the three-pane layout, Playfair Display typography, and grain overlay effect. | The auto-save debounce timer was initially reset in a `useEffect` cleanup, which caused saves to be skipped when rapidly switching notes. I moved the timer into a `useRef` so it persists across re-renders and clears correctly. I also changed the color-picker from `<input type="color">` (which opens the OS picker, ugly and slow) to a row of styled circular swatches. |
| 2 | Claude | "Write an Express + sql.js SQLite backend with CRUD for notes and a many-to-many tags table. Persist the DB to disk after every write." | A complete `server.js` with all routes, the `saveDb()` helper, and schema setup. | The original used `better-sqlite3` (native addon), which requires `node-gyp` and breaks on restricted environments. I switched to `sql.js` (pure WASM) and rewrote the query helpers (`queryAll`, `queryOne`) since sql.js has a cursor-based API instead of `db.prepare().all()`. |
| 3 | Claude | "Write the ANSWERS.md for a fellowship technical assessment." | Draft answers for all 5 questions. | Rewrote the edge-case section to point to a specific line number and added the secondary backspace edge case, which the AI draft had omitted. Tightened the stack-choice table to focus on the actual trade-offs rather than a generic "here are some pros and cons" list. |

---

## 5. Honest gap

**The gap:** There is no conflict resolution when the same note is open in two tabs simultaneously. Both tabs auto-save on a 900 ms debounce; the last write wins and silently overwrites the other. In a multi-tab or multi-user scenario this is data loss.

**What I would do with another day:** Add an `updated_at`-based optimistic-lock check in the `PUT /notes/:id` handler. The client would send the `updated_at` it last saw; the server would reject the update with `409 Conflict` if the stored `updated_at` is newer. The frontend would then show a diff/merge dialog (show stored vs. local) rather than silently clobbering the other version. This is the same pattern Git uses for fast-forward checks and is a well-understood solution.

A secondary gap: the full-text search is a simple SQL `LIKE '%query%'` scan — it won't scale beyond a few thousand notes and doesn't support fuzzy matching. The fix would be enabling SQLite's FTS5 extension (already available in sql.js) and indexing the `title` and `body` columns.
