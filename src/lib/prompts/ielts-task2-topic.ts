import { z } from "zod";
import type { Task2Type } from "@/lib/ielts/prompt";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, learnerDataBlock, levelLine } from "./common";

// IELTS Writing Task 2 konusu (SPEC 9.1): "Yapay zekâ konu üretsin" düğmesi, tek istek. Tür kodla seçilir.

const TYPE_HINTS: Record<Task2Type, string> = {
  opinion: 'an opinion essay: a statement, then "To what extent do you agree or disagree?"',
  discussion: 'a discussion essay: two opposing views, then "Discuss both views and give your own opinion."',
  problem_solution: "a problem-solution essay: a situation, then ask for the causes or problems and possible solutions.",
  advantages_disadvantages:
    'an advantages-disadvantages essay: a trend, then "Do the advantages outweigh the disadvantages?" or ask for both.',
  two_part: "a two-part question essay: a situation, then two different direct questions.",
};

export function ieltsTask2TopicSystem(cefr: string): string {
  return `You write ONE original IELTS Writing Task 2 practice question for a Turkish teenager preparing for IELTS Academic.
Return { text }: the full question in English (40-450 characters), written in your own words. Do not copy questions from Cambridge books, past papers or websites.
The question type is given in "task2_type":
${Object.entries(TYPE_HINTS)
  .map(([k, v]) => `- ${k}: ${v}`)
  .join("\n")}
Choose a general topic people can discuss without special knowledge: education, technology, environment, cities, work, health, sport, media, travel, science, culture, family. No politics, religion, war or other sensitive subjects. Do not repeat the ideas listed in "avoid".

${levelLine(cefr)}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const ieltsTask2TopicSchema = z.object({ text: z.string().trim().min(40).max(600) }).strict();

export function ieltsTask2TopicPrompt(input: { task2_type: Task2Type; avoid: string[] }): string {
  return `Write the question.\n${learnerDataBlock(input)}`;
}

export function mockTask2Topic(): z.infer<typeof ieltsTask2TopicSchema> {
  return {
    text: "Mock topic: Some people think that every school should teach students how to cook. To what extent do you agree or disagree?",
  };
}
