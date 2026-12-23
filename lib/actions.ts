"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { forceRemoveProjectDir, projectDirForSlug } from "./project-fs";
import { STAGES, isStageSlug, slugify, type StageSlug } from "./stages";

export type FormState = { error?: string };
export type UploadReferenceState = { error?: string; success?: string };

const REFERENCE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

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

export async function uploadReferenceAction(
  _prevState: UploadReferenceState,
  formData: FormData,
): Promise<UploadReferenceState> {
  const slug = String(formData.get("slug") ?? "");
  const db = getDb();
  const project = db
    .prepare("SELECT id, slug FROM projects WHERE slug = ?")
    .get(slug) as { id: number; slug: string } | undefined;
  if (!project) return { error: "Projek tidak ditemukan." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Pilih file gambar referensi terlebih dahulu." };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { error: "Ukuran gambar maksimal 10 MB." };
  }

  const nameExt = file.name.split(".").pop()?.toLowerCase() ?? "";
  const ext =
    REFERENCE_TYPES[file.type] ??
    (["png", "jpg", "jpeg", "webp", "gif"].includes(nameExt)
      ? nameExt === "jpeg"
        ? "jpg"
        : nameExt
      : "");
  if (!ext) {
    return { error: "Format gambar harus PNG, JPG, WebP, atau GIF." };
  }

  try {
    const dir = path.join(projectDirForSlug(project.slug), "01-reference");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const filename = `reference.${ext}`;
    fs.writeFileSync(
      path.join(dir, filename),
      Buffer.from(await file.arrayBuffer()),
    );

    const relativePath = `projects/${project.slug}/01-reference/${filename}`;
    const save = db.transaction(() => {
      const refStage = db
        .prepare("SELECT order_index FROM stages WHERE project_id = ? AND stage = 'reference'")
        .get(project.id) as { order_index: number } | undefined;

      db.prepare(
        "DELETE FROM artifacts WHERE project_id = ? AND stage = 'reference'",
      ).run(project.id);
      db.prepare(
        `INSERT INTO artifacts (project_id, stage, kind, label, path, meta)
         VALUES (?, 'reference', 'image', 'Referensi', ?, ?)`,
      ).run(
        project.id,
        relativePath,
        JSON.stringify({
          engine: "upload",
          original_name: file.name,
          size: file.size,
        }),
      );
      db.prepare(
        `UPDATE stages
         SET status = 'done', started_at = COALESCE(started_at, datetime('now')),
             completed_at = datetime('now'), notes = 'Referensi diunggah.',
             updated_at = datetime('now')
         WHERE project_id = ? AND stage = 'reference'`,
      ).run(project.id);

      let invalidated = 0;
      if (refStage) {
        invalidated = db
          .prepare(
            `UPDATE stages SET status = 'stale', updated_at = datetime('now')
             WHERE project_id = ? AND order_index > ?
               AND status IN ('done', 'queued', 'running')`,
          )
          .run(project.id, refStage.order_index).changes;
      }

      db.prepare(
        `UPDATE projects
         SET current_stage = 'modeling', status = 'active', updated_at = datetime('now')
         WHERE id = ?`,
      ).run(project.id);
      logEvent(project.id, "reference", "success", `Referensi diunggah: ${filename}`);
      if (invalidated > 0) {
        logEvent(
          project.id,
          "reference",
          "warn",
          "Referensi diganti. Tahap lanjutan ditandai perlu diulang.",
        );
      }
    });
    save();
  } catch {
    return { error: "Gagal menyimpan gambar referensi." };
  }

  revalidateProject(slug);
  return { success: "Referensi berhasil disimpan." };
}

function revalidateProject(slug: string) {
  revalidatePath("/");
  revalidatePath(`/projects/${slug}`);
}

export async function savePromptAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const prompt = String(formData.get("prompt") ?? "").trim();

  if (!isStageSlug(stage) || stage === "reference") return;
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

export type QueueStageResult =
  | { ok: true; slug: string; stage: StageSlug; prompt: string }
  | { ok: false; error: string };

export async function queueStageAction(
  formData: FormData,
): Promise<QueueStageResult> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const prompt = String(formData.get("prompt") ?? "").trim();

  if (!isStageSlug(stage) || stage === "reference") {
    return { ok: false, error: "Tahap ini tidak bisa ditandai siap dieksekusi." };
  }
  if (!prompt) {
    return { ok: false, error: "Prompt tahap wajib diisi." };
  }
  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const orderRow = db
    .prepare("SELECT order_index FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage) as { order_index: number } | undefined;
  if (!orderRow) return { ok: false, error: "Tahap tidak ditemukan." };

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
  return { ok: true, slug, stage, prompt };
}

export async function unqueueStageAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  if (!isStageSlug(stage) || stage === "reference") {
    return { ok: false, error: "Tahap ini tidak bisa diubah." };
  }
  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const row = db
    .prepare("SELECT status FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage) as { status: string } | undefined;
  if (!row) return { ok: false, error: "Tahap tidak ditemukan." };
  if (row.status === "running") {
    return { ok: false, error: "Tahap sedang dikerjakan dan tidak bisa dibatalkan." };
  }
  if (row.status === "done") {
    return { ok: false, error: "Tahap sudah selesai." };
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE stages
       SET status = 'idle', notes = '', completed_at = NULL, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(project.id, stage);
    db.prepare(
      "UPDATE projects SET updated_at = datetime('now') WHERE id = ?",
    ).run(project.id);
    logEvent(project.id, stage, "info", "Tahap dibatalkan dari antrean.");
  })();
  revalidateProject(slug);
  return { ok: true };
}

export async function redoStageAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const slug = String(formData.get("slug") ?? "");
  const stage = String(formData.get("stage") ?? "");
  if (!isStageSlug(stage) || stage === "reference") {
    return { ok: false, error: "Tahap ini tidak bisa dikerjakan ulang." };
  }
  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const row = db
    .prepare("SELECT status FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage) as { status: string } | undefined;
  if (!row) return { ok: false, error: "Tahap tidak ditemukan." };
  if (row.status !== "done") {
    return { ok: false, error: "Hanya tahap selesai yang bisa dikerjakan ulang." };
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE stages
       SET status = 'stale', completed_at = NULL, notes = '', updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(project.id, stage);
    invalidateDependents(project.id, stage);
    db.prepare(
      `UPDATE projects
       SET current_stage = ?, status = 'active', updated_at = datetime('now')
       WHERE id = ?`,
    ).run(stage, project.id);
    logEvent(project.id, stage, "info", "Tahap ditandai perlu dikerjakan ulang.");
  })();
  revalidateProject(slug);
  return { ok: true };
}
