import type { BookProgress } from "@/lib/books/books";
import type { TapResult } from "./tap";

export type ReaderTheme = "light" | "dark";

export type ReaderLocation = BookProgress & { pageCount?: number };

/** EPUB ve PDF görünümlerinin ortak yüzü. */
export type ViewHandle = {
  next: () => void;
  prev: () => void;
  /** Şu anki bölümün (PDF'de sayfanın) metni */
  chapterText: () => string;
};

export type ViewProps = {
  file: File;
  initial: BookProgress | null;
  fontSize: number;
  theme: ReaderTheme;
  onRelocate: (loc: ReaderLocation) => void;
  onTap: (tap: TapResult) => void;
  onInteract: () => void;
  /** Bir bölüm bitip sonrakine geçildi (yalnızca EPUB) */
  onChapterEnd: (text: string) => void;
  onError: () => void;
};

export const THEME_COLORS: Record<ReaderTheme, { bg: string; fg: string; link: string }> = {
  light: { bg: "#fffdf8", fg: "#1f2328", link: "#2563eb" },
  dark: { bg: "#15171a", fg: "#e6e6e6", link: "#93c5fd" },
};
