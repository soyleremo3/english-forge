import { z } from "zod";
import listeningRaw from "../../../data/ielts-listening.json";
import readingRaw from "../../../data/ielts-reading.json";
import { type ListeningSet, listeningSetSchema, type ReadingSet, readingSetSchema } from "./practice";

// Yerel Reading/Listening bankaları (SPEC 9.4): yapay zekâ kapalıysa ya da geçerli içerik üretemezse kullanılır.
// Özgün metinler; data/ielts-reading.json, data/ielts-listening.json.

const keySchema = z.string().regex(/^[a-z0-9-]{2,60}$/);

export const readingBankSchema = z.object({
  note: z.string(),
  items: z.array(z.object({ key: keySchema, set: readingSetSchema }).strict()).min(3),
});

export const listeningBankSchema = z.object({
  note: z.string(),
  items: z.array(z.object({ key: keySchema, set: listeningSetSchema }).strict()).min(3),
});

export const READING_BANK = readingBankSchema.parse(readingRaw).items;
export const LISTENING_BANK = listeningBankSchema.parse(listeningRaw).items;

function pick<T extends { set: { title: string } }>(items: readonly T[], recent: readonly string[], random: () => number): T {
  const pool = items.filter((i) => !recent.includes(i.set.title));
  const from = pool.length > 0 ? pool : items;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

export function bankReading(recentTitles: readonly string[], random: () => number = Math.random): ReadingSet {
  return pick(READING_BANK, recentTitles, random).set;
}

export function bankListening(recentTitles: readonly string[], random: () => number = Math.random): ListeningSet {
  return pick(LISTENING_BANK, recentTitles, random).set;
}
