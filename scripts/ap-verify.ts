// AP içeriğini gerçek Java ile doğrular (docs/AP_SPEC.md bölüm 9): npm run ap:verify
// - Kod içeren her kart/soru Temurin 21 ile derlenip çalıştırılır, sonuç beklentiyle karşılaştırılır.
// - Sonuç data/ap/csa/verification.json'a yazılır (öğe kimliği → içerik özeti, sonuç, çıktı).
// - İçerik kurallarına uymayan ya da doğrulanamayan öğe varsa betik hata koduyla biter.
// İsteğe bağlı: --only q-1-001,c-2-003 (yalnızca bu öğeler; kayıttaki diğerleri korunur).
import { readFileSync, writeFileSync } from "node:fs";
import { MCQ_FILES, validateContent } from "../src/lib/ap/content";
import { buildJobs, evaluate } from "../src/lib/ap/java-jobs";
import { findJava, javaVersion, runJavaJobs } from "../src/lib/ap/java-runner";
import { itemHash } from "../src/lib/ap/verify-hash";

const DIR = "data/ap/csa";
const read = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, "utf8"));

type Entry = { hash: string; result: "pass" | "fail"; kind: "java" | "doc"; stdout?: string; problems?: string[] };

function main() {
  const onlyArg = process.argv.indexOf("--only");
  const only = onlyArg > 0 ? new Set(process.argv[onlyArg + 1].split(",")) : null;
  const content = validateContent(read("course.json"), read("cards.json"), MCQ_FILES.flatMap((f) => read(f)));
  for (const i of content.issues) console.error(`KURAL ${i.id}: ${i.problem}`);

  const java = findJava();
  if (!java) {
    console.error("JDK bulunamadı (Temurin 21 kurun: winget install EclipseAdoptium.Temurin.21.JDK).");
    process.exit(1);
  }
  const items = [...content.cards, ...content.mcqs].filter((i) => !only || only.has(i.id));
  const jobs = items.flatMap(buildJobs);
  console.log(`${items.length} öğe, ${jobs.length} Java işi…`);
  const results = runJavaJobs(java, jobs);

  let previous: { items?: Record<string, Entry> } = {};
  try {
    previous = read("verification.json");
  } catch {
    previous = {};
  }
  const entries: Record<string, Entry> = only ? { ...(previous.items ?? {}) } : {};
  let failed = 0;
  for (const item of items) {
    const ev = evaluate(item, results);
    const kind = item.verification.kind;
    entries[item.id] = {
      hash: itemHash(item),
      result: ev.pass ? "pass" : "fail",
      kind,
      ...(ev.stdout !== null ? { stdout: ev.stdout } : {}),
      ...(ev.problems.length ? { problems: ev.problems } : {}),
    };
    if (!ev.pass) {
      failed++;
      console.error(`HATA ${item.id}: ${ev.problems.join(" | ")}`);
    }
  }
  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })));
  writeFileSync(
    `${DIR}/verification.json`,
    `${JSON.stringify({ jdk: javaVersion(java), source_id: "JDK-TEMURIN", items: sorted }, null, 2)}\n`,
  );
  const byUnit = (list: { unit: number }[]) =>
    [1, 2, 3, 4].map((u) => `Ü${u}: ${list.filter((i) => i.unit === u).length}`).join(", ");
  console.log(`Kartlar ${content.cards.length} (${byUnit(content.cards)})`);
  console.log(`Sorular ${content.mcqs.length} (${byUnit(content.mcqs)})`);
  console.log(`Doğrulama: ${items.length - failed} geçti, ${failed} kaldı; kural ihlali ${content.issues.length}.`);
  if (failed > 0 || content.issues.length > 0) process.exit(1);
}

main();
