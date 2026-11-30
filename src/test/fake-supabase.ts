import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

// Yapay zekâ katmanı testleri için çok küçük sahte Supabase istemcisi:
// zincirleme çağrıları kabul eder, insert/update'leri kaydeder, ai_usage sayımında `usedToday` döner.

export type FakeDb = {
  client: SupabaseClient<Database>;
  inserts: { table: string; row: unknown }[];
  updates: { table: string; values: unknown }[];
  rpcs: { fn: string; args: unknown }[];
};

export function fakeSupabase(options: { usedToday?: number; email?: string } = {}): FakeDb {
  const inserts: FakeDb["inserts"] = [];
  const updates: FakeDb["updates"] = [];
  const from = (table: string) => {
    let op: "select" | "insert" | "update" = "select";
    const builder: Record<string, unknown> = {};
    const chain = () => builder;
    Object.assign(builder, {
      select: chain,
      eq: chain,
      is: chain,
      in: chain,
      insert: (row: unknown) => {
        op = "insert";
        inserts.push({ table, row });
        return builder;
      },
      update: (values: unknown) => {
        op = "update";
        updates.push({ table, values });
        return builder;
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
        const value =
          table === "ai_usage" && op === "select"
            ? { count: options.usedToday ?? 0, error: null }
            : { data: [], error: null };
        return Promise.resolve(value).then(resolve, reject);
      },
    });
    return builder;
  };
  const auth = { getClaims: async () => ({ data: { claims: { sub: "u1", email: options.email ?? "ad@example.com" } }, error: null }) };
  const rpcs: { fn: string; args: unknown }[] = [];
  const rpc = (fn: string, args: unknown) => {
    rpcs.push({ fn, args });
    return Promise.resolve({ data: null, error: null });
  };
  return { client: { from, auth, rpc } as unknown as SupabaseClient<Database>, inserts, updates, rpcs };
}
