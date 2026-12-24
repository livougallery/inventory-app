// JSON API untuk menyambungkan Approval Transactions, Balancing Raw Material,
// dan Activity Log ke PostgreSQL / Supabase.
// Mount: /api/operasional (index.js).
//
// Pola mengikuti features/live-semua/backend/routes.js:
// - Respons { ok: true, data } / { ok: false, error, code? }
// - Semua query parameterized ($1, $2, ...)
// - Auth via requireAuth + mutasi CSRF via validateToken
// - Saat DATABASE_URL belum diset / DB mock aktif, mengembalikan 503 terstruktur
//   agar frontend otomatis tetap jalan menggunakan cache lokal (localStorage).

const express = require('express');
const dbAsli = require('../../../db');
const { requireAuth: requireAuthAsli } = require('../../../middleware/apiAuth');
const { validateToken: validateTokenAsli } = require('../../../middleware/csrf');

const ALLOWED_STAGES = new Set([
  'review-approval',
  'awaiting-payment',
  'receive-confirmation',
  'data-verification-validation',
]);

const ALLOWED_FLOWS = new Set([
  'livou_transfer',
  'saldo_shopee',
  'reimbursement',
  'deposit_cash',
  'saldo_lalamove',
]);

const ALLOWED_ACTIONS = new Set([
  'create',
  'update',
  'delete',
  'stage',
  'scan_qr',
  'opname',
]);

const ALLOWED_CATEGORIES = new Set(['fabric', 'accessories']);

function safeText(val, maxLen = 500) {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

function safeNullableText(val, maxLen = 500) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s ? s.slice(0, maxLen) : null;
}

function safeFiniteNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function isDdlMissingError(err) {
  return Boolean(err && (err.code === '42P01' || err.code === '42703' || err.code === '42P10'));
}

function mapApprovalRow(r) {
  return {
    id: r.id,
    stage: r.stage,
    flowTransaksi: r.flow_transaksi || 'livou_transfer',
    judul: r.judul || '',
    tanggal: r.tanggal,
    type: r.type || 'Procurement',
    division: r.division || 'PRODUCT',
    mainCategory: r.main_category || 'PRODUCTION',
    subCategory: r.sub_category || '',
    jenisMaterial: r.jenis_material || undefined,
    item: r.item || '',
    vendor: r.vendor || '',
    qty: r.qty !== null && r.qty !== undefined ? Number(r.qty) : undefined,
    pricePerQty:
      r.price_per_qty !== null && r.price_per_qty !== undefined
        ? Number(r.price_per_qty)
        : undefined,
    amount: Number(r.amount) || 0,
    paymentType: r.payment_type || 'Transfer',
    notes: r.notes || '',
    pic: r.pic || '',
    noPo: r.no_po || undefined,
    tglPo: r.tgl_po || undefined,
    kartuId: r.kartu_id || undefined,
    workcode: r.workcode || undefined,
    workcodes: Array.isArray(r.workcodes) ? r.workcodes : [],
    materialItems: Array.isArray(r.material_items) ? r.material_items : undefined,
    invoiceName: r.invoice_name || null,
    invoiceUrl: null,
    buktiBayarName: r.bukti_bayar_name || null,
    buktiBayarUrl: null,
    mutasiName: r.mutasi_name || null,
    mutasiUrl: null,
    sumber: r.sumber || undefined,
    tervalidasi: Boolean(r.tervalidasi),
    validatedAt: r.validated_at || undefined,
    validatedBy: r.validated_by || undefined,
    createdAt: r.created_at || r.tanggal,
  };
}

function mapBalancingRow(r) {
  return {
    id: r.id,
    tanggal: r.tanggal,
    waktu: r.waktu || '00:00',
    pic: r.pic || '',
    materialKey: r.material_key,
    kode: r.kode || '',
    nama: r.nama,
    kategori: r.kategori,
    jenis: r.jenis || '',
    variasi: r.variasi || 'Standar',
    satuan: r.satuan || 'pcs',
    hargaSatuan: Number(r.harga_satuan) || 0,
    stokSistem: Number(r.stok_sistem) || 0,
    stokFisik: Number(r.stok_fisik) || 0,
    selisih: Number(r.selisih) || 0,
    nilaiSelisih: Number(r.nilai_selisih) || 0,
    alasan: r.alasan || 'Stock Opname',
    catatan: r.catatan || '',
  };
}

