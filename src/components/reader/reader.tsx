"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addReadingMinuteAction,
  lookupWordAction,
  saveProgressAction,
  saveReaderSettingsAction,
} from "@/app/(app)/read/[id]/actions";
import { BADGE_CHECK_EVENT } from "@/components/badges/badge-check";
import { useReadingTimer } from "@/hooks/use-reading-timer";
import { tr } from "@/i18n/tr";
import { type BookFileRef, getBookFile } from "@/lib/books/book-file";
import type { BookProgress } from "@/lib/books/books";
import { SETTINGS_LIMITS } from "@/lib/settings";
import { READING_TASK_MINUTES } from "@/lib/today/tasks";
import { EpubView } from "./epub-view";
import { PdfView } from "./pdf-view";
import { SummaryPanel } from "./summary-panel";
import type { TapResult } from "./tap";
import type { ReaderLocation, ReaderTheme, ViewHandle, ViewProps } from "./types";
import { type SheetState, WordSheet } from "./word-sheet";

const t = tr.reader;
const FONT_STEP = 10;
const SAVE_DELAY_MS = 2000;
const toolButton =
  "min-h-12 min-w-11 shrink-0 rounded-xl border border-border bg-surface px-2.5 text-sm font-medium hover:bg-surface-hover disabled:opacity-50";

export type ReaderProps = {
  book: BookFileRef & { title: string; progress: BookProgress | null };
  fontSize: number;
  theme: ReaderTheme;
  accent: string;
  minutesToday: number;
};

type FileState = { status: "loading" } | { status: "ready"; file: File } | { status: "error"; text: string };

