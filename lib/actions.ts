"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import {
  forceRemoveProjectDir,
  forceRemoveProjectSubdir,
  projectDirForSlug,
} from "./project-fs";
import { STAGES, isStageSlug, slugify, type StageSlug } from "./stages";
import {
  DEFAULT_RENDER_PRESET_ID,
  formatRenderPreset,
  getRenderPreset,
  resolveRenderPresetInput,
} from "./render-presets";

export type FormState = { error?: string };
export type UploadReferenceState = { error?: string; success?: string };

const REFERENCE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const STAGE_OUTPUT_FOLDERS: Partial<Record<StageSlug, string>> = {
  modeling: "02-modeling",
  texture: "03-texture",
  rigging: "04-rigging",
  animation: "05-animation",
  render: "06-render",
};

function clearStageOutputs(
  projectId: number,
  slug: string,
  stage: StageSlug,
) {
  const folder = STAGE_OUTPUT_FOLDERS[stage];
  if (!folder) return false;
  const db = getDb();
  db.prepare("DELETE FROM artifacts WHERE project_id = ? AND stage = ?").run(
    projectId,
    stage,
  );
  forceRemoveProjectSubdir(slug, folder);
  return true;
}

function clearAnimationOutputs(
  projectId: number,
  slug: string,
  animationId: number,
  job: "animation" | "render",
) {
  const folder =
    job === "animation"
      ? `05-animation/anim-${animationId}`
      : `06-render/anim-${animationId}`;
  const db = getDb();
  db.prepare(
    "DELETE FROM artifacts WHERE project_id = ? AND stage = ? AND animation_id = ?",
  ).run(projectId, job, animationId);
  forceRemoveProjectSubdir(slug, folder);
}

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
        if (clearStageOutputs(project.id, slug, stage)) {
          logEvent(
            project.id,
            stage,
            "info",
            `Hasil lama tahap ${stage} dihapus untuk dikerjakan ulang.`,
          );
        }
        invalidateDependents(project.id, slug, stage);
        logEvent(
          project.id,
          stage,
          "warn",
          "Prompt berubah setelah selesai. Tahap ditandai perlu diulang.",
        );
      }

      if (stage === "render") {
        const invalidated = db
          .prepare(
            `UPDATE animations
             SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
                 updated_at = datetime('now')
             WHERE project_id = ? AND render_status IN ('done', 'queued', 'running')`,
          )
          .run(project.id).changes;
        const animationCount = db
          .prepare("SELECT COUNT(*) AS count FROM animations WHERE project_id = ?")
          .get(project.id) as { count: number };
        if (animationCount.count > 0) {
          syncAnimationStages(db, project.id);
        }
        if (invalidated > 0) {
          clearStageOutputs(project.id, slug, "render");
          logEvent(
            project.id,
            "render",
            "warn",
            "Prompt render berubah. Render animasi ditandai perlu diulang.",
          );
        }
      }
    }
  });
  update();
  revalidateProject(slug);
}

