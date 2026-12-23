# AGENTS.md — Animasi Anak
- Baca docs/PIPELINE.md, cek scripts/pipeline.mjs, lalu kerjakan tahap yang diminta.
- Stack: Next.js (App Router, TS) + SQLite + Tailwind CSS; UI Bahasa Indonesia, font Poppins (next/font), tema dark & light (toggle, persist, default sistem).
- Next.js berjalan di port 3000; host dan port dibaca dari `.env` (`HOST`, `PORT`). Jangan hardcode host/port lain di skrip maupun QA.
- Wajib MCP untuk 3D: sculta (modeling), hullyeah (mesh/texture), bonedry (rigging/animasi), jolteon (render); referensi upload gambar via website (tanpa prompt); video via Av1an+rav1e (`npm run pipeline -- encode`) + ffmpeg.
- Pipeline: reference -> modeling -> texture -> rigging -> animation -> render; animasi & render multi-skenario di tabel animations, output di public/projects/<slug>/, status di SQLite via scripts/pipeline.mjs.
- QA wajib Playwright MCP viewport 1920x1080; screenshot di artifacts/qa/ sebelum klaim selesai; setelah tugas selesai wajib tutup semua browser/tab Playwright yang dibuka.
- Dilarang: letter-spacing/tracking-*, font italic, teks AI slop (filler, emoji berlebih, copy marketing, komentar/placeholder tak perlu).
- Git: add file eksplisit per perubahan (jangan git add -A/.), commit hanya setelah build/test/QA lolos, pesan commit wajib Bahasa Indonesia 1 baris (fitur/perbaikan/refaktor/dokumentasi), jangan commit data/app.db* atau rahasia.
- Semua perubahan skema lewat migrasi; jangan hapus data pengguna tanpa backup.
