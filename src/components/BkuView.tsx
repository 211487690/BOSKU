import { useMemo, useState } from 'react';
import {
  Calculator,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BkuEntry, BkuJenis, KasMetode, MadrasahSettings } from '../types/bos';
import { formatRupiah, formatTanggalIndo, getTahapDisplay, safeNumber, todayIso } from '../lib/format';
import { exportBkuPdf, exportExcelWorkbook } from '../lib/exports';
import { usePrintSettings } from '../lib/printSettings';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import type { ConfirmCardOptions } from './ConfirmCard';

interface BkuViewProps {
  entries: BkuEntry[];
  settings: MadrasahSettings;
  onCreate: (data: Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (item: BkuEntry) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

const JENIS_LABELS: Record<BkuJenis, string> = {
  penerimaan: 'Penerimaan Dana',
  pengeluaran: 'Pengeluaran Belanja',
  pajak_pungut: 'Pungut Pajak',
  pajak_setor: 'Setor Pajak',
  tarik_tunai: 'Tarik Tunai Bank',
  setor_bank: 'Setor ke Bank',
};

const KERTAS_DENOMS = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
const LOGAM_DENOMS = [1000, 500, 200, 100];

export function BkuView({
  entries,
  settings,
  onCreate,
  onUpdate,
  onDelete,
  onRequestConfirm,
}: BkuViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [subTab, setSubTab] = useState<'bku' | 'opname'>('bku');
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState<'all' | BkuJenis>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BkuEntry | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    tanggal: todayIso(),
    noBukti: 'BKM/BOS/001',
    kodeRekening: '5.1.02.01',
    uraian: '',
    jenis: 'pengeluaran' as BkuJenis,
    nominal: 0,
    metodeKas: 'bank' as KasMetode,
    refKwitansiId: '',
  });

  // Cash Opname (Formulir BOS-K7b, hlm. 58 Kepdirjen Pendis No. 2067/2025)
  const [opnameDate, setOpnameDate] = useState(todayIso());
  const [lastOpnameDate, setLastOpnameDate] = useState('');
  const [kertasCounts, setKertasCounts] = useState<Record<number, number>>({});
  const [logamCounts, setLogamCounts] = useState<Record<number, number>>({});
  const [saldoBankInput, setSaldoBankInput] = useState<number>(0);
  const [penjelasanSelisih, setPenjelasanSelisih] = useState('');

  const sortedWithBalance = useMemo(() => {
    const sorted = [...entries].sort((a, b) =>
      a.tanggal === b.tanggal ? a.noBukti.localeCompare(b.noBukti) : a.tanggal.localeCompare(b.tanggal),
    );
    let saldo = 0;
    return sorted.map((e) => {
      saldo += (e.debit || 0) - (e.kredit || 0);
      return { ...e, runningBalance: saldo };
    });
  }, [entries]);

  const totals = useMemo(() => {
    let totalDebit = 0;
    let totalKredit = 0;
    let kasTunai = 0;
    let kasBank = 0;
    entries.forEach((e) => {
      totalDebit += e.debit || 0;
      totalKredit += e.kredit || 0;
      if (e.metodeKas === 'tunai') kasTunai += (e.debit || 0) - (e.kredit || 0);
      else kasBank += (e.debit || 0) - (e.kredit || 0);
    });
    return { totalDebit, totalKredit, saldoAkhir: totalDebit - totalKredit, kasTunai, kasBank };
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedWithBalance.filter((e) => {
      if (jenisFilter !== 'all' && e.jenis !== jenisFilter) return false;
      if (!q) return true;
      return (
        e.uraian.toLowerCase().includes(q) ||
        e.noBukti.toLowerCase().includes(q) ||
        (e.kodeRekening || '').toLowerCase().includes(q)
      );
    });
  }, [sortedWithBalance, search, jenisFilter]);

