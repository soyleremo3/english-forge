import Link from "next/link";
import { Suspense } from "react";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadLessonProgress } from "@/lib/de/de-server";
import { DE_LESSONS } from "@/lib/de/grammar";

const t = tr.german.grammar;

// Dilbilgisi dersleri listesi (docs/DE_SPEC.md 15): öneri sırası, seviye, en iyi puan.
async function LessonList() {
  const { supabase, userId } = await requireUser();
  const progress = await loadLessonProgress(supabase, userId);
  return (
    <ol className="space-y-2" data-testid="de-lessons">
      {DE_LESSONS.map((lesson, i) => {
        const p = progress.get(lesson.id);
        return (
          <li key={lesson.id}>
            <Link
              href={`/german/grammar/${lesson.id}`}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover"
              data-testid={`de-lesson-${lesson.id}`}
            >
              <span className="w-6 shrink-0 text-right text-sm text-muted tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{lesson.title}</span>
                <span className={`block text-sm ${p?.completed ? "text-success" : "text-muted"}`}>
                  {t.level(lesson.level)} · {p?.completed ? t.done(p.bestScore) : t.notDone}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export default function GermanGrammarPage() {
  return (
    <section className="space-y-4">
      <Link href="/german" className="text-sm text-accent">
        ← {tr.german.backHome}
      </Link>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <LessonList />
      </Suspense>
      <p className="text-xs text-muted">{t.sourceNote}</p>
    </section>
  );
}
