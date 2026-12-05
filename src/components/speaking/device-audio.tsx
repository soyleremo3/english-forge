"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { acceptSpeakingNoticeAction, requestSpeakingEvalAction } from "@/app/(app)/ielts/speaking/actions";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { EvalStatus } from "@/lib/ielts/speaking-server";
import { getAttemptAudio } from "@/lib/speaking/local-audio";
import { SpeakingNotice } from "./speaking-notice";
import { audioFormData } from "./submit";

const t = tr.ielts.speaking.result;

/** Bu cihazdaki kayıtlar (IndexedDB) yüklenir; yoksa null. Sayfa kapanınca nesne adresleri bırakılır. */
function useDeviceAudio(attemptId: string): { loaded: boolean; blobs: Blob[] | null; urls: string[] } {
  const [state, setState] = useState<{ loaded: boolean; blobs: Blob[] | null; urls: string[] }>({
    loaded: false,
    blobs: null,
    urls: [],
  });
  useEffect(() => {
    let alive = true;
    let urls: string[] = [];
    void getAttemptAudio(attemptId).then((blobs) => {
      if (!alive) return;
      urls = blobs ? blobs.map((b) => URL.createObjectURL(b)) : [];
      setState({ loaded: true, blobs, urls });
    });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attemptId]);
  return state;
}

/** Soru başına kayıt oynatıcısı (yalnızca kaydedildiği cihazda, SPEC 9.2). */
export function DeviceAudioList({ attemptId, labels }: { attemptId: string; labels: string[] }) {
  const { loaded, urls } = useDeviceAudio(attemptId);
  if (!loaded) return null;
  if (urls.length === 0) return <p className="text-xs text-muted" data-testid="audio-missing">{t.audioMissing}</p>;
  return (
    <div className="space-y-2" data-testid="device-audio">
      <p className="text-xs text-muted">{t.audioHere}</p>
      {urls.map((u, i) => (
        <div key={u} className="space-y-1">
          <p className="text-sm" lang="en">
            {labels[i]}
          </p>
          <audio controls src={u} className="w-full">
            <track kind="captions" />
          </audio>
        </div>
      ))}
    </div>
  );
}

function message(reason: Exclude<EvalStatus, { ok: true }>["reason"]): string {
  const a = tr.ielts.attempt;
  if (reason === "disabled") return a.aiOff;
  if (reason === "notice") return t.notice;
  if (reason === "audio") return t.audioInvalid;
  return aiFailText(reason, a.saved);
}

/** Sonradan değerlendirme: ses bu cihazdaysa gönderilir (bilgi notu gerekirse önce gösterilir). */
export function RequestSpeakingEval({
  attemptId,
  noticeAccepted,
  initialReason,
}: {
  attemptId: string;
  noticeAccepted: boolean;
  initialReason?: Exclude<EvalStatus, { ok: true }>["reason"];
}) {
  const router = useRouter();
  const { loaded, blobs } = useDeviceAudio(attemptId);
  const [reason, setReason] = useState(initialReason);
  const [showNotice, setShowNotice] = useState(false);
  const [accepted, setAccepted] = useState(noticeAccepted);
  const [pending, startTransition] = useTransition();

  if (!loaded) return null;
  if (!blobs) return <p className="text-sm text-muted">{t.requestNeedsAudio}</p>;

  const send = () => {
    setReason(undefined);
    startTransition(async () => {
      if (!accepted) {
        const ok = await acceptSpeakingNoticeAction();
        if (!ok.ok) {
          setReason("unavailable");
          return;
        }
        setAccepted(true);
      }
      setShowNotice(false);
      const form = audioFormData(blobs.map((blob) => ({ blob })));
      form.set("id", attemptId);
      const res = await requestSpeakingEvalAction(form);
      if (!res.ok) {
        setReason(res.reason);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      {reason && (
        <p role="alert" className="rounded-xl bg-warning/10 px-4 py-3 text-sm">
          {message(reason)}
        </p>
      )}
      <p className="text-sm text-muted">{t.requestHint}</p>
      {showNotice ? (
        <SpeakingNotice onAccept={send} onDecline={() => setShowNotice(false)} pending={pending} />
      ) : (
        <button
          type="button"
          onClick={() => (accepted ? send() : setShowNotice(true))}
          disabled={pending}
          className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? tr.ielts.speaking.sending : t.request}
        </button>
      )}
    </div>
  );
}
