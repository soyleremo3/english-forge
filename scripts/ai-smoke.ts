// Gerçek Gemini ile tek seferlik, küçük elle doğrulama:
//   npm run ai:smoke              → Aşama 2a: 3 belirsiz cevaplık toplu cevap kontrolü + 2 cümlelik cümle kontrolü
//   npm run ai:smoke -- writing   → Aşama 2b: günlük yazı geri bildirimi (150+ kelime, band dahil) + hata alıştırması
//   npm run ai:smoke -- reading   → Aşama 3: okuyucu sözlüğü (kelime + cümle) + bölüm özeti kontrolü
//   npm run ai:smoke -- video     → Aşama 3: "Ne öğrendin?" kontrolü + konu önerileri (adres reddi denetlenir)
//   npm run ai:smoke -- ielts     → Aşama 4: IELTS Task 1 verisi (kurallar denetlenir) + Task 2 geri bildirimi
//   npm run ai:smoke -- speaking         → Aşama 4: TEK istek; Speaking Part 1 değerlendirmesi, iki kayıt: Chrome
//                                          biçimi (e2e/fixtures/speech.webm → audio/webm) ve iPhone Safari biçimi
//                                          (speech.m4a → audio/m4a). İki biçimin de kabul edildiğini doğrular.
//   npm run ai:smoke -- ielts-reading    → Aşama 4: TEK istek; Reading seti (kurallar kodla denetlenir)
//   npm run ai:smoke -- ielts-listening  → Aşama 4: TEK istek; Listening seti (kurallar kodla denetlenir)
// Diğer modlarda tam olarak 2 görev çalışır. Model zinciri ilk modelle sınırlanır: en fazla 2 Gemini isteği
// (yedek modele geçilmez). Kullanıcı verisine dokunmaz, ai_usage'a yazmaz (oturum yok). Anahtar yazdırılmaz.

import { type AiAttempt, generateStructured, getModelChain } from "@/lib/ai";
import { ANSWER_CHECK_SYSTEM, type AnswerCheckItem, answerCheckPrompt, answerCheckSchema } from "@/lib/prompts/answer-check";
import { errorPracticePrompt, errorPracticeSchema, errorPracticeSystem } from "@/lib/prompts/error-practice";
import { journalFeedbackPrompt, journalFeedbackSchema, journalFeedbackSystem } from "@/lib/prompts/journal-feedback";
import {
  type SentenceCheckItem,
  sentenceCheckPrompt,
  sentenceCheckSchema,
  sentenceCheckSystem,
} from "@/lib/prompts/sentence-check";
import { countWords, wantsBand } from "@/lib/journal";
import { dictionaryPrompt, dictionarySchema, dictionarySystem } from "@/lib/prompts/dictionary";
import { readingSummaryPrompt, readingSummarySchema, readingSummarySystem } from "@/lib/prompts/reading-summary";
import { videoSummaryPrompt, videoSummarySchema, videoSummarySystem } from "@/lib/prompts/video-summary";
import { videoTopicsPrompt, videoTopicsSchema, videoTopicsSystem } from "@/lib/prompts/video-topics";
import { acceptTopics, toTopicViews } from "@/lib/videos/topics";
import { task1DataIssues } from "@/lib/ielts/chart-data";
import { buildIeltsFeedback, splitParagraphs } from "@/lib/ielts/feedback";
import { ieltsTask1DataPrompt, ieltsTask1DataSchema, ieltsTask1DataSystem } from "@/lib/prompts/ielts-task1-data";
import {
  ieltsWritingFeedbackPrompt,
  ieltsWritingFeedbackSchema,
  ieltsWritingFeedbackSystem,
} from "@/lib/prompts/ielts-writing-feedback";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildSpeakingAi } from "@/lib/ielts/speaking";
import { listeningIssues, readingIssues } from "@/lib/ielts/practice";
import { ieltsListeningSchema, ieltsListeningSystem, ieltsPracticePrompt, ieltsReadingSchema, ieltsReadingSystem } from "@/lib/prompts/ielts-practice";
import { ieltsSpeakingFeedbackPrompt, ieltsSpeakingFeedbackSchema, ieltsSpeakingFeedbackSystem } from "@/lib/prompts/ielts-speaking-feedback";
import { geminiAudioMime } from "@/lib/speaking/audio-format";
import { loadLocalEnv } from "./load-env";

