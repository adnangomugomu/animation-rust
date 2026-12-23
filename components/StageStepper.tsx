import Link from "next/link";
import type { StageRow } from "@/lib/queries";
import { STAGE_BY_SLUG, STATUS_LABEL } from "@/lib/stages";

const CIRCLE_STYLES: Record<string, string> = {
  idle: "bg-elevated text-muted border border-line",
  queued: "bg-info-soft text-info border border-transparent",
  running: "bg-warn-soft text-warn border border-transparent",
  done: "bg-success-soft text-success border border-transparent",
  failed: "bg-danger-soft text-danger border border-transparent",
  stale: "bg-warn-soft text-warn border border-transparent",
};

export default function StageStepper({
  stages,
  slug,
  activeStage,
}: {
  stages: StageRow[];
  slug: string;
  activeStage: string;
}) {
  return (
    <nav
      aria-label="Tahapan pipeline"
      className="grid gap-3 md:grid-cols-3 xl:grid-cols-6"
    >
      {stages.map((stage) => {
        const definition = STAGE_BY_SLUG[stage.stage];
        const isActive = stage.stage === activeStage;
        return (
          <Link
            key={stage.stage}
            href={`/projects/${slug}?stage=${stage.stage}`}
            scroll={false}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-xl border p-3 transition-colors ${
              isActive
                ? "border-brand bg-surface ring-1 ring-brand/30"
                : "border-line bg-surface hover:border-brand"
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${CIRCLE_STYLES[stage.status] ?? CIRCLE_STYLES.idle}`}
              >
                {definition?.order ?? stage.order_index}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {definition?.title ?? stage.stage}
                </p>
                <p className="truncate text-xs text-muted">
                  {STATUS_LABEL[stage.status] ?? stage.status}
                </p>
              </div>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}
