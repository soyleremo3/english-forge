import Link from "next/link";
import { tr } from "@/i18n/tr";

const t = tr.studyHub;

const WORD_ITEMS = [
  { href: "/study/review", ...t.items.review },
  { href: "/study/new", ...t.items.new },
  { href: "/study/daily-test", ...t.items.dailyTest },
  { href: "/sentences", ...t.items.sentences },
] as const;

const WRITING_ITEMS = [
  { href: "/journal", ...t.items.journal },
  { href: "/errors", ...t.items.errors },
] as const;

// IELTS (SPEC 9.1): alt menüde ayrı sekme yok; buradan ve Ben'deki sayaçtan açılır.
const IELTS_ITEMS = [
  { href: "/ielts", ...t.items.ieltsHome },
  { href: "/ielts/write/task1", ...t.items.ieltsTask1 },
  { href: "/ielts/write/task2", ...t.items.ieltsTask2 },
  { href: "/ielts/speaking", ...t.items.ieltsSpeaking },
  { href: "/ielts/reading", ...t.items.ieltsReading },
  { href: "/ielts/listening", ...t.items.ieltsListening },
] as const;

// AP sınavları (docs/AP_SPEC.md 3): alt menüde ayrı sekme yok; buradan ve Bugün'deki AP görevinden açılır.
const AP_ITEMS = [
  { href: "/ap", ...t.items.apHome },
  { href: "/ap/cards", ...t.items.apCards },
  { href: "/ap/practice", ...t.items.apPractice },
  { href: "/ap/mistakes", ...t.items.apMistakes },
  { href: "/ap/resources", ...t.items.apResources },
] as const;

// Almanca (docs/DE_SPEC.md 14): alt menüde ayrı sekme yok; buradan ve Bugün'deki Almanca görevinden açılır.
const GERMAN_ITEMS = [
  { href: "/german", ...t.items.deHome },
  { href: "/german/learn", ...t.items.deLearn },
  { href: "/german/review", ...t.items.deReview },
  { href: "/german/practice?kind=article", ...t.items.dePractice },
] as const;

// Yöntemler (SPEC 10): nasıl çalışılacağı; Çalış sayfasının sonunda.
const GUIDE_ITEMS = [{ href: "/methods", ...t.items.methods }] as const;

function Group({ title, items }: { title: string; items: readonly { href: string; title: string; hint: string }[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover">
              <span className="block font-medium">{item.title}</span>
              <span className="block text-sm text-muted">{item.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Çalış menüsü: kelime çalışması, yazma (günlük yazı, hata defteri) ve IELTS bölümlerine bağlantılar.
export default function StudyPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      <Group title={t.words} items={WORD_ITEMS} />
      <Group title={t.writing} items={WRITING_ITEMS} />
      <Group title={t.ielts} items={IELTS_ITEMS} />
      <Group title={t.ap} items={AP_ITEMS} />
      <Group title={t.german} items={GERMAN_ITEMS} />
      <Group title={t.guide} items={GUIDE_ITEMS} />
    </section>
  );
}
