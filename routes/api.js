const express = require('express');
const crypto = require('crypto');
const { body, param } = require('express-validator');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { generateToken } = require('../middleware/csrf');
const { requireAuth } = require('../middleware/apiAuth');
const { autoLogin } = require('../middleware/auth');

// GET /api/csrf — PUBLIC (tidak perlu login), return CSRF token
// generateToken adalah middleware (membaca res.locals), jadi dipasang
// sebagai middleware dulu, bukan dipanggil dengan satu argumen.
router.get('/csrf', (req, res, next) => {
  generateToken(req, res, next);
}, (req, res) => {
  res.json({ csrfToken: res.locals.csrfToken });
});

// GET /api/me — butuh authenticated session
router.get('/me', async (req, res) => {
  // DULU endpoint ini 500 untuk semua pemanggil, dua penyebab: (1)
  // req.isAuthenticated() tidak ada tanpa passport; (2) generateToken(req)
  // satu argumen juga jatuh, karena ia middleware (butuh res + next).
  // Diperbaiki 2026-10-26 supaya panel diskusi bisa menampilkan nama akun
  // yang login: pemeriksaan sesi memakai pola yang sama dengan
  // middleware/apiAuth (termasuk AUTO_LOGIN), dan token CSRF diambil
  // langsung dari sesi.
  let userId = req.session?.userId;
  if (!userId && process.env.AUTO_LOGIN === 'true') {
    try {
      if (await autoLogin(req, res)) userId = req.session.userId;
    } catch {
      // lanjut ke 401 di bawah
    }
  }
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const user = req.session;
  const csrfToken =
    user.csrfToken ?? (user.csrfToken = crypto.randomBytes(32).toString('hex'));

  res.json({
    user: {
      id: user.userId,
      username: user.username,
      nama_lengkap: user.namaLengkap || user.username,
      role: user.role
    },
    modePresentasi: true, // hardcode sesuai index.js
    csrfToken
  });
});

// POST /api/login — body: { username, password }, validasi CSRF, set session
router.post('/login',
  [
    body('username').trim().notEmpty(),
    body('password').notEmpty()
  ],
  async (req, res, next) => {
    try {
      const db = require('../db');
      const { username, password } = req.body;

      // Validate CSRF
      const validated = await validateCSRF(req);
      if (!validated) {
        return res.status(403).json({ error: 'Invalid CSRF token' });
      }
      
      // Find user
      const result = await db.one(
        'SELECT id, password, nama_lengkap, role FROM users WHERE username = $1',
        [username.toLowerCase()]
      );
      
      if (!result) {
        return res.status(401).json({ error: 'Username atau password salah' });
      }
      
      // Verify password
      const valid = await bcrypt.compare(password, result.password);
      if (!valid) {
        return res.status(401).json({ error: 'Username atau password salah' });
      }
      
      // Set session
      req.session.regenerate((err) => {
        if (err) {
          console.error('[LOGIN ERROR]', err);
          return res.status(500).json({ error: 'Login failed' });
        }
        
        req.session.userId = result.id;
        req.session.username = username.toLowerCase();
        req.session.role = result.role;
        req.session.namaLengkap = result.nama_lengkap;
        
        // Session baru = token CSRF baru juga. generateToken adalah
        // middleware (butuh res.locals), jadi di sini token di-set langsung.
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
        const newCsrfToken = req.session.csrfToken;
        
        res.json({
          ok: true,
          redirect: '/dashboard',
          csrfToken: newCsrfToken
        });
      });
    } catch (error) {
      console.error('[LOGIN ERROR]', error);
      res.status(500).json({ error: 'Login failed' });
    }
  }
);

// Helper: baca satu cookie dari header Cookie tanpa dependency cookie-parser.
function getCookie(req, name) {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

// Helper: validate CSRF token from header
async function validateCSRF(req) {
  const csrfHeader = req.headers['x-csrf-token'];
  const csrfCookie = getCookie(req, 'csrf-token');

  if (!csrfHeader || !csrfCookie) {
    return false;
  }

  // Check if headers match cookies (CSRF protection)
  return csrfHeader === csrfCookie;
}

// GET /api/logout — destroy session
router.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('[LOGOUT ERROR]', err);
      return res.status(500).json({ error: 'Logout failed' });
    }
    
    res.clearCookie('session');
    res.clearCookie('csrf-token');
    
    res.json({ ok: true, redirect: '/login' });
  });
});

// ===== REGISTER PRODUK — CRUD produk =====
router.use(['/products', '/warna', '/variants', '/bom'], requireAuth);
// Semua endpoint butuh login (session). Response: { ok: true, data } atau { ok: false, error }.

