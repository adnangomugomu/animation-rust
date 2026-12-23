#!/usr/bin/env node
import Database from "better-sqlite3";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const renderPresetConfig = JSON.parse(
  fs.readFileSync(path.join(root, "lib", "render-presets.json"), "utf8"),
);
const RENDER_PRESETS = renderPresetConfig.presets;
const DEFAULT_RENDER_PRESET =
  RENDER_PRESETS.find((preset) => preset.id === renderPresetConfig.default) ??
  RENDER_PRESETS[0];

const STAGES = [
  "reference",
  "modeling",
  "texture",
  "rigging",
  "animation",
  "render",
];

function loadEnv() {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function openDb() {
  const dataDir = path.join(root, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.DATABASE_PATH || path.join(dataDir, "app.db");
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  runMigrations(db);
  return db;
}

function runMigrations(db) {
  const migrationsDir = path.join(root, "db", "migrations");
  db.exec(
    `CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  );
  const applied = new Set(
    db
      .prepare("SELECT name FROM _migrations")
      .all()
      .map((row) => row.name),
  );
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT INTO _migrations (name) VALUES (?)").run(file);
    })();
  }
}

function slugify(input) {
  return String(input)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function findRenderPreset(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized) return undefined;
  const byId = RENDER_PRESETS.find((preset) => preset.id === normalized);
  if (byId) return byId;
  const match = normalized.match(/^(\d{2,5})\s*[x×]\s*(\d{2,5})$/);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return RENDER_PRESETS.find(
    (preset) => preset.width === width && preset.height === height,
  );
}

function requireRenderPreset(value, label = "ukuran") {
  const preset = findRenderPreset(value);
  if (!preset) {
    fail(
      `${label} "${value}" tidak dikenal. Pilihan preset: ${RENDER_PRESETS.map((p) => `${p.id} (${p.width}x${p.height})`).join(", ")}`,
    );
  }
  return preset;
}

function parseRenderPresetFlags(flags, label = "--preset") {
  if (flags.size !== undefined) {
    if (typeof flags.size !== "string") {
      fail("Opsi --size wajib berisi preset atau ukuran, mis. 1280x720.");
    }
    return requireRenderPreset(flags.size, "--size");
  }
  if (flags.preset !== undefined) {
    if (typeof flags.preset !== "string") {
      fail("Opsi --preset wajib berisi ID preset atau ukuran, mis. landscape-720p.");
    }
    return requireRenderPreset(flags.preset, "--preset");
  }
  if (flags.width !== undefined || flags.height !== undefined) {
    const width = Number(flags.width);
    const height = Number(flags.height);
    if (!Number.isInteger(width) || !Number.isInteger(height)) {
      fail("Opsi --width dan --height wajib berupa angka dan diisi berpasangan.");
    }
    const preset = RENDER_PRESETS.find(
      (p) => p.width === width && p.height === height,
    );
    if (!preset) {
      fail(
        `Ukuran ${width}x${height} tidak ada di daftar preset. Pilihan: ${RENDER_PRESETS.map((p) => `${p.id} (${p.width}x${p.height})`).join(", ")}`,
      );
    }
    return preset;
  }
  void label;
  return undefined;
}

function animationRenderPreset(animation) {
  const byId = RENDER_PRESETS.find(
    (preset) => preset.id === animation.render_preset,
  );
  if (byId) return byId;
  const bySize = RENDER_PRESETS.find(
    (preset) =>
      preset.width === Number(animation.render_width) &&
      preset.height === Number(animation.render_height),
  );
  return bySize ?? DEFAULT_RENDER_PRESET;
}

function presetSummary(preset) {
  return `${preset.width}x${preset.height} (${preset.id}, ${preset.tier})`;
}

function updateAnimationPreset(db, project, animation, preset, actor = "pipeline") {
  const current = animationRenderPreset(animation);
  if (
    animation.render_preset === preset.id &&
    Number(animation.render_width) === preset.width &&
    Number(animation.render_height) === preset.height
  ) {
    return { animation, changed: false };
  }
  if (animation.render_status === "running") {
    fail(
      `Render animasi #${animation.id} sedang berjalan. Selesaikan atau tandai gagal sebelum mengganti ukuran video.`,
    );
  }
  const invalidated = ["done", "queued"].includes(animation.render_status);
  db.transaction(() => {
    db.prepare(
      `UPDATE animations
       SET render_preset = ?, render_width = ?, render_height = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(preset.id, preset.width, preset.height, animation.id);
    if (invalidated) {
      db.prepare(
        `UPDATE animations
         SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
             updated_at = datetime('now')
         WHERE id = ?`,
      ).run(animation.id);
      clearAnimationOutputs(db, project, animation.id, "render");
    }
    logEvent(
      db,
      project.id,
      "render",
      invalidated ? "warn" : "info",
      invalidated
        ? `Ukuran video animasi #${animation.id} diubah ke ${presetSummary(preset)} lewat ${actor}. Render ditandai perlu diulang.`
        : `Ukuran video animasi #${animation.id} diatur ke ${presetSummary(preset)} lewat ${actor}.`,
    );
    syncAggregateStage(db, project.id);
  })();
  return {
    animation: db.prepare("SELECT * FROM animations WHERE id = ?").get(animation.id),
    changed: true,
    previous: current,
  };
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const body = arg.slice(2);
      const eq = body.indexOf("=");
      if (eq !== -1) {
        flags[body.slice(0, eq)] = body.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) {
          flags[body] = true;
        } else {
          flags[body] = next;
          i += 1;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function fail(message) {
  console.error(JSON.stringify({ error: message }));
  process.exit(1);
}

function getProject(db, slug) {
  const project = db.prepare("SELECT * FROM projects WHERE slug = ?").get(slug);
  if (!project) fail(`Projek dengan slug "${slug}" tidak ditemukan.`);
  return project;
}

function makeWritable(target) {
  const stat = fs.lstatSync(target);
  if (stat.isDirectory()) {
    fs.chmodSync(target, 0o700);
    for (const entry of fs.readdirSync(target)) {
      makeWritable(path.join(target, entry));
    }
  } else if (!stat.isSymbolicLink()) {
    fs.chmodSync(target, 0o600);
  }
}

function forceRemoveProjectDir(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail("Slug projek tidak valid.");
  const base = path.resolve(root, "public", "projects");
  const dir = path.resolve(base, slug);
  if (!dir.startsWith(base + path.sep)) {
    fail("Path projek keluar dari folder public/projects.");
  }
  if (!fs.existsSync(dir)) return false;
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    makeWritable(dir);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  if (fs.existsSync(dir)) fail("Gagal menghapus folder projek.");
  return true;
}

const STAGE_OUTPUT_FOLDERS = {
  modeling: "02-modeling",
  texture: "03-texture",
  rigging: "04-rigging",
  animation: "05-animation",
  render: "06-render",
};

function forceRemoveProjectSubdir(slug, relativePath) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail("Slug projek tidak valid.");
  const base = path.resolve(root, "public", "projects", slug);
  const target = path.resolve(base, relativePath);
  if (!target.startsWith(base + path.sep)) {
    fail("Path keluar dari folder projek.");
  }
  if (!fs.existsSync(target)) return false;
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    makeWritable(target);
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
  }
  return true;
}

function clearStageOutputs(db, project, stage) {
  const folder = STAGE_OUTPUT_FOLDERS[stage];
  if (!folder) return false;
  const deleted = db
    .prepare("DELETE FROM artifacts WHERE project_id = ? AND stage = ?")
    .run(project.id, stage).changes;
  const removed = forceRemoveProjectSubdir(project.slug, folder);
  if (deleted > 0 || removed) {
    logEvent(
      db,
      project.id,
      stage,
      "info",
      `Hasil lama tahap ${stage} dihapus untuk dikerjakan ulang.`,
    );
    return true;
  }
  return false;
}

function clearAnimationOutputs(db, project, animationId, job) {
  const folder =
    job === "animation"
      ? `05-animation/anim-${animationId}`
      : `06-render/anim-${animationId}`;
  const deleted = db
    .prepare(
      "DELETE FROM artifacts WHERE project_id = ? AND stage = ? AND animation_id = ?",
    )
    .run(project.id, job, animationId).changes;
  const removed = forceRemoveProjectSubdir(project.slug, folder);
  if (deleted > 0 || removed) {
    logEvent(
      db,
      project.id,
      job,
      "info",
      `Hasil lama ${job === "animation" ? "animasi" : "render"} #${animationId} dihapus untuk dikerjakan ulang.`,
    );
    return true;
  }
  return false;
}

function clearDependentOutputs(db, project, stage) {
  const index = STAGES.indexOf(stage);
  if (index === -1) return;
  for (const dep of STAGES.slice(index + 1)) {
    db.prepare(
      `UPDATE stages
       SET status = 'stale', completed_at = NULL, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ? AND status IN ('done', 'queued', 'running')`,
    ).run(project.id, dep);
    if (dep === "animation") {
      db.prepare(
        `UPDATE animations
         SET status = 'stale', completed_at = NULL, notes = '', updated_at = datetime('now')
         WHERE project_id = ? AND status IN ('done', 'queued', 'running')`,
      ).run(project.id);
    }
    if (dep === "animation" || dep === "render") {
      db.prepare(
        `UPDATE animations
         SET render_status = 'stale', render_completed_at = NULL, render_notes = '',
             updated_at = datetime('now')
         WHERE project_id = ? AND render_status IN ('done', 'queued', 'running')`,
      ).run(project.id);
    }
    clearStageOutputs(db, project, dep);
  }
}

function normalizeProjectPath(slug, value, label) {
  if (typeof value !== "string" || !value.trim()) {
    fail(`Opsi ${label} wajib diisi.`);
  }
  let normalized = value.replace(/\\/g, "/").trim();
  if (path.isAbsolute(normalized)) {
    const rel = path.relative(root, normalized).replace(/\\/g, "/");
    if (rel.startsWith("..")) fail(`${label} harus berada di dalam folder projek.`);
    normalized = rel;
  }
  normalized = normalized.replace(/^\.\//, "").replace(/^public\//, "");
  if (
    !normalized.startsWith(`projects/${slug}/`) ||
    normalized.split("/").includes("..")
  ) {
    fail(`Path ${label} harus berada di public/projects/${slug}/ dan tanpa "..".`);
  }
  return {
    dbPath: normalized,
    fsPath: path.join("public", normalized),
  };
}

function logEvent(db, projectId, stage, level, message) {
  db.prepare(
    "INSERT INTO events (project_id, stage, level, message) VALUES (?, ?, ?, ?)",
  ).run(projectId, stage ?? null, level, message);
}

function projectDetail(db, slug) {
  const project = getProject(db, slug);
  const stages = db
    .prepare("SELECT * FROM stages WHERE project_id = ? ORDER BY order_index ASC")
    .all(project.id);
  const artifacts = db
    .prepare("SELECT * FROM artifacts WHERE project_id = ? ORDER BY stage ASC, id ASC")
    .all(project.id);
  const animations = db
    .prepare("SELECT * FROM animations WHERE project_id = ? ORDER BY order_index ASC, id ASC")
    .all(project.id);
  const events = db
    .prepare("SELECT * FROM events WHERE project_id = ? ORDER BY id DESC LIMIT 50")
    .all(project.id);
  return { project, stages, animations, artifacts, events };
}

function aggregateAnimationsStatus(values) {
  if (values.length === 0) return "idle";
  if (values.some((value) => value === "running")) return "running";
  if (values.some((value) => value === "queued")) return "queued";
  if (values.some((value) => value === "stale")) return "stale";
  if (values.some((value) => value === "failed")) return "failed";
  if (values.every((value) => value === "done")) return "done";
  return "idle";
}

function syncAggregateStage(db, projectId) {
  const animations = db
    .prepare("SELECT status, render_status FROM animations WHERE project_id = ? ORDER BY order_index ASC, id ASC")
    .all(projectId);
  const animationStatus = aggregateAnimationsStatus(animations.map((row) => row.status));
  const renderStatus = aggregateAnimationsStatus(animations.map((row) => row.render_status));
  const updateStage = db.prepare(
    `UPDATE stages
     SET status = ?,
         completed_at = CASE WHEN ? = 'done' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END,
         updated_at = datetime('now')
     WHERE project_id = ? AND stage = ?`,
  );
  updateStage.run(animationStatus, animationStatus, projectId, "animation");
  updateStage.run(renderStatus, renderStatus, projectId, "render");
  if (animations.length === 0) return;
  const project = db.prepare("SELECT current_stage, status FROM projects WHERE id = ?").get(projectId);
  if (!project) return;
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

function requireAnimation(db, project, idValue) {
  const id = Number(idValue);
  if (!Number.isInteger(id) || id <= 0) fail("ID animasi tidak valid.");
  const animation = db
    .prepare("SELECT * FROM animations WHERE id = ? AND project_id = ?")
    .get(id, project.id);
  if (!animation) fail(`Animasi #${idValue} tidak ditemukan.`);
  return animation;
}

function requireStage(db, project, stage) {
  if (!STAGES.includes(stage)) {
    fail(`Tahap "${stage}" tidak dikenal. Pilihan: ${STAGES.join(", ")}`);
  }
  const row = db
    .prepare("SELECT * FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stage);
  if (!row) fail(`Tahap "${stage}" tidak ada pada projek ini.`);
  return row;
}

loadEnv();
const db = openDb();
const { positional, flags } = parseArgs(process.argv.slice(2));
const command = positional[0];

if (!command || flags.help) {
  console.log(
    JSON.stringify(
      {
        commands: [
          "list",
          "project <slug>",
          "next <slug>",
          "claim <slug> <stage>",
          "complete <slug> <stage> --notes <text>",
          "fail <slug> <stage> --notes <text>",
          "artifact <slug> <stage> --kind <kind> --label <label> --path <path> [--meta <json>] [--animation <id>]",
          "log <slug> <stage> --level <level> --message <text>",
          "create --name <name> [--slug <slug>] [--description <text>] [--style <text>] [--prompts <json>]",
          "animation-add <slug> --title <text> --duration <detik> --prompt <text> [--preset <id|WxH>]",
          "animation-update <slug> <animationId> [--title <text>] [--duration <detik>] [--prompt <text>] [--preset <id|WxH>]",
          "animation-claim <slug> <animationId>",
          "animation-complete <slug> <animationId> --notes <text>",
          "animation-fail <slug> <animationId> --notes <text>",
          "render-preset <slug> <animationId> <preset|WxH>",
          "render-claim <slug> <animationId>",
          "render-complete <slug> <animationId> --notes <text>",
          "render-fail <slug> <animationId> --notes <text>",
          "delete <slug> --force",
          "encode <slug> (--input <video> | --frames <dir> [--pattern %04d.png] [--fps 24]) --output <video> [--size <preset|WxH>] [--encoder rav1e] [--video-params=\"--quantizer 70\"] [--workers N] [--label <text>] [--animation <id>]",
        ],
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (command === "list") {
  const projects = db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id AND s.status = 'done') AS done_count,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id) AS total_count
       FROM projects p ORDER BY p.updated_at DESC, p.id DESC`,
    )
    .all();
  console.log(JSON.stringify({ projects }, null, 2));
} else if (command === "project") {
  const slug = positional[1];
  if (!slug) fail("Pemakaian: project <slug>");
  console.log(JSON.stringify(projectDetail(db, slug), null, 2));
} else if (command === "next") {
  const slug = positional[1];
  if (!slug) fail("Pemakaian: next <slug>");
  const detail = projectDetail(db, slug);
  const stages = detail.stages;
  let found = null;
  let reason = "Tidak ada tahap berstatus queued atau stale dengan prompt.";
  for (const stage of stages) {
    if (!["queued", "stale"].includes(stage.status)) continue;
    const isMultiStage = stage.stage === "animation" || stage.stage === "render";
    if (!isMultiStage && (!stage.prompt || !stage.prompt.trim())) {
      reason = `Tahap ${stage.stage} tidak memiliki prompt.`;
      break;
    }
    if (stage.stage === "animation" || stage.stage === "render") {
      const jobs = detail.animations.filter((animation) =>
        stage.stage === "animation"
          ? ["queued", "stale"].includes(animation.status)
          : ["queued", "stale"].includes(animation.render_status),
      );
      if (jobs.length === 0) {
        reason = `Tahap ${stage.stage} tidak memiliki animasi yang siap dieksekusi.`;
        break;
      }
    }
    const prereq = stages.filter((s) => s.order_index < stage.order_index);
    const notDone = prereq.find((s) => s.status !== "done");
    if (notDone) {
      reason = `Tahap prasyarat ${notDone.stage} belum selesai (status: ${notDone.status}).`;
      break;
    }
    found = stage;
    break;
  }
  const pendingAnimations = detail.animations.filter(
    (animation) => ["queued", "stale"].includes(animation.status) && animation.prompt?.trim(),
  );
  const pendingRenders = detail.animations.filter((animation) =>
    ["queued", "stale"].includes(animation.render_status),
  );
  console.log(
    JSON.stringify(
      {
        stage: found,
        project: detail.project,
        reason: found ? null : reason,
        animations: detail.animations,
        pending_animations: pendingAnimations,
        pending_renders: pendingRenders,
      },
      null,
      2,
    ),
  );
} else if (command === "claim") {
  const [, slug, stageName] = positional;
  if (!slug || !stageName) fail("Pemakaian: claim <slug> <stage>");
  const project = getProject(db, slug);
  requireStage(db, project, stageName);
  db.transaction(() => {
    clearStageOutputs(db, project, stageName);
    clearDependentOutputs(db, project, stageName);
    db.prepare(
      `UPDATE stages
       SET status = 'running', started_at = datetime('now'), completed_at = NULL, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(project.id, stageName);
    db.prepare(
      "UPDATE projects SET status = 'active', updated_at = datetime('now') WHERE id = ?",
    ).run(project.id);
    logEvent(db, project.id, stageName, "info", `Mulai eksekusi tahap ${stageName}.`);
  })();
  console.log(JSON.stringify(projectDetail(db, slug), null, 2));
} else if (command === "complete") {
  const [, slug, stageName] = positional;
  if (!slug || !stageName) fail("Pemakaian: complete <slug> <stage> --notes <text>");
  const project = getProject(db, slug);
  requireStage(db, project, stageName);
  const notes = typeof flags.notes === "string" ? flags.notes : "";
  const idx = STAGES.indexOf(stageName);
  const nextStage = STAGES[idx + 1] ?? null;
  const currentStage = db
    .prepare("SELECT stage FROM stages WHERE project_id = ? AND stage = ?")
    .get(project.id, stageName);
  db.transaction(() => {
    db.prepare(
      `UPDATE stages
       SET status = 'done', completed_at = datetime('now'), notes = ?, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(notes, project.id, stageName);
    db.prepare(
      `UPDATE projects
       SET current_stage = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(nextStage ?? stageName, nextStage ? "active" : "done", project.id);
    logEvent(
      db,
      project.id,
      stageName,
      "success",
      `Tahap ${stageName} selesai${notes ? `: ${notes}` : "."}`,
    );
  })();
  console.log(
    JSON.stringify(
      { completed: currentStage, next_stage: nextStage, project: projectDetail(db, slug) },
      null,
      2,
    ),
  );
} else if (command === "fail") {
  const [, slug, stageName] = positional;
  if (!slug || !stageName) fail("Pemakaian: fail <slug> <stage> --notes <text>");
  const project = getProject(db, slug);
  requireStage(db, project, stageName);
  const notes = typeof flags.notes === "string" ? flags.notes : "";
  db.transaction(() => {
    db.prepare(
      `UPDATE stages
       SET status = 'failed', completed_at = NULL, notes = ?, updated_at = datetime('now')
       WHERE project_id = ? AND stage = ?`,
    ).run(notes, project.id, stageName);
    db.prepare(
      "UPDATE projects SET status = 'active', updated_at = datetime('now') WHERE id = ?",
    ).run(project.id);
    logEvent(db, project.id, stageName, "error", `Tahap ${stageName} gagal: ${notes || "tanpa keterangan"}`);
  })();
  console.log(JSON.stringify(projectDetail(db, slug), null, 2));
} else if (command === "artifact") {
  const [, slug, stageName] = positional;
  if (!slug || !stageName) {
    fail(
      "Pemakaian: artifact <slug> <stage> --kind <kind> --label <label> --path <path> [--meta <json>]",
    );
  }
  const project = getProject(db, slug);
  requireStage(db, project, stageName);
  const kind = flags.kind;
  const label = flags.label;
  const filePath = flags.path;
  if (
    typeof kind !== "string" ||
    typeof label !== "string" ||
    typeof filePath !== "string"
  ) {
    fail("Opsi --kind, --label, dan --path wajib diisi.");
  }
  const normalized = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized.startsWith(`projects/${slug}/`) ||
    normalized.split("/").includes("..")
  ) {
    fail(`Path artefak harus berada di public/projects/${slug}/ dan tanpa "..".`);
  }
  let meta = "{}";
  if (flags.meta !== undefined) {
    if (typeof flags.meta !== "string") fail("Opsi --meta harus berupa string JSON.");
    try {
      meta = JSON.stringify(JSON.parse(flags.meta));
    } catch {
      fail("Opsi --meta bukan JSON yang valid.");
    }
  }
  let animationId = null;
  if (flags.animation !== undefined) {
    const parsed = Number(flags.animation);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      fail("Opsi --animation harus berupa ID animasi yang valid.");
    }
    const animation = db
      .prepare("SELECT id FROM animations WHERE id = ? AND project_id = ?")
      .get(parsed, project.id);
    if (!animation) fail(`Animasi #${flags.animation} tidak ditemukan.`);
    animationId = parsed;
  }
  const existing = db
    .prepare(
      `SELECT id FROM artifacts
       WHERE project_id = ? AND stage = ? AND path = ? AND animation_id IS ?`,
    )
    .get(project.id, stageName, normalized, animationId);
  let artifactId;
  if (existing) {
    db.prepare(
      `UPDATE artifacts
       SET kind = ?, label = ?, meta = ?, created_at = datetime('now')
       WHERE id = ?`,
    ).run(kind, label, meta, existing.id);
    artifactId = existing.id;
  } else {
    const info = db
      .prepare(
        `INSERT INTO artifacts (project_id, stage, animation_id, kind, label, path, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(project.id, stageName, animationId, kind, label, normalized, meta);
    artifactId = Number(info.lastInsertRowid);
  }
  const artifact = db
    .prepare("SELECT * FROM artifacts WHERE id = ?")
    .get(artifactId);
  db.prepare(
    "UPDATE stages SET updated_at = datetime('now') WHERE project_id = ? AND stage = ?",
  ).run(project.id, stageName);
  console.log(JSON.stringify({ artifact }, null, 2));
} else if (command === "log") {
  const [, slug, stageName] = positional;
  if (!slug || !stageName) fail("Pemakaian: log <slug> <stage> --level <level> --message <text>");
  const project = getProject(db, slug);
  requireStage(db, project, stageName);
  const level = typeof flags.level === "string" ? flags.level : "info";
  const message = typeof flags.message === "string" ? flags.message : "";
  if (!message) fail("Opsi --message wajib diisi.");
  const info = db
    .prepare(
      "INSERT INTO events (project_id, stage, level, message) VALUES (?, ?, ?, ?)",
    )
    .run(project.id, stageName, level, message);
  console.log(
    JSON.stringify(
      { event: db.prepare("SELECT * FROM events WHERE id = ?").get(Number(info.lastInsertRowid)) },
      null,
      2,
    ),
  );
} else if (command === "create") {
  const name = typeof flags.name === "string" ? flags.name.trim() : "";
  if (!name) fail("Opsi --name wajib diisi.");
  const slug = slugify(typeof flags.slug === "string" ? flags.slug : name);
  if (!slug) fail("Slug tidak valid.");
  const description = typeof flags.description === "string" ? flags.description : "";
  const style = typeof flags.style === "string" ? flags.style : "";
  let prompts = {};
  if (flags.prompts !== undefined) {
    if (typeof flags.prompts !== "string") fail("Opsi --prompts harus berupa string JSON.");
    try {
      prompts = JSON.parse(flags.prompts);
    } catch {
      fail("Opsi --prompts bukan JSON yang valid.");
    }
  }
  const existing = db.prepare("SELECT id FROM projects WHERE slug = ?").get(slug);
  if (existing) fail(`Slug "${slug}" sudah dipakai.`);
  const projectId = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO projects (slug, name, description, style, status, current_stage)
         VALUES (?, ?, ?, ?, 'draft', 'reference')`,
      )
      .run(slug, name, description, style);
    const id = Number(info.lastInsertRowid);
    const insertStage = db.prepare(
      `INSERT INTO stages (project_id, stage, order_index, prompt, status)
       VALUES (?, ?, ?, ?, 'idle')`,
    );
    STAGES.forEach((stage, index) => {
      const prompt = typeof prompts[stage] === "string" ? prompts[stage] : "";
      insertStage.run(id, stage, index + 1, prompt);
    });
    logEvent(db, id, null, "info", "Projek dibuat.");
    return id;
  })();
  console.log(JSON.stringify(projectDetail(db, slug), null, 2));
  void projectId;
} else if (command === "animation-add") {
  const slug = positional[1];
  if (!slug) {
    fail("Pemakaian: animation-add <slug> --title <text> --duration <detik> --prompt <text> [--preset <id|WxH>]");
  }
  const project = getProject(db, slug);
  const title = typeof flags.title === "string" ? flags.title.trim() : "";
  const prompt = typeof flags.prompt === "string" ? flags.prompt.trim() : "";
  const duration = Number(String(flags.duration ?? "").replace(",", "."));
  const preset = parseRenderPresetFlags(flags) ?? DEFAULT_RENDER_PRESET;
  if (!title) fail("Opsi --title wajib diisi.");
  if (!prompt) fail("Opsi --prompt wajib diisi.");
  if (!Number.isFinite(duration) || duration <= 0 || duration > 120) {
    fail("Opsi --duration harus antara 0.1 dan 120.");
  }
  let animationId = null;
  db.transaction(() => {
    const next = db
      .prepare("SELECT COALESCE(MAX(order_index), 0) + 1 AS next_order FROM animations WHERE project_id = ?")
      .get(project.id);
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
    animationId = Number(info.lastInsertRowid);
    logEvent(db, project.id, "animation", "info", `Animasi #${animationId} ditambahkan: ${title}.`);
    syncAggregateStage(db, project.id);
  })();
  console.log(
    JSON.stringify(
      {
        animation: db.prepare("SELECT * FROM animations WHERE id = ?").get(animationId),
        project: projectDetail(db, slug),
      },
      null,
      2,
    ),
  );
} else if (command === "animation-update") {
  const [, slug, animationIdRaw] = positional;
  if (!slug || !animationIdRaw) {
    fail("Pemakaian: animation-update <slug> <animationId> [--title <text>] [--duration <detik>] [--prompt <text>] [--preset <id|WxH>]");
  }
  const project = getProject(db, slug);
  const existing = requireAnimation(db, project, animationIdRaw);
  const title = typeof flags.title === "string" ? flags.title.trim() : existing.title;
  const prompt = typeof flags.prompt === "string" ? flags.prompt.trim() : existing.prompt;
  const duration = flags.duration !== undefined
    ? Number(String(flags.duration).replace(",", "."))
    : Number(existing.duration_seconds);
  const requestedPreset = parseRenderPresetFlags(flags);
  const currentPreset = animationRenderPreset(existing);
  const targetPreset = requestedPreset ?? currentPreset;
  if (!title) fail("Judul animasi tidak boleh kosong.");
  if (!prompt) fail("Prompt animasi tidak boleh kosong.");
  if (!Number.isFinite(duration) || duration <= 0 || duration > 120) {
    fail("Durasi harus antara 0.1 dan 120.");
  }
  const contentChanged =
    existing.title !== title ||
    existing.prompt !== prompt ||
    Number(existing.duration_seconds) !== duration;
  const presetChanged =
    existing.render_preset !== targetPreset.id ||
    Number(existing.render_width) !== targetPreset.width ||
    Number(existing.render_height) !== targetPreset.height;
  if (presetChanged && existing.render_status === "running") {
    fail(
      `Render animasi #${existing.id} sedang berjalan. Selesaikan atau tandai gagal sebelum mengganti ukuran video.`,
    );
  }
  if (contentChanged || presetChanged) {
    db.transaction(() => {
      db.prepare(
        `UPDATE animations
         SET title = ?, prompt = ?, duration_seconds = ?,
             render_preset = ?, render_width = ?, render_height = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        title,
        prompt,
        duration,
        targetPreset.id,
        targetPreset.width,
        targetPreset.height,
        existing.id,
      );
      if (contentChanged && existing.status === "done") {
        db.prepare(
          "UPDATE animations SET status = 'stale', completed_at = NULL, notes = '' WHERE id = ?",
        ).run(existing.id);
        clearAnimationOutputs(db, project, existing.id, "animation");
      }
      if (
        (contentChanged || presetChanged) &&
        ["done", "queued", "running"].includes(existing.render_status)
      ) {
        db.prepare(
          "UPDATE animations SET render_status = 'stale', render_completed_at = NULL, render_notes = '' WHERE id = ?",
        ).run(existing.id);
        clearAnimationOutputs(db, project, existing.id, "render");
      }
      if (presetChanged) {
        logEvent(
          db,
          project.id,
          "render",
          "info",
          `Ukuran video animasi #${existing.id} diatur ke ${presetSummary(targetPreset)} lewat animation-update.`,
        );
      }
      if (contentChanged) {
        logEvent(db, project.id, "animation", "info", `Animasi #${existing.id} diperbarui.`);
      }
      syncAggregateStage(db, project.id);
    })();
  }
  console.log(
    JSON.stringify(
      {
        animation: db.prepare("SELECT * FROM animations WHERE id = ?").get(existing.id),
        project: projectDetail(db, slug),
      },
      null,
      2,
    ),
  );
} else if (command === "render-preset") {
  const [, slug, animationIdRaw, presetRaw] = positional;
  if (!slug || !animationIdRaw || !presetRaw) {
    fail(
      `Pemakaian: render-preset <slug> <animationId> <preset|WxH>. Pilihan: ${RENDER_PRESETS.map((p) => p.id).join(", ")}`,
    );
  }
  const project = getProject(db, slug);
  const animation = requireAnimation(db, project, animationIdRaw);
  const preset = requireRenderPreset(presetRaw, "Preset");
  const result = updateAnimationPreset(db, project, animation, preset, "render-preset CLI");
  console.log(
    JSON.stringify(
      {
        changed: result.changed,
        preset,
        animation: result.animation,
        sizes: RENDER_PRESETS.map((p) => ({
          id: p.id,
          orientation: p.orientation,
          width: p.width,
          height: p.height,
          tier: p.tier,
        })),
      },
      null,
      2,
    ),
  );
} else if (
  command === "animation-claim" ||
  command === "animation-complete" ||
  command === "animation-fail"
) {
  const [, slug, animationIdRaw] = positional;
  if (!slug || !animationIdRaw) {
    fail(`Pemakaian: ${command} <slug> <animationId> ${command === "animation-claim" ? "" : "--notes <text>"}`);
  }
  const project = getProject(db, slug);
  const animation = requireAnimation(db, project, animationIdRaw);
  const notes = typeof flags.notes === "string" ? flags.notes : "";
  db.transaction(() => {
    if (command === "animation-claim") {
      clearAnimationOutputs(db, project, animation.id, "animation");
      clearAnimationOutputs(db, project, animation.id, "render");
      db.prepare(
        `UPDATE animations
         SET status = 'running', started_at = datetime('now'), completed_at = NULL,
             render_status = CASE WHEN render_status IN ('done', 'queued', 'running') THEN 'stale' ELSE render_status END,
             render_completed_at = NULL, render_notes = '', updated_at = datetime('now')
         WHERE id = ?`,
      ).run(animation.id);
      logEvent(db, project.id, "animation", "info", `Mulai eksekusi animasi #${animation.id} (${animation.title}).`);
    } else if (command === "animation-complete") {
      db.prepare(
        `UPDATE animations
         SET status = 'done', completed_at = datetime('now'), notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(notes, animation.id);
      logEvent(db, project.id, "animation", "success", `Animasi #${animation.id} (${animation.title}) selesai${notes ? `: ${notes}` : "."}`);
    } else {
      db.prepare(
        `UPDATE animations
         SET status = 'failed', completed_at = NULL, notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(notes, animation.id);
      logEvent(db, project.id, "animation", "error", `Animasi #${animation.id} (${animation.title}) gagal: ${notes || "tanpa keterangan"}`);
    }
    syncAggregateStage(db, project.id);
  })();
  console.log(
    JSON.stringify(
      {
        animation: db.prepare("SELECT * FROM animations WHERE id = ?").get(animation.id),
        project: projectDetail(db, slug),
      },
      null,
      2,
    ),
  );
} else if (
  command === "render-claim" ||
  command === "render-complete" ||
  command === "render-fail"
) {
  const [, slug, animationIdRaw] = positional;
  if (!slug || !animationIdRaw) {
    fail(`Pemakaian: ${command} <slug> <animationId> ${command === "render-claim" ? "" : "--notes <text>"}`);
  }
  const project = getProject(db, slug);
  const animation = requireAnimation(db, project, animationIdRaw);
  const notes = typeof flags.notes === "string" ? flags.notes : "";
  db.transaction(() => {
    if (command === "render-claim") {
      clearAnimationOutputs(db, project, animation.id, "render");
      db.prepare(
        `UPDATE animations
         SET render_status = 'running', render_started_at = datetime('now'), render_completed_at = NULL, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(animation.id);
      logEvent(db, project.id, "render", "info", `Mulai render animasi #${animation.id} (${animation.title}).`);
    } else if (command === "render-complete") {
      db.prepare(
        `UPDATE animations
         SET render_status = 'done', render_completed_at = datetime('now'), render_notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(notes, animation.id);
      logEvent(db, project.id, "render", "success", `Render animasi #${animation.id} (${animation.title}) selesai${notes ? `: ${notes}` : "."}`);
    } else {
      db.prepare(
        `UPDATE animations
         SET render_status = 'failed', render_completed_at = NULL, render_notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(notes, animation.id);
      logEvent(db, project.id, "render", "error", `Render animasi #${animation.id} (${animation.title}) gagal: ${notes || "tanpa keterangan"}`);
    }
    syncAggregateStage(db, project.id);
  })();
  console.log(
    JSON.stringify(
      {
        animation: db.prepare("SELECT * FROM animations WHERE id = ?").get(animation.id),
        project: projectDetail(db, slug),
      },
      null,
      2,
    ),
  );
} else if (command === "encode") {
  const slug = positional[1];
  if (!slug) {
    fail(
      "Pemakaian: encode <slug> (--input <video> | --frames <dir>) --output <video> [--size <preset|WxH>] [--encoder rav1e]",
    );
  }
  const project = getProject(db, slug);
  const output = normalizeProjectPath(slug, flags.output, "--output");
  const encoder = typeof flags.encoder === "string" ? flags.encoder : "rav1e";
  const videoParams =
    typeof flags["video-params"] === "string" ? flags["video-params"] : null;
  const concat = typeof flags.concat === "string" ? flags.concat : "ffmpeg";
  const workers = flags.workers !== undefined ? String(flags.workers) : null;
  const label = typeof flags.label === "string" ? flags.label : "Video final";
  let animation = null;
  let animationId = null;
  if (flags.animation !== undefined) {
    const parsed = Number(flags.animation);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      fail("Opsi --animation harus berupa ID animasi yang valid.");
    }
    animation = db
      .prepare("SELECT * FROM animations WHERE id = ? AND project_id = ?")
      .get(parsed, project.id);
    if (!animation) fail(`Animasi #${flags.animation} tidak ditemukan.`);
    animationId = parsed;
  }
  const explicitPreset = parseRenderPresetFlags(flags, "--size");
  const targetPreset =
    explicitPreset ?? (animation ? animationRenderPreset(animation) : null);
  const targetFilter = targetPreset
    ? `scale=${targetPreset.width}:${targetPreset.height}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${targetPreset.width}:${targetPreset.height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`
    : null;
  const requestedFps = flags.fps !== undefined ? String(flags.fps) : "24";

  let inputFsPath = null;
  let intermediate = null;
  try {
    if (typeof flags.input === "string") {
      const inputPath = normalizeProjectPath(slug, flags.input, "--input").fsPath;
      if (!fs.existsSync(inputPath)) fail(`Input video tidak ditemukan: ${inputPath}`);
      if (targetFilter) {
        intermediate = path.join(path.dirname(output.fsPath), ".av1an-input.mkv");
        const ffmpeg = spawnSync(
          "ffmpeg",
          [
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            inputPath,
            "-vf",
            targetFilter,
            "-c:v",
            "ffv1",
            "-pix_fmt",
            "yuv420p",
            "-an",
            intermediate,
          ],
          { cwd: root, encoding: "utf8" },
        );
        if (ffmpeg.status !== 0) {
          fail(`ffmpeg gagal menyiapkan video antara: ${(ffmpeg.stderr || "").trim().slice(-600)}`);
        }
        inputFsPath = intermediate;
      } else {
        inputFsPath = inputPath;
      }
    } else if (typeof flags.frames === "string") {
      const frames = normalizeProjectPath(slug, flags.frames, "--frames");
      if (!fs.existsSync(frames.fsPath) || !fs.statSync(frames.fsPath).isDirectory()) {
        fail(`Folder frame tidak ditemukan: ${frames.fsPath}`);
      }
      const pattern = typeof flags.pattern === "string" ? flags.pattern : "%04d.png";
      intermediate = path.join(
        path.dirname(output.fsPath),
        ".av1an-input.mkv",
      );
      const ffmpegArgs = [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-framerate",
        requestedFps,
        "-i",
        path.join(frames.fsPath, pattern),
      ];
      if (targetFilter) ffmpegArgs.push("-vf", targetFilter);
      ffmpegArgs.push(
        "-c:v",
        "ffv1",
        "-pix_fmt",
        "yuv420p",
        "-an",
        intermediate,
      );
      const ffmpeg = spawnSync("ffmpeg", ffmpegArgs, {
        cwd: root,
        encoding: "utf8",
      });
      if (ffmpeg.status !== 0) {
        fail(`ffmpeg gagal membuat video antara: ${(ffmpeg.stderr || "").trim().slice(-600)}`);
      }
      inputFsPath = intermediate;
    } else {
      fail("Opsi --input atau --frames wajib diisi.");
    }

    fs.mkdirSync(path.dirname(output.fsPath), { recursive: true });
    if (fs.existsSync(output.fsPath)) {
      fs.rmSync(output.fsPath, { force: true });
    }
    const args = [
      "-i",
      inputFsPath,
      "-o",
      output.fsPath,
      "-e",
      encoder,
      "-l",
      "/tmp/av1an.log",
      "-c",
      concat,
      "--force",
    ];
    if (videoParams) args.push("-v", videoParams);
    if (workers) args.push("-w", workers);
    const av1anBin = process.env.AV1AN_BIN || "av1an";
    const result = spawnSync(av1anBin, args, {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) {
      fail(`Av1an tidak bisa dijalankan (${av1anBin}): ${result.error.message}`);
    }
    if (result.status !== 0) {
      fail(
        `Av1an gagal (exit ${result.status}): ${(result.stderr || result.stdout || "").trim().slice(-800)}`,
      );
    }
    if (!fs.existsSync(output.fsPath)) {
      fail("Av1an selesai tetapi file output tidak ditemukan.");
    }

    let probe = null;
    const probed = spawnSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,r_frame_rate,nb_read_frames:format=duration",
        "-count_frames",
        "-of",
        "json",
        output.fsPath,
      ],
      { cwd: root, encoding: "utf8" },
    );
    if (probed.status === 0) {
      try {
        probe = JSON.parse(probed.stdout);
      } catch {
        probe = null;
      }
    }
    const stream = probe?.streams?.[0] ?? null;
    const outWidth = stream?.width ?? targetPreset?.width ?? null;
    const outHeight = stream?.height ?? targetPreset?.height ?? null;
    const outDuration = probe?.format?.duration
      ? Math.round(Number(probe.format.duration) * 1000) / 1000
      : null;
    const outFrames = stream?.nb_read_frames
      ? Number(stream.nb_read_frames)
      : null;
    if (
      targetPreset &&
      stream &&
      (Number(stream.width) !== targetPreset.width ||
        Number(stream.height) !== targetPreset.height)
    ) {
      fail(
        `Ukuran video hasil encode ${stream.width}x${stream.height} tidak sesuai preset ${targetPreset.id} (${targetPreset.width}x${targetPreset.height}).`,
      );
    }

    const meta = JSON.stringify({
      engine: `av1an+${encoder}`,
      encoder,
      video_params: videoParams,
      input: normalizeProjectPath(slug, flags.input ?? flags.frames, "input").dbPath,
      width: outWidth,
      height: outHeight,
      size: outWidth && outHeight ? [outWidth, outHeight] : null,
      preset: targetPreset?.id ?? null,
      fps: stream?.r_frame_rate ?? null,
      frames: outFrames,
      duration_s: outDuration,
    });
    db.prepare(
      `DELETE FROM artifacts
       WHERE project_id = ? AND stage = 'render' AND animation_id IS ? AND path = ? AND kind = 'video'`,
    ).run(project.id, animationId, output.dbPath);
    const info = db
      .prepare(
        `INSERT INTO artifacts (project_id, stage, animation_id, kind, label, path, meta)
         VALUES (?, 'render', ?, 'video', ?, ?, ?)`,
      )
      .run(project.id, animationId, label, output.dbPath, meta);
    db.prepare(
      "UPDATE projects SET updated_at = datetime('now'), status = 'active' WHERE id = ?",
    ).run(project.id);
    logEvent(
      db,
      project.id,
      "render",
      "success",
      `Video di-encode dengan Av1an (${encoder})${outWidth && outHeight ? ` ${outWidth}x${outHeight}` : ""}: ${output.dbPath}`,
    );
    const artifact = db
      .prepare("SELECT * FROM artifacts WHERE id = ?")
      .get(Number(info.lastInsertRowid));
    console.log(
      JSON.stringify(
        {
          encoded: true,
          output: output.dbPath,
          engine: `av1an+${encoder}`,
          bytes: fs.statSync(output.fsPath).size,
          width: outWidth,
          height: outHeight,
          preset: targetPreset?.id ?? null,
          frames: outFrames,
          duration_s: outDuration,
          artifact,
        },
        null,
        2,
      ),
    );
  } finally {
    if (intermediate) {
      for (const leftover of [intermediate, `${intermediate}.ffindex`]) {
        if (fs.existsSync(leftover)) fs.rmSync(leftover, { force: true });
      }
    }
  }
} else if (command === "delete") {
  const slug = positional[1];
  if (!slug) fail("Pemakaian: delete <slug> --force");
  if (flags.force !== true) fail("Hapus projek butuh flag --force.");
  const project = getProject(db, slug);
  const removed = forceRemoveProjectDir(project.slug);
  db.prepare("DELETE FROM projects WHERE id = ?").run(project.id);
  console.log(
    JSON.stringify(
      {
        deleted: project.slug,
        files_removed: removed,
        path: `public/projects/${project.slug}`,
      },
      null,
      2,
    ),
  );
} else {
  fail(`Perintah "${command}" tidak dikenal. Jalankan tanpa argumen untuk bantuan.`);
}
