import type { ApCard, ApMcq, JavaVerification } from "@/lib/ap/content";

// Kodlu kart/soruları çalıştırılabilir Java kaynaklarına çevirir ve sonucu değerlendirir (AP_SPEC bölüm 9).
// Saf; Java'yı çalıştıran scripts/ap-verify.ts ve scripts/ap-verify/Verifier.java.

export type JavaJob = {
  /** Benzersiz iş adı: <öğe kimliği> ya da <öğe kimliği>~<şık> */
  name: string;
  source: string;
  files: Record<string, string>;
};

export type JavaRunResult = {
  /** ok | compile_error | exception:<Ad> | timeout | error */
  status: string;
  stdout: string;
};

const IMPORTS = ["import java.util.ArrayList;", "import java.util.Scanner;", "import java.io.File;", "import java.io.IOException;"];

type Place = "main" | "class_body" | "top_level";
type Parts = { top: readonly string[]; members: readonly string[]; main: readonly string[] };

function place(body: readonly string[], where: Place): Parts {
  return {
    top: where === "top_level" ? body : [],
    members: where === "class_body" ? body : [],
    main: where === "main" ? body : [],
  };
}

function assemble(parts: Parts, v: JavaVerification): string {
  return [
    ...IMPORTS,
    "",
    ...parts.top,
    "",
    "public class Main {",
    ...parts.members.map((l) => `  ${l}`),
    "  public static void main(String[] args) throws Exception {",
    ...[...(v.before ?? []), ...parts.main, ...(v.after ?? [])].map((l) => `    ${l}`),
    "  }",
    "}",
    "",
  ].join("\n");
}

function fillTemplate(template: readonly string[], choice: string): string[] {
  return template.flatMap((line) => {
    const at = line.indexOf("__CHOICE__");
    if (at >= 0 && line.trim() === "__CHOICE__") return choice.split("\n").map((c) => line.slice(0, at) + c);
    return [line.replace("__CHOICE__", choice)];
  });
}

/** Öğenin Java işleri; Java ile doğrulanmayan öğe için boş liste. */
export function buildJobs(item: ApCard | ApMcq): JavaJob[] {
  const v = item.verification;
  if (v.kind !== "java") return [];
  const files = v.files ?? {};
  const segment = "segment" in item ? (item.segment ?? []) : [];
  if (v.mode === "choices") {
    if (!("choices" in item)) return [];
    // Gösterilen kod (ör. sınıf ya da metot tanımı) v.place'e, şıkla doldurulmuş şablon template_place'e yerleşir.
    const shown = place(item.code ?? [], v.place);
    shown.main = [...shown.main, ...segment];
    return item.choices.map((choice, i) => {
      const t = place(fillTemplate(v.template ?? [], choice), v.template_place ?? "main");
      const parts = { top: [...shown.top, ...t.top], members: [...shown.members, ...t.members], main: [...shown.main, ...t.main] };
      return { name: `${item.id}~${i}`, source: assemble(parts, v), files };
    });
  }
  const parts = place(item.code ?? [], v.place);
  return [{ name: item.id, source: assemble({ ...parts, main: [...parts.main, ...segment] }, v), files }];
}

export function normalizeStdout(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").replace(/\n+$/, "");
}

function matches(result: JavaRunResult, expect: JavaVerification["expect"], answerText: string | null): boolean {
  if (expect === "compile_error") return result.status === "compile_error";
  if (typeof expect === "object" && "exception" in expect) return result.status === `exception:${expect.exception}`;
  if (result.status !== "ok") return false;
  const want = expect === "answer" ? answerText : expect.stdout;
  return want !== null && normalizeStdout(result.stdout) === normalizeStdout(want);
}

export type Evaluation = { pass: boolean; problems: string[]; stdout: string | null };

/** Çalıştırma sonuçlarını öğenin beklentisiyle karşılaştırır. */
export function evaluate(item: ApCard | ApMcq, results: Record<string, JavaRunResult | undefined>): Evaluation {
  const v = item.verification;
  if (v.kind !== "java") return { pass: true, problems: [], stdout: null };
  const problems: string[] = [];
  const isMcq = "choices" in item;

  if (v.mode === "choices") {
    if (!isMcq) return { pass: false, problems: ["choices modu yalnızca sorularda"], stdout: null };
    if (v.expect === "answer") return { pass: false, problems: ["choices modunda expect açık olmalı"], stdout: null };
    const hits: number[] = [];
    item.choices.forEach((_, i) => {
      const r = results[`${item.id}~${i}`];
      if (!r) problems.push(`şık ${i} çalıştırılmadı`);
      else if (matches(r, v.expect, null)) hits.push(i);
    });
    if (hits.length !== 1 || hits[0] !== item.answer) {
      problems.push(`beklenen sonucu üreten şıklar [${hits.join(",")}], doğru şık ${item.answer}`);
    }
    const r = results[`${item.id}~${item.answer}`];
    return { pass: problems.length === 0, problems, stdout: r ? normalizeStdout(r.stdout) : null };
  }

  const r = results[item.id];
  if (!r) return { pass: false, problems: ["çalıştırılmadı"], stdout: null };
  const answerText = isMcq ? item.choices[item.answer] : null;
  if (!matches(r, v.expect, answerText)) {
    problems.push(`beklenmeyen sonuç: ${r.status} ${JSON.stringify(normalizeStdout(r.stdout)).slice(0, 200)}`);
  }
  if (isMcq && v.expect === "answer" && r.status === "ok") {
    const out = normalizeStdout(r.stdout);
    item.choices.forEach((c, i) => {
      if (i !== item.answer && normalizeStdout(c) === out) problems.push(`yanlış şık ${i} de çıktıyla aynı`);
    });
  }
  return { pass: problems.length === 0, problems, stdout: normalizeStdout(r.stdout) };
}
