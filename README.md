# Noted 📝

A personal notes app with tags, categories, pin-to-top, colour coding, and full-text search. Built with React + Vite (frontend) and Express + sql.js SQLite (backend). Notes persist between restarts in a local `notes.db` file.

---

## Quick Start (fresh machine)

**Requirements:** Node.js ≥ 18

```bash
# 1. Clone / unzip the project
cd noted

# 2. Install all dependencies and build the frontend
npm run setup

# 3. Run the app  ← single command from here on
npm start
```

Then open **http://localhost:3001** in your browser.

> `npm run setup` only needs to run once. After that, `npm start` is the only command you need.

### Development mode (hot-reload)

Open two terminals:

```bash
# Terminal 1 — backend (port 3001)
npm run dev:backend

# Terminal 2 — frontend dev server (port 5173, auto-proxied to backend)
npm run dev:frontend
```

Visit **http://localhost:5173**.

---

## Features

- **Create / read / update / delete** notes
- **Tags & categories** — add freeform tags, filter the sidebar by tag
- **Pin notes** — pinned notes float to the top of every list
- **Colour coding** — 7 note colours (white, cream, mint, lavender, rose, sky, ink-dark)
- **Full-text search** — searches title + body live as you type
- **Auto-save** — changes are debounced and saved to SQLite automatically (no save button needed)
- **Persistent** — data survives process restarts via `notes.db`

---

## Project structure

```
noted/
├── backend/
│   ├── server.js      # Express API + sql.js SQLite
│   ├── package.json
│   └── notes.db       # created on first run
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   └── index.css
│   ├── index.html
│   └── package.json
├── package.json        # root convenience scripts
├── README.md
└── ANSWERS.md
```
