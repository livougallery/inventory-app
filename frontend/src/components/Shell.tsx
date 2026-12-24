import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  Shirt,
  Truck,
  Table2,
  SquareKanban,
  Calculator,
  PackageCheck,
  ListTree,
  ClipboardList,
  ClipboardCheck,
  TrendingUp,
  Scale,
  Boxes,
  History,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { ActivityLogDrawer } from '@/components/ActivityLogDrawer';
import { filterActivityLogs, useActivityLogStore } from '@/lib/activityLogStore';

interface NavItem {
  path: string;
  label: string;
  icon: React.ElementType;
  roles?: string[]; // Optional role-based visibility
  /** Nama tampilan di breadcrumb bila berbeda dari label sidebar. */
  breadcrumb?: string;
  /** Section induk untuk breadcrumb (mis. "Master Data"). */
  section?: string;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

// ===== Model baru saja (keputusan pemilik, 2026-12-10) =====
//
// Dulu di sini ada saklar mode presentasi: selama menyala, sidebar hanya
// berisi modul baru dan halaman model lama dialihkan. Saklar itu dimatikan
// 2026-12-09 menjelang live — tapi menu model lama yang ikut kembali
// (Stok Material, Pembelian Material, BOM, Vendor, Products, Purchase
// Orders, Production Batches, HPP lama) ternyata tidak diinginkan lagi.
// Pemilik memutuskan model lama dihilangkan seluruhnya: sidebar hanya
// Dashboard + modul model baru, dan URL model lama dialihkan ke padanan
// barunya di App.tsx. Berkas halaman lamanya masih ada di repo (belum
// dihapus) — yang dicabut menunya dan rutenya.

// Modul pratinjau sesuai daftar kolom owner, 7 September 2026 — semuanya
// berbentuk tabel dengan daftar kolom yang panjang, jadi semuanya tinggal di
// "Master Data". Papannya TIDAK di sini: ia dipisah ke `papanProgress` di
// bawah, karena yang dibaca di sana sebaran kartu antar tahap, bukan urutan
// kolom.
const modulBaru: NavItem[] = [
  { path: '/modul/material', label: 'Material', icon: Package, section: 'Master Data' },
  { path: '/modul/product', label: 'Product', icon: Shirt, section: 'Master Data' },
  { path: '/modul/whitelabel', label: 'White Label', icon: Truck, section: 'Master Data' },
  {
    path: '/modul/production-fulfillment-table',
    label: 'Production Fulfillment',
    // Ikon tabel, bukan ikon papan: menu ini membuka 40 kolomnya, dan labelnya
    // sama persis dengan menu di PROGRESS — ikonnyalah yang membedakan keduanya
    // saat sidebar dipindai cepat.
    icon: Table2,
    section: 'Master Data',
  },
  { path: '/modul/hpp-baru', label: 'HPP', icon: Calculator, section: 'Master Data' },
  { path: '/modul/barang-datang', label: 'Barang Datang', icon: PackageCheck, section: 'Master Data' },
  { path: '/modul/bom-hpp', label: 'BOM + HPP Production', icon: ListTree, section: 'Master Data' },
];

/**
 * Register Produk, di section REGISTER.
 *
 * Section sendiri, bukan ikut "Master Data", meski isinya juga daftar produk.
 * Yang dibaca di sini angka yang bergerak tiap hari — stok per varian dan
 * harga jualnya — sedangkan Master Data berisi identitas yang jarang berubah.
 * Menggabungkannya membuat satu section bercampur dua jenis isi, dan yang
 * paling sering dibuka justru terkubur di antara yang paling jarang diubah.
 *
 * Posisinya di antara Master Data dan Progress, sesuai permintaan owner:
 * data induk dulu, lalu pencatatan, baru pekerjaan yang sedang berjalan.
 */
const menuRegister: NavItem[] = [
  {
    path: '/modul/register-produk',
    label: 'Register',
    icon: ClipboardList,
    section: 'Register',
  },
];

/**
 * Papan kanban Production Fulfillment, di section PROGRESS.
 *
 * Judul sectionnya "Progress" (huruf besar-kecilnya diseragamkan dengan
 * "Master Data"), tapi di sidebar tetap terbaca PROGRESS — huruf besarnya
 * dipasang CSS, bukan ditulis di data.
 */
const papanProgress: NavItem[] = [
  {
    path: '/modul/production-fulfillment',
    label: 'Production Fulfillment',
    icon: SquareKanban,
    section: 'Progress',
  },
  {
    path: '/modul/approval-transactions',
    label: 'Approval Transactions',
    icon: ClipboardCheck,
    section: 'Progress',
  },
  {
    path: '/modul/balancing-raw-material',
    label: 'Balancing Raw Material',
    icon: Scale,
    section: 'Progress',
  },
];

/**
 * Halaman laporan, di section REPORT — paling bawah, setelah Progress.
 *
 * Section sendiri, bukan ikut "Master Data": isinya bukan data induk yang
 * diubah, tapi hasil yang DIBACA (HPP & harga jual per SKU). Pemisahan ini
 * juga keputusan pemilik (2026-10-08): saat presentasi, laporan tidak boleh
 * tercampur dengan daftar yang dikelola tiap hari.
 */
const menuReport: NavItem[] = [
  {
    path: '/modul/hpp-harga-jual',
    label: 'HPP & Harga Jual',
    // Panah naik, bukan kalkulator: kalkulator sudah dipakai "HPP" di
    // Master Data, dan dua ikon yang sama membuat barisnya sulit dibedakan
    // saat sidebar dipindai cepat.
    icon: TrendingUp,
    section: 'Report',
  },
  {
    path: '/modul/raw-material-dashboard',
    label: 'Monitoring Raw Material',
    icon: Boxes,
    section: 'Report',
  },
];

// Modul model baru dalam empat section — Master Data (tabel), Register
// (pencatatan produk), Progress (papan), dan Report (hasil yang dibaca,
// paling bawah). Urutannya mengikuti alur kerja: data induk dulu, lalu
// pencatatan, lalu pekerjaan yang sedang berjalan, terakhir laporannya.
const sectionModelBaru: NavSection[] = [
  {
    title: 'Master Data',
    items: modulBaru,
  },
  {
    title: 'Register',
    items: menuRegister,
  },
  {
    title: 'Progress',
    items: papanProgress,
  },
  {
    title: 'Report',
    items: menuReport,
  },
];

// Sidebar: Dashboard paling atas (tanpa judul section — ia halaman muka,
// bukan bagian dari kelompok mana pun), lalu empat section model baru.
const navSections: NavSection[] = [
  {
    items: [{ path: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  ...sectionModelBaru,
];

function resolvePageMeta(pathname: string): { key: string; label: string; section?: string } {
  for (const section of navSections) {
    for (const item of section.items) {
      if (item.path === pathname) {
        return {
          key: item.path,
          label: item.breadcrumb ?? item.label,
          section: item.section,
        };
      }
    }
  }
  const lastSeg = pathname.split('/').filter(Boolean).pop();
  if (!lastSeg) return { key: '/', label: 'Dashboard' };
  const label = lastSeg
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
  return { key: pathname, label };
}

export function Shell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const { logs } = useActivityLogStore();
  const pageMeta = resolvePageMeta(location.pathname);
  const pageActivityCount = filterActivityLogs(logs, { pageKey: pageMeta.key }).length;
  // Papan kanban Production Fulfillment BUTUH tinggi pasti (permintaan
  // pemilik 2026-10-27: tiap stage scroll sendiri). Rantai `min-h-0` dari
  // halaman ke daftar kartu hanya bekerja bila ada leluhur bertinggi pasti:
  // tanpa itu papan tumbuh setinggi isinya dan yang scroll adalah halaman.
  // Karena itu HANYA di rute ini `main` dikunci setinggi viewport desktop
  // minus bar utilitas 44px (`md:h-[calc(100dvh-2.75rem)]` + `flex-none`).

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col fixed inset-y-0 border-r bg-card transition-[width] duration-200',
          collapsed ? 'w-14' : 'w-64'
        )}
      >
        <div className={cn('flex h-14 items-center border-b shrink-0', collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4')}>
          {collapsed ? (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCollapsed(false)} title="Buka sidebar">
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <>
              <Link to="/" className="flex min-w-0 items-center gap-2 font-semibold">
                <ShoppingCart className="h-6 w-6 shrink-0 text-primary" />
                <span className="truncate">Inventory System</span>
              </Link>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setCollapsed(true)} title="Tutup sidebar">
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-auto py-4">
          {navSections.map((section, si) => (
            <div key={section.title ?? `s${si}`}>
              {si > 0 && <Separator className="my-3" />}
              {section.title && !collapsed && (
                <p className="px-4 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {section.title}
                </p>
              )}
              <div className={cn('space-y-1', collapsed ? 'px-1.5' : 'px-3')}>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path;

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        'flex items-center gap-3 rounded-md py-2 text-sm font-medium transition-colors',
                        collapsed ? 'justify-center px-2' : 'px-3',
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-40 h-14 flex items-center justify-between gap-2 border-b bg-card px-4">
        <div className="flex items-center gap-2 font-semibold">
          <ShoppingCart className="h-6 w-6 text-primary" />
          <span>Inventory</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => setActivityOpen(true)}
          aria-label={`Buka Activity Log ${pageMeta.label}`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Activity Log</span>
        </Button>
      </header>

      {/* Main area */}
      <div
        className={cn(
          'flex-1 min-w-0 flex flex-col transition-[padding] duration-200',
          collapsed ? 'md:pl-14' : 'md:pl-64'
        )}
      >
        {/* Slim desktop utility bar with page breadcrumb + Activity Log trigger */}
        <header className="hidden md:flex sticky top-0 z-30 h-11 shrink-0 items-center justify-between border-b bg-card/95 backdrop-blur px-6">
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {pageMeta.section && (
              <>
                <span className="truncate">{pageMeta.section}</span>
                <span className="text-border">/</span>
              </>
            )}
            <span className="truncate font-medium text-foreground">{pageMeta.label}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs font-medium"
            onClick={() => setActivityOpen(true)}
            aria-label={`Buka Activity Log ${pageMeta.label}`}
          >
            <History className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Activity Log</span>
            {pageActivityCount > 0 && (
              <span className="ml-0.5 rounded bg-muted px-1.5 py-0 text-[10px] font-semibold tabular-nums text-muted-foreground">
                {pageActivityCount}
              </span>
            )}
          </Button>
        </header>

        {/* Page Content */}
        <main
          className={cn(
            'flex min-w-0 flex-col p-4 pt-5 md:p-6 md:pt-5',
            location.pathname === '/modul/production-fulfillment'
              ? 'min-h-0 md:h-[calc(100dvh-2.75rem)] md:flex-none'
              : 'flex-1'
          )}
        >
          {children}
        </main>
      </div>

      <ActivityLogDrawer
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        pageKey={pageMeta.key}
        pageLabel={pageMeta.label}
      />
    </div>
  );
}
