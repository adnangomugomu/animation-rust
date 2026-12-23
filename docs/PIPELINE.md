# Pipeline & Panduan Pengembangan — Animasi Creator

Dokumen lengkap. Ringkasan aturan wajib ada di `AGENTS.md`.

Panduan kerja untuk agent (OpenCode) di projek ini. Baca seluruh dokumen sebelum
mengubah kode atau mengeksekusi pipeline.

## 1. Tujuan Projek

Membangun **website manajemen pipeline animasi 3D** berbasis **Next.js + SQLite**.
Website dipakai manusia untuk:

1. Membuat projek animasi (judul, deskripsi, gaya visual, catatan).
2. Menulis prompt per tahap (kecuali referensi yang cukup unggah gambar).
3. Melihat status tiap tahap dan hasil (gambar, model 3D, video) langsung di browser.
4. Menandai tahap mana yang siap dieksekusi.

Eksekusi teknis **tidak** dilakukan dari tombol website. Manusia akan mengetik
perintah di OpenCode, misalnya:

- "Kerjakan tahap berikutnya untuk projek `robot-kecil`."
- "Cek data projek `robot-kecil`, eksekusi tahap rigging."
- "Render ulang animasi projek `robot-kecil` dengan prompt baru."

Agent membaca data terbaru dari SQLite, mengeksekusi tahap tersebut memakai MCP
yang sesuai, menyimpan output ke folder projek, lalu memperbarui database.

## 2. Teknologi Wajib

| Bagian | Teknologi |
|---|---|
| Website | Next.js (App Router, TypeScript, React Server Components) |
| Styling | Tailwind CSS (boleh ditambah komponen lokal sederhana) |
| Database | SQLite lokal (`data/app.db`) via `better-sqlite3` |
| 3D Modeling | MCP `sculta` |
| Mesh/Texture Processing | MCP `hullyeah` |
| Rigging & Animasi | MCP `bonedry` (`bonedry mcp`) |
| Lighting & Rendering | MCP `jolteon` |
| Reference Image | Upload gambar manual lewat website (tanpa prompt, bukan MCP) |
| Video Encoding | **Av1an + rav1e** (encode AV1, Rust) + `ffmpeg` (video antara dari frame PNG) |
| Preview/QA UI | Playwright MCP, viewport **1920×1080** |
| Runtime | Node.js 20+, npm |

Aturan keras:

- **Semua pekerjaan 3D/animasi/render wajib melalui MCP**: `sculta`,
  `hullyeah`, `bonedry`, `jolteon`. Jangan pakai Blender, bpy, Three.js
  headless, atau tool 3D lain untuk menghasilkan aset.
- Tahap `reference` **tanpa prompt**: pengguna mengunggah gambar referensi lewat
  website; server menyimpannya ke `public/projects/<slug>/01-reference/`,
  mencatat artefak `kind=image`, dan menandai tahap selesai. Agent tidak
  membuat gambar referensi.
- Konfigurasi MCP projek ada di `opencode.json` root projek (hanya untuk projek
  ini). Binary ada di `~/.local/bin/`.
- Aplikasi harus bisa jalan lokal tanpa layanan berbayar/cloud.

## 3. Pipeline Wajib (Urutan Tahap)

```
reference -> modeling -> texture -> rigging -> animation -> render
```

| # | Stage (`slug`) | Prompt berisi | Mesin | Output utama |
|---|---|---|---|---|
| 1 | `reference` | — (tanpa prompt; unggah gambar) | Upload manual di website | `reference.<ext>` (PNG/JPG/WebP/GIF) |
| 2 | `modeling` | Bentuk, proporsi, bagian, fitur, skala | MCP `sculta` | `model.glb` (+ `.stl`/`.step` bila perlu) |
| 3 | `texture` | Material, warna, UV, kerapian mesh, target LOD | MCP `hullyeah` | `textured.glb` + map `normal/ao/orm/albedo` PNG |
| 4 | `rigging` | Struktur tulang, sendi, skinning, batasan gerak | MCP `bonedry` | `rigged.glb` |
| 5 | `animation` | Banyak skenario animasi: judul, prompt gerakan, durasi (detik) | MCP `bonedry` | per animasi `anim-<id>/animated.glb` + `anim-<id>/contact_sheet.png` |
| 6 | `render` | Prompt setting render (kamera, cahaya, engine) + preset ukuran video (Landscape/Portrait/Persegi, 360p–1080p) + dirender per skenario animasi | MCP `jolteon` + **Av1an + rav1e** (+ `ffmpeg`) | per animasi `anim-<id>/preview.png` + `anim-<id>/final.webm` (AV1, ukuran sesuai preset); legacy `final.webm`/turnaround tetap didukung |

