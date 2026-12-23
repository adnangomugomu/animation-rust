"use client";

import { useState } from "react";
import { exportAnimationVideoAction } from "@/lib/actions";
import StageIcon from "./StageIcon";

export default function ExportVideoButton({
  slug,
  animationId,
  hasVideo,
}: {
  slug: string;
  animationId: number;
  hasVideo: boolean;
}) {
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport() {
    if (exporting || !hasVideo) return;
    setExporting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animationId));
      const result = await exportAnimationVideoAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const link = document.createElement("a");
      link.href = result.url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setExported(true);
      window.setTimeout(() => setExported(false), 2500);
    } catch {
      setError("Gagal mengekspor video.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="contents">
      <button
        type="button"
        onClick={handleExport}
        disabled={exporting || !hasVideo}
        title={hasVideo ? undefined : "Belum ada video hasil render."}
        className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-60"
      >
        <StageIcon icon="lucide:download" className="h-4 w-4 shrink-0" />
        {exporting
          ? "Mengekspor..."
          : exported
            ? "Video diekspor"
            : "Export video"}
      </button>
      {error ? (
        <p
          role="alert"
          className="basis-full rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