loadLocalEnv();

const MAX_REQUESTS = 2;

async function main() {
  if (process.env.AI_MOCK) throw new Error("AI_MOCK açık; gerçek doğrulama için kapat.");
  // Kota: yalnızca ilk model; hata olursa yedeğe geçilmez (en fazla 2 istek).
  const first = getModelChain()[0];
  if (!first) throw new Error("GEMINI_MODELS boş.");
  process.env.GEMINI_MODELS = first;

  let attempts = 0;
  const onAttempt = (a: AiAttempt) => {
    attempts += 1;
    console.log(`  istek ${attempts}: ${a.model} ${a.ok ? "başarılı" : `başarısız (${a.reason})`}`);
    if (attempts > MAX_REQUESTS) throw new Error("İstek sınırı aşıldı.");
  };

  if (process.argv.includes("speaking")) await speaking(onAttempt);
  else if (process.argv.includes("ielts-reading")) await practice("reading", onAttempt);
  else if (process.argv.includes("ielts-listening")) await practice("listening", onAttempt);
  else if (process.argv.includes("writing")) await writing(onAttempt);
  else if (process.argv.includes("reading")) await reading(onAttempt);
  else if (process.argv.includes("video")) await video(onAttempt);
  else if (process.argv.includes("ielts")) await ielts(onAttempt);
  else await phase2a(onAttempt);
  console.log(`Toplam Gemini isteği: ${attempts} (sınır ${MAX_REQUESTS})`);
}

/** Speaking: iki biçim (webm, m4a) tek istekte; transkript bilinen metne yakın olmalı. */
async function speaking(onAttempt: (a: AiAttempt) => void) {
  const dir = path.join(process.cwd(), "e2e", "fixtures");
  const files = [
    { file: "speech.webm", blobType: "audio/webm;codecs=opus" }, // Chrome MediaRecorder
    { file: "speech.m4a", blobType: "audio/mp4" }, // iPhone Safari MediaRecorder
  ].map(({ file, blobType }) => {
    const mediaType = geminiAudioMime(blobType);
    if (!mediaType) throw new Error(`Desteklenmeyen tür: ${blobType}`);
    console.log(`  ${file}: ${blobType} → ${mediaType}`);
    return { data: new Uint8Array(readFileSync(path.join(dir, file))), mediaType };
  }).map((f, i) => ({ ...f, label: `Recording ${i + 1}` }));
  const input = {
    part: "speaking_part1" as const,
    questions: ["What do you usually do at the weekend?", "How do you relax after school?"],
    clip_seconds: [16, 16],
  };
  console.log("1) Speaking Part 1 değerlendirmesi (2 kayıt: webm + m4a, tek istek, CEFR B1)");
  const r = await generateStructured({
    schema: ieltsSpeakingFeedbackSchema,
    system: ieltsSpeakingFeedbackSystem("speaking_part1", "B1"),
    prompt: ieltsSpeakingFeedbackPrompt(input),
    files,
    timeoutMs: 60_000,
    onAttempt,
  });
  const ai = buildSpeakingAi(r.data);
  r.data.transcripts.forEach((t, i) => console.log(`  transkript ${i + 1} (${files[i]?.mediaType}): ${t}`));
  const ok = r.data.transcripts.length === 2 && r.data.transcripts.every((t) => /basketball|robots|weekend/i.test(t));
  console.log(`  iki biçim de anlaşıldı: ${ok ? "EVET" : "HAYIR"}`);
  console.log(
    `  kriterler: ${Object.entries(ai.criteria)
      .map(([k, v]) => `${k} ${v.band}`)
      .join(", ")} → görev bandı ${ai.band} (aşağı yuvarlama)`,
  );
  console.log(`  not: ${ai.comment_tr}`);
  console.log(`  hatalar: ${ai.errors.map((e) => `${e.original} → ${e.corrected}`).join("; ") || "yok"}`);
  if (!ok) process.exitCode = 1;
}

