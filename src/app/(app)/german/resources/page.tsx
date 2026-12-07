import Link from "next/link";
import { tr } from "@/i18n/tr";

const t = tr.german.resources;

// Kaynaklar (docs/DE_SPEC.md 17): yalnızca DE_SOURCES.md'de doğrulanmış adresler. Doğrulanmayanlar gösterilmez.
const RESOURCES = [
  { key: "nicos", url: "https://learngerman.dw.com/en/nicos-weg/c-36519789", official: true, checked: "2026-12-07" },
  { key: "dwLearn", url: "https://learngerman.dw.com/en/learn-german/s-9528", official: true, checked: "2026-12-07" },
  { key: "wiktionary", url: "https://en.wiktionary.org/wiki/Wiktionary:Main_Page", official: false, checked: "2026-12-07" },
] as const;

export default function GermanResourcesPage() {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent">
        ← {tr.german.backHome}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <ul className="space-y-2" data-testid="de-resources">
        {RESOURCES.map((r) => (
          <li key={r.key} className="space-y-1 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">
                {t.items[r.key].name}
              </a>
              <span className="rounded-full bg-surface-hover px-2 py-0.5 text-xs">{r.official ? t.official : t.helper}</span>
              <span className="sr-only">{t.opens}</span>
            </div>
            <p className="text-sm">{t.items[r.key].desc}</p>
            <p className="text-xs text-muted">{t.checked(r.checked)}</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{t.hiddenNote}</p>
    </section>
  );
}
