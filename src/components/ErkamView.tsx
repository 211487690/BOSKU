import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  detectProhibitedKeyword,
  KOMPONEN_BOS_LIST,
  type ErkamItem,
  type ErkamStatus,
  type MadrasahSettings,
} from '../types/bos';
import { formatRupiah, getTahapDisplay, safeNumber } from '../lib/format';
import { computeErkamStageTotals } from '../lib/erkamSplit';
import {
  downloadErkamTemplateExcel,
  exportErkamExcel,
  parseErkamFile,
  type ParsedErkamRow,
} from '../lib/exports';
import type { ConfirmCardOptions } from './ConfirmCard';

interface ErkamViewProps {
  items: ErkamItem[];
  settings: MadrasahSettings;
  onCreate: (data: Omit<ErkamItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<ErkamItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (item: ErkamItem) => Promise<void>;
  onBulkDelete: (items: ErkamItem[]) => Promise<void>;
  onImportBatch: (rows: ParsedErkamRow[]) => Promise<void>;
  onProcessToKwitansi: (item: ErkamItem) => void;
  missingKwitansiCount?: number;
  onGenerateMissingKwitansi?: () => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

const EMPTY_FORM = {
  kodeKegiatan: '03.02.01',
  kodeRekening: '5.1.02.01.01.0024',
  uraianKegiatan: '',
  komponenBos: KOMPONEN_BOS_LIST[2],
  subKategori: 'Belanja Barang',
  satuan: 'Paket',
  volume: 1,
  hargaSatuan: 0,
  realisasiJumlah: 0,
  sumberDana: 'BOS Tahap 1',
  status: 'belum_terealisasi' as ErkamStatus,
};

export function ErkamView({
  items,
  settings,
  onCreate,
  onUpdate,
  onDelete,
  onBulkDelete,
  onImportBatch,
  onProcessToKwitansi,
  missingKwitansiCount = 0,
  onGenerateMissingKwitansi,
  onRequestConfirm,
}: ErkamViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ErkamStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ErkamItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [importPreview, setImportPreview] = useState<ParsedErkamRow[] | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const prohibitedMatch = useMemo(
    () => detectProhibitedKeyword(form.uraianKegiatan),
    [form.uraianKegiatan],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.uraianKegiatan.toLowerCase().includes(q) ||
        item.kodeKegiatan.toLowerCase().includes(q) ||
        item.kodeRekening.toLowerCase().includes(q) ||
        item.komponenBos.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, it) => ({
          anggaran: acc.anggaran + (it.jumlahAnggaran || 0),
          realisasi: acc.realisasi + (it.realisasiJumlah || 0),
        }),
        { anggaran: 0, realisasi: 0 },
      ),
    [filtered],
  );

  const stageSplit = useMemo(() => computeErkamStageTotals(filtered), [filtered]);

