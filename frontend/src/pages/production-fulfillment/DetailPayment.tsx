import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { rupiah } from '@/lib/format';
import { FLOW_TRANSAKSI, labelDari } from '@/lib/opsi';
import type { BerkasBukti, KartuPdff } from './data-kanban';
import { JENIS_BUKTI_INVOICE_LOGISTIC, jenisBuktiTahap } from './data-kanban';
import { KotakBukti } from './PopupKartu';

/** Pembayaran yang detailnya dibuka: 'product' = Invoice Product, 'logistic' = Invoice Logistic. */
export type JenisDetailPayment = 'product' | 'logistic';

/**
 * Tampilan stage invoice untuk satu pembayaran — baca saja.
 *
 * Dipakai DUA tempat (fany 2026-11-10): baris Payment di tabel HPP White
 * Label, dan baris Invoice di Finance Validate. Isinya data stage kartu ini
 * sendiri (`tahapAkhir` + `buktiTahap`), bukan angka shipment: yang diklik
 * adalah pembayarannya, jadi yang ditampilkan adalah catatan pembayarannya.
 * `terkunci` di kotak bukti menyembunyikan tombol Unggah/Hapus — ngeditnya
 * tetap di stage invoice-nya.
 *
 * PERHATIKAN sumber buktinya: `bukti` di sini adalah isi `buktiTahap`
 * (store tahap akhir), BUKAN `buktiHpp`. Pernah salah: detail di HPP
 * sempat membaca store HPP, jadi kotak invoice Luna tampil kosong padahal
 * bukti contohnya sudah ada di `BUKTI_TAHAP_CONTOH` — Luna memang belum
 * punya bukti kalkulasi HPP.
 */
export function DetailPayment({
  kartu,
  bukti,
  jenis,
  judul,
  kembaliLabel,
  kembali,
}: {
  kartu: KartuPdff;
  /** Bukti tahap akhir kartu ini — store `buktiTahap`, bukan `buktiHpp`. */
  bukti: Record<string, BerkasBukti[]>;
  jenis: JenisDetailPayment;
  /** Judul yang tampil: pemanggil HPP memakai "Payment …", Finance Validate memakai "Invoice …". */
  judul: string;
  /** Teks tombol kembali: "Kembali ke HPP & Price" / "Kembali ke Finance Validate". */
  kembaliLabel: string;
  kembali: () => void;
}) {
  const tahap = kartu.tahapAkhir ?? {};
  const isProduct = jenis === 'product';
  const jenisBukti = isProduct
    ? jenisBuktiTahap('invoice-product', tahap.flowTransaction ?? '')
    : JENIS_BUKTI_INVOICE_LOGISTIC;
  const baris: { label: string; nilai: string }[] = isProduct
    ? [
        { label: 'Tanggal invoice product', nilai: tahap.dateInvoiceProduct ?? '' },
        {
          label: 'Flow transaksi',
          nilai: labelDari(FLOW_TRANSAKSI, tahap.flowTransaction ?? ''),
        },
        {
          label: 'Total payment',
          nilai:
            tahap.totalPaymentProduct !== undefined
              ? rupiah(tahap.totalPaymentProduct)
              : '',
        },
        { label: 'Tanggal payment', nilai: tahap.datePaymentProduct ?? '' },
      ]
    : [
        { label: 'Kode Shipment Livou', nilai: tahap.kodeShipmentLivou ?? '' },
        { label: 'Tanggal invoice logistic', nilai: tahap.dateInvoiceLogistic ?? '' },
        {
          label: 'Total payment',
          nilai:
            tahap.totalPaymentLogistic !== undefined
              ? rupiah(tahap.totalPaymentLogistic)
              : '',
        },
      ];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={kembali}>
          <ArrowLeft className="size-4" />
          {kembaliLabel}
        </Button>
        <h3 className="text-base font-semibold">{judul}</h3>
      </div>

      <dl className="grid gap-x-4 gap-y-2 rounded-lg border p-3 text-sm sm:grid-cols-2">
        {baris.map((b) => (
          <div key={b.label}>
            <dt className="text-xs text-muted-foreground">{b.label}</dt>
            <dd className="tabular-nums font-medium">{b.nilai || '—'}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-3 sm:grid-cols-2">
        {jenisBukti.map((j) => (
          <KotakBukti
            key={j.id}
            jenis={j.id}
            judul={j.judul}
            terima={j.terima}
            sudahAda={(bukti[j.id]?.length ?? 0) > 0}
            berkas={bukti[j.id] ?? []}
            terkunci
            kartu={kartu}
          />
        ))}
      </div>
    </div>
  );
}