Aturan antar-tahap:

- Tahap berikutnya hanya boleh dieksekusi bila artefak prasyarat tahap
  sebelumnya ada dan valid (cek dengan `inspect`).
- Input tiap tahap adalah **artefak tahap sebelumnya** di folder projek
  (path absolut diberikan ke MCP).
- Jika pengguna meminta mengulang satu tahap, tahap itu dan turunannya
  ditandai perlu dieksekusi ulang (`stale`/`queued`). **File + artefak DB milik
  langkah yang diulang beserta turunannya langsung dihapus** (`02-modeling/`,
  `03-texture/`, `04-rigging/`, `05-animation/anim-<id>/`, atau
  `06-render/anim-<id>/`) agar hasil lama tidak menumpuk dengan hasil baru.
  Penghapusan terjadi saat tahap ditandai ulang dari website maupun saat
  `claim`, `animation-claim`, dan `render-claim` dijalankan. Referensi diunggah
  ulang tetap mengganti isi `01-reference/` saja.
- Semua output disimpan di bawah `public/projects/<slug>/` agar bisa langsung
  ditampilkan website. Gunakan path relatif konsisten di DB, bukan path absolut.
- Serah-terima tekstur: `03-texture/textured.glb` adalah sumber mesh + material
  PBR (albedo/normal/orm/ao). `rigged.glb`/`animated.glb` yang diekspor BoneDry
  bisa kehilangan tekstur; render wajib mengecek dan memakai tekstur dari
  `textured.glb`/map, bukan merender mesh polos.

Contoh struktur output:

```
public/projects/<slug>/
  01-reference/reference.png
  02-modeling/model.glb
  03-texture/textured.glb
  03-texture/albedo.png
  03-texture/normal.png
  03-texture/orm.png
  03-texture/ao.png
  04-rigging/rigged.glb
  05-animation/anim-1/animated.glb
  05-animation/anim-1/contact_sheet.png
  05-animation/anim-2/animated.glb
  05-animation/anim-2/contact_sheet.png
  06-render/anim-1/preview.png
  06-render/anim-1/final.webm
  06-render/anim-2/preview.png
  06-render/anim-2/final.webm
```

### 3.1 Preset Ukuran Video (Render & Video)

Sumber tunggal preset ada di `lib/render-presets.json` dan dipakai UI, prompt
OpenCode, `scripts/pipeline.mjs`, dan encode video. Pengguna memilih preset per
animasi di kartu Render & Video agar beban render sesuai kemampuan PC.

| Orientasi | Preset (`id`) | Ukuran | Rasio | Beban |
|---|---|---|---|---|
| Landscape | `landscape-360p` / `landscape-480p` / `landscape-720p` / `landscape-1080p` | 640×360 / 854×480 / 1280×720 / 1920×1080 | 16:9 | Ringan / Ringan / Sedang / Berat |
| Portrait | `portrait-360p` / `portrait-480p` / `portrait-720p` / `portrait-1080p` | 360×640 / 480×854 / 720×1280 / 1080×1920 | 9:16 | Ringan / Ringan / Sedang / Berat |
| Persegi | `square-480` / `square-720` / `square-1080` | 480×480 / 720×720 / 1080×1080 | 1:1 | Ringan / Sedang / Berat |

Default animasi baru: `landscape-1080p`. Ukuran disimpan di kolom animations
`render_preset`, `render_width`, `render_height` dan selalu ikut di data
`project`/`next` (`pending_renders`). Mengganti preset pada animasi yang sudah
dirender menandai render `stale` dan menghapus hasil lama; prompt OpenCode,
perintah encode, serta ukuran preview wajib mengikuti preset tersebut.

## 4. Skema Database (SQLite)

Gunakan migrasi SQL di `db/migrations/` dan inisialisasi otomatis saat app
start. Aktifkan `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`.