  const selectedItems = useMemo(
    () => filtered.filter((it) => selectedIds.has(it.id)),
    [filtered, selectedIds],
  );

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((it) => selectedIds.has(it.id));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filtered.forEach((it) => next.delete(it.id));
      } else {
        filtered.forEach((it) => next.add(it.id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmBulkDelete = (targets: ErkamItem[], label: string) => {
    if (targets.length === 0) return;
    const totalRp = targets.reduce((s, it) => s + (it.jumlahAnggaran || 0), 0);
    onRequestConfirm({
      title: `Hapus Massal ${targets.length} Item ERKAM?`,
      message: `${label} Semua item yang dipilih beserta seluruh Kwitansi Dana BOS dan Dokumentasi Kwitansi terkait akan ikut dihapus permanen tanpa sisa.`,
      detail: `${targets.length} item · Total anggaran ${formatRupiah(totalRp)}`,
      confirmLabel: `Ya, Hapus Semuanya`,
      variant: 'danger',
      onConfirm: async () => {
        setBulkDeleting(true);
        try {
          await onBulkDelete(targets);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            targets.forEach((t) => next.delete(t.id));
            return next;
          });
        } finally {
          setBulkDeleting(false);
        }
      },
    });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, sumberDana: `BOS ${getTahapDisplay(settings.tahapBos)}` });
    setShowForm(true);
  };

  const openEdit = (item: ErkamItem) => {
    setEditing(item);
    setForm({
      kodeKegiatan: item.kodeKegiatan,
      kodeRekening: item.kodeRekening,
      uraianKegiatan: item.uraianKegiatan,
      komponenBos: item.komponenBos,
      subKategori: item.subKategori,
      satuan: item.satuan,
      volume: item.volume,
      hargaSatuan: item.hargaSatuan,
      realisasiJumlah: item.realisasiJumlah,
      sumberDana: item.sumberDana,
      status: item.status,
    });
    setShowForm(true);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const parsed = await parseErkamFile(file);
      if (parsed.length === 0) {
        setImportError(
          'Tidak ditemukan baris belanja valid. Pastikan berkas mengikuti format Laporan e-RKAM (kolom Uraian, Koefisien, Harga, Jumlah, Tahap I/II) atau template Excel.',
        );
        return;
      }
      setImportPreview(parsed);
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setImportError(`Berkas tidak dapat dibaca. Gunakan format .xlsx, .xls, atau .csv.${detail}`);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const jumlahAnggaran = Math.max(0, Math.round(form.volume * form.hargaSatuan));
    if (!form.uraianKegiatan.trim() || jumlahAnggaran <= 0) return;

    const payload = {
      ...form,
      uraianKegiatan: form.uraianKegiatan.trim(),
      jumlahAnggaran,
      status:
        form.realisasiJumlah >= jumlahAnggaran && jumlahAnggaran > 0
          ? 'selesai'
          : form.realisasiJumlah > 0
            ? 'sebagian'
            : form.status,
    } as Omit<ErkamItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">Perencanaan Anggaran · Impor Excel/CSV</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Data Rencana ERKAM
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              void handleFileChange(e.target.files?.[0]);
            }}
          />
          <button
            type="button"
            onClick={() => downloadErkamTemplateExcel(settings)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Template e-RKAM
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor ERKAM
          </button>
          <button
            type="button"
            onClick={() => exportErkamExcel(filtered, settings)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>
          {missingKwitansiCount > 0 && onGenerateMissingKwitansi && (
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: `Buat Kwitansi Otomatis (${missingKwitansiCount} Item)?`,
                  message:
                    'Sistem akan membuatkan draft Kwitansi Dana BOS otomatis untuk seluruh item e-RKAM yang belum memiliki kwitansi (skema per bulan / per nota).',
                  confirmLabel: 'Buat Otomatis',
                  variant: 'primary',
                  onConfirm: onGenerateMissingKwitansi,
                })
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Buat Kwitansi ({missingKwitansiCount})
            </button>
          )}
          {filtered.length > 0 && (
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() =>
                confirmBulkDelete(
                  selectedItems.length > 0 ? selectedItems : filtered,
                  selectedItems.length > 0
                    ? `Menghapus ${selectedItems.length} item hasil impor/rencana yang dicentang.`
                    : `Menghapus seluruh ${filtered.length} item yang sedang tampil pada ${getTahapDisplay(settings.tahapBos)}.`,
                )
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {selectedItems.length > 0 ? `Hapus (${selectedItems.length})` : 'Hapus Massal'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Item
          </button>
        </div>
      </div>

      {importError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{importError}</span>
          <button type="button" onClick={() => setImportError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode kegiatan, rekening, atau uraian..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30 focus:border-emerald-700"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['all', 'Semua'],
              ['belum_terealisasi', 'Belum'],
              ['sebagian', 'Sebagian'],
              ['selesai', 'Selesai'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === val
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedItems.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-rose-900">
            <span className="font-semibold">{selectedItems.length} item dipilih</span>
            <span className="text-rose-700">
              (Total: {formatRupiah(selectedItems.reduce((s, it) => s + (it.jumlahAnggaran || 0), 0))})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal Pilih
            </button>
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() =>
                confirmBulkDelete(
                  selectedItems,
                  `Menghapus ${selectedItems.length} item ERKAM yang telah dicentang.`,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Terpilih ({selectedItems.length})
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-600">
            Menampilkan <strong className="text-slate-900">{filtered.length}</strong> rencana kegiatan
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans tabular-nums">
            <span className="text-slate-600">
              Total Item: <strong className="text-slate-900">{formatRupiah(totals.anggaran)}</strong>
            </span>
            {stageSplit.total > 0 && (
              <span className="text-slate-500">
                (T1: <strong className="text-emerald-800">{formatRupiah(stageSplit.tahap1)}</strong> · T2: <strong className="text-amber-700">{formatRupiah(stageSplit.tahap2)}</strong>)
              </span>
            )}
            <span className="text-slate-600">
              Realisasi: <strong className="text-emerald-800">{formatRupiah(totals.realisasi)}</strong>
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileSpreadsheet className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-700">Belum ada rencana ERKAM</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Impor langsung berkas Excel/CSV hasil ekspor <strong>Laporan e-RKAM</strong> (format hierarki <span className="font-mono">&gt;--&gt;&gt;</span>, Koefisien, Harga, Pajak, Jumlah, Tahap I/II) atau unduh template resmi di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="w-11 pl-5 pr-2 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua item ERKAM"
                      className="w-4 h-4 rounded border-slate-300 text-emerald-800 cursor-pointer"
                    />
                  </th>
                  <th className="text-left font-medium px-3 py-3">Kegiatan &amp; Komponen</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Kode</th>
                  <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Anggaran</th>
                  <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Realisasi</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="text-right font-medium px-5 py-3 whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const pct = item.jumlahAnggaran > 0 ? Math.min(100, (item.realisasiJumlah / item.jumlahAnggaran) * 100) : 0;
                  const isChecked = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${isChecked ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}`}
                    >
                      <td className="pl-5 pr-2 py-3.5 align-top">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Pilih ${item.uraianKegiatan}`}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-800 cursor-pointer mt-1"
                        />
                      </td>
                      <td className="px-3 py-3.5 max-w-md">
                        <p className="font-medium text-slate-900">{item.uraianKegiatan}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.komponenBos} · {item.volume} {item.satuan} × {formatRupiah(item.hargaSatuan)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        <p>{item.kodeKegiatan}</p>
                        <p className="text-slate-400">{item.kodeRekening}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-sans tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(item.jumlahAnggaran)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <p className="font-sans tabular-nums text-emerald-800">{formatRupiah(item.realisasiJumlah)}</p>
                        <p className="text-[11px] font-sans tabular-nums text-slate-400">{pct.toFixed(0)}%</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            item.status === 'selesai'
                              ? 'text-emerald-700 font-semibold'
                              : item.status === 'sebagian'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {item.status === 'selesai'
                            ? 'Selesai'
                            : item.status === 'sebagian'
                              ? 'Sebagian'
                              : 'Belum'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onProcessToKwitansi(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer transition-colors"
                            title="Olah menjadi bukti kwitansi"
                          >
                            Kwitansi
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label="Edit item ERKAM"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Hapus Item ERKAM?',
                                message: 'Data rencana anggaran ini akan dihapus permanen dari daftar ERKAM.',
                                detail: `${item.kodeKegiatan} — ${item.uraianKegiatan} (${formatRupiah(item.jumlahAnggaran)})`,
                                confirmLabel: 'Hapus Permanen',
                                variant: 'danger',
                                onConfirm: () => onDelete(item),
                              })
                            }
                            aria-label="Hapus item ERKAM"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col animate-card-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Rencana ERKAM' : 'Tambah Item ERKAM Baru'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kode Kegiatan *</label>
                <input
                  required
                  maxLength={40}
                  value={form.kodeKegiatan}
                  onChange={(e) => setForm({ ...form, kodeKegiatan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kode Rekening *</label>
                <input
                  required
                  maxLength={40}
                  value={form.kodeRekening}
                  onChange={(e) => setForm({ ...form, kodeRekening: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Uraian Kegiatan *</label>
                <input
                  required
                  maxLength={260}
                  value={form.uraianKegiatan}
                  onChange={(e) => setForm({ ...form, uraianKegiatan: e.target.value })}
                  placeholder="Contoh: Pengadaan Alat Tulis Kantor Pembelajaran"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                {prohibitedMatch && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Peringatan Juknis 2067/2025: kata <strong>&ldquo;{prohibitedMatch}&rdquo;</strong> terindikasi termasuk larangan penggunaan dana BOS (BAB IV.C / IV.B). Periksa kembali sebelum menganggarkan.
                    </span>
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Komponen BOS</label>
                <select
                  value={form.komponenBos}
                  onChange={(e) => setForm({ ...form, komponenBos: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {KOMPONEN_BOS_LIST.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Satuan</label>
                <input
                  maxLength={40}
                  value={form.satuan}
                  onChange={(e) => setForm({ ...form, satuan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sumber Dana</label>
                <input
                  maxLength={80}
                  value={form.sumberDana}
                  onChange={(e) => setForm({ ...form, sumberDana: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Volume *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.volume}
                  onChange={(e) => setForm({ ...form, volume: safeNumber(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Harga Satuan (Rp) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.hargaSatuan}
                  onChange={(e) => setForm({ ...form, hargaSatuan: safeNumber(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-sans tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600">Total Anggaran Otomatis</span>
                <span className="text-base font-bold font-sans tabular-nums text-emerald-800">
                  {formatRupiah(form.volume * form.hargaSatuan)}
                </span>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan ERKAM'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import Preview Modal */}
      {importPreview && (() => {
        const totalPreview = importPreview.reduce((s, r) => s + (r.jumlahAnggaran || 0), 0);
        const flaggedCount = importPreview.filter((r) => detectProhibitedKeyword(r.uraianKegiatan)).length;
        return (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 no-print">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-md" onClick={() => setImportPreview(null)} />
            <div className="relative w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col animate-card-pop">
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Pratinjau Impor Laporan e-RKAM ({importPreview.length} Item Belanja)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Total Anggaran: <strong className="font-sans tabular-nums text-emerald-800">{formatRupiah(totalPreview)}</strong>
                    {flaggedCount > 0 && (
                      <span className="ml-3 text-rose-700 font-medium">
                        · {flaggedCount} baris terindikasi kata larangan Juknis
                      </span>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => setImportPreview(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-auto flex-1">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="text-left px-3.5 py-2.5 whitespace-nowrap">Kode</th>
                      <th className="text-left px-3.5 py-2.5">Uraian &amp; Sub Kegiatan</th>
                      <th className="text-left px-3.5 py-2.5 whitespace-nowrap">Sumber Dana</th>
                      <th className="text-right px-3.5 py-2.5 whitespace-nowrap">Koefisien</th>
                      <th className="text-right px-3.5 py-2.5 whitespace-nowrap">Harga</th>
                      <th className="text-right px-3.5 py-2.5 whitespace-nowrap">Jumlah</th>
                      <th className="text-right px-3.5 py-2.5 whitespace-nowrap">Tahap I / II</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.map((r, i) => {
                      const flagged = detectProhibitedKeyword(r.uraianKegiatan);
                      return (
                        <tr key={`${r.kodeKegiatan}-${i}`} className={flagged ? 'bg-rose-50/70' : ''}>
                          <td className="px-3.5 py-2 font-mono text-slate-600 align-top whitespace-nowrap">
                            {r.kodeKegiatan}
                          </td>
                          <td className="px-3.5 py-2 align-top">
                            <p className="font-medium text-slate-900">{r.uraianKegiatan}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {r.subKategori} · {r.komponenBos}
                            </p>
                            {flagged && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-700 font-medium">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Periksa larangan: &ldquo;{flagged}&rdquo;
                              </p>
                            )}
                          </td>
                          <td className="px-3.5 py-2 align-top whitespace-nowrap text-slate-600">
                            {r.sumberDana}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums align-top whitespace-nowrap">
                            {r.koefisienRaw || `${r.volume} ${r.satuan}`}
                          </td>
                          <td className="px-3.5 py-2 text-right font-sans tabular-nums align-top whitespace-nowrap">
                            {formatRupiah(r.hargaSatuan)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-sans tabular-nums font-semibold align-top whitespace-nowrap text-slate-900">
                            {formatRupiah(r.jumlahAnggaran)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-sans tabular-nums align-top whitespace-nowrap text-[11px] text-slate-600">
                            <div>T1: {formatRupiah(r.tahap1 ?? r.jumlahAnggaran)}</div>
                            {(r.tahap2 ?? 0) > 0 && <div>T2: {formatRupiah(r.tahap2 ?? 0)}</div>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-600">
                  Sub Total: <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(totalPreview)}</strong> ({importPreview.length} item)
                </span>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rows = importPreview;
                      setImportPreview(null);
                      onRequestConfirm({
                        title: 'Konfirmasi Impor Laporan e-RKAM',
                        message: `Simpan ${rows.length} item rencana anggaran senilai ${formatRupiah(totalPreview)} ke database Firebase?`,
                        confirmLabel: 'Ya, Impor Sekarang',
                        variant: 'primary',
                        onConfirm: () => onImportBatch(rows),
                      });
                    }}
                    className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                  >
                    Konfirmasi &amp; Impor
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
