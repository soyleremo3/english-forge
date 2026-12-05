import { z } from "zod";
import courseJson from "../../../data/ap/csa/course.json";
import cardsJson from "../../../data/ap/csa/cards.json";
import mcqU1 from "../../../data/ap/csa/mcq-u1.json";
import mcqU2 from "../../../data/ap/csa/mcq-u2.json";
import mcqU3 from "../../../data/ap/csa/mcq-u3.json";
import mcqU4 from "../../../data/ap/csa/mcq-u4.json";

// AP içerik şemaları ve yükleyici (docs/AP_SPEC.md bölüm 1, 2, 4, 5, 9). Saf; veritabanına dokunmaz.
// Bir kart ya da soru CED konusuna, öğrenme hedefine ve kaynağa bağlanamazsa yüklenmez.

/** Soru dosyaları (ünite başına bir dosya). */
export const MCQ_FILES = ["mcq-u1.json", "mcq-u2.json", "mcq-u3.json", "mcq-u4.json"] as const;

export const AP_SUBJECTS = ["ap_csa"] as const;
export type ApSubject = (typeof AP_SUBJECTS)[number];

/** docs/AP_SOURCES.md içindeki kaynak kimlikleri. Yeni kaynak önce oraya eklenir. */
export const AP_SOURCE_IDS = [
  "CB-CED",
  "CB-CLAR",
  "CB-JQR",
  "CB-REF",
  "CB-EXAM",
  "CB-STU",
  "CB-DATES",
  "CB-TIMELINE",
  "CB-TR",
  "PROM-TR",
  "CB-AROUND",
  "CB-SCORE",
  "CB-PAST",
  "CB-BLUEBOOK",
  "ORACLE-API",
  "JLS-21",
  "JDK-TEMURIN",
  "AUX-CSAWESOME2",
] as const;
export type ApSourceId = (typeof AP_SOURCE_IDS)[number];

const sourceId = z.enum(AP_SOURCE_IDS);
const lines = z.array(z.string());

const courseSchema = z.object({
  subject: z.literal("ap_csa"),
  title: z.string(),
  last_verified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exam: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    session: z.number().int(),
    session_note_tr: z.string(),
    source_id: sourceId,
    total_minutes: z.number().int(),
    sections: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        questions: z.number().int(),
        minutes: z.number().int(),
        weight_pct: z.number(),
        source_id: sourceId,
      }),
    ),
    frq_types: z.array(z.object({ id: z.string(), title: z.string(), points: z.number(), source_id: sourceId })),
  }),
  registration: z.object({
    deadline: z.string(),
    display_last_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    fee_usd: z.number(),
    url: z.string().url(),
    source_id: sourceId,
    status: z.string(),
  }),
  units: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      title_tr: z.string(),
      weight: z.tuple([z.number(), z.number()]),
      source_id: sourceId,
    }),
  ),
  topics: z.array(z.object({ id: z.string(), unit: z.number().int(), title: z.string(), title_tr: z.string() })),
  objectives: z.array(z.object({ id: z.string().regex(/^\d\.\d{1,2}\.[A-Z]$/), summary_tr: z.string() })),
  practices: z.array(
    z.object({ id: z.number().int(), title: z.string(), weight: z.tuple([z.number(), z.number()]), skills: z.array(z.string()) }),
  ),
  quick_reference: z.object({ source_id: sourceId, items: z.array(z.string()) }),
  scope_exclusions: z.object({ source_id: sourceId, forbidden_tokens: z.array(z.string()), notes_tr: z.array(z.string()) }),
  forbidden_names: z.object({ source_id: sourceId, names: z.array(z.string()) }),
  plan_weights: z.record(z.string(), z.number()),
  mcq_targets: z.record(z.string(), z.number()),
});
export type ApCourse = z.infer<typeof courseSchema>;

/** Beklenen sonuç: doğru şıkkın metni, açık stdout, istisna adı ya da derleme hatası. */
const expectSchema = z.union([
  z.literal("answer"),
  z.literal("compile_error"),
  z.object({ stdout: z.string() }),
  z.object({ exception: z.string().regex(/^[A-Z]\w+$/) }),
]);
export type JavaExpect = z.infer<typeof expectSchema>;

/**
 * Java doğrulaması (AP_SPEC bölüm 9).
 * - mode "output": gösterilen kod (place'e göre) + gizli satırlar çalıştırılır.
 * - mode "choices": her şık template'teki __CHOICE__ yerine konur; beklenen sonucu yalnızca doğru şık üretmeli.
 */
