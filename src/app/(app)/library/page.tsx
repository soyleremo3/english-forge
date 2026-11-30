import { Suspense } from "react";
import { LibraryTabs } from "@/components/library/library-tabs";
import { LibraryView } from "@/components/library/library-view";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { STORAGE_QUOTA_BYTES } from "@/lib/books/books";
import { cleanupIncompleteUploads, listBooks, storageUsage } from "@/lib/books/books-server";
import { sortSuggestions } from "@/lib/books/suggestions";
import { loadSettings } from "@/lib/study-days";

const t = tr.library;

// Kitaplık (SPEC 8.1): yükleme, Gutenberg içe aktarma, öneriler, kitaplarım ve depolama göstergesi.
export default function LibraryPage() {
  return (
    <section className="space-y-4">
      <LibraryTabs active="books" />
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <LibraryLoader />
      </Suspense>
    </section>
  );
}

async function LibraryLoader() {
  const { supabase, userId, now } = await requireUser();
  // Yarım kalmış yüklemeler (kayıt açıldı, dosya yüklenmedi) burada temizlenir; hata kitaplığı engellemez.
  await cleanupIncompleteUploads(supabase, userId, now).catch(() => 0);
  const [books, settings] = await Promise.all([listBooks(supabase, userId), loadSettings(supabase, userId)]);
  return (
    <LibraryView
      books={books}
      usedBytes={storageUsage(books)}
      quotaBytes={STORAGE_QUOTA_BYTES}
      suggestions={sortSuggestions(settings.cefr)}
    />
  );
}
