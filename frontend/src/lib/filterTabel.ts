/**
 * Mengambil opsi filter unik yang sudah terurut secara lokal dari daftar baris tabel.
 */
export function opsiDariBaris<T>(
  rows: readonly T[],
  get: (row: T) => string | null | undefined,
): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const val = (get(row) ?? '').trim();
    if (val) set.add(val);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'id'));
}