const javaVerification = z.object({
  kind: z.literal("java"),
  mode: z.enum(["output", "choices"]).default("output"),
  /** Gösterilen kodun yeri: main gövdesi, Main sınıfının gövdesi (metotlar) ya da üst düzey sınıflar. */
  place: z.enum(["main", "class_body", "top_level"]).default("main"),
  /** main'de koddan önce çalışan gizli satırlar */
  before: lines.optional(),
  /** main'de koddan sonra çalışan gizli satırlar (ör. System.out.println(x);) */
  after: lines.optional(),
  /** choices modunda şık metninin yerleşeceği şablon (__CHOICE__ içerir) */
  template: lines.optional(),
  /** choices modunda şablonun yeri */
  template_place: z.enum(["main", "class_body", "top_level"]).optional(),
  /** Çalışma klasörüne yazılacak dosyalar (metin dosyası soruları) */
  files: z.record(z.string().regex(/^[a-z][a-z0-9_-]*\.txt$/), z.string()).optional(),
  expect: expectSchema,
});
export type JavaVerification = z.infer<typeof javaVerification>;

const docVerification = z.object({
  kind: z.literal("doc"),
  source_id: sourceId,
  /** Sayfa/bölüm/öğe göstergesi (ör. "CED s.146", "JLS §15.17.2") */
  ref: z.string().min(3),
});

const verificationSchema = z.discriminatedUnion("kind", [javaVerification, docVerification]);
export type ApVerification = z.infer<typeof verificationSchema>;

const baseItem = {
  id: z.string(),
  unit: z.number().int().min(1).max(4),
  topic: z.string(),
  objective: z.string(),
  source_id: sourceId,
  code: lines.optional(),
  verification: verificationSchema,
};

export const cardSchema = z.object({
  ...baseItem,
  id: z.string().regex(/^c-\d-\d{3}$/),
  front: z.string().min(1),
  back_tr: z.string().min(1),
  /** Java Quick Reference öğesi (course.quick_reference.items içinden) */
  qr_item: z.string().optional(),
});
export type ApCard = z.infer<typeof cardSchema>;

export const mcqSchema = z.object({
  ...baseItem,
  id: z.string().regex(/^q-\d-\d{3}$/),
  skill: z.string().regex(/^[1-5]\.[A-D]$/),
  difficulty: z.number().int().min(1).max(3),
  stem: z.string().min(1),
  /** Gösterilen ikinci kod bloğu (ör. metodu çağıran kod); doğrulamada main gövdesine konur. */
  segment: lines.optional(),
  choices: z.array(z.string().min(1)).length(4),
  /** Şıklar kod olarak (eşaralıklı) gösterilsin mi */
  choices_code: z.boolean().optional(),
  answer: z.number().int().min(0).max(3),
  explanation_tr: z.string().min(10),
});
export type ApMcq = z.infer<typeof mcqSchema>;

export type ContentIssue = { id: string; problem: string };

export type LoadedContent = {
  course: ApCourse;
  cards: ApCard[];
  mcqs: ApMcq[];
  issues: ContentIssue[];
};

/** Kapsam dışı Java kullanımı (AP_SPEC 1.5): önek ++/--, ifade içinde ++/--, ifade içinde atama. */
export function scopeProblems(code: string, forbiddenTokens: readonly string[]): string[] {
  const out: string[] = [];
  const noStrings = code.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/gm, "");
  for (const tok of forbiddenTokens) {
    const re = new RegExp(`(^|[^\\w])${tok.replace(/[.*+?^${}()|[\]\\@]/g, "\\$&")}(?![\\w])`);
    if (re.test(noStrings)) out.push(`kapsam dışı belirteç: ${tok}`);
  }
  for (const m of noStrings.matchAll(/\+\+|--/g)) {
    const at = m.index ?? 0;
    const before = noStrings.slice(0, at).trimEnd();
    const after = noStrings.slice(at + 2).trimStart();
    const prevChar = before.slice(-1);
    if (!/[\w\])]/.test(prevChar)) {
      // Öneki: işleçten sonra değişken geliyor.
      if (/^[A-Za-z_]/.test(after)) out.push("önek ++/-- kapsam dışı");
      continue;
    }
    // Sonek x++ yalnızca tek başına deyim ya da for güncellemesi olabilir: işlenen öncesi ; { } , ) ya da else,
    // işleç sonrası ; ) ya da ,
    const operand = /[A-Za-z_][\w.]*(?:\[[^\]]*\])*$/.exec(before);
    const head = operand ? before.slice(0, operand.index).trimEnd() : before;
    const okPrev = head === "" || /[;{},)]$/.test(head) || /\belse$/.test(head);
    const okNext = /^[;),]/.test(after);
    if (!(okPrev && okNext)) out.push("ifade içinde ++/-- kapsam dışı");
  }
  if (/\b\w+\s*=\s*\w+\s*=(?!=)/.test(noStrings) || /\[[^\]]*(?<![<>!=])[-+*/%]?=(?!=)[^\]]*\]/.test(noStrings)) {
    out.push("ifade içinde atama kapsam dışı");
  }
  return [...new Set(out)];
}

