export const STAGE_SLUGS = [
  "reference",
  "modeling",
  "texture",
  "rigging",
  "animation",
  "render",
] as const;

export type StageSlug = (typeof STAGE_SLUGS)[number];

export type StageStatus =
  | "idle"
  | "queued"
  | "running"
  | "done"
  | "failed"
  | "stale";

export type StageDefinition = {
  slug: StageSlug;
  order: number;
  title: string;
  icon: string;
  engine: string;
  folder: string;
  summary: string;
  promptHint: string;
};

export const STAGES: StageDefinition[] = [
  {
    slug: "reference",
    order: 1,
    title: "Referensi",
    icon: "lucide:image-up",
    engine: "unggah gambar",
    folder: "01-reference",
    summary: "Unggah gambar referensi karakter atau objek.",
    promptHint: "",
  },
  {
    slug: "modeling",
    order: 2,
    title: "3D Modeling",
    icon: "lucide:box",
    engine: "sculta",
    folder: "02-modeling",
    summary: "Bentuk model 3D watertight dari referensi.",
    promptHint:
      "Contoh: model 3D proporsional tinggi 1.2 m, kepala bulat, badan ramping, tangan dan kaki terpisah, permukaan siap diwarnai.",
  },
  {
    slug: "texture",
    order: 3,
    title: "Texture & Mesh",
    icon: "lucide:palette",
    engine: "hullyeah",
    folder: "03-texture",
    summary: "Perbaikan mesh, UV, LOD, dan bake material.",
    promptHint:
      "Contoh: rapikan mesh, buat UV atlas, decimate ke 8k segitiga, bake albedo oranye dan putih, normal map, AO.",
  },
  {
    slug: "rigging",
    order: 4,
    title: "Rigging",
    icon: "lucide:bone",
    engine: "bonedry",
    folder: "04-rigging",
    summary: "Tulang, sendi, dan skinning.",
    promptHint:
      "Contoh: rig humanoid sederhana dengan tulang kepala, leher, spine, dua lengan, dua kaki; skinning halus; siap untuk animasi.",
  },
  {
    slug: "animation",
    order: 5,
    title: "Animasi",
    icon: "lucide:person-standing",
    engine: "bonedry",
    folder: "05-animation",
    summary: "Clip gerakan sesuai prompt gerakan.",
    promptHint:
      "Contoh: jalan santai 2 detik, 48 frame, loop mulus, ayunan tangan wajar, kepala sedikit mengangguk.",
  },
  {
    slug: "render",
    order: 6,
    title: "Render & Video",
    icon: "lucide:clapperboard",
    engine: "jolteon",
    folder: "06-render",
    summary: "Kamera, lampu, frame, dan video final.",
    promptHint:
      "Contoh: kamera tiga perempat, lensa 50 mm, studio tiga titik, latar abu terang, pencahayaan lembut, 24 fps. Ukuran video dipilih lewat preset Landscape/Portrait/Persegi (360p sampai 1080p) di kartu render.",
  },
];

export const STAGE_BY_SLUG: Record<StageSlug, StageDefinition> =
  Object.fromEntries(STAGES.map((stage) => [stage.slug, stage])) as Record<
    StageSlug,
    StageDefinition
  >;

export function isStageSlug(value: string): value is StageSlug {
  return (STAGE_SLUGS as readonly string[]).includes(value);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const STATUS_LABEL: Record<StageStatus, string> = {
  idle: "Belum siap",
  queued: "Siap dieksekusi",
  running: "Sedang dikerjakan",
  done: "Selesai",
  failed: "Gagal",
  stale: "Perlu diulang",
};