async function practice(kind: "reading" | "listening", onAttempt: (a: AiAttempt) => void) {
  console.log(`1) IELTS ${kind === "reading" ? "Reading" : "Listening"} seti (tek istek, CEFR B1)`);
  if (kind === "reading") {
    const r = await generateStructured({
      schema: ieltsReadingSchema,
      system: ieltsReadingSystem("B1"),
      prompt: ieltsPracticePrompt({ avoid: [] }),
      timeoutMs: 45_000,
      onAttempt,
    });
    const issues = readingIssues(r.data);
    console.log(`  başlık: ${r.data.title}`);
    console.log(`  TFNG: ${r.data.tfng.map((q) => q.answer).join(", ")} · başlıklar: ${r.data.headings.answers.map((a) => `${a.paragraph}=${a.heading}`).join(", ")}`);
    console.log(`  boşluklar: ${r.data.gaps.map((g) => g.answer).join(", ")}`);
    console.log(`  kural sorunları: ${issues.length === 0 ? "yok" : issues.join("; ")}`);
    if (issues.length > 0) process.exitCode = 1;
    return;
  }
  const r = await generateStructured({
    schema: ieltsListeningSchema,
    system: ieltsListeningSystem("B1"),
    prompt: ieltsPracticePrompt({ avoid: [] }),
    timeoutMs: 45_000,
    onAttempt,
  });
  const issues = listeningIssues(r.data);
  console.log(`  başlık: ${r.data.title} · ${r.data.lines.length} satır, konuşmacılar: ${[...new Set(r.data.lines.map((l) => l.speaker))].join("/")}`);
  console.log(`  seçmeli: ${r.data.mcq.map((q) => q.answer).join(", ")} · boşluklar: ${r.data.gaps.map((g) => g.answer).join(", ")}`);
  console.log(`  kural sorunları: ${issues.length === 0 ? "yok" : issues.join("; ")}`);
  if (issues.length > 0) process.exitCode = 1;
}

async function phase2a(onAttempt: (a: AiAttempt) => void) {
  const answers: AnswerCheckItem[] = [
    { id: "1", direction: "en_tr", question: "happy", pos: "adjective", known_answers: ["mutlu"], answer: "sevinçli" },
    { id: "2", direction: "en_tr", question: "happy", pos: "adjective", known_answers: ["mutlu"], answer: "üzgün" },
    { id: "3", direction: "tr_en", question: "büyük", pos: "adjective", known_answers: ["big"], answer: "large" },
  ];
  console.log("1) Toplu cevap kontrolü (3 cevap, tek istek)");
  const a = await generateStructured({ schema: answerCheckSchema, system: ANSWER_CHECK_SYSTEM, prompt: answerCheckPrompt(answers), onAttempt });
  for (const r of a.data.items) console.log(`  #${r.id} kabul=${r.accepted} · ${r.note_tr}`);

  const sentences: SentenceCheckItem[] = [
    { id: "1", target_word: "borrow", meanings: ["ödünç almak"], sentence: "Can I borrow your pen?" },
    { id: "2", target_word: "go", meanings: ["gitmek"], sentence: "She go to school every days" },
  ];
  console.log("2) Cümle kontrolü (2 cümle, tek istek, CEFR A2)");
  const s = await generateStructured({
    schema: sentenceCheckSchema,
    system: sentenceCheckSystem("A2"),
    prompt: sentenceCheckPrompt(sentences),
    onAttempt,
  });
  for (const r of s.data.sentences) {
    console.log(`  #${r.id} ok=${r.ok} puan=${r.score} kelime=${r.word_used_correctly} dilbilgisi=${r.grammar_ok}`);
    console.log(`     düzeltilmiş: ${r.corrected}`);
    console.log(`     açıklama: ${r.explanation_tr}`);
  }
}

const JOURNAL_TEXT = `Last weekend i went to the basketball court with my friends. We played for three hours and i was very tired after the game. My team lose the first match but we won the second one. I think practise every day is the most important thing for a good player. After the game we eat a hamburger and talk about the NBA. My friend say that Stephen Curry is the best shooter in the history, and I agree with him. In the evening I worked on my robot project. It is a small car that follow a black line on the floor. I wrote the code in Python but there was a bug in the motor function. I spended two hours to find the problem. Finally I found it: I used the wrong pin number. When the robot moved correctly I felt very happy. Next week I want to add a distance sensor so the robot can stop before it hit a wall. Writing in English every day is difficult for me, but I believe it will help me in the IELTS exam.`;

