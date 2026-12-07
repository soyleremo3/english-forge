import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { buildTaskViews, dayProgress, requiredTodayTasks } from "./tasks";

// Bugün → Almanca görevi (docs/DE_SPEC.md 9). İngilizce görev kuralları tasks.test.ts'de, değişmeden.

const base = { dueCount: 0, settings: DEFAULT_SETTINGS };
const german = { dueCount: 0, reviewCap: 40, dailyNew: 5 };
const plan = { groups: [[1, 2, 3, 4, 5]], completed: [0] };
const progress = (patch: object) => ({ done: false, count: 0, reviewsDone: 0, practiced: false, minutes: 0, extraXp: 0, finishXp: false, ...patch });

describe("Almanca görevi", () => {
  it("Almanca bağlamı yoksa görünmez (İngilizce akış aynı)", () => {
    expect(buildTaskViews({}, base).some((v) => v.key === "german")).toBe(false);
  });

  it("bağlam varsa görünür; plan + tekrar + alıştırma bitince tamam", () => {
    const open = buildTaskViews({ german: progress({ plan }) }, { ...base, german });
    expect(open.find((v) => v.key === "german")).toMatchObject({ status: "in_progress", href: "/german", count: 5 });
    const done = buildTaskViews({ german: progress({ plan, practiced: true }) }, { ...base, german });
    expect(done.find((v) => v.key === "german")?.status).toBe("done");
  });

  it("vadesi gelen kart varken görev bitmez", () => {
    const views = buildTaskViews({ german: progress({ plan, practiced: true }) }, { ...base, german: { ...german, dueCount: 3 } });
    expect(views.find((v) => v.key === "german")?.status).toBe("in_progress");
  });

  it("de_required açıkken zorunlu listeye eklenir, kapalıyken eklenmez", () => {
    expect(requiredTodayTasks({ required_tasks: ["review"], de_required: true })).toEqual(["review", "german"]);
    expect(requiredTodayTasks({ required_tasks: ["review"], de_required: false })).toEqual(["review"]);
  });

  it("zorunlu Almanca görevi bitmeden gün tamamlanmaz", () => {
    const views = buildTaskViews({ german: progress({ plan }) }, { ...base, german });
    expect(dayProgress(views, ["review", "german"])).toEqual({ done: 1, total: 2, complete: false });
    expect(dayProgress(views, ["review"]).complete).toBe(true);
  });
});
