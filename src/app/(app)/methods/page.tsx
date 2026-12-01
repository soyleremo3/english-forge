import Link from "next/link";
import { tr } from "@/i18n/tr";

const T = tr.methods;

// Yöntemler (SPEC 10): statik sayfa, kısa ve uygulanabilir kurallar. Çalış sayfasındaki "Rehber" grubundan açılır;
// alt menüde Çalış seçili görünür (nav-items.ts).
export default function MethodsPage() {
  return (
    <div className="space-y-5">
      <Link href="/study" className="text-sm text-accent hover:underline">
        ← {T.back}
      </Link>
      <h1 className="text-2xl font-semibold">{T.title}</h1>
      <p className="text-muted">{T.intro}</p>
      {T.sections.map((section) => (
        <section key={section.title} className="space-y-2 rounded-2xl border border-border bg-surface p-4 leading-relaxed">
          <h2 className="text-lg font-semibold">{section.title}</h2>
          <ul className="list-disc space-y-2 pl-5">
            {section.items.map((item) => (
              <li key={item} className="break-words">
                {item}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
