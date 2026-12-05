import Link from "next/link";
import { Suspense } from "react";
import { RegistrationCard } from "@/components/ap/registration-card";
import { tr } from "@/i18n/tr";
import { loadApHome } from "@/lib/ap/ap-server";
import { loadApContent } from "@/lib/ap/content";
import { dailyTargets, daysUntil } from "@/lib/ap/plan";
import { requireUser } from "@/lib/auth/current-user";
import { formatIsoDate, getStudyDate } from "@/lib/time";

const t = tr.ap;

// AP ana ekranı (docs/AP_SPEC.md 6): geri sayım, kayıt hatırlatması, haftanın planı, ünite ilerlemesi, son doğrulama.
async function ApHomePageContent() {
  const { supabase, userId, now } = await requireUser();
  const home = await loadApHome(supabase, userId, now);
  const { course } = loadApContent();
  const today = getStudyDate(now);
  const days = daysUntil(today, home.examDate);
  const targets = dailyTargets(home.settings.ap_daily_minutes);
  const unitTitle = (id: number) => course.units.find((u) => u.id === id)?.title_tr ?? "";

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <Link href="/study" className="text-sm text-accent">
          ← {t.backStudy}
        </Link>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="text-3xl font-semibold tabular-nums text-accent" data-testid="ap-countdown">
          {t.countdown(days)}
        </p>
        <p className="text-sm">{t.examLine(formatIsoDate(home.examDate))}</p>
        <p className="text-xs text-muted">{t.examTimeNote}</p>
      </div>

      {home.showRegistration && <RegistrationCard />}

      <section className="space-y-2 rounded-2xl border border-border bg-surface p-5" data-testid="ap-week">
        <h2 className="text-lg font-semibold">{t.weekTitle}</h2>
        <p className="font-medium">
          {home.week?.kind === "unit" && home.week.unit ? t.weekUnit(home.week.unit, unitTitle(home.week.unit)) : t.weekMock}
        </p>
        <p className="text-sm text-muted">{t.weekTargets(home.settings.ap_daily_minutes, targets.questions, targets.cards)}</p>
      </section>

      <ul className="grid gap-2 sm:grid-cols-2">
        <NavCard href="/ap/cards" title={t.cardsTitle} hint={t.cardsLine(home.cards.due, home.cards.learned, home.cards.total)} />
        <NavCard href="/ap/practice" title={t.practiceTitle} hint={tr.studyHub.items.apPractice.hint} />
        <NavCard href="/ap/mistakes" title={t.mistakesTitle} hint={t.mistakesLine(home.mistakesCount)} />
        <NavCard href="/ap/resources" title={t.resourcesTitle} hint={tr.studyHub.items.apResources.hint} />
      </ul>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t.unitsTitle}</h2>
        <ul className="space-y-2">
          {home.units.map((u) => (
            <li key={u.id} className="space-y-1 rounded-xl border border-border bg-surface p-4" data-testid={`ap-unit-${u.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">
                  {u.id}. {u.title}
                </span>
                <span className="text-xs text-muted">{t.unitWeight(u.weight[0], u.weight[1])}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
                <div className="h-full bg-accent" style={{ width: `${u.total ? Math.round((u.seen / u.total) * 100) : 0}%` }} />
              </div>
              <p className="text-sm text-muted">
                {t.unitLine(u.seen, u.total)}
                {u.recentAccuracy !== null && ` · ${t.unitAccuracy(Math.round(u.recentAccuracy * 100))}`}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t.planTitle}</h2>
        <p className="text-sm text-muted">{t.planHint}</p>
        <ol className="grid gap-1 text-sm sm:grid-cols-2" data-testid="ap-plan">
          {home.plan.map((w) => (
            <li
              key={w.index}
              className={`flex flex-wrap justify-between gap-x-2 rounded-lg px-3 py-1.5 ${w.index === home.week?.index ? "bg-accent-soft font-medium" : ""}`}
            >
              <span>{t.planWeek(w.index + 1, formatIsoDate(w.start, "short"))}</span>
              <span className="text-muted">{w.kind === "unit" && w.unit ? t.weekUnit(w.unit, unitTitle(w.unit)) : t.weekMock}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="space-y-1 text-xs text-muted">
        <p data-testid="ap-last-verified">{t.lastVerified(formatIsoDate(course.last_verified))}</p>
        <p>{t.estimateNote}</p>
      </footer>
    </section>
  );
}

function NavCard({ href, title, hint }: { href: string; title: string; hint: string }) {
  return (
    <li>
      <Link href={href} className="block rounded-xl border border-border bg-surface p-4 hover:bg-surface-hover">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </Link>
    </li>
  );
}

// Kullanıcıya özel veri Suspense içinde okunur (Cache Components; Bugün sayfasındaki desen).
export default function ApHomePage() {
  return (
    <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
      <ApHomePageContent />
    </Suspense>
  );
}
