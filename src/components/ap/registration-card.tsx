import { markRegisteredAction } from "@/app/(app)/ap/actions";
import { tr } from "@/i18n/tr";
import { loadApContent } from "@/lib/ap/content";
import { formatIsoDate } from "@/lib/time";

const t = tr.ap.registration;

/** "AP kaydını tamamla" kartı (docs/AP_SPEC.md 8). Görünürlüğü çağıran karar verir (showRegistration). */
export function RegistrationCard() {
  const { registration } = loadApContent().course;
  return (
    <section
      aria-labelledby="ap-reg-title"
      data-testid="ap-registration"
      className="space-y-3 rounded-2xl border border-warning/40 bg-warning/10 p-5"
    >
      <h2 id="ap-reg-title" className="text-lg font-semibold">
        {t.title}
      </h2>
      <p className="text-sm">{t.body(registration.fee_usd)}</p>
      <p className="font-semibold">{t.lastDay(formatIsoDate(registration.display_last_day))}</p>
      <p className="text-xs text-muted">{t.note}</p>
      <div className="flex flex-wrap gap-3">
        <a
          href={registration.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium"
        >
          {t.open}
        </a>
        <form action={markRegisteredAction}>
          <button
            type="submit"
            data-testid="ap-registered"
            className="min-h-11 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white"
          >
            {t.done}
          </button>
        </form>
      </div>
    </section>
  );
}
