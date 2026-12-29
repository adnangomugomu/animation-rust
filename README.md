# Animasi Creator

Aplikasi web lokal untuk mengelola pipeline animasi 3D: menyiapkan projek, menyimpan gambar referensi, menulis prompt per tahap, memantau status eksekusi, dan melihat hasil akhir (gambar, model GLB, contact sheet, serta video) di browser.

Eksekusi teknis 3D dijalankan lewat OpenCode dengan MCP `sculta` (modeling), `hullyeah` (mesh/texture), `bonedry` (rigging/animasi), dan `jolteon` (render). Video antara diolah dengan `ffmpeg`, lalu di-encode AV1 memakai Av1an + `rav1e`.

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

## Kebutuhan Sistem

- Node.js 20.9+ dan npm (disarankan Node.js 22 LTS)
- `python3`, `make`, dan compiler C/C++ (`g++`/`clang`) bila `better-sqlite3` perlu kompilasi ulang
- Git
- Opsional untuk pipeline penuh:
  - `ffmpeg` untuk export video dan frame render
  - Av1an + `rav1e` untuk encode AV1
  - Binary MCP `sculta-mcp`, `hullyeah-mcp`, `bonedry`, `jolteon-mcp` (konfigurasi di `opencode.json`)

## Instalasi

```bash
git clone https://github.com/adnangomugomu/animation-rust.git
cd animation-rust
npm install
cp .env.example .env
```

Di Windows PowerShell, gunakan `Copy-Item .env.example .env` untuk menyalin file `.env`.

Jika `npm install` gagal saat membangun `better-sqlite3`, pasang build tools terlebih dahulu. Contoh di Ubuntu/Debian:

```bash
sudo apt update
sudo apt install -y build-essential python3
npm install
```

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu sesuaikan bila perlu:

```bash
HOST=127.0.0.1
PORT=3000
```

- `HOST`: alamat bind server (default `127.0.0.1`)
- `PORT`: port server (default `3000`)
- `DATABASE_PATH`: lokasi database SQLite (opsional; default `data/app.db`)

Database dan migrasi dibuat otomatis saat aplikasi pertama kali dijalankan. Folder output projek berada di `public/projects/<slug>/`.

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

## CLI Pipeline

Semua perintah mencetak JSON. Contoh:

```bash
npm run pipeline -- list
npm run pipeline -- project guci-batik
npm run pipeline -- next guci-batik
npm run pipeline -- encode guci-batik --input video.mkv --output final.webm --animation 1
```

Kontrak lengkap perintah CLI, skema database, aturan tahap, dan alur agen ada di [docs/PIPELINE.md](docs/PIPELINE.md).

## Konfigurasi MCP (Opsional)

Jika ingin menjalankan eksekusi 3D lewat OpenCode, sesuaikan path binary MCP di `opencode.json` dengan lokasi di mesin Anda:

- `sculta-mcp`
- `hullyeah-mcp`
- `bonedry mcp`
- `jolteon-mcp`

Website tetap bisa dijalankan tanpa MCP. Tanpa MCP, Anda tetap dapat membuat projek, mengunggah referensi, menulis prompt, mengelola status, dan melihat hasil yang sudah tersedia.

## Troubleshooting

- **Error `ERR_DLOPEN_FAILED` atau `NODE_MODULE_VERSION` berbeda** saat menjalankan aplikasi: versi Node berubah setelah `npm install`. Jalankan:

  ```bash
  npm rebuild better-sqlite3
  ```

- **Port 3000 sudah dipakai**: ubah `PORT` di `.env`, lalu jalankan ulang `npm run dev`.
- **Export video tidak aktif**: pastikan `ffmpeg` tersedia di `PATH`.
- **Encode AV1 gagal**: pastikan Av1an dan `rav1e` tersedia di `PATH`.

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

## Catatan Git

File yang tidak boleh di-commit sudah diatur di `.gitignore`: `node_modules/`, `.next/`, `data/*.db*`, `.env*`, `artifacts/qa/`, `logs/`, dan isi `public/projects/*` selain `.gitkeep`.
