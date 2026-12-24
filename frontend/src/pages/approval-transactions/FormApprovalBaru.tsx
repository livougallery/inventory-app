import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  FLOW_TRANSAKSI_APPROVAL,
  KARTU_APPROVAL_CONTOH,
  OPSI_DIVISION,
  OPSI_MAIN_CATEGORY,
  OPSI_PAYMENT_TYPE,
  OPSI_SUB_CATEGORY,
  OPSI_TYPE,
  flowMetaApproval,
  hitungAmountApproval,
  inferFlowDariPaymentType,
  stageMetaApproval,
  todayIsoApproval,
  type FlowTransaksiId,
  type InputApprovalBaru,
  type KartuApproval,
} from '@/lib/approvalStore';
import {
  MASTER_MATERIAL,
  PIC,
  jenisUntuk,
  masterPerKategori,
} from '@/lib/materialCatalog';
import {
  buatGrupMaterialKosong,
  daftarPicUnik,
  daftarVendorFallback,
  flattenGrupKeBarisItem,
  generateNextNoPo,
  hitungRingkasanNota,
  todayIsoDate,
  type GrupMaterialNota,
} from '@/lib/materialPoHelpers';
import { ArrowRight, ChevronDown, FileCheck2, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import DetailMaterialNotaEditor from './DetailMaterialNotaEditor';

const PILL_CONTROL =
  'h-10 w-full rounded-full border border-input bg-background px-4 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none focus:ring-2 focus:ring-ring/20';

const PILL_SELECT = cn(PILL_CONTROL, 'appearance-none pr-10 cursor-pointer');

function kategoriMaterialDariSub(subCategory: string): string {
  const s = subCategory.trim().toUpperCase();
  if (s === 'KAIN') return 'kain';
  if (s === 'AKSESORIS') return 'aksesoris';
  if (s === 'PRODUCT FULFILLMENT') return 'cmt_cost';
  return 'semua';
}

export default function FormApprovalBaru({
  nilaiAwal,
  existingNoPos,
  existingApprovals,
  onSimpan,
  onBatal,
  submitLabel = 'Submit Approval Request',
}: {
  nilaiAwal?: Partial<InputApprovalBaru>;
  existingNoPos?: readonly string[];
  existingApprovals?: readonly KartuApproval[];
  onSimpan: (data: InputApprovalBaru) => void;
  onBatal?: () => void;
  submitLabel?: string;
}) {
  const idCounterRef = useRef(20);
  const nextId = () => {
    idCounterRef.current += 1;
    return idCounterRef.current;
  };

  const sumberKartu = existingApprovals ?? KARTU_APPROVAL_CONTOH;
  const noPoOtomatis = useMemo(
    () =>
      generateNextNoPo(
        existingNoPos ??
          sumberKartu.map((k) => k.noPo).filter((n): n is string => Boolean(n))
      ),
    [existingNoPos, sumberKartu]
  );
  const vendorOptions = useMemo(() => daftarVendorFallback(sumberKartu, null), [sumberKartu]);
  const picOptions = useMemo(() => daftarPicUnik(PIC), []);

  const [tanggal, setTanggal] = useState(nilaiAwal?.tanggal || todayIsoApproval());
  const [type, setType] = useState(nilaiAwal?.type || 'Procurement');
  const [division, setDivision] = useState(nilaiAwal?.division || 'PRODUCT');
  const [mainCategory, setMainCategory] = useState(nilaiAwal?.mainCategory || 'PRODUCTION');
  const [subCategory, setSubCategory] = useState(nilaiAwal?.subCategory || 'INHOUSE');
  const [jenisMaterial, setJenisMaterial] = useState(nilaiAwal?.jenisMaterial || '');
  const [item, setItem] = useState(nilaiAwal?.item || '');
  const [vendor, setVendor] = useState(nilaiAwal?.vendor || '');
  const [pic, setPic] = useState(nilaiAwal?.pic || picOptions[0] || 'Jan Chun Siong');
  const [qtyStr, setQtyStr] = useState(() => {
    if (nilaiAwal?.qty && nilaiAwal.qty > 0) return String(nilaiAwal.qty);
    if (nilaiAwal?.amount && nilaiAwal.amount > 0) return '1';
    return '';
  });
  const [pricePerQtyStr, setPricePerQtyStr] = useState(() => {
    if (nilaiAwal?.pricePerQty && nilaiAwal.pricePerQty > 0) return String(nilaiAwal.pricePerQty);
    if (nilaiAwal?.amount && nilaiAwal.amount > 0) {
      const q = nilaiAwal.qty && nilaiAwal.qty > 0 ? nilaiAwal.qty : 1;
      return String(Math.round(nilaiAwal.amount / q));
    }
    return '';
  });
  const [paymentType, setPaymentType] = useState(nilaiAwal?.paymentType || 'Transfer');
  const [flowTransaksi, setFlowTransaksi] = useState<FlowTransaksiId>(() =>
    inferFlowDariPaymentType(nilaiAwal?.paymentType, nilaiAwal?.flowTransaksi)
  );
  const [notes, setNotes] = useState(nilaiAwal?.notes || '');
  const [invoiceName, setInvoiceName] = useState<string | null>(nilaiAwal?.invoiceName ?? null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(nilaiAwal?.invoiceUrl ?? null);

  const [noPo] = useState(nilaiAwal?.noPo || noPoOtomatis);
  const [tglPoIso, setTglPoIso] = useState(nilaiAwal?.tglPo || todayIsoDate());
  const [workcodes, setWorkcodes] = useState<string[]>(() => {
    const awal = [...(nilaiAwal?.workcodes ?? []), ...(nilaiAwal?.workcode ? [nilaiAwal.workcode] : [])]
      .map((w) => w.trim())
      .filter((w, i, arr) => w !== '' && arr.indexOf(w) === i);
    return awal;
  });
  const [workcodeBaru, setWorkcodeBaru] = useState('');

  const [grupList, setGrupList] = useState<GrupMaterialNota[]>(() => {
    const katAwal = kategoriMaterialDariSub(nilaiAwal?.subCategory || 'KAIN');
    const daftarMaster = katAwal === 'semua' ? MASTER_MATERIAL : masterPerKategori(katAwal);
    return [buatGrupMaterialKosong(1, katAwal === 'semua' ? 'kain' : katAwal, 2, daftarMaster[0])];
  });

  const [error, setError] = useState<string | null>(null);

  const isMaterial = mainCategory === 'MATERIAL';
  const kategoriEditor = kategoriMaterialDariSub(subCategory);
  const opsiJenisMaterial = useMemo(
    () => (kategoriEditor === 'semua' ? [] : jenisUntuk(kategoriEditor)),
    [kategoriEditor]
  );
  const ringkasanNota = useMemo(() => hitungRingkasanNota(grupList), [grupList]);

  const subCategoryOptions = (OPSI_SUB_CATEGORY as readonly string[]).includes(subCategory)
    ? OPSI_SUB_CATEGORY
    : [subCategory, ...OPSI_SUB_CATEGORY];

  function handleGantiMainCategory(nextMain: string) {
    setMainCategory(nextMain);
    if (nextMain === 'MATERIAL') {
      const nextSub =
        subCategory === 'AKSESORIS' || subCategory === 'KAIN' || subCategory === 'PRODUCT FULFILLMENT'
          ? subCategory
          : 'KAIN';
      setSubCategory(nextSub);
      const kat = kategoriMaterialDariSub(nextSub);
      setJenisMaterial(jenisUntuk(kat)[0] ?? '');
      const masterPertama = kat === 'semua' ? MASTER_MATERIAL[0] : masterPerKategori(kat)[0];
      setGrupList([
        buatGrupMaterialKosong(nextId(), kat === 'semua' ? 'kain' : kat, nextId(), masterPertama),
      ]);
    }
  }

  function handleGantiSubCategory(nextSub: string) {
    setSubCategory(nextSub);
    if (mainCategory === 'MATERIAL') {
      const kat = kategoriMaterialDariSub(nextSub);
      setJenisMaterial(jenisUntuk(kat)[0] ?? '');
      const masterPertama = kat === 'semua' ? MASTER_MATERIAL[0] : masterPerKategori(kat)[0];
      setGrupList([
        buatGrupMaterialKosong(nextId(), kat === 'semua' ? 'kain' : kat, nextId(), masterPertama),
      ]);
    }
  }

  function tambahWorkcode() {
    const w = workcodeBaru.trim();
    if (!w) return;
    if (!workcodes.includes(w)) {
      setWorkcodes((lama) => [...lama, w]);
    }
    setWorkcodeBaru('');
  }

  const qtyAngka = qtyStr.trim() === '' ? 0 : Number(qtyStr);
  const pricePerQtyAngka = pricePerQtyStr.trim() === '' ? 0 : Number(pricePerQtyStr);
  const amountDariQtyHarga = hitungAmountApproval(qtyAngka, pricePerQtyAngka);

  const effectiveAmount = isMaterial ? ringkasanNota.grandTotal : amountDariQtyHarga;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedVendor = vendor.trim();

    if (!tanggal) {
      setError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (!cleanedVendor) {
      setError('Vendor wajib diisi.');
      return;
    }

    let materialItems: InputApprovalBaru['materialItems'];
    if (isMaterial) {
      const flat = flattenGrupKeBarisItem(grupList);
      if (flat.length === 0 || !flat.some((b) => b.qty > 0)) {
        setError('Isi minimal satu material dan Qty variasi lebih dari 0 pada Detail Material & Variasi.');
        return;
      }
      materialItems = flat.map((b) => ({
        kode: b.kode,
        nama: b.nama,
        varian: b.varian,
        satuan: b.satuan,
        qty: b.qty,
        harga: b.harga,
        datang: false,
      }));
    } else if (!Number.isFinite(qtyAngka) || qtyAngka <= 0 || !Number.isFinite(pricePerQtyAngka) || pricePerQtyAngka <= 0) {
      setError('Qty dan Price / Qty wajib diisi lebih dari 0 agar Amount (IDR) terhitung otomatis.');
      return;
    }

    if (!Number.isFinite(effectiveAmount) || effectiveAmount <= 0) {
      setError('Amount (IDR) wajib lebih dari 0.');
      return;
    }

    const ringkasItemMaterial =
      materialItems && materialItems.length > 0
        ? [...new Set(materialItems.map((m) => m.nama))].join(', ')
        : '';

    const itemFinal = item.trim() || ringkasItemMaterial || '-';
    const judulFinal =
      nilaiAwal?.judul ||
      (isMaterial ? noPo : itemFinal !== '-' ? itemFinal : `${cleanedVendor} - ${mainCategory}`);

    setError(null);
    onSimpan({
      judul: judulFinal,
      tanggal,
      type,
      division,
      mainCategory,
      subCategory,
      jenisMaterial: isMaterial ? jenisMaterial || undefined : undefined,
      item: itemFinal,
      vendor: cleanedVendor,
      qty: isMaterial ? undefined : qtyAngka,
      pricePerQty: isMaterial ? undefined : Math.round(pricePerQtyAngka),
      amount: effectiveAmount,
      paymentType,
      flowTransaksi,
      notes: notes.trim(),
      pic,
      invoiceName,
      invoiceUrl,
      kartuId: nilaiAwal?.kartuId,
      workcode: workcodes[0] ?? nilaiAwal?.workcode,
      workcodes,
      noPo: noPo.trim() || undefined,
      tglPo: tglPoIso || undefined,
      materialItems,
      sumber: isMaterial ? 'material' : nilaiAwal?.sumber,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1 pr-6">
        <h3 className="text-base font-semibold text-foreground">New transaction request</h3>
        {nilaiAwal?.workcode && (
          <p className="text-xs text-muted-foreground">
            Terhubung ke Workcode{' '}
            <span className="font-mono font-medium text-foreground">{nilaiAwal.workcode}</span>
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Row 1: No. PO (Auto-generate) | Tgl PO (Today, editable backdate) */}
        <div className="space-y-1.5">
          <div className="flex min-h-5 items-center justify-between gap-2">
            <label htmlFor="apr-nopo" className="text-xs font-medium text-muted-foreground">
              No. PO
            </label>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] leading-none font-medium text-muted-foreground">
              Auto-generate
            </span>
          </div>
          <input
            id="apr-nopo"
            type="text"
            value={noPo}
            readOnly
            className={cn(PILL_CONTROL, 'bg-muted/40 font-medium tabular-nums text-foreground')}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex min-h-5 items-center justify-between gap-2">
            <label htmlFor="apr-tgl-po" className="text-xs font-medium text-muted-foreground">
              Tgl PO
            </label>
            <span className="text-[10px] leading-none text-muted-foreground">
              Otomatis hari ini • bisa backdate
            </span>
          </div>
          <input
            id="apr-tgl-po"
            type="date"
            value={tglPoIso}
            onChange={(e) => setTglPoIso(e.target.value)}
            className={cn(PILL_CONTROL, 'tabular-nums')}
          />
        </div>

        {/* Row 2: Date | Type */}
        <div className="space-y-1.5">
          <label htmlFor="apr-date" className="block text-xs font-medium text-muted-foreground">
            Date
          </label>
          <input
            id="apr-date"
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className={cn(PILL_CONTROL, 'tabular-nums')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="apr-type" className="block text-xs font-medium text-muted-foreground">
            Type
          </label>
          <div className="relative">
            <select
              id="apr-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={PILL_SELECT}
            >
              {OPSI_TYPE.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        {/* Row 3: Division | Main category */}
        <div className="space-y-1.5">
          <label htmlFor="apr-division" className="block text-xs font-medium text-muted-foreground">
            Division
          </label>
          <div className="relative">
            <select
              id="apr-division"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className={PILL_SELECT}
            >
              {OPSI_DIVISION.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="apr-main-category" className="block text-xs font-medium text-muted-foreground">
            Main category
          </label>
          <div className="relative">
            <select
              id="apr-main-category"
              value={mainCategory}
              onChange={(e) => handleGantiMainCategory(e.target.value)}
              className={PILL_SELECT}
            >
              {OPSI_MAIN_CATEGORY.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        {/* Row 3: Sub category | Item or Jenis Material */}
        <div className="space-y-1.5">
          <label htmlFor="apr-sub-category" className="block text-xs font-medium text-muted-foreground">
            Sub category
          </label>
          <div className="relative">
            <select
              id="apr-sub-category"
              value={subCategory}
              onChange={(e) => handleGantiSubCategory(e.target.value)}
              className={PILL_SELECT}
            >
              {subCategoryOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        {isMaterial && opsiJenisMaterial.length > 0 ? (
          <div className="space-y-1.5">
            <label htmlFor="apr-jenis-material" className="block text-xs font-medium text-muted-foreground">
              Jenis Material
            </label>
            <div className="relative">
              <select
                id="apr-jenis-material"
                value={jenisMaterial}
                onChange={(e) => setJenisMaterial(e.target.value)}
                className={PILL_SELECT}
              >
                <option value="">Pilih jenis</option>
                {opsiJenisMaterial.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="apr-item" className="block text-xs font-medium text-muted-foreground">
              Item
            </label>
            <input
              id="apr-item"
              type="text"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder={isMaterial ? 'Otomatis dari daftar material' : '-'}
              className={PILL_CONTROL}
            />
          </div>
        )}

        {/* Row 4: Vendor (+ Amount untuk Material) */}
        <div className={cn('space-y-1.5', !isMaterial && 'sm:col-span-2')}>
          <label htmlFor="apr-vendor" className="block text-xs font-medium text-muted-foreground">
            Vendor
          </label>
          {isMaterial ? (
            <div className="relative">
              <select
                id="apr-vendor"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className={PILL_SELECT}
              >
                <option value="">Pilih vendor</option>
                {vendorOptions.map((v) => (
                  <option key={v.nama} value={v.nama}>
                    {v.tipeLabel ? `${v.nama} (${v.tipeLabel})` : v.nama}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          ) : (
            <input
              id="apr-vendor"
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="e.g. Livou / Kouji / Haining Silk Co"
              className={PILL_CONTROL}
            />
          )}
        </div>

        {/* Qty × Price / Qty = Amount (IDR) */}
        {isMaterial ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="apr-amount" className="text-xs font-medium text-muted-foreground">
                Amount (IDR)
              </label>
              <span className="text-[10px] text-muted-foreground">Otomatis dari 1 Nota</span>
            </div>
            <input
              id="apr-amount"
              type="text"
              readOnly
              value={effectiveAmount > 0 ? `Rp ${effectiveAmount.toLocaleString('id-ID')}` : 'Rp 0'}
              aria-label="Amount (IDR)"
              className={cn(
                PILL_CONTROL,
                'bg-muted/40 font-semibold tabular-nums text-foreground'
              )}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="apr-qty" className="block text-xs font-medium text-muted-foreground">
                Qty
              </label>
              <input
                id="apr-qty"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={qtyStr}
                onChange={(e) => setQtyStr(e.target.value)}
                placeholder="0"
                className={cn(PILL_CONTROL, 'tabular-nums')}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="apr-price-per-qty" className="block text-xs font-medium text-muted-foreground">
                Price / Qty (IDR)
              </label>
              <input
                id="apr-price-per-qty"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={pricePerQtyStr}
                onChange={(e) => setPricePerQtyStr(e.target.value)}
                placeholder="0"
                className={cn(PILL_CONTROL, 'tabular-nums')}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <label htmlFor="apr-amount" className="text-xs font-medium text-muted-foreground">
                  Amount (IDR)
                </label>
                <span className="text-[10px] text-muted-foreground">Qty × Price</span>
              </div>
              <input
                id="apr-amount"
                type="text"
                readOnly
                value={effectiveAmount > 0 ? `Rp ${effectiveAmount.toLocaleString('id-ID')}` : 'Rp 0'}
                aria-label="Amount (IDR)"
                className={cn(
                  PILL_CONTROL,
                  'bg-muted/40 font-semibold tabular-nums text-foreground'
                )}
              />
            </div>
          </div>
        )}

        {/* Row 5: Flow Transaksi | Payment type | PIC */}
        <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="apr-flow-transaksi" className="block text-xs font-medium text-muted-foreground">
              Flow Transaksi
            </label>
            <div className="relative">
              <select
                id="apr-flow-transaksi"
                value={flowTransaksi}
                onChange={(e) => {
                  const nextFlow = e.target.value as FlowTransaksiId;
                  setFlowTransaksi(nextFlow);
                  setPaymentType(flowMetaApproval(nextFlow).defaultPaymentType);
                }}
                className={PILL_SELECT}
              >
                {FLOW_TRANSAKSI_APPROVAL.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="apr-payment-type" className="block text-xs font-medium text-muted-foreground">
              Payment type
            </label>
            <div className="relative">
              <select
                id="apr-payment-type"
                value={paymentType}
                onChange={(e) => {
                  const nextPay = e.target.value;
                  setPaymentType(nextPay);
                  const inferred = inferFlowDariPaymentType(nextPay);
                  setFlowTransaksi(inferred);
                }}
                className={PILL_SELECT}
              >
                {OPSI_PAYMENT_TYPE.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="apr-pic" className="block text-xs font-medium text-muted-foreground">
              PIC
            </label>
            <div className="relative">
              <select
                id="apr-pic"
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                className={PILL_SELECT}
              >
                {!picOptions.includes(pic) && <option value={pic}>{pic}</option>}
                {picOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>
        </div>

        {/* Live Flow Preview Strip */}
        {(() => {
          const fm = flowMetaApproval(flowTransaksi);
          return (
            <div
              data-testid="flow-preview-strip"
              className="sm:col-span-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-foreground mr-1">
                  Alur ({fm.steps.length} tahap):
                </span>
                {fm.steps.map((stepId, i) => (
                  <span key={stepId} className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground">
                      <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                        {i + 1}.
                      </span>
                      {stageMetaApproval(stepId).label}
                    </span>
                    {i < fm.steps.length - 1 && (
                      <ArrowRight className="size-3 text-muted-foreground shrink-0" />
                    )}
                  </span>
                ))}
              </div>
              {fm.skippedLabels.length > 0 ? (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Lewati otomatis:{' '}
                  <span className="font-medium line-through decoration-muted-foreground/60">
                    {fm.skippedLabels.join(', ')}
                  </span>
                  {' · '}
                  {fm.shortDesc}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-muted-foreground">{fm.shortDesc}</p>
              )}
            </div>
          );
        })()}
      </div>

      {/* Muncul otomatis saat Main category === MATERIAL */}
      {isMaterial && (
        <DetailMaterialNotaEditor
          kategori={kategoriEditor}
          grupList={grupList}
          onChange={setGrupList}
          nextId={nextId}
        />
      )}

      {/* Workcode (bisa lebih dari 1) */}
      <div className="space-y-1.5">
        <label htmlFor="apr-workcode" className="block text-xs font-medium text-muted-foreground">
          Workcode (bisa lebih dari 1)
        </label>
        <div className="flex gap-2">
          <input
            id="apr-workcode"
            type="text"
            value={workcodeBaru}
            onChange={(e) => setWorkcodeBaru(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              tambahWorkcode();
            }}
            placeholder="PDFF_CSC-TOP-17_B-00_PRDN"
            className={cn(PILL_CONTROL, 'flex-1 tabular-nums')}
          />
          <Button
            type="button"
            variant="outline"
            className="h-10 shrink-0 rounded-full px-4"
            onClick={tambahWorkcode}
          >
            Tambah
          </Button>
        </div>
        {workcodes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {workcodes.map((w) => (
              <span
                key={w}
                className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2.5 py-0.5 font-mono text-xs font-medium"
              >
                {w}
                <button
                  type="button"
                  aria-label={`Hapus workcode ${w}`}
                  onClick={() => setWorkcodes((lama) => lama.filter((x) => x !== w))}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Notes */}
      <div className="space-y-1.5">
        <label htmlFor="apr-notes" className="block text-xs font-medium text-muted-foreground">
          Notes
        </label>
        <input
          id="apr-notes"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional context"
          className={PILL_CONTROL}
        />
      </div>

      {/* Invoice */}
      <div className="space-y-1.5">
        <label htmlFor="apr-invoice" className="block text-xs font-medium text-muted-foreground">
          Invoice
        </label>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-input bg-background px-3.5 py-2.5">
          <label
            htmlFor="apr-invoice"
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm"
          >
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground">
              <Upload className="size-3.5" />
              Choose File
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {invoiceName ?? 'No file chosen'}
            </span>
          </label>
          {invoiceName && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700">
              <FileCheck2 className="size-3.5" />
              Terlampir
            </span>
          )}
          <input
            id="apr-invoice"
            type="file"
            accept=".pdf,image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setInvoiceName(file.name);
              setInvoiceUrl(URL.createObjectURL(file));
            }}
          />
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onBatal && (
          <Button type="button" variant="outline" className="rounded-full px-5" onClick={onBatal}>
            Batal
          </Button>
        )}
        <Button type="submit" className="rounded-full px-6">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
