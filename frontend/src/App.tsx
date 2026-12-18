import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Material from './pages/Material';
import Product from './pages/Product';
import RegisterProduk from './pages/RegisterProduk';
import Whitelabel from './pages/Whitelabel';
import ProductionFulfillment from './pages/ProductionFulfillment';
import PapanProduksi from './pages/production-fulfillment/PapanProduksi';
import ApprovalTransactions from './pages/ApprovalTransactions';
import RawMaterialDashboard from './pages/RawMaterialDashboard';
import BalancingRawMaterial from './pages/BalancingRawMaterial';
import HppPratinjau from './pages/HppPratinjau';
import HppHargaJual from './pages/HppHargaJual';
import BarangDatang from './pages/BarangDatang';
import BomHpp from './pages/BomHpp';
import { Shell } from './components/Shell';

function App() {
  return (
    <Routes>
      {/* Login page - no shell */}
      <Route path="/login" element={<Login />} />

      {/* All other pages wrapped in Shell with sidebar */}
      <Route path="/" element={
        <Shell>
          <Dashboard />
        </Shell>
      } />

      {/* URL model lama (dihilangkan 2026-12-10 atas keputusan pemilik:
          pakai model baru semua) dialihkan ke padanan barunya, bukan
          dibiarkan 404 — bookmark dan tautan lama tetap mendarat di
          halaman yang maksudnya sama. Rutenya sengaja tetap didaftarkan
          di sini supaya daftar rute React dan whitelist SPA backend
          (tests/spaRoutes.test.js) tetap sinkron. */}
      <Route path="/stok-material" element={<Navigate to="/modul/material" replace />} />
      <Route path="/master-data" element={<Navigate to="/modul/material" replace />} />
      <Route path="/pembelian-material" element={<Navigate to="/modul/approval-transactions" replace />} />
      <Route path="/purchase-orders" element={<Navigate to="/modul/approval-transactions" replace />} />
      <Route path="/products" element={<Navigate to="/modul/product" replace />} />
      <Route path="/production-batches" element={<Navigate to="/modul/production-fulfillment" replace />} />
      <Route path="/bom" element={<Navigate to="/modul/bom-hpp" replace />} />
      <Route path="/hpp" element={<Navigate to="/modul/hpp-baru" replace />} />
      <Route path="/vendors" element={<Navigate to="/" replace />} />

      {/* ===== 7 modul model baru (daftar kolom owner, 7 September 2026) =====
          Masing-masing punya URL sendiri supaya bisa dibuka satu per satu. */}
      <Route path="/modul/material" element={
        <Shell>
          <Material />
        </Shell>
      } />
      {/* Prototipe Data Grid pembanding — ikut dihilangkan bersama model
          lama (2026-12-10); URL-nya dialihkan ke tabel Material. */}
      <Route path="/modul/material-grid" element={<Navigate to="/modul/material" replace />} />
      <Route path="/modul/product" element={
        <Shell>
          <Product />
        </Shell>
      } />
      <Route path="/modul/whitelabel" element={
        <Shell>
          <Whitelabel />
        </Shell>
      } />
      {/* Register Produk, di section REGISTER. Halaman sendiri, bukan bagian
          dari /modul/product: yang dibaca di sana angka stok per varian, dan
          itu daftar yang jauh lebih panjang daripada tabel identitas produk. */}
      <Route path="/modul/register-produk" element={
        <Shell>
          <RegisterProduk />
        </Shell>
      } />
      {/* Papan kanban, di section PROGRESS. URL lamanya (`/modul/production-
          fulfillment`) sengaja TETAP di sini dan tetap menunjuk papan — itu
          URL yang sudah dipakai saat merekam video, dan berpindahnya papan ke
          section lain tidak boleh membuat link lama menampilkan halaman yang
          berbeda dari yang dilihat terakhir kali. */}
      <Route path="/modul/production-fulfillment" element={
        <Shell>
          <PapanProduksi />
        </Shell>
      } />
      <Route path="/modul/approval-transactions" element={
        <Shell>
          <ApprovalTransactions />
        </Shell>
      } />
      <Route path="/modul/balancing-raw-material" element={
        <Shell>
          <BalancingRawMaterial />
        </Shell>
      } />
      <Route path="/modul/raw-material-dashboard" element={
        <Shell>
          <RawMaterialDashboard />
        </Shell>
      } />
      {/* Tabel 40 kolomnya, tetap di Master Data. URL-nya baru dan terpisah,
          supaya kedua halaman bisa dibedakan tanpa bergantung pada state. */}
      <Route path="/modul/production-fulfillment-table" element={
        <Shell>
          <ProductionFulfillment />
        </Shell>
      } />
      <Route path="/modul/hpp-baru" element={
        <Shell>
          <HppPratinjau />
        </Shell>
      } />
      {/* Hasil HPP per KARTU — beda butir dari /modul/hpp-baru yang per
          SHIPMENT dan cuma White Label. Dua halaman, bukan satu dengan saklar:
          yang dicari di sini "semua produk, HPP-nya berapa". */}
      <Route path="/modul/hpp-harga-jual" element={
        <Shell>
          <HppHargaJual />
        </Shell>
      } />
      <Route path="/modul/barang-datang" element={
        <Shell>
          <BarangDatang />
        </Shell>
      } />
      <Route path="/modul/bom-hpp" element={
        <Shell>
          <BomHpp />
        </Shell>
      } />

      {/* Fallback */}
      <Route path="*" element={
        <Shell>
          <div className="p-8">Coming soon...</div>
        </Shell>
      } />
    </Routes>
  );
}

export default App;
