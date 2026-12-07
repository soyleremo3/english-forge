import Link from "next/link";
import type React from "react";
import { tr } from "@/i18n/tr";

const T = tr.about;

const LINKS = {
  ngsl: "https://www.newgeneralservicelist.com/",
  nawl: "https://www.newgeneralservicelist.com/new-academic-word-list",
  wiktionary: "https://www.wiktionary.org/",
  kaikki: "https://kaikki.org/",
  frequency: "https://github.com/hermitdave/FrequencyWords",
  ccBySa: "https://creativecommons.org/licenses/by-sa/4.0/",
  mit: "https://opensource.org/license/mit",
} as const;

// Lisans ve atıflar (SPEC 12, DE_SPEC 1): NGSL/NAWL ve Almanca Wiktionary/FrequencyWords atfı, CC BY-SA 4.0, kod MIT, Gemini gizlilik notu.
export default function AboutPage() {
  return (
    <div className="space-y-5">
      <Link href="/me" className="text-sm text-accent hover:underline">
        ← {T.back}
      </Link>
      <h1 className="text-2xl font-semibold">{T.title}</h1>
      <p className="text-muted">{T.intro}</p>

      <Section title={T.wordsTitle}>
        <p>{T.wordsBody}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <ExternalLink href={LINKS.ngsl}>{T.ngslLink}</ExternalLink>
          <ExternalLink href={LINKS.nawl}>{T.nawlLink}</ExternalLink>
        </p>
      </Section>

      <Section title={T.germanTitle}>
        <p>{T.germanBody}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <ExternalLink href={LINKS.wiktionary}>{T.wiktionaryLink}</ExternalLink>
          <ExternalLink href={LINKS.kaikki}>{T.kaikkiLink}</ExternalLink>
          <ExternalLink href={LINKS.frequency}>{T.frequencyLink}</ExternalLink>
        </p>
      </Section>

      <Section title={T.dataLicenseTitle}>
        <p>{T.dataLicenseBody}</p>
        <ExternalLink href={LINKS.ccBySa}>{T.dataLicenseLink}</ExternalLink>
      </Section>

      <Section title={T.codeLicenseTitle}>
        <p>{T.codeLicenseBody}</p>
        <ExternalLink href={LINKS.mit}>{T.codeLicenseLink}</ExternalLink>
      </Section>

      <Section title={T.privacyTitle}>
        <p>{T.privacyBody}</p>
      </Section>

      <Section title={T.dataTitle}>
        <p>{T.dataBody}</p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-2xl border border-border bg-surface p-4 leading-relaxed">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="break-words text-accent underline">
      {children}
    </a>
  );
}
