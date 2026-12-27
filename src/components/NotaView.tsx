import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import type { KwitansiItem, MadrasahSettings, NotaItem, NotaLineItem } from '../types/bos';
import { formatRupiah, formatTanggalIndo, safeNumber, todayIso } from '../lib/format';
import { exportNotaPdf } from '../lib/exports';
import { getPaperLabel, usePrintSettings } from '../lib/printSettings';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import type { ConfirmCardOptions } from './ConfirmCard';

interface NotaViewProps {
  items: NotaItem[];
  kwitansiList: KwitansiItem[];
  settings: MadrasahSettings;
  onCreate: (data: Omit<NotaItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<NotaItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (item: NotaItem) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

const emptyLine = (): NotaLineItem => ({
  namaBarang: '',
  qty: 1,
  satuan: 'Pcs',
  hargaSatuan: 0,
  subtotal: 0,
});

export function NotaView({
  items,
  kwitansiList,
  settings,
  onCreate,
  onUpdate,
  onDelete,
  onRequestConfirm,
}: NotaViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<NotaItem | null>(null);
  const [preview, setPreview] = useState<NotaItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    nomorNota: 'INV-001',
    kwitansiId: '',
    nomorKwitansi: '',
    tanggal: todayIso(),
    namaToko: '',
    alamatToko: '',
    teleponToko: '',
    npwpToko: '',
    ppn: 0,
    pph: 0,
    catatan: 'Barang diterima dalam kondisi baik dan lengkap.',
    status: 'valid' as 'valid' | 'revisi',
    items: [emptyLine()] as NotaLineItem[],
  });