```sql
projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  style TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',      -- draft|active|done|archived
  current_stage TEXT NOT NULL DEFAULT 'reference',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)

stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,                        -- reference|modeling|texture|rigging|animation|render
  order_index INTEGER NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idle',        -- idle|queued|running|done|failed|stale
  notes TEXT NOT NULL DEFAULT '',
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, stage)
)

artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  kind TEXT NOT NULL,                         -- image|glb|stl|step|video|map|sheet|other
  label TEXT NOT NULL,
  path TEXT NOT NULL,                         -- relatif terhadap public/, mis. projects/<slug>/...
  meta TEXT NOT NULL DEFAULT '{}',            -- JSON: ukuran, engine, prompt, dll
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)

events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage TEXT,
  level TEXT NOT NULL DEFAULT 'info',         -- info|warn|error|success
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)
```

Status yang dipakai:

- `idle`: belum ada prompt / belum siap.
- `queued`: pengguna sudah menulis prompt dan minta dieksekusi.
- `running`: sedang dikerjakan agent (set sebelum eksekusi).
- `done`: selesai + artefak tercatat.
- `failed`: gagal, alasan di `notes` dan `events`.
- `stale`: sudah pernah selesai tetapi input/prompt berubah, perlu ulang.

"Siap dieksekusi" = stage pertama sesuai urutan yang berstatus `queued` (atau
`stale` yang diminta ulang), dengan prompt tidak kosong dan semua prasyarat
`done`.

## 5. Aplikasi Website (Next.js)

### 5.1 Halaman

- `/` — daftar projek (kartu: nama, status, tahap aktif, thumbnail), tombol
  "Projek Baru".
- `/projects/new` — form buat projek (nama, slug otomatis, deskripsi, gaya).
  Membuat 6 baris `stages` otomatis dengan urutan tetap.
- Pemutar video memakai kontrol kustom (play/pause, seek, waktu, mute), bukan
  kontrol bawaan browser (`controls` tidak dipakai), baik di kartu maupun mode
  penuh.
- Galeri hasil tahap punya tombol **Mode penuh** di tiap artefak (gambar, video,
  GLB) untuk tampilan layar penuh dengan tombol **Keluar mode penuh** dan Esc.
  Preview gambar juga bisa diklik langsung untuk zoom; di mode penuh, klik
  gambar sekali lagi untuk zoom in (bisa di-scroll) dan klik lagi untuk
  memperkecil.
- `/projects/[slug]` — detail projek (container 80% di desktop):
  - Stepper 6 tahap dengan status badge sebagai tab; hanya satu tahap yang
    tampil dan berganti horizontal sesuai step yang dipilih (`?stage=<slug>`).
  - Editor prompt per tahap. Jika prompt masih kosong tampil form; jika sudah
    terisi prompt ditampilkan sebagai teks (bukan form) dengan menu tiga titik
    di pojok untuk "Edit prompt" (berlaku untuk semua tahap non-referensi).
    Menyimpan prompt pada tahap yang sudah `done` menandai tahap itu dan
    turunannya `stale`.
  - Siap eksekusi memakai switch on/off: **hijau (on)** = `queued`/`stale` siap
    dieksekusi, **merah (off)** = `idle`/`failed`. Menyalakan switch membuka
    modal prompt OpenCode; mematikan switch mengembalikan tahap ke `idle`.
    Saat status `done` (setelah `npm run pipeline -- complete` dari OpenCode),
    switch diganti badge **Selesai**; menu tiga titik menyediakan
    **Kerjakan ulang** yang mengembalikan switch (status `stale`) dan menandai
    tahap lanjutan perlu diulang. Tombol "Salin prompt OpenCode" tetap tersedia
    untuk menyalin ulang prompt tanpa mengubah status tahap.
  - Panel hasil tiap tahap: gambar (`<img>`), video (`<video controls>`),
    model GLB (viewer WebGL ringan, mis. `<model-viewer>` atau three.js),
    daftar artefak dengan link unduh.
  - Tahap **Animasi**: header tahap tampil di kartu sendiri; kartu skenario
    animasi diletakkan di luar kartu tahap agar berdiri sendiri (tidak
    bersarang). Tiap kartu: ikon status, judul, durasi detik, prompt gerakan,
    tombol Tambah animasi di atas daftar, menu tiga titik (Edit animasi /
    Kerjakan ulang), switch siap eksekusi, tombol salin prompt OpenCode,
    catatan, dan galeri hasil per animasi.
  - Kartu animasi (tahap Animasi & Render) menampilkan ikon status di kiri
    judul: centang hijau = selesai, lingkaran kosong = belum selesai (ID internal
    animasi tidak ditampilkan ke pengguna).
  - Setiap kartu animasi (tahap Animasi & Render) punya tombol **Export video**
    yang mengunduh video hasil render animasi itu sebagai MP4 H.264 (ffmpeg,
    `06-render/anim-<id>/export.mp4` bila sumbernya belum MP4) dengan nama file
    `<slug>-<judul-animasi>.mp4`; tombol nonaktif bila animasi belum punya video.
  - Tahap **Render**: kartu "Render per animasi" juga tampil di luar kartu
    tahap (berdiri sendiri). Daftar memuat pemilih **Ukuran video** per animasi
    (grup Landscape 16:9, Portrait 9:16, dan Persegi 1:1 dengan preset 360p,
    480p, 720p, 1080p beserta label beban Ringan/Sedang/Berat), prompt tahap
    (setting render) menempel di tiap kartu animasi (bisa diedit dari menu tiga
    titik; berlaku global untuk tahap render), switch siap render per animasi
    (terkunci sampai animasinya selesai), catatan render, dan video/preview per
    animasi. Mengubah ukuran video menandai render `stale` dan menghapus hasil
    lama; ukuran terkunci saat render sedang berjalan. Untuk projek lama tanpa
    skenario animasi, editor prompt tampil di atas daftar.
  - Kartu **Informasi projek**: dibuat, diperbarui, artefak, **ukuran folder**
    (`public/projects/<slug>` dihitung rekursif dari seluruh input/output),
    dan tahap selesai.
  - Riwayat `events`.
