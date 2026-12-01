import Link from "next/link";
import { Suspense } from "react";
import { Session432 } from "@/components/speaking/session-432";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { speakingPageState } from "@/lib/ielts/speaking-server";

// 4/3/2 akıcılık egzersizi (SPEC 9.3).
export default function Speaking432Page() {
  return (
    <section className="space-y-4">
      <Link href="/ielts/speaking" className="text-sm text-accent hover:underline">
        ← {tr.ielts.speaking.hubBack}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.ielts.s432.title}</h1>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <Loader />
      </Suspense>
    </section>
  );
}

async function Loader() {
  const { supabase, userId, now } = await requireUser();
  const state = await speakingPageState(supabase, userId, now);
  return <Session432 aiAvailable={state.aiAvailable} noticeAccepted={state.noticeAccepted} />;
}
