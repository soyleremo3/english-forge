import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadApContent, scopeProblems, validateContent } from "./content";
import { buildJobs, evaluate } from "./java-jobs";
import { findJava, runJavaJobs } from "./java-runner";
import { itemHash } from "./verify-hash";

// İçerik kuralları (docs/AP_SPEC.md bölüm 1, 4, 5, 9). JDK gerektirmez; JDK varsa örnek öğeler gerçekten çalıştırılır.

const content = loadApContent();
const verification = JSON.parse(readFileSync("data/ap/csa/verification.json", "utf8")) as {
  items: Record<string, { hash: string; result: string }>;
};
const items = [...content.cards, ...content.mcqs];

describe("AP içerik kuralları", () => {
  it("bütün öğeler kurallara uyuyor (konu, hedef, kaynak, kapsam, özgün adlar)", () => {
    expect(content.issues).toEqual([]);
  });

  it("en az 80 kart ve en az 120 soru var", () => {
    expect(content.cards.length).toBeGreaterThanOrEqual(80);
    expect(content.mcqs.length).toBeGreaterThanOrEqual(120);
  });

  it("ünite başına soru sayısı hedef dağılımda (AP_SPEC 5)", () => {
    for (const [unit, target] of Object.entries(content.course.mcq_targets)) {
      expect(content.mcqs.filter((q) => q.unit === Number(unit)).length, `ünite ${unit}`).toBeGreaterThanOrEqual(target);
    }
  });

  it("Java Quick Reference'taki 34 öğenin her biri en az bir kartta", () => {
    const qr = content.course.quick_reference.items;
    expect(qr).toHaveLength(34);
    const covered = new Set(content.cards.map((c) => c.qr_item).filter(Boolean));
    expect(qr.filter((i) => !covered.has(i))).toEqual([]);
  });

  it("çoğunluk kod izleme sorusu (beceri 3.A–3.C)", () => {
    const trace = content.mcqs.filter((q) => /^3\.[ABC]$/.test(q.skill)).length;
    expect(trace / content.mcqs.length).toBeGreaterThanOrEqual(0.5);
  });

  it("doğru şıklar dengeli: her harf hem bütün bankada hem her ünitede %20–30 arasında", () => {
    const groups: [string, typeof content.mcqs][] = [
      ["banka", content.mcqs],
      ...[1, 2, 3, 4].map((u) => [`ünite ${u}`, content.mcqs.filter((q) => q.unit === u)] as [string, typeof content.mcqs]),
    ];
    for (const [name, qs] of groups) {
      for (let i = 0; i < 4; i++) {
        const share = qs.filter((q) => q.answer === i).length / qs.length;
        expect(share, `${name}, şık ${"ABCD"[i]}`).toBeGreaterThanOrEqual(0.2);
        expect(share, `${name}, şık ${"ABCD"[i]}`).toBeLessThanOrEqual(0.3);
      }
    }
  });
});

