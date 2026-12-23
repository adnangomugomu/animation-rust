"use client";

import { useEffect, useState } from "react";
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

function ExpandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

export default function ArtifactGallery({
  artifacts,
}: {
  artifacts: ArtifactRow[];
}) {
  const [fullscreen, setFullscreen] = useState<ArtifactRow | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    setZoomed(false);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFullscreen(null);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [fullscreen]);

  function openFullscreen(artifact: ArtifactRow) {
    setZoomed(false);
    setFullscreen(artifact);
  }

  function closeFullscreen() {
    setFullscreen(null);
    setZoomed(false);
  }

  if (artifacts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-5 text-sm text-muted">
        Belum ada hasil untuk tahap ini.
      </p>
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {artifacts.map((artifact) => {
          const url = fileUrl(artifact.path);
          const image = isImageArtifact(artifact);
          const video = isVideoArtifact(artifact);
          const glb = isGlbArtifact(artifact);
          const canFullscreen = image || video || glb;

          return (
            <div
              key={artifact.id}
              className="overflow-hidden rounded-xl border border-line bg-surface"
            >
              <div className="relative">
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
                  <button
                    type="button"
                    onClick={() => openFullscreen(artifact)}
                    aria-label={`Zoom ${artifact.label}`}
                    title="Klik untuk zoom"
                    style={{ cursor: "zoom-in" }}
                    className="block w-full bg-elevated"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={artifact.label}
                      loading="lazy"
                      className="pointer-events-none h-[320px] w-full object-contain"
                    />
                  </button>
                ) : (
                  <div className="flex h-[160px] items-center justify-center bg-elevated text-sm text-muted">
                    {artifact.kind}
                  </div>
                )}
                {canFullscreen ? (
                  <button
                    type="button"
                    onClick={() => openFullscreen(artifact)}
                    aria-label={`Mode penuh ${artifact.label}`}
                    className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 text-xs font-medium text-ink shadow-sm backdrop-blur transition-colors hover:bg-elevated"
                  >
                    <ExpandIcon />
                    Mode penuh
                  </button>
                ) : null}
              </div>
              <div className="space-y-2 border-t border-line px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{artifact.label}</p>
                  <span className="shrink-0 rounded-full bg-elevated px-2 py-0.5 text-xs text-muted">
                    {artifact.kind}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-muted">
                  <span className="truncate">
                    {formatDate(artifact.created_at)}
                  </span>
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

      {fullscreen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Mode penuh ${fullscreen.label}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeFullscreen();
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-4 border-b border-white/15 px-6 py-4 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fullscreen.label}</p>
              <p className="truncate text-xs text-white/60">
                {fullscreen.path}
              </p>
              {isImageArtifact(fullscreen) ? (
                <p className="mt-0.5 text-xs text-white/50">
                  {zoomed
                    ? "Klik gambar untuk memperkecil"
                    : "Klik gambar untuk zoom"}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={closeFullscreen}
              aria-label="Keluar mode penuh"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
              Keluar mode penuh
            </button>
          </div>

          <div
            className="flex flex-1 overflow-auto p-4 md:p-8"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeFullscreen();
            }}
          >
            {isVideoArtifact(fullscreen) ? (
              <video
                src={fileUrl(fullscreen.path)}
                controls
                autoPlay
                className="m-auto max-h-[calc(100vh-9rem)] max-w-full rounded-lg"
              />
            ) : isGlbArtifact(fullscreen) ? (
              <div className="m-auto w-full max-w-[1200px] overflow-hidden rounded-xl border border-line bg-surface">
                <ModelViewer
                  url={fileUrl(fullscreen.path)}
                  heightClass="h-[calc(100vh-10rem)] max-h-[820px] min-h-[320px]"
                />
              </div>
            ) : isImageArtifact(fullscreen) ? (
              <div className="m-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fileUrl(fullscreen.path)}
                  alt={fullscreen.label}
                  onClick={() => setZoomed((value) => !value)}
                  title={zoomed ? "Klik untuk memperkecil" : "Klik untuk zoom"}
                  className={
                    zoomed
                      ? "max-w-none cursor-zoom-out"
                      : "max-h-[calc(100vh-9rem)] max-w-full cursor-zoom-in object-contain"
                  }
                  style={
                    zoomed
                      ? { width: "min(2200px, 180vw)", height: "auto" }
                      : undefined
                  }
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