- `/projects/[slug]/stage/[stage]` (opsional) — tampilan fokus satu tahap
  (prompt + hasil + checklist prasyarat).
- `/api/...` route handler hanya jika diperlukan; utamakan Server Actions.

UI berbahasa Indonesia, bersih, terang, responsif desktop (prioritas 1080p),
tanpa dependensi berat yang tidak perlu. Tampilkan empty state dan error yang
jelas.

### 5.2 Helper CLI untuk Agent (WAJIB dibuat)

Buat `scripts/pipeline.mjs` (atau `.ts` via `tsx`) yang memakai `better-sqlite3`
dan menjadi antarmuka resmi agent ke DB. Kontrak minimal:

```bash
npm run pipeline -- list
npm run pipeline -- project <slug>                 # detail projek + semua stage + artefak
npm run pipeline -- next <slug>                    # stage queued/stale berikutnya (JSON)
npm run pipeline -- claim <slug> <stage>           # set status running, started_at
npm run pipeline -- complete <slug> <stage> --notes "..."
npm run pipeline -- fail <slug> <stage> --notes "..."
npm run pipeline -- artifact <slug> <stage> --kind glb --label "Model GLB" --path projects/<slug>/02-modeling/model.glb --meta '{"engine":"sculta"}' [--animation <id>]
npm run pipeline -- log <slug> <stage> --level success --message "..."
npm run pipeline -- animation-add <slug> --title "Anak Melompat" --duration 4 --prompt "..." [--preset portrait-720p]
npm run pipeline -- animation-update <slug> <animationId> [--title ... --duration ... --prompt ... --preset <id|WxH>]
npm run pipeline -- animation-claim <slug> <animationId>
npm run pipeline -- animation-complete <slug> <animationId> --notes "..."
npm run pipeline -- animation-fail <slug> <animationId> --notes "..."
npm run pipeline -- render-preset <slug> <animationId> <preset|WxH>
npm run pipeline -- render-claim <slug> <animationId>
npm run pipeline -- render-complete <slug> <animationId> --notes "..."
npm run pipeline -- render-fail <slug> <animationId> --notes "..."
npm run pipeline -- encode <slug> --frames <dir> --output <video.webm> --animation <animationId> [--size <preset|WxH>]
npm run pipeline -- delete <slug> --force     # hapus projek + folder public/projects/<slug> paksa
```

Tabel `animations` (migrasi `002_animations.sql` dan `003_render_presets.sql`)
menyimpan skenario animasi per projek: `title`, `prompt`, `duration_seconds`,
`order_index`, status eksekusi animasi (`status`, `notes`, `started_at`,
`completed_at`), status render per animasi (`render_status`, `render_notes`,
`render_started_at`, `render_completed_at`), serta preset ukuran video
(`render_preset`, `render_width`, `render_height`; default `landscape-1080p` /
1920×1080). `render-preset` atau `animation-add/update --preset` menerima ID
preset atau ukuran `LEBARxTINGGI` yang ada di `lib/render-presets.json`;
perubahan preset menandai render `stale` dan menghapus output lama. Kolom `artifacts.animation_id` menautkan hasil ke
skenario animasi. Status tahap `animation`/`render` adalah agregat dari semua
skenario (mis. semua `done` -> tahap `done`). `next` juga mengembalikan
`animations`, `pending_animations`, dan `pending_renders`.

