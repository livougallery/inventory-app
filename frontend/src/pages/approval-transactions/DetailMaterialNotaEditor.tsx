import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChevronDown, Layers, Plus, Trash2, X } from 'lucide-react';
import { MASTER_MATERIAL, cariMaterial, masterPerKategori } from '@/lib/materialCatalog';
import {
  buatGrupMaterialKosong,
  hitungRingkasanNota,
  tambahVariasiKeGrup,
  type GrupMaterialNota,
} from '@/lib/materialPoHelpers';

const COMPACT_INPUT =
  'h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none focus:ring-2 focus:ring-ring/20';

export default function DetailMaterialNotaEditor({
  kategori,
  grupList,
  onChange,
  nextId,
}: {
  /** 'kain' | 'aksesoris' | 'cmt_cost' | 'semua' */
  kategori: string;
  grupList: GrupMaterialNota[];
  onChange: Dispatch<SetStateAction<GrupMaterialNota[]>>;
  nextId: () => number;
}) {
  const masterOpsi = useMemo(
    () => (kategori === 'semua' ? MASTER_MATERIAL : masterPerKategori(kategori)),
    [kategori]
  );

  const ringkasan = useMemo(() => hitungRingkasanNota(grupList), [grupList]);

  function tambahGrupMaterial() {
    const dipakai = new Set(grupList.map((g) => g.materialId).filter(Boolean));
    const kandidat = masterOpsi.find((m) => !dipakai.has(m.id)) ?? masterOpsi[0];
    onChange((lama) => [
      ...lama,
      buatGrupMaterialKosong(nextId(), kategori === 'semua' ? 'kain' : kategori, nextId(), kandidat),
    ]);
  }

  function pilihMasterMaterial(grupId: number, val: string) {
    if (val === 'custom') {
      onChange((lama) =>
        lama.map((g) =>
          g.id === grupId ? { ...g, materialId: null, kode: '', foto: null } : g
        )
      );
      return;
    }
    const master = cariMaterial(Number(val));
    if (!master) return;
    onChange((lama) =>
      lama.map((g) =>
        g.id === grupId
          ? {
              ...g,
              materialId: master.id,
              kode: master.kode_bahan,
              nama: master.nama,
              satuan: master.satuan,
              foto: master.foto_path,
              variasi: g.variasi.map((v, idx) =>
                idx === 0 && !v.varian ? { ...v, varian: master.varian_list[0] ?? '' } : v
              ),
            }
          : g
      )
    );
  }

  function tambahVariasi(grupId: number) {
    onChange((lama) =>
      lama.map((g) => {
        if (g.id !== grupId) return g;
        const master = cariMaterial(g.materialId);
        return tambahVariasiKeGrup(g, nextId(), master?.varian_list ?? []);
      })
    );
  }

  function updateVariasi(
    grupId: number,
    varId: number,
    patch: Partial<{ varian: string; qty: number; harga: number }>
  ) {
    onChange((lama) =>
      lama.map((g) =>
        g.id === grupId
          ? {
              ...g,
              variasi: g.variasi.map((v) => (v.id === varId ? { ...v, ...patch } : v)),
            }
          : g
      )
    );
  }

  function hapusVariasi(grupId: number, varId: number) {
    onChange((lama) =>
      lama.map((g) =>
        g.id === grupId && g.variasi.length > 1
          ? { ...g, variasi: g.variasi.filter((v) => v.id !== varId) }
          : g
      )
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-muted-foreground" />
          <div>
            <h4 className="text-sm font-semibold text-foreground">
              Detail Material &amp; Variasi (1 Nota)
            </h4>
            <p className="text-xs text-muted-foreground">
              Tambahkan variasi per warna/ukuran pada material yang sama atau tambah material lain di nota ini.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={tambahGrupMaterial}
        >
          <Plus className="mr-1 size-3.5" />
          Tambah Material
        </Button>
      </div>

      <div className="space-y-3">
        {grupList.map((grup, gIdx) => {
          const masterTerpilih = cariMaterial(grup.materialId);
          const subtotalGrup = grup.variasi.reduce((s, v) => s + v.qty * v.harga, 0);

          return (
            <div
              key={grup.id}
              className="space-y-3 rounded-xl border bg-background p-3.5 shadow-2xs"
            >
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-5">
                  <label
                    htmlFor={`mat-pilih-${grup.id}`}
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Material #{gIdx + 1}
                  </label>
                  <div className="relative">
                    <select
                      id={`mat-pilih-${grup.id}`}
                      value={grup.materialId ? String(grup.materialId) : 'custom'}
                      onChange={(e) => pilihMasterMaterial(grup.id, e.target.value)}
                      className={cn(COMPACT_INPUT, 'appearance-none pr-8 cursor-pointer')}
                    >
                      {masterOpsi.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.nama} ({m.kode_bahan})
                        </option>
                      ))}
                      <option value="custom">+ Input nama material manual</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-4">
                  <label
                    htmlFor={`mat-nama-${grup.id}`}
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Nama Material
                  </label>
                  <input
                    id={`mat-nama-${grup.id}`}
                    type="text"
                    value={grup.nama}
                    onChange={(e) =>
                      onChange((lama) =>
                        lama.map((x) => (x.id === grup.id ? { ...x, nama: e.target.value } : x))
                      )
                    }
                    placeholder="Nama bahan / aksesori"
                    className={COMPACT_INPUT}
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor={`mat-satuan-${grup.id}`}
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Satuan
                  </label>
                  <input
                    id={`mat-satuan-${grup.id}`}
                    type="text"
                    value={grup.satuan}
                    onChange={(e) =>
                      onChange((lama) =>
                        lama.map((x) => (x.id === grup.id ? { ...x, satuan: e.target.value } : x))
                      )
                    }
                    placeholder="m / pcs"
                    className={COMPACT_INPUT}
                  />
                </div>

                <div className="flex items-end justify-end sm:col-span-1">
                  {grupList.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Hapus material ${grup.nama || gIdx + 1}`}
                      onClick={() => onChange((lama) => lama.filter((x) => x.id !== grup.id))}
                    >
                      <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-[11px] font-medium text-muted-foreground">
                      <th className="px-2.5 py-2">Variasi (Warna / Ukuran)</th>
                      <th className="w-28 px-2.5 py-2 text-right">
                        Qty ({grup.satuan || 'unit'})
                      </th>
                      <th className="w-40 px-2.5 py-2 text-right">Harga Satuan (IDR)</th>
                      <th className="w-36 px-2.5 py-2 text-right">Subtotal</th>
                      <th className="w-9 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {grup.variasi.map((v, vIdx) => {
                      const subBaris = v.qty * v.harga;
                      const listId = `varian-list-${grup.id}-${v.id}`;
                      return (
                        <tr key={v.id}>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              list={listId}
                              aria-label={`Variasi ${vIdx + 1} ${grup.nama}`}
                              value={v.varian}
                              onChange={(e) =>
                                updateVariasi(grup.id, v.id, { varian: e.target.value })
                              }
                              placeholder="Mis. Black / Ivory / 20cm"
                              className={COMPACT_INPUT}
                            />
                            {masterTerpilih && masterTerpilih.varian_list.length > 0 && (
                              <datalist id={listId}>
                                {masterTerpilih.varian_list.map((opt) => (
                                  <option key={opt} value={opt} />
                                ))}
                              </datalist>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`Qty variasi ${vIdx + 1} ${grup.nama}`}
                              value={v.qty || ''}
                              onChange={(e) =>
                                updateVariasi(grup.id, v.id, {
                                  qty: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              placeholder="0"
                              className={cn(COMPACT_INPUT, 'text-right tabular-nums')}
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step={100}
                              aria-label={`Harga variasi ${vIdx + 1} ${grup.nama}`}
                              value={v.harga || ''}
                              onChange={(e) =>
                                updateVariasi(grup.id, v.id, {
                                  harga: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              placeholder="0"
                              className={cn(COMPACT_INPUT, 'text-right tabular-nums')}
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right font-medium tabular-nums whitespace-nowrap">
                            Rp {subBaris.toLocaleString('id-ID')}
                          </td>
                          <td className="px-1.5 py-2 text-center">
                            {grup.variasi.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Hapus variasi ${v.varian || vIdx + 1}`}
                                onClick={() => hapusVariasi(grup.id, v.id)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                              >
                                <X className="size-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-full text-xs"
                  onClick={() => tambahVariasi(grup.id)}
                >
                  <Plus className="mr-1 size-3.5" />
                  Tambah Variasi
                </Button>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {grup.variasi.length} variasi · Subtotal{' '}
                  <span className="font-semibold text-foreground">
                    Rp {subtotalGrup.toLocaleString('id-ID')}
                  </span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-background px-4 py-2.5">
        <span className="text-xs text-muted-foreground tabular-nums">
          Total 1 Nota: <strong className="text-foreground">{ringkasan.jumlahMaterial}</strong>{' '}
          material · <strong className="text-foreground">{ringkasan.jumlahVariasi}</strong> variasi ·
          Qty <strong className="text-foreground">{ringkasan.totalQty}</strong>
        </span>
        <span className="text-sm font-bold tabular-nums text-foreground">
          Rp {ringkasan.grandTotal.toLocaleString('id-ID')}
        </span>
      </div>
    </div>
  );
}
