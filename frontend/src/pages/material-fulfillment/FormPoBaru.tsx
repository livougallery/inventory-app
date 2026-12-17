import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Trash2, TriangleAlert } from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { Vendor } from '@/pages/Vendors';
import { BarisTambah, TabelItem, TombolTambah } from './PopupPo';
import type { BarisItem, KartuPo, MasterMaterial } from './data-po';
import { itemTanpaMaster, type VendorMaster } from '@/lib/liveSemuaApi';
import { KATEGORI, bisaLanjutPo, itemPoKosong, jenisUntuk } from './data-po';

// ===== Form PO baru =====
//
// Alur membuat PO pertama kali. Berdiri sendiri dari popup, tapi BUKAN
// versinya sendiri: ia memakai `TabelItem`, `BarisTambah`, `TombolTambah`, dan
// `barisKosong` yang sama dengan popup. Itu disengaja — kalau tabel item punya
// dua salinan, keduanya akan berbeda begitu ada yang diubah di satu tempat,
// dan itu persis kelas bug yang paling mahal di halaman ini.
//
// Yang TIDAK ada di sini, dan itu bukan kelupaan:
//
//   - Tombol untuk memindahkan tahap. PO baru SELALU lahir di Proposed
//     (`kartuBaru()` di `data-po.ts:555`), dan majulah lewat popup.
//   - Bagian Dokumen. Tidak ada invoice saat PO masih usulan; bagian itu
//     muncul nanti di tahap Ordered (`bolehUnggah`).
//   - Kolom centang "Datang". Ia cuma hidup di Received, dan `bolehDatang`
//     di bawah sengaja false.

/** Data form yang dipakai `kartuBaru()` — tanpa `id` dan `stage`. */
export type DataPoBaru = Omit<KartuPo, 'id' | 'stage' | 'items'> & { items: BarisItem[] };

const KOSONG = {
  kategori: 'kain',
  jenis: 'Roll',
  noPo: '',
  vendor: '',
  vendorId: null as number | null,
  tglPo: '',
  pic: '',
  inisial: '',
  catatan: '',
  workcodes: [] as string[],
  fotoNota: null,
  buktiBayar: null,
} satisfies Omit<DataPoBaru, 'items'>;

