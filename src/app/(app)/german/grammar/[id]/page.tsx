import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LessonPractice } from "@/components/de/lesson-practice";
import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { loadLessonProgress } from "@/lib/de/de-server";
import { type DeLesson, lessonById, wiktionaryUrl } from "@/lib/de/grammar";

const t = tr.german.grammar;
const NICOS_URL = "https://learngerman.dw.com/en/nicos-weg/c-36519789";

type Props = { params: Promise<{ id: string }> };

// Dilbilgisi dersi (docs/DE_SPEC.md 15): kural, tablo, örnekler, alıştırma ve kaynak bağlantıları.
export default function GermanLessonPage({ params }: Props) {
  return (
    <section className="space-y-6">
      <Link href="/german/grammar" className="text-sm text-accent">
        ← {t.back}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <LessonLoader params={params} />
      </Suspense>
    </section>
  );
}

async function LessonLoader({ params }: Props) {
  const { id } = await params;
  const lesson = lessonById(id);
  if (!lesson) notFound();
  const { supabase, userId } = await requireUser();
  const best = (await loadLessonProgress(supabase, userId)).get(lesson.id)?.bestScore ?? null;
  return <LessonView lesson={lesson} best={best} />;
}

function LessonView({ lesson, best }: { lesson: DeLesson; best: number | null }) {
  return (
    <>
      <div className="space-y-1">
        <p className="text-sm text-muted">{t.level(lesson.level)}</p>
        <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.explainTitle}</h2>
        {lesson.explain.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>

      {lesson.table && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t.tableTitle}</h2>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm" data-testid="de-lesson-table">
              <thead className="bg-surface text-left">
                <tr>
                  {lesson.table.head.map((h, i) => (
                    <th key={i} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lesson.table.rows.map((row, r) => (
                  <tr key={r} className="border-t border-border">
                    {row.map((cell, c) =>
                      typeof cell === "string" ? (
                        <td key={c} className="px-3 py-2 text-muted">
                          {cell}
                        </td>
                      ) : (
                        <td key={c} className="px-3 py-2 font-medium">
                          <TappableText context="german" lang="de">
                            {cell.t}
                          </TappableText>
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.examplesTitle}</h2>
        <ul className="space-y-2" data-testid="de-lesson-examples">
          {lesson.examples.map((ex) => (
            <li key={ex.de} className="rounded-xl border border-border bg-surface p-3">
              <TappableText as="p" context="german" lang="de" className="font-medium">
                {ex.de}
              </TappableText>
              <p className="text-sm text-muted" lang="tr">
                {ex.tr}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2" data-testid="de-lesson-practice">
        <h2 className="text-lg font-semibold">{t.practiceTitle}</h2>
        <LessonPractice lessonId={lesson.id} total={lesson.exercises.length} best={best} />
      </section>

      <section className="space-y-1 text-sm">
        <h2 className="text-lg font-semibold">{t.sourceTitle}</h2>
        <ul className="space-y-1">
          {lesson.wikt.map((lemma) => (
            <li key={lemma}>
              <a href={wiktionaryUrl(lemma)} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                {t.wiktionary(lemma)}
              </a>
            </li>
          ))}
          {lesson.source_ids.includes("DW-NICOS") && (
            <li>
              <a href={NICOS_URL} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                {t.nicos}
              </a>
            </li>
          )}
        </ul>
        <p className="text-xs text-muted">{t.sourceNote}</p>
      </section>
    </>
  );
}
