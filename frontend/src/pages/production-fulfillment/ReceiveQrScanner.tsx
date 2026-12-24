import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  QrCode,
  RotateCcw,
  ScanLine,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  buatPayloadQrReceive,
  prosesScanQrReceive,
  type BarisQrTarget,
  type HasilScanQrReceiveOk,
} from '@/lib/qrReceive';
import { cn } from '@/lib/utils';

interface ReceiveQrScannerProps {
  workcode: string;
  judulKartu: string;
  baris: readonly BarisQrTarget[];
  datang: Readonly<Record<string, number>>;
  onApplyScan: (hasil: HasilScanQrReceiveOk) => void;
  onUndoScan: (kunci: string, nilaiSebelum: number | undefined, meta: { warna: string; ukuran: string }) => void;
}

interface FeedbackState {
  tone: 'success' | 'warning' | 'error';
  pesan: string;
}

interface QrLabelItem {
  kunci: string;
  warna: string;
  ukuran: string;
  plan: number;
  payload: string;
  dataUrl: string;
}

export function ReceiveQrScanner({
  workcode,
  judulKartu,
  baris,
  datang,
  onApplyScan,
  onUndoScan,
}: ReceiveQrScannerProps) {
  const [kodeInput, setKodeInput] = useState('');
  const [qtyScan, setQtyScan] = useState(1);
  const [kameraAktif, setKameraAktif] = useState(false);
  const [kameraError, setKameraError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [lastScan, setLastScan] = useState<{
    kunci: string;
    warna: string;
    ukuran: string;
    nilaiSebelum: number | undefined;
    qtyTambah: number;
  } | null>(null);
  const [modalLabelTerbuka, setModalLabelTerbuka] = useState(false);
  const [labels, setLabels] = useState<QrLabelItem[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const prosesKode = useCallback(
    (raw: string) => {
      const hasil = prosesScanQrReceive(raw, workcode, baris, datang, qtyScan);
      if (!hasil.ok) {
        setFeedback({ tone: 'error', pesan: hasil.pesan });
        return false;
      }

      const adaSebelumnya = Object.prototype.hasOwnProperty.call(datang, hasil.kunci);
      const sebelum = adaSebelumnya ? datang[hasil.kunci] : undefined;

      setLastScan({
        kunci: hasil.kunci,
        warna: hasil.warna,
        ukuran: hasil.ukuran,
        nilaiSebelum: sebelum,
        qtyTambah: hasil.qtyTambah,
      });

      onApplyScan(hasil);
      setFeedback({
        tone: hasil.melebihiPlan ? 'warning' : 'success',
        pesan: hasil.pesan,
      });
      setKodeInput('');
      return true;
    },
    [workcode, baris, datang, qtyScan, onApplyScan]
  );

  // Matikan stream kamera saat ditutup / unmount
  const hentikanKamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setKameraAktif(false);
  }, []);

  useEffect(() => {
    return () => {
      hentikanKamera();
    };
  }, [hentikanKamera]);

  // Ref agar loop kamera selalu membaca handler terbaru tanpa restart stream
  const prosesKodeRef = useRef(prosesKode);
  useEffect(() => {
    prosesKodeRef.current = prosesKode;
  }, [prosesKode]);

  const mulaiKamera = async () => {
    setKameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setKameraError('Browser tidak mendukung akses kamera. Gunakan upload gambar QR atau input scanner.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setKameraAktif(true);

      // Tunggu ref video terpasang
      window.requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();

        const tick = () => {
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || !streamRef.current) return;

          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const found = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (found?.data) {
                const now = Date.now();
                if (
                  found.data !== lastDecodedRef.current.code ||
                  now - lastDecodedRef.current.at > 1500
                ) {
                  lastDecodedRef.current = { code: found.data, at: now };
                  prosesKodeRef.current(found.data);
                }
              }
            }
          }
          rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
      });
    } catch {
      hentikanKamera();
      setKameraError('Izin kamera ditolak atau tidak tersedia. Gunakan upload gambar QR atau tempel kode.');
    }
  };

  const handleUploadGambar = async (file: File) => {
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height);
      if (!decoded?.data) {
        setFeedback({
          tone: 'error',
          pesan: 'Tidak ditemukan kode QR pada gambar yang diunggah.',
        });
        return;
      }
      prosesKode(decoded.data);
    } catch {
      setFeedback({
        tone: 'error',
        pesan: 'Gagal membaca gambar QR. Pastikan format file valid.',
      });
    }
  };

  // Generate QR data URLs untuk dialog Label QR saat dibuka
  useEffect(() => {
    if (!modalLabelTerbuka) return;
    let aktif = true;
    void Promise.all(
      baris.map(async (b) => {
        const payload = buatPayloadQrReceive(workcode, b.kunci);
        const dataUrl = await QRCode.toDataURL(payload, {
          width: 220,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        return {
          kunci: b.kunci,
          warna: b.warna,
          ukuran: b.ukuran,
          plan: b.plan,
          payload,
          dataUrl,
        };
      })
    ).then((hasil) => {
      if (aktif) setLabels(hasil);
    });
    return () => {
      aktif = false;
    };
  }, [modalLabelTerbuka, baris, workcode]);

  return (
    <div
      className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20"
      data-testid="receive-qr-scanner"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanLine className="size-4 text-emerald-700 dark:text-emerald-400" />
          <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            Scan QR Penerimaan
          </span>
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
            Production
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 bg-white px-2 text-xs dark:bg-background"
            onClick={() => (kameraAktif ? hentikanKamera() : void mulaiKamera())}
          >
            {kameraAktif ? <CameraOff className="size-3.5" /> : <Camera className="size-3.5" />}
            <span>{kameraAktif ? 'Stop Kamera' : 'Kamera'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 bg-white px-2 text-xs dark:bg-background"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" />
            <span>Upload QR</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Upload gambar QR"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadGambar(file);
              e.target.value = '';
            }}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 bg-white px-2 text-xs dark:bg-background"
            onClick={() => setModalLabelTerbuka(true)}
          >
            <QrCode className="size-3.5" />
            <span>Label QR</span>
          </Button>
        </div>
      </div>

      {/* Scanner gun / paste input row */}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          prosesKode(kodeInput);
        }}
      >
        <div className="flex items-center gap-1.5">
          <label
            htmlFor={`qr-qty-${workcode}`}
            className="shrink-0 text-[11px] font-medium text-muted-foreground"
          >
            Qty/scan
          </label>
          <Input
            id={`qr-qty-${workcode}`}
            type="number"
            min={1}
            step={1}
            value={qtyScan}
            onChange={(e) => {
              const n = Number(e.target.value);
              setQtyScan(Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1);
            }}
            aria-label="Jumlah pcs per scan QR"
            className="h-8 w-16 bg-white text-center text-xs tabular-nums dark:bg-background"
          />
        </div>

        <Input
          type="text"
          value={kodeInput}
          onChange={(e) => setKodeInput(e.target.value)}
          placeholder="Arahkan scanner QR atau tempel kode LVQR|..."
          aria-label="Input kode QR penerimaan"
          className="h-8 min-w-[200px] flex-1 bg-white font-mono text-xs dark:bg-background"
        />

        <Button
          type="submit"
          size="sm"
          className="h-8 bg-emerald-700 px-3 text-xs text-white hover:bg-emerald-800"
        >
          <ScanLine className="size-3.5" />
          <span>Scan</span>
        </Button>
      </form>

      {/* Live camera preview */}
      {kameraAktif && (
        <div className="overflow-hidden rounded-md border bg-black">
          <video ref={videoRef} muted playsInline className="max-h-56 w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          <p className="bg-black/80 px-2.5 py-1 text-center text-[11px] text-white/90">
            Arahkan kamera ke label QR varian Production untuk menambah jumlah datang otomatis.
          </p>
        </div>
      )}

      {kameraError && (
        <p className="text-[11px] text-rose-700 dark:text-rose-400">{kameraError}</p>
      )}

      {/* Feedback & Undo */}
      {feedback && (
        <div
          role="status"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs',
            feedback.tone === 'success' &&
              'border-emerald-200 bg-white text-emerald-800 dark:border-emerald-800 dark:bg-background dark:text-emerald-300',
            feedback.tone === 'warning' &&
              'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300',
            feedback.tone === 'error' &&
              'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
          )}
        >
          <span className="flex items-center gap-1.5">
            {feedback.tone === 'error' || feedback.tone === 'warning' ? (
              <AlertTriangle className="size-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="size-3.5 shrink-0" />
            )}
            <span>{feedback.pesan}</span>
          </span>

          {lastScan && feedback.tone !== 'error' && (
            <button
              type="button"
              onClick={() => {
                onUndoScan(lastScan.kunci, lastScan.nilaiSebelum, {
                  warna: lastScan.warna,
                  ukuran: lastScan.ukuran,
                });
                setFeedback({
                  tone: 'warning',
                  pesan: `Scan +${lastScan.qtyTambah} pcs ${lastScan.warna} / ${lastScan.ukuran} dibatalkan.`,
                });
                setLastScan(null);
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold underline-offset-2 hover:underline"
            >
              <RotateCcw className="size-3" />
              <span>Urungkan</span>
            </button>
          )}
        </div>
      )}

      {/* Label QR modal */}
      <Dialog open={modalLabelTerbuka} onOpenChange={setModalLabelTerbuka}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <QrCode className="size-4 text-emerald-700" />
              Label QR Receive · {judulKartu}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {workcode} — Khusus papan Production
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[65vh] grid-cols-1 gap-3.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {labels.map((item) => (
              <div
                key={item.kunci}
                className="flex min-w-0 items-center gap-3.5 overflow-hidden rounded-lg border bg-card p-3"
              >
                <img
                  src={item.dataUrl}
                  alt={`QR ${item.warna} ${item.ukuran}`}
                  className="size-24 shrink-0 rounded border bg-white p-1"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-sm font-semibold leading-tight text-foreground">
                    {item.warna} · {item.ukuran}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    Plan: {item.plan} pcs
                  </div>
                  <div
                    className="truncate font-mono text-[10px] text-muted-foreground"
                    title={item.payload}
                  >
                    {item.payload}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2.5 text-[11px]"
                      onClick={() => {
                        prosesKode(item.payload);
                        setModalLabelTerbuka(false);
                      }}
                    >
                      <ScanLine className="size-3" />
                      <span>Pakai Scan</span>
                    </Button>
                    <a
                      href={item.dataUrl}
                      download={`QR-${workcode}-${item.warna}-${item.ukuran}.png`}
                      className="inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium hover:bg-muted"
                    >
                      <Download className="size-3" />
                      <span>PNG</span>
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
