import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type { KwitansiItem, MadrasahSettings, NotaItem, UserRole } from '../types/bos';
import { formatRupiah, formatTanggalIndo, makeId } from '../lib/format';
import {
  clearAllDocPhotos,
  compressDocPhoto,
  deleteDocPhotosByKeys,
  getAllDocPhotos,
  saveDocPhotos,
  type DocPhotoItem,
} from '../lib/docPhotosDb';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import { getPaperLabel, usePrintSettings } from '../lib/printSettings';
import type { ConfirmCardOptions } from './ConfirmCard';

interface DokumentasiViewProps {
  notaList?: NotaItem[];
  kwitansiList: KwitansiItem[];
  settings: MadrasahSettings;
  userRole?: UserRole;
  onBulkDeleteKwitansi?: (items: KwitansiItem[]) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

const MAX_PHOTOS_PER_KWITANSI = 4;

export function DokumentasiView({
  notaList = [],
  kwitansiList,
  settings,
  userRole = 'madrasah',
  onBulkDeleteKwitansi,
  onRequestConfirm,
}: DokumentasiViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [photosMap, setPhotosMap] = useState<Record<string, DocPhotoItem[]>>({});
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'has_photo' | 'empty'>('all');
  const [activeKwitansiId, setActiveKwitansiId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<string | 'ALL' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    let active = true;
    void getAllDocPhotos().then((data) => {
      if (active) {
        setPhotosMap(data);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [kwitansiList.length]);

  useEffect(() => {
    const clearPrint = () => setPrintTarget(null);
    window.addEventListener('afterprint', clearPrint);
    return () => window.removeEventListener('afterprint', clearPrint);
  }, []);

  // Build lookup of legacy linked Nota IDs solely to preserve photos previously uploaded before Kwitansi-only sync
  const legacyNotaByKwId = useMemo(() => {
    const byId = new Map<string, NotaItem>();
    const byNomor = new Map<string, NotaItem>();
    notaList.forEach((n) => {
      if (n.kwitansiId && !byId.has(n.kwitansiId)) byId.set(n.kwitansiId, n);
      const normNomor = (n.nomorKwitansi || '').trim().toLowerCase();
      if (normNomor && !byNomor.has(normNomor)) byNomor.set(normNomor, n);
    });
    return { byId, byNomor };
  }, [notaList]);

  // Synchronized strictly 1:1 with Kwitansi Dana BOS (NOT Nota Penjualan)
  const entries = useMemo(() => {
    return kwitansiList
      .map((kw) => {
        const storageId = `kwt_${kw.id}`;
        const legacyNota =
          legacyNotaByKwId.byId.get(kw.id) ||
          legacyNotaByKwId.byNomor.get((kw.nomorKwitansi || '').trim().toLowerCase()) ||
          null;
        const photos =
          photosMap[storageId] ||
          (legacyNota ? photosMap[legacyNota.id] : undefined) ||
          [];

        return {
          id: storageId,
          kwitansi: kw,
          nomorKwitansi: kw.nomorKwitansi || '-',
          tanggal: kw.tanggal || '',
          kode: kw.kodeKegiatan || '-',
          penerima: kw.dibayarKepada || '-',
          nominal: kw.jumlahBruto || 0,
          photos,
        };
      })
      .sort((a, b) => {
        const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
        if (dateCmp !== 0) return dateCmp;
        return (a.nomorKwitansi || '').localeCompare(b.nomorKwitansi || '');
      });
  }, [kwitansiList, legacyNotaByKwId, photosMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterMode === 'has_photo' && item.photos.length === 0) return false;
      if (filterMode === 'empty' && item.photos.length > 0) return false;
      if (!q) return true;
      return (
        item.nomorKwitansi.toLowerCase().includes(q) ||
        item.kode.toLowerCase().includes(q) ||
        item.penerima.toLowerCase().includes(q) ||
        (item.kwitansi.uraian || '').toLowerCase().includes(q)
      );
    });
  }, [entries, search, filterMode]);

  const deletableFiltered = useMemo(
    () =>
      onBulkDeleteKwitansi
        ? filtered.filter((e) => userRole === 'admin' || e.kwitansi.status !== 'terverifikasi')
        : filtered,
    [filtered, onBulkDeleteKwitansi, userRole],
  );

  const selectedEntries = useMemo(
    () => deletableFiltered.filter((e) => selectedIds.has(e.id)),
    [deletableFiltered, selectedIds],
  );

  const allFilteredSelected =
    deletableFiltered.length > 0 && deletableFiltered.every((e) => selectedIds.has(e.id));

  const filteredWithPhotos = useMemo(
    () => filtered.filter((e) => e.photos.length > 0),
    [filtered],
  );

  const selectedWithPhotos = useMemo(
    () => selectedEntries.filter((e) => e.photos.length > 0),
    [selectedEntries],
  );

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        deletableFiltered.forEach((e) => next.delete(e.id));
      } else {
        deletableFiltered.forEach((e) => next.add(e.id));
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

  const collectPhotoKeysForEntries = (targets: typeof entries): string[] => {
    const keys: string[] = [];
    targets.forEach((item) => {
      keys.push(item.id);
      const legacyNota =
        legacyNotaByKwId.byId.get(item.kwitansi.id) ||
        legacyNotaByKwId.byNomor.get((item.kwitansi.nomorKwitansi || '').trim().toLowerCase());
      if (legacyNota) keys.push(legacyNota.id);
    });
    return Array.from(new Set(keys));
  };

  const confirmBulkDeletePhotosOnly = (targets: typeof entries, label: string) => {
    const targetsWithPhotos = targets.filter((e) => e.photos.length > 0);
    if (targetsWithPhotos.length === 0) return;
    const totalPhotos = targetsWithPhotos.reduce((s, e) => s + e.photos.length, 0);
    const clearingAllEntries = targetsWithPhotos.length === entries.filter((e) => e.photos.length > 0).length && targetsWithPhotos.length === entries.length;

    onRequestConfirm({
      title: `Hapus Massal ${totalPhotos} Foto Dokumentasi?`,
      message: `${label} Foto akan dihapus dari penyimpanan lokal peramban, sementara data Kwitansi Dana BOS tetap utuh.`,
      detail: `${targetsWithPhotos.length} kwitansi · ${totalPhotos} foto dokumentasi`,
      confirmLabel: `Ya, Hapus ${totalPhotos} Foto`,
      variant: 'danger',
      onConfirm: async () => {
        setBulkDeleting(true);
        try {
          if (clearingAllEntries) {
            await clearAllDocPhotos();
            setPhotosMap({});
          } else {
            const keys = collectPhotoKeysForEntries(targetsWithPhotos);
            await deleteDocPhotosByKeys(keys);
            setPhotosMap((prev) => {
              const next = { ...prev };
              keys.forEach((k) => {
                delete next[k];
              });
              return next;
            });
          }
          setSelectedIds((prev) => {
            const next = new Set(prev);
            targetsWithPhotos.forEach((e) => next.delete(e.id));
            return next;
          });
        } finally {
          setBulkDeleting(false);
        }
      },
    });
  };

  const confirmBulkDeleteDocs = (targets: typeof entries, label: string) => {
    if (!onBulkDeleteKwitansi || targets.length === 0) return;
    const totalPhotos = targets.reduce((s, e) => s + e.photos.length, 0);
    const totalRp = targets.reduce((s, e) => s + (e.nominal || 0), 0);

    onRequestConfirm({
      title: `Hapus Massal ${targets.length} Dokumentasi Kwitansi?`,
      message: `${label} Seluruh kartu Dokumentasi Kwitansi Dana BOS beserta arsip foto dan data kwitansi terkait akan dihapus permanen tanpa sisa.`,
      detail: `${targets.length} kwitansi · ${totalPhotos} foto · Total ${formatRupiah(totalRp)}`,
      confirmLabel: 'Ya, Hapus Semuanya',
      variant: 'danger',
      onConfirm: async () => {
        setBulkDeleting(true);
        try {
          await onBulkDeleteKwitansi(targets.map((t) => t.kwitansi));
          const keys = collectPhotoKeysForEntries(targets);
          await deleteDocPhotosByKeys(keys);
          setPhotosMap((prev) => {
            const next = { ...prev };
            keys.forEach((k) => {
              delete next[k];
            });
            return next;
          });
          setSelectedIds((prev) => {
            const next = new Set(prev);
            targets.forEach((e) => next.delete(e.id));
            return next;
          });
        } finally {
          setBulkDeleting(false);
        }
      },
    });
  };

  const addFilesToKwitansi = async (storageId: string, files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setErrorMsg('Pilih berkas gambar yang valid (JPG, PNG, WEBP).');
      return;
    }

    const existing = entries.find((e) => e.id === storageId)?.photos || photosMap[storageId] || [];
    const remainingSlots = MAX_PHOTOS_PER_KWITANSI - existing.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maksimal ${MAX_PHOTOS_PER_KWITANSI} foto per kwitansi. Hapus salah satu foto terlebih dahulu.`);
      return;
    }

    setErrorMsg(null);
    setUploadingId(storageId);
    try {
      const toProcess = imageFiles.slice(0, remainingSlots);
      const newItems: DocPhotoItem[] = [];
      for (const file of toProcess) {
        const dataUrl = await compressDocPhoto(file, 1400, 0.82);
        newItems.push({
          id: makeId('img'),
          name: file.name || `foto-${new Date().toISOString().slice(0, 10)}.jpg`,
          dataUrl,
          addedAt: Date.now(),
        });
      }
      const next = [...existing, ...newItems];
      await saveDocPhotos(storageId, next);
      setPhotosMap((prev) => ({ ...prev, [storageId]: next }));
    } catch {
      setErrorMsg('Gagal memproses foto. Pastikan format gambar didukung browser.');
    } finally {
      setUploadingId(null);
    }
  };

  // Support Ctrl+V paste onto active Kwitansi documentation frame
  useEffect(() => {
    if (!activeKwitansiId) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void addFilesToKwitansi(activeKwitansiId, files);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleRemovePhoto = (storageId: string, photo: DocPhotoItem) => {
    onRequestConfirm({
      title: 'Hapus Foto Dokumentasi?',
      message: 'Foto ini akan dihapus dari lembar dokumentasi kwitansi.',
      confirmLabel: 'Ya, Hapus Foto',
      variant: 'danger',
      onConfirm: async () => {
        const existing = entries.find((e) => e.id === storageId)?.photos || photosMap[storageId] || [];
        const next = existing.filter((p) => p.id !== photo.id);
        await saveDocPhotos(storageId, next);
        setPhotosMap((prev) => ({ ...prev, [storageId]: next }));
      },
    });
  };

  const triggerPrint = (target: string | 'ALL') => {
    setPrintTarget(target);
    window.setTimeout(() => {
      window.print();
    }, 90);
  };

  const itemsToPrint = useMemo(() => {
    if (printTarget === null || printTarget === 'ALL') return filtered;
    return entries.filter((e) => e.id === printTarget);
  }, [printTarget, filtered, entries]);

  const withPhotoCount = entries.filter((e) => e.photos.length > 0).length;

  return (
    <div className="space-y-5">
      {/* Screen Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">
            Sinkron Otomatis dengan Kwitansi Dana BOS · Tempel (Ctrl+V), Tarik &amp; Lepas, atau Cetak {getPaperLabel(printSettings)}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Dokumentasi Kwitansi Dana BOS
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
            compact
          />
          {deletableFiltered.length > 0 && (
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() => {
                if (onBulkDeleteKwitansi) {
                  confirmBulkDeleteDocs(
                    selectedEntries.length > 0 ? selectedEntries : deletableFiltered,
                    selectedEntries.length > 0
                      ? `Menghapus ${selectedEntries.length} dokumentasi kwitansi yang dicentang.`
                      : `Menghapus seluruh ${deletableFiltered.length} dokumentasi kwitansi yang sedang tampil.`,
                  );
                } else {
                  confirmBulkDeletePhotosOnly(
                    selectedWithPhotos.length > 0 ? selectedWithPhotos : filteredWithPhotos,
                    selectedWithPhotos.length > 0
                      ? `Menghapus foto dari ${selectedWithPhotos.length} dokumentasi yang dicentang.`
                      : `Menghapus seluruh foto dari ${filteredWithPhotos.length} dokumentasi yang sedang tampil.`,
                  );
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {selectedEntries.length > 0 ? `Hapus (${selectedEntries.length})` : 'Hapus Massal'}
            </button>
          )}
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => triggerPrint('ALL')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Semua {printSettings.paperSize} ({filtered.length})
          </button>
        </div>
      </div>

      {/* Filters & Info */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3 flex-1">
          {deletableFiltered.length > 0 && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAll}
                className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
              />
              Pilih Semua
            </label>
          )}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor kwitansi, kode kegiatan, uraian, atau penerima..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30 focus:border-emerald-700"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-slate-500">
            {withPhotoCount} dari {entries.length} kwitansi sudah berfoto
          </span>
          {filteredWithPhotos.length > 0 && selectedEntries.length === 0 && (
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() =>
                confirmBulkDeletePhotosOnly(
                  filteredWithPhotos,
                  `Menghapus seluruh foto dari ${filteredWithPhotos.length} kartu dokumentasi yang sedang tampil.`,
                )
              }
              className="text-xs font-medium text-rose-700 hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Kosongkan Foto ({filteredWithPhotos.reduce((s, e) => s + e.photos.length, 0)})
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'Semua'],
                ['has_photo', 'Ada Foto'],
                ['empty', 'Belum Ada Foto'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilterMode(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedEntries.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
          <div className="flex items-center gap-2 text-rose-900">
            <span className="font-semibold">{selectedEntries.length} dokumentasi dipilih</span>
            <span className="text-rose-700 font-sans tabular-nums">
              ({selectedEntries.reduce((s, e) => s + e.photos.length, 0)} foto · Total{' '}
              {formatRupiah(selectedEntries.reduce((s, e) => s + (e.nominal || 0), 0))})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal Pilih
            </button>
            {selectedWithPhotos.length > 0 && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() =>
                  confirmBulkDeletePhotosOnly(
                    selectedWithPhotos,
                    `Menghapus foto dari ${selectedWithPhotos.length} kartu dokumentasi yang dicentang.`,
                  )
                }
                className="px-3 py-1.5 font-medium text-rose-800 bg-white border border-rose-300 rounded-lg hover:bg-rose-100 cursor-pointer disabled:opacity-60"
              >
                Hapus Foto Saja ({selectedWithPhotos.reduce((s, e) => s + e.photos.length, 0)})
              </button>
            )}
            {onBulkDeleteKwitansi && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() =>
                  confirmBulkDeleteDocs(
                    selectedEntries,
                    `Menghapus ${selectedEntries.length} Dokumentasi Kwitansi Dana BOS yang telah dicentang.`,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Terpilih ({selectedEntries.length})
              </button>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between no-print">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Cards Grid (Screen) */}
      <div className="no-print">
        {!loaded ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Memuat arsip foto dokumentasi...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center">
            <Camera className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">
              {entries.length === 0
                ? 'Belum ada Kwitansi Dana BOS untuk didokumentasikan'
                : 'Tidak ada kwitansi sesuai pencarian/filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Setiap data pada menu <strong>Kwitansi BOS</strong> akan otomatis sinkron dan mendapatkan lembar bingkai foto dokumentasi di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filtered.map((item) => {
              const isSelected = activeKwitansiId === item.id;
              const isDragOver = dragOverId === item.id;
              const isBusy = uploadingId === item.id;
              const locked =
                Boolean(onBulkDeleteKwitansi) &&
                item.kwitansi.status === 'terverifikasi' &&
                userRole !== 'admin';
              const isChecked = !locked && selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  tabIndex={0}
                  onClick={() => setActiveKwitansiId(item.id)}
                  onFocus={() => setActiveKwitansiId(item.id)}
                  className={`bg-white rounded-xl border transition-all p-5 flex flex-col gap-3 outline-none ${
                    isChecked
                      ? 'border-rose-400 ring-2 ring-rose-500/15 bg-rose-50/20'
                      : isSelected
                        ? 'border-emerald-600 ring-2 ring-emerald-700/15'
                        : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Required Metadata Header directly ABOVE the photo borderline */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 text-sm text-slate-900">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={locked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Pilih dokumentasi ${item.nomorKwitansi}`}
                          title={locked ? 'Kwitansi terverifikasi tidak dapat dihapus' : `Pilih ${item.nomorKwitansi}`}
                          className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                        <p className="text-base font-bold text-slate-900">Dokumentasi</p>
                      </div>
                      <table className="text-xs sm:text-[13px] text-slate-800 mt-1">
                        <tbody>
                          <tr>
                            <td className="pr-2 font-semibold whitespace-nowrap">Nomor Kwitansi</td>
                            <td className="pr-1.5">:</td>
                            <td className="font-mono font-semibold text-slate-900">
                              {item.nomorKwitansi}
                            </td>
                          </tr>
                          <tr>
                            <td className="pr-2 font-semibold whitespace-nowrap">Tanggal</td>
                            <td className="pr-1.5">:</td>
                            <td>{formatTanggalIndo(item.tanggal, settings.formatTanggal)}</td>
                          </tr>
                          <tr>
                            <td className="pr-2 font-semibold whitespace-nowrap">Kode</td>
                            <td className="pr-1.5">:</td>
                            <td className="font-mono">{item.kode}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerPrint(item.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Cetak {printSettings.paperSize}
                      </button>
                      <span className="text-[11px] font-sans tabular-nums text-slate-500 text-right">
                        {item.penerima} · {formatRupiah(item.nominal)}
                      </span>
                    </div>
                  </div>

                  {/* Borderline Photo Frame */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverId(item.id);
                    }}
                    onDragLeave={() => setDragOverId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverId(null);
                      const files = Array.from(e.dataTransfer.files || []);
                      void addFilesToKwitansi(item.id, files);
                    }}
                    className={`border-2 border-dashed rounded-lg p-3 min-h-[240px] flex flex-col justify-center transition-colors ${
                      isDragOver
                        ? 'border-emerald-700 bg-emerald-50/70'
                        : 'border-slate-500 bg-slate-50/40'
                    }`}
                  >
                    <input
                      ref={(el) => {
                        fileInputsRef.current[item.id] = el;
                      }}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        void addFilesToKwitansi(item.id, files);
                        e.target.value = '';
                      }}
                    />

                    {item.photos.length === 0 ? (
                      <div className="flex flex-col items-center justify-center text-center py-8 px-4">
                        <ImagePlus className="w-9 h-9 text-slate-400 mb-2" />
                        <p className="text-xs font-semibold text-slate-700">
                          {isBusy ? 'Memproses foto...' : 'Tempat Menempel / Upload Foto Dokumentasi'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Klik tombol di bawah, seret gambar ke kotak ini, atau klik kartu lalu tekan{' '}
                          <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono">
                            Ctrl+V
                          </kbd>
                        </p>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            fileInputsRef.current[item.id]?.click();
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          Pilih Foto
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div
                          className={`grid gap-2.5 ${
                            item.photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                          }`}
                        >
                          {item.photos.map((photo) => (
                            <div
                              key={photo.id}
                              className="relative group rounded-md overflow-hidden border border-slate-300 bg-white"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={`Dokumentasi ${item.nomorKwitansi}`}
                                className="w-full h-48 object-contain bg-white"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemovePhoto(item.id, photo);
                                }}
                                className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-rose-600/90 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-rose-700 cursor-pointer"
                                title="Hapus foto"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        {item.photos.length < MAX_PHOTOS_PER_KWITANSI && (
                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                            <span>
                              {item.photos.length}/{MAX_PHOTOS_PER_KWITANSI} foto · tekan Ctrl+V untuk menempel lagi
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                fileInputsRef.current[item.id]?.click();
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              Tambah Foto
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Print-Only Sheets — strictly 1 dokumentasi per sheet (A4/F4, Portrait/Landscape, Arial font, KopSurat with logo) */}
      <div className="print-only print-sheet font-print-arial text-slate-900">
        {itemsToPrint.map((item, idx) => {
          const isLandscape = printSettings.orientation === 'landscape';
          const isF4 = printSettings.paperSize === 'F4';
          const frameMinHeight = isLandscape ? (isF4 ? '125mm' : '118mm') : isF4 ? '210mm' : '185mm';
          const singleImgMaxHeight = isLandscape ? (isF4 ? '115mm' : '108mm') : isF4 ? '195mm' : '172mm';
          const gridImgMaxHeight = isLandscape ? (isF4 ? '54mm' : '50mm') : isF4 ? '92mm' : '82mm';
          return (
            <div
              key={item.id}
              className="print-break-inside-avoid"
              style={
                idx > 0
                  ? { pageBreakBefore: 'always', breakBefore: 'page' }
                  : undefined
              }
            >
              <KopSurat settings={settings} forceLogo={true} />

              <div className="mt-4 mb-3">
                <p className="text-sm font-bold uppercase tracking-wide">Dokumentasi</p>
                <table className="table-borderless text-xs mt-1.5 leading-snug">
                  <tbody>
                    <tr>
                      <td className="pr-2 font-semibold w-32">Nomor Kwitansi</td>
                      <td className="pr-1.5">:</td>
                      <td className="font-semibold">{item.nomorKwitansi}</td>
                    </tr>
                    <tr>
                      <td className="pr-2 font-semibold">Tanggal</td>
                      <td className="pr-1.5">:</td>
                      <td>{formatTanggalIndo(item.tanggal, settings.formatTanggal)}</td>
                    </tr>
                    <tr>
                      <td className="pr-2 font-semibold">Kode</td>
                      <td className="pr-1.5">:</td>
                      <td>{item.kode}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Clean printable borderline frame (strictly 1 dokumentasi filling 1 sheet) */}
              <div
                className="border-2 border-dashed border-slate-800 p-4 flex items-center justify-center bg-white"
                style={{ minHeight: frameMinHeight }}
              >
                {item.photos.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    (Tempelkan foto bukti dokumentasi / barang / kegiatan di dalam kotak ini)
                  </p>
                ) : (
                  <div
                    className={`w-full grid gap-3 ${
                      item.photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {item.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="border border-slate-400 flex items-center justify-center bg-white p-1.5"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={`Dokumentasi ${item.nomorKwitansi}`}
                          className="max-w-full object-contain"
                          style={{
                            maxHeight: item.photos.length === 1 ? singleImgMaxHeight : gridImgMaxHeight,
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle Storage Note */}
      <p className="text-[11px] text-slate-500 no-print">
        Catatan: Foto dokumentasi tersimpan di penyimpanan lokal peramban ini agar beresolusi tajam saat dicetak. Bingkai kosong tetap tercetak rapi di kertas {printSettings.paperSize} ({printSettings.orientation === 'landscape' ? 'Landscape' : 'Portrait'}) apabila foto ingin ditempel secara manual.
      </p>
    </div>
  );
}
