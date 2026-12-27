import { useMemo, useState } from 'react';
import {
  Banknote,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { BkuEntry, ErkamItem, KasMetode, MadrasahSettings } from '../types/bos';
import { formatRupiah, formatTanggalIndo, safeNumber } from '../lib/format';
import { computeErkamStageTotals } from '../lib/erkamSplit';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import { usePrintSettings } from '../lib/printSettings';
import type { ConfirmCardOptions } from './ConfirmCard';

interface PendapatanViewProps {
  bku: BkuEntry[];
  erkam?: ErkamItem[];
  settings: MadrasahSettings;
  onSyncFromErkam?: (tahun: string) => Promise<void>;
  onCreate: (data: Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (
    id: string,
    data: Partial<Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onDelete: (item: BkuEntry) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

type TahapChoice = 'Tahap 1' | 'Tahap 2';

function extractTahun(entry: BkuEntry, fallback: string): string {
  const fromUraian = /\b(20\d{2})\b/.exec(entry.uraian || '');
  if (entry.tanggal && /^\d{4}/.test(entry.tanggal)) return entry.tanggal.slice(0, 4);
  if (fromUraian) return fromUraian[1];
  return /^\d{4}$/.test(fallback) ? fallback : String(new Date().getFullYear());
}

function detectTahap(entry: BkuEntry): TahapChoice {
  const text = `${entry.uraian || ''} ${entry.noBukti || ''}`.toLowerCase();
  if (
    text.includes('tahap 2') ||
    text.includes('tahap ii') ||
    text.includes('t2-') ||
    text.includes('/t2') ||
    text.includes('triwulan iii') ||
    text.includes('triwulan iv')
  ) {
    return 'Tahap 2';
  }
  if (
    text.includes('tahap 1') ||
    text.includes('tahap i') ||
    text.includes('t1-') ||
    text.includes('/t1') ||
    text.includes('triwulan i') ||
    text.includes('triwulan ii')
  ) {
    return 'Tahap 1';
  }
  const month = parseInt((entry.tanggal || '').slice(5, 7), 10);
  return month >= 7 && month <= 12 ? 'Tahap 2' : 'Tahap 1';
}

function stripBaseLabel(uraian: string): string {
  return uraian
    .replace(/^Penerimaan Dana BOS Tahap [12] Tahun \d{4}\s*[—–-]?\s*/i, '')
    .trim();
}

export function PendapatanView({
  bku,
  erkam = [],
  settings,
  onSyncFromErkam,
  onCreate,
  onUpdate,
  onDelete,
  onRequestConfirm,
}: PendapatanViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const defaultYear = /^\d{4}$/.test(settings.tahunAnggaran)
    ? settings.tahunAnggaran
    : String(new Date().getFullYear());

  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BkuEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const erkamBreakdown = useMemo(() => computeErkamStageTotals(erkam), [erkam]);
  const targetSyncYear = selectedYear !== 'all' ? selectedYear : defaultYear;

  const handleSyncErkam = async () => {
    if (!onSyncFromErkam || erkamBreakdown.total <= 0 || syncing) return;
    setSyncing(true);
    try {
      await onSyncFromErkam(targetSyncYear);
    } finally {
      setSyncing(false);
    }
  };

  const [form, setForm] = useState({
    tahun: defaultYear,
    tahap: 'Tahap 1' as TahapChoice,
    tanggal: `${defaultYear}-01-15`,
    noBukti: `BKM/BOS/${defaultYear}/T1-001`,
    nominal: 0,
    metodeKas: 'bank' as KasMetode,
    keterangan: '',
  });

  // Ambil semua entri penerimaan dari BKU (lintas tahun & tahap)
  const incomeEntries = useMemo(
    () =>
      bku
        .filter((e) => e.jenis === 'penerimaan')
        .map((e) => ({
          entry: e,
          tahun: extractTahun(e, defaultYear),
          tahap: detectTahap(e),
          nominal: Number(e.debit) || 0,
        }))
        .sort((a, b) => b.entry.tanggal.localeCompare(a.entry.tanggal)),
    [bku, defaultYear],
  );

  const availableYears = useMemo(() => {
    const base = Number(defaultYear) || new Date().getFullYear();
    const minYear = Math.min(2024, base - 1);
    const maxYear = Math.max(2040, base + 1);
    const set = new Set<string>();
    for (let y = minYear; y <= maxYear; y++) {
      set.add(String(y));
    }
    incomeEntries.forEach((i) => set.add(i.tahun));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [incomeEntries, defaultYear]);

  const yearlySummary = useMemo(() => {
    const map = new Map<
      string,
      { tahun: string; tahap1: number; tahap2: number; count1: number; count2: number }
    >();
    const activeYears = new Set<string>([defaultYear]);
    if (selectedYear !== 'all') activeYears.add(selectedYear);
    incomeEntries.forEach((it) => activeYears.add(it.tahun));

    activeYears.forEach((y) => {
      map.set(y, { tahun: y, tahap1: 0, tahap2: 0, count1: 0, count2: 0 });
    });
    incomeEntries.forEach((it) => {
      const cur = map.get(it.tahun) || {
        tahun: it.tahun,
        tahap1: 0,
        tahap2: 0,
        count1: 0,
        count2: 0,
      };
      if (it.tahap === 'Tahap 1') {
        cur.tahap1 += it.nominal;
        cur.count1 += 1;
      } else {
        cur.tahap2 += it.nominal;
        cur.count2 += 1;
      }
      map.set(it.tahun, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.tahun.localeCompare(b.tahun));
  }, [incomeEntries, defaultYear, selectedYear]);

  const filtered = useMemo(
    () =>
      selectedYear === 'all'
        ? incomeEntries
        : incomeEntries.filter((i) => i.tahun === selectedYear),
    [incomeEntries, selectedYear],
  );

  const totals = useMemo(() => {
    let tahap1 = 0;
    let tahap2 = 0;
    filtered.forEach((i) => {
      if (i.tahap === 'Tahap 1') tahap1 += i.nominal;
      else tahap2 += i.nominal;
    });
    const total = tahap1 + tahap2;
    return { tahap1, tahap2, total };
  }, [filtered]);

  const openCreate = (tahap: TahapChoice, yearOverride?: string) => {
    const yr = yearOverride && yearOverride !== 'all' ? yearOverride : selectedYear !== 'all' ? selectedYear : defaultYear;
    const stageCode = tahap === 'Tahap 1' ? 'T1' : 'T2';
    const existingCount = incomeEntries.filter((i) => i.tahun === yr && i.tahap === tahap).length;
    const seq = String(existingCount + 1).padStart(3, '0');
    const suggestedNominal = 0;

    setEditing(null);
    setForm({
      tahun: yr,
      tahap,
      tanggal: tahap === 'Tahap 1' ? `${yr}-01-15` : `${yr}-07-15`,
      noBukti: `BKM/BOS/${yr}/${stageCode}-${seq}`,
      nominal: suggestedNominal,
      metodeKas: 'bank',
      keterangan: '',
    });
    setShowForm(true);
  };

  const openEdit = (item: { entry: BkuEntry; tahun: string; tahap: TahapChoice; nominal: number }) => {
    setEditing(item.entry);
    setForm({
      tahun: item.tahun,
      tahap: item.tahap,
      tanggal: item.entry.tanggal,
      noBukti: item.entry.noBukti,
      nominal: item.nominal,
      metodeKas: item.entry.metodeKas,
      keterangan: stripBaseLabel(item.entry.uraian),
    });
    setShowForm(true);
  };

  const handleYearOrTahapChange = (nextTahun: string, nextTahap: TahapChoice) => {
    if (editing) {
      setForm((f) => ({ ...f, tahun: nextTahun, tahap: nextTahap }));
      return;
    }
    const stageCode = nextTahap === 'Tahap 1' ? 'T1' : 'T2';
    const count = incomeEntries.filter((i) => i.tahun === nextTahun && i.tahap === nextTahap).length;
    const seq = String(count + 1).padStart(3, '0');
    const defaultDate = nextTahap === 'Tahap 1' ? `${nextTahun}-01-15` : `${nextTahun}-07-15`;
    setForm((f) => ({
      ...f,
      tahun: nextTahun,
      tahap: nextTahap,
      tanggal: defaultDate,
      noBukti: `BKM/BOS/${nextTahun}/${stageCode}-${seq}`,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nominal = Math.max(0, Math.round(form.nominal));
    if (!form.noBukti.trim() || !form.tanggal || nominal <= 0) return;

    const baseUraian = `Penerimaan Dana BOS ${form.tahap} Tahun ${form.tahun}`;
    const fullUraian = form.keterangan.trim()
      ? `${baseUraian} — ${form.keterangan.trim()}`.slice(0, 320)
      : baseUraian;

    const payload = {
      tanggal: form.tanggal,
      noBukti: form.noBukti.trim().slice(0, 80),
      kodeRekening: '4.2.01',
      uraian: fullUraian,
      jenis: 'penerimaan' as const,
      debit: nominal,
      kredit: 0,
      metodeKas: form.metodeKas,
      refKwitansiId: editing?.refKwitansiId || '',
    };

    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditing(null);
      if (selectedYear !== 'all' && selectedYear !== form.tahun) {
        setSelectedYear(form.tahun);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Screen Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">
            Penerimaan Dana BOS · Tahap 1 &amp; Tahap 2 per Tahun Anggaran
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Pendapatan Dana BOS
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter tahun anggaran"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700/30 cursor-pointer"
          >
            <option value="all">Semua Tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
            compact
          />

          {onSyncFromErkam && (
            <button
              type="button"
              disabled={erkamBreakdown.total <= 0 || syncing}
              onClick={handleSyncErkam}
              title={
                erkamBreakdown.total > 0
                  ? `Sinkronkan Pendapatan BOS Tahap 1 & Tahap 2 Tahun ${targetSyncYear} dari impor e-RKAM`
                  : 'Impor data e-RKAM terlebih dahulu untuk sinkronisasi otomatis'
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Menyinkronkan...' : 'Sinkron e-RKAM'}
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Rekap
          </button>

          <button
            type="button"
            onClick={() => openCreate('Tahap 1')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Catat Tahap 1
          </button>

          <button
            type="button"
            onClick={() => openCreate('Tahap 2')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Catat Tahap 2
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Total Pendapatan {selectedYear === 'all' ? '(Semua Tahun)' : `TA ${selectedYear}`}
          </p>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {formatRupiah(totals.total)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filtered.length} transaksi penerimaan BKU
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-emerald-800">BOS Tahap 1 (Jan–Jun)</p>
          <p className="text-xl font-bold text-emerald-800 tabular-nums mt-1">
            {formatRupiah(totals.tahap1)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filtered.filter((i) => i.tahap === 'Tahap 1').length} kali pencairan
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-amber-700">BOS Tahap 2 (Jul–Des)</p>
          <p className="text-xl font-bold text-amber-700 tabular-nums mt-1">
            {formatRupiah(totals.tahap2)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filtered.filter((i) => i.tahap === 'Tahap 2').length} kali pencairan
          </p>
        </div>
      </div>

      {/* Info Sinkronisasi e-RKAM */}
      {erkamBreakdown.total > 0 && (
        <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
          <div className="text-xs text-sky-950">
            <span className="font-semibold">Acuan e-RKAM Aktif:</span>{' '}
            <span>
              Tahap 1 <strong className="font-sans tabular-nums">{formatRupiah(erkamBreakdown.tahap1)}</strong>
            </span>
            <span className="mx-2 text-sky-400">|</span>
            <span>
              Tahap 2 <strong className="font-sans tabular-nums">{formatRupiah(erkamBreakdown.tahap2)}</strong>
            </span>
            <span className="mx-2 text-sky-400">|</span>
            <span>
              Total <strong className="font-sans tabular-nums">{formatRupiah(erkamBreakdown.total)}</strong>
            </span>
          </div>
          {onSyncFromErkam && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncErkam}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-900 bg-white border border-sky-300 rounded-lg hover:bg-sky-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Menyinkronkan...' : `Sinkron TA ${targetSyncYear}`}
            </button>
          )}
        </div>
      )}

      {/* Ringkasan per Tahun */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rekap Pendapatan per Tahun</h2>
            <p className="text-xs text-slate-500">
              Otomatis tersinkron dengan Buku Kas Umum (BKU) dan saldo kas Dashboard.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5 font-semibold">Tahun</th>
                <th className="text-right px-4 py-2.5 font-semibold">Tahap 1</th>
                <th className="text-right px-4 py-2.5 font-semibold">Tahap 2</th>
                <th className="text-right px-4 py-2.5 font-semibold">Total Diterima</th>
                <th className="text-right px-4 py-2.5 font-semibold">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {yearlySummary.map((row) => {
                const totalYr = row.tahap1 + row.tahap2;
                const isSelected = selectedYear === row.tahun;
                return (
                  <tr
                    key={row.tahun}
                    onClick={() => setSelectedYear(row.tahun)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900 tabular-nums">
                      {row.tahun}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-800 font-medium">
                      {formatRupiah(row.tahap1)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-amber-700 font-medium">
                      {formatRupiah(row.tahap2)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900">
                      {formatRupiah(totalYr)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCreate('Tahap 1', row.tahun);
                        }}
                        className="text-xs font-medium text-emerald-800 hover:underline mr-2.5 cursor-pointer"
                      >
                        + T1
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCreate('Tahap 2', row.tahun);
                        }}
                        className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                      >
                        + T2
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rincian Penerimaan */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Rincian Pencairan BOS {selectedYear === 'all' ? '(Semua Tahun)' : `Tahun ${selectedYear}`}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Total: <strong className="text-slate-900">{formatRupiah(totals.total)}</strong>
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <Banknote className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data pendapatan BOS {selectedYear === 'all' ? '' : `Tahun ${selectedYear}`}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Catat pencairan dana BOS Tahap 1 maupun Tahap 2 agar otomatis masuk ke Buku Kas Umum dan laporan saldo kas.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => openCreate('Tahap 1')}
                className="px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                + Catat Tahap 1
              </button>
              <button
                type="button"
                onClick={() => openCreate('Tahap 2')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
              >
                + Catat Tahap 2
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Tanggal</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Tahun / Tahap</th>
                  <th className="text-left px-4 py-2.5 font-semibold">No. Bukti</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Uraian</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Kas</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Nominal</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.entry.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-slate-700">
                      {formatTanggalIndo(item.entry.tanggal, settings.formatTanggal)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          item.tahap === 'Tahap 1' ? 'text-emerald-800' : 'text-amber-700'
                        }`}
                      >
                        {item.tahun} · {item.tahap}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {item.entry.noBukti}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 max-w-sm">
                      <p className="text-xs leading-relaxed">{item.entry.uraian}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 uppercase whitespace-nowrap">
                      {item.entry.metodeKas}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-800 whitespace-nowrap">
                      {formatRupiah(item.nominal)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 text-slate-500 hover:text-emerald-800 rounded-md hover:bg-emerald-50 cursor-pointer"
                        title="Edit pendapatan"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: 'Hapus Data Pendapatan BOS?',
                            message: `Penerimaan "${item.entry.noBukti}" sebesar ${formatRupiah(item.nominal)} akan dihapus dari Buku Kas Umum.`,
                            confirmLabel: 'Ya, Hapus',
                            variant: 'danger',
                            onConfirm: () => onDelete(item.entry),
                          })
                        }
                        className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md hover:bg-rose-50 cursor-pointer ml-0.5"
                        title="Hapus pendapatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print-Only A4 Summary */}
      <div className="print-only print-sheet font-print-arial text-slate-900">
        <KopSurat settings={settings} forceLogo={true} />
        <div className="text-center my-4">
          <h2 className="text-base font-bold uppercase tracking-wide">
            Rekapitulasi Pendapatan Dana BOS
          </h2>
          <p className="text-xs mt-1">
            {selectedYear === 'all' ? 'Seluruh Tahun Anggaran' : `Tahun Anggaran ${selectedYear}`}
          </p>
        </div>

        <table className="w-full border-collapse border border-slate-900 text-xs mt-3">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-900 px-2 py-1.5 text-center w-8">No</th>
              <th className="border border-slate-900 px-2 py-1.5 text-left">Tanggal</th>
              <th className="border border-slate-900 px-2 py-1.5 text-left">No. Bukti</th>
              <th className="border border-slate-900 px-2 py-1.5 text-center">Tahun / Tahap</th>
              <th className="border border-slate-900 px-2 py-1.5 text-left">Uraian</th>
              <th className="border border-slate-900 px-2 py-1.5 text-right">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => (
              <tr key={item.entry.id}>
                <td className="border border-slate-900 px-2 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-slate-900 px-2 py-1.5 whitespace-nowrap">
                  {formatTanggalIndo(item.entry.tanggal, settings.formatTanggal)}
                </td>
                <td className="border border-slate-900 px-2 py-1.5">{item.entry.noBukti}</td>
                <td className="border border-slate-900 px-2 py-1.5 text-center whitespace-nowrap">
                  {item.tahun} · {item.tahap}
                </td>
                <td className="border border-slate-900 px-2 py-1.5">{item.entry.uraian}</td>
                <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums">
                  {formatRupiah(item.nominal)}
                </td>
              </tr>
            ))}
            <tr className="font-bold bg-slate-50">
              <td colSpan={5} className="border border-slate-900 px-2 py-1.5 text-right">
                Total Tahap 1
              </td>
              <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums">
                {formatRupiah(totals.tahap1)}
              </td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={5} className="border border-slate-900 px-2 py-1.5 text-right">
                Total Tahap 2
              </td>
              <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums">
                {formatRupiah(totals.tahap2)}
              </td>
            </tr>
            <tr className="font-bold bg-slate-100">
              <td colSpan={5} className="border border-slate-900 px-2 py-1.5 text-right">
                Jumlah Total Pendapatan BOS
              </td>
              <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums">
                {formatRupiah(totals.total)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-8 mt-10 text-xs text-center">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala Madrasah</p>
            <div className="h-16" />
            <p className="font-bold underline">{settings.namaKepala}</p>
            {settings.tampilkanNip && settings.nipKepala && <p>NIP. {settings.nipKepala}</p>}
          </div>
          <div>
            <p>
              {settings.kabupaten}, {formatTanggalIndo(new Date().toISOString().slice(0, 10), settings.formatTanggal)}
            </p>
            <p>Bendahara BOS</p>
            <div className="h-16" />
            <p className="font-bold underline">{settings.namaBendahara}</p>
            {settings.tampilkanNip && settings.nipBendahara && <p>NIP. {settings.nipBendahara}</p>}
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => !saving && setShowForm(false)}
          />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-card-pop"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editing ? 'Edit Pendapatan BOS' : `Catat Pendapatan BOS ${form.tahap}`}
                </h3>
                <p className="text-xs text-slate-500">
                  Tersimpan otomatis ke Buku Kas Umum (kode rekening 4.2.01).
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setShowForm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Anggaran
                  </label>
                  <select
                    value={form.tahun}
                    onChange={(e) => handleYearOrTahapChange(e.target.value, form.tahap)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahap Pencairan
                  </label>
                  <select
                    value={form.tahap}
                    onChange={(e) =>
                      handleYearOrTahapChange(form.tahun, e.target.value as TahapChoice)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  >
                    <option value="Tahap 1">Tahap 1 (Jan–Jun)</option>
                    <option value="Tahap 2">Tahap 2 (Jul–Des)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Diterima
                  </label>
                  <input
                    type="date"
                    required
                    value={form.tanggal}
                    onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Metode Kas
                  </label>
                  <select
                    value={form.metodeKas}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, metodeKas: e.target.value as KasMetode }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  >
                    <option value="bank">Bank (Rekening Madrasah)</option>
                    <option value="tunai">Tunai</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Bukti (BKM)
                  </label>
                  <input
                    type="text"
                    required
                    value={form.noBukti}
                    onChange={(e) => setForm((f) => ({ ...f, noBukti: e.target.value }))}
                    placeholder="BKM/BOS/2026/T1-001"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nominal Diterima (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.nominal || ''}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, nominal: safeNumber(e.target.value) }))
                    }
                    placeholder="76000000"
                    className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={form.keterangan}
                  onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
                  placeholder="Contoh: Transfer Bank BSI / Kemenag Kab. Malang"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Tersimpan sebagai: Penerimaan Dana BOS {form.tahap} Tahun {form.tahun}
                  {form.keterangan.trim() ? ` — ${form.keterangan.trim()}` : ''}
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || form.nominal <= 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Pendapatan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
