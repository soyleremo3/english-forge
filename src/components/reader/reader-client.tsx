"use client";

import dynamic from "next/dynamic";
import { tr } from "@/i18n/tr";
import type { ReaderProps } from "./reader";

// Okuyucu (foliate-js, pdf.js) yalnızca tarayıcıda ve yalnızca /read/[id]'de yüklenir; ana pakete girmez.
const Reader = dynamic(() => import("./reader").then((m) => m.Reader), {
  ssr: false,
  loading: () => <p className="text-muted">{tr.reader.loading}</p>,
});

export function ReaderClient(props: ReaderProps) {
  return <Reader {...props} />;
}
