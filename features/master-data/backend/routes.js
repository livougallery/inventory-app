// Master Data — endpoint baca gabungan untuk tujuh tabel Master Data.
//
// Register dan kartu Progress sudah punya endpoint sendiri. Endpoint ini hanya
// menyediakan sumber yang belum terekspos utuh:
//   - material master + varian + lokasi + foto + harga terakhir
//   - item purchase order database (transaksi Material)
//   - lapisan material_batches yang masih tersisa (FIFO)
//   - shipment + invoice lama (pengayaan White Label/HPP)
//
// Read-only dan tanpa DDL. Kota-negara shipment dan tanggal Finance
// Validate tidak dibuat-buat di sini karena memang belum tersimpan sebagai
// field persisten.
//
// Blok live-semua (poTransactions/files/hppSnapshots) ditambah 2026-12-17:
// sumbernya tabel baru features/live-semua/sql/schema.sql. Selama DDL itu
// belum dijalankan pemilik, bloknya array kosong + ddlBelumJalan: true dan
// endpoint ini tetap 200 — Master Data lama tidak boleh ikut mati hanya
// karena tabel barunya belum ada. poTransactions membawa source/id stabil
// ('po-board:<card>:<item>') untuk dedupe terhadap transactions lama di
// mapper frontend.
const express = require('express');
const db = require('../../../db');
const { requireAuth } = require('../../../middleware/apiAuth');
const { fetchLiveSemuaForMasterData } = require('../../live-semua/backend/queries');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const [variantRows, materialRows, transactionRows, batchRows, invoiceRows, shipmentRows] =
      await Promise.all([
        db.query(`
          SELECT id, raw_material_id, nama_varian, stok, satuan
          FROM raw_material_variants
          ORDER BY nama_varian, id
        `),
        db.query(`
          SELECT rm.id, rm.kode_bahan, rm.nama, rm.tipe, rm.jenis, rm.satuan,
                 rm.stok, rm.created_at, rm.updated_at,
                 lok.nama AS lokasi,
                 hb.harga_terakhir,
                 ph.foto_path
          FROM raw_materials rm
          LEFT JOIN locations lok ON lok.id = rm.lokasi_id
          LEFT JOIN LATERAL (
            SELECT mb.harga_satuan AS harga_terakhir
            FROM material_batches mb
            WHERE mb.raw_material_id = rm.id
            ORDER BY mb.tgl_masuk DESC, mb.id DESC
            LIMIT 1
          ) hb ON TRUE
          LEFT JOIN LATERAL (
            SELECT pph.file_path AS foto_path
            FROM raw_material_photos pph
            WHERE pph.raw_material_id = rm.id
            ORDER BY pph.is_primary DESC, pph.id DESC
            LIMIT 1
          ) ph ON TRUE
          ORDER BY rm.nama, rm.id
        `),
        db.query(`
          SELECT poi.id,
                 poi.purchase_order_id,
                 poi.raw_material_id,
                 poi.variant_id AS raw_material_variant_id,
                 po.tgl_beli AS tanggal,
                 rm.tipe AS kategori,
                 rm.kode_bahan AS workcode,
                 rm.jenis,
                 rm.nama,
                 ph.foto_path,
                 rmv.nama_varian AS variasi,
                 poi.qty,
                 COALESCE(NULLIF(rmv.satuan, ''), rm.satuan) AS unit,
                 poi.harga_satuan AS harga_per_unit,
                 v.nama AS supplier,
                 u.username AS pic,
                 po.flow_transaksi AS flow_transaction,
                 lok.nama AS lokasi,
                 pop.file_path AS proof_of_invoice_path,
                 po.status,
                 po.validated_at AS finance_validation
          FROM purchase_order_items poi
          JOIN purchase_orders po ON po.id = poi.purchase_order_id
          JOIN raw_materials rm ON rm.id = poi.raw_material_id
          LEFT JOIN raw_material_variants rmv ON rmv.id = poi.variant_id
          LEFT JOIN vendors v ON v.id = po.vendor_id
          LEFT JOIN users u ON u.id = po.created_by
          LEFT JOIN locations lok ON lok.id = rm.lokasi_id
          LEFT JOIN LATERAL (
            SELECT pph.file_path AS foto_path
            FROM raw_material_photos pph
            WHERE pph.raw_material_id = rm.id
            ORDER BY pph.is_primary DESC, pph.id DESC
            LIMIT 1
          ) ph ON TRUE
          LEFT JOIN LATERAL (
            SELECT file_path
            FROM purchase_order_photos
            WHERE purchase_order_id = po.id
            ORDER BY id DESC
            LIMIT 1
          ) pop ON TRUE
          ORDER BY po.tgl_beli DESC, poi.id DESC
        `),
        db.query(`
          SELECT id, raw_material_id, qty_sisa, harga_satuan, tgl_masuk
          FROM material_batches
          WHERE qty_sisa > 0
          ORDER BY raw_material_id, tgl_masuk, id
        `),
        db.query(`
          SELECT si.id,
                 si.shipment_id,
                 si.supplier_name AS nama_supplier,
                 si.supplier_invoice_no AS no_invoice_supplier,
                 si.sku_supplier,
                 si.qty,
                 si.harga_per_pcs,
                 c.kode AS mata_uang,
                 si.kurs,
                 si.subtotal_idr,
                 p.nama_produk AS nama_product,
                 p.design_code,
                 pv.gram_per_pcs
          FROM shipment_invoices si
          LEFT JOIN currencies c ON c.id = si.currency_id
          LEFT JOIN product_variants pv ON pv.id = si.variant_id
          LEFT JOIN products p ON p.id = pv.product_id
          ORDER BY si.shipment_id, si.id
        `),
        db.query(`
          SELECT id,
                 code AS kode_shipment,
                 tgl_kirim,
                 freight_forwarder,
                 logistic_invoice_no AS no_invoice_logistic,
                 price_per_kg AS harga_per_kg,
                 total_kg,
                 total_pcs
          FROM shipments
          ORDER BY tgl_kirim DESC, id DESC
        `),
      ]);

    const variantsByMaterial = new Map();
    for (const variant of variantRows.rows) {
      const list = variantsByMaterial.get(variant.raw_material_id) ?? [];
      list.push({
        id: variant.id,
        nama_varian: variant.nama_varian,
        stok: variant.stok,
        satuan: variant.satuan,
      });
      variantsByMaterial.set(variant.raw_material_id, list);
    }

    const invoicesByShipment = new Map();
    for (const invoice of invoiceRows.rows) {
      const { shipment_id, ...rest } = invoice;
      const list = invoicesByShipment.get(shipment_id) ?? [];
      list.push(rest);
      invoicesByShipment.set(shipment_id, list);
    }

    const liveSemua = await fetchLiveSemuaForMasterData(db);

    res.json({
      ok: true,
      data: {
        materials: materialRows.rows.map((material) => ({
          ...material,
          variants: variantsByMaterial.get(material.id) ?? [],
        })),
        transactions: transactionRows.rows,
        batches: batchRows.rows,
        shipments: shipmentRows.rows.map((shipment) => ({
          ...shipment,
          invoices: invoicesByShipment.get(shipment.id) ?? [],
        })),
        poTransactions: liveSemua.poTransactions,
        files: liveSemua.files,
        hppSnapshots: liveSemua.hppSnapshots,
        ddlBelumJalan: liveSemua.ddlBelumJalan,
      },
    });
  } catch (error) {
    console.error('[masterDataApi] GET error:', error.message);
    res.status(500).json({ ok: false, error: 'Gagal memuat Master Data' });
  }
});

module.exports = router;
