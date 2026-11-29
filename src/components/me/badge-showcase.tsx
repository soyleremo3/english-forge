import { tr } from "@/i18n/tr";
import { BADGES, type BadgeGroup } from "@/lib/gamification";
import type { EarnedBadge } from "@/lib/gamification-server";
import { formatIsoDate, getStudyDate } from "@/lib/time";

const T = tr.badges;
const GROUPS: BadgeGroup[] = ["streak", "words", "ngsl", "other"];
const ICONS: Record<BadgeGroup, string> = { streak: "🔥", words: "📚", ngsl: "🧭", other: "⭐" };

/** Rozet vitrini (SPEC 6): kazanılanlar renkli ve tarihli, kazanılmayanlar soluk ve koşuluyla. */
export function BadgeShowcase({ earned }: { earned: EarnedBadge[] }) {
  const byKey = new Map(earned.map((b) => [b.key, b]));
  const count = BADGES.filter((b) => byKey.has(b.key)).length;
  return (
    <section aria-labelledby="badges-title" className="space-y-4 rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="badges-title" className="text-lg font-semibold">
          {T.title}
        </h2>
        <span className="text-sm text-muted tabular-nums">{T.earnedCount(count, BADGES.length)}</span>
      </div>
      {GROUPS.map((group) => (
        <div key={group}>
          <h3 className="mb-2 text-sm font-semibold text-muted">{T.groups[group]}</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {BADGES.filter((b) => b.group === group).map((b) => {
              const got = byKey.get(b.key);
              return (
                <li
                  key={b.key}
                  data-badge={b.key}
                  data-earned={got ? "true" : "false"}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${
                    got ? "border-accent/40 bg-accent-soft" : "border-dashed border-border opacity-60"
                  }`}
                >
                  <span aria-hidden="true" className={`text-2xl ${got ? "" : "grayscale"}`}>
                    {ICONS[group]}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{T.names[b.key]}</span>
                    <span className="block text-xs text-muted">
                      {got ? T.earnedOn(formatIsoDate(getStudyDate(new Date(got.earnedAt)), "short")) : T.hints[b.key]}
                    </span>
                    {!got && <span className="sr-only">{T.locked}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
