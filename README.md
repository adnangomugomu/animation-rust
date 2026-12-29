# Animasi Creator

Aplikasi web lokal untuk mengelola pipeline animasi 3D: menyiapkan projek, menyimpan gambar referensi, menulis prompt per tahap, memantau status eksekusi, dan melihat hasil akhir (gambar, model GLB, contact sheet, serta video) di browser.

Eksekusi teknis 3D dijalankan lewat OpenCode dengan MCP `sculta` (modeling), `hullyeah` (mesh/texture), `bonedry` (rigging/animasi), dan `jolteon` (render). Video antara diolah dengan `ffmpeg`, lalu di-encode AV1 memakai Av1an + `rav1e`.

Daftar kebutuhan lengkap tersedia di `requrement.txt`.

## Preview

Halaman daftar projek:

![Halaman daftar projek](docs/preview/home.png)

Halaman detail projek dan hasil tahap:

![Halaman detail projek](docs/preview/project.png)

## Fitur

- Manajemen projek dengan 6 tahap tetap: Referensi → 3D Modeling → Texture & Mesh → Rigging → Animasi → Render & Video.
- Unggah gambar referensi (PNG/JPG/WebP/GIF, maksimal 10 MB) lewat seret-lepas atau pemilih file.
- Editor prompt per tahap, penanda siap eksekusi, tombol salin prompt OpenCode, dan status `idle`/`queued`/`running`/`done`/`failed`/`stale`.
- Galeri hasil: gambar, viewer GLB 3D, video dengan kontrol kustom, dan tautan unduh artefak.
- Skenario animasi dan render per animasi dengan preset ukuran video Landscape (16:9), Portrait (9:16), dan Persegi (1:1) dari 360p sampai 1080p.
- Export video MP4 H.264 per animasi (butuh `ffmpeg`).
- Tema gelap dan terang mengikuti preferensi sistem, font Poppins, UI Bahasa Indonesia.
- Antarmuka CLI pipeline berbasis JSON untuk agen/otomasi (`npm run pipeline -- ...`).

## Teknologi

- Next.js 16 (App Router, TypeScript, React Server Components)
- Tailwind CSS
- SQLite via `better-sqlite3` (`data/app.db`, migrasi otomatis)
- Three.js untuk viewer GLB
- Iconify (`@iconify/react` + Lucide)
- Playwright MCP untuk QA UI (opsional saat pengembangan)

## Kebutuhan Perangkat

| Komponen | Kebutuhan |
|---|---|
| OS | Linux x86_64, diuji di Ubuntu 22.04. Windows/macOS belum diuji dan membutuhkan penyesuaian path biner MCP serta skrip encoder. |
| CPU | Minimal 4 core, disarankan 8 core untuk render/encode. |
| RAM | Minimal 8 GB, disarankan 16 GB atau lebih untuk render dan encode AV1. |
| Disk | Minimal 10 GB kosong untuk `node_modules`, build, dan output projek. |
| GPU | Opsional untuk website; wajib untuk render Jolteon (GPU Vulkan). Fallback CPU hanya dipakai bila GPU gagal sehingga render jauh lebih lambat. |
| Internet | Dibutuhkan saat `npm install` dan saat Next.js memuat font Poppins lewat `next/font/google` pada build/dev pertama. |

## Kebutuhan Software

Software wajib:

- Git
- Node.js 20 atau lebih baru + npm (diuji di Node v20.20.2, npm 10.8.2; disarankan Node.js 22 LTS)
- Build tool native untuk `better-sqlite3` bila prebuild tidak tersedia: `python3`, `make`, `g++` (paket Ubuntu: `build-essential python3`)
- `ffmpeg` (diuji 4.4.2) dengan encoder `libx264` dan `aac` untuk tombol **Export video** (MP4 H.264) dan pembuatan video antara di pipeline encode
- Browser Chromium/Chrome untuk QA Playwright MCP 1920×1080 (opsional saat pengembangan)
- OpenCode untuk mengeksekusi perintah pipeline lewat agent

Komponen pipeline 3D (wajib untuk tahap modeling sampai render):

- `sculta-mcp` untuk modeling 3D
- `hullyeah-mcp` untuk mesh/texture (repair, UV, map PBR)
- `bonedry` untuk rigging dan animasi (server dijalankan dengan `bonedry mcp`)
- `jolteon-mcp` untuk render (GPU Vulkan, fallback CPU bila GPU gagal)

Encoder video AV1 untuk `npm run pipeline -- encode`:

