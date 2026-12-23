import type { EventRow } from "@/lib/queries";
import { formatDate } from "@/lib/format";

const DOT_STYLES: Record<string, string> = {
  info: "bg-info",
  warn: "bg-warn",
  error: "bg-danger",
  success: "bg-success",
};

export default function EventList({ events }: { events: EventRow[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted">Belum ada aktivitas.</p>;
  }

  return (
    <ol className="space-y-4">
      {events.map((event) => (
        <li key={event.id} className="flex gap-3">
          <span
            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT_STYLES[event.level] ?? DOT_STYLES.info}`}
          />
          <div className="min-w-0">
            <p className="break-words text-sm">{event.message}</p>
            <p className="mt-0.5 break-words text-xs text-muted">
              {event.stage ? `${event.stage} · ` : ""}
              {formatDate(event.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
