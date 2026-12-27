import { useMemo } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, Printer, Trash2 } from 'lucide-react';
import type {
  BkuEntry,
  ErkamItem,
  KwitansiItem,
  MadrasahSettings,
} from '../types/bos';
import { formatRupiah, formatTanggalIndo, getTahapDisplay, todayIso } from '../lib/format';
import { exportExcelWorkbook, exportRekapPdf } from '../lib/exports';
import { usePrintSettings } from '../lib/printSettings';
import {
  computeErkamStageTotals,
  getErkamItemAmountForTahap,
  resolveKwitansiForTahap,
} from '../lib/erkamSplit';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import type { ConfirmCardOptions } from './ConfirmCard';

interface LaporanViewProps {
  settings: MadrasahSettings;
  erkam: ErkamItem[];
  allErkam?: ErkamItem[];
  kwitansi: KwitansiItem[];
  allKwitansi?: KwitansiItem[];
  bku: BkuEntry[];
  onCleanupOrphans?: (orphans: KwitansiItem[]) => Promise<void>;
  onRequestConfirm?: (opts: ConfirmCardOptions) => void;
  onLogExport: (format: string) => void;
}

export function LaporanView({
  settings,
  erkam,
  allErkam,
  kwitansi,
  allKwitansi,
  bku,
  onCleanupOrphans,
  onRequestConfirm,
  onLogExport,
}: LaporanViewProps) {
  const tahapLabel = getTahapDisplay(settings.tahapBos);
  const tahapKey: 'Tahap 1' | 'Tahap 2' = tahapLabel === 'Tahap 2' ? 'Tahap 2' : 'Tahap 1';
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);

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

  const rekapKomponen = useMemo(() => {
    const map = new Map<string, { komponen: string; anggaran: number; realisasi: number }>();
    sourceErkam.forEach((e) => {
      const k = e.komponenBos || 'Lainnya';
      const cur = map.get(k) ?? { komponen: k, anggaran: 0, realisasi: 0 };
      cur.anggaran += getErkamItemAmountForTahap(e, tahapKey, stageBreakdown.splitEvenly);
      map.set(k, cur);
    });
    resolvedKw.slices.forEach(({ item: kw, amount }) => {
      const k = kw.komponenBos || 'Lainnya';
      const cur = map.get(k) ?? { komponen: k, anggaran: 0, realisasi: 0 };
      cur.realisasi += amount;
      map.set(k, cur);
    });
    return Array.from(map.values())
      .filter((r) => r.anggaran > 0 || r.realisasi > 0)
      .map((r) => ({
        ...r,
        sisa: Math.max(0, r.anggaran - r.realisasi),
        persen: r.anggaran > 0 ? (r.realisasi / r.anggaran) * 100 : 0,
      }));
  }, [sourceErkam, resolvedKw.slices, tahapKey, stageBreakdown.splitEvenly]);

  const totals = useMemo(() => {
    const pagu = rekapKomponen.reduce((s, r) => s + r.anggaran, 0);
    const realisasi = rekapKomponen.reduce((s, r) => s + r.realisasi, 0);
    const ppn = resolvedKw.slices.reduce((s, { item: k }) => s + (k.ppn || 0), 0);
    const pph21 = resolvedKw.slices.reduce((s, { item: k }) => s + (k.pph21 || 0), 0);
    const pph22 = resolvedKw.slices.reduce((s, { item: k }) => s + (k.pph22 || 0), 0);
    const pph23 = resolvedKw.slices.reduce((s, { item: k }) => s + (k.pph23 || 0), 0);
    const pph42 = resolvedKw.slices.reduce((s, { item: k }) => s + (k.pph4Ayat2 || 0), 0);
    const totalPajak = ppn + pph21 + pph22 + pph23 + pph42;
    const bkuDebit = bku.reduce((s, b) => s + (b.debit || 0), 0);
    const bkuKredit = bku.reduce((s, b) => s + (b.kredit || 0), 0);
    const saldoBku = bkuDebit - bkuKredit;
    return {
      pagu,
      realisasi,
      saldo: Math.max(0, pagu - realisasi),
      ppn,
      pph21,
      pph22,
      pph23,
      pph42,
      totalPajak,
      saldoBku,
    };
  }, [rekapKomponen, resolvedKw.slices, bku]);

  const handleExportPdf = () => {
    void exportRekapPdf(rekapKomponen, totals, settings, printSettings);
    onLogExport(`PDF (${printSettings.paperSize} ${printSettings.orientation === 'landscape' ? 'Landscape' : 'Portrait'})`);
  };

  const handleExportExcel = () => {
    exportExcelWorkbook(`Rekapitulasi_LPJ_BOS_${settings.tahunAnggaran}`, [
      {
        name: 'Rekap Komponen',
        rows: rekapKomponen.map((r) => ({
          'Komponen BOS': r.komponen,
          'Anggaran ERKAM': r.anggaran,
          Realisasi: r.realisasi,
          Sisa: r.sisa,
          'Serapan (%)': Number(r.persen.toFixed(2)),
        })),
      },
      {
        name: 'Buku Pembantu Pajak (K3)',
        rows: resolvedKw.slices
          .filter(({ item: k }) => k.totalPajak > 0)
          .map(({ item: k }, i) => ({
            No: i + 1,
            Tanggal: k.tanggal,
            'No. Kwitansi': k.nomorKwitansi,
            Uraian: k.uraian,
            PPN: k.ppn,
            'PPh 21': k.pph21,
            'PPh 22': k.pph22,
            'PPh 23': k.pph23,
            'PPh 4(2)': k.pph4Ayat2,
            'Total Pajak': k.totalPajak,
          })),
      },
    ]);
    onLogExport('Excel');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">
            Rekapitulasi Realisasi &amp; Buku Pembantu Pajak (Formulir BOS K-3 / BOS-13)
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Laporan Rekapitulasi Dana BOS
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
          />
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => {
              onLogExport('Cetak');
              window.print();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Otomatis
          </button>
        </div>
      </div>

      {/* Orphan Kwitansi Detection Banner (no-print) */}
      {resolvedKw.orphans.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Ditemukan <strong>{resolvedKw.orphans.length} kwitansi yatim</strong> senilai{' '}
              <strong className="font-sans tabular-nums">{formatRupiah(resolvedKw.orphanTotal)}</strong>{' '}
              dari impor e-RKAM lama yang sudah dihapus. Data tersebut otomatis dikecualikan dari laporan agar nominal akurat.
            </p>
          </div>
          {onCleanupOrphans && onRequestConfirm && (
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: `Bersihkan ${resolvedKw.orphans.length} Kwitansi Yatim?`,
                  message:
                    'Menghapus permanen seluruh kwitansi & arsip dokumentasi sisa impor e-RKAM lama yang tidak lagi tertaut ke item e-RKAM aktif.',
                  detail: `${resolvedKw.orphans.length} kwitansi · Total ${formatRupiah(resolvedKw.orphanTotal)}`,
                  confirmLabel: 'Ya, Bersihkan Sekarang',
                  variant: 'danger',
                  onConfirm: () => onCleanupOrphans(resolvedKw.orphans),
                })
              }
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bersihkan ({resolvedKw.orphans.length})
            </button>
          )}
        </div>
      )}

      {/* Printable Official Report Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 print-sheet font-print-arial text-slate-900">
        <KopSurat
          settings={settings}
          judulDokumen="LAPORAN REKAPITULASI REALISASI PENGGUNAAN DANA BOS"
          subjudul={`Jenjang ${settings.jenjangMadrasah} (${settings.statusMadrasah === 'negeri' ? 'Negeri' : 'Swasta'}) · Tahun Anggaran ${settings.tahunAnggaran} · ${getTahapDisplay(settings.tahapBos)}`}
        />

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-slate-500">Pagu / ERKAM {tahapLabel}</span>
            <p className="font-sans tabular-nums font-bold text-slate-900 text-sm mt-1">{formatRupiah(totals.pagu)}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-slate-500">Total Realisasi</span>
            <p className="font-sans tabular-nums font-bold text-emerald-800 text-sm mt-1">{formatRupiah(totals.realisasi)}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-slate-500">Sisa Anggaran</span>
            <p className="font-sans tabular-nums font-bold text-slate-900 text-sm mt-1">{formatRupiah(totals.saldo)}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-slate-500">Total Pajak (K-3)</span>
            <p className="font-sans tabular-nums font-bold text-amber-700 text-sm mt-1">{formatRupiah(totals.totalPajak)}</p>
          </div>
        </div>

        <h3 className="text-sm font-semibold text-slate-900 mt-8 mb-3">
          A. Rekapitulasi per Komponen Penggunaan Dana (BAB IV.B Juknis 2067/2025)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-slate-500 border-collapse">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-500 px-3 py-2 text-center w-10">No</th>
                <th className="border border-slate-500 px-3 py-2 text-left">Komponen Penggunaan Dana BOS</th>
                <th className="border border-slate-500 px-3 py-2 text-right whitespace-nowrap">Anggaran (Rp)</th>
                <th className="border border-slate-500 px-3 py-2 text-right whitespace-nowrap">Realisasi (Rp)</th>
                <th className="border border-slate-500 px-3 py-2 text-right whitespace-nowrap">Sisa (Rp)</th>
                <th className="border border-slate-500 px-3 py-2 text-right whitespace-nowrap">Serapan</th>
              </tr>
            </thead>
            <tbody>
              {rekapKomponen.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-slate-500 px-3 py-6 text-center text-slate-500">
                    Belum ada data realisasi untuk direkapitulasi.
                  </td>
                </tr>
              ) : (
                rekapKomponen.map((r, i) => (
                  <tr key={r.komponen}>
                    <td className="border border-slate-500 px-3 py-2 text-center">{i + 1}</td>
                    <td className="border border-slate-500 px-3 py-2">{r.komponen}</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(r.anggaran)}</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(r.realisasi)}</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(r.sisa)}</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{r.persen.toFixed(1)}%</td>
                  </tr>
                ))
              )}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={2} className="border border-slate-500 px-3 py-2 text-right">TOTAL {tahapLabel.toUpperCase()}</td>
                <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(totals.pagu)}</td>
                <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums text-emerald-900">{formatRupiah(totals.realisasi)}</td>
                <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(totals.saldo)}</td>
                <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">
                  {totals.pagu > 0 ? `${((totals.realisasi / totals.pagu) * 100).toFixed(1)}%` : '0.0%'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 className="text-sm font-semibold text-slate-900 mt-8 mb-3">
          B. Buku Pembantu Pajak (Formulir BOS K-3 / BOS-13)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-slate-500 border-collapse">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-500 px-3 py-2 text-right">PPN</th>
                <th className="border border-slate-500 px-3 py-2 text-right">PPh 21</th>
                <th className="border border-slate-500 px-3 py-2 text-right">PPh 22*</th>
                <th className="border border-slate-500 px-3 py-2 text-right">PPh 23</th>
                <th className="border border-slate-500 px-3 py-2 text-right">PPh 4(2)</th>
                <th className="border border-slate-500 px-3 py-2 text-right">Total Pajak</th>
              </tr>
            </thead>
            <tbody>
              <tr className="font-sans tabular-nums font-semibold">
                <td className="border border-slate-500 px-3 py-2.5 text-right">{formatRupiah(totals.ppn)}</td>
                <td className="border border-slate-500 px-3 py-2.5 text-right">{formatRupiah(totals.pph21)}</td>
                <td className="border border-slate-500 px-3 py-2.5 text-right">{formatRupiah(totals.pph22)}</td>
                <td className="border border-slate-500 px-3 py-2.5 text-right">{formatRupiah(totals.pph23)}</td>
                <td className="border border-slate-500 px-3 py-2.5 text-right">{formatRupiah(totals.pph42)}</td>
                <td className="border border-slate-500 px-3 py-2.5 text-right text-amber-800">{formatRupiah(totals.totalPajak)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 italic">
          *Berdasarkan Kepdirjen Pendis No. 2067 Tahun 2025 BAB VII.D.2, pembelian barang dana BOS dikecualikan dari pemungutan PPh Pasal 22 baik bagi madrasah negeri maupun swasta.
        </p>

        <div className="mt-10 grid grid-cols-2 gap-6 text-xs text-center print-break-inside-avoid">
          <div>
            <p>Mengetahui,</p>
            <p className="mt-0.5">Kepala {settings.namaMadrasah}</p>
            <p className="mt-16 font-bold underline">{settings.namaKepala}</p>
            {settings.tampilkanNip && settings.nipKepala && <p>NIP. {settings.nipKepala}</p>}
          </div>
          <div>
            <p>{settings.kabupaten}, {formatTanggalIndo(todayIso(), settings.formatTanggal)}</p>
            <p className="mt-0.5">Bendahara BOS</p>
            <p className="mt-16 font-bold underline">{settings.namaBendahara}</p>
            {settings.tampilkanNip && settings.nipBendahara && <p>NIP. {settings.nipBendahara}</p>}
          </div>
        </div>

        <p className="mt-8 pt-3 border-t border-slate-200 text-[10px] text-center text-slate-500 italic">
          {settings.catatanKakiLaporan} · Developer By Umar Izzularab
        </p>
      </div>
    </div>
  );
}
