import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, learnerDataBlock, levelLine } from "./common";

// "Konu öner" (SPEC 7.3): yapay zekâdan tek bir yazı konusu. Kapalıysa hazır listeden (src/lib/journal-topics.ts).

export function journalTopicSystem(cefr: string): string {
  return `You suggest ONE short, interesting diary or free-writing topic for a Turkish teenager learning English.
Return { topic: one English question or prompt, at most 120 characters, that the learner can answer in 100-200 words }.
Make it personal and concrete (school, hobbies, sports, technology, friends, future plans, travel, books, films). Do not repeat the topics in "recent".

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const journalTopicSchema = z.object({ topic: z.string().min(5).max(200) });

export function journalTopicPrompt(recent: readonly string[]): string {
  return `Suggest a topic.\n${learnerDataBlock({ recent })}`;
}

export function mockJournalTopic(): z.infer<typeof journalTopicSchema> {
  return { topic: "Mock topic: Describe your favourite place in your town." };
}
