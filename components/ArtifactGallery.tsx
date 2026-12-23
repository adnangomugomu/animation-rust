import type { ArtifactRow } from "@/lib/queries";
import { formatDate } from "@/lib/format";
import ModelViewer from "./ModelViewer";

function fileUrl(path: string) {
  return `/${path.replace(/^\/+/, "")}`;
}

function isImageArtifact(artifact: ArtifactRow) {
  if (["image", "map", "sheet"].includes(artifact.kind)) return true;
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(artifact.path);
}

function isVideoArtifact(artifact: ArtifactRow) {
  if (artifact.kind === "video") return true;
  return /\.(mp4|webm|mov)$/i.test(artifact.path);
}

function isGlbArtifact(artifact: ArtifactRow) {
  if (artifact.kind === "glb") return true;
  return /\.glb$/i.test(artifact.path);
}

export default function ArtifactGallery({
  artifacts,
}: {
  artifacts: ArtifactRow[];
}) {
  if (artifacts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-5 text-sm text-muted">
        Belum ada hasil untuk tahap ini.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {artifacts.map((artifact) => {
        const url = fileUrl(artifact.path);
        const image = isImageArtifact(artifact);
        const video = isVideoArtifact(artifact);
        const glb = isGlbArtifact(artifact);

        return (
          <div
            key={artifact.id}
            className="overflow-hidden rounded-xl border border-line bg-surface"
          >
            {glb ? (
              <ModelViewer url={url} />
            ) : video ? (
              <video
                src={url}
                controls
                preload="metadata"
                className="h-[320px] w-full bg-elevated object-contain"
              />
            ) : image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt={artifact.label}
                loading="lazy"
                className="h-[320px] w-full bg-elevated object-contain"
              />
            ) : (
              <div className="flex h-[160px] items-center justify-center bg-elevated text-sm text-muted">
                {artifact.kind}
              </div>
            )}
            <div className="space-y-2 border-t border-line px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{artifact.label}</p>
                <span className="shrink-0 rounded-full bg-elevated px-2 py-0.5 text-xs text-muted">
                  {artifact.kind}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <span className="truncate">{formatDate(artifact.created_at)}</span>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 font-medium text-brand hover:underline"
                >
                  Buka file
                </a>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
