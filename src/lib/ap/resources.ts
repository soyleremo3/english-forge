import type { ApSourceId } from "@/lib/ap/content";

// Kaynaklar sayfasının bağlantıları (docs/AP_SPEC.md 11, docs/AP_SOURCES.md). Adresler AP_SOURCES.md ile aynı tutulur.

export type ApResource = {
  sourceId: ApSourceId;
  /** Belgenin kendi (İngilizce) adı */
  title: string;
  url: string;
  kind: "official" | "auxiliary";
  /** Ek not: eski FRQ uyarısı, doğrulanmadı, kullanıcı beyanı */
  note?: "oldFrq" | "unverified" | "userReported";
};

export const AP_CSA_RESOURCES: readonly ApResource[] = [
  { sourceId: "CB-CED", kind: "official", title: "AP Computer Science A Course and Exam Description (Effective Fall 2025)", url: "https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-course-and-exam-description.pdf" },
  { sourceId: "CB-CLAR", kind: "official", title: "AP Computer Science A Clarifications and Corrections", url: "https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-course-and-exam-description-clarification.pdf" },
  { sourceId: "CB-JQR", kind: "official", title: "AP Computer Science A Java Quick Reference", url: "https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-java-quick-reference.pdf" },
  { sourceId: "CB-PAST", kind: "official", title: "AP Computer Science A Past Exam Questions", url: "https://apcentral.collegeboard.org/courses/ap-computer-science-a/exam/past-exam-questions", note: "oldFrq" },
  { sourceId: "CB-STU", kind: "official", title: "AP Computer Science A Exam (AP Students)", url: "https://apstudents.collegeboard.org/courses/ap-computer-science-a/assessment" },
  { sourceId: "CB-EXAM", kind: "official", title: "AP Computer Science A Exam (AP Central)", url: "https://apcentral.collegeboard.org/courses/ap-computer-science-a/exam" },
  { sourceId: "CB-DATES", kind: "official", title: "AP Exam Dates", url: "https://apstudents.collegeboard.org/exam-dates" },
  { sourceId: "CB-TR", kind: "official", title: "Register for AP Exams in Türkiye", url: "https://apcentral.collegeboard.org/media/pdf/register-for-ap-exams-in-turkey.pdf" },
  { sourceId: "PROM-TR", kind: "official", title: "Prometric: College Board AP Türkiye", url: "https://www.prometric.com/exams/cbaptr", note: "userReported" },
  { sourceId: "CB-BLUEBOOK", kind: "official", title: "Bluebook test previews", url: "https://bluebook.collegeboard.org/students/practice" },
  { sourceId: "CB-SCORE", kind: "official", title: "How Are AP Exams Scored", url: "https://apstudents.collegeboard.org/help-center/how-are-ap-exams-scored" },
  { sourceId: "AUX-CSAWESOME2", kind: "auxiliary", title: "CSAwesome2 (Runestone Academy)", url: "https://runestone.academy/ns/books/published/csawesome2/", note: "unverified" },
];