function itemTexts(item: ApCard | ApMcq): string {
  const parts: string[] = [...(item.code ?? []), ...("segment" in item ? (item.segment ?? []) : [])];
  if ("choices" in item && item.choices_code) parts.push(...item.choices);
  if (item.verification.kind === "java") {
    parts.push(...(item.verification.before ?? []), ...(item.verification.after ?? []), ...(item.verification.template ?? []));
  }
  return parts.join("\n");
}

/** İçerik kurallarını uygular; bozuk öğeler dışarıda kalır ve issues'a yazılır. */
export function validateContent(rawCourse: unknown, rawCards: unknown, rawMcqs: unknown): LoadedContent {
  const course = courseSchema.parse(rawCourse);
  const topics = new Map(course.topics.map((t) => [t.id, t]));
  const objectives = new Set(course.objectives.map((o) => o.id));
  const skills = new Set(course.practices.flatMap((p) => p.skills));
  const issues: ContentIssue[] = [];
  const seen = new Set<string>();

  function common(item: ApCard | ApMcq): string[] {
    const p: string[] = [];
    if (seen.has(item.id)) p.push("tekrarlanan kimlik");
    seen.add(item.id);
    const topic = topics.get(item.topic);
    if (!topic) p.push(`konu yok: ${item.topic}`);
    else if (topic.unit !== item.unit) p.push(`konu ${item.topic} ünite ${item.unit}'e ait değil`);
    if (!objectives.has(item.objective)) p.push(`öğrenme hedefi yok: ${item.objective}`);
    else if (!item.objective.startsWith(`${item.topic}.`)) p.push(`hedef ${item.objective} konu ${item.topic}'e ait değil`);
    if (!item.id.startsWith(`${item.id[0]}-${item.unit}-`)) p.push("kimlik ünite numarasıyla başlamıyor");
    const text = itemTexts(item);
    p.push(...scopeProblems(text, course.scope_exclusions.forbidden_tokens));
    const all = [text, "stem" in item ? item.stem : item.front, ...("choices" in item ? item.choices : [])].join("\n");
    for (const name of course.forbidden_names.names) {
      if (new RegExp(`\\b${name}\\b`).test(all)) p.push(`resmi FRQ adı kullanılmış: ${name}`);
    }
    const v = item.verification;
    if (item.code && item.code.length > 0 && v.kind !== "java") p.push("kod içeren öğe Java ile doğrulanmalı");
    if (v.kind === "java") {
      if (v.mode === "choices" && !(v.template ?? []).some((l) => l.includes("__CHOICE__"))) p.push("template __CHOICE__ içermiyor");
      if (v.mode === "output" && !item.code && !v.before && !v.after) p.push("çalıştırılacak kod yok");
    }
    return p;
  }

  const cards: ApCard[] = [];
  for (const raw of Array.isArray(rawCards) ? rawCards : []) {
    const parsed = cardSchema.safeParse(raw);
    const id = (raw as { id?: string })?.id ?? "?";
    if (!parsed.success) {
      issues.push({ id, problem: `şema: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` });
      continue;
    }
    const card = parsed.data;
    const p = common(card);
    if (card.qr_item && !course.quick_reference.items.includes(card.qr_item)) p.push(`Quick Reference öğesi yok: ${card.qr_item}`);
    if (card.verification.kind === "java" && card.verification.expect === "answer") p.push("kartta expect 'answer' olamaz");
    if (p.length) issues.push(...p.map((problem) => ({ id, problem })));
    else cards.push(card);
  }

  const mcqs: ApMcq[] = [];
  for (const raw of Array.isArray(rawMcqs) ? rawMcqs : []) {
    const parsed = mcqSchema.safeParse(raw);
    const id = (raw as { id?: string })?.id ?? "?";
    if (!parsed.success) {
      issues.push({ id, problem: `şema: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` });
      continue;
    }
    const q = parsed.data;
    const p = common(q);
    if (!skills.has(q.skill)) p.push(`beceri yok: ${q.skill}`);
    if (new Set(q.choices.map((c) => c.trim())).size !== 4) p.push("şıklar birbirinden farklı değil");
    const v = q.verification;
    if (v.kind === "java" && typeof v.expect === "object" && "exception" in v.expect && !q.choices[q.answer].includes(v.expect.exception)) {
      p.push("doğru şık beklenen istisnanın adını içermiyor");
    }
    if (p.length) issues.push(...p.map((problem) => ({ id, problem })));
    else mcqs.push(q);
  }

  return { course, cards, mcqs, issues };
}

let cached: LoadedContent | null = null;

/** Repodaki AP CSA içeriği (yalnızca kurallara uyan öğeler). */
export function loadApContent(): LoadedContent {
  cached ??= validateContent(courseJson, cardsJson, [...mcqU1, ...mcqU2, ...mcqU3, ...mcqU4]);
  return cached;
}

export function topicOf(course: ApCourse, id: string) {
  return course.topics.find((t) => t.id === id);
}

export function unitOf(course: ApCourse, id: number) {
  return course.units.find((u) => u.id === id);
}
