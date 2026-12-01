import { z } from "zod";
import task1Raw from "../../../data/ielts-task1.json";
import task2Raw from "../../../data/ielts-task2.json";
import { type Task1Data, task1DataSchema, task1PromptText } from "./chart-data";
import { type Task1Prompt, type Task2Prompt, TASK2_TYPES, type Task2Type } from "./prompt";

// Yerel IELTS bankaları (SPEC 9.1): Task 2 konuları (data/ielts-task2.json, özgün) ve Task 1 yedek verileri
// (data/ielts-task1.json; yapay zekâ kapalıyken ya da geçersiz veri ürettiğinde).

const keySchema = z.string().regex(/^[a-z0-9-]{2,60}$/);

export const task2BankSchema = z.object({
  note: z.string(),
  items: z
    .array(z.object({ key: keySchema, type: z.enum(TASK2_TYPES), text: z.string().min(40).max(600) }).strict())
    .min(30),
});

export const task1BankSchema = z.object({
  note: z.string(),
  items: z.array(z.object({ key: keySchema, data: task1DataSchema }).strict()).min(8),
});

export const TASK2_BANK = task2BankSchema.parse(task2Raw).items;
export const TASK1_BANK = task1BankSchema.parse(task1Raw).items;

/** Son kullanılanlar dışından rastgele seçer; hepsi kullanıldıysa bütün listeden. */
function pick<T>(items: readonly T[], skip: (item: T) => boolean, random: () => number): T {
  const pool = items.filter((i) => !skip(i));
  const from = pool.length > 0 ? pool : items;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

export function bankTask2(recent: readonly string[], random: () => number = Math.random, type?: Task2Type): Task2Prompt {
  const items = type ? TASK2_BANK.filter((i) => i.type === type) : TASK2_BANK;
  const item = pick(items, (i) => recent.includes(i.text), random);
  return { task: "writing_task2", text: item.text, origin: "bank", task2_type: item.type };
}

export function bankTask1Data(recentTitles: readonly string[], random: () => number = Math.random): Task1Data {
  return pick(TASK1_BANK, (i) => recentTitles.includes(i.data.title), random).data;
}

export function task1Prompt(data: Task1Data, origin: "ai" | "bank"): Task1Prompt {
  return { task: "writing_task1", text: task1PromptText(data), origin, chart: data };
}
