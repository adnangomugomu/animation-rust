import fs from "node:fs";
import path from "node:path";

export function projectDirForSlug(slug: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error("Slug projek tidak valid.");
  }
  const base = path.resolve(process.cwd(), "public", "projects");
  const dir = path.resolve(base, slug);
  if (!dir.startsWith(base + path.sep)) {
    throw new Error("Path projek keluar dari folder public/projects.");
  }
  return dir;
}

function makeWritable(target: string) {
  const stat = fs.lstatSync(target);
  if (stat.isDirectory()) {
    fs.chmodSync(target, 0o700);
    for (const entry of fs.readdirSync(target)) {
      makeWritable(path.join(target, entry));
    }
  } else if (stat.isSymbolicLink()) {
    // Symlink hanya dihapus, target di luar folder tidak disentuh.
  } else {
    fs.chmodSync(target, 0o600);
  }
}

export function forceRemoveProjectSubdir(slug: string, relativePath: string) {
  const rootDir = projectDirForSlug(slug);
  const target = path.resolve(rootDir, relativePath);
  if (!target.startsWith(rootDir + path.sep)) {
    throw new Error("Path keluar dari folder projek.");
  }
  if (!fs.existsSync(target)) return;
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    makeWritable(target);
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3 });
  }
}

export function getProjectDirSize(slug: string): number {
  let rootDir: string;
  try {
    rootDir = projectDirForSlug(slug);
  } catch {
    return 0;
  }
  if (!fs.existsSync(rootDir)) return 0;

  let total = 0;
  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(fullPath).size;
        } catch {
          // abaikan file yang gagal dibaca
        }
      }
    }
  }
  return total;
}

export function forceRemoveProjectDir(slug: string): {
  removed: boolean;
  path: string;
} {
  const dir = projectDirForSlug(slug);
  if (!fs.existsSync(dir)) {
    return { removed: false, path: dir };
  }
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    makeWritable(dir);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  return { removed: !fs.existsSync(dir), path: dir };
}
