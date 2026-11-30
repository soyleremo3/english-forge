// Gerçek Gemini ile tek seferlik, küçük elle doğrulama (Aşama 2):
//   npm run ai:smoke
// Tam olarak 2 görev çalışır: 3 belirsiz cevaplık toplu cevap kontrolü + 2 cümlelik cümle kontrolü.
// Fallback olursa model denemesi artabilir; betik sonunda toplam deneme (istek) sayısını yazar.
// Kullanıcı verisine dokunmaz, ai_usage'a yazmaz (oturum yok). Anahtar yazdırılmaz.

import { generateStructured } from "@/lib/ai";
import {
  ANSWER_CHECK_SYSTEM,
  type AnswerCheckItem,
  answerCheckPrompt,
  answerCheckSchema,
} from "@/lib/prompts/answer-check";
import {
  type SentenceCheckItem,
  sentenceCheckPrompt,
  sentenceCheckSchema,
  sentenceCheckSystem,
} from "@/lib/prompts/sentence-check";
import { loadLocalEnv } from "./load-env";

loadLocalEnv();

async function main() {
  if (process.env.AI_MOCK) throw new Error("AI_MOCK açık; gerçek doğrulama için kapat.");
  let attempts = 0;
  const onAttempt = (a: { model: string; ok: boolean; reason?: string }) => {
    attempts += 1;
    console.log(`  deneme ${attempts}: ${a.model} ${a.ok ? "başarılı" : `başarısız (${a.reason})`}`);
  };

  const answers: AnswerCheckItem[] = [
    { id: "1", direction: "en_tr", question: "happy", pos: "adjective", known_answers: ["mutlu"], answer: "sevinçli" },
    { id: "2", direction: "en_tr", question: "happy", pos: "adjective", known_answers: ["mutlu"], answer: "üzgün" },
    { id: "3", direction: "tr_en", question: "büyük", pos: "adjective", known_answers: ["big"], answer: "large" },
  ];
  console.log("1) Toplu cevap kontrolü (3 cevap, tek istek)");
  const a = await generateStructured({
    schema: answerCheckSchema,
    system: ANSWER_CHECK_SYSTEM,
    prompt: answerCheckPrompt(answers),
    onAttempt,
  });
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

  console.log(`Toplam Gemini isteği (model denemesi): ${attempts}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
