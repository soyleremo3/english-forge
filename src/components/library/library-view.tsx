"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  completeUploadAction,
  createBookAction,
  deleteBookAction,
  importGutenbergAction,
} from "@/app/(app)/library/actions";
import { computeAndSaveCoverage } from "@/components/library/coverage";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { extractMeta, getBookFile } from "@/lib/books/book-file";
import { BOOKS_BUCKET, checkUpload, formatMegabytes, MIME_TYPES, titleFromFileName } from "@/lib/books/books";
import type { Book } from "@/lib/books/books-server";
import { parseGutenbergId } from "@/lib/books/gutenberg";
import { deleteLocalFiles, localBookIds, saveLocalFile } from "@/lib/books/local-books";
import type { BookSuggestion } from "@/lib/books/suggestions";
import { coveragePercent, SUITABLE_COVERAGE } from "@/lib/reading/coverage";
import { createClient } from "@/lib/supabase/client";

const t = tr.library;
const inputClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
const primaryButton = "min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60";
const secondaryButton =
  "min-h-11 rounded-xl border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-hover disabled:opacity-60";

type Message = { ok: boolean; text: string } | null;

export function LibraryView({
  books,
  usedBytes,
  quotaBytes,
  suggestions,
}: {
  books: Book[];
  usedBytes: number;
  quotaBytes: number;
  suggestions: BookSuggestion[];
}) {
  const [onDevice, setOnDevice] = useState<Set<string> | null>(null);
  useEffect(() => {
    let alive = true;
    void localBookIds().then((ids) => alive && setOnDevice(ids));
    return () => {
      alive = false;
    };
  }, [books]);

  const inLibrary = new Set(books.flatMap((b) => (b.gutenbergId ? [b.gutenbergId] : [])));
  const usedPct = Math.min(100, Math.round((usedBytes / quotaBytes) * 100));

  return (
    <div className="space-y-6">
      <section aria-labelledby="storage-title" className="space-y-1.5 rounded-2xl border border-border bg-surface p-4">
        <h2 id="storage-title" className="text-sm font-medium">
          {t.storageLabel}
        </h2>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-hover"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={usedPct}
          aria-label={t.storageLabel}
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${usedPct}%` }} />
        </div>
        <p className="text-sm tabular-nums" data-testid="storage-usage">
          {t.storage(formatMegabytes(usedBytes), formatMegabytes(quotaBytes))}
        </p>
        <p className="text-xs text-muted">{t.storageHint}</p>
      </section>

      <BookList books={books} onDevice={onDevice} />
      <UploadForm />
      <GutenbergForm />
      <Suggestions suggestions={suggestions} inLibrary={inLibrary} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kitaplarım
// ---------------------------------------------------------------------------

function BookList({ books, onDevice }: { books: Book[]; onDevice: Set<string> | null }) {
  return (
    <section aria-labelledby="books-title" className="space-y-2">
      <h2 id="books-title" className="text-lg font-semibold">
        {t.books.title}
      </h2>
      <p className="text-xs text-muted">{t.coverageHint}</p>
      {books.length === 0 ? (
        <p className="text-muted">{t.books.empty}</p>
      ) : (
        <ul className="space-y-2" data-testid="book-list">
          {books.map((b) => (
            <BookItem key={b.id} book={b} hasFile={onDevice?.has(b.id) ?? null} />
          ))}
        </ul>
      )}
    </section>
  );
}

function BookItem({ book, hasFile }: { book: Book; hasFile: boolean | null }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();
  const [computing, setComputing] = useState(false);
  const pct = Math.floor((book.progress?.fraction ?? 0) * 100);
  const missingHere = book.localOnly && hasFile === false;

  const remove = () =>
    startTransition(async () => {
      const ok = await deleteBookAction(book.id);
      if (ok) {
        await deleteLocalFiles(book.id);
        router.refresh();
      } else setMessage({ ok: false, text: t.books.deleteFailed });
    });

  const recompute = async () => {
    setMessage(null);
    setComputing(true);
    const res = await getBookFile(book);
    const coverage = res.ok ? await computeAndSaveCoverage(book.id, res.file, book.format) : null;
    setComputing(false);
    if (coverage === null) setMessage({ ok: false, text: t.books.coverageFailed });
    else router.refresh();
  };

  return (
    <li className="space-y-2 rounded-xl border border-border bg-surface p-4" data-testid="book-item">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p lang="en" className="font-medium">
            {book.title}
          </p>
          {book.author && (
            <p lang="en" className="text-sm text-muted">
              {book.author}
            </p>
          )}
        </div>
        <span className="text-xs uppercase text-muted">{book.format}</span>
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted tabular-nums">
        <span>{book.finishedAt ? t.books.finished : t.books.progress(pct)}</span>
        <span>{t.books.minutes(book.minutesRead)}</span>
        {book.localOnly && <span>{missingHere ? t.books.otherDevice : t.books.localOnly}</span>}
      </p>
      <p className="text-sm" data-testid="book-coverage">
        {book.coverage === null ? (
          <span className="text-muted">{t.books.noCoverage}</span>
        ) : (
          <>
            {t.books.coverage(coveragePercent(book.coverage))}
            {book.coverage >= SUITABLE_COVERAGE && (
              <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">{t.books.suitable}</span>
            )}
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {!missingHere && (
          <Link href={`/read/${book.id}`} className={`${primaryButton} inline-flex items-center`}>
            {t.books.read}
          </Link>
        )}
        {!missingHere && (
          <button type="button" className={secondaryButton} onClick={recompute} disabled={computing}>
            {computing ? t.books.computing : book.coverage === null ? t.books.computeCoverage : t.books.recompute}
          </button>
        )}
        {confirming ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm">{t.books.confirmDelete}</span>
            <button type="button" className={`${secondaryButton} border-danger text-danger`} onClick={remove} disabled={pending}>
              {t.books.confirmYes}
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
              {t.books.cancel}
            </button>
          </span>
        ) : (
          <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>
            {t.books.delete}
          </button>
        )}
      </div>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Yükleme: kayıt → tarayıcıdan Storage'a → doğrulama. Hata olursa kayıt geri alınır.
// ---------------------------------------------------------------------------

function UploadForm() {
  const router = useRouter();
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const busy = status !== null;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = formRef.current;
    if (!form || busy) return;
    const data = new FormData(form);
    const file = data.get("file");
    const localOnly = data.get("localOnly") === "on";
    setMessage(null);
    if (!(file instanceof File) || (file.size === 0 && file.name === "")) {
      setMessage({ ok: false, text: t.upload.errors.noFile });
      return;
    }
    const check = checkUpload(file, localOnly);
    if (!check.ok) {
      setMessage({ ok: false, text: t.upload.errors[check.error] });
      return;
    }
    setStatus(t.upload.reading);
    const meta = await extractMeta(file, check.format);
    const created = await createBookAction({
      title: meta.title ?? titleFromFileName(file.name),
      author: meta.author,
      format: check.format,
      sizeBytes: file.size,
      localOnly,
    });
    if (!created.ok) {
      setStatus(null);
      setMessage({ ok: false, text: t.upload.errors.failed });
      return;
    }
    try {
      if (created.uploadPath) {
        setStatus(t.upload.uploading);
        const { error } = await createClient()
          .storage.from(BOOKS_BUCKET)
          .upload(created.uploadPath, file, { contentType: MIME_TYPES[check.format], upsert: true });
        if (error || !(await completeUploadAction(created.id))) throw new Error("upload");
      }
      // Yerel kopya: "yalnızca bu cihazda" kitabın tek kopyası; sunucu kitabında indirme önbelleği.
      await saveLocalFile(created.id, file.size, file).catch((err: unknown) => {
        if (localOnly) throw err;
      });
    } catch {
      await deleteBookAction(created.id);
      await deleteLocalFiles(created.id);
      setStatus(null);
      setMessage({ ok: false, text: t.upload.errors.failed });
      return;
    }
    setStatus(t.upload.coverage);
    await computeAndSaveCoverage(created.id, file, check.format);
    setStatus(null);
    form.reset();
    setMessage({ ok: true, text: t.upload.done });
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-lg font-semibold">{t.upload.title}</h2>
      <div className="space-y-1">
        <label htmlFor="book-file" className="block font-medium">
          {t.upload.file}
        </label>
        <input
          id="book-file"
          name="file"
          type="file"
          accept=".epub,.pdf,application/epub+zip,application/pdf"
          className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-accent-soft file:px-4 file:font-medium file:text-accent"
        />
        <p className="text-xs text-muted">{t.upload.hint}</p>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="localOnly" className="mt-1 size-5" />
        <span>
          <span className="block">{t.upload.localOnly}</span>
          <span className="block text-xs text-muted">{t.upload.localOnlyHint}</span>
        </span>
      </label>
      <button type="submit" className={`${primaryButton} w-full`} disabled={!hydrated || busy}>
        {status ?? t.upload.submit}
      </button>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Gutenberg içe aktarma ve öneriler
// ---------------------------------------------------------------------------

function useGutenbergImport() {
  const router = useRouter();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const run = async (id: number) => {
    setMessage(null);
    setBusyId(id);
    const res = await importGutenbergAction(id);
    if (!res.ok) {
      setBusyId(null);
      setMessage({ ok: false, text: t.gutenberg.errors[res.error] });
      return;
    }
    if (!res.existed) {
      // Kapsama (SPEC 8.1): dosya bir kez indirilir ve bu cihazda saklanır, okurken yeniden indirilmez.
      const file = await getBookFile({ id: res.id, format: "epub", sizeBytes: res.sizeBytes, localOnly: false, storagePath: res.storagePath });
      if (file.ok) await computeAndSaveCoverage(res.id, file.file, "epub");
    }
    setBusyId(null);
    setMessage({ ok: true, text: res.existed ? t.gutenberg.existed : t.gutenberg.done });
    router.refresh();
  };
  return { busyId, message, run };
}

function GutenbergForm() {
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const { busyId, message, run } = useGutenbergImport();
  const [invalid, setInvalid] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = formRef.current;
    if (!form) return;
    const id = parseGutenbergId(String(new FormData(form).get("gutenbergId") ?? ""));
    setInvalid(id === null);
    if (id === null) return;
    await run(id);
  };

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-lg font-semibold">{t.gutenberg.title}</h2>
      <div className="space-y-1">
        <label htmlFor="gutenberg-id" className="block font-medium">
          {t.gutenberg.label}
        </label>
        <input id="gutenberg-id" name="gutenbergId" inputMode="numeric" maxLength={80} className={inputClass} />
        <p className="text-xs text-muted">{t.gutenberg.hint}</p>
      </div>
      <button type="submit" className={`${primaryButton} w-full`} disabled={!hydrated || busyId !== null}>
        {busyId !== null ? t.gutenberg.importing : t.gutenberg.submit}
      </button>
      {invalid && (
        <p role="alert" className="text-sm text-danger">
          {t.gutenberg.errors.invalid}
        </p>
      )}
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

function Suggestions({ suggestions, inLibrary }: { suggestions: BookSuggestion[]; inLibrary: Set<number> }) {
  const { busyId, message, run } = useGutenbergImport();
  return (
    <section aria-labelledby="suggestions-title" className="space-y-2">
      <h2 id="suggestions-title" className="text-lg font-semibold">
        {t.suggestions.title}
      </h2>
      <p className="text-sm text-muted">{t.suggestions.intro}</p>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
      <ul className="space-y-2" data-testid="suggestions">
        {suggestions.map((s) => (
          <li key={s.gutenbergId} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
            <div className="min-w-0">
              <p lang="en" className="font-medium">
                {s.title}
              </p>
              <p className="text-sm text-muted">
                <span lang="en">{s.author}</span> · {t.suggestions.kinds[s.kind]} ·{" "}
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{s.cefr}</span>
              </p>
            </div>
            {inLibrary.has(s.gutenbergId) ? (
              <span className="shrink-0 text-sm text-success">{t.suggestions.inLibrary}</span>
            ) : (
              <button
                type="button"
                className={`${secondaryButton} shrink-0`}
                onClick={() => run(s.gutenbergId)}
                disabled={busyId !== null}
                aria-label={`${t.suggestions.import}: ${s.title}`}
              >
                {busyId === s.gutenbergId ? t.gutenberg.importing : t.suggestions.import}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