async function writing(onAttempt: (a: AiAttempt) => void) {
  const words = countWords(JOURNAL_TEXT);
  const withBand = wantsBand(words);
  console.log(`1) Günlük yazı geri bildirimi (${words} kelime, band=${withBand}, tek istek, CEFR B1)`);
  const j = await generateStructured({
    schema: journalFeedbackSchema,
    system: journalFeedbackSystem("B1", withBand),
    prompt: journalFeedbackPrompt({ title: "My weekend", text: JOURNAL_TEXT, known_words: ["exhausted", "improve", "careful", "achieve"] }),
    onAttempt,
  });
  console.log(`  not: ${j.data.comment_tr}`);
  console.log(`  hatalar (${j.data.errors.length}):`);
  for (const e of j.data.errors) console.log(`   - [${e.category}] ${e.original} → ${e.corrected} · ${e.rule_tr}`);
  console.log(`  daha iyi kelimeler: ${j.data.better_words.map((w) => `${w.original}→${w.suggestion}`).join(", ") || "—"}`);
  console.log(`  band: ${j.data.band ? JSON.stringify(j.data.band) : "yok"}`);

  console.log("2) Hatalarımdan çalış (en sık 3 kategori, tek istek)");
  const categories = [...new Set(j.data.errors.map((e) => e.category))].slice(0, 3);
  const p = await generateStructured({
    schema: errorPracticeSchema,
    system: errorPracticeSystem("B1"),
    prompt: errorPracticePrompt({
      categories,
      examples: j.data.errors.map((e) => ({ category: e.category, original: e.original, corrected: e.corrected, rule_tr: e.rule_tr })),
    }),
    onAttempt,
  });
  for (const [i, q] of p.data.questions.entries()) console.log(`   ${i + 1}. [${q.kind}/${q.category}] ${q.prompt} → ${q.answer}`);
}

const CHAPTER = `Mina lived in a small house near the river. Every evening she carried an old lantern to the garden. The lantern was heavy, but its light was warm and kind. One night the river was very loud. Mina walked to the water and saw a tiny boat. She smiled, because the boat was carrying her lost lantern home.`;

async function reading(onAttempt: (a: AiAttempt) => void) {
  console.log("1) Okuyucu sözlüğü (kelime + cümle, tek istek, CEFR B1)");
  const d = await generateStructured({
    schema: dictionarySchema,
    system: dictionarySystem("B1"),
    prompt: dictionaryPrompt({ word: "carrying", sentence: "She smiled, because the boat was carrying her lost lantern home." }),
    onAttempt,
  });
  console.log(`  kök: ${d.data.lemma} (${d.data.pos}, ${d.data.cefr}) · anlamlar: ${d.data.meanings_tr.join(", ")}`);
  console.log(`  tanım: ${d.data.definition_en}`);
  console.log(`  cümlenin Türkçesi: ${d.data.sentence_tr}`);

  console.log("2) Bölüm özeti kontrolü (tek istek, CEFR B1)");
  const s = await generateStructured({
    schema: readingSummarySchema,
    system: readingSummarySystem("B1"),
    prompt: readingSummaryPrompt({ chapter: CHAPTER, summary: "Mina have a old lantern. One night she find a boat who bring the lantern back." }),
    onAttempt,
  });
  console.log(`  anladı mı: ${s.data.understood} · ${s.data.comment_tr}`);
  console.log(`  düzeltilmiş: ${s.data.corrected}`);
  for (const e of s.data.errors) console.log(`   - [${e.category}] ${e.original} → ${e.corrected} · ${e.rule_tr}`);
}