function invalidateDependents(projectId: number, slug: string, stage: StageSlug) {
  const db = getDb();
  const orderRow = db
    .prepare("SELECT order_index FROM stages WHERE project_id = ? AND stage = ?")
    .get(projectId, stage) as { order_index: number } | undefined;
  if (!orderRow) return;
  const dependents = db
    .prepare(
      "SELECT id, stage, status FROM stages WHERE project_id = ? AND order_index > ? ORDER BY order_index ASC",
    )
    .all(projectId, orderRow.order_index) as {
    id: number;
    stage: StageSlug;
    status: string;
  }[];
  for (const dep of dependents) {
    if (dep.status === "done" || dep.status === "queued" || dep.status === "running") {
      db.prepare(
        "UPDATE stages SET status = 'stale', completed_at = NULL, updated_at = datetime('now') WHERE id = ?",
      ).run(dep.id);
    }
    if (dep.stage === "animation") {
      db.prepare(
        `UPDATE animations
         SET status = 'stale', completed_at = NULL, notes = '', updated_at = datetime('now')
         WHERE project_id = ? AND status IN ('done', 'queued', 'running')`,
      ).run(projectId);
    }
    if (dep.stage === "animation" || dep.stage === "render") {
      db.prepare(
        `UPDATE animations
         SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
             updated_at = datetime('now')
         WHERE project_id = ? AND render_status IN ('done', 'queued', 'running')`,
      ).run(projectId);
    }
    if (clearStageOutputs(projectId, slug, dep.stage)) {
      logEvent(
        projectId,
        dep.stage,
        "info",
        `Hasil lama tahap ${dep.stage} dihapus karena tahap ${stage} diulang.`,
      );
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
    if (clearStageOutputs(project.id, slug, stage)) {
      logEvent(
        project.id,
        stage,
        "info",
        `Hasil lama tahap ${stage} dihapus untuk dikerjakan ulang.`,
      );
    }
    invalidateDependents(project.id, slug, stage);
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
    if (clearStageOutputs(project.id, slug, stage)) {
      logEvent(
        project.id,
        stage,
        "info",
        `Hasil lama tahap ${stage} dihapus untuk dikerjakan ulang.`,
      );
    }
    invalidateDependents(project.id, slug, stage);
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

type AnimationAggregateStatus =
  | "idle"
  | "queued"
  | "running"
  | "done"
  | "failed"
  | "stale";

function aggregateStatus(values: string[]): AnimationAggregateStatus {
  if (values.length === 0) return "idle";
  if (values.some((value) => value === "running")) return "running";
  if (values.some((value) => value === "queued")) return "queued";
  if (values.some((value) => value === "stale")) return "stale";
  if (values.some((value) => value === "failed")) return "failed";
  if (values.every((value) => value === "done")) return "done";
  return "idle";
}

function syncAnimationStages(db: ReturnType<typeof getDb>, projectId: number) {
  const animations = db
    .prepare(
      "SELECT status, render_status FROM animations WHERE project_id = ? ORDER BY order_index ASC, id ASC",
    )
    .all(projectId) as { status: string; render_status: string }[];
  const animationStatus = aggregateStatus(animations.map((row) => row.status));
  const renderStatus = aggregateStatus(
    animations.map((row) => row.render_status),
  );

  const updateStage = db.prepare(
    `UPDATE stages
     SET status = ?,
         completed_at = CASE WHEN ? = 'done' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END,
         updated_at = datetime('now')
     WHERE project_id = ? AND stage = ?`,
  );
  updateStage.run(animationStatus, animationStatus, projectId, "animation");
  updateStage.run(renderStatus, renderStatus, projectId, "render");

  const project = db
    .prepare("SELECT current_stage, status FROM projects WHERE id = ?")
    .get(projectId) as { current_stage: string; status: string } | undefined;
  if (!project || animations.length === 0) return;

  let currentStage = project.current_stage;
  let status = project.status === "draft" ? "active" : project.status;
  if (animationStatus !== "done") {
    currentStage = "animation";
    status = "active";
  } else if (renderStatus !== "done") {
    currentStage = "render";
    status = "active";
  } else {
    currentStage = "render";
    status = "done";
  }
  db.prepare(
    "UPDATE projects SET current_stage = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(currentStage, status, projectId);
}

export type AnimationActionResult = { ok: true } | { ok: false; error: string };

function parseDuration(value: FormDataEntryValue | null): number | null {
  const duration = Number(String(value ?? "").replace(",", "."));
  if (!Number.isFinite(duration) || duration <= 0 || duration > 120) return null;
  return Math.round(duration * 100) / 100;
}

export async function addAnimationAction(
  formData: FormData,
): Promise<AnimationActionResult> {
  const slug = String(formData.get("slug") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const prompt = String(formData.get("prompt") ?? "").trim();
  const duration = parseDuration(formData.get("duration"));

  if (!title) return { ok: false, error: "Judul animasi wajib diisi." };
  if (!prompt) return { ok: false, error: "Prompt animasi wajib diisi." };
  if (duration === null) {
    return { ok: false, error: "Durasi harus antara 0.1 dan 120 detik." };
  }

  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  db.transaction(() => {
    const next = db
      .prepare(
        "SELECT COALESCE(MAX(order_index), 0) + 1 AS next_order FROM animations WHERE project_id = ?",
      )
      .get(project.id) as { next_order: number };
    const preset = getRenderPreset(DEFAULT_RENDER_PRESET_ID);
    const info = db
      .prepare(
        `INSERT INTO animations
         (project_id, title, prompt, duration_seconds, order_index, status, render_status,
          render_preset, render_width, render_height)
         VALUES (?, ?, ?, ?, ?, 'idle', 'idle', ?, ?, ?)`,
      )
      .run(
        project.id,
        title,
        prompt,
        duration,
        next.next_order,
        preset.id,
        preset.width,
        preset.height,
      );
    const animationId = Number(info.lastInsertRowid);
    logEvent(
      project.id,
      "animation",
      "info",
      `Animasi #${animationId} ditambahkan: ${title}.`,
    );
    syncAnimationStages(db, project.id);
  })();
  revalidateProject(slug);
  return { ok: true };
}

export async function updateAnimationAction(
  formData: FormData,
): Promise<AnimationActionResult> {
  const slug = String(formData.get("slug") ?? "");
  const animationId = Number(formData.get("animation_id"));
  const title = String(formData.get("title") ?? "").trim();
  const prompt = String(formData.get("prompt") ?? "").trim();
  const duration = parseDuration(formData.get("duration"));

  if (!Number.isInteger(animationId) || animationId <= 0) {
    return { ok: false, error: "Animasi tidak valid." };
  }
  if (!title) return { ok: false, error: "Judul animasi wajib diisi." };
  if (!prompt) return { ok: false, error: "Prompt animasi wajib diisi." };
  if (duration === null) {
    return { ok: false, error: "Durasi harus antara 0.1 dan 120 detik." };
  }

  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const existing = db
    .prepare("SELECT * FROM animations WHERE id = ? AND project_id = ?")
    .get(animationId, project.id) as
    | {
        id: number;
        title: string;
        prompt: string;
        duration_seconds: number;
        status: string;
        render_status: string;
      }
    | undefined;
  if (!existing) return { ok: false, error: "Animasi tidak ditemukan." };

  const changed =
    existing.title !== title ||
    existing.prompt !== prompt ||
    Number(existing.duration_seconds) !== duration;
  if (!changed) return { ok: true };

  db.transaction(() => {
    db.prepare(
      `UPDATE animations
       SET title = ?, prompt = ?, duration_seconds = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(title, prompt, duration, animationId);

    let invalidated = false;
    if (existing.status === "done") {
      db.prepare(
        `UPDATE animations
         SET status = 'stale', completed_at = NULL, notes = ''
         WHERE id = ?`,
      ).run(animationId);
      clearAnimationOutputs(project.id, slug, animationId, "animation");
      invalidated = true;
    }
    if (
      ["done", "queued", "running"].includes(existing.render_status)
    ) {
      db.prepare(
        `UPDATE animations
         SET render_status = 'stale', render_completed_at = NULL, render_notes = ''
         WHERE id = ?`,
      ).run(animationId);
      clearAnimationOutputs(project.id, slug, animationId, "render");
      invalidated = true;
    }
    logEvent(
      project.id,
      "animation",
      invalidated ? "warn" : "info",
      invalidated
        ? `Animasi #${animationId} diubah setelah selesai. Animasi dan render ditandai perlu diulang.`
        : `Animasi #${animationId} diperbarui.`,
    );
    syncAnimationStages(db, project.id);
  })();
  revalidateProject(slug);
  return { ok: true };
}

export async function setRenderPresetAction(
  formData: FormData,
): Promise<AnimationActionResult> {
  const slug = String(formData.get("slug") ?? "");
  const animationId = Number(formData.get("animation_id"));
  const presetInput = String(formData.get("preset") ?? "");

  if (!Number.isInteger(animationId) || animationId <= 0) {
    return { ok: false, error: "Animasi tidak valid." };
  }
  const preset = resolveRenderPresetInput(presetInput);
  if (!preset) {
    return { ok: false, error: "Preset ukuran video tidak dikenal." };
  }

  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const existing = db
    .prepare("SELECT * FROM animations WHERE id = ? AND project_id = ?")
    .get(animationId, project.id) as
    | {
        id: number;
        render_status: string;
        render_preset: string;
        render_width: number;
        render_height: number;
      }
    | undefined;
  if (!existing) return { ok: false, error: "Animasi tidak ditemukan." };

  if (
    existing.render_preset === preset.id &&
    Number(existing.render_width) === preset.width &&
    Number(existing.render_height) === preset.height
  ) {
    return { ok: true };
  }
  if (existing.render_status === "running") {
    return {
      ok: false,
      error:
        "Render sedang berjalan. Tunggu selesai atau tandai gagal sebelum mengganti ukuran.",
    };
  }

  const invalidated = ["done", "queued"].includes(existing.render_status);
  db.transaction(() => {
    db.prepare(
      `UPDATE animations
       SET render_preset = ?, render_width = ?, render_height = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(preset.id, preset.width, preset.height, animationId);
    if (invalidated) {
      db.prepare(
        `UPDATE animations
         SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
             updated_at = datetime('now')
         WHERE id = ?`,
      ).run(animationId);
      clearAnimationOutputs(project.id, slug, animationId, "render");
    }
    logEvent(
      project.id,
      "render",
      invalidated ? "warn" : "info",
      invalidated
        ? `Ukuran video animasi #${animationId} diubah ke ${preset.width}×${preset.height} (${formatRenderPreset(preset)}). Render ditandai perlu diulang.`
        : `Ukuran video animasi #${animationId} diatur ke ${preset.width}×${preset.height} (${formatRenderPreset(preset)}).`,
    );
    syncAnimationStages(db, project.id);
  })();
  revalidateProject(slug);
  return { ok: true };
}

export async function setAnimationStateAction(
  formData: FormData,
): Promise<AnimationActionResult> {
  const slug = String(formData.get("slug") ?? "");
  const animationId = Number(formData.get("animation_id"));
  const job = String(formData.get("job") ?? "");
  const action = String(formData.get("action") ?? "");

  if (!Number.isInteger(animationId) || animationId <= 0) {
    return { ok: false, error: "Animasi tidak valid." };
  }
  if (job !== "animation" && job !== "render") {
    return { ok: false, error: "Jenis pekerjaan tidak valid." };
  }
  if (!["queue", "unqueue", "redo"].includes(action)) {
    return { ok: false, error: "Aksi tidak valid." };
  }

  const db = getDb();
  const project = db
    .prepare("SELECT id FROM projects WHERE slug = ?")
    .get(slug) as { id: number } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const existing = db
    .prepare("SELECT * FROM animations WHERE id = ? AND project_id = ?")
    .get(animationId, project.id) as
    | {
        id: number;
        title: string;
        status: string;
        render_status: string;
      }
    | undefined;
  if (!existing) return { ok: false, error: "Animasi tidak ditemukan." };

  const isRender = job === "render";
  const status = isRender ? existing.render_status : existing.status;
  const label = isRender
    ? `Render animasi #${existing.id} (${existing.title})`
    : `Animasi #${existing.id} (${existing.title})`;

  if (action === "queue") {
    if (status === "running") {
      return { ok: false, error: "Masih dikerjakan dan tidak bisa diubah." };
    }
    if (status === "done") {
      return {
        ok: false,
        error: "Sudah selesai. Gunakan menu Kerjakan ulang untuk mengulang.",
      };
    }
  } else if (action === "unqueue") {
    if (status === "running") {
      return { ok: false, error: "Masih dikerjakan dan tidak bisa dibatalkan." };
    }
    if (status === "done") {
      return { ok: false, error: "Sudah selesai." };
    }
  } else if (action === "redo") {
    if (status !== "done") {
      return { ok: false, error: "Hanya yang sudah selesai yang bisa dikerjakan ulang." };
    }
  }

  db.transaction(() => {
    if (isRender) {
      if (action === "queue") {
        clearAnimationOutputs(project.id, slug, animationId, "render");
        db.prepare(
          `UPDATE animations
           SET render_status = 'queued', render_started_at = NULL,
               render_completed_at = NULL, render_notes = '', updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        logEvent(project.id, "render", "info", `${label} ditandai siap dieksekusi.`);
      } else if (action === "unqueue") {
        db.prepare(
          `UPDATE animations
           SET render_status = 'idle', render_notes = '', updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        logEvent(project.id, "render", "info", `${label} dibatalkan dari antrean.`);
      } else {
        clearAnimationOutputs(project.id, slug, animationId, "render");
        db.prepare(
          `UPDATE animations
           SET render_status = 'stale', render_completed_at = NULL,
               render_notes = '', updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        logEvent(project.id, "render", "info", `${label} ditandai perlu dikerjakan ulang.`);
      }
    } else {
      if (action === "queue") {
        clearAnimationOutputs(project.id, slug, animationId, "animation");
        db.prepare(
          `UPDATE animations
           SET status = 'queued', started_at = NULL, completed_at = NULL,
               notes = '', updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        logEvent(project.id, "animation", "info", `${label} ditandai siap dieksekusi.`);
      } else if (action === "unqueue") {
        db.prepare(
          `UPDATE animations
           SET status = 'idle', notes = '', updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        logEvent(project.id, "animation", "info", `${label} dibatalkan dari antrean.`);
      } else {
        clearAnimationOutputs(project.id, slug, animationId, "animation");
        db.prepare(
          `UPDATE animations
           SET status = 'stale', completed_at = NULL, notes = '',
               updated_at = datetime('now')
           WHERE id = ?`,
        ).run(animationId);
        const invalidated = db
          .prepare(
            `UPDATE animations
             SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
                 updated_at = datetime('now')
             WHERE id = ? AND render_status IN ('done', 'queued', 'running')`,
          )
          .run(animationId).changes;
        logEvent(project.id, "animation", "info", `${label} ditandai perlu dikerjakan ulang.`);
        if (invalidated > 0) {
          clearAnimationOutputs(project.id, slug, animationId, "render");
          logEvent(
            project.id,
            "render",
            "warn",
            `Render animasi #${animationId} ditandai perlu diulang karena animasi diulang.`,
          );
        }
      }
    }
    syncAnimationStages(db, project.id);
  })();
  revalidateProject(slug);
  return { ok: true };
}

export type ExportVideoResult =
  | { ok: true; url: string; filename: string }
  | { ok: false; error: string };

function isInsideDir(baseDir: string, target: string) {
  const relative = path.relative(baseDir, target);
  return (
    relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
  );
}

function runFfmpeg(args: string[]): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? -1, stderr }));
  });
}

