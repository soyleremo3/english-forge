import Link from "next/link";
import { Suspense } from "react";
import { ErrorPracticeSession } from "@/components/errors/error-practice-session";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { getStudyDate } from "@/lib/time";

// "Hatalarımdan çalış" (SPEC 7.4): 8 soruluk alıştırma. Bugün'deki "Hata tekrarı" görevi buraya gelir.
export default function ErrorPracticePage() {
  return (
    <section className="space-y-4">
      <Link href="/errors" className="text-sm text-accent hover:underline">
        ← {tr.errorPractice.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.errorPractice.title}</h1>
      <Suspense fallback={<p className="text-muted">{tr.errorPractice.loading}</p>}>
        <PracticeLoader />
      </Suspense>
    </section>
  );
}

async function PracticeLoader() {
  const { now } = await requireUser();
  const date = getStudyDate(now);
  return <ErrorPracticeSession key={date} date={date} />;
}
