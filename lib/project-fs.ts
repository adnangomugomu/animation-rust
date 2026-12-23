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
