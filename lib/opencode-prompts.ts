import {
  ORIENTATION_LABEL,
  type RenderPreset,
} from "./render-presets";

export function formatDuration(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  return `${rounded} detik`;
}

export function buildStageOpencodePrompt({
  slug,
  stage,
  stageTitle,
  engine,
  prompt,
}: {
  slug: string;
  stage: string;
  stageTitle: string;
  engine: string;
  prompt: string;
}) {
  const lines = [
    `Kerjakan projek "${slug}" tahap ${stage} (${stageTitle}) sekarang.`,
    "",
    "Langkah:",
    `1. Baca data projek: npm run pipeline -- project ${slug}`,
    `2. Lihat tahap siap dieksekusi: npm run pipeline -- next ${slug}`,
    `3. Klaim tahap: npm run pipeline -- claim ${slug} ${stage}`,
  ];

  if (stage === "modeling") {
    lines.push(
      `4. Input wajib: gambar referensi projek public/projects/${slug}/01-reference/reference.<ext> (cek daftar artifacts di data projek). Eksekusi memakai MCP ${engine} sesuai prompt tahap di database; model harus watertight dan berdiri di z=0.`,
      `5. Simpan hasil ke public/projects/${slug}/02-modeling/ (model.glb + preview.png), lalu catat artefak:`,
      `   npm run pipeline -- artifact ${slug} modeling --kind glb --label "Model GLB" --path projects/${slug}/02-modeling/model.glb`,
      `   npm run pipeline -- artifact ${slug} modeling --kind image --label "Preview Modeling" --path projects/${slug}/02-modeling/preview.png`,
    );
  } else if (stage === "texture") {
    lines.push(
      `4. Input wajib: mesh hasil modeling public/projects/${slug}/02-modeling/model.glb. Eksekusi memakai MCP ${engine} sesuai prompt tahap di database (repair/remesh/UV/bake PBR).`,
      `5. Pastikan textured.glb membawa material/tekstur PBR (textures/images > 0) dan simpan di public/projects/${slug}/03-texture/ (textured.glb + albedo.png, normal.png, orm.png, ao.png), lalu catat artefak:`,
      `   npm run pipeline -- artifact ${slug} texture --kind glb --label "Textured GLB" --path projects/${slug}/03-texture/textured.glb`,
      `   npm run pipeline -- artifact ${slug} texture --kind map --label "Albedo" --path projects/${slug}/03-texture/albedo.png`,
      `   npm run pipeline -- artifact ${slug} texture --kind map --label "Normal" --path projects/${slug}/03-texture/normal.png`,
      `   npm run pipeline -- artifact ${slug} texture --kind map --label "ORM" --path projects/${slug}/03-texture/orm.png`,
      `   npm run pipeline -- artifact ${slug} texture --kind map --label "AO" --path projects/${slug}/03-texture/ao.png`,
    );
  } else if (stage === "rigging") {
    lines.push(
      `4. Input wajib: mesh + material/tekstur PBR dari public/projects/${slug}/03-texture/textured.glb (map: albedo.png, normal.png, orm.png, ao.png), BUKAN model.glb. Eksekusi memakai MCP ${engine} (bonedry) sesuai prompt tahap di database; jangan rebuild mesh dari awal.`,
      `5. Pastikan rigged.glb mempertahankan mesh + material/tekstur dari textured.glb (cek textures/images > 0). Jika bonedry tidak bisa membawa tekstur ke rigged.glb, catat di notes bahwa tahap Animasi/Render wajib memakai material dari 03-texture/textured.glb. Simpan ke public/projects/${slug}/04-rigging/rigged.glb (+ preview/contact sheet bertekstur), lalu catat artefak:`,
      `   npm run pipeline -- artifact ${slug} rigging --kind glb --label "Rigged GLB" --path projects/${slug}/04-rigging/rigged.glb`,
    );
  } else if (stage === "render") {
    lines.push(
      `4. Cek antrean render per animasi di data projek: setiap animasi membawa render_preset, render_width, dan render_height. Ukuran video wajib mengikuti preset tersebut. Sumber aset: mesh + material/tekstur PBR dari public/projects/${slug}/03-texture/textured.glb (map: albedo.png, normal.png, orm.png, ao.png) dan gerakan/pose dari public/projects/${slug}/05-animation/anim-<id>/animated.glb. Render frame memakai MCP ${engine} pada ukuran video preset (landscape/portrait/persegi, 360p-1080p) sesuai durasi animasi (24 fps).`,
      `5. Untuk tiap animasi siap render: npm run pipeline -- render-claim ${slug} <animationId>, simpan frame di public/projects/${slug}/06-render/anim-<animationId>/frames, lalu encode: npm run pipeline -- encode ${slug} --frames projects/${slug}/06-render/anim-<animationId>/frames --pattern "%04d.png" --fps 24 --size <lebar>x<tinggi> --output projects/${slug}/06-render/anim-<animationId>/final.webm --encoder rav1e --label "<judul>" --animation <animationId>. Tanpa --size, encode otomatis memakai ukuran preset animasi. Simpan preview.png sesuai ukuran preset, catat artefak image dengan --animation <animationId>, lalu render-complete ${slug} <animationId> --notes "<ringkasan>" dan catat artefak video bila perlu.`,
    );
  } else {
    lines.push(
      `4. Eksekusi memakai MCP ${engine} sesuai prompt tahap di database.`,
      `5. Simpan hasil ke public/projects/${slug}/..., lalu catat artefak.`,
    );
  }

  lines.push(
    `6. Selesaikan tahap: npm run pipeline -- complete ${slug} ${stage} --notes "<ringkasan: sebutkan input/mesh/tekstur yang dipakai>"`,
    `7. Setelah complete, status tahap ${stage} di website menjadi Selesai.`,
    "",
    "Prompt tahap:",
    prompt,
  );
  return lines.join("\n");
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
    `4. Input wajib: rig dari public/projects/${slug}/04-rigging/rigged.glb dan mesh + material/tekstur PBR dari public/projects/${slug}/03-texture/textured.glb (map: albedo.png, normal.png, orm.png, ao.png). Eksekusi memakai MCP bonedry sesuai prompt animasi di database (durasi ${formatDuration(duration)}, 24 fps).`,
    `5. Pastikan animated.glb mempertahankan mesh dan material/tekstur dari textured.glb (cek jumlah textures/images > 0). Jika bonedry tidak bisa membawa tekstur ke animated.glb, catat di notes bahwa render wajib memakai material dari 03-texture/textured.glb.`,
    `6. Simpan hasil ke public/projects/${slug}/05-animation/anim-${animationId}/ (animated.glb, contact_sheet.png), lalu catat artefak:`,
    `   npm run pipeline -- artifact ${slug} animation --kind glb --label "${title}" --path projects/${slug}/05-animation/anim-${animationId}/animated.glb --animation ${animationId}`,
    `   npm run pipeline -- artifact ${slug} animation --kind sheet --label "Contact sheet ${title}" --path projects/${slug}/05-animation/anim-${animationId}/contact_sheet.png --animation ${animationId}`,
    `7. Selesaikan animasi: npm run pipeline -- animation-complete ${slug} ${animationId} --notes "<ringkasan>"`,
    "8. Setelah semua animasi selesai, status tahap Animasi di website menjadi Selesai.",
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
  renderPreset,
}: {
  slug: string;
  animationId: number;
  title: string;
  duration: number;
  renderPrompt: string;
  renderPreset: RenderPreset;
}) {
  const settings = renderPrompt.trim()
    ? renderPrompt.trim()
    : "(kosong - gunakan setting studio default: kamera tiga perempat, cahaya studio lembut, latar netral)";
  const orientation = ORIENTATION_LABEL[renderPreset.orientation];
  return [
    `Render animasi #${animationId} "${title}" (durasi ${formatDuration(duration)}) untuk projek "${slug}" tahap render sekarang.`,
    "",
    "Langkah:",
    `1. Baca data projek: npm run pipeline -- project ${slug}`,
    `2. Lihat antrean: npm run pipeline -- next ${slug}`,
    `3. Klaim render: npm run pipeline -- render-claim ${slug} ${animationId}`,
    `4. Sumber aset wajib: mesh + material/tekstur PBR dari public/projects/${slug}/03-texture/textured.glb (map: albedo.png, normal.png, orm.png, ao.png) dan gerakan/pose dari public/projects/${slug}/05-animation/anim-${animationId}/animated.glb. Cek dulu animated.glb: jika textures/images = 0, JANGAN render mesh tanpa tekstur - pakai mesh + material textured.glb lalu terapkan pose/gerakan animasi (atau tempelkan material PBR dari textured.glb/maps). Render frame memakai MCP jolteon sesuai durasi ${formatDuration(duration)} (24 fps) PADA UKURAN VIDEO ${renderPreset.width}×${renderPreset.height} (${orientation} ${renderPreset.aspect}, preset ${renderPreset.id}, beban ${renderPreset.tier}) dan setting render di bawah. Jangan mengubah ukuran video tanpa mengganti preset di website/pipeline.`,
    `5. Encode video: npm run pipeline -- encode ${slug} --frames projects/${slug}/06-render/anim-${animationId}/frames --pattern "%04d.png" --fps 24 --size ${renderPreset.width}x${renderPreset.height} --output projects/${slug}/06-render/anim-${animationId}/final.webm --encoder rav1e --label "${title}" --animation ${animationId}`,
    `6. Simpan preview ke public/projects/${slug}/06-render/anim-${animationId}/preview.png pada ukuran ${renderPreset.width}×${renderPreset.height} dan catat artefak gambarnya:`,
    `   npm run pipeline -- artifact ${slug} render --kind image --label "Preview ${title}" --path projects/${slug}/06-render/anim-${animationId}/preview.png --animation ${animationId}`,
    `7. Selesaikan render: npm run pipeline -- render-complete ${slug} ${animationId} --notes "<ringkasan: sebutkan mesh/tekstur yang dipakai>"`,
    "8. Setelah semua render selesai, status tahap Render di web menjadi Selesai.",
    "",
    `Ukuran video: ${orientation} ${renderPreset.label} — ${renderPreset.width}×${renderPreset.height} (${renderPreset.aspect}) · ${renderPreset.tier}`,
    "",
    "Setting render:",
    settings,
  ].join("\n");
}
