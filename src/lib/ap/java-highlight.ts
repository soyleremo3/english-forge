// Küçük Java sözdizimi renklendiricisi (docs/AP_SPEC.md 5). Bağımlılıksız ve saf: kodu belirteçlere ayırır,
// görünümü src/components/ap/code-block.tsx çizer. Amaç okunabilirlik; tam bir Java ayrıştırıcısı değildir.

export type TokenKind = "keyword" | "type" | "string" | "number" | "comment" | "plain";
export type Token = { kind: TokenKind; text: string };

const KEYWORDS = new Set([
  "public", "private", "static", "void", "class", "new", "return", "if", "else", "for", "while", "do",
  "this", "null", "true", "false", "final", "import", "throws", "throw", "try", "catch", "break", "continue",
]);
const TYPES = new Set(["int", "double", "boolean", "String", "ArrayList", "Integer", "Double", "Math", "Scanner", "File", "Object", "System", "IOException"]);

const PATTERN = /(\/\/.*$)|("(?:[^"\\\n]|\\.)*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|(\s+)|(.)/gm;

export function tokenizeJava(line: string): Token[] {
  const out: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    const last = out.at(-1);
    if (last && last.kind === kind && kind === "plain") last.text += text;
    else out.push({ kind, text });
  };
  for (const m of line.matchAll(PATTERN)) {
    if (m[1]) push("comment", m[1]);
    else if (m[2]) push("string", m[2]);
    else if (m[3]) push("number", m[3]);
    else if (m[4]) push(KEYWORDS.has(m[4]) ? "keyword" : TYPES.has(m[4]) ? "type" : "plain", m[4]);
    else push("plain", m[0]);
  }
  return out;
}
