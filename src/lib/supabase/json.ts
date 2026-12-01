import type { Json } from "./database.types";

/**
 * NOT NULL jsonb kolonlarına yazılan değer. Supabase CLI 3.x bu kolonları `NonNullable<Json>` olarak üretir;
 * uygulama nesnelerini yazarken `as unknown as JsonValue` kullanılır.
 */
export type JsonValue = NonNullable<Json>;
