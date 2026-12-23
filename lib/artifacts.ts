import type { ArtifactRow } from "./queries";

export function isImageArtifact(artifact: ArtifactRow) {
  if (["image", "map", "sheet"].includes(artifact.kind)) return true;
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(artifact.path);
}

export function isVideoArtifact(artifact: ArtifactRow) {
  if (artifact.kind === "video") return true;
  return /\.(mp4|webm|mov)$/i.test(artifact.path);
}

export function isGlbArtifact(artifact: ArtifactRow) {
  if (artifact.kind === "glb") return true;
  return /\.glb$/i.test(artifact.path);
}
