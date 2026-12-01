import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, learnerDataBlock, levelLine } from "./common";

// IELTS Speaking konusu (SPEC 9.2): "Yapay zekâ konu üretsin" düğmesi, tek istek. Part 1 için 4 soruluk set,
// Part 2/3 ve 4/3/2 için konu kartı (maddeler + ilgili 4 Part 3 sorusu). Başarısızsa bankadan gelir.

const TOPIC_RULES = `Write it in your own words. Do not copy questions from Cambridge books, past papers or websites.
Choose everyday topics a teenager can talk about without special knowledge: school, hobbies, sport, technology, robots, travel, food, friends, nature, cities, books, films. No politics, religion, war or other sensitive subjects. Do not repeat the topics listed in "avoid".`;

export function ieltsSpeakingPart1System(cefr: string): string {
  return `You write ONE original IELTS Speaking Part 1 practice set for a Turkish teenager.
Return { topic: a short topic name (2-6 words), questions: exactly 4 short, personal, everyday questions about that topic }.
${TOPIC_RULES}

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export function ieltsSpeakingCardSystem(cefr: string): string {
  return `You write ONE original IELTS Speaking Part 2 topic card for a Turkish teenager, plus related Part 3 questions.
Return { topic: one sentence starting with "Describe", points: 4 short prompts (the first three describe what to say, the last starts with "and explain"), part3: exactly 4 discussion questions about wider issues related to the topic }.
${TOPIC_RULES}

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

const q = z.string().trim().min(8).max(300);

export const ieltsSpeakingPart1Schema = z.object({ topic: z.string().trim().min(2).max(80), questions: z.array(q).length(4) }).strict();

export const ieltsSpeakingCardSchema = z
  .object({
    topic: z.string().trim().min(10).max(200),
    points: z.array(z.string().trim().min(3).max(150)).min(3).max(4),
    part3: z.array(q).length(4),
  })
  .strict();

export function ieltsSpeakingTopicPrompt(input: { avoid: string[] }): string {
  return `Write the practice material.\n${learnerDataBlock(input)}`;
}

export function mockSpeakingPart1(): z.infer<typeof ieltsSpeakingPart1Schema> {
  return {
    topic: "Mock topic: Breakfast",
    questions: [
      "What do you usually eat for breakfast?",
      "Did you eat the same breakfast when you were a child?",
      "Do you prefer breakfast at home or outside?",
      "Is breakfast important in your country?",
    ],
  };
}

export function mockSpeakingCard(): z.infer<typeof ieltsSpeakingCardSchema> {
  return {
    topic: "Describe a mock robot you would like to build.",
    points: ["what it would look like", "what it would do", "who would use it", "and explain why you would like to build it"],
    part3: [
      "Will robots do most jobs in the future?",
      "Should children learn to build robots at school?",
      "What are the dangers of robots?",
      "How can robots help older people?",
    ],
  };
}
