import { STATUS_LABEL, type StageStatus } from "@/lib/stages";

const STAGE_STYLES: Record<StageStatus, string> = {
  idle: "bg-elevated text-muted border-line",
  queued: "bg-info-soft text-info border-transparent",
  running: "bg-warn-soft text-warn border-transparent",
  done: "bg-success-soft text-success border-transparent",
  failed: "bg-danger-soft text-danger border-transparent",
  stale: "bg-warn-soft text-warn border-transparent",
};

export function StageStatusBadge({ status }: { status: StageStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${STAGE_STYLES[status] ?? STAGE_STYLES.idle}`}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

const PROJECT_LABEL: Record<string, string> = {
  draft: "Draf",
  active: "Aktif",
  done: "Selesai",
  archived: "Diarsipkan",
};

const PROJECT_STYLES: Record<string, string> = {
  draft: "bg-elevated text-muted border-line",
  active: "bg-brand-soft text-brand border-transparent",
  done: "bg-success-soft text-success border-transparent",
  archived: "bg-elevated text-muted border-line",
};

export function ProjectStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${PROJECT_STYLES[status] ?? PROJECT_STYLES.draft}`}
    >
      {PROJECT_LABEL[status] ?? status}
    </span>
  );
}
