import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CalendarDays,
  ExternalLink,
  FileCheck2,
  Scale,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  BOS_HELP_DESK,
  BOS_LAMPIRAN_LIST,
  BOS_SANKSI_LIST,
  BOS_TIMELINE_LIST,
  FORBIDDEN_BOS_GUIDES,
  SATUAN_BIAYA_BOS_DATA,
  TAX_DEADLINES_LIST,
  TAX_RULES_GUIDE,
  type MadrasahSettings,
  type TaxCategory,
} from '../types/bos';
import { formatRupiah, safeNumber } from '../lib/format';
import { calculateBosTax, TAX_CATEGORY_LABELS } from '../lib/tax';

interface PanduanViewProps {
  settings: MadrasahSettings;
}

type GuideTab = 'larangan' | 'pajak' | 'satuan_biaya' | 'pengadaan' | 'dokumen';

export function PanduanView({ settings }: PanduanViewProps) {
  const [tab, setTab] = useState<GuideTab>('larangan');
  const [search, setSearch] = useState('');
  const [regionSearch, setRegionSearch] = useState('');
  const [simBruto, setSimBruto] = useState(5500000);
  const [simKategori, setSimKategori] = useState<TaxCategory>('barang_ppn_only');
  const [simNpwp, setSimNpwp] = useState(true);

  const simResult = useMemo(
    () => calculateBosTax(simBruto, simKategori, settings, simNpwp),
    [simBruto, simKategori, settings, simNpwp],
  );

  const filteredLarangan = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FORBIDDEN_BOS_GUIDES;
    return FORBIDDEN_BOS_GUIDES.filter(
      (g) =>
        g.judul.toLowerCase().includes(q) ||
        g.penjelasan.toLowerCase().includes(q) ||
        g.rujukan.toLowerCase().includes(q) ||
        g.kategori.toLowerCase().includes(q),
    );
  }, [search]);

  const filteredRegions = useMemo(() => {
    const q = regionSearch.trim().toLowerCase();
    if (!q) return SATUAN_BIAYA_BOS_DATA;
    return SATUAN_BIAYA_BOS_DATA.filter(
      (r) =>
        r.provinsi.toLowerCase().includes(q) ||
        r.kabKota.toLowerCase().includes(q),
    );
  }, [regionSearch]);

  const guideTabs: { id: GuideTab; label: string; icon: typeof ShieldAlert }[] = [
    { id: 'larangan', label: '18 Larangan BOS', icon: ShieldAlert },
    { id: 'pajak', label: 'Pajak & Kalkulator', icon: Calculator },
    { id: 'satuan_biaya', label: 'Satuan Biaya BOS-14', icon: Scale },
    { id: 'pengadaan', label: 'Pengadaan & Timeline', icon: CalendarDays },
    { id: 'dokumen', label: 'Dokumen & Sanksi', icon: FileCheck2 },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500">
              Rujukan Resmi: Keputusan Dirjen Pendidikan Islam Nomor 2067 Tahun 2025 (Ditetapkan 10 Maret 2025)
            </p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
              Menu Panduan BOP RA &amp; BOS Madrasah
            </h1>
          </div>
          <div className="text-xs text-slate-600 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 self-start lg:self-auto">
            <span className="font-semibold text-emerald-900">{settings.namaMadrasah}</span>
            <span className="mx-1.5 text-emerald-400">·</span>
            <span>{settings.jenjangMadrasah} {settings.statusMadrasah === 'negeri' ? 'Negeri' : 'Swasta'}</span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
          {guideTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? 'bg-white text-emerald-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: 18 LARANGAN BOS */}
      {tab === 'larangan' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari larangan (mis. LKS, software, honor PNS, wisuda)..."
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <p className="text-xs text-slate-500">
              Menampilkan <strong className="text-slate-900">{filteredLarangan.length}</strong> aturan dari BAB II, IV.A, IV.B, IV.C &amp; VI
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLarangan.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                    <span className="font-mono font-semibold text-slate-700">
                      {item.nomor} · {item.kategori}
                    </span>
                    <span className={item.tingkat === 'Larangan Mutlak' ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {item.tingkat}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{item.judul}</span>
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">{item.penjelasan}</p>
                </div>
                <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-mono text-slate-500">
                  Rujukan: Kepdirjen 2067/2025 · {item.rujukan}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: PAJAK & KALKULATOR */}
      {tab === 'pajak' && (
        <div className="space-y-5">
          {/* Interactive Tax Simulator */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-1">
              <Calculator className="w-4 h-4 text-emerald-800" />
              <h2 className="text-sm font-semibold text-slate-900">
                Kalkulator Simulasi Pajak Belanja BOS ({settings.statusMadrasah === 'negeri' ? 'Madrasah Negeri' : 'Madrasah Swasta'})
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Pajak dihitung untuk pencatatan <strong>Buku Pembantu Pajak (BOS K-3)</strong> dan tidak dicetak pada lembar kwitansi.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nilai Bruto Transaksi (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={simBruto}
                  onChange={(e) => setSimBruto(safeNumber(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-sans tabular-nums"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Transaksi / Pajak</label>
                <select
                  value={simKategori}
                  onChange={(e) => setSimKategori(e.target.value as TaxCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  {Object.entries(TAX_CATEGORY_LABELS)
                    .filter(([k]) => k !== 'manual')
                    .map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={simNpwp}
                onChange={(e) => setSimNpwp(e.target.checked)}
                className="rounded border-slate-300 text-emerald-800"
              />
              Penyedia / penerima memiliki NPWP
            </label>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">DPP</span>
                <p className="font-sans tabular-nums font-semibold text-slate-900 mt-0.5">{formatRupiah(simResult.dpp)}</p>
              </div>
              <div>
                <span className="text-slate-500">PPN</span>
                <p className="font-sans tabular-nums font-semibold text-slate-900 mt-0.5">{formatRupiah(simResult.ppn)}</p>
              </div>
              <div>
                <span className="text-slate-500">PPh (21/22/23/4(2))</span>
                <p className="font-sans tabular-nums font-semibold text-amber-700 mt-0.5">
                  {formatRupiah(simResult.pph21 + simResult.pph22 + simResult.pph23 + simResult.pph4Ayat2)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Bersih Dibayar</span>
                <p className="font-sans tabular-nums font-bold text-emerald-800 text-sm mt-0.5">{formatRupiah(simResult.jumlahNetto)}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-600">{simResult.catatan}</p>
          </div>

          {/* Batas Waktu Setor & Lapor Pajak (BAB VII.H, hlm. 73-74) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Batas Waktu Penyetoran &amp; Pelaporan Pajak (BAB VII.H, hlm. 73–74)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5">Jenis Pajak</th>
                    <th className="text-left font-medium px-4 py-2.5">Sarana Pelaporan</th>
                    <th className="text-left font-medium px-4 py-2.5">Batas Akhir Pembayaran</th>
                    <th className="text-left font-medium px-5 py-2.5">Batas Akhir Pelaporan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {TAX_DEADLINES_LIST.map((d) => (
                    <tr key={d.jenis}>
                      <td className="px-5 py-2.5 font-semibold text-slate-900">{d.jenis}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{d.spt}</td>
                      <td className="px-4 py-2.5 text-slate-700">{d.bayar}</td>
                      <td className="px-5 py-2.5 text-slate-700">{d.lapor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Official Tax Rules Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TAX_RULES_GUIDE.map((t) => (
              <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <p className="text-xs font-mono text-emerald-800 font-semibold">{t.jenisPajak}</p>
                <h3 className="text-sm font-semibold text-slate-900">{t.kategori}</h3>
                <p className="text-xs text-slate-700"><strong>Tarif:</strong> {t.tarif}</p>
                <p className="text-xs text-slate-600"><strong>Ketentuan:</strong> {t.ambangBatas}</p>
                <p className="text-xs text-slate-600"><strong>Bayar &amp; Lapor:</strong> {t.batasBayarLapor}</p>
                <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100">{t.keterangan}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SATUAN BIAYA BOS-14 */}
      {tab === 'satuan_biaya' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">BOP Raudhatul Athfal (BAB III.B, hlm. 21)</p>
              <p className="text-2xl font-bold font-sans tabular-nums text-emerald-800 mt-1">
                Rp 600.000 <span className="text-xs font-normal text-slate-500">/ siswa / tahun</span>
              </p>
              <p className="text-xs text-slate-600 mt-1">Berlaku seragam secara nasional berdasarkan cut-off EMIS.</p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <p className="text-xs text-emerald-800 font-medium">Satuan Biaya MI Almaarif 06 Toyomarto (Kab. Malang)</p>
              <p className="text-2xl font-bold font-sans tabular-nums text-emerald-950 mt-1">
                Rp 950.000 <span className="text-xs font-normal text-emerald-800">/ siswa / tahun</span>
              </p>
              <p className="text-xs text-emerald-800/80 mt-1">
                Estimasi 160 siswa = <strong>Rp 152.000.000 / tahun</strong> (Rp 38.000.000 / triwulan).
              </p>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={regionSearch}
              onChange={(e) => setRegionSearch(e.target.value)}
              placeholder="Cari provinsi atau kabupaten/kota..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                Satuan Biaya BOS Majemuk (Lampiran BOS-14, hlm. 90–106)
              </span>
              <span className="text-slate-500">Per peserta didik / tahun</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Provinsi</th>
                    <th className="text-left font-medium px-4 py-3">Kabupaten / Kota</th>
                    <th className="text-right font-medium px-4 py-3">MI</th>
                    <th className="text-right font-medium px-4 py-3">MTs</th>
                    <th className="text-right font-medium px-5 py-3">MA / MAK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRegions.map((r) => (
                    <tr
                      key={`${r.provinsi}-${r.kabKota}`}
                      className={r.highlight ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-5 py-2.5 text-slate-700">{r.provinsi}</td>
                      <td className="px-4 py-2.5 text-slate-900">
                        {r.kabKota}
                        {r.highlight && (
                          <span className="ml-2 text-[10px] font-medium text-emerald-800">
                            (Lokasi MI Almaarif 06)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-sans tabular-nums text-slate-900">
                        {formatRupiah(r.mi)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-sans tabular-nums text-slate-900">
                        {formatRupiah(r.mts)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-sans tabular-nums text-slate-900">
                        {formatRupiah(r.ma)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PENGADAAN & TIMELINE */}
      {tab === 'pengadaan' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-800" />
                Ketentuan Pengadaan Barang/Jasa (BAB V)
              </h2>
              <p><strong className="text-slate-900">E-Purchasing (Katalog Elektronik LKPP):</strong> Minimal <strong>30%</strong> dari nilai belanja pengadaan barang/jasa.</p>
              <p><strong className="text-slate-900">Produk Dalam Negeri &amp; UMKM:</strong> Minimal <strong>40%</strong> anggaran dialokasikan untuk produk usaha mikro, kecil, dan koperasi (prioritas TKDN + BMP ≥ 40%).</p>
              <p><strong className="text-slate-900">Spesifikasi Teknis:</strong> Wajib ditetapkan oleh Kepala Madrasah/PPK untuk pengadaan di atas <strong>Rp10.000.000</strong>.</p>
              <p><strong className="text-slate-900">Metode E-Purchasing:</strong> Pembelian Langsung ≤ Rp50 juta · Negosiasi ≤ Rp200 juta · Permintaan Penawaran &gt; Rp200 juta.</p>
              <p><strong className="text-slate-900">Serah Terima (BAST):</strong> Pembayaran hanya dapat dilakukan setelah pekerjaan selesai 100% dan dibuktikan dengan BAST yang ditandatangani.</p>
              <p><strong className="text-slate-900">Syarat Pencairan Triwulan:</strong> Wajib telah membelanjakan sekurang-kurangnya <strong>80%</strong> dana yang diterima pada triwulan sebelumnya (BAB III.D).</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
              <h2 className="text-sm font-semibold text-slate-900">Prinsip &amp; Batas Honor Rutin (BAB I &amp; IV.A)</h2>
              <p><strong className="text-slate-900">5 Prinsip Pengelolaan:</strong> Fleksibilitas, Efektivitas, Efisiensi, Akuntabilitas, dan Transparansi berbasis EDM &amp; e-RKAM.</p>
              <p><strong className="text-slate-900">Batas Honor Rutin Non-ASN:</strong> Maksimal <strong>60%</strong> dari total BOS per tahun (termasuk iuran BPJS). Melebihi 60% wajib mendapat persetujuan Kepala Kemenag Kab/Kota.</p>
              <p><strong className="text-slate-900">Komponen Resmi BAB IV.B:</strong> (1.1) Honor Rutin GBPNS/Tendik · (1.2) Honor Kegiatan · (1.3) Honor Operator · (2.1) Kegiatan Rutin · (2.2.1) Non-Rutin Fisik · (2.2.2) Non-Rutin Non-Fisik · (3) Kegiatan Khusus · (4) Lain-lain.</p>
              <p><strong className="text-slate-900">Transaksi Online:</strong> Cukup melampirkan nota/invoice elektronik tanpa tanda tangan basah penyedia (BAB VI.A.5).</p>
              <p><strong className="text-slate-900">Sisa Dana 31 Desember:</strong> Jika akhir tahun anggaran masih terdapat sisa dana, wajib dikembalikan ke kas negara.</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Timeline Tahunan Pengelolaan BOS (hlm. 86)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5 w-40">Periode</th>
                    <th className="text-left font-medium px-4 py-2.5 w-44">Penanggung Jawab</th>
                    <th className="text-left font-medium px-5 py-2.5">Kegiatan Utama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {BOS_TIMELINE_LIST.map((item) => (
                    <tr key={item.bulan}>
                      <td className="px-5 py-2.5 font-mono font-semibold text-emerald-900 whitespace-nowrap">{item.bulan}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">{item.pihak}</td>
                      <td className="px-5 py-2.5 text-slate-600">{item.kegiatan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DOKUMEN, SANKSI & BANTUAN */}
      {tab === 'dokumen' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Daftar Lampiran &amp; Format Standar BOS (hlm. 87)
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {BOS_LAMPIRAN_LIST.map((l) => (
                <div key={l.kode} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="font-mono font-semibold text-emerald-900 shrink-0 w-20">{l.kode}</span>
                  <span className="flex-1 text-slate-700">{l.nama}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Sanksi Penyalahgunaan (BAB VIII.C, hlm. 84)
              </h2>
              <ul className="space-y-2 text-xs text-slate-600 leading-relaxed list-disc pl-4">
                {BOS_SANKSI_LIST.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-600">
              <h2 className="text-sm font-semibold text-slate-900">Layanan &amp; Pengaduan P3M (BAB IX)</h2>
              <p>Tim Pengelola BOP &amp; BOS Tingkat Pusat Kemenag RI:</p>
              <p>Email: <span className="font-mono text-slate-900">{BOS_HELP_DESK.email}</span></p>
              <p>WhatsApp: <span className="font-mono text-slate-900">{BOS_HELP_DESK.whatsapp}</span></p>
              <div className="flex flex-wrap gap-3 pt-2">
                <a href={BOS_HELP_DESK.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium">
                  Dit. KSKK Madrasah <ExternalLink className="w-3 h-3" />
                </a>
                <a href={BOS_HELP_DESK.formatSurat} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium">
                  Format Surat BOS <ExternalLink className="w-3 h-3" />
                </a>
                <a href={BOS_HELP_DESK.erkamGuide} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium">
                  Panduan e-RKAM <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
