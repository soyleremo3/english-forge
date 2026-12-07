"use client";

import { type HTMLAttributes, type ReactNode, useEffect, useRef } from "react";
import { SENTENCE_BLOCK, wordAtPoint } from "@/components/reader/tap";
import type { DeckSource, DictionaryContext } from "@/lib/reading/deck-note";
import { attachTap, isTapBlocked } from "@/lib/reading/tap-detect";
import { useDictionary } from "./dictionary-provider";

type Tag = "span" | "div" | "p" | "li" | "article" | "blockquote" | "h1" | "h2" | "h3" | "ul" | "ol" | "td" | "dd";

export type TappableTextProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  as?: Tag;
  /** Not önekindeki ekran adı ("Desteme ekle"). */
  context: DictionaryContext;
  /** "Desteme ekle" kaynağı; varsayılan 'manual' (video sayfasında 'video'). */
  source?: DeckSource;
  /** Kapalı yer (sınav sorusu, cevaptan önce): dokunma hiçbir şey yapmaz (SPEC 5.10). */
  disabled?: boolean;
  /** Metnin dili: "de" Almanca bölümde (DE_SPEC 10). Varsayılan İngilizce. */
  lang?: "en" | "de";
  children: ReactNode;
};

/** En yakın `lang` metnin diliyle aynı mı? Türkçe etiketlere dokununca sözlük açılmaz. */
function isLang(el: Element | null, want: "en" | "de"): boolean {
  const lang = el?.closest("[lang]")?.getAttribute("lang") ?? "";
  return lang.toLowerCase().startsWith(want);
}

/**
 * Dokununca anlam (SPEC 5.10). İçindeki İngilizce metinde (lang="en") bir kelimeye dokunulunca
 * ortak sözlük kartı açılır. Kelimelere bölmez: dokunulan nokta tarayıcının konum bilgisiyle bulunur,
 * bu yüzden fark görünümü gibi iç içe öğelerde de çalışır. Varsayılan `lang="en"`.
 * Kaydırma, uzun basma ve metin seçme dokunma sayılmaz; bağlantı/düğme/yazı kutusu ve [data-no-tap] hariç.
 */
export function TappableText({
  as = "span",
  context,
  source = "manual",
  disabled = false,
  lang = "en",
  children,
  ...rest
}: TappableTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const { openWord } = useDictionary();

  useEffect(() => {
    const root = ref.current;
    if (!root || disabled) return;
    return attachTap(root, (x, y, target) => {
      if (isTapBlocked(target, root) || !isLang(target, lang)) return false;
      const hit = wordAtPoint(document, x, y, SENTENCE_BLOCK, root, lang);
      if (!hit) return false;
      // İngilizcede çağrı eskisiyle aynı kalır; dil yalnızca Almancada eklenir.
      openWord({ word: hit.word, sentence: hit.sentence, context, source, ...(lang === "de" ? { lang } : {}) });
      return true;
    });
  }, [context, source, disabled, lang, openWord]);

  // Etiket türü yalnızca görünüm için; tip denetimi için span olarak ele alınır.
  const Tag = as as "span";
  return (
    <Tag
      lang={lang}
      {...rest}
      ref={ref}
      data-tappable={disabled ? undefined : context}
      className={`${disabled ? "" : "ef-tappable "}${rest.className ?? ""}`.trim() || undefined}
    >
      {children}
    </Tag>
  );
}
