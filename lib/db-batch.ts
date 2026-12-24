/**
 * Çok satırı tek gidişte okumak ve yazmak için yardımcılar.
 *
 * Günlük iş satır satır yazarken lig başına 2.500 sorgu atıyordu. Veritabanı
 * bir ağ sıçraması uzakta olduğu için sürenin neredeyse tamamı beklemekle
 * geçiyor, görev de süresi dolunca yarıda kesiliyordu. Buradaki işlevler aynı
 * işi tek ifadede yapar: satırlar JSON olarak gider, `jsonb_to_recordset`
 * onları tabloya çevirir.
 */
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";

/** `db` ya da açık bir işlem (transaction). */
export type Exec = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "execute"
>;

/** Ham ifadeyi koşturur, satırları döndürür (iki sürücüde de `rows`). */
export async function execRows<T>(exec: Exec, query: SQL): Promise<T[]> {
  const run = exec as unknown as {
    execute(q: SQL): Promise<{ rows: unknown[] }>;
  };
  return (await run.execute(query)).rows as T[];
}

/** Satırları `v` adıyla kullanılabilecek bir tabloya çevirir. */
export function recordset(
  rows: readonly object[],
  shape: Record<string, string>,
  alias = "v",
): SQL {
  const columns = Object.entries(shape).map(
    ([name, type]) => sql`${sql.identifier(name)} ${sql.raw(type)}`,
  );
  return sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS ${sql.identifier(alias)}(${sql.join(columns, sql`, `)})`;
}

/**
 * Her satırı `id` ile bulur, `keys` alanlarını yazar.
 *
 * Bütün satırlar aynı alanları taşımalı: eksik alan NULL demektir. `guard`,
 * "hâlâ öyleyse yaz" koşuludur (ör. yalnız durumu `active` olanlar). `also`,
 * her satırda aynı olan atamalardır (ör. `goals_season = 0`).
 */
export async function updateRows<T extends PgTable & { id: PgColumn }>(
  exec: Exec,
  table: T,
  rows: ReadonlyArray<{ id: string } & Partial<T["$inferInsert"]>>,
  keys: ReadonlyArray<keyof T["$inferInsert"] & string>,
  guard?: SQL,
  also?: SQL,
): Promise<number> {
  if (rows.length === 0) return 0;
  const columns = getTableColumns(table) as Record<string, PgColumn>;
  const shape: Record<string, string> = { id: "uuid" };
  for (const key of keys) shape[columns[key].name] = columns[key].getSQLType();
  const payload = rows.map((row) => {
    const out: Record<string, unknown> = { id: row.id };
    for (const key of keys) {
      out[columns[key].name] = (row as Record<string, unknown>)[key] ?? null;
    }
    return out;
  });
  const sets = keys.map((key) => {
    const name = sql.identifier(columns[key].name);
    return sql`${name} = v.${name}`;
  });
  const touched = await execRows<{ id: string }>(
    exec,
    sql`UPDATE ${table} SET ${sql.join(also ? [...sets, also] : sets, sql`, `)}
        FROM ${recordset(payload, shape)}
        WHERE ${table.id} = v.id${guard ? sql` AND ${guard}` : sql``}
        RETURNING ${table.id}`,
  );
  return touched.length;
}

const RETRYABLE = new Set(["40P01", "40001"]);

/**
 * İki işlem aynı satırları ters sırayla kilitlerse Postgres birini geri çevirir.
 * Geri çevrilen hiçbir şey yazmamıştır, yeniden denemek güvenlidir.
 */
export async function withRetry<T>(work: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      const code =
        (err as { code?: string })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (attempt >= tries || !code || !RETRYABLE.has(code)) throw err;
    }
  }
}
