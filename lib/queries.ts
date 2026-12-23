import { getDb } from "./db";
import type { StageSlug, StageStatus } from "./stages";

export type ProjectRow = {
  id: number;
  slug: string;
  name: string;
  description: string;
  style: string;
  status: string;
  current_stage: StageSlug;
  created_at: string;
  updated_at: string;
};

export type ProjectSummary = ProjectRow & {
  thumbnail: string | null;
  done_count: number;
  queued_count: number;
  total_count: number;
};

export type StageRow = {
  id: number;
  project_id: number;
  stage: StageSlug;
  order_index: number;
  prompt: string;
  status: StageStatus;
  notes: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
};

export type AnimationRow = {
  id: number;
  project_id: number;
  title: string;
  prompt: string;
  duration_seconds: number;
  order_index: number;
  status: StageStatus;
  notes: string;
  started_at: string | null;
  completed_at: string | null;
  render_status: StageStatus;
  render_notes: string;
  render_started_at: string | null;
  render_completed_at: string | null;
  render_preset: string;
  render_width: number;
  render_height: number;
  created_at: string;
  updated_at: string;
};

export type ArtifactRow = {
  id: number;
  project_id: number;
  stage: StageSlug;
  animation_id: number | null;
  kind: string;
  label: string;
  path: string;
  meta: string;
  created_at: string;
};

export type EventRow = {
  id: number;
  project_id: number;
  stage: string | null;
  level: string;
  message: string;
  created_at: string;
};

export function listProjects(): ProjectSummary[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        p.*,
        (
          SELECT a.path FROM artifacts a
          WHERE a.project_id = p.id AND a.kind = 'image'
          ORDER BY a.id ASC LIMIT 1
        ) AS thumbnail,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id AND s.status = 'done') AS done_count,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id AND s.status = 'queued') AS queued_count,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id) AS total_count
      FROM projects p
      ORDER BY p.updated_at DESC, p.id DESC
    `,
    )
    .all() as ProjectSummary[];
}

export function getProjectBySlug(slug: string): ProjectRow | undefined {
  return getDb()
    .prepare("SELECT * FROM projects WHERE slug = ?")
    .get(slug) as ProjectRow | undefined;
}

export function getStages(projectId: number): StageRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM stages WHERE project_id = ? ORDER BY order_index ASC",
    )
    .all(projectId) as StageRow[];
}

export function getArtifacts(projectId: number): ArtifactRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM artifacts WHERE project_id = ? ORDER BY stage ASC, id ASC",
    )
    .all(projectId) as ArtifactRow[];
}

export function getEvents(projectId: number, limit = 40): EventRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM events WHERE project_id = ? ORDER BY id DESC LIMIT ?",
    )
    .all(projectId, limit) as EventRow[];
}

export function getAnimations(projectId: number): AnimationRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM animations WHERE project_id = ? ORDER BY order_index ASC, id ASC",
    )
    .all(projectId) as AnimationRow[];
}

export function getProjectDetail(slug: string) {
  const project = getProjectBySlug(slug);
  if (!project) return null;
  return {
    project,
    stages: getStages(project.id),
    animations: getAnimations(project.id),
    artifacts: getArtifacts(project.id),
    events: getEvents(project.id),
  };
}

export function countProjects(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS count FROM projects")
    .get() as { count: number };
  return row.count;
}