Menghapus projek dari website maupun CLI wajib menghapus permanen seluruh file di
`public/projects/<slug>/` (termasuk file read-only), bukan hanya baris database.
Path divalidasi agar tetap di dalam `public/projects/` dan symlink tidak
mengikuti target di luar folder projek.

Semua perintah mencetak JSON. Tambahkan `"pipeline": "node scripts/pipeline.mjs"`
di `package.json`.

### 5.3 Struktur Folder Target

```
app/
  layout.tsx, page.tsx, globals.css
  projects/new/page.tsx
  projects/[slug]/page.tsx
components/
  ProjectCard.tsx, StageStepper.tsx, StageCard.tsx,
  PromptEditor.tsx, ArtifactGallery.tsx, ModelViewer.tsx
lib/
  db.ts            # koneksi better-sqlite3 + migrasi
  queries.ts       # query projek/stage/artefak/event
  actions.ts       # server actions (create project, save prompt, mark queued)
  stages.ts        # definisi urutan & metadata tahap
db/migrations/001_init.sql
scripts/pipeline.mjs
data/app.db        # gitignored
public/projects/<slug>/...
```

## 6. Alur Eksekusi oleh Agent (OpenCode)

Saat pengguna berkata "kerjakan projek `<slug>`" / "eksekusi tahap berikutnya":

1. **Baca DB**: `npm run pipeline -- project <slug>` dan
   `npm run pipeline -- next <slug>`. Jika user menyebut tahap spesifik,
   pakai tahap itu.
2. **Klaim**: `claim <slug> <stage>`.
3. **Cek prasyarat**: pastikan artefak tahap sebelumnya ada (cek file di
   `public/`). Jika tidak ada, `fail` + jelaskan.
4. **Eksekusi sesuai stage** memakai MCP (lihat bagian 6). Selalu `strict=true`
   bila tersedia; `inspect`/lint sebelum export; gunakan `tx` rollback bila
   gagal. Tulis file output ke folder projek dengan nama file yang
   ditentukan (bagian 3). Jangan menaruh output di `/tmp` sebagai hasil akhir.
5. **Catat**: `artifact` untuk setiap file hasil, `log` bila perlu,
   `complete --notes "<ringkasan>"`, lalu perbarui `current_stage` projek.
6. **Verifikasi website**: pastikan halaman projek menampilkan hasil terbaru
   (lihat bagian 7). Jika langkah 6 mengubah DB/kode, jalankan Playwright
   preview 1080p dan screenshot.
7. **Laporkan** ke pengguna: tahap yang dikerjakan, file yang dihasilkan,
   status berikutnya, dan potensi masalah.

Jika gagal: `fail`, catat `events` level `error`, rollback state MCP (`tx
rollback`), dan jangan tandai tahap selesai.

### Pemetaan Prompt -> MCP

- `reference`: tidak dieksekusi agent. Pengguna mengunggah gambar lewat
  website (komponen upload di kartu Referensi); server action menyimpan
  `reference.<ext>` ke `01-reference/`, mencatat artefak `kind=image`, dan
  menandai tahap `done`. Mengunggah ulang mengganti gambar dan menandai tahap
  lanjutan `stale`.
- `modeling`: input wajib gambar referensi
  `01-reference/reference.<ext>` (cek daftar artifacts). `tools.sculta.eval({code, strict:true})` lalu
  `tools.sculta.export({path: "public/projects/<slug>/02-modeling/model.glb"})`.
  Gunakan `sculta.inspect({lint:true})` untuk cek watertight/lint. Opsional
  export `.stl`/`.step`. Catat artefak `glb`.
- `texture`: input wajib `02-modeling/model.glb`. `tools.hullyeah.eval({load_path: "<...>/model.glb", code: "...", strict:true})`
  untuk repair/remesh/decimate/UV/bake; `tools.hullyeah.export(...)` ke
  `03-texture/textured.glb` dan map PNG (`albedo`, `normal`, `orm`, `ao`).
  Cek `hullyeah.inspect()` (WT, UV, maps). Catat semua artefak.
