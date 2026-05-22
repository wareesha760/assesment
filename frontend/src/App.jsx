import { useState, useEffect, useCallback, useRef } from "react";
import { getNotes, createNote, updateNote, deleteNote, pinNote, getTags } from "./api";
import "./index.css";

const NOTE_COLORS = [
  { hex: "#ffffff", label: "White" },
  { hex: "#fff8e8", label: "Cream" },
  { hex: "#e8f4f0", label: "Mint" },
  { hex: "#f0e8f4", label: "Lavender" },
  { hex: "#f4ece8", label: "Rose" },
  { hex: "#e8eef4", label: "Sky" },
  { hex: "#1a1610", label: "Ink" },
];

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr.replace(" ", "T") + "Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function TagsEditor({ tags, onChange }) {
  const [input, setInput] = useState("");

  function addTag(raw) {
    const t = raw.trim().toLowerCase().replace(/\s+/g, "-");
    if (!t || tags.includes(t)) { setInput(""); return; }
    onChange([...tags, t]);
    setInput("");
  }

  function removeTag(t) { onChange(tags.filter(x => x !== t)); }

  return (
    <div className="tags-editor">
      <span className="tags-editor-label">TAGS</span>
      {tags.map(t => (
        <span key={t} className="tag-pill">
          #{t}
          <button onClick={() => removeTag(t)}>×</button>
        </span>
      ))}
      <input
        className="tag-input"
        value={input}
        placeholder="add tag…"
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === "," || e.key === " ") {
            e.preventDefault(); addTag(input);
          }
          // Edge case: backspace on empty input removes last tag
          if (e.key === "Backspace" && !input && tags.length) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => input.trim() && addTag(input)}
      />
    </div>
  );
}

