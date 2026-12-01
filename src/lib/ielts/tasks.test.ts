import { describe, expect, it } from "vitest";
import { mockTask1Data } from "@/lib/prompts/ielts-task1-data";
import { draftKey, parseDraft } from "./prompt";
import {
  formatClock,
  ieltsJournalProgress,
  kindToSlug,
  overtimeMinutes,
  overtimeSeconds,
  remainingSeconds,
  slugToKind,
  timeLimitSeconds,
  WRITING_TASKS,
} from "./tasks";

describe("IELTS Writing görevleri (SPEC 9.1)", () => {
  it("Task 1: 20 dk / 150 kelime, Task 2: 40 dk / 250 kelime", () => {
    expect(WRITING_TASKS.writing_task1).toEqual({ minutes: 20, minWords: 150 });
    expect(WRITING_TASKS.writing_task2).toEqual({ minutes: 40, minWords: 250 });
    expect(timeLimitSeconds("writing_task2")).toBe(2400);
  });

  it("adres parçası ↔ tür", () => {
    expect(slugToKind("task1")).toBe("writing_task1");
    expect(slugToKind("task3")).toBeNull();
    expect(slugToKind("toString")).toBeNull();
    expect(kindToSlug("writing_task2")).toBe("task2");
  });

  it("süre aşımı ve saat biçimi", () => {
    expect(overtimeSeconds(1199, 1200)).toBe(0);
    expect(overtimeSeconds(1261.7, 1200)).toBe(61);
    expect(overtimeMinutes(0)).toBe(0);
    expect(overtimeMinutes(1)).toBe(1);
    expect(overtimeMinutes(61)).toBe(2);
    expect(remainingSeconds(100, 1200)).toBe(1100);
    expect(remainingSeconds(1300, 1200)).toBe(0);
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(1199)).toBe("19:59");
    expect(formatClock(4503)).toBe("75:03");
  });

  it("asgari kelimeye ulaşan yazı Günlük yazı görevini tamamlar; XP yalnızca ilk tamamlamada", () => {
    expect(ieltsJournalProgress(undefined, 149, 150)).toEqual({ done: false, count: 0, firstDone: false });
    expect(ieltsJournalProgress(undefined, 150, 150)).toEqual({ done: true, count: 1, firstDone: true });
    // Günlük yazı zaten tamamsa XP yok (ortak havuz)
    expect(ieltsJournalProgress({ done: true, count: 1 }, 300, 250)).toEqual({ done: true, count: 2, firstDone: false });
  });
});

describe("taslak", () => {
  const prompt = {
    task: "writing_task1" as const,
    text: "The line graph below gives information about something useful.",
    origin: "ai" as const,
    chart: mockTask1Data(),
  };
  const draft = { prompt, text: "Hello", elapsedSeconds: 30, savedAt: "2026-12-01T10:00:00.000Z" };

  it("geçerli taslağı okur, başka görevinkini ve bozuğu atar", () => {
    expect(draftKey("writing_task1")).toBe("ef-ielts-draft-v1:writing_task1");
    expect(parseDraft(JSON.stringify(draft), "writing_task1")).toEqual(draft);
    expect(parseDraft(JSON.stringify(draft), "writing_task2")).toBeNull();
    expect(parseDraft("{bozuk", "writing_task1")).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, elapsedSeconds: -1 }), "writing_task1")).toBeNull();
    expect(parseDraft(null, "writing_task1")).toBeNull();
  });
});