- `rigging`: input wajib `03-texture/textured.glb` (mesh + material PBR +
  map `albedo.png`, `normal.png`, `orm.png`, `ao.png`), **bukan** `model.glb`.
  Di `tools.bonedry.eval`, muat mesh bertekstur tersebut, definisikan rig/skin,
  `strict:true`, export ke `04-rigging/rigged.glb`; jangan rebuild mesh dari
  awal. Pastikan `rigged.glb` mempertahankan material/tekstur
  (`textures/images > 0`); jika `bonedry` tidak bisa membawa tekstur, catat di
  `notes` bahwa tahap Animasi/Render wajib memakai material dari
  `03-texture/textured.glb`. Cek `bonedry.inspect()`.
- `animation`: tahap ini berisi **banyak skenario animasi** (tabel `animations`;
  pengguna menambah/mengedit lewat kartu "Skenario animasi"). Setiap skenario
  punya switch sendiri; saat switch hijau, agent membaca `project`/`next`,
  menjalankan `animation-claim <slug> <id>`, memakai `tools.bonedry.eval` untuk
  membuat clip sesuai `title`, `prompt`, dan `duration_seconds` (24 fps). Input
  wajib: `04-rigging/rigged.glb` + mesh/material PBR dari
  `03-texture/textured.glb` (dan map `albedo.png`, `normal.png`, `orm.png`,
  `ao.png`). Pastikan `animated.glb` membawa tekstur (textures/images > 0); jika
  `bonedry` tidak bisa membawa tekstur, catat di notes bahwa render wajib
  memakai material dari `03-texture/textured.glb`. Export ke
  `05-animation/anim-<id>/animated.glb` + `contact_sheet.png`, catat artefak
  dengan `--animation <id>`, dan `animation-complete <slug> <id>`.
- `render`: prompt tahap `render` berisi setting kamera/lampu/engine; ukuran
  video mengikuti preset per animasi (`render_preset`, `render_width`,
  `render_height` di `pending_renders`). Render dilakukan **per skenario
  animasi**: agent membaca `pending_renders`,
  `render-claim <slug> <id>`. Sumber aset wajib: mesh + material/tekstur PBR
  dari `03-texture/textured.glb` (map `albedo.png`, `normal.png`, `orm.png`,
  `ao.png`) dan gerakan/pose dari
  `05-animation/anim-<id>/animated.glb`. Cek `animated.glb`: jika
  `textures/images = 0`, **jangan render mesh tanpa tekstur**—pakai mesh +
  material `textured.glb` lalu terapkan pose/gerakan animasi atau tempelkan
  material PBR dari `textured.glb`/map. Render frame (`tools.jolteon.eval`)
  sesuai durasi animasi (`duration_seconds`) dan ukuran preset animasi
  (`render_width`×`render_height`, landscape/portrait/persegi). Encode Av1an +
  rav1e ke `06-render/anim-<id>/final.webm` (pakai `encode ... --animation
  <id>`); encode otomatis memakai ukuran preset animasi bila `--size` tidak
  diberikan, menyesuaikan skala/padding bila perlu, dan menyimpan `width`,
  `height`, `preset`, `frames`, `fps`, `duration_s` di meta artefak. Simpan
  `preview.png` pada ukuran yang sama, catat dengan `--animation <id>`, lalu
  `render-complete <slug> <id>` (notes menyebutkan mesh/tekstur yang dipakai).
  Artefak `animation_id IS NULL` tetap ditampilkan sebagai hasil lama/umum.

  Contoh encode:

  ```bash
  npm run pipeline -- encode <slug> \
    --frames projects/<slug>/06-render/frames --pattern '%04d.png' --fps 24 \
    --size 1280x720 --output projects/<slug>/06-render/final.webm \
    --encoder rav1e --video-params="--quantizer 75" --workers 4
  npm run pipeline -- encode <slug> --input projects/<slug>/06-render/antara.mkv \
    --size portrait-1080p --output projects/<slug>/06-render/final.webm --encoder rav1e
  ```

  `encode` menyesuaikan video ke ukuran preset (`--size`/`--preset`/`--width`+`--height`, atau otomatis dari `--animation <id>`), memaksa output sesuai ukuran tersebut (scale + pad bila frame tidak sama rasio), selalu menimpa file lama tanpa konfirmasi, dan otomatis mencatat artefak `kind=video` tahap `render` beserta event. Bentuk flag `--video-params="--quantizer 70"` (pakai `=`) agar nilainya tidak terbaca sebagai flag terpisah.
  Encoder lain yang tersedia di image: `svt-av1`, `aom`, `vpx`, `x265`, `x264`;
  default pipeline memakai `rav1e` (Rust) agar ekosistem tetap full Rust.
  Av1an dipasang native dari source (tag `v0.5.2` di
  `~/Documents/projek/linux/Av1an`, tanpa Docker): binary di
  `~/.local/libexec/av1an` (wrapper `~/.local/bin/av1an` mengatur
  `LD_LIBRARY_PATH=~/.local/lib`). Dependensi native: zimg 3.0.5, VapourSynth
  R73 (library + modul Python), `mkvtoolnix`/`mkvmerge`, `ffmpeg`. `rav1e` native
  0.8.1 ada di `~/.local/bin/rav1e`. Fitur `--concat` pada perintah `encode`
  default `ffmpeg` (bisa diganti `mkvmerge` untuk output `.mkv`).