export function Reader({ book, fontSize: initialFont, theme: initialTheme, accent, minutesToday: initialMinutes }: ReaderProps) {
  const viewRef = useRef<ViewHandle>(null);
  const [fileState, setFileState] = useState<FileState>({ status: "loading" });
  const [fontSize, setFontSize] = useState(initialFont);
  const [theme, setTheme] = useState<ReaderTheme>(initialTheme);
  const [location, setLocation] = useState<ReaderLocation | null>(book.progress);
  const [minutes, setMinutes] = useState(initialMinutes);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [summary, setSummary] = useState<{ chapter: string; offered: boolean } | null>(null);
  const [finished, setFinished] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const settingsTimer = useRef<number | null>(null);
  const lookupSeq = useRef(0);

  useEffect(() => {
    let alive = true;
    void getBookFile(book).then((res) => {
      if (!alive) return;
      if (res.ok) setFileState({ status: "ready", file: res.file });
      else setFileState({ status: "error", text: res.error === "other_device" ? t.otherDevice : t.downloadFailed });
    });
    return () => {
      alive = false;
    };
    // Kitap dosyası bir kez yüklenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  const interact = useReadingTimer(
    useCallback(async () => {
      const res = await addReadingMinuteAction(book.id);
      if (res) setMinutes(res.minutesToday);
    }, [book.id]),
  );

  const onRelocate = useCallback(
    (loc: ReaderLocation) => {
      setLocation(loc);
      interact();
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        const progress: BookProgress = { fraction: loc.fraction, cfi: loc.cfi, page: loc.page, label: loc.label };
        void saveProgressAction(book.id, progress).then((res) => {
          if (res?.finishedNow) {
            setFinished(true);
            window.dispatchEvent(new Event(BADGE_CHECK_EVENT));
          }
        });
      }, SAVE_DELAY_MS);
    },
    [book.id, interact],
  );

  const onTap = useCallback(
    async (tap: TapResult) => {
      const seq = ++lookupSeq.current;
      setSheet({ word: tap.word, sentence: tap.sentence, result: null });
      const result = await lookupWordAction({ word: tap.word, sentence: tap.sentence });
      if (seq === lookupSeq.current) setSheet({ word: tap.word, sentence: tap.sentence, result });
    },
    [],
  );

  const onChapterEnd = useCallback((chapter: string) => {
    if (chapter.trim()) setSummary((s) => s ?? { chapter, offered: true });
  }, []);

  const onError = useCallback(() => setFileState({ status: "error", text: t.openFailed }), []);

  const saveReaderSettings = (next: { reader_font_size: number; reader_theme: ReaderTheme }) => {
    if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(() => void saveReaderSettingsAction(next), 800);
  };

  const changeFont = (delta: number) => {
    const { min, max } = SETTINGS_LIMITS.reader_font_size;
    const next = Math.max(min, Math.min(max, fontSize + delta));
    setFontSize(next);
    interact();
    saveReaderSettings({ reader_font_size: next, reader_theme: theme });
  };

  const toggleTheme = () => {
    const next: ReaderTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    interact();
    saveReaderSettings({ reader_font_size: fontSize, reader_theme: next });
  };

  const turn = useCallback(
    (dir: "next" | "prev") => {
      interact();
      if (dir === "next") viewRef.current?.next();
      else viewRef.current?.prev();
    },
    [interact],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "ArrowRight") turn("next");
      else if (e.key === "ArrowLeft") turn("prev");
      else interact();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, interact]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const pct = Math.floor((location?.fraction ?? 0) * 100);
  const ready = fileState.status === "ready";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Link href="/library" className="text-sm text-accent hover:underline">
          ← {t.back}
        </Link>
        <span className="text-sm tabular-nums text-muted" data-testid="reading-minutes">
          {t.minutesToday(Math.min(minutes, READING_TASK_MINUTES), READING_TASK_MINUTES)}
        </span>
      </div>
      <h1 lang="en" className="truncate text-lg font-semibold">
        {book.title}
      </h1>

      <div className="relative h-[calc(100dvh-19rem)] min-h-80 overflow-hidden rounded-2xl border border-border md:h-[calc(100dvh-14rem)]">
        {fileState.status === "loading" && <p className="p-4 text-muted">{t.loading}</p>}
        {fileState.status === "error" && (
          <p role="alert" className="p-4 text-danger">
            {fileState.text}
          </p>
        )}
        {fileState.status === "ready" && (
          <BookView
            viewRef={viewRef}
            format={book.format}
            file={fileState.file}
            initial={book.progress}
            fontSize={fontSize}
            theme={theme}
            onRelocate={onRelocate}
            onTap={onTap}
            onInteract={interact}
            onChapterEnd={onChapterEnd}
            onError={onError}
          />
        )}
        {ready && book.format === "epub" && (
          <>
            {/* Tek elle kullanım: kenarlara dokununca sayfa çevrilir. */}
            <button
              type="button"
              aria-label={t.prev}
              onClick={() => turn("prev")}
              className="absolute inset-y-0 left-0 z-10 w-[12%] opacity-0 focus-visible:opacity-100"
            />
            <button
              type="button"
              aria-label={t.next}
              onClick={() => turn("next")}
              className="absolute inset-y-0 right-0 z-10 w-[12%] opacity-0 focus-visible:opacity-100"
            />
          </>
        )}
      </div>

      <div role="toolbar" aria-label={t.toolbar} className="flex items-center justify-between gap-1.5">
        <button type="button" className={toolButton} onClick={() => turn("prev")} disabled={!ready} aria-label={t.prev}>
          ←
        </button>
        <div className="flex items-center gap-1.5">
          <button type="button" className={toolButton} onClick={() => changeFont(-FONT_STEP)} aria-label={t.fontSmaller}>
            A−
          </button>
          <span className="sr-only" aria-live="polite">
            {t.fontSize(fontSize)}
          </span>
          <button type="button" className={toolButton} onClick={() => changeFont(FONT_STEP)} aria-label={t.fontLarger}>
            A+
          </button>
          <button
            type="button"
            className={toolButton}
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={theme === "dark" ? t.themeLight : t.themeDark}
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <button
            type="button"
            className={toolButton}
            disabled={!ready}
            onClick={() => setSummary({ chapter: viewRef.current?.chapterText() ?? "", offered: false })}
          >
            {t.summarize}
          </button>
        </div>
        <button type="button" className={toolButton} onClick={() => turn("next")} disabled={!ready} aria-label={t.next}>
          →
        </button>
      </div>
      <p className="text-center text-xs tabular-nums text-muted" data-testid="reading-progress">
        {location?.page && location.pageCount ? t.page(location.page, location.pageCount) : t.progress(pct)}
        {location?.label ? ` · ${location.label}` : ""}
      </p>
      {finished && (
        <p role="status" className="rounded-xl bg-success/15 p-3 text-center text-success">
          {t.finished}
        </p>
      )}

      {summary?.offered && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
          <span>{t.summary.chapterEnd}</span>
          <span className="flex gap-2">
            <button
              type="button"
              className={toolButton}
              onClick={() => setSummary((s) => (s ? { ...s, offered: false } : s))}
            >
              {t.summarize}
            </button>
            <button type="button" className={toolButton} onClick={() => setSummary(null)}>
              {t.summary.later}
            </button>
          </span>
        </div>
      )}
      {summary && !summary.offered && <SummaryPanel chapter={summary.chapter} onClose={() => setSummary(null)} />}
      {sheet && <WordSheet key={`${sheet.word}:${sheet.sentence}`} state={sheet} accent={accent} onClose={closeSheet} />}
    </div>
  );
}

function BookView({
  viewRef,
  format,
  ...props
}: ViewProps & { viewRef: React.Ref<ViewHandle>; format: BookFileRef["format"] }) {
  return format === "pdf" ? <PdfView ref={viewRef} {...props} /> : <EpubView ref={viewRef} {...props} />;
}