- Av1an 0.5.2 (diuji 0.5.2-unstable)
- `rav1e` 0.8.1
- `ffmpeg`
- Dependensi native Av1an: zimg 3.0.5, VapourSynth R73 (library + modul Python), mkvtoolnix (`mkvmerge`)
- Encoder lain yang didukung Av1an: `svt-av1`, `aom`, `vpx`, `x264`, `x265` (default pipeline memakai `rav1e`)

## Instalasi Lengkap (Ubuntu 22.04)

Langkah berikut memasang seluruh kebutuhan website dan pipeline 3D. Jika hanya ingin menjalankan website, cukup ikuti langkah 1–4.

### 1. Paket sistem

```bash
sudo apt update
sudo apt install -y git curl ca-certificates build-essential python3 python3-dev \
  autoconf automake libtool pkg-config nasm yasm \
  ffmpeg mkvtoolnix vulkan-tools libvulkan1
```

Chromium/Chrome hanya diperlukan untuk QA Playwright:

```bash
sudo apt install -y chromium-browser
# atau pasang Google Chrome sesuai kebutuhan
```

Verifikasi ffmpeg memiliki encoder yang dipakai:

```bash
ffmpeg -version
ffmpeg -encoders | grep -E "libx264|aac"
```

### 2. Node.js dan npm

Node.js dari repository bawaan Ubuntu bisa terlalu lama. Contoh pemasangan Node.js 22 LTS:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v
npm -v
```

### 3. GPU/Vulkan (untuk render Jolteon)

Pasang driver GPU yang sesuai. Untuk NVIDIA di Ubuntu:

```bash
sudo ubuntu-drivers autoinstall
sudo apt install -y vulkan-tools libvulkan1
vulkaninfo --summary
```

Jika `vulkaninfo` tidak menemukan GPU, render Jolteon akan memakai fallback CPU atau gagal. Render GPU membutuhkan driver Vulkan yang aktif.

### 4. Clone, konfigurasi, dan dependensi aplikasi

```bash
git clone https://github.com/adnangomugomu/animation-rust.git
cd animation-rust
cp .env.example .env
npm ci
```

Gunakan `npm install` sebagai alternatif bila tidak ingin memakai versi persis dari `package-lock.json`. Di Windows PowerShell, salin `.env` dengan `Copy-Item .env.example .env`.

Semua dependensi Node.js sudah didefinisikan di `package.json`/`package-lock.json`: Next.js 16.5.3, React 19.3.1, `better-sqlite3` 12.11+, Three.js 0.188+, Iconify, Tailwind CSS 4, dan TypeScript 5.6. Playwright tidak termasuk dependensi aplikasi.

Jika `npm ci`/`npm install` gagal saat membangun `better-sqlite3`, pastikan `build-essential python3` sudah terpasang lalu jalankan ulang.

### 5. Pasang OpenCode

Pasang OpenCode sesuai petunjuk di [opencode.ai](https://opencode.ai), lalu pastikan perintah `opencode` tersedia di terminal. OpenCode dipakai untuk menjalankan perintah tahap pipeline dengan MCP.

### 6. Pasang binary MCP 3D

Binary MCP tidak disertakan di repo ini. Bangun dari source Rust masing-masing engine (butuh Rust/Cargo) atau salin binary hasil build dari mesin pengembang, lalu letakkan di `~/.local/bin`:

```bash
mkdir -p ~/.local/bin
# salin atau build:
#   sculta-mcp
#   hullyeah-mcp
#   bonedry
#   jolteon-mcp
chmod +x ~/.local/bin/sculta-mcp ~/.local/bin/hullyeah-mcp \
  ~/.local/bin/bonedry ~/.local/bin/jolteon-mcp
```

Pastikan `~/.local/bin` ada di `PATH`:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
```

Panduan pemakaian tiap MCP ada di `.opencode/skills/` (`SKILL.md` per engine).

Sesuaikan `opencode.json` di root projek. File ini masih memakai path absolut milik pengembang (`/home/adnandev/.local/bin/...`); ganti dengan path absolut di komputer Anda, atau gunakan nama perintah jika binary sudah ada di `PATH`. Contoh bila binary ada di `~/.local/bin`:

```json
{
  "mcp": {
    "servers": {
      "sculta": { "type": "local", "command": ["/home/NAMA_USER/.local/bin/sculta-mcp"] },
      "hullyeah": { "type": "local", "command": ["/home/NAMA_USER/.local/bin/hullyeah-mcp"] },
      "bonedry": { "type": "local", "command": ["/home/NAMA_USER/.local/bin/bonedry", "mcp"] },
      "jolteon": { "type": "local", "command": ["/home/NAMA_USER/.local/bin/jolteon-mcp"] }
    }
  }
}
```

