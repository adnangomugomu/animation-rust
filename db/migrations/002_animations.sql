CREATE TABLE IF NOT EXISTS animations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  duration_seconds REAL NOT NULL DEFAULT 3,
  order_index INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'idle',
  notes TEXT NOT NULL DEFAULT '',
  started_at TEXT,
  completed_at TEXT,
  render_status TEXT NOT NULL DEFAULT 'idle',
  render_notes TEXT NOT NULL DEFAULT '',
  render_started_at TEXT,
  render_completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_animations_project ON animations(project_id, order_index);

ALTER TABLE artifacts ADD COLUMN animation_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_artifacts_animation ON artifacts(animation_id);
