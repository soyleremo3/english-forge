import Link from "next/link";
import { tr } from "@/i18n/tr";

const t = tr.library.tabs;

/** Kitaplık ekranının "Kitaplar | Videolar" sekmeleri (SPEC 8.2). */
export function LibraryTabs({ active }: { active: "books" | "videos" }) {
  const items = [
    { key: "books", href: "/library", label: t.books },
    { key: "videos", href: "/videos", label: t.videos },
  ] as const;
  return (
    <nav aria-label={t.label} className="flex gap-1 rounded-2xl border border-border bg-surface p-1">
      {items.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-medium ${
              current ? "bg-accent text-white" : "hover:bg-surface-hover"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
