-- ===== Skema Supabase: Operasional (Approval Transactions, Balancing Raw Material, Activity Log) =====
-- Jalankan di Supabase SQL Editor bila ingin membuat tabel lebih awal.
-- Saat backend terhubung ke DATABASE_URL, db.js bootstrapSchema() juga membuat
-- tabel ini secara otomatis dan idempoten (CREATE TABLE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS approval_transactions (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL DEFAULT 'review-approval'
    CHECK (stage IN ('review-approval', 'awaiting-payment', 'receive-confirmation', 'data-verification-validation')),
  flow_transaksi TEXT NOT NULL DEFAULT 'livou_transfer'
    CHECK (flow_transaksi IN ('livou_transfer', 'saldo_shopee', 'reimbursement', 'deposit_cash', 'saldo_lalamove')),
  judul TEXT NOT NULL DEFAULT '',
  tanggal TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Procurement',
  division TEXT NOT NULL DEFAULT 'PRODUCT',
  main_category TEXT NOT NULL DEFAULT 'PRODUCTION',
  sub_category TEXT NOT NULL DEFAULT '',
  jenis_material TEXT,
  item TEXT NOT NULL DEFAULT '',
  vendor TEXT NOT NULL DEFAULT '',
  qty REAL,
  price_per_qty REAL,
  amount REAL NOT NULL DEFAULT 0,
  payment_type TEXT NOT NULL DEFAULT 'Transfer',
  notes TEXT NOT NULL DEFAULT '',
  pic TEXT NOT NULL DEFAULT '',
  no_po TEXT,
  tgl_po TEXT,
  kartu_id TEXT,
  workcode TEXT,
  workcodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  material_items JSONB,
  invoice_name TEXT,
  bukti_bayar_name TEXT,
  mutasi_name TEXT,
  sumber TEXT,
  tervalidasi BOOLEAN NOT NULL DEFAULT FALSE,
  validated_at TEXT,
  validated_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_approval_transactions_stage ON approval_transactions(stage);
CREATE INDEX IF NOT EXISTS idx_approval_transactions_flow ON approval_transactions(flow_transaksi);
CREATE INDEX IF NOT EXISTS idx_approval_transactions_created_at ON approval_transactions(created_at DESC);

CREATE TABLE IF NOT EXISTS raw_material_balancing_logs (
  id TEXT PRIMARY KEY,
  tanggal TEXT NOT NULL,
  waktu TEXT NOT NULL DEFAULT '00:00',
  pic TEXT NOT NULL DEFAULT '',
  material_key TEXT NOT NULL,
  kode TEXT NOT NULL DEFAULT '',
  nama TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK (kategori IN ('fabric', 'accessories')),
  jenis TEXT NOT NULL DEFAULT '',
  variasi TEXT NOT NULL DEFAULT 'Standar',
  satuan TEXT NOT NULL DEFAULT 'pcs',
  harga_satuan REAL NOT NULL DEFAULT 0,
  stok_sistem REAL NOT NULL DEFAULT 0,
  stok_fisik REAL NOT NULL DEFAULT 0,
  selisih REAL NOT NULL DEFAULT 0,
  nilai_selisih REAL NOT NULL DEFAULT 0,
  alasan TEXT NOT NULL DEFAULT 'Stock Opname',
  catatan TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rm_balancing_material_key ON raw_material_balancing_logs(material_key);
CREATE INDEX IF NOT EXISTS idx_rm_balancing_tanggal ON raw_material_balancing_logs(tanggal DESC, waktu DESC);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  page_key TEXT NOT NULL,
  page_label TEXT NOT NULL,
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'Owner',
  action_type TEXT NOT NULL CHECK (action_type IN ('create', 'update', 'delete', 'stage', 'scan_qr', 'opname')),
  action_title TEXT NOT NULL,
  entity_label TEXT NOT NULL DEFAULT '',
  entity_code TEXT NOT NULL DEFAULT '',
  stage_badge JSONB,
  fields JSONB,
  timestamp_iso TEXT NOT NULL,
  date_key TEXT NOT NULL,
  time_text TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_page_key ON activity_logs(page_key, timestamp_iso DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_timestamp ON activity_logs(timestamp_iso DESC);