  const subtotal = useMemo(
    () => form.items.reduce((acc, it) => acc + it.qty * it.hargaSatuan, 0),
    [form.items],
  );
  const totalAkhir = Math.max(0, subtotal - form.ppn - form.pph);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((n) => {
        if (!q) return true;
        return (
          n.nomorNota.toLowerCase().includes(q) ||
          n.namaToko.toLowerCase().includes(q) ||
          (n.nomorKwitansi || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [items, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      nomorNota: `INV-${String(items.length + 1).padStart(3, '0')}`,
      kwitansiId: '',
      nomorKwitansi: '',
      tanggal: todayIso(),
      namaToko: '',
      alamatToko: '',
      teleponToko: '',
      npwpToko: '',
      ppn: 0,
      pph: 0,
      catatan: 'Barang diterima dalam kondisi baik dan lengkap.',
      status: 'valid',
      items: [emptyLine()],
    });
    setShowForm(true);
  };

  const openEdit = (n: NotaItem) => {
    setEditing(n);
    setForm({
      nomorNota: n.nomorNota,
      kwitansiId: n.kwitansiId || '',
      nomorKwitansi: n.nomorKwitansi || '',
      tanggal: n.tanggal,
      namaToko: n.namaToko,
      alamatToko: n.alamatToko || '',
      teleponToko: n.teleponToko || '',
      npwpToko: n.npwpToko || '',
      ppn: n.ppn,
      pph: n.pph,
      catatan: n.catatan || '',
      status: n.status,
      items: n.items.length > 0 ? n.items : [emptyLine()],
    });
    setShowForm(true);
  };

  const updateLine = (idx: number, patch: Partial<NotaLineItem>) => {
    setForm((prev) => {
      const next = prev.items.map((it, i) => {
        if (i !== idx) return it;
        const merged = { ...it, ...patch };
        merged.subtotal = Math.max(0, Math.round(merged.qty * merged.hargaSatuan));
        return merged;
      });
      return { ...prev, items: next };
    });
  };

  const handleSelectKwitansi = (kId: string) => {
    const k = kwitansiList.find((x) => x.id === kId);
    if (!k) {
      setForm((prev) => ({ ...prev, kwitansiId: '', nomorKwitansi: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      kwitansiId: k.id,
      nomorKwitansi: k.nomorKwitansi,
      namaToko: k.dibayarKepada,
      npwpToko: k.npwpToko || prev.npwpToko,
      tanggal: k.tanggal,
      ppn: k.ppn,
      pph: k.pph21 + k.pph22 + k.pph23 + k.pph4Ayat2,
      items: [
        {
          namaBarang: k.uraian.slice(0, 120),
          qty: 1,
          satuan: 'Paket',
          hargaSatuan: k.jumlahBruto,
          subtotal: k.jumlahBruto,
        },
      ],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = form.items
      .filter((it) => it.namaBarang.trim() && it.qty > 0)
      .map((it) => ({
        namaBarang: it.namaBarang.trim().slice(0, 160),
        qty: it.qty,
        satuan: it.satuan.trim().slice(0, 30) || 'Pcs',
        hargaSatuan: it.hargaSatuan,
        subtotal: Math.round(it.qty * it.hargaSatuan),
      }));
    if (!form.namaToko.trim() || validLines.length === 0) return;

    const payload = {
      nomorNota: form.nomorNota.trim(),
      kwitansiId: form.kwitansiId,
      nomorKwitansi: form.nomorKwitansi,
      tanggal: form.tanggal,
      namaToko: form.namaToko.trim(),
      alamatToko: form.alamatToko.trim(),
      teleponToko: form.teleponToko.trim(),
      npwpToko: form.npwpToko.trim(),
      items: validLines,
      subtotal,
      ppn: form.ppn,
      pph: form.pph,
      totalAkhir,
      catatan: form.catatan.trim(),
      status: form.status,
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">Lampiran Faktur Pembelian Barang &amp; Jasa</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Nota Penjualan
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Buat Nota Baru
        </button>
      </div>

      <div className="relative max-w-md no-print">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nomor nota, nama toko, atau nomor kwitansi..."
          className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 no-print">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Belum ada nota penjualan. Tambahkan rincian faktur barang/jasa sebagai lampiran kwitansi.
          </div>
        ) : (
          filtered.map((n) => (
            <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-500">{n.nomorNota}</p>
                    <h3 className="text-sm font-semibold text-slate-900 truncate mt-0.5">{n.namaToko}</h3>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${n.status === 'valid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {n.status === 'valid' ? 'Valid' : 'Revisi'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {formatTanggalIndo(n.tanggal, 'id-short')}
                  {n.nomorKwitansi ? ` · Ref: ${n.nomorKwitansi}` : ''}
                </p>
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                  {n.items.slice(0, 3).map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span className="truncate">{it.namaBarang} ({it.qty} {it.satuan})</span>
                      <span className="font-sans tabular-nums shrink-0">{formatRupiah(it.subtotal)}</span>
                    </div>
                  ))}
                  {n.items.length > 3 && (
                    <p className="text-[11px] text-slate-400">+{n.items.length - 3} item lainnya</p>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-500">Total Akhir</p>
                  <p className="text-sm font-bold font-sans tabular-nums text-emerald-800">{formatRupiah(n.totalAkhir)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPreview(n)} className="p-1.5 text-emerald-800 hover:bg-emerald-50 rounded-md cursor-pointer" title="Pratinjau & Cetak">
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => openEdit(n)} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer" title="Edit">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestConfirm({
                        title: 'Hapus Nota Penjualan?',
                        message: 'Faktur barang/jasa ini akan dihapus permanen.',
                        detail: `${n.nomorNota} — ${n.namaToko} (${formatRupiah(n.totalAkhir)})`,
                        confirmLabel: 'Hapus',
                        variant: 'danger',
                        onConfirm: () => onDelete(n),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                    title="Hapus"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-card-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Nota Penjualan' : 'Tambah Nota Penjualan'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hubungkan ke Kwitansi (Opsional)</label>
                <select
                  value={form.kwitansiId}
                  onChange={(e) => handleSelectKwitansi(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="">-- Pilih kwitansi --</option>
                  {kwitansiList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nomorKwitansi} — {k.dibayarKepada} ({formatRupiah(k.jumlahBruto)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Nota *</label>
                  <input required maxLength={80} value={form.nomorNota} onChange={(e) => setForm({ ...form, nomorNota: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal *</label>
                  <input required type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'valid' | 'revisi' })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                    <option value="valid">Valid</option>
                    <option value="revisi">Perlu Revisi</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Toko / Penyedia *</label>
                  <input required maxLength={160} value={form.namaToko} onChange={(e) => setForm({ ...form, namaToko: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Toko</label>
                  <input maxLength={240} value={form.alamatToko} onChange={(e) => setForm({ ...form, alamatToko: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">Rincian Barang / Jasa</span>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, items: [...form.items, emptyLine()] })}
                    className="text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer"
                  >
                    + Tambah Baris
                  </button>
                </div>
                <div className="space-y-2">
                  {form.items.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        placeholder="Nama barang/jasa"
                        value={line.namaBarang}
                        onChange={(e) => updateLine(idx, { namaBarang: e.target.value })}
                        className="col-span-5 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        value={line.qty}
                        onChange={(e) => updateLine(idx, { qty: Math.max(1, safeNumber(e.target.value)) })}
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs text-right"
                      />
                      <input
                        placeholder="Sat"
                        value={line.satuan}
                        onChange={(e) => updateLine(idx, { satuan: e.target.value })}
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={line.hargaSatuan}
                        onChange={(e) => updateLine(idx, { hargaSatuan: safeNumber(e.target.value) })}
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs text-right"
                      />
                      <button
                        type="button"
                        disabled={form.items.length === 1}
                        onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}
                        className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500">Subtotal</span>
                  <p className="font-sans tabular-nums font-bold text-slate-900 mt-1">{formatRupiah(subtotal)}</p>
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Potongan PPN</label>
                  <input type="number" min={0} value={form.ppn} onChange={(e) => setForm({ ...form, ppn: safeNumber(e.target.value) })} className="w-full px-2 py-1 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Potongan PPh</label>
                  <input type="number" min={0} value={form.pph} onChange={(e) => setForm({ ...form, pph: safeNumber(e.target.value) })} className="w-full px-2 py-1 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                </div>
                <div>
                  <span className="text-slate-500">Total Akhir</span>
                  <p className="font-sans tabular-nums font-bold text-emerald-800 mt-1">{formatRupiah(totalAkhir)}</p>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-60">
                {saving ? 'Menyimpan...' : 'Simpan Nota'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Print Preview */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md print:static print:bg-white print:p-0">
          <div className={`w-full ${printSettings.orientation === 'landscape' ? 'max-w-[300mm]' : 'max-w-2xl'} bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] overflow-auto print:shadow-none print:border-none print:max-w-full`}>
            <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 no-print sticky top-0">
              <span className="text-sm font-semibold text-slate-900">
                Pratinjau Nota Penjualan ({getPaperLabel(printSettings)})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <PaperSettingsControl
                  value={printSettings}
                  onChangeSize={setPaperSize}
                  onChangeOrientation={setOrientation}
                  compact
                />
                <button type="button" onClick={() => void exportNotaPdf(preview, settings, printSettings)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer">
                  <Download className="w-3.5 h-3.5" /> PDF {printSettings.paperSize}
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg cursor-pointer">
                  <Printer className="w-3.5 h-3.5" /> Cetak {printSettings.paperSize}
                </button>
                <button type="button" onClick={() => setPreview(null)} className="p-1.5 text-slate-500 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className={`p-8 print-sheet font-print-arial text-slate-900 ${printSettings.orientation === 'landscape' ? 'max-w-[275mm]' : 'max-w-[190mm]'} mx-auto`}>
              <KopSurat settings={settings} forceLogo={true} judulDokumen="LAMPIRAN NOTA PENJUALAN / FAKTUR" subjudul={`No. Nota: ${preview.nomorNota} · ${preview.namaToko}`} />
              <div className="mt-4 flex justify-between text-xs text-slate-600">
                <div>
                  <p className="font-semibold text-slate-900">{preview.namaToko}</p>
                  {preview.alamatToko && <p>{preview.alamatToko}</p>}
                  {preview.npwpToko && <p>NPWP: {preview.npwpToko}</p>}
                </div>
                <div className="text-right">
                  <p>Tanggal: {formatTanggalIndo(preview.tanggal, settings.formatTanggal)}</p>
                  {preview.nomorKwitansi && <p>Ref. Kwitansi: {preview.nomorKwitansi}</p>}
                </div>
              </div>

              <table className="w-full text-xs mt-5 border border-slate-500 border-collapse">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-500 px-3 py-2 text-center w-10">No</th>
                    <th className="border border-slate-500 px-3 py-2 text-left">Nama Barang / Jasa</th>
                    <th className="border border-slate-500 px-3 py-2 text-center w-20">Qty</th>
                    <th className="border border-slate-500 px-3 py-2 text-right w-28">Harga</th>
                    <th className="border border-slate-500 px-3 py-2 text-right w-28">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((it, i) => (
                    <tr key={i}>
                      <td className="border border-slate-500 px-3 py-2 text-center">{i + 1}</td>
                      <td className="border border-slate-500 px-3 py-2">{it.namaBarang}</td>
                      <td className="border border-slate-500 px-3 py-2 text-center font-sans tabular-nums">{it.qty} {it.satuan}</td>
                      <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(it.hargaSatuan)}</td>
                      <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(it.subtotal)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="border border-slate-500 px-3 py-2 text-right font-medium">Subtotal</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(preview.subtotal)}</td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="border border-slate-500 px-3 py-2 text-right">PPN / PPh</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums">{formatRupiah(preview.ppn + preview.pph)}</td>
                  </tr>
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={4} className="border border-slate-500 px-3 py-2 text-right">Total Bersih</td>
                    <td className="border border-slate-500 px-3 py-2 text-right font-sans tabular-nums text-emerald-900">{formatRupiah(preview.totalAkhir)}</td>
                  </tr>
                </tbody>
              </table>
              {preview.catatan && <p className="mt-4 text-xs text-slate-600 italic">Catatan: {preview.catatan}</p>}

              <div className="mt-10 grid grid-cols-2 gap-6 text-xs text-center print-break-inside-avoid">
                <div>
                  <p>Mengetahui,</p>
                  <p className="mt-0.5">Kepala {settings.namaMadrasah}</p>
                  <p className="mt-14 font-bold underline">{settings.namaKepala}</p>
                  {settings.tampilkanNip && settings.nipKepala && <p>NIP. {settings.nipKepala}</p>}
                </div>
                <div>
                  <p>{settings.kabupaten}, {formatTanggalIndo(todayIso(), settings.formatTanggal)}</p>
                  <p className="mt-0.5">Bendahara BOS</p>
                  <p className="mt-14 font-bold underline">{settings.namaBendahara}</p>
                  {settings.tampilkanNip && settings.nipBendahara && <p>NIP. {settings.nipBendahara}</p>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
