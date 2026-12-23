export function formatDuration(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  return `${rounded} detik`;
}

export function buildAnimationOpencodePrompt({
  slug,
  animationId,
  title,
  duration,
  prompt,
}: {
  slug: string;
  animationId: number;
  title: string;
  duration: number;
  prompt: string;
}) {
  return [
    `Kerjakan animasi #${animationId} "${title}" (durasi ${formatDuration(duration)}) untuk projek "${slug}" tahap animation sekarang.`,
    "",
    "Langkah:",
    `1. Baca data projek: npm run pipeline -- project ${slug}`,
    `2. Lihat antrean: npm run pipeline -- next ${slug}`,
    `3. Klaim animasi: npm run pipeline -- animation-claim ${slug} ${animationId}`,
    `4. Eksekusi memakai MCP bonedry sesuai prompt animasi di database (durasi ${formatDuration(duration)}, 24 fps).`,
    `5. Simpan hasil ke public/projects/${slug}/05-animation/anim-${animationId}/ (animated.glb, contact_sheet.png), lalu catat artefak:`,
    `   npm run pipeline -- artifact ${slug} animation --kind glb --label "${title}" --path projects/${slug}/05-animation/anim-${animationId}/animated.glb --animation ${animationId}`,
    `   npm run pipeline -- artifact ${slug} animation --kind sheet --label "Contact sheet ${title}" --path projects/${slug}/05-animation/anim-${animationId}/contact_sheet.png --animation ${animationId}`,
    `6. Selesaikan animasi: npm run pipeline -- animation-complete ${slug} ${animationId} --notes "<ringkasan>"`,
    "7. Setelah semua animasi selesai, status tahap Animasi di website menjadi Selesai.",
    "",
    "Prompt animasi:",
    prompt,
  ].join("\n");
}

export function buildRenderOpencodePrompt({
  slug,
  animationId,
  title,
  duration,
  renderPrompt,
}: {
  slug: string;
  animationId: number;
  title: string;
  duration: number;
  renderPrompt: string;
}) {
  const settings = renderPrompt.trim()
    ? renderPrompt.trim()
    : "(kosong - gunakan setting studio default: kamera tiga perempat, cahaya studio lembut, latar netral)";
  return [
    `Render animasi #${animationId} "${title}" (durasi ${formatDuration(duration)}) untuk projek "${slug}" tahap render sekarang.`,
    "",
    "Langkah:",
    `1. Baca data projek: npm run pipeline -- project ${slug}`,
    `2. Lihat antrean: npm run pipeline -- next ${slug}`,
    `3. Klaim render: npm run pipeline -- render-claim ${slug} ${animationId}`,
    `4. Muat animasi public/projects/${slug}/05-animation/anim-${animationId}/animated.glb, gunakan MCP jolteon untuk merender frame sesuai durasi ${formatDuration(duration)} (24 fps) dan setting render di bawah.`,
    `5. Encode video: npm run pipeline -- encode ${slug} --frames projects/${slug}/06-render/anim-${animationId}/frames --pattern "%04d.png" --fps 24 --output projects/${slug}/06-render/anim-${animationId}/final.webm --encoder rav1e --label "${title}" --animation ${animationId}`,
    `6. Simpan preview ke public/projects/${slug}/06-render/anim-${animationId}/preview.png dan catat artefak gambarnya:`,
    `   npm run pipeline -- artifact ${slug} render --kind image --label "Preview ${title}" --path projects/${slug}/06-render/anim-${animationId}/preview.png --animation ${animationId}`,
    `7. Selesaikan render: npm run pipeline -- render-complete ${slug} ${animationId} --notes "<ringkasan>"`,
    "8. Setelah semua render selesai, status tahap Render di web menjadi Selesai.",
    "",
    "Setting render:",
    settings,
  ].join("\n");
}
