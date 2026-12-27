import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
} from 'recharts';
import {
  ArrowRight,
  Banknote,
  FileSpreadsheet,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  BkuEntry,
  ErkamItem,
  KwitansiItem,
  MadrasahSettings,
  NavTab,
} from '../types/bos';
import { formatRupiah, formatTanggalIndo, getMonthLabel, getTahapDisplay } from '../lib/format';
import {
  computeErkamStageTotals,
  getErkamItemAmountForTahap,
  resolveKwitansiForTahap,
} from '../lib/erkamSplit';

interface DashboardViewProps {
  settings: MadrasahSettings;
  erkam: ErkamItem[];
  allErkam?: ErkamItem[];
  kwitansi: KwitansiItem[];
  allKwitansi?: KwitansiItem[];
  bku: BkuEntry[];
  onNavigate: (tab: NavTab) => void;
}

export function DashboardView({
  settings,
  erkam,
  allErkam,
  kwitansi,
  allKwitansi,
  bku,
  onNavigate,
}: DashboardViewProps) {
  const tahapLabel = getTahapDisplay(settings.tahapBos);
  const tahapKey: 'Tahap 1' | 'Tahap 2' = tahapLabel === 'Tahap 2' ? 'Tahap 2' : 'Tahap 1';

  const sourceErkam = useMemo(
    () => (allErkam && allErkam.length > 0 ? allErkam : erkam),
    [allErkam, erkam],
  );

  const activeErkamIds = useMemo(
    () => new Set(sourceErkam.map((e) => e.id)),
    [sourceErkam],
  );

  const stageBreakdown = useMemo(
    () => computeErkamStageTotals(sourceErkam),
    [sourceErkam],
  );

  const sourceKwitansi = useMemo(
    () => (allKwitansi && allKwitansi.length > 0 ? allKwitansi : kwitansi),
    [allKwitansi, kwitansi],
  );

  const resolvedKw = useMemo(
    () =>
      resolveKwitansiForTahap(
        sourceKwitansi,
        activeErkamIds,
        tahapKey,
        stageBreakdown.splitEvenly,
      ),
    [sourceKwitansi, activeErkamIds, tahapKey, stageBreakdown.splitEvenly],
  );

  const stats = useMemo(() => {
    const totalErkam = sourceErkam.reduce(
      (sum, e) => sum + getErkamItemAmountForTahap(e, tahapKey, stageBreakdown.splitEvenly),
      0,
    );
    const pagu = totalErkam;
    const totalRealisasi = resolvedKw.slices.reduce((sum, s) => sum + s.amount, 0);
    const totalPajak = resolvedKw.slices.reduce((sum, { item: k }) => sum + (k.totalPajak || 0), 0);

    const totalDebit = bku.reduce((sum, b) => sum + (b.debit || 0), 0);
    const totalKredit = bku.reduce((sum, b) => sum + (b.kredit || 0), 0);
    const saldoBku = bku.length > 0 ? totalDebit - totalKredit : 0;
    const serapanPersen = pagu > 0 ? Math.min(100, (totalRealisasi / pagu) * 100) : 0;

    return { pagu, totalRealisasi, totalPajak, saldoBku, serapanPersen, totalErkam };
  }, [sourceErkam, stageBreakdown.splitEvenly, tahapKey, resolvedKw.slices, bku]);

  const komponenChartData = useMemo(() => {
    const map = new Map<string, { name: string; fullName: string; anggaran: number; realisasi: number }>();
    sourceErkam.forEach((e) => {
      const amt = getErkamItemAmountForTahap(e, tahapKey, stageBreakdown.splitEvenly);
      if (amt <= 0) return;
      const key = e.komponenBos || 'Lainnya';
      const curr = map.get(key) ?? {
        name: key.length > 18 ? `${key.slice(0, 18)}…` : key,
        fullName: key,
        anggaran: 0,
        realisasi: 0,
      };
      curr.anggaran += amt;
      map.set(key, curr);
    });
    resolvedKw.slices.forEach(({ item: k, amount }) => {
      const key = k.komponenBos || 'Lainnya';
      const curr = map.get(key) ?? {
        name: key.length > 18 ? `${key.slice(0, 18)}…` : key,
        fullName: key,
        anggaran: 0,
        realisasi: 0,
      };
      curr.realisasi += amount;
      map.set(key, curr);
    });
    return Array.from(map.values()).slice(0, 6);
  }, [sourceErkam, resolvedKw.slices, tahapKey, stageBreakdown.splitEvenly]);

  const monthlyCashflow = useMemo(() => {
    const map = new Map<string, { month: string; key: string; masuk: number; keluar: number }>();
    bku.forEach((b) => {
      const key = b.tanggal.slice(0, 7);
      const curr = map.get(key) ?? { month: getMonthLabel(b.tanggal), key, masuk: 0, keluar: 0 };
      curr.masuk += b.debit || 0;
      curr.keluar += b.kredit || 0;
      map.set(key, curr);
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [bku]);

  const recentKwitansi = useMemo(
    () => [...kwitansi].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5),
    [kwitansi],
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            <span>{settings.namaMadrasah}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Tahun Anggaran {settings.tahunAnggaran}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{getTahapDisplay(settings.tahapBos)}</span>
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Ringkasan &amp; Analitik Dana BOS
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('kwitansi')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-4 h-4" />
            Buat Kwitansi
          </button>
        </div>
      </div>

      {/* KPI Cards — colorful, crisp, Poppins currency font */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 bg-gradient-to-br from-emerald-700 to-teal-800 text-white shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-emerald-100">Pagu / ERKAM {tahapLabel}</p>
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold font-sans tabular-nums tracking-tight text-white">
            {formatRupiah(stats.pagu)}
          </p>
          <p className="mt-2 text-xs text-emerald-100/90">
            {sourceErkam.length} item rencana aktif
          </p>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-blue-100">Total Realisasi Belanja</p>
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Receipt className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold font-sans tabular-nums tracking-tight text-white">
            {formatRupiah(stats.totalRealisasi)}
          </p>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="flex-1 h-1.5 bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-300"
                style={{ width: `${stats.serapanPersen}%` }}
              />
            </div>
            <span className="text-xs font-sans tabular-nums font-semibold text-white">
              {stats.serapanPersen.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-violet-100">Sisa Saldo Kas (BKU)</p>
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Wallet className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold font-sans tabular-nums tracking-tight text-white">
            {formatRupiah(stats.saldoBku)}
          </p>
          <p className="mt-2 text-xs text-violet-100/90">
            {bku.length} transaksi tercatat
          </p>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-amber-50">Total Pajak Dipungut</p>
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Banknote className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold font-sans tabular-nums tracking-tight text-white">
            {formatRupiah(stats.totalPajak)}
          </p>
          <p className="mt-2 text-xs text-amber-50/90">
            PPN &amp; PPh 21/22/23/4(2)
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Realisasi vs Anggaran per Komponen BOS
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan otomatis antara impor ERKAM dan kwitansi terbit
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>

          {komponenChartData.length === 0 ? (
            <div className="h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">Belum ada grafik komponen</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Impor berkas e-RKAM atau tambah rencana kegiatan untuk melihat serapan anggaran secara real-time.
              </p>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={komponenChartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}jt` : `${Math.round(v / 1000)}rb`)}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => formatRupiah(Number(val))}
                    labelFormatter={(_, payload) =>
                      String((payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? '')
                    }
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="anggaran" name="Anggaran ERKAM" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="realisasi" name="Realisasi Kwitansi" fill="#065f46" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Arus Kas Bulanan (BKU)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Penerimaan dan pengeluaran kas BOS
              </p>
            </div>
          </div>

          {monthlyCashflow.length === 0 ? (
            <div className="h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">Belum ada catatan BKU</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Catat penerimaan atau pengeluaran di Buku Kas Umum untuk menampilkan tren arus kas.
              </p>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyCashflow} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(0)}jt` : `${Math.round(v / 1000)}rb`)}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => formatRupiah(Number(val))}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="masuk" name="Kas Masuk" stroke="#065f46" fill="#065f46" fillOpacity={0.14} strokeWidth={2} />
                  <Area type="monotone" dataKey="keluar" name="Kas Keluar" stroke="#b45309" fill="#b45309" fillOpacity={0.12} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Split: Recent Transactions + Compliance Reminder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Kwitansi Transaksi Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('kwitansi')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap"
            >
              Lihat semua
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentKwitansi.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada kwitansi tercatat. Mulai dengan mengimpor ERKAM atau membuat kwitansi baru.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Nomor / Uraian</th>
                    <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Tanggal</th>
                    <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Bruto</th>
                    <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Pajak</th>
                    <th className="text-left font-medium px-5 py-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentKwitansi.map((k) => (
                    <tr key={k.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 line-clamp-1">{k.uraian}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {k.nomorKwitansi} · {k.dibayarKepada}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatTanggalIndo(k.tanggal, 'id-short')}
                      </td>
                      <td className="px-4 py-3 text-right font-sans tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(k.jumlahBruto)}
                      </td>
                      <td className="px-4 py-3 text-right font-sans tabular-nums text-amber-700 whitespace-nowrap">
                        {formatRupiah(k.totalPajak)}
                      </td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            k.status === 'terverifikasi'
                              ? 'text-emerald-700 font-semibold'
                              : k.status === 'lunas'
                                ? 'text-slate-800 font-medium'
                                : 'text-amber-700 font-medium'
                          }
                        >
                          {k.status === 'terverifikasi'
                            ? 'Terverifikasi'
                            : k.status === 'lunas'
                              ? 'Lunas'
                              : 'Draft'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-700 mb-3">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">Kepatuhan Juknis 2067/2025</h2>
            </div>

            {(() => {
              const honorTotal = resolvedKw.slices
                .filter(({ item: k }) => k.komponenBos.startsWith('1.1') || k.komponenBos.toLowerCase().includes('honor rutin'))
                .reduce((s, { amount }) => s + amount, 0);
              const honorPct = stats.pagu > 0 ? (honorTotal / stats.pagu) * 100 : 0;
              return (
                <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                  <div className="pb-3 border-b border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-medium text-slate-900">Rasio Honor Rutin (Maks. 60%)</span>
                      <span className={`font-sans tabular-nums font-semibold ${honorPct > 60 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {honorPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${honorPct > 60 ? 'bg-rose-600' : 'bg-emerald-700'}`}
                        style={{ width: `${Math.min(100, honorPct)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {honorPct > 60
                        ? 'Melebihi 60%: wajib persetujuan Kepala Kemenag Kab/Kota.'
                        : 'Dalam batas aman BAB IV.A poin 7.'}
                    </p>
                  </div>

                  <div className="pb-3 border-b border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-medium text-slate-900">Syarat Pencairan Berikutnya (≥ 80%)</span>
                      <span className={`font-sans tabular-nums font-semibold ${stats.serapanPersen >= 80 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {stats.serapanPersen.toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {stats.serapanPersen >= 80
                        ? 'Memenuhi syarat pengajuan tahap berikutnya.'
                        : 'Wajib serap min. 80% dana yang diterima (BAB III.D).'}
                    </p>
                  </div>

                  <p className="text-[11.5px]">
                    <strong className="text-slate-900">PPh 22 Dikecualikan:</strong> Pembelian barang dana BOS bebas PPh 22. PPN berlaku untuk transaksi &gt; Rp2 jt ({settings.statusMadrasah === 'negeri' ? 'Negeri wajib pungut' : 'Swasta bayar via PKP'}). Bea meterai Rp10.000 untuk kwitansi &gt; Rp5 jt.
                  </p>
                </div>
              );
            })()}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('panduan')}
            className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Panduan Juknis 2067/2025
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