function mapActivityRow(r) {
  return {
    id: r.id,
    pageKey: r.page_key,
    pageLabel: r.page_label,
    actor: r.actor,
    actorRole: r.actor_role || 'Owner',
    actionType: r.action_type,
    actionTitle: r.action_title,
    entityLabel: r.entity_label || '',
    entityCode: r.entity_code || '',
    stageBadge: r.stage_badge || undefined,
    fields: Array.isArray(r.fields) ? r.fields : undefined,
    timestampIso: r.timestamp_iso,
    dateKey: r.date_key,
    timeText: r.time_text,
  };
}

function createRouter({
  db = dbAsli,
  requireAuth = requireAuthAsli,
  validateToken = validateTokenAsli,
} = {}) {
  const router = express.Router();

  function ensureDbReady(res) {
    if (db.isMock || !db.pool) {
      res.status(503).json({
        ok: false,
        code: 'SUPABASE_NOT_CONFIGURED',
        error: 'Database Supabase belum terhubung (DATABASE_URL belum dikonfigurasi).',
      });
      return false;
    }
    return true;
  }

  function handleDbError(res, err) {
    if (isDdlMissingError(err)) {
      return res.status(503).json({
        ok: false,
        code: 'DDL_BELUM_JALAN',
        error: 'Tabel operasional belum dibuat di Supabase.',
      });
    }
    console.error('[api/operasional]', err.message);
    return res.status(500).json({ ok: false, error: 'Gagal memproses permintaan database.' });
  }

  // Health/status koneksi (public, tanpa membocorkan kredensial)
  router.get('/status', async (req, res) => {
    if (db.isMock || !db.pool) {
      return res.json({
        ok: true,
        data: { connected: false, ddlReady: false, mode: 'local' },
      });
    }
    try {
      await db.query(
        'SELECT 1 FROM approval_transactions LIMIT 1'
      );
      await db.query(
        'SELECT 1 FROM raw_material_balancing_logs LIMIT 1'
      );
      await db.query(
        'SELECT 1 FROM activity_logs LIMIT 1'
      );
      return res.json({
        ok: true,
        data: { connected: true, ddlReady: true, mode: 'supabase' },
      });
    } catch (err) {
      if (isDdlMissingError(err)) {
        return res.json({
          ok: true,
          data: { connected: true, ddlReady: false, mode: 'local' },
        });
      }
      return res.json({
        ok: true,
        data: { connected: false, ddlReady: false, mode: 'local' },
      });
    }
  });

  // ===== Approval Transactions =====
  router.get('/approvals', requireAuth, async (req, res) => {
    if (!ensureDbReady(res)) return;
    try {
      const result = await db.query(
        `SELECT * FROM approval_transactions ORDER BY created_at DESC, updated_at DESC`
      );
      return res.json({ ok: true, data: result.rows.map(mapApprovalRow) });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.post('/approvals', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const b = req.body || {};
    const id = safeText(b.id, 120);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID approval wajib diisi.' });
    }
    const stage = ALLOWED_STAGES.has(b.stage) ? b.stage : 'review-approval';
    const flowTransaksi = ALLOWED_FLOWS.has(b.flowTransaksi) ? b.flowTransaksi : 'livou_transfer';
    const tanggal = safeText(b.tanggal, 20) || new Date().toISOString().slice(0, 10);
    const createdAt = safeText(b.createdAt, 40) || tanggal;
    const workcodes = Array.isArray(b.workcodes)
      ? b.workcodes.map((w) => safeText(w, 120)).filter(Boolean)
      : [];
    const materialItems = Array.isArray(b.materialItems) ? b.materialItems : null;

    try {
      const result = await db.query(
        `INSERT INTO approval_transactions (
          id, stage, flow_transaksi, judul, tanggal, type, division,
          main_category, sub_category, jenis_material, item, vendor,
          qty, price_per_qty, amount, payment_type, notes, pic,
          no_po, tgl_po, kartu_id, workcode, workcodes, material_items,
          invoice_name, bukti_bayar_name, mutasi_name, sumber,
          tervalidasi, validated_at, validated_by, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18,
          $19, $20, $21, $22, $23::jsonb, $24::jsonb,
          $25, $26, $27, $28,
          $29, $30, $31, $32, CURRENT_TIMESTAMP
        )
        ON CONFLICT (id) DO UPDATE SET
          stage = EXCLUDED.stage,
          flow_transaksi = EXCLUDED.flow_transaksi,
          judul = EXCLUDED.judul,
          tanggal = EXCLUDED.tanggal,
          type = EXCLUDED.type,
          division = EXCLUDED.division,
          main_category = EXCLUDED.main_category,
          sub_category = EXCLUDED.sub_category,
          jenis_material = EXCLUDED.jenis_material,
          item = EXCLUDED.item,
          vendor = EXCLUDED.vendor,
          qty = EXCLUDED.qty,
          price_per_qty = EXCLUDED.price_per_qty,
          amount = EXCLUDED.amount,
          payment_type = EXCLUDED.payment_type,
          notes = EXCLUDED.notes,
          pic = EXCLUDED.pic,
          no_po = EXCLUDED.no_po,
          tgl_po = EXCLUDED.tgl_po,
          kartu_id = EXCLUDED.kartu_id,
          workcode = EXCLUDED.workcode,
          workcodes = EXCLUDED.workcodes,
          material_items = EXCLUDED.material_items,
          invoice_name = EXCLUDED.invoice_name,
          bukti_bayar_name = EXCLUDED.bukti_bayar_name,
          mutasi_name = EXCLUDED.mutasi_name,
          sumber = EXCLUDED.sumber,
          tervalidasi = EXCLUDED.tervalidasi,
          validated_at = EXCLUDED.validated_at,
          validated_by = EXCLUDED.validated_by,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *`,
        [
          id,
          stage,
          flowTransaksi,
          safeText(b.judul, 200),
          tanggal,
          safeText(b.type, 80) || 'Procurement',
          safeText(b.division, 80) || 'PRODUCT',
          safeText(b.mainCategory, 80) || 'PRODUCTION',
          safeText(b.subCategory, 80),
          safeNullableText(b.jenisMaterial, 80),
          safeText(b.item, 300),
          safeText(b.vendor, 200),
          b.qty !== undefined && b.qty !== null ? safeFiniteNumber(b.qty, 0) : null,
          b.pricePerQty !== undefined && b.pricePerQty !== null
            ? safeFiniteNumber(b.pricePerQty, 0)
            : null,
          Math.max(0, safeFiniteNumber(b.amount, 0)),
          safeText(b.paymentType, 80) || 'Transfer',
          safeText(b.notes, 2000),
          safeText(b.pic, 120) || (req.user && req.user.nama_lengkap) || 'Admin',
          safeNullableText(b.noPo, 80),
          safeNullableText(b.tglPo, 20),
          safeNullableText(b.kartuId, 120),
          safeNullableText(b.workcode, 120),
          JSON.stringify(workcodes),
          materialItems ? JSON.stringify(materialItems) : null,
          safeNullableText(b.invoiceName, 255),
          safeNullableText(b.buktiBayarName, 255),
          safeNullableText(b.mutasiName, 255),
          safeNullableText(b.sumber, 40),
          Boolean(b.tervalidasi),
          safeNullableText(b.validatedAt, 40),
          safeNullableText(b.validatedBy, 120),
          createdAt,
        ]
      );
      return res.status(201).json({ ok: true, data: mapApprovalRow(result.rows[0]) });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.patch('/approvals/:id', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const id = safeText(req.params.id, 120);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID approval tidak valid.' });
    }
    const b = req.body || {};

    try {
      const existing = await db.one('SELECT * FROM approval_transactions WHERE id = $1', [id]);
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Approval tidak ditemukan.' });
      }

      const stage = b.stage !== undefined && ALLOWED_STAGES.has(b.stage) ? b.stage : existing.stage;
      const flowTransaksi =
        b.flowTransaksi !== undefined && ALLOWED_FLOWS.has(b.flowTransaksi)
          ? b.flowTransaksi
          : existing.flow_transaksi;
      const materialItems =
        b.materialItems !== undefined
          ? Array.isArray(b.materialItems)
            ? JSON.stringify(b.materialItems)
            : null
          : existing.material_items
            ? JSON.stringify(existing.material_items)
            : null;
      const workcodes =
        b.workcodes !== undefined
          ? JSON.stringify(
              Array.isArray(b.workcodes)
                ? b.workcodes.map((w) => safeText(w, 120)).filter(Boolean)
                : []
            )
          : JSON.stringify(Array.isArray(existing.workcodes) ? existing.workcodes : []);

      const result = await db.query(
        `UPDATE approval_transactions SET
          stage = $2,
          flow_transaksi = $3,
          judul = $4,
          amount = $5,
          payment_type = $6,
          notes = $7,
          pic = $8,
          no_po = $9,
          tgl_po = $10,
          workcodes = $11::jsonb,
          material_items = $12::jsonb,
          invoice_name = $13,
          bukti_bayar_name = $14,
          mutasi_name = $15,
          tervalidasi = $16,
          validated_at = $17,
          validated_by = $18,
          updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING *`,
        [
          id,
          stage,
          flowTransaksi,
          b.judul !== undefined ? safeText(b.judul, 200) : existing.judul,
          b.amount !== undefined ? Math.max(0, safeFiniteNumber(b.amount, 0)) : existing.amount,
          b.paymentType !== undefined ? safeText(b.paymentType, 80) : existing.payment_type,
          b.notes !== undefined ? safeText(b.notes, 2000) : existing.notes,
          b.pic !== undefined ? safeText(b.pic, 120) : existing.pic,
          b.noPo !== undefined ? safeNullableText(b.noPo, 80) : existing.no_po,
          b.tglPo !== undefined ? safeNullableText(b.tglPo, 20) : existing.tgl_po,
          workcodes,
          materialItems,
          b.invoiceName !== undefined ? safeNullableText(b.invoiceName, 255) : existing.invoice_name,
          b.buktiBayarName !== undefined
            ? safeNullableText(b.buktiBayarName, 255)
            : existing.bukti_bayar_name,
          b.mutasiName !== undefined ? safeNullableText(b.mutasiName, 255) : existing.mutasi_name,
          b.tervalidasi !== undefined ? Boolean(b.tervalidasi) : Boolean(existing.tervalidasi),
          b.validatedAt !== undefined ? safeNullableText(b.validatedAt, 40) : existing.validated_at,
          b.validatedBy !== undefined ? safeNullableText(b.validatedBy, 120) : existing.validated_by,
        ]
      );
      return res.json({ ok: true, data: mapApprovalRow(result.rows[0]) });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.delete('/approvals/:id', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const id = safeText(req.params.id, 120);
    try {
      const result = await db.query(
        'DELETE FROM approval_transactions WHERE id = $1 RETURNING id',
        [id]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ ok: false, error: 'Approval tidak ditemukan.' });
      }
      return res.json({ ok: true, data: { id } });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  // ===== Balancing Raw Material (Stock Opname) =====
  router.get('/balancing', requireAuth, async (req, res) => {
    if (!ensureDbReady(res)) return;
    try {
      const result = await db.query(
        `SELECT * FROM raw_material_balancing_logs
         ORDER BY tanggal DESC, waktu DESC, created_at DESC
         LIMIT 500`
      );
      return res.json({ ok: true, data: result.rows.map(mapBalancingRow) });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.post('/balancing', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Minimal satu catatan opname diperlukan.' });
    }
    if (items.length > 200) {
      return res.status(400).json({ ok: false, error: 'Maksimal 200 baris opname per simpan.' });
    }

    try {
      const saved = await db.transaction(async (tx) => {
        const rows = [];
        for (const item of items) {
          const id = safeText(item.id, 120);
          const materialKey = safeText(item.materialKey, 200);
          const nama = safeText(item.nama, 200);
          const kategori = ALLOWED_CATEGORIES.has(item.kategori) ? item.kategori : 'fabric';
          if (!id || !materialKey || !nama) continue;

          const stokSistem = Math.max(0, safeFiniteNumber(item.stokSistem, 0));
          const stokFisik = Math.max(0, safeFiniteNumber(item.stokFisik, 0));
          const selisih = Math.round((stokFisik - stokSistem) * 100) / 100;
          const hargaSatuan = Math.max(0, safeFiniteNumber(item.hargaSatuan, 0));
          const nilaiSelisih = Math.round(selisih * hargaSatuan);

          const r = await tx.query(
            `INSERT INTO raw_material_balancing_logs (
              id, tanggal, waktu, pic, material_key, kode, nama,
              kategori, jenis, variasi, satuan, harga_satuan,
              stok_sistem, stok_fisik, selisih, nilai_selisih, alasan, catatan
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7,
              $8, $9, $10, $11, $12,
              $13, $14, $15, $16, $17, $18
            )
            ON CONFLICT (id) DO NOTHING
            RETURNING *`,
            [
              id,
              safeText(item.tanggal, 20) || new Date().toISOString().slice(0, 10),
              safeText(item.waktu, 10) || '00:00',
              safeText(item.pic, 120) || (req.user && req.user.nama_lengkap) || 'Admin',
              materialKey,
              safeText(item.kode, 80),
              nama,
              kategori,
              safeText(item.jenis, 80),
              safeText(item.variasi, 120) || 'Standar',
              safeText(item.satuan, 30) || 'pcs',
              hargaSatuan,
              stokSistem,
              stokFisik,
              selisih,
              nilaiSelisih,
              safeText(item.alasan, 120) || 'Stock Opname',
              safeText(item.catatan, 1000),
            ]
          );
          if (r.rows[0]) rows.push(mapBalancingRow(r.rows[0]));
        }
        return rows;
      });
      return res.status(201).json({ ok: true, data: saved });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.delete('/balancing/:id', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const id = safeText(req.params.id, 120);
    try {
      const result = await db.query(
        'DELETE FROM raw_material_balancing_logs WHERE id = $1 RETURNING id',
        [id]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ ok: false, error: 'Catatan opname tidak ditemukan.' });
      }
      return res.json({ ok: true, data: { id } });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  // ===== Activity Log =====
  router.get('/activity-logs', requireAuth, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const pageKey = safeNullableText(req.query.pageKey, 160);
    const limitRaw = Math.floor(safeFiniteNumber(req.query.limit, 250));
    const limit = Math.min(Math.max(limitRaw || 250, 1), 300);

    try {
      const result = pageKey
        ? await db.query(
            `SELECT * FROM activity_logs
             WHERE page_key = $1
             ORDER BY timestamp_iso DESC
             LIMIT $2`,
            [pageKey, limit]
          )
        : await db.query(
            `SELECT * FROM activity_logs
             ORDER BY timestamp_iso DESC
             LIMIT $1`,
            [limit]
          );
      return res.json({ ok: true, data: result.rows.map(mapActivityRow) });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  router.post('/activity-logs', requireAuth, validateToken, async (req, res) => {
    if (!ensureDbReady(res)) return;
    const b = req.body || {};
    const id = safeText(b.id, 120);
    const pageKey = safeText(b.pageKey, 160);
    const pageLabel = safeText(b.pageLabel, 120);
    const actionTitle = safeText(b.actionTitle, 240);
    if (!id || !pageKey || !actionTitle) {
      return res.status(400).json({ ok: false, error: 'Field log tidak lengkap.' });
    }
    const actionType = ALLOWED_ACTIONS.has(b.actionType) ? b.actionType : 'update';
    const stageBadge =
      b.stageBadge && typeof b.stageBadge === 'object' ? b.stageBadge : null;
    const fields = Array.isArray(b.fields) ? b.fields.slice(0, 30) : null;
    const nowIso = safeText(b.timestampIso, 40) || new Date().toISOString();

    try {
      const result = await db.query(
        `INSERT INTO activity_logs (
          id, page_key, page_label, actor, actor_role, action_type,
          action_title, entity_label, entity_code, stage_badge, fields,
          timestamp_iso, date_key, time_text
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10::jsonb, $11::jsonb,
          $12, $13, $14
        )
        ON CONFLICT (id) DO NOTHING
        RETURNING *`,
        [
          id,
          pageKey,
          pageLabel || pageKey,
          safeText(b.actor, 120) || (req.user && req.user.nama_lengkap) || 'Admin',
          safeText(b.actorRole, 80) || 'Owner',
          actionType,
          actionTitle,
          safeText(b.entityLabel, 200),
          safeText(b.entityCode, 160),
          stageBadge ? JSON.stringify(stageBadge) : null,
          fields ? JSON.stringify(fields) : null,
          nowIso,
          safeText(b.dateKey, 20) || nowIso.slice(0, 10),
          safeText(b.timeText, 12) || '00.00',
        ]
      );
      return res.status(201).json({
        ok: true,
        data: result.rows[0] ? mapActivityRow(result.rows[0]) : { id },
      });
    } catch (err) {
      return handleDbError(res, err);
    }
  });

  return router;
}

const defaultRouter = createRouter();
defaultRouter.createRouter = createRouter;
module.exports = defaultRouter;