Catatan MCP penting (dari schema aktual):

- `sculta`: `eval({code, strict, out?, part?, scene?, view?, mode?, size?, inline?})`,
  `export({path|paths, ...})`, `inspect({lint?, part?, topic?})`, `tx({action, tag?})`.
- `hullyeah`: `eval({code, load_path?, strict?})`, `export({path, include_hulls?, quantize?, map?})`,
  `inspect()`, `tx({action, tag?})`.
- `bonedry`: `eval({code, strict?, deny_warnings?, out?})`, `export({path|paths|out})`,
  `inspect()`, `tx({action, tag?})`. CLI: `bonedry mcp` untuk server.
- `jolteon`: `eval({code?, script_path?, load_path?, strict?, from_checkpoint?})`,
  `export({path, sheet?: "none"|"turn6"|"4view"})`, `inspect({probe_u?, probe_v?})`,
  `tx({action, tag?})`.
- Di Code Mode, panggil sebagai `tools.sculta.*`, `tools.hullyeah.*`,
  `tools.bonedry.*`, `tools.jolteon.*`.
- Untuk diskusi/spec pipe, cek `inspect`/`spec` di README repo engine di
  `~/Documents/projek/linux/{sculta,hullyeah,bonedry,jolteon}/` atau skill
  masing-masing (`SKILL.md`, `llms.txt`) sebelum menulis kode pipe.

## 7. Preview & QA dengan Playwright (1080p)

Setelah UI dibuat/diubah atau setelah pipeline menghasilkan aset:

1. Jalankan dev server: `npm run dev` (port 3000; cek log siap).
2. Gunakan **Playwright MCP**:
   - Resize viewport ke **1920×1080** (`browser_resize` width=1920 height=1080).
   - Buka `http://localhost:3000` (halaman terkait projek).
   - Ambil snapshot untuk memeriksa elemen dan screenshot untuk bukti visual.
   - Untuk halaman projek, pastikan gambar/model/video hasil tahap terbaru
     tampil (tidak broken), status badge benar, dan tidak ada error console.
3. Simpan screenshot verifikasi di `artifacts/qa/` (bukan di dalam DB
   `artifacts` projek kecuali diminta) dan laporkan path-nya.
4. Jangan mengklaim UI selesai tanpa bukti screenshot 1080p.
5. Setelah tugas selesai, wajib menutup semua browser/tab Playwright yang dibuka
   (`browser_close`).

Gunakan Playwright MCP (`tools.playwright.*`) untuk QA; jangan menambah
Playwright sebagai dependency aplikasi kecuali diperlukan.

## 8. Konvensi Kode

- TypeScript strict; Server Components default; Client Component hanya untuk
  form interaktif/viewer.
- Semua akses DB lewat `lib/db.ts`/`lib/queries.ts`/`lib/actions.ts`; jangan
  query langsung dari komponen.
- Semua perubahan skema lewat file migrasi baru, jangan drop tabel/data.
- Validasi input (slug unik, stage valid, path artefak harus di dalam
  `public/projects/<slug>/` dan bebas `..`).
- Format tanggal ISO UTC di DB, tampilkan dalam waktu lokal.
- Bahasa UI: Indonesia. Kode/identifier: Inggris.
- `.gitignore`: `node_modules/`, `.next/`, `data/*.db*`, `artifacts/qa/`,
  `logs/`, dan semua input/output projek di `public/projects/*` (hanya
  `.gitkeep` yang di-track).
- Jangan menghapus atau menimpa projek/artefak pengguna tanpa backup.
- **Font & tema**: gunakan font **Poppins** via `next/font/google` di root layout;
  sediakan **dark mode dan light mode** (class strategy Tailwind, toggle di
  header, simpan preferensi di localStorage, default ikuti `prefers-color-scheme`).