// GET /api/products — daftar produk + jumlah warna/varian + status platform
router.get('/products', async (req, res) => {
  try {
    const db = require('../db');
    const products = (await db.query(
      `SELECT p.id, p.nama_produk, p.design_code, p.brand, p.kategori, p.created_at,
              p.shopee_foto, p.tiktok_foto, p.shopify_foto,
              COUNT(DISTINCT v.warna) AS jml_warna,
              COUNT(v.id) AS jml_varian
       FROM products p
       LEFT JOIN product_variants v ON v.product_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    )).rows;
    res.json({ ok: true, data: products });
  } catch (e) {
    console.error('[API products]', e.message);
    res.status(500).json({ ok: false, error: 'Gagal memuat produk' });
  }
});

// GET /api/products/:id — detail produk + varian + BOM
router.get('/products/:id', async (req, res) => {
  try {
    const db = require('../db');
    const product = await db.one('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (!product) return res.status(404).json({ ok: false, error: 'Produk tidak ditemukan' });

    const variants = (await db.query(
      'SELECT * FROM product_variants WHERE product_id = $1 ORDER BY warna, size',
      [req.params.id]
    )).rows;

    // BOM per varian + info material
    const bom = (await db.query(
      `SELECT b.*, rm.nama AS nama_material
       FROM product_bom b
       LEFT JOIN raw_materials rm ON rm.id = b.raw_material_id
       WHERE b.variant_id IN (SELECT id FROM product_variants WHERE product_id = $1)
       ORDER BY b.variant_id, b.id`,
      [req.params.id]
    )).rows;

    res.json({ ok: true, data: { product, variants, bom } });
  } catch (e) {
    console.error('[API product detail]', e.message);
    res.status(500).json({ ok: false, error: 'Gagal memuat detail produk' });
  }
});

// POST /api/products — tambah produk baru
router.post('/products',
  [body('nama_produk').trim().notEmpty(), body('design_code').trim().notEmpty()],
  async (req, res) => {
      try {
      const db = require('../db');
      const { nama_produk, design_code, brand, kategori } = req.body;
      const r = await db.query(
        `INSERT INTO products (nama_produk, design_code, brand, kategori)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [nama_produk, design_code, brand || null, kategori || null]
      );
      res.json({ ok: true, data: { id: r.rows[0].id } });
    } catch (e) {
      console.error('[API product create]', e.message);
      res.status(500).json({ ok: false, error: 'Gagal menambah produk' });
    }
  }
);

// PUT /api/products/:id/platform — simpan foto bukti platform
router.put('/products/:id/platform',
  [body('platform').isIn(['shopee', 'tiktok', 'shopify'])],
  async (req, res) => {
      try {
      const db = require('../db');
      const { platform, foto } = req.body;
      const kolom = `${platform}_foto`;
      // Kolom sudah divalidasi via isIn di atas, aman dari SQL injection
      await db.query(`UPDATE products SET ${kolom} = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`, [foto || null, req.params.id]);
      res.json({ ok: true });
    } catch (e) {
      console.error('[API platform foto]', e.message);
      res.status(500).json({ ok: false, error: 'Gagal menyimpan foto' });
    }
  }
);

// ===== WARNA — master warna =====

// GET /api/warna — daftar warna
router.get('/warna', async (req, res) => {
  try {
    const db = require('../db');
    const rows = (await db.query('SELECT id, nama, kode FROM warna ORDER BY nama')).rows;
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error('[API warna]', e.message);
    res.status(500).json({ ok: false, error: 'Gagal memuat warna' });
  }
});

// POST /api/warna — tambah warna baru (nama + kode unik)
router.post('/warna',
  [body('nama').trim().notEmpty(), body('kode').trim().notEmpty()],
  async (req, res) => {
      try {
      const db = require('../db');
      const { nama, kode } = req.body;
      const r = await db.query(
        'INSERT INTO warna (nama, kode) VALUES ($1, $2) RETURNING id',
        [nama, kode.toUpperCase()]
      );
      res.json({ ok: true, data: { id: r.rows[0].id } });
    } catch (e) {
      if (e.code === '23505') return res.status(400).json({ ok: false, error: 'Nama/kode warna sudah dipakai' });
      console.error('[API warna create]', e.message);
      res.status(500).json({ ok: false, error: 'Gagal menambah warna' });
    }
  }
);

// ===== VARIAN — tambah/edit/hapus varian warna =====

// POST /api/products/:id/variants — tambah varian (warna + size)
router.post('/products/:id/variants',
  [body('warna').trim().notEmpty(), body('size').trim().notEmpty()],
  async (req, res) => {
      try {
      const db = require('../db');
      const { warna, warna_kode, size } = req.body;
      const r = await db.query(
        `INSERT INTO product_variants (product_id, warna, warna_kode, size)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [req.params.id, warna, warna_kode || null, size]
      );
      res.json({ ok: true, data: { id: r.rows[0].id } });
    } catch (e) {
      console.error('[API variant create]', e.message);
      res.status(500).json({ ok: false, error: 'Gagal menambah varian' });
    }
  }
);

// DELETE /api/variants/:id — hapus varian (BOM ikut terhapus via cascade/manual)
router.delete('/variants/:id', async (req, res) => {
  try {
    const db = require('../db');
    await db.query('DELETE FROM product_bom WHERE variant_id = $1', [req.params.id]);
    await db.query('DELETE FROM product_variants WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error('[API variant delete]', e.message);
    res.status(500).json({ ok: false, error: 'Gagal menghapus varian' });
  }
});

// ===== BOM — set bahan / flag no_need =====

// PUT /api/bom/:id — update baris BOM (bahan atau no_need)
router.put('/bom/:id', async (req, res) => {
  try {
    const db = require('../db');
    const { raw_material_id, qty_per_pcs, no_need } = req.body;
    await db.query(
      `UPDATE product_bom SET raw_material_id = $1, qty_per_pcs = $2, no_need = $3 WHERE id = $4`,
      [raw_material_id || null, qty_per_pcs || null, no_need || null, req.params.id]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error('[API bom update]', e.message);
    res.status(500).json({ ok: false, error: 'Gagal menyimpan BOM' });
  }
});

module.exports = router;