function inisialDari(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Badan form, TANPA `Dialog`.
 *
 * Sama seperti `IsiPopup`: `DialogContent` dirender lewat portal, dan portal
 * tidak ikut muncul di `renderToStaticMarkup`. Kalau form-nya tidak dipisah,
 * smoke test yang merendernya hanya akan melihat `<div></div>` dan semua
 * pemeriksaan isinya akan lulus karena tidak menemukan apa pun.
 */
export function IsiFormPoBaru({
  onSimpan,
  masterMaterial = [],
  vendorList: vendorDariHalaman,
  onBuatMaster,
  galat = null,
}: {
  /** False = gagal tersimpan di server; form tetap terbuka dengan isinya. */
  onSimpan: (data: DataPoBaru) => Promise<boolean> | boolean | void;
  /** @deprecated Batas satu PO per sesi sudah dicabut — PO tersimpan di DB. */
  sudahAda?: boolean;
  masterMaterial?: MasterMaterial[];
  vendorList?: VendorMaster[];
  onBuatMaster?: (item: BarisItem, kategori: string, jenis?: string) => Promise<BarisItem | null>;
  galat?: string | null;
}) {
  const [kategori, setKategori] = useState(KOSONG.kategori);
  const [jenis, setJenis] = useState(KOSONG.jenis);
  const [noPo, setNoPo] = useState('');
  const [vendor, setVendor] = useState('');
  const [vendorId, setVendorId] = useState<number | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [tglPo, setTglPo] = useState('');
  const [pic, setPic] = useState('');
  const [catatan, setCatatan] = useState('');
  const [workcodes, setWorkcodes] = useState<string[]>([]);
  const [workcodeBaru, setWorkcodeBaru] = useState('');
  const [items, setItems] = useState<BarisItem[]>([]);

  // Vendor diambil dari master, bukan diketik. Satu PO = satu vendor (aturan 1
  // di `data-po.ts`), jadi daftar ini juga membatasi: satu PO tidak bisa punya
  // dua vendor berbeda, dan namanya tidak bisa salah ketik lalu tidak
  // nyambung ke tabel vendors.
  const [vendorListSendiri, setVendorList] = useState<Vendor[] | null>(null);
  const vendorList = vendorDariHalaman ?? vendorListSendiri;
  const [vendorGagal, setVendorGagal] = useState<string | null>(null);

  const muatVendor = useCallback(async () => {
    setVendorGagal(null);
    try {
      const json = await apiJson<{ data: Vendor[] }>('/api/vendors');
      setVendorList(json.data);
    } catch (e) {
      setVendorList(null);
      setVendorGagal(e instanceof Error ? e.message : 'Gagal memuat daftar vendor');
    }
  }, []);

  useEffect(() => {
    if (!vendorDariHalaman) void muatVendor();
  }, [muatVendor, vendorDariHalaman]);

  // Kategori menentukan isi baris item (aturan 2 di `data-po.ts`). Mengganti
  // kategori mengosongkan baris dan me-reset jenis — kalau tidak, satu PO bisa
  // diam-diam punya material dari dua kategori, dan kolom "Kategori" di atas
  // jadi berbohong.
  function gantiKategori(v: string | null) {
    if (v === null) return;
    setKategori(v);
    setJenis(jenisUntuk(v)[0] ?? '');
    setItems([]);
  }

  // Kartu sementara untuk `TabelItem`, yang butuh `kartu.kategori` (untuk satuan
  // bawaan dan saringan master) dan `kartu.id` (untuk kunci centang datang).
  // Id-nya konstan dan tidak pernah ikut disimpan.
  const kartuSementara = useMemo<KartuPo>(
    () => ({
      id: 'po-baru',
      stage: 'diajukan',
      kategori,
      jenis,
      noPo,
      vendor,
      vendorId,
      tglPo,
      pic,
      inisial: inisialDari(pic),
      catatan,
      workcodes,
      items,
      fotoNota: null,
      buktiBayar: null,
    }),
    [kategori, jenis, noPo, vendor, vendorId, tglPo, pic, catatan, workcodes, items]
  );

  function tambahWorkcode() {
    const w = workcodeBaru.trim();
    if (!w) return;
    setWorkcodes((lama) => [...lama, w]);
    setWorkcodeBaru('');
  }

  const jenisOpsi = jenisUntuk(kategori);

  // Tanpa item VALID, PO-nya belum berarti apa-apa: tidak ada yang bisa
  // datang, dan popup-nya sendiri menolak membuka tahap berikutnya
  // (`bisaLanjutPo` — bermaterial, qty > 0, bukan baris kosong). Jadi
  // form menolak lebih awal, di tempat yang masih bisa dibatalkan.
  const tanpaMaster = itemTanpaMaster(items);
  const alasanTidakBisaSimpan =
    !noPo.trim() || !vendor
      ? 'No. PO dan Vendor wajib diisi.'
      : tanpaMaster.length > 0
        ? `Material belum nyambung master: ${tanpaMaster.map((b) => b.nama).join(', ')}. Pilih dari saran atau buat master baru di barisnya.`
        : !bisaLanjutPo(items)
          ? 'Tambahkan minimal satu baris material bermaterial dengan qty lebih dari 0.'
          : null;

  return (
    <div className="space-y-3">
      {/* ===== Informasi Pembelian ===== */}
      <div className="space-y-3 rounded-lg border p-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Informasi Pembelian
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Kategori</Label>
            <Select value={kategori} onValueChange={gantiKategori}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KATEGORI.map((k) => (
                  <SelectItem key={k.value} value={k.value}>
                    {k.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="baru-jenis">Jenis</Label>
            {jenisOpsi.length === 0 ? (
              // Product Fulfillment tidak punya Jenis — keputusan owner
              // 4 September. Field dikunci kosong, bukan disembunyikan, supaya
              // layout tidak bergeser saat kategorinya diganti.
              <Input id="baru-jenis" value="" disabled placeholder="Tidak ada jenis" />
            ) : (
              <Select value={jenis} onValueChange={(v) => v !== null && setJenis(v)}>
                <SelectTrigger id="baru-jenis" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {jenisOpsi.map((j) => (
                    <SelectItem key={j} value={j}>
                      {j}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="baru-nopo">No. PO</Label>
            <Input
              id="baru-nopo"
              value={noPo}
              onChange={(e) => setNoPo(e.target.value)}
              placeholder="PO-2026-0009"
            />
          </div>

          {/* Vendor: dari master, bukan teks bebas. */}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="baru-vendor">Vendor</Label>
            {vendorGagal ? (
              <div className="flex items-center gap-2 rounded-md border border-destructive/40 px-3 py-2 text-xs text-destructive">
                <TriangleAlert className="size-3.5 shrink-0" />
                <span className="flex-1">
                  Gagal memuat vendor: {vendorGagal}.{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void muatVendor()}
                  >
                    Coba lagi
                  </button>
                </span>
              </div>
            ) : (
              <Select
                value={vendorId != null ? String(vendorId) : ''}
                onValueChange={(v) => {
                  if (v === null) return;
                  const terpilih = (vendorList ?? []).find((x) => String(x.id) === v);
                  if (terpilih) {
                    setVendor(terpilih.nama);
                    setVendorId(terpilih.id);
                  }
                }}
              >
                <SelectTrigger id="baru-vendor" className="w-full">
                  <SelectValue placeholder={vendorList === null ? 'Memuat vendor…' : 'Pilih vendor'}>
                    {(v: string) => (vendorList ?? []).find((x) => String(x.id) === v)?.nama ?? vendor}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(vendorList ?? []).map((v) => (
                    <SelectItem key={v.id} value={String(v.id)}>
                      {v.nama}
                      <span className="ml-1 text-[11px] text-muted-foreground">
                        {v.tipe_label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="baru-tgl">Tgl PO</Label>
            <Input
              id="baru-tgl"
              value={tglPo}
              onChange={(e) => setTglPo(e.target.value)}
              placeholder="28 Sep 2026"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="baru-pic">PIC</Label>
            <Input id="baru-pic" value={pic} onChange={(e) => setPic(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="baru-catatan">Catatan</Label>
            <Input
              id="baru-catatan"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ===== Workcode ===== */}
      <div className="space-y-2 rounded-lg border p-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Workcode
        </p>
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <tbody>
              {workcodes.map((w) => (
                <tr key={w} className="border-t first:border-t-0">
                  <td className="px-3 py-1.5 text-sm tabular-nums break-all">{w}</td>
                  <td className="w-10 px-2 py-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Hapus workcode ${w}`}
                      onClick={() => setWorkcodes((lama) => lama.filter((x) => x !== w))}
                    >
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              ))}
              {workcodes.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-3 py-3 text-center text-xs text-muted-foreground">
                    Belum ada workcode.
                  </td>
                </tr>
              )}
              <BarisTambah colSpan={2}>
                <TombolTambah label="Tambah Workcode" onClick={tambahWorkcode} />
              </BarisTambah>
            </tbody>
          </table>
        </div>
        <Input
          value={workcodeBaru}
          onChange={(e) => setWorkcodeBaru(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            tambahWorkcode();
          }}
          placeholder="PDFF_CSC-TOP-17_B-00_PRDN"
          aria-label="Workcode baru"
          className="h-8 tabular-nums"
        />
      </div>

      {/* ===== Item Material ===== */}
      <div className="space-y-2 rounded-lg border p-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Item Material
        </p>
        <p className="text-[11px] text-muted-foreground">
          Foto item diunggah setelah PO tersimpan, lewat popup kartunya.
        </p>
        <TabelItem
          kartu={kartuSementara}
          items={items}
          setItems={setItems}
          onstageDatang={[]}
          masterMaterial={masterMaterial}
          // Foto item diunggah setelah PO tersimpan (berkas butuh pemilik
          // kartu+item di server) — lewat popup kartu yang baru dibuat.
          bolehFoto={false}
          onPilihFoto={() => {}}
          onBuatMaster={
            onBuatMaster
              ? (item) =>
                  onBuatMaster(item, kategori, jenis).then((baru) => {
                    if (baru) setItems((lama) => lama.map((x) => (x.key === item.key ? { ...baru, key: x.key } : x)));
                  })
              : undefined
          }
          onDatang={() => {}}
          // Selalu boleh diedit: form ini memang untuk menyusun PO baru, dan
          // belum ada tahap yang bisa dibaca. `bolehDatang` sengaja false —
          // centang "Datang" hanya hidup di Received, dan PO yang baru dibuat
          // belum pernah sampai sana.
          bolehEdit
          bolehDatang={false}
        />
      </div>

      {alasanTidakBisaSimpan && (
        <p className="text-xs text-muted-foreground">{alasanTidakBisaSimpan}</p>
      )}
      {galat && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {galat}
        </p>
      )}

      {/* Baris aksi. Tombol SIMPAN TIDAK memakai `disabled` — di Base UI tombol
          yang disabled masih bisa diklik, dan klik itu akan menelan formnya
          tanpa memberi tahu. Yang dilakukan di sini adalah MENYEMBUNYIKAN
          tombol dan menuliskan alasannya, jadi tidak ada jalan yang terlihat
          tapi tidak berlaku. */}
      {!alasanTidakBisaSimpan && (
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={sibuk}
            onClick={() => {
              setSibuk(true);
              void Promise.resolve(
                onSimpan({
                  kategori,
                  jenis,
                  noPo: noPo.trim(),
                  vendor,
                  vendorId,
                  tglPo: tglPo.trim(),
                  pic: pic.trim(),
                  inisial: inisialDari(pic),
                  catatan: catatan.trim(),
                  workcodes,
                  items: items.filter((b) => !itemPoKosong(b)),
                  fotoNota: null,
                  buktiBayar: null,
                })
              ).finally(() => setSibuk(false));
            }}
          >
            {sibuk ? 'Menyimpan…' : 'Buat PO'}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Judul form, dipisah supaya bisa diuji dari server.
 *
 * Alasan yang sama seperti `judulPopup`: `DialogTitle` hidup di dalam `Dialog`
 * yang dirender lewat portal, jadi tidak ada cara memverifikasinya tanpa
 * membuka form di browser.
 */
export function judulFormPo(): string {
  return 'Pembelian Material Baru';
}

/**
 * Pembungkus `IsiFormPoBaru` — form yang sebenarnya.
 *
 * Satu-satunya tugasnya `Dialog` dan state buka/tutup; seluruh isi ada di
 * `IsiFormPoBaru` supaya bisa dirender tanpa portal.
 */
export default function FormPoBaru({
  terbuka,
  onTutup,
  onSimpan,
  masterMaterial,
  vendorList,
  onBuatMaster,
  galat,
}: {
  terbuka: boolean;
  /** @deprecated Batas satu PO per sesi sudah dicabut. */
  sudahAda?: boolean;
  onTutup: () => void;
  onSimpan: (data: DataPoBaru) => Promise<boolean> | boolean | void;
  masterMaterial?: MasterMaterial[];
  vendorList?: VendorMaster[];
  onBuatMaster?: (item: BarisItem, kategori: string, jenis?: string) => Promise<BarisItem | null>;
  galat?: string | null;
}) {
  return (
    <Dialog
      open={terbuka}
      onOpenChange={(buka) => {
        if (buka) return;
        onTutup();
      }}
    >
      <DialogContent className="max-h-[90vh] gap-3 overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-base">{judulFormPo()}</DialogTitle>
        </DialogHeader>
        <IsiFormPoBaru onSimpan={onSimpan} masterMaterial={masterMaterial} vendorList={vendorList} onBuatMaster={onBuatMaster} galat={galat} />
      </DialogContent>
    </Dialog>
  );
}