- **Tipografi**: dilarang memakai `italic`/`font-style: italic` dan dilarang
  memakai `letter-spacing`/`tracking-*` (biarkan `normal`).
- **Anti AI slop**: tulis copy yang spesifik dan fungsional; hindari filler,
  kata marketing generik, emoji berlebihan, komentar/placeholder/kode mati yang
  tidak perlu, dan teks lorem ipsum. Gunakan Tailwind CSS untuk styling.

## 8b. Aturan Git

- Repo lokal memakai Git; commit per perubahan logis/milestone, bukan sekaligus
  di akhir.
- `git add` **file eksplisit** yang terkait perubahan saja. Dilarang
  `git add -A`, `git add .`, atau `git commit -a`.
- Jangan pernah meng-commit `data/*.db*`, `node_modules/`, `.next/`,
  `artifacts/qa/`, file `.env`, atau rahasia; cek `git status` dan `git diff
  --staged` sebelum commit.
- Commit hanya setelah `npm run build`/test/QA terkait lolos.
- Format pesan: **wajib Bahasa Indonesia, satu baris**, awali dengan
  `fitur:`, `perbaikan:`, `refaktor:`, atau `dokumentasi:`, jelaskan "apa" dan
  "kenapa" secara ringkas.
- Jangan rewrite/push paksa riwayat yang sudah ada tanpa izin pengguna.

## 9. Urutan Pengerjaan (Roadmap Implementasi)

1. **Fondasi**: scaffold Next.js + TS + Tailwind, setup `better-sqlite3`,
   migrasi `001_init.sql`, `lib/db.ts`, `lib/stages.ts`.
2. **CLI pipeline**: `scripts/pipeline.mjs` + script npm.
3. **UI inti**: daftar projek, buat projek (auto 6 stage), halaman detail
   dengan stepper, editor prompt, tombol "siap dieksekusi".
4. **Galeri artefak**: gambar, video, viewer GLB, daftar unduhan, events.
5. **Seed/demo** 1 projek contoh (tanpa aset 3D palsu; gunakan placeholder
   atau jalankan pipeline nyata).
6. **QA**: jalankan dev server + Playwright 1920×1080 untuk semua halaman,
   perbaiki error, simpan screenshot.
7. **Eksekusi pipeline nyata** untuk projek contoh sampai minimal `reference`
   dan `modeling`, lalu `texture -> rigging -> animation -> render` sesuai
   permintaan pengguna.

## 10. Perintah Berguna

```bash
npm install                 # pasang dependensi
cp .env.example .env        # siapkan HOST dan PORT (default 127.0.0.1:3000)
npm run dev                 # website lokal, host/port dari .env
npm run build               # verifikasi production build
npm run pipeline -- list    # baca DB via helper
ffmpeg -version             # video antara dari frame
av1an --version             # Av1an (Rust, Docker) untuk encode AV1
rav1e --version             # encoder AV1 Rust
npm run pipeline -- encode <slug> --input <video> --output <video.webm>
```

Catatan implementasi:

- `scripts/dev.mjs` membaca `HOST` dan `PORT` dari `.env` lalu menjalankan
  `next dev -H <HOST> -p <PORT>`.
- `next.config.ts` memakai `agentRules: false` dan
  `experimental.agentUpgrade: false` agar Next.js tidak menambah isi ke
  `AGENTS.md`; `devIndicators: false` agar preview bersih.
- Database default `data/app.db` (bisa dioverride `DATABASE_PATH`); migrasi
  dijalankan otomatis oleh app dan `scripts/pipeline.mjs`.
- Font Poppins dimuat lewat `next/font/google`; tema awal mengikuti
  `prefers-color-scheme`, toggle menyimpan pilihan di `localStorage`.
- Referensi gambar diunggah manual lewat website (tanpa prompt), lewat tombol
  pilih file atau tarik-lepas (drag & drop) ke area unggah. Format yang diterima:
  PNG, JPG, WebP, GIF, maksimal 10 MB. Setelah gambar tersimpan, tampilan fokus
  ke preview dan form ganti berada di menu tiga titik (kanan atas preview).
  Mengunggah ulang akan mengganti file lama di
  `public/projects/<slug>/01-reference/`. Batas body Server Action di
  `next.config.ts` diset `12mb` agar upload di atas 1 MB tetap bisa.
