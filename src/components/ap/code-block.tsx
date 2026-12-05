import { type TokenKind, tokenizeJava } from "@/lib/ap/java-highlight";

// Eşaralıklı, renklendirilmiş Java kodu (docs/AP_SPEC.md 5). Dar ekranda blok kendi içinde yatay kayar;
// dokununca sözlük açılmaz (data-no-tap).

const COLORS: Record<TokenKind, string> = {
  keyword: "text-[var(--series-7)] font-semibold",
  type: "text-[var(--series-1)]",
  string: "text-[var(--series-6)]",
  number: "text-[var(--series-2)]",
  comment: "text-muted italic",
  plain: "",
};

export function CodeBlock({ lines, label, testId }: { lines: readonly string[]; label?: string; testId?: string }) {
  return (
    <pre
      data-no-tap
      data-testid={testId ?? "code-block"}
      aria-label={label}
      tabIndex={0}
      className="max-w-full overflow-x-auto rounded-xl border border-border bg-surface-hover p-3 font-mono text-[13px] leading-relaxed focus-visible:outline-2 focus-visible:outline-accent"
    >
      <code>
        {lines.map((line, i) => (
          // Satırlar sabit ve sırası değişmez; indeks anahtar olarak güvenli.
          <span key={i} className="block min-h-[1.25em] whitespace-pre">
            {tokenizeJava(line).map((tok, j) =>
              tok.kind === "plain" ? (
                tok.text
              ) : (
                <span key={j} className={COLORS[tok.kind]}>
                  {tok.text}
                </span>
              ),
            )}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** Şık metni: kod şıklarında eşaralıklı ve renkli, çok satırlı çıktıda satırlar korunur. */
export function ChoiceText({ text, code }: { text: string; code: boolean }) {
  if (!code) return <span className="whitespace-pre-line">{text}</span>;
  return (
    <span data-no-tap className="block max-w-full overflow-x-auto font-mono text-[13px]">
      {text.split("\n").map((line, i) => (
        <span key={i} className="block whitespace-pre">
          {tokenizeJava(line).map((tok, j) =>
            tok.kind === "plain" ? (
              tok.text
            ) : (
              <span key={j} className={COLORS[tok.kind]}>
                {tok.text}
              </span>
            ),
          )}
        </span>
      ))}
    </span>
  );
}