  const subJumlahKertas = KERTAS_DENOMS.reduce((s, d) => s + d * (kertasCounts[d] || 0), 0);
  const subJumlahLogam = LOGAM_DENOMS.reduce((s, d) => s + d * (logamCounts[d] || 0), 0);
  const effectiveBank = saldoBankInput || Math.max(0, totals.kasBank);
  const totalKasFisik = subJumlahKertas + subJumlahLogam + effectiveBank;
  const selisihOpname = totals.saldoAkhir - totalKasFisik;

  const openCreate = () => {
    setEditing(null);
    setForm({
      tanggal: todayIso(),
      noBukti: `BKK/BOS/${String(entries.length + 1).padStart(3, '0')}`,
      kodeRekening: '5.1.02.01',
      uraian: '',
      jenis: 'pengeluaran',
      nominal: 0,
      metodeKas: 'bank',
      refKwitansiId: '',
    });
    setShowForm(true);
  };

  const openEdit = (item: BkuEntry) => {
    setEditing(item);
    setForm({
      tanggal: item.tanggal,
      noBukti: item.noBukti,
      kodeRekening: item.kodeRekening || '',
      uraian: item.uraian,
      jenis: item.jenis,
      nominal: item.debit > 0 ? item.debit : item.kredit,
      metodeKas: item.metodeKas,
      refKwitansiId: item.refKwitansiId || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.uraian.trim() || form.nominal <= 0) return;

    const isDebit =
      form.jenis === 'penerimaan' || form.jenis === 'pajak_pungut' || form.jenis === 'tarik_tunai';

    const payload = {
      tanggal: form.tanggal,
      noBukti: form.noBukti.trim(),
      kodeRekening: form.kodeRekening.trim(),
      uraian: form.uraian.trim(),
      jenis: form.jenis,
      debit: isDebit ? form.nominal : 0,
      kredit: isDebit ? 0 : form.nominal,
      metodeKas: form.metodeKas,
      refKwitansiId: form.refKwitansiId,
    };

    setSaving(true);
    try {
      if (editing) await onUpdate(editing.id, payload);
      else await onCreate(payload);
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const exportExcel = () => {
    exportExcelWorkbook(`BKU_BOS_${settings.tahunAnggaran}`, [
      {
        name: 'BKU',
        rows: filtered.map((e, i) => ({
          No: i + 1,
          Tanggal: e.tanggal,
          'No. Bukti': e.noBukti,
          'Kode Rekening': e.kodeRekening,
          Uraian: e.uraian,
          Jenis: JENIS_LABELS[e.jenis],
          'Metode Kas': e.metodeKas,
          Debit: e.debit,
          Kredit: e.kredit,
          Saldo: e.runningBalance,
        })),
      },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">
            Penatausahaan Kas Tunai &amp; Bank · Formulir BOS-K7b (Kepdirjen 2067/2025)
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Buku Kas Umum (BKU)
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('bku')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subTab === 'bku' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Buku Kas Umum
            </button>
            <button
              type="button"
              onClick={() => setSubTab('opname')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'opname' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              Cash Opname (K7b)
            </button>
          </div>
          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
            compact
          />
          {subTab === 'bku' ? (
            <>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Cetak
              </button>
              <button type="button" onClick={() => void exportBkuPdf(sortedWithBalance, settings, printSettings)} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
              <button type="button" onClick={exportExcel} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button type="button" onClick={openCreate} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Catat Transaksi
              </button>
            </>
          ) : (
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Cetak Form K7b
            </button>
          )}
        </div>
      </div>

      {subTab === 'bku' ? (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Total Penerimaan (Debit)</p>
              <p className="mt-1 text-lg font-bold font-sans tabular-nums text-emerald-800">{formatRupiah(totals.totalDebit)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Total Pengeluaran (Kredit)</p>
              <p className="mt-1 text-lg font-bold font-sans tabular-nums text-amber-700">{formatRupiah(totals.totalKredit)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Saldo Kas Tunai / Bank</p>
              <p className="mt-1 text-xs font-sans tabular-nums text-slate-700 leading-relaxed">
                Tunai: <strong>{formatRupiah(totals.kasTunai)}</strong>
                <br />
                Bank: <strong>{formatRupiah(totals.kasBank)}</strong>
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Saldo Akhir BKU</p>
              <p className="mt-1 text-lg font-bold font-sans tabular-nums text-slate-900">{formatRupiah(totals.saldoAkhir)}</p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3 no-print">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari no. bukti, kode rekening, atau uraian..."
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
              />
            </div>
            <select
              value={jenisFilter}
              onChange={(e) => setJenisFilter(e.target.value as 'all' | BkuJenis)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg self-start"
            >
              <option value="all">Semua Jenis Transaksi</option>
              {Object.entries(JENIS_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          {/* Printable Header */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-sheet">
            <div className="print-only p-6 pb-2">
              <KopSurat
                settings={settings}
                judulDokumen="BUKU KAS UMUM (BKU) DANA BOS"
                subjudul={`Tahun Anggaran ${settings.tahunAnggaran} · ${getTahapDisplay(settings.tahapBos)}`}
              />
            </div>

            {filtered.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Belum ada catatan transaksi BKU. Sesuai Juknis 2067/2025, pembukuan dicetak per bulan (termasuk nihil) dan tidak boleh mencatat realisasi sebelum dana cair.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse border border-slate-300">
                  <thead className="bg-slate-100 text-xs text-slate-700">
                    <tr>
                      <th className="border border-slate-300 text-center font-semibold px-2.5 py-2.5 whitespace-nowrap w-10">No</th>
                      <th className="border border-slate-300 text-center font-semibold px-3 py-2.5 whitespace-nowrap">Tanggal</th>
                      <th className="border border-slate-300 text-left font-semibold px-3 py-2.5 whitespace-nowrap">No. Bukti</th>
                      <th className="border border-slate-300 text-left font-semibold px-3 py-2.5">Uraian</th>
                      <th className="border border-slate-300 text-center font-semibold px-3 py-2.5 whitespace-nowrap">Kas</th>
                      <th className="border border-slate-300 text-right font-semibold px-3 py-2.5 whitespace-nowrap">Debit</th>
                      <th className="border border-slate-300 text-right font-semibold px-3 py-2.5 whitespace-nowrap">Kredit</th>
                      <th className="border border-slate-300 text-right font-semibold px-3 py-2.5 whitespace-nowrap">Saldo</th>
                      <th className="border border-slate-300 text-right font-semibold px-3 py-2.5 no-print whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, idx) => (
                      <tr key={e.id} className="hover:bg-slate-50/70">
                        <td className="border border-slate-300 px-2.5 py-2.5 text-center text-xs text-slate-600">{idx + 1}</td>
                        <td className="border border-slate-300 px-3 py-2.5 text-center text-xs font-sans tabular-nums text-slate-700 whitespace-nowrap">
                          {formatTanggalIndo(e.tanggal, 'id-short')}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-xs font-sans text-slate-700 whitespace-nowrap">
                          <p>{e.noBukti}</p>
                          {e.kodeRekening && <p className="text-[11px] text-slate-500">{e.kodeRekening}</p>}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5">
                          <p className="text-slate-900 font-medium">{e.uraian}</p>
                          <p className="text-[11px] text-slate-500">{JENIS_LABELS[e.jenis]}</p>
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-center text-xs text-slate-600 capitalize whitespace-nowrap">{e.metodeKas}</td>
                        <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums text-emerald-800 whitespace-nowrap">
                          {e.debit > 0 ? formatRupiah(e.debit) : '-'}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums text-amber-700 whitespace-nowrap">
                          {e.kredit > 0 ? formatRupiah(e.kredit) : '-'}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(e.runningBalance)}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-right no-print whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={() => openEdit(e)} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestConfirm({
                                  title: 'Hapus Transaksi BKU?',
                                  message: 'Baris pembukuan ini akan dihapus permanen dan saldo akhir akan dihitung ulang.',
                                  detail: `${e.noBukti} — ${e.uraian}`,
                                  confirmLabel: 'Hapus',
                                  variant: 'danger',
                                  onConfirm: () => onDelete(e),
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 text-xs font-bold text-slate-900">
                    <tr>
                      <td colSpan={5} className="border border-slate-300 px-3 py-2.5 text-right">TOTAL / SALDO AKHIR</td>
                      <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums text-emerald-900 whitespace-nowrap">{formatRupiah(totals.totalDebit)}</td>
                      <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums text-amber-800 whitespace-nowrap">{formatRupiah(totals.totalKredit)}</td>
                      <td className="border border-slate-300 px-3 py-2.5 text-right font-sans tabular-nums whitespace-nowrap">{formatRupiah(totals.saldoAkhir)}</td>
                      <td className="border border-slate-300 no-print" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <div className="print-only p-8 grid grid-cols-2 text-xs text-center print-break-inside-avoid">
              <div>
                <p>Mengetahui,</p>
                <p>Kepala {settings.namaMadrasah}</p>
                <p className="mt-16 font-bold underline">{settings.namaKepala}</p>
                {settings.tampilkanNip && settings.nipKepala && <p>NIP. {settings.nipKepala}</p>}
              </div>
              <div>
                <p>{settings.kabupaten}, {formatTanggalIndo(todayIso(), settings.formatTanggal)}</p>
                <p>Bendahara BOS</p>
                <p className="mt-16 font-bold underline">{settings.namaBendahara}</p>
                {settings.tampilkanNip && settings.nipBendahara && <p>NIP. {settings.nipBendahara}</p>}
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Formulir BOS-K7b Register Penutupan Kas (Cash Opname) */
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 print-sheet font-print-arial">
          <div className="print-only mb-4">
            <KopSurat settings={settings} />
          </div>
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-mono text-slate-500">Formulir BOS K7b · Kepdirjen Pendis No. 2067 Tahun 2025</p>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">Register Penutupan Kas (Cash Opname)</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Tanggal Penutupan Kas</label>
              <input type="date" value={opnameDate} onChange={(e) => setOpnameDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Tanggal Penutupan Lalu</label>
              <input type="date" value={lastOpnameDate} onChange={(e) => setLastOpnameDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Pemegang Kas (Bendahara)</label>
              <input readOnly value={settings.namaBendahara} className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg font-medium" />
            </div>
          </div>

          <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-slate-500">Jumlah Penerimaan (D)</span>
              <p className="font-sans tabular-nums font-bold text-slate-900 text-sm mt-0.5">{formatRupiah(totals.totalDebit)}</p>
            </div>
            <div>
              <span className="text-slate-500">Jumlah Pengeluaran (K)</span>
              <p className="font-sans tabular-nums font-bold text-slate-900 text-sm mt-0.5">{formatRupiah(totals.totalKredit)}</p>
            </div>
            <div>
              <span className="text-slate-500">Saldo Buku (A = D − K)</span>
              <p className="font-sans tabular-nums font-bold text-emerald-800 text-sm mt-0.5">{formatRupiah(totals.saldoAkhir)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6 text-xs">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">1. Lembaran Uang Kertas</h3>
              <div className="space-y-1.5">
                {KERTAS_DENOMS.map((d) => (
                  <div key={d} className="flex items-center justify-between gap-2">
                    <span className="font-sans tabular-nums w-28">{formatRupiah(d)}</span>
                    <input
                      type="number"
                      min={0}
                      value={kertasCounts[d] || 0}
                      onChange={(e) => setKertasCounts({ ...kertasCounts, [d]: safeNumber(e.target.value) })}
                      className="w-20 px-2 py-1 border border-slate-300 rounded font-sans tabular-nums text-right"
                    />
                    <span className="font-sans tabular-nums w-28 text-right text-slate-700">
                      {formatRupiah(d * (kertasCounts[d] || 0))}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold">
                  <span>Sub Jumlah (1)</span>
                  <span className="font-sans tabular-nums">{formatRupiah(subJumlahKertas)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">2. Keping Uang Logam</h3>
                <div className="space-y-1.5">
                  {LOGAM_DENOMS.map((d) => (
                    <div key={d} className="flex items-center justify-between gap-2">
                      <span className="font-sans tabular-nums w-28">{formatRupiah(d)}</span>
                      <input
                        type="number"
                        min={0}
                        value={logamCounts[d] || 0}
                        onChange={(e) => setLogamCounts({ ...logamCounts, [d]: safeNumber(e.target.value) })}
                        className="w-20 px-2 py-1 border border-slate-300 rounded font-sans tabular-nums text-right"
                      />
                      <span className="font-sans tabular-nums w-28 text-right text-slate-700">
                        {formatRupiah(d * (logamCounts[d] || 0))}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold">
                    <span>Sub Jumlah (2)</span>
                    <span className="font-sans tabular-nums">{formatRupiah(subJumlahLogam)}</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-2">3. Saldo Bank / Surat Berharga</h3>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-600">Rekening Bank Madrasah</span>
                  <input
                    type="number"
                    min={0}
                    value={effectiveBank}
                    onChange={(e) => setSaldoBankInput(safeNumber(e.target.value))}
                    className="w-40 px-2.5 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-right"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-xs text-slate-500">Total Saldo Kas B (1 + 2 + 3)</span>
              <p className="font-sans tabular-nums font-bold text-slate-900">{formatRupiah(totalKasFisik)}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Perbedaan (A − B)</span>
              <p className={`font-sans tabular-nums font-bold ${selisihOpname === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {formatRupiah(selisihOpname)} {selisihOpname === 0 ? '(Cocok / Balance)' : '(Perlu Penjelasan)'}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Penjelasan Perbedaan (jika ada)</label>
            <textarea
              rows={2}
              value={penjelasanSelisih}
              onChange={(e) => setPenjelasanSelisih(e.target.value)}
              placeholder="Contoh: Tidak ada selisih antara saldo buku dan fisik kas."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="mt-10 grid grid-cols-2 text-xs text-center print-break-inside-avoid">
            <div>
              <p>Yang Diperiksa,</p>
              <p>Bendahara / Pemegang Kas</p>
              <p className="mt-16 font-bold underline">{settings.namaBendahara}</p>
              {settings.tampilkanNip && settings.nipBendahara && <p>NIP. {settings.nipBendahara}</p>}
            </div>
            <div>
              <p>{settings.kabupaten}, {formatTanggalIndo(opnameDate, settings.formatTanggal)}</p>
              <p>Yang Memeriksa, Kepala Madrasah</p>
              <p className="mt-16 font-bold underline">{settings.namaKepala}</p>
              {settings.tampilkanNip && settings.nipKepala && <p>NIP. {settings.nipKepala}</p>}
            </div>
          </div>
        </div>
      )}

      {/* BKU Modal Form */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-card-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Transaksi BKU' : 'Catat Transaksi BKU'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal *</label>
                  <input required type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">No. Bukti *</label>
                  <input required maxLength={80} value={form.noBukti} onChange={(e) => setForm({ ...form, noBukti: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Transaksi</label>
                  <select value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value as BkuJenis })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                    {Object.entries(JENIS_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Metode Kas</label>
                  <select value={form.metodeKas} onChange={(e) => setForm({ ...form, metodeKas: e.target.value as KasMetode })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                    <option value="bank">Bank</option>
                    <option value="tunai">Tunai</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kode Rekening</label>
                <input maxLength={60} value={form.kodeRekening} onChange={(e) => setForm({ ...form, kodeRekening: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Uraian *</label>
                <textarea required rows={2} maxLength={320} value={form.uraian} onChange={(e) => setForm({ ...form, uraian: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nominal (Rp) *</label>
                <input required type="number" min={1} value={form.nominal} onChange={(e) => setForm({ ...form, nominal: safeNumber(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold" />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-60">
                {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
