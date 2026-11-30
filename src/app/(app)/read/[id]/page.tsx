import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ReaderClient } from "@/components/reader/reader-client";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getBook } from "@/lib/books/books-server";
import { readingMinutesToday } from "@/lib/reading/reading-server";
import { loadSettings } from "@/lib/study-days";

type Props = { params: Promise<{ id: string }> };

// Okuyucu (SPEC 8.1): kitap kaldığı yerden açılır; dosya tarayıcıda (IndexedDB) yoksa bir kez indirilir.
export default function ReadPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-muted">{tr.reader.loading}</p>}>
      <ReadLoader {...props} />
    </Suspense>
  );
}

async function ReadLoader({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, userId, now } = await requireUser();
  const [book, settings, minutes] = await Promise.all([
    getBook(supabase, userId, id),
    loadSettings(supabase, userId),
    readingMinutesToday(supabase, userId, now),
  ]);
  if (!book) notFound();
  return (
    <ReaderClient
      book={{
        id: book.id,
        title: book.title,
        format: book.format,
        sizeBytes: book.sizeBytes,
        localOnly: book.localOnly,
        storagePath: book.storagePath,
        progress: book.progress,
      }}
      fontSize={settings.reader_font_size}
      theme={settings.reader_theme}
      accent={settings.tts_accent}
      minutesToday={minutes}
    />
  );
}