describe("Java doğrulama kaydı (verification.json)", () => {
  it("kodlu her öğe güncel içerik özetiyle 'pass'; kodsuz öğeler kaynak gösteriyor", () => {
    const stale: string[] = [];
    for (const item of items) {
      const entry = verification.items[item.id];
      if (!entry || entry.result !== "pass" || entry.hash !== itemHash(item)) stale.push(item.id);
    }
    expect(stale, "npm run ap:verify çalıştırın").toEqual([]);
  });

  it("kayıtta bankada olmayan öğe yok", () => {
    const ids = new Set(items.map((i) => i.id));
    expect(Object.keys(verification.items).filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe("scopeProblems (AP_SPEC 1.5)", () => {
  const toks = ["char", "long", "charAt"];
  it("izinli kullanım", () => {
    expect(scopeProblems("for (int i = 0; i < n; i++) { count++; }\nint x = 5; x--;", toks)).toEqual([]);
    expect(scopeProblems('if (a) b++;\nelse c--;\nString s = "char ++x";', toks)).toEqual([]);
    expect(scopeProblems("boolean b = a == c;\nif (x <= 3) y = 2;", toks)).toEqual([]);
  });
  it("kapsam dışı belirteçler", () => {
    expect(scopeProblems("char c = 'a';", toks)).toContain("kapsam dışı belirteç: char");
    expect(scopeProblems("s.charAt(0)", toks)).toContain("kapsam dışı belirteç: charAt");
  });
  it("önek ve ifade içi ++/--", () => {
    expect(scopeProblems("++x;", toks)).toContain("önek ++/-- kapsam dışı");
    expect(scopeProblems("int y = x++;", toks)).toContain("ifade içinde ++/-- kapsam dışı");
    expect(scopeProblems("arr[i++] = 3;", toks)).toContain("ifade içinde ++/-- kapsam dışı");
    expect(scopeProblems("System.out.println(x--);", toks)).toContain("ifade içinde ++/-- kapsam dışı");
  });
  it("ifade içinde atama", () => {
    expect(scopeProblems("a = b = 4;", toks)).toContain("ifade içinde atama kapsam dışı");
    expect(scopeProblems("a[i += 5] = 1;", toks)).toContain("ifade içinde atama kapsam dışı");
  });
});

describe("validateContent", () => {
  const course = JSON.parse(readFileSync("data/ap/csa/course.json", "utf8"));
  const good = {
    id: "q-1-900",
    unit: 1,
    topic: "1.3",
    objective: "1.3.C",
    skill: "3.A",
    difficulty: 1,
    source_id: "CB-CED",
    stem: "What is printed?",
    code: ["System.out.println(7 / 2);"],
    choices: ["3", "3.5", "4", "2"],
    answer: 0,
    explanation_tr: "Tamsayı bölmesi kesirli kısmı atar.",
    verification: { kind: "java", expect: "answer" },
  };
  it("geçerli soru yüklenir", () => {
    const r = validateContent(course, [], [good]);
    expect(r.issues).toEqual([]);
    expect(r.mcqs).toHaveLength(1);
  });
  it("CED'de olmayan konu, hedef ya da yanlış ünite reddedilir", () => {
    expect(validateContent(course, [], [{ ...good, topic: "5.1" }]).mcqs).toHaveLength(0);
    expect(validateContent(course, [], [{ ...good, objective: "1.3.Z" }]).mcqs).toHaveLength(0);
    expect(validateContent(course, [], [{ ...good, unit: 2 }]).mcqs).toHaveLength(0);
  });
  it("kod içeren öğe 'doc' ile doğrulanamaz; 4 farklı şık gerekir; resmi FRQ adı yasak", () => {
    expect(validateContent(course, [], [{ ...good, verification: { kind: "doc", source_id: "CB-CED", ref: "s.1" } }]).mcqs).toHaveLength(0);
    expect(validateContent(course, [], [{ ...good, choices: ["3", "3", "4", "2"] }]).mcqs).toHaveLength(0);
    expect(validateContent(course, [], [{ ...good, stem: "A Bottle object is created." }]).mcqs).toHaveLength(0);
  });
});

describe("evaluate", () => {
  const q = validateContent(JSON.parse(readFileSync("data/ap/csa/course.json", "utf8")), [], [
    {
      id: "q-1-901",
      unit: 1,
      topic: "1.3",
      objective: "1.3.C",
      skill: "3.A",
      difficulty: 1,
      source_id: "CB-CED",
      stem: "What is printed?",
      code: ["System.out.println(7 / 2);"],
      choices: ["3", "3.5", "4", "2"],
      answer: 0,
      explanation_tr: "Tamsayı bölmesi kesirli kısmı atar.",
      verification: { kind: "java", expect: "answer" },
    },
  ]).mcqs[0];
  it("çıktı doğru şıkla aynıysa geçer, değilse kalır", () => {
    expect(evaluate(q, { "q-1-901": { status: "ok", stdout: "3\r\n" } }).pass).toBe(true);
    expect(evaluate(q, { "q-1-901": { status: "ok", stdout: "3.5\n" } }).pass).toBe(false);
    expect(evaluate(q, { "q-1-901": { status: "compile_error", stdout: "" } }).pass).toBe(false);
  });
});

const java = findJava();
describe.skipIf(!java)("gerçek Java ile örnek çalıştırma (JDK varsa)", () => {
  it("her üniteden ilk iki kodlu soru gerçekten geçer", () => {
    const sample = [1, 2, 3, 4].flatMap((u) =>
      content.mcqs.filter((q) => q.unit === u && q.verification.kind === "java").slice(0, 2),
    );
    const results = runJavaJobs(java as string, sample.flatMap(buildJobs));
    for (const q of sample) expect(evaluate(q, results).problems, q.id).toEqual([]);
  }, 120_000);
});
