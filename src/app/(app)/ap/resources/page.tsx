import Link from "next/link";
import { tr } from "@/i18n/tr";
import { loadApContent } from "@/lib/ap/content";
import { AP_CSA_RESOURCES } from "@/lib/ap/resources";
import { formatIsoDate } from "@/lib/time";

const t = tr.ap.resources;

// AP kaynakları (docs/AP_SPEC.md 11, docs/AP_SOURCES.md): resmi ve yardımcı bağlantılar, etiketleriyle.
export default function ApResourcesPage() {
  const { course } = loadApContent();
  const groups = [
    { kind: "official" as const, label: t.official },
    { kind: "auxiliary" as const, label: t.auxiliary },
  ];
  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <Link href="/ap" className="text-sm text-accent">
          ← {tr.ap.back}
        </Link>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-sm text-muted">{t.intro}</p>
      </div>
      {groups.map((g) => (
        <section key={g.kind} className="space-y-2">
          <h2 className="text-lg font-semibold">{g.label}</h2>
          <ul className="space-y-2">
            {AP_CSA_RESOURCES.filter((r) => r.kind === g.kind).map((r) => (
              <li key={r.sourceId} className="min-w-0 rounded-xl border border-border bg-surface p-4" data-testid="ap-resource">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${g.kind === "official" ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}
                  >
                    {g.label}
                  </span>
                  <span className="text-xs text-muted">{r.sourceId}</span>
                </div>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-words font-medium text-accent underline">
                  {r.title}
                </a>
                {r.note && <p className="mt-1 text-xs text-muted">{t[r.note]}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-muted" data-testid="ap-last-verified">
        {tr.ap.lastVerified(formatIsoDate(course.last_verified))}
      </p>
    </section>
  );
}
