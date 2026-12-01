import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UnofficialBadge } from "@/components/ielts/ielts-feedback";
import { SpeakingSession } from "@/components/speaking/speaking-session";
import { tr } from "@/i18n/tr";
import { requireUser } from "@/lib/auth/current-user";
import { speakingPageState } from "@/lib/ielts/speaking-server";
import { speakingSlugToPart } from "@/lib/ielts/tasks";

type Props = { params: Promise<{ part: string }>; searchParams: Promise<{ from?: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// IELTS Speaking Part 1/2/3 (SPEC 9.2): /ielts/speaking/part1|part2|part3. Part 3'te ?from=<Part 2 denemesi> aynı kartı kullanır.
export default function SpeakingPartPage(props: Props) {
  return (
    <section className="space-y-4">
      <Link href="/ielts/speaking" className="text-sm text-accent hover:underline">
        ← {tr.ielts.speaking.hubBack}
      </Link>
      <Suspense fallback={<p className="text-muted">{tr.today.loading}</p>}>
        <SessionLoader {...props} />
      </Suspense>
    </section>
  );
}

async function SessionLoader({ params, searchParams }: Props) {
  const [{ part: slug }, query] = await Promise.all([params, searchParams]);
  const part = speakingSlugToPart(slug);
  if (!part) notFound();
  const from = part === "speaking_part3" && query.from && UUID_RE.test(query.from) ? query.from : undefined;
  const { supabase, userId, now } = await requireUser();
  const state = await speakingPageState(supabase, userId, now);
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">{tr.ielts.kinds[part]}</h1>
        <UnofficialBadge />
      </div>
      <SpeakingSession
        part={part}
        aiAvailable={state.aiAvailable}
        noticeAccepted={state.noticeAccepted}
        fromAttemptId={from}
      />
    </>
  );
}