### 7. Pasang encoder AV1 (Av1an + rav1e)

`ffmpeg` sudah dipasang di langkah 1. Untuk encode AV1 dengan `npm run pipeline -- encode`, siapkan `rav1e` 0.8.1 dan Av1an 0.5.2.

Bangun `rav1e` 0.8.1 (butuh Rust/Cargo), lalu letakkan binary di `~/.local/bin/rav1e`:

```bash
cargo install rav1e --version 0.8.1 --locked
# atau build dari source tag v0.8.1 lalu salin binary ke ~/.local/bin/rav1e
rav1e --version
```

Av1an 0.5.2 membutuhkan dependensi native zimg 3.0.5, VapourSynth R73 (library + modul Python), `mkvtoolnix`, dan `ffmpeg`. Bangun zimg dan VapourSynth dari source dengan prefix `$HOME/.local`, pastikan library ada di `~/.local/lib` dan modul Python VapourSynth terpasang. Setelah itu bangun Av1an tag `v0.5.2` dari source Rust.

Pasang binary Av1an di `~/.local/libexec/av1an` dan buat wrapper `~/.local/bin/av1an` yang mengatur `LD_LIBRARY_PATH`:

```bash
mkdir -p ~/.local/libexec ~/.local/bin
# salin hasil build av1an ke ~/.local/libexec/av1an
cat > ~/.local/bin/av1an <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
export LD_LIBRARY_PATH="$HOME/.local/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$HOME/.local/libexec/av1an" "$@"
EOF
chmod +x ~/.local/bin/av1an
```

Jika lokasi Av1an berbeda, atur `AV1AN_BIN` di `.env` ke path binary Av1an.

### 8. Verifikasi cepat

```bash
node -v
npm -v
git --version
ffmpeg -version
ffmpeg -encoders | grep -E "libx264|aac"
sculta-mcp --help
hullyeah-mcp --help
bonedry --version
jolteon-mcp --help
av1an --version
rav1e --version
mkvmerge --version
vulkaninfo --summary
```

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu sesuaikan bila perlu:

```bash
HOST=127.0.0.1
PORT=3000
```

- `HOST`: alamat bind server (default `127.0.0.1`)
- `PORT`: port server (default `3000`)
- `DATABASE_PATH`: lokasi file SQLite (opsional; default `data/app.db`)
- `AV1AN_BIN`: path binary Av1an bila tidak ada di `PATH` (opsional; default `av1an`)

Host dan port di website maupun skrip dibaca dari `.env`; jangan meng-hardcode host/port di kode atau QA. `.env` tidak di-commit ke Git.

Database dan migrasi dibuat otomatis saat aplikasi pertama kali dijalankan. Folder output projek berada di `public/projects/<slug>/`. Folder data dan output projek tidak ikut ter-clone dari repo.

### Database dan Folder Data

- SQLite dibuat otomatis di `data/app.db` saat website atau `scripts/pipeline.mjs` pertama kali dijalankan.
- Migrasi berjalan otomatis dari `db/migrations/*.sql` (`001_init.sql`, `002_animations.sql`, dan migrasi berikutnya). Semua perubahan skema wajib lewat file migrasi baru.
- `data/` dan `public/projects/*` diabaikan Git. Isi `public/projects/` (projek, gambar referensi, model, video) tidak ikut ter-clone.
- Bila ingin membagikan data projek, salin `data/app.db` (saat database ditutup/aman) beserta folder `public/projects/<slug>/` secara terpisah, dan buat backup terlebih dahulu. Jangan pernah commit `data/app.db*`.

## Menjalankan Aplikasi

Mode pengembangan:

```bash
npm run dev
```

Buka `http://127.0.0.1:3000` (sesuai `HOST` dan `PORT` di `.env`).

Mode production:

```bash
npm run build
npm run start
```

## Alur Pemakaian

1. Klik **Projek Baru**, isi nama, deskripsi, dan gaya visual. Slug dibuat otomatis.
2. Di tahap **Referensi**, unggah gambar referensi projek.
3. Tulis prompt tahap berikutnya, lalu nyalakan switch **Siap dieksekusi**.
4. Salin prompt OpenCode atau minta agen mengerjakan tahap tersebut.
5. Setelah agen selesai, hasil muncul di galeri dan status tahap berubah menjadi **Selesai**.
6. Tambahkan skenario animasi, lalu siapkan render per animasi dengan preset ukuran video yang diinginkan.
7. Untuk menjalankan tahap 3D, buka projek di OpenCode dan minta eksekusi tahap, misalnya "Kerjakan tahap modeling untuk projek `<slug>`". Agent memakai MCP `sculta`/`hullyeah`/`bonedry`/`jolteon` dan memperbarui SQLite lewat pipeline CLI.