async function video(onAttempt: (a: AiAttempt) => void) {
  console.log('1) "Ne öğrendin?" kontrolü (tek istek, CEFR B1)');
  const v = await generateStructured({
    schema: videoSummarySchema,
    system: videoSummarySystem("B1"),
    prompt: videoSummaryPrompt({
      title: "Why do we have black holes?",
      text: "I learned that a black hole form when a big star die. Nothing can escape from it, even the light.",
    }),
    onAttempt,
  });
  console.log(`  yorum: ${v.data.comment_tr}`);
  console.log(`  düzeltilmiş: ${v.data.corrected}`);
  for (const e of v.data.errors) console.log(`   - [${e.category}] ${e.original} → ${e.corrected} · ${e.rule_tr}`);

  console.log("2) Konu önerileri (tek istek, CEFR B1)");
  const t = await generateStructured({
    schema: videoTopicsSchema,
    system: videoTopicsSystem("B1"),
    prompt: videoTopicsPrompt({
      categories: [
        { category: "article", seen: 6 },
        { category: "tense", seen: 4 },
        { category: "preposition", seen: 2 },
      ],
      examples: [
        { original: "a apple", corrected: "an apple" },
        { original: "I go yesterday", corrected: "I went yesterday" },
        { original: "in Monday", corrected: "on Monday" },
      ],
      dailyTestAvg: 72,
      readingMinutes7d: 20,
      listening7d: 0,
    }),
    onAttempt,
  });
  const accepted = acceptTopics(t.data);
  console.log(`  adres denetimi: ${accepted ? "temiz (kabul)" : "ADRES BENZERİ İÇERİK VAR (reddedildi)"}`);
  for (const topic of toTopicViews(t.data.topics)) console.log(`   - ${topic.title} · "${topic.query}" · ${topic.reason}
     ${topic.href}`);
}


const IELTS_ESSAY = [
  "Nowadays many people think that schools should teach students how to cook. In my opinion, this is a good idea because cooking is a important life skill and it help young people to live healthy.",
  "Firstly, a lot of teenagers eat fast food every day. If they learn to cook simple meals at school, they can prepare cheaper and more healthy food at home. For example, my friend learned to make soup and salad in a summer course, and now he cook for his family twice a week. This also teach responsibility and planning, because you need to buy ingredients and manage your time.",
  "Secondly, cooking lessons can improve other subjects. Students use maths when they measure ingredients and they learn science when they see how heat change food. Moreover, working together in a kitchen is a good way to develop teamwork and communication skills, which are useful in every job.",
  "On the other hand, some people says that schools already have too many subjects and there is not enough time. They also worry about the cost of kitchens and equipment. However, I believe that even one hour in a week would make a big difference, and schools could share kitchens with local community centres to reduce the cost.",
  "In conclusion, I strongly agree that every school should teach cooking. It helps students to stay healthy, supports other lessons and prepares them for adult life. Governments should give schools the money they need for this.",
].join("\n\n");

async function ielts(onAttempt: (a: AiAttempt) => void) {
  console.log("1) IELTS Task 1 verisi (tek istek; yeniden deneme yok)");
  const d = await generateStructured({
    schema: ieltsTask1DataSchema,
    system: ieltsTask1DataSystem(),
    prompt: ieltsTask1DataPrompt({ chart_type: "bar", avoid: [] }),
    onAttempt,
  });
  console.log(`  ${d.data.chart_type}: ${d.data.title} · ${d.data.categories.length} kategori, ${d.data.series.length} seri`);
  const issues = task1DataIssues(d.data);
  console.log(issues.length === 0 ? "  kurallar: geçti" : `  kurallar: GEÇMEDİ (${issues.join("; ")})`);

  console.log(`2) IELTS Task 2 geri bildirimi (${countWords(IELTS_ESSAY)} kelime, tek istek)`);
  const input = {
    task: "writing_task2" as const,
    question: "Some people think that every school should teach students how to cook. To what extent do you agree or disagree?",
    chart: null,
    paragraphs: splitParagraphs(IELTS_ESSAY),
    word_count: countWords(IELTS_ESSAY),
    min_words: 250,
    minutes_over_time_limit: 0,
  };
  const f = await generateStructured({
    schema: ieltsWritingFeedbackSchema,
    system: ieltsWritingFeedbackSystem("writing_task2", "B1"),
    prompt: ieltsWritingFeedbackPrompt(input),
    onAttempt,
  });
  const fb = buildIeltsFeedback(f.data, IELTS_ESSAY);
  for (const [k, c] of Object.entries(fb.criteria)) console.log(`  ${k}: ${c.band} · ${c.reason_tr} · öneri: ${c.tip_tr}`);
  console.log(`  görev bandı (kodla, 0,5'e aşağı): ${fb.band}`);
  console.log(`  paragraf ${fb.paragraph ? fb.paragraph.index + 1 : "-"}: ${fb.paragraph?.improved.slice(0, 160) ?? ""}…`);
  console.log(`  hatalar: ${fb.errors.map((e) => `${e.original} → ${e.corrected}`).join(" | ")}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