export async function exportAnimationVideoAction(
  formData: FormData,
): Promise<ExportVideoResult> {
  const slug = String(formData.get("slug") ?? "");
  const animationId = Number(formData.get("animation_id"));
  if (!Number.isInteger(animationId) || animationId <= 0) {
    return { ok: false, error: "Animasi tidak valid." };
  }

  const db = getDb();
  const project = db
    .prepare("SELECT id, slug FROM projects WHERE slug = ?")
    .get(slug) as { id: number; slug: string } | undefined;
  if (!project) return { ok: false, error: "Projek tidak ditemukan." };

  const animation = db
    .prepare("SELECT id, title FROM animations WHERE id = ? AND project_id = ?")
    .get(animationId, project.id) as { id: number; title: string } | undefined;
  if (!animation) return { ok: false, error: "Animasi tidak ditemukan." };

  let projectDir: string;
  try {
    projectDir = projectDirForSlug(project.slug);
  } catch {
    return { ok: false, error: "Slug projek tidak valid." };
  }

  const videoArtifacts = db
    .prepare(
      `SELECT path FROM artifacts
       WHERE project_id = ? AND stage = 'render' AND animation_id = ? AND kind = 'video'
       ORDER BY id DESC`,
    )
    .all(project.id, animationId) as { path: string }[];

  let source: { dbPath: string; fsPath: string } | null = null;
  let existingMp4: { dbPath: string; fsPath: string } | null = null;
  for (const artifact of videoArtifacts) {
    const relative = artifact.path.replace(/^\/+/, "");
    if (!relative.startsWith(`projects/${project.slug}/`)) continue;
    const fsPath = path.resolve(process.cwd(), "public", relative);
    if (!isInsideDir(projectDir, fsPath)) continue;
    try {
      const stat = fs.lstatSync(fsPath);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size === 0) continue;
    } catch {
      continue;
    }
    if (!source) source = { dbPath: relative, fsPath };
    if (/\.mp4$/i.test(relative)) {
      existingMp4 = { dbPath: relative, fsPath };
      break;
    }
  }

  const filenameBase = `${project.slug}-${slugify(animation.title) || `animasi-${animation.id}`}`;
  if (existingMp4) {
    return {
      ok: true,
      url: `/${existingMp4.dbPath}`,
      filename: `${filenameBase}.mp4`,
    };
  }
  if (!source) {
    return {
      ok: false,
      error: "Belum ada video hasil render untuk animasi ini.",
    };
  }

  const exportDir = path.join(projectDir, "06-render", `anim-${animation.id}`);
  const outputFsPath = path.join(exportDir, "export.mp4");
  const outputDbPath = `projects/${project.slug}/06-render/anim-${animation.id}/export.mp4`;

  let needsExport = true;
  try {
    const outputStat = fs.statSync(outputFsPath);
    const sourceStat = fs.statSync(source.fsPath);
    if (
      outputStat.isFile() &&
      outputStat.size > 0 &&
      outputStat.mtimeMs >= sourceStat.mtimeMs
    ) {
      needsExport = false;
    }
  } catch {
    needsExport = true;
  }

  if (needsExport) {
    fs.mkdirSync(exportDir, { recursive: true });
    const tempPath = path.join(
      exportDir,
      `.export-${process.pid}-${Date.now()}.mp4`,
    );
    try {
      const result = await runFfmpeg([
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        source.fsPath,
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        tempPath,
      ]);
      if (result.code !== 0) {
        fs.rmSync(tempPath, { force: true });
        logEvent(
          project.id,
          "render",
          "error",
          `Export video animasi #${animationId} gagal: ${result.stderr.trim().slice(-300) || "ffmpeg keluar dengan kode " + result.code}`,
        );
        return { ok: false, error: "Gagal mengekspor video." };
      }
      fs.renameSync(tempPath, outputFsPath);
    } catch (error) {
      fs.rmSync(tempPath, { force: true });
      const code = (error as NodeJS.ErrnoException).code;
      return {
        ok: false,
        error:
          code === "ENOENT"
            ? "ffmpeg tidak tersedia di server."
            : "Gagal mengekspor video.",
      };
    }
    logEvent(
      project.id,
      "render",
      "success",
      `Video animasi #${animation.id} (${animation.title}) diekspor ke MP4: ${outputDbPath}`,
    );
  }

  return {
    ok: true,
    url: `/${outputDbPath}`,
    filename: `${filenameBase}.mp4`,
  };
}