## CLI Pipeline

Semua perintah mencetak JSON. Contoh:

```bash
npm run pipeline -- list
npm run pipeline -- project guci-batik
npm run pipeline -- next guci-batik
npm run pipeline -- encode guci-batik --frames frames --output final.webm
npm run pipeline -- encode guci-batik --input video.mkv --output final.webm --animation 1
```

Kontrak lengkap perintah CLI, skema database, aturan tahap, dan alur agen ada di [docs/PIPELINE.md](docs/PIPELINE.md).

## Konfigurasi MCP (Opsional)

Jika ingin menjalankan eksekusi 3D lewat OpenCode, sesuaikan path binary MCP di `opencode.json` dengan lokasi di mesin Anda:

- `sculta-mcp`
- `hullyeah-mcp`
- `bonedry mcp`
- `jolteon-mcp`

Website tetap bisa dijalankan tanpa MCP. Tanpa MCP, Anda tetap dapat membuat projek, mengunggah referensi, menulis prompt, mengelola status, melihat/mengunduh artefak, dan export video yang sudah ada, tetapi tahap modeling/texture/rigging/animation/render tidak bisa dieksekusi.

Tanpa GPU/Vulkan atau tanpa Av1an/`rav1e`/`ffmpeg`, render/encode pipeline akan gagal walaupun website tetap berjalan.

## QA UI (Opsional)

Untuk QA UI: jalankan dev server, gunakan Playwright MCP dengan viewport 1920×1080, simpan screenshot di `artifacts/qa/`, lalu tutup semua browser/tab setelah selesai.

## Troubleshooting

- **Error `ERR_DLOPEN_FAILED` atau `NODE_MODULE_VERSION` berbeda** saat menjalankan aplikasi: versi Node berubah setelah `npm install`. Jalankan:

  ```bash
  npm rebuild better-sqlite3
  ```

- **Port 3000 sudah dipakai**: ubah `PORT` di `.env`, lalu jalankan ulang `npm run dev`.
- **Export video tidak aktif**: pastikan `ffmpeg` tersedia di `PATH` dan memiliki encoder `libx264` + `aac`.
- **Encode AV1 gagal**: pastikan Av1an, `rav1e`, `mkvmerge`, zimg, dan VapourSynth terpasang dengan benar, serta `~/.local/lib` terbaca lewat wrapper `av1an`.
- **Render Jolteon gagal/lambat**: periksa `vulkaninfo --summary`. Tanpa GPU Vulkan yang aktif, render memakai fallback CPU atau gagal.
- **MCP tidak ditemukan**: periksa `opencode.json`, izin eksekusi binary (`chmod +x`), dan `PATH`.

## Catatan Portabilitas

- Path di `opencode.json` bersifat absolut dan khas mesin pengembang; wajib disesuaikan penerima.
- Wrapper `av1an` memakai `$HOME/.local/libexec/av1an` dan `$HOME/.local/lib`; bila lokasi berbeda, buat wrapper serupa atau atur `AV1AN_BIN`.
- Windows/macOS belum diuji dan membutuhkan penyesuaian path biner MCP serta skrip encoder.
- Tanpa MCP engine, website tetap bisa dipakai untuk membuat projek, menulis prompt, mengunggah referensi, melihat/mengunduh artefak, dan export video yang sudah ada.

## Struktur Proyek

```text
app/                  Halaman Next.js App Router
components/           Komponen UI
lib/                  Akses database, query, server actions, metadata tahap
db/migrations/        Migrasi skema SQLite
scripts/              Dev server dan helper CLI pipeline
public/projects/      Output projek (tidak di-commit)
docs/PIPELINE.md      Dokumentasi pipeline dan kontrak CLI
docs/preview/         Gambar preview untuk README
data/app.db           Database SQLite lokal (tidak di-commit)
```

## Yang Tidak Boleh Di-commit

Sudah diatur di `.gitignore`:

- `node_modules/`, `.next/`, `out/`
- `data/*.db*`
- `.env*` (kecuali `.env.example`)
- `artifacts/qa/`, `logs/`, `.playwright-mcp/`
- `public/projects/*` (kecuali `.gitkeep`)
- rahasia/API key apa pun

Yang ikut di Git antara lain `package.json`, `package-lock.json`, `app/`, `components/`, `lib/`, `db/`, `scripts/`, `docs/`, `public/projects/.gitkeep`, konfigurasi Next.js/TypeScript/Tailwind, `.env.example`, `.gitignore`, `AGENTS.md`, `opencode.json`, dan `.opencode/skills/`.
