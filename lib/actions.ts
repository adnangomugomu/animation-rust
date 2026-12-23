"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { forceRemoveProjectDir } from "./project-fs";
import { STAGES, isStageSlug, slugify, type StageSlug } from "./stages";

export type FormState = { error?: string };

function logEvent(
  projectId: number,
  stage: string | null,
  level: string,
  message: string,
) {
  getDb()
    .prepare(
      "INSERT INTO events (project_id, stage, level, message) VALUES (?, ?, ?, ?)",
    )
    .run(projectId, stage, level, message);
}

export async function createProjectAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  const rawSlug = String(formData.get("slug") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const style = String(formData.get("style") ?? "").trim();

  if (!name) return { error: "Nama projek wajib diisi." };
  if (name.length > 100) return { error: "Nama projek maksimal 100 karakter." };

  const slug = slugify(rawSlug || name);
  if (!slug) {
    return { error: "Slug tidak valid. Gunakan huruf, angka, dan tanda hubung." };
  }

  const db = getDb();
  const exists = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug);
  if (exists) return { error: `Slug "${slug}" sudah dipakai.` };

  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO projects (slug, name, description, style, status, current_stage)
         VALUES (?, ?, ?, ?, 'draft', 'reference')`,
      )
      .run(slug, name, description, style);
    const projectId = Number(info.lastInsertRowid);
    const insertStage = db.prepare(
      `INSERT INTO stages (project_id, stage, order_index, prompt, status)
       VALUES (?, ?, ?, ?, 'idle')`,
    );
    for (const stage of STAGES) {
      insertStage.run(projectId, stage.slug, stage.order, "");
    }
    db.prepare(
      "INSERT INTO events (project_id, stage, level, message) VALUES (?, NULL, 'info', ?)",
    ).run(projectId, "Projek dibuat.");
    return projectId;
  });

  create();
  revalidatePath("/");
  redirect(`/projects/${slug}`);
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const db = getDb();
  const project = db
    .prepare("SELECT id, slug FROM projects WHERE slug = ?")
    .get(slug) as { id: number; slug: string } | undefined;
  if (!project) redirect("/");

  forceRemoveProjectDir(project.slug);
  db.prepare("DELETE FROM projects WHERE id = ?").run(project.id);

  revalidatePath("/");
  redirect("/");
}

function revalidateProject(slug: string) {
  revalidatePath("/");
  revalidatePath(`/projects/${slug}`);
}

export async function savePromptAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const prompt = String(formData.get("prompt") ?? "").trim();

  if (!isStageSlug(stage)) return;
  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return;

  const current = db
    .prepare("SELECT * FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage) as { status: string; prompt: string } | undefined;
  if (!current) return;

  const promptChanged = current.prompt !== prompt;
  const update = db.transaction(() => {
    db.prepare(
      "UPDATE stages SET prompt = ?, updated_at = datetime('now') WHERE project_id = ? AND stage = ?",
    ).run(prompt, project.id, stage);

    if (promptChanged) {
      db.prepare(
        "UPDATE projects SET updated_at = datetime('now') WHERE id = ?",
      ).run(project.id);

      if (current.status === "done") {
        db.prepare(
          "UPDATE stages SET status = 'stale', updated_at = datetime('now') WHERE project_id = ? AND stage = ?",
        ).run(project.id, stage);
        invalidateDependents(project.id, stage);
        logEvent(
          project.id,
          stage,
          "warn",
          "Prompt berubah setelah selesai. Tahap ditandai perlu diulang.",
        );
      }
    }
  });
  update();
  revalidateProject(slug);
}

function invalidateDependents(projectId: number, stage: StageSlug) {
  const db = getDb();
  const orderRow = db
    .prepare("SELECT order_index FROM stages WHERE project_id = ? AND stage = ?")
    .get(projectId, stage) as { order_index: number } | undefined;
  if (!orderRow) return;
  const dependents = db
    .prepare(
      "SELECT id, status FROM stages WHERE project_id = ? AND order_index > ? ORDER BY order_index ASC",
    )
    .all(projectId, orderRow.order_index) as { id: number; status: string }[];
  for (const dep of dependents) {
    if (dep.status === "done" || dep.status === "queued" || dep.status === "running") {
      db.prepare(
        "UPDATE stages SET status = 'stale', updated_at = datetime('now') WHERE id = ?",
      ).run(dep.id);
    }
  }
}

export async function queueStageAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const prompt = String(formData.get("prompt") ?? "").trim();

  if (!isStageSlug(stage) || !prompt) return;
  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return;

  const orderRow = db
    .prepare("SELECT order_index FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage) as { order_index: number } | undefined;
  if (!orderRow) return;

  const prereqNotDone = db
    .prepare(
      "SELECT stage, status FROM stages WHERE project_id = ? AND order_index < ? AND status != 'done' ORDER BY order_index ASC LIMIT 1",
    )
    .get(project.id, orderRow.order_index) as
    | { stage: string; status: string }
    | undefined;

  const update = db.transaction(() => {
    if (prereqNotDone) {
      logEvent(
        project.id,
        stage,
        "warn",
        `Tahap ${stage} diminta, tetapi tahap sebelumnya (${prereqNotDone.stage}) belum selesai.`,
      );
    }
    db.prepare(
      `UPDATE stages
       SET prompt = ?, status = 'queued', notes = '', completed_at = NULL, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(prompt, project.id, stage);
    db.prepare(
      "UPDATE projects SET status = 'active', updated_at = datetime('now') WHERE id = ?",
    ).run(project.id);
    logEvent(project.id, stage, "info", "Tahap ditandai siap dieksekusi.");
  });
  update();
  revalidateProject(slug);
}
