import Link from "next/link";
import { PracticeSession } from "@/components/ielts/practice-session";
import { tr } from "@/i18n/tr";

// IELTS Listening alıştırması (SPEC 9.4).
export default function ListeningPracticePage() {
  return (
    <section className="space-y-4">
      <Link href="/ielts" className="text-sm text-accent hover:underline">
        ← {tr.ielts.speaking.back}
      </Link>
      <h1 className="text-2xl font-semibold">{tr.ielts.practice.listening.title}</h1>
      <PracticeSession kind="listening" />
    </section>
  );
}
