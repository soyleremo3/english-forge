import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { JavaJob, JavaRunResult } from "@/lib/ap/java-jobs";

// Java işlerini gerçek JDK ile çalıştırır (AP_SPEC bölüm 9). Yalnızca Node (betik ve testler).

const WIN_ADOPTIUM = String.raw`C:\Program Files\Eclipse Adoptium`;

/** java çalıştırılabilir dosyası: JAVA_HOME, PATH, sonra Windows'taki Temurin 21 kurulumu. javac yoksa sayılmaz. */
export function findJava(): string | null {
  const win = process.platform === "win32";
  const exe = win ? "java.exe" : "java";
  const candidates: string[] = [];
  if (process.env.JAVA_HOME) candidates.push(path.join(process.env.JAVA_HOME, "bin", exe));
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) if (dir) candidates.push(path.join(dir, exe));
  if (win && existsSync(WIN_ADOPTIUM)) {
    for (const d of readdirSync(WIN_ADOPTIUM).filter((n) => n.startsWith("jdk-21")).sort().reverse()) {
      candidates.push(path.join(WIN_ADOPTIUM, d, "bin", exe));
    }
  }
  for (const c of candidates) {
    if (existsSync(c) && existsSync(path.join(path.dirname(c), win ? "javac.exe" : "javac"))) return c;
  }
  return null;
}

/** "OpenJDK Runtime Environment Temurin-21…" satırı */
export function javaVersion(java: string): string {
  const r = spawnSync(java, ["-version"], { encoding: "utf8" });
  const text = r.stderr || r.stdout || "";
  return text.split(/\r?\n/)[1]?.trim() || "unknown";
}

/** İşleri tek JVM'de (scripts/ap-verify/Verifier.java) çalıştırır. */
export function runJavaJobs(java: string, jobs: readonly JavaJob[]): Record<string, JavaRunResult> {
  const root = mkdtempSync(path.join(tmpdir(), "ap-verify-"));
  try {
    const jobsDir = path.join(root, "jobs");
    const work = path.join(root, "work");
    mkdirSync(jobsDir);
    mkdirSync(work);
    for (const job of jobs) {
      const dir = path.join(jobsDir, job.name.replace(/[^\w~-]/g, "_"));
      mkdirSync(dir);
      writeFileSync(path.join(dir, "Main.java"), job.source, "utf8");
      for (const [name, content] of Object.entries(job.files)) {
        const target = path.join(work, name);
        if (existsSync(target) && readFileSync(target, "utf8") !== content) {
          throw new Error(`Aynı adlı farklı dosya: ${name}`);
        }
        writeFileSync(target, content, "utf8");
      }
    }
    const verifier = path.resolve("scripts/ap-verify/Verifier.java");
    const resultFile = path.join(root, "results.tsv");
    execFileSync(java, ["-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", verifier, jobsDir, resultFile], {
      cwd: work,
      stdio: ["ignore", "pipe", "inherit"],
      timeout: 15 * 60 * 1000,
    });
    const results: Record<string, JavaRunResult> = {};
    for (const line of readFileSync(resultFile, "utf8").split(/\r?\n/)) {
      if (!line) continue;
      const [name, status, b64] = line.split("\t");
      results[name] = { status, stdout: Buffer.from(b64 ?? "", "base64").toString("utf8") };
    }
    return results;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
