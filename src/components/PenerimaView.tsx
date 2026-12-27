import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Contact,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { KwitansiItem, NotaItem, PenerimaItem, PenerimaKategori } from '../types/bos';
import { makeId } from '../lib/format';
import { PENERIMA_KATEGORI_LABELS } from '../lib/penerimaStore';
import type { ConfirmCardOptions } from './ConfirmCard';

interface PenerimaViewProps {
  items: PenerimaItem[];
  kwitansiList: KwitansiItem[];
  notaList: NotaItem[];
  onSaveAll: (next: PenerimaItem[]) => void;
  onUseInKwitansi: (penerima: PenerimaItem) => void;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

const EMPTY_FORM = {
  nama: '',
  kategori: 'toko' as PenerimaKategori,
  alamat: '',
  npwp: '',
  telepon: '',
  catatan: '',
};

export function PenerimaView({
  items,
  kwitansiList,
  notaList,
  onSaveAll,
  onUseInKwitansi,
  onRequestConfirm,
}: PenerimaViewProps) {
  const [search, setSearch] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState<'all' | PenerimaKategori>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PenerimaItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Extract unique recipients already present in kwitansi/nota but not yet saved in master list
  const importableRecipients = useMemo(() => {
    const existingNames = new Set(items.map((p) => p.nama.trim().toLowerCase()));
    const candidates = new Map<string, Omit<PenerimaItem, 'id' | 'createdAt'>>();

    const skip = (name: string) => {
      const clean = name.trim();
      const lower = clean.toLowerCase();
      return !clean || lower === 'penerima (lengkapi)' || existingNames.has(lower);
    };

    notaList.forEach((n) => {
      if (skip(n.namaToko)) return;
      const key = n.namaToko.trim().toLowerCase();
      if (!candidates.has(key)) {
        candidates.set(key, {
          nama: n.namaToko.trim(),
          kategori: 'toko',
          alamat: n.alamatToko || '',
          npwp: n.npwpToko || '',
          telepon: n.teleponToko || '',
          catatan: 'Diambil dari Nota Penjualan',
        });
      }
    });

    kwitansiList.forEach((k) => {
      if (skip(k.dibayarKepada)) return;
      const key = k.dibayarKepada.trim().toLowerCase();
      if (!candidates.has(key)) {
        candidates.set(key, {
          nama: k.dibayarKepada.trim(),
          kategori: /pt|cv|ud|tb\.|toko|koperasi|warung|percetakan|foto/i.test(k.dibayarKepada)
            ? 'toko'
            : /tukang|servis|service|pekerja/i.test(k.dibayarKepada)
              ? 'tukang'
              : 'lainnya',
          alamat: k.alamatToko || '',
          npwp: k.npwpToko || '',
          telepon: '',
          catatan: 'Diambil dari Kwitansi BOS',
        });
      }
    });

    return Array.from(candidates.values());
  }, [items, kwitansiList, notaList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((p) => {
        if (kategoriFilter !== 'all' && p.kategori !== kategoriFilter) return false;
        if (!q) return true;
        return (
          p.nama.toLowerCase().includes(q) ||
          p.alamat.toLowerCase().includes(q) ||
          p.npwp.toLowerCase().includes(q) ||
          p.telepon.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [items, search, kategoriFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (p: PenerimaItem) => {
    setEditing(p);
    setForm({
      nama: p.nama,
      kategori: p.kategori,
      alamat: p.alamat,
      npwp: p.npwp,
      telepon: p.telepon,
      catatan: p.catatan,
    });
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = form.nama.trim();
    if (!nama) return;

    if (editing) {
      const next = items.map((it) =>
        it.id === editing.id
          ? {
              ...it,
              nama: nama.slice(0, 160),
              kategori: form.kategori,
              alamat: form.alamat.trim().slice(0, 240),
              npwp: form.npwp.trim().slice(0, 40),
              telepon: form.telepon.trim().slice(0, 40),
              catatan: form.catatan.trim().slice(0, 200),
            }
          : it,
      );
      onSaveAll(next);
    } else {
      const created: PenerimaItem = {
        id: makeId('pnr'),
        nama: nama.slice(0, 160),
        kategori: form.kategori,
        alamat: form.alamat.trim().slice(0, 240),
        npwp: form.npwp.trim().slice(0, 40),
        telepon: form.telepon.trim().slice(0, 40),
        catatan: form.catatan.trim().slice(0, 200),
        createdAt: Date.now(),
      };
      onSaveAll([created, ...items]);
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleImportFromTransactions = () => {
    if (importableRecipients.length === 0) return;
    const additions: PenerimaItem[] = importableRecipients.map((c) => ({
      id: makeId('pnr'),
      ...c,
      createdAt: Date.now(),
    }));
    onSaveAll([...additions, ...items]);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Master Data Penerima Pembayaran · Siap Dipilih Cepat di Formulir Kwitansi
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Daftar Penerima
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {importableRecipients.length > 0 && (
            <button
              type="button"
              onClick={handleImportFromTransactions}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ambil dari Kwitansi/Nota ({importableRecipients.length})
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Penerima
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama toko, penerima, alamat, atau NPWP..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30 focus:border-emerald-700"
          />
        </div>

        <select
          value={kategoriFilter}
          onChange={(e) => setKategoriFilter(e.target.value as 'all' | PenerimaKategori)}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 self-start md:self-auto"
        >
          <option value="all">Semua Kategori ({items.length})</option>
          {(Object.entries(PENERIMA_KATEGORI_LABELS) as [PenerimaKategori, string][]).map(
            ([val, lbl]) => (
              <option key={val} value={val}>
                {lbl}
              </option>
            ),
          )}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Contact className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">
              {items.length === 0
                ? 'Belum ada data penerima tersimpan'
                : 'Tidak ada penerima sesuai pencarian'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Simpan nama toko, guru, tendik, tukang, atau penyedia jasa di sini agar bisa langsung dipilih satu klik saat membuat atau mengedit Kwitansi BOS.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Nama Penerima</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Kategori</th>
                  <th className="text-left font-medium px-4 py-3">Alamat &amp; Kontak</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">NPWP</th>
                  <th className="text-right font-medium px-5 py-3 whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{p.nama}</p>
                      {p.catatan && (
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{p.catatan}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {PENERIMA_KATEGORI_LABELS[p.kategori]}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                      <p className="line-clamp-1">{p.alamat || '-'}</p>
                      {p.telepon && <p className="text-[11px] text-slate-500 mt-0.5">{p.telepon}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {p.npwp || '-'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUseInKwitansi(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer transition-colors"
                          title="Buat kwitansi dengan penerima ini"
                        >
                          Pakai
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          aria-label="Edit penerima"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestConfirm({
                              title: 'Hapus Data Penerima?',
                              message: 'Penerima ini akan dihapus dari daftar pilihan cepat. Kwitansi yang sudah dibuat tidak ikut terhapus.',
                              detail: p.nama,
                              confirmLabel: 'Hapus',
                              variant: 'danger',
                              onConfirm: async () => {
                                onSaveAll(items.filter((it) => it.id !== p.id));
                              },
                            })
                          }
                          aria-label="Hapus penerima"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setShowForm(false)}
          />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-card-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Penerima' : 'Tambah Penerima Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Toko / Penerima *
                </label>
                <input
                  required
                  maxLength={160}
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  placeholder="Contoh: Toko ATK Sumber Ilmu / Ahmad Fauzi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    value={form.kategori}
                    onChange={(e) =>
                      setForm({ ...form, kategori: e.target.value as PenerimaKategori })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {(Object.entries(PENERIMA_KATEGORI_LABELS) as [PenerimaKategori, string][]).map(
                      ([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    No. Telepon / HP
                  </label>
                  <input
                    maxLength={40}
                    value={form.telepon}
                    onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NPWP (Opsional)</label>
                <input
                  maxLength={40}
                  value={form.npwp}
                  onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                  placeholder="00.000.000.0-000.000"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Alamat</label>
                <input
                  maxLength={240}
                  value={form.alamat}
                  onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                  placeholder="Alamat toko / domisili penerima"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  maxLength={200}
                  value={form.catatan}
                  onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                  placeholder="Contoh: Guru Kelas 1 / Penyedia ATK"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
              >
                {editing ? 'Simpan Perubahan' : 'Simpan Penerima'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
