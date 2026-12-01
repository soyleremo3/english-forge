import Link from "next/link";
import { tr } from "@/i18n/tr";

const t = tr.ielts.speaking;

const ITEMS = [
  { href: "/ielts/speaking/part1", key: "speaking_part1" },
  { href: "/ielts/speaking/part2", key: "speaking_part2" },
  { href: "/ielts/speaking/part3", key: "speaking_part3" },
  { href: "/ielts/speaking/432", key: "speaking_432" },
] as const;

// IELTS Speaking seçimi (SPEC 9.2, 9.3): Part 1, 2, 3 ve 4/3/2. Bugün'deki "Konuşma" görevi buraya gelir.
export default function SpeakingHubPage() {
  return (
    <section className="space-y-4">
      <Link href="/ielts" className="text-sm text-accent hover:underline">
        ← {t.back}
      </Link>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {ITEMS.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover">
              <span className="block font-medium">{t.parts[i.key].title}</span>
              <span className="block text-sm text-muted">{t.parts[i.key].hint}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{t.micNote}</p>
    </section>
  );
}