function NoteEditor({ note, onSave, onDelete, onPin }) {
  const [title, setTitle]   = useState(note.title);
  const [body, setBody]     = useState(note.body);
  const [color, setColor]   = useState(note.color);
  const [tags, setTags]     = useState(note.tags?.map(t => t.name) ?? []);
  const [saved, setSaved]   = useState(false);
  const timerRef = useRef(null);
  const titleRef = useRef(null);

  // Reset form when note changes
  useEffect(() => {
    setTitle(note.title);
    setBody(note.body);
    setColor(note.color);
    setTags(note.tags?.map(t => t.name) ?? []);
  }, [note.id]);

  // Auto-save with debounce
  const triggerSave = useCallback((t, b, c, tg) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      await onSave(note.id, { title: t, body: b, color: c, tags: tg });
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    }, 900);
  }, [note.id, onSave]);

  function change(field, value) {
    const next = { title, body, color, tags, [field]: value };
    if (field === "title") setTitle(value);
    if (field === "body")  setBody(value);
    if (field === "color") setColor(value);
    if (field === "tags")  setTags(value);
    triggerSave(next.title, next.body, next.color, next.tags);
  }

  // Auto-resize textarea
  function autoResize(el) {
    if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }
  }

  const isDark = color === "#1a1610";

  return (
    <div className="editor-pane" style={{ background: color === "#ffffff" ? "var(--surface)" : color }}>
      <div className="editor-toolbar" style={{ background: color === "#ffffff" ? "var(--surface)" : color, borderBottomColor: isDark ? "rgba(255,255,255,0.1)" : "var(--border)" }}>
        <button
          className={`toolbar-btn${note.pinned ? " pin-active" : ""}`}
          onClick={() => onPin(note.id)}
          title={note.pinned ? "Unpin" : "Pin note"}
        >
          📌 {note.pinned ? "Pinned" : "Pin"}
        </button>
        <div className="color-picker-row">
          <span className="color-label" style={{ color: isDark ? "rgba(255,255,255,0.4)" : "var(--muted)" }}>COLOR</span>
          {NOTE_COLORS.map(c => (
            <div
              key={c.hex}
              className={`color-swatch${color === c.hex ? " active" : ""}`}
              style={{
                background: c.hex,
                border: `2px solid ${color === c.hex ? (isDark ? "white" : "var(--text)") : "var(--border)"}`,
              }}
              title={c.label}
              onClick={() => change("color", c.hex)}
            />
          ))}
        </div>
        <div className="toolbar-spacer" />
        <span className={`save-indicator${saved ? " visible" : ""}`} style={{ color: isDark ? "rgba(255,255,255,0.4)" : "var(--muted)" }}>
          ✓ saved
        </span>
        <button
          className="toolbar-btn danger"
          style={{ color: isDark ? "rgba(255,255,255,0.5)" : undefined }}
          onClick={() => { if (window.confirm("Delete this note?")) onDelete(note.id); }}
        >
          Delete
        </button>
      </div>

      <div className="editor-body">
        <textarea
          ref={titleRef}
          className="title-input"
          rows={1}
          placeholder="Untitled"
          value={title}
          style={{ color: isDark ? "rgba(255,255,255,0.92)" : "var(--text)" }}
          onChange={e => { autoResize(e.target); change("title", e.target.value); }}
          onInput={e => autoResize(e.target)}
        />
        <hr className="divider-line" style={{ borderColor: isDark ? "rgba(255,255,255,0.12)" : "var(--border)" }} />
        <TagsEditor tags={tags} onChange={v => change("tags", v)} />
        <textarea
          className="body-textarea"
          placeholder="Start writing…"
          value={body}
          style={{ color: isDark ? "rgba(255,255,255,0.8)" : "var(--text)" }}
          onChange={e => { autoResize(e.target); change("body", e.target.value); }}
          onInput={e => autoResize(e.target)}
        />
        <div className="note-timestamps" style={{ color: isDark ? "rgba(255,255,255,0.3)" : undefined, borderTopColor: isDark ? "rgba(255,255,255,0.1)" : undefined }}>
          Created {formatDate(note.created_at)} · Updated {formatDate(note.updated_at)}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [notes, setNotes]     = useState([]);
  const [tags, setTags]       = useState([]);
  const [activeTag, setActiveTag] = useState(null);
  const [search, setSearch]   = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);

  const selectedNote = notes.find(n => n.id === selectedId) ?? null;

  async function loadNotes(tag = activeTag, q = search) {
    const params = {};
    if (tag)  params.tag    = tag;
    if (q)    params.search = q;
    const data = await getNotes(params);
    setNotes(data);
    setLoading(false);
  }

  async function loadTags() {
    const data = await getTags();
    setTags(data);
  }

  useEffect(() => {
    loadNotes();
    loadTags();
  }, []);

  // Re-fetch when filter changes
  useEffect(() => { loadNotes(activeTag, search); }, [activeTag, search]);

  async function handleCreate() {
    const note = await createNote({ title: "Untitled", body: "", tags: activeTag ? [activeTag] : [] });
    await loadNotes();
    await loadTags();
    setSelectedId(note.id);
  }

  async function handleSave(id, data) {
    const updated = await updateNote(id, data);
    setNotes(prev => prev.map(n => n.id === id ? updated : n));
    await loadTags();
  }

  async function handleDelete(id) {
    await deleteNote(id);
    setSelectedId(null);
    await loadNotes();
    await loadTags();
  }

  async function handlePin(id) {
    const updated = await pinNote(id);
    setNotes(prev => prev.map(n => n.id === id ? updated : n));
  }

  return (
    <div className="app">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">Noted<span>.</span></div>
          <div className="sidebar-subtitle">personal notes</div>
        </div>
        <div className="sidebar-search">
          <input
            placeholder="Search notes…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="sidebar-tags">
          <div className="sidebar-section-label">CATEGORIES</div>
          <button
            className={`tag-btn${!activeTag ? " active" : ""}`}
            onClick={() => setActiveTag(null)}
          >
            All Notes
            <span className="count">{tags.reduce((s, t) => s + t.count, 0) || notes.length}</span>
          </button>
          {tags.map(t => (
            <button
              key={t.id}
              className={`tag-btn${activeTag === t.name ? " active" : ""}`}
              onClick={() => setActiveTag(activeTag === t.name ? null : t.name)}
            >
              #{t.name}
              <span className="count">{t.count}</span>
            </button>
          ))}
        </div>
        <button className="new-note-btn" onClick={handleCreate}>+ New Note</button>
      </aside>

      {/* Note list */}
      <section className="notes-pane">
        <div className="notes-pane-header">
          <span className="notes-pane-title">
            {activeTag ? `#${activeTag}` : search ? `"${search}"` : "All Notes"}
          </span>
          <span className="notes-pane-count">{notes.length}</span>
        </div>
        <div className="notes-list">
          {loading ? (
            <div className="empty-state"><p>Loading…</p></div>
          ) : notes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📝</div>
              <p>{search || activeTag ? "No notes match this filter." : "No notes yet.\nClick + New Note to begin."}</p>
            </div>
          ) : notes.map(note => (
            <div
              key={note.id}
              className={`note-card${selectedId === note.id ? " selected" : ""}${note.pinned ? " pinned" : ""}`}
              onClick={() => setSelectedId(note.id)}
            >
              <div className="note-card-title">
                <span className="note-card-color-dot" style={{ background: note.color, border: note.color === "#1a1610" ? "1px solid #666" : undefined }} />
                {note.pinned && <span className="pin-icon">📌</span>}
                {note.title || "Untitled"}
              </div>
              <div className="note-card-preview">{note.body?.slice(0, 80) || "Empty note"}</div>
              <div className="note-card-meta">
                <span className="note-card-date">{formatDate(note.updated_at)}</span>
                {note.tags?.slice(0, 2).map(t => (
                  <span key={t.id} className="note-tag-chip">#{t.name}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Editor */}
      {selectedNote ? (
        <NoteEditor
          key={selectedNote.id}
          note={selectedNote}
          onSave={handleSave}
          onDelete={handleDelete}
          onPin={handlePin}
        />
      ) : (
        <div className="editor-pane">
          <div className="editor-empty">
            <div className="editor-empty-quote">"A short pencil is better than a long memory."</div>
            <button className="new-note-btn" onClick={handleCreate} style={{ width: 160, marginTop: 24 }}>
              + New Note
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
