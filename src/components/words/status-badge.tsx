import { tr } from "@/i18n/tr";

const STATUS_STYLE: Record<string, string> = {
  new: "bg-surface-hover text-muted",
  learning: "bg-warning/15 text-warning",
  review: "bg-accent-soft text-accent",
  mature: "bg-success/15 text-success",
  known: "bg-success/10 text-success",
  suspended: "bg-danger/10 text-danger",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[status] ?? ""}`}>
      {tr.words.status[status as keyof typeof tr.words.status] ?? status}
    </span>
  );
}
