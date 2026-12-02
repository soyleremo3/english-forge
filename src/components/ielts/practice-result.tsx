import Link from "next/link";
import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";
import {
  listeningCorrectLabels,
  listeningQuestions,
  PARAGRAPH_LETTERS,
  type PracticeQuestion,
  ROMAN,
  readingCorrectLabels,
  readingQuestions,
} from "@/lib/ielts/practice";
import type { PracticeAttempt } from "@/lib/ielts/practice-server";
import { PracticeLabel } from "./practice-session";

const t = tr.ielts.practice;

function answerLabel(q: PracticeQuestion, answer: string, headingOptions: readonly string[]): string {
  if (answer === "") return t.result.empty;
  if (q.kind === "tfng") return t.tfng[answer as keyof typeof t.tfng] ?? answer;
  if (q.kind === "heading") {
    const i = Number(answer);
    return Number.isInteger(i) && headingOptions[i] ? `${ROMAN[i]} ${headingOptions[i]}` : answer;
  }
  if (q.kind === "mcq") {
    const i = Number(answer);
    return Number.isInteger(i) && q.options[i] ? `${"ABC"[i]} ${q.options[i]}` : answer;
  }
  return answer;
}

function questionText(q: PracticeQuestion): string {
  return q.kind === "heading" ? t.headingFor(q.paragraph) : q.text;
}

/** Reading/Listening sonucu (SPEC 9.4): puan, soru başına cevabın ve doğrusu, metin (Listening'de artık görünür). */
export function PracticeResultView({ attempt }: { attempt: PracticeAttempt }) {
  const { prompt, result } = attempt;
  const isReading = prompt.task === "reading";
  const questions = prompt.task === "reading" ? readingQuestions(prompt.set) : listeningQuestions(prompt.set);
  const correct = prompt.task === "reading" ? readingCorrectLabels(prompt.set) : listeningCorrectLabels(prompt.set);
  const headingOptions = prompt.task === "reading" ? prompt.set.headings.options : [];

  return (
    <div className="space-y-5">
      <PracticeLabel />
      <TappableText as="h2" context="ielts" className="text-xl font-semibold">
        {prompt.set.title}
      </TappableText>

      {result ? (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="practice-result">
          <p className="text-3xl font-semibold tabular-nums" data-testid="practice-score">
            {t.result.score(result.correct, result.total)}
          </p>
          <p className="text-xs text-muted">{t.result.noBand}</p>
          <ol className="space-y-2">
            {questions.map((q, i) => {
              const ok = result.results[i] === true;
              return (
                <li
                  key={q.n}
                  className={`space-y-1 rounded-xl border p-3 ${ok ? "border-success/40 bg-success/5" : "border-danger/40 bg-danger/5"}`}
                  data-testid={`result-${q.n}`}
                  data-correct={ok ? "1" : "0"}
                >
                  <TappableText as="p" context="ielts">
                    <span className="font-semibold tabular-nums">{q.n}. </span>
                    {questionText(q)}
                  </TappableText>
                  <p className="text-sm">
                    <span className="text-muted">{t.result.your}: </span>
                    <TappableText context="ielts" className={ok ? "text-success" : "text-danger"}>
                      {answerLabel(q, result.answers[i] ?? "", headingOptions)}
                    </TappableText>
                  </p>
                  {!ok && (
                    <p className="text-sm">
                      <span className="text-muted">{t.result.correct}: </span>
                      <TappableText context="ielts" className="font-medium">
                        {correct[i]}
                      </TappableText>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ) : (
        <p className="text-muted">{tr.ielts.history.noScore}</p>
      )}

      {result && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted">{isReading ? t.passage : t.result.script}</h2>
          <TappableText as="article" context="ielts" className="space-y-2 rounded-2xl border border-border bg-surface p-4 leading-relaxed" data-testid="script">
            {prompt.task === "reading"
              ? prompt.set.paragraphs.map((p, i) => (
                  <p key={PARAGRAPH_LETTERS[i]}>
                    <span className="mr-2 font-semibold">{PARAGRAPH_LETTERS[i]}</span>
                    {p}
                  </p>
                ))
              : prompt.set.lines.map((l, i) => (
                  <p key={`${i}-${l.speaker}`}>
                    <span className="font-semibold">{l.speaker}: </span>
                    {l.text}
                  </p>
                ))}
          </TappableText>
        </section>
      )}

      <Link
        href={isReading ? "/ielts/reading" : "/ielts/listening"}
        className="block min-h-12 content-center rounded-xl border border-border bg-surface px-4 text-center font-medium hover:bg-surface-hover"
      >
        {t.result.again}
      </Link>
    </div>
  );
}
