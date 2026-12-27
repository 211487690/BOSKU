import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  detectProhibitedKeyword,
  KOMPONEN_BOS_LIST,
  type ErkamItem,
  type KwitansiItem,
  type KwitansiStatus,
  type MadrasahSettings,
  type NotaItem,
  type PaymentMethod,
  type PenerimaItem,
  type TaxCategory,
  type UserRole,
} from '../types/bos';
import { formatRupiah, formatTanggalIndo, getTahapDisplay, safeNumber, terbilangRupiah, todayIso } from '../lib/format';
import { calculateBosTax, TAX_CATEGORY_LABELS } from '../lib/tax';
import { exportExcelWorkbook, exportKwitansiPdf, exportSingleKwitansiPdf } from '../lib/exports';
import { getPaperLabel, usePrintSettings } from '../lib/printSettings';
import { KopSurat } from './KopSurat';
import { PaperSettingsControl } from './PaperSettingsControl';
import type { ConfirmCardOptions } from './ConfirmCard';

const BULAN_LIST = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function getMonthIndexFromIso(iso: string): number {
  const m = parseInt((iso || '').slice(5, 7), 10);
  return m >= 1 && m <= 12 ? m - 1 : 0;
}

function setMonthOnIso(iso: string, monthIndex: number, fallbackYear: string): string {
  const year = /^\d{4}/.test(iso) ? iso.slice(0, 4) : fallbackYear;
  const dayRaw = /^\d{4}-\d{2}-(\d{2})/.exec(iso)?.[1] || '12';
  const maxDay = new Date(Number(year), monthIndex + 1, 0).getDate();
  const safeDay = String(Math.min(Number(dayRaw) || 12, maxDay)).padStart(2, '0');
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${safeDay}`;
}

function stripMonthSuffix(uraian: string): string {
  return uraian
    .replace(/\s*[—–-]\s*Bulan\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)(?:\s+\d{4})?\s*$/i, '')
    .trim();
}

function applyMonthSuffix(baseUraian: string, monthIndex: number, year: string): string {
  const clean = stripMonthSuffix(baseUraian);
  if (!clean) return '';
  return `${clean} — Bulan ${BULAN_LIST[monthIndex]} ${year}`.slice(0, 360);
}

interface KwitansiViewProps {
  items: KwitansiItem[];
  erkamList: ErkamItem[];
  notaList?: NotaItem[];
  penerimaList?: PenerimaItem[];
  settings: MadrasahSettings;
  userRole: UserRole;
  userName: string;
  prefillErkam: ErkamItem | null;
  onClearPrefill: () => void;
  prefillPenerima?: PenerimaItem | null;
  onClearPrefillPenerima?: () => void;
  onQuickSavePenerima?: (data: Omit<PenerimaItem, 'id' | 'createdAt'>) => void;
  onOpenPenerima?: () => void;
  onCreate: (data: Omit<KwitansiItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, syncBku: boolean) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<KwitansiItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (item: KwitansiItem) => Promise<void>;
  onBulkDelete?: (items: KwitansiItem[]) => Promise<void>;
  onVerify: (item: KwitansiItem) => Promise<void>;
  missingKwitansiCount?: number;
  onGenerateMissingKwitansi?: () => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

export function KwitansiView({
  items,
  erkamList,
  notaList = [],
  penerimaList = [],
  settings,
  userRole,
  userName,
  prefillErkam,
  onClearPrefill,
  prefillPenerima = null,
  onClearPrefillPenerima,
  onQuickSavePenerima,
  onOpenPenerima,
  onCreate,
  onUpdate,
  onDelete,
  onBulkDelete,
  onVerify,
  missingKwitansiCount = 0,
  onGenerateMissingKwitansi,
  onRequestConfirm,
}: KwitansiViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | KwitansiStatus>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<KwitansiItem | null>(null);
  const [previewItem, setPreviewItem] = useState<KwitansiItem | null>(null);
  const [hasNpwp, setHasNpwp] = useState(true);
  const [syncBku, setSyncBku] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedNotaId, setSelectedNotaId] = useState('');
  const [qtyNota, setQtyNota] = useState(1);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getMonthIndexFromIso(todayIso()));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [form, setForm] = useState({
    nomorKwitansi: `${settings.nomorAwalKwitansi}001`,
    tanggal: todayIso(),
    kodeKegiatan: '03.02.01',
    erkamId: '',
    komponenBos: KOMPONEN_BOS_LIST[2],
    uraian: '',
    diterimaDari: `Bendahara BOS ${settings.namaMadrasah}`,
    dibayarKepada: '',
    npwpToko: '',
    alamatToko: '',
    kategoriPajak: 'barang_ppn_only' as TaxCategory,
    jumlahBruto: 0,
    manualPpn: 0,
    manualPph21: 0,
    manualPph22: 0,
    manualPph23: 0,
    manualPph4Ayat2: 0,
    metodeBayar: 'transfer' as PaymentMethod,
    sumberDana: `BOS ${getTahapDisplay(settings.tahapBos)}`,
    status: 'lunas' as KwitansiStatus,
  });

  useEffect(() => {
    if (!prefillErkam) return;
    const sisa = Math.max(0, prefillErkam.jumlahAnggaran - prefillErkam.realisasiJumlah);
    const defaultDate = settings.tahapBos === 'Tahap II'
      ? `${settings.tahunAnggaran}-07-12`
      : `${settings.tahunAnggaran}-01-12`;
    const mIdx = getMonthIndexFromIso(defaultDate);
    // Wajib per bulan / per nota: default 1 bulan (atau 1 satuan harga), jangan langsung 6 bulan
    const unitHarga = prefillErkam.hargaSatuan > 0
      ? Math.round(prefillErkam.hargaSatuan)
      : prefillErkam.volume > 1
        ? Math.round(prefillErkam.jumlahAnggaran / prefillErkam.volume)
        : prefillErkam.jumlahAnggaran;
    const nominalPerNota = prefillErkam.volume > 1
      ? Math.min(sisa > 0 ? sisa : unitHarga, unitHarga)
      : (sisa > 0 ? sisa : prefillErkam.jumlahAnggaran);
    const nextNum = String(items.length + 1).padStart(3, '0');
    setEditing(null);
    setSelectedNotaId('');
    setQtyNota(1);
    setSelectedMonth(mIdx);
    setForm({
      nomorKwitansi: `${settings.nomorAwalKwitansi}${nextNum}`,
      tanggal: defaultDate,
      kodeKegiatan: prefillErkam.kodeKegiatan,
      erkamId: prefillErkam.id,
      komponenBos: prefillErkam.komponenBos,
      uraian: prefillErkam.volume > 1
        ? applyMonthSuffix(prefillErkam.uraianKegiatan, mIdx, settings.tahunAnggaran)
        : prefillErkam.uraianKegiatan,
      diterimaDari: `Bendahara BOS ${settings.namaMadrasah}`,
      dibayarKepada: '',
      npwpToko: '',
      alamatToko: '',
      kategoriPajak: nominalPerNota > 2_000_000 ? 'barang_ppn_only' : 'non_pajak',
      jumlahBruto: nominalPerNota,
      manualPpn: 0,
      manualPph21: 0,
      manualPph22: 0,
      manualPph23: 0,
      manualPph4Ayat2: 0,
      metodeBayar: 'transfer',
      sumberDana: prefillErkam.sumberDana || `BOS ${getTahapDisplay(settings.tahapBos)}`,
      status: 'lunas',
    });
    setSyncBku(true);
    setShowForm(true);
    onClearPrefill();
  }, [prefillErkam, items.length, settings, onClearPrefill]);

  useEffect(() => {
    if (!prefillPenerima) return;
    const nextNum = String(items.length + 1).padStart(3, '0');
    const defaultDate = settings.tahapBos === 'Tahap II'
      ? `${settings.tahunAnggaran}-07-12`
      : todayIso();
    setEditing(null);
    setSelectedNotaId('');
    setQtyNota(1);
    setSelectedMonth(getMonthIndexFromIso(defaultDate));
    setForm({
      nomorKwitansi: `${settings.nomorAwalKwitansi}${nextNum}`,
      tanggal: defaultDate,
      kodeKegiatan: '03.02.01',
      erkamId: '',
      komponenBos: KOMPONEN_BOS_LIST[2],
      uraian: '',
      diterimaDari: `Bendahara BOS ${settings.namaMadrasah}`,
      dibayarKepada: prefillPenerima.nama,
      npwpToko: prefillPenerima.npwp || '',
      alamatToko: prefillPenerima.alamat || '',
      kategoriPajak: 'non_pajak',
      jumlahBruto: 0,
      manualPpn: 0,
      manualPph21: 0,
      manualPph22: 0,
      manualPph23: 0,
      manualPph4Ayat2: 0,
      metodeBayar: 'tunai',
      sumberDana: `BOS ${getTahapDisplay(settings.tahapBos)}`,
      status: 'lunas',
    });
    setHasNpwp(Boolean(prefillPenerima.npwp));
    setSyncBku(true);
    setShowForm(true);
    onClearPrefillPenerima?.();
  }, [prefillPenerima, items.length, settings, onClearPrefillPenerima]);

  const taxPreview = useMemo(
    () =>
      calculateBosTax(form.jumlahBruto, form.kategoriPajak, settings, hasNpwp, {
        ppn: form.manualPpn,
        pph21: form.manualPph21,
        pph22: form.manualPph22,
        pph23: form.manualPph23,
        pph4Ayat2: form.manualPph4Ayat2,
      }),
    [form, settings, hasNpwp],
  );

  const selectedErkam = useMemo(
    () => erkamList.find((e) => e.id === form.erkamId) || null,
    [erkamList, form.erkamId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((k) => {
        if (statusFilter !== 'all' && k.status !== statusFilter) return false;
        if (monthFilter !== 'all') {
          const m = getMonthIndexFromIso(k.tanggal);
          if (String(m) !== monthFilter) return false;
        }
        if (!q) return true;
        return (
          k.nomorKwitansi.toLowerCase().includes(q) ||
          k.uraian.toLowerCase().includes(q) ||
          k.dibayarKepada.toLowerCase().includes(q) ||
          k.kodeKegiatan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [items, search, statusFilter, monthFilter]);

  const deletableFiltered = useMemo(
    () => filtered.filter((k) => userRole === 'admin' || k.status !== 'terverifikasi'),
    [filtered, userRole],
  );

  const selectedItems = useMemo(
    () => deletableFiltered.filter((k) => selectedIds.has(k.id)),
    [deletableFiltered, selectedIds],
  );

  const allFilteredSelected =
    deletableFiltered.length > 0 && deletableFiltered.every((k) => selectedIds.has(k.id));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        deletableFiltered.forEach((k) => next.delete(k.id));
      } else {
        deletableFiltered.forEach((k) => next.add(k.id));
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

  const confirmBulkDelete = (targets: KwitansiItem[], label: string) => {
    if (!onBulkDelete || targets.length === 0) return;
    const totalRp = targets.reduce((s, k) => s + (k.jumlahBruto || 0), 0);
    onRequestConfirm({
      title: `Hapus Massal ${targets.length} Kwitansi BOS?`,
      message: `${label} Seluruh Kwitansi Dana BOS dan arsip foto pada menu Dokumentasi Kwitansi Dana BOS terkait akan dihapus permanen tanpa sisa.`,
      detail: `${targets.length} kwitansi · Total nilai ${formatRupiah(totalRp)}`,
      confirmLabel: 'Ya, Hapus Semuanya',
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
    const nextNum = String(items.length + 1).padStart(3, '0');
    const defaultDate = settings.tahapBos === 'Tahap II'
      ? `${settings.tahunAnggaran}-07-12`
      : todayIso();
    setEditing(null);
    setSelectedNotaId('');
    setQtyNota(1);
    setSelectedMonth(getMonthIndexFromIso(defaultDate));
    setForm({
      nomorKwitansi: `${settings.nomorAwalKwitansi}${nextNum}`,
      tanggal: defaultDate,
      kodeKegiatan: '03.02.01',
      erkamId: '',
      komponenBos: KOMPONEN_BOS_LIST[2],
      uraian: '',
      diterimaDari: `Bendahara BOS ${settings.namaMadrasah}`,
      dibayarKepada: '',
      npwpToko: '',
      alamatToko: '',
      kategoriPajak: 'non_pajak',
      jumlahBruto: 0,
      manualPpn: 0,
      manualPph21: 0,
      manualPph22: 0,
      manualPph23: 0,
      manualPph4Ayat2: 0,
      metodeBayar: 'tunai',
      sumberDana: `BOS ${getTahapDisplay(settings.tahapBos)}`,
      status: 'lunas',
    });
    setSyncBku(true);
    setShowForm(true);
  };

  const openEdit = (k: KwitansiItem) => {
    setEditing(k);
    setSelectedNotaId('');
    setQtyNota(1);
    setSelectedMonth(getMonthIndexFromIso(k.tanggal));
    setForm({
      nomorKwitansi: k.nomorKwitansi,
      tanggal: k.tanggal,
      kodeKegiatan: k.kodeKegiatan,
      erkamId: k.erkamId || '',
      komponenBos: k.komponenBos,
      uraian: k.uraian,
      diterimaDari: k.diterimaDari || `Bendahara BOS ${settings.namaMadrasah}`,
      dibayarKepada: k.dibayarKepada,
      npwpToko: k.npwpToko || '',
      alamatToko: k.alamatToko || '',
      kategoriPajak: k.kategoriPajak,
      jumlahBruto: k.jumlahBruto,
      manualPpn: k.ppn,
      manualPph21: k.pph21,
      manualPph22: k.pph22,
      manualPph23: k.pph23,
      manualPph4Ayat2: k.pph4Ayat2,
      metodeBayar: k.metodeBayar,
      sumberDana: k.sumberDana || `BOS ${getTahapDisplay(settings.tahapBos)}`,
      status: k.status,
    });
    setHasNpwp(Boolean(k.npwpToko));
    setSyncBku(false);
    setShowForm(true);
  };

  const handleSelectErkam = (erkamId: string) => {
    const chosen = erkamList.find((e) => e.id === erkamId);
    if (!chosen) {
      setForm((prev) => ({ ...prev, erkamId: '' }));
      setQtyNota(1);
      return;
    }
    const sisa = Math.max(0, chosen.jumlahAnggaran - chosen.realisasiJumlah);
    // Wajib per bulan / per nota: default 1 bulan (harga satuan), tidak langsung 6 bulan sekaligus
    const unitHarga = chosen.hargaSatuan > 0
      ? Math.round(chosen.hargaSatuan)
      : chosen.volume > 1
        ? Math.round(chosen.jumlahAnggaran / chosen.volume)
        : chosen.jumlahAnggaran;
    const nominalPerNota = chosen.volume > 1
      ? Math.min(sisa > 0 ? sisa : unitHarga, unitHarga)
      : (sisa > 0 ? sisa : chosen.jumlahAnggaran);

    setQtyNota(1);
    setForm((prev) => ({
      ...prev,
      erkamId: chosen.id,
      kodeKegiatan: chosen.kodeKegiatan,
      komponenBos: chosen.komponenBos,
      uraian: chosen.volume > 1
        ? applyMonthSuffix(chosen.uraianKegiatan, selectedMonth, settings.tahunAnggaran)
        : chosen.uraianKegiatan,
      jumlahBruto: nominalPerNota,
      kategoriPajak: nominalPerNota > 2_000_000 ? 'barang_ppn_only' : prev.kategoriPajak,
      sumberDana: chosen.sumberDana || prev.sumberDana,
    }));
  };

  const handleSelectMonth = (monthIdx: number) => {
    setSelectedMonth(monthIdx);
    const nextDate = setMonthOnIso(form.tanggal, monthIdx, settings.tahunAnggaran);
    setForm((prev) => ({
      ...prev,
      tanggal: nextDate,
      uraian: prev.uraian
        ? applyMonthSuffix(prev.uraian, monthIdx, settings.tahunAnggaran)
        : prev.uraian,
    }));
  };

  const handleChangeQtyNota = (nextQtyRaw: number) => {
    const qty = Math.max(1, Math.round(nextQtyRaw || 1));
    setQtyNota(qty);
    if (!selectedErkam) return;
    const unitHarga = selectedErkam.hargaSatuan > 0
      ? Math.round(selectedErkam.hargaSatuan)
      : selectedErkam.volume > 0
        ? Math.round(selectedErkam.jumlahAnggaran / selectedErkam.volume)
        : selectedErkam.jumlahAnggaran;
    const sisa = Math.max(0, selectedErkam.jumlahAnggaran - selectedErkam.realisasiJumlah);
    const nextBruto = sisa > 0 ? Math.min(sisa, unitHarga * qty) : unitHarga * qty;
    setForm((prev) => ({
      ...prev,
      jumlahBruto: nextBruto,
      kategoriPajak: nextBruto > 2_000_000 ? 'barang_ppn_only' : prev.kategoriPajak,
    }));
  };

  const handleSelectNota = (notaId: string) => {
    setSelectedNotaId(notaId);
    const nota = notaList.find((n) => n.id === notaId);
    if (!nota) return;
    const mIdx = getMonthIndexFromIso(nota.tanggal);
    const ringkasItems = nota.items.map((it) => it.namaBarang).filter(Boolean).slice(0, 3).join(', ');
    setSelectedMonth(mIdx);
    setForm((prev) => ({
      ...prev,
      tanggal: nota.tanggal,
      dibayarKepada: nota.namaToko,
      alamatToko: nota.alamatToko || prev.alamatToko,
      npwpToko: nota.npwpToko || prev.npwpToko,
      uraian: `Pembayaran Nota ${nota.nomorNota}${ringkasItems ? ` (${ringkasItems})` : ''} — Bulan ${BULAN_LIST[mIdx]} ${settings.tahunAnggaran}`.slice(0, 360),
      jumlahBruto: Math.round(nota.subtotal > 0 ? nota.subtotal : nota.totalAkhir),
      kategoriPajak: nota.subtotal > 2_000_000 ? 'barang_ppn_only' : 'non_pajak',
    }));
    setHasNpwp(Boolean(nota.npwpToko));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.uraian.trim() || !form.dibayarKepada.trim() || form.jumlahBruto <= 0) return;

    const payload: Omit<KwitansiItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      nomorKwitansi: form.nomorKwitansi.trim(),
      tanggal: form.tanggal,
      kodeKegiatan: form.kodeKegiatan.trim(),
      erkamId: form.erkamId,
      komponenBos: form.komponenBos,
      uraian: form.uraian.trim(),
      diterimaDari: form.diterimaDari.trim(),
      dibayarKepada: form.dibayarKepada.trim(),
      npwpToko: form.npwpToko.trim(),
      alamatToko: form.alamatToko.trim(),
      kategoriPajak: form.kategoriPajak,
      jumlahBruto: form.jumlahBruto,
      ppn: taxPreview.ppn,
      pph21: taxPreview.pph21,
      pph22: taxPreview.pph22,
      pph23: taxPreview.pph23,
      pph4Ayat2: taxPreview.pph4Ayat2,
      totalPajak: taxPreview.totalPajak,
      jumlahNetto: taxPreview.jumlahNetto,
      metodeBayar: form.metodeBayar,
      sumberDana: form.sumberDana,
      status: userRole === 'admin' ? form.status : form.status === 'terverifikasi' ? 'lunas' : form.status,
      dibuatOleh: userName,
    };

    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload, syncBku);
      }
      setShowForm(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const exportExcel = () => {
    exportExcelWorkbook(`Kwitansi_BOS_${settings.tahunAnggaran}`, [
      {
        name: 'Kwitansi',
        rows: filtered.map((k, i) => ({
          No: i + 1,
          'No. Kwitansi': k.nomorKwitansi,
          Tanggal: k.tanggal,
          'Kode Kegiatan': k.kodeKegiatan,
          'Komponen BOS': k.komponenBos,
          Uraian: k.uraian,
          'Dibayar Kepada': k.dibayarKepada,
          NPWP: k.npwpToko,
          Bruto: k.jumlahBruto,
          PPN: k.ppn,
          'PPh 21': k.pph21,
          'PPh 22': k.pph22,
          'PPh 23': k.pph23,
          'PPh 4(2)': k.pph4Ayat2,
          'Total Pajak': k.totalPajak,
          Netto: k.jumlahNetto,
          Status: k.status,
        })),
      },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <p className="text-xs text-slate-500">Bukti Pengeluaran · Terbilang Otomatis &amp; Format Cetak Arial</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Kwitansi Dana BOS
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {missingKwitansiCount > 0 && onGenerateMissingKwitansi && (
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: `Buat Kwitansi Otomatis (${missingKwitansiCount} Item)?`,
                  message:
                    'Membuat draft Kwitansi Dana BOS otomatis untuk item e-RKAM yang belum punya kwitansi (skema per bulan / per nota).',
                  confirmLabel: 'Buat Otomatis',
                  variant: 'primary',
                  onConfirm: onGenerateMissingKwitansi,
                })
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Otomatis dari e-RKAM ({missingKwitansiCount})
            </button>
          )}
          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
            compact
          />
          <button
            type="button"
            onClick={() => {
              void exportKwitansiPdf(filtered, settings, printSettings);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>
          {onBulkDelete && deletableFiltered.length > 0 && (
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() =>
                confirmBulkDelete(
                  selectedItems.length > 0 ? selectedItems : deletableFiltered,
                  selectedItems.length > 0
                    ? `Menghapus ${selectedItems.length} kwitansi yang dicentang.`
                    : `Menghapus seluruh ${deletableFiltered.length} kwitansi yang sedang tampil${monthFilter !== 'all' ? ` pada Bulan ${BULAN_LIST[Number(monthFilter)]}` : ''}.`,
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
            Buat Kwitansi
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor kwitansi, penerima, atau uraian..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30 focus:border-emerald-700"
            />
          </div>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter bulan kwitansi"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/30 focus:border-emerald-700 cursor-pointer"
          >
            <option value="all">Semua Bulan</option>
            {BULAN_LIST.map((b, idx) => (
              <option key={b} value={String(idx)}>
                Bulan {b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['all', 'Semua'],
              ['draft', 'Draft'],
              ['lunas', 'Lunas'],
              ['terverifikasi', 'Terverifikasi'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {onBulkDelete && selectedItems.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
          <div className="flex items-center gap-2 text-rose-900">
            <span className="font-semibold">{selectedItems.length} kwitansi dipilih</span>
            <span className="text-rose-700 font-sans tabular-nums">
              (Total: {formatRupiah(selectedItems.reduce((s, k) => s + (k.jumlahBruto || 0), 0))})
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
                  `Menghapus ${selectedItems.length} Kwitansi Dana BOS yang telah dicentang.`,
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
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada data kwitansi yang cocok. Klik <strong>Buat Kwitansi</strong> untuk menerbitkan bukti baru.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  {onBulkDelete && (
                    <th className="w-10 pl-4 pr-2 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        disabled={deletableFiltered.length === 0}
                        onChange={toggleSelectAll}
                        aria-label="Pilih semua kwitansi"
                        className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer disabled:opacity-40"
                      />
                    </th>
                  )}
                  <th className="text-left font-medium px-5 py-3">No. Kwitansi &amp; Uraian</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Tanggal</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Penerima</th>
                  <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Jumlah (Rp)</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="text-right font-medium px-5 py-3 whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((k) => {
                  const locked = k.status === 'terverifikasi' && userRole !== 'admin';
                  const isChecked = !locked && selectedIds.has(k.id);
                  return (
                    <tr
                      key={k.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {onBulkDelete && (
                        <td className="w-10 pl-4 pr-2 py-3.5 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={locked}
                            onChange={() => toggleSelectOne(k.id)}
                            aria-label={`Pilih kwitansi ${k.nomorKwitansi}`}
                            title={locked ? 'Kwitansi terverifikasi tidak dapat dihapus' : `Pilih ${k.nomorKwitansi}`}
                            className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </td>
                      )}
                      <td className="px-5 py-3.5 max-w-sm">
                        <p className="font-medium text-slate-900 line-clamp-1">{k.uraian}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {k.nomorKwitansi} · {k.kodeKegiatan}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        <p>{formatTanggalIndo(k.tanggal, 'id-short')}</p>
                        <p className="text-[11px] font-medium text-emerald-800 mt-0.5">
                          {BULAN_LIST[getMonthIndexFromIso(k.tanggal)]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {k.dibayarKepada}
                      </td>
                      <td className="px-4 py-3.5 text-right font-sans tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatRupiah(k.jumlahBruto)}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            k.status === 'terverifikasi'
                              ? 'text-emerald-700 font-semibold'
                              : k.status === 'lunas'
                                ? 'text-slate-800 font-medium'
                                : 'text-amber-700 font-medium'
                          }
                        >
                          {k.status === 'terverifikasi' ? 'Terverifikasi' : k.status === 'lunas' ? 'Lunas' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(k)}
                            title="Pratinjau & Cetak Kwitansi"
                            className="p-1.5 text-emerald-800 hover:bg-emerald-50 rounded-md cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {userRole === 'admin' && k.status !== 'terverifikasi' && (
                            <button
                              type="button"
                              onClick={() =>
                                onRequestConfirm({
                                  title: 'Verifikasi Kwitansi?',
                                  message: 'Setelah diverifikasi, akun Madrasah tidak dapat mengubah atau menghapus kwitansi ini.',
                                  detail: `${k.nomorKwitansi} — ${formatRupiah(k.jumlahBruto)}`,
                                  confirmLabel: 'Verifikasi & Kunci',
                                  variant: 'primary',
                                  onConfirm: () => onVerify(k),
                                })
                              }
                              title="Verifikasi (Admin)"
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!locked && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(k)}
                                aria-label="Edit kwitansi"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestConfirm({
                                    title: 'Hapus Kwitansi?',
                                    message: 'Kwitansi yang dihapus tidak dapat dipulihkan. Pastikan catatan BKU terkait juga diperiksa.',
                                    detail: `${k.nomorKwitansi} — ${k.uraian} (${formatRupiah(k.jumlahBruto)})`,
                                    confirmLabel: 'Ya, Hapus',
                                    variant: 'danger',
                                    onConfirm: () => onDelete(k),
                                  })
                                }
                                aria-label="Hapus kwitansi"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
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

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-card-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Kwitansi BOS' : 'Buat Kwitansi Pengeluaran BOS'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ambil Referensi dari ERKAM (Opsional)
                  </label>
                  <select
                    value={form.erkamId}
                    onChange={(e) => handleSelectErkam(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    <option value="">-- Pilih item ERKAM atau isi manual --</option>
                    {erkamList.map((e) => (
                      <option key={e.id} value={e.id}>
                        [{e.kodeKegiatan}] {e.uraianKegiatan} ({e.volume} {e.satuan} × {formatRupiah(e.hargaSatuan)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Atau Ambil dari Nota Penjualan (Per Nota)
                  </label>
                  <select
                    value={selectedNotaId}
                    onChange={(e) => handleSelectNota(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    <option value="">-- Pilih nota penjualan (opsional) --</option>
                    {notaList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.nomorNota} · {n.namaToko} ({formatRupiah(n.subtotal || n.totalAkhir)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Skema Kwitansi Per Bulan / Per Nota */}
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-emerald-950">
                    Skema Kwitansi Per Bulan / Per Nota
                  </p>
                  {selectedErkam && (
                    <span className="text-[11px] font-medium text-emerald-800">
                      Pagu {selectedErkam.volume} {selectedErkam.satuan} × {formatRupiah(selectedErkam.hargaSatuan)} · Sisa {formatRupiah(Math.max(0, selectedErkam.jumlahAnggaran - selectedErkam.realisasiJumlah))}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-emerald-900 mb-1">
                      Bulan Kwitansi (1 Nota = 1 Bulan)
                    </label>
                    <select
                      value={selectedMonth}
                      onChange={(e) => handleSelectMonth(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white text-xs font-medium text-slate-900"
                    >
                      {BULAN_LIST.map((b, idx) => (
                        <option key={b} value={idx}>
                          {b} {settings.tahunAnggaran}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedErkam && selectedErkam.volume > 1 && (
                    <div>
                      <label className="block text-[11px] font-medium text-emerald-900 mb-1">
                        Jumlah {selectedErkam.satuan} pada Nota Ini (Default 1)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, selectedErkam.volume)}
                        value={qtyNota}
                        onChange={(e) => handleChangeQtyNota(safeNumber(e.target.value))}
                        className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white font-mono tabular-nums font-semibold text-xs"
                      />
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-emerald-900/80">
                  Nominal otomatis diisi untuk <strong>1 bulan / 1 nota</strong> saja (tidak langsung digabung 6 bulan). Terbitkan kwitansi terpisah untuk setiap bulan berikutnya.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Kwitansi *</label>
                <input
                  required
                  maxLength={80}
                  value={form.nomorKwitansi}
                  onChange={(e) => setForm({ ...form, nomorKwitansi: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Transaksi *</label>
                <input
                  required
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => {
                    setForm({ ...form, tanggal: e.target.value });
                    setSelectedMonth(getMonthIndexFromIso(e.target.value));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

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
                <label className="block text-xs font-medium text-slate-700 mb-1">Metode Pembayaran</label>
                <select
                  value={form.metodeBayar}
                  onChange={(e) => setForm({ ...form, metodeBayar: e.target.value as PaymentMethod })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="giro">Bilyet Giro</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Komponen BOS</label>
                <select
                  value={form.komponenBos}
                  onChange={(e) => setForm({ ...form, komponenBos: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  {KOMPONEN_BOS_LIST.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Untuk Pembayaran / Uraian *</label>
                <textarea
                  required
                  rows={2}
                  maxLength={360}
                  value={form.uraian}
                  onChange={(e) => setForm({ ...form, uraian: e.target.value })}
                  placeholder="Contoh: Pembelian ATK & Kertas HVS Semester Ganjil"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Pengaturan Penerima Kwitansi
                  </span>
                  <div className="flex items-center gap-2">
                    {onQuickSavePenerima && form.dibayarKepada.trim() && form.dibayarKepada.trim().toLowerCase() !== 'penerima (lengkapi)' && !penerimaList.some((p) => p.nama.trim().toLowerCase() === form.dibayarKepada.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickSavePenerima({
                            nama: form.dibayarKepada.trim(),
                            kategori: 'toko',
                            alamat: form.alamatToko.trim(),
                            npwp: form.npwpToko.trim(),
                            telepon: '',
                            catatan: 'Disimpan cepat dari Kwitansi',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Simpan ke Daftar
                      </button>
                    )}
                    {onOpenPenerima && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowForm(false);
                          onOpenPenerima();
                        }}
                        className="text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
                      >
                        Kelola Penerima
                      </button>
                    )}
                  </div>
                </div>

                {penerimaList.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Pilih Cepat dari Daftar Penerima Tersimpan
                    </label>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const found = penerimaList.find((p) => p.id === e.target.value);
                        if (!found) return;
                        setForm((prev) => ({
                          ...prev,
                          dibayarKepada: found.nama,
                          npwpToko: found.npwp || '',
                          alamatToko: found.alamat || prev.alamatToko,
                        }));
                        setHasNpwp(Boolean(found.npwp));
                        e.target.value = '';
                      }}
                      className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white text-xs font-medium text-slate-800"
                    >
                      <option value="">-- Klik untuk pilih cepat penerima ({penerimaList.length} tersimpan) --</option>
                      {penerimaList
                        .slice()
                        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama}{p.alamat ? ` — ${p.alamat}` : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Dibayarkan Kepada (Toko/Penerima) *</label>
                  <input
                    required
                    maxLength={160}
                    list="penerima-datalist"
                    value={form.dibayarKepada}
                    onChange={(e) => {
                      const val = e.target.value;
                      const match = penerimaList.find((p) => p.nama.toLowerCase() === val.trim().toLowerCase());
                      if (match) {
                        setForm((prev) => ({
                          ...prev,
                          dibayarKepada: val,
                          npwpToko: match.npwp || prev.npwpToko,
                          alamatToko: match.alamat || prev.alamatToko,
                        }));
                        setHasNpwp(Boolean(match.npwp));
                      } else {
                        setForm((prev) => ({ ...prev, dibayarKepada: val }));
                      }
                    }}
                    placeholder="Ketik atau pilih penerima..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  />
                  {penerimaList.length > 0 && (
                    <datalist id="penerima-datalist">
                      {penerimaList.map((p) => (
                        <option key={p.id} value={p.nama} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NPWP Penyedia (Opsional)</label>
                  <input
                    maxLength={40}
                    value={form.npwpToko}
                    onChange={(e) => setForm({ ...form, npwpToko: e.target.value })}
                    placeholder="00.000.000.0-000.000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah Bruto (Rp) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={form.jumlahBruto}
                  onChange={(e) => setForm({ ...form, jumlahBruto: safeNumber(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-sans tabular-nums font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pajak Internal BOS K-3 <span className="text-slate-400 font-normal">(tidak dicetak di kwitansi)</span>
                </label>
                <select
                  value={form.kategoriPajak}
                  onChange={(e) => setForm({ ...form, kategoriPajak: e.target.value as TaxCategory })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  {Object.entries(TAX_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              {/* Juknis 2067/2025 Real-time Compliance Alerts */}
              {(() => {
                const prohibited = detectProhibitedKeyword(form.uraian);
                return (
                  <>
                    {prohibited && (
                      <div className="sm:col-span-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
                        <strong>Peringatan Larangan Juknis 2067/2025:</strong> Terdeteksi kata kunci &ldquo;{prohibited}&rdquo; yang termasuk pos larangan penggunaan dana BOP/BOS (BAB IV.C). Pastikan belanja ini tidak melanggar aturan sebelum diterbitkan.
                      </div>
                    )}
                    {form.jumlahBruto > 10_000_000 && (
                      <div className="sm:col-span-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <strong>Wajib Spesifikasi Teknis (BAB V.B.1):</strong> Pengadaan di atas Rp10.000.000 wajib disertai penetapan Spesifikasi Teknis dan Berita Acara Serah Terima (BAST).
                      </div>
                    )}
                  </>
                );
              })()}

              {(form.kategoriPajak === 'barang_ppn_only' ||
                form.kategoriPajak === 'barang_ppn_pph22' ||
                form.kategoriPajak === 'jasa_pph23' ||
                form.kategoriPajak === 'honor_pph21_narasumber' ||
                form.kategoriPajak === 'honor_pph21') && (
                <div className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-700">
                  <input
                    id="has-npwp-check"
                    type="checkbox"
                    checked={hasNpwp}
                    onChange={(e) => setHasNpwp(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-800"
                  />
                  <label htmlFor="has-npwp-check">
                    Penyedia/penerima memiliki NPWP (tanpa NPWP: PPh 21 +20%, PPh 23 +100% sesuai BAB VII)
                  </label>
                </div>
              )}

              {form.kategoriPajak === 'manual' && (
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">PPN</label>
                    <input type="number" min={0} value={form.manualPpn} onChange={(e) => setForm({ ...form, manualPpn: safeNumber(e.target.value) })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">PPh 21</label>
                    <input type="number" min={0} value={form.manualPph21} onChange={(e) => setForm({ ...form, manualPph21: safeNumber(e.target.value) })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">PPh 22</label>
                    <input type="number" min={0} value={form.manualPph22} onChange={(e) => setForm({ ...form, manualPph22: safeNumber(e.target.value) })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">PPh 23</label>
                    <input type="number" min={0} value={form.manualPph23} onChange={(e) => setForm({ ...form, manualPph23: safeNumber(e.target.value) })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">PPh 4(2)</label>
                    <input type="number" min={0} value={form.manualPph4Ayat2} onChange={(e) => setForm({ ...form, manualPph4Ayat2: safeNumber(e.target.value) })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-sans tabular-nums text-xs" />
                  </div>
                </div>
              )}

              {/* Live Tax Summary */}
              <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2 text-slate-600">
                  <span>PPN: <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(taxPreview.ppn)}</strong></span>
                  <span>PPh 21: <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(taxPreview.pph21)}</strong></span>
                  <span>PPh 22: <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(taxPreview.pph22)}</strong></span>
                  <span>PPh 23: <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(taxPreview.pph23)}</strong></span>
                  <span>PPh 4(2): <strong className="font-sans tabular-nums text-slate-900">{formatRupiah(taxPreview.pph4Ayat2)}</strong></span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between gap-2">
                  <span className="text-amber-700 font-medium">
                    Total Pajak: <strong className="font-sans tabular-nums">{formatRupiah(taxPreview.totalPajak)}</strong>
                  </span>
                  <span className="text-emerald-900 font-semibold text-sm">
                    Bersih Dibayarkan: <strong className="font-sans tabular-nums">{formatRupiah(taxPreview.jumlahNetto)}</strong>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">{taxPreview.catatan}</p>
                {form.jumlahBruto > 0 && (
                  <p className="text-[11px] italic text-slate-600">
                    Terbilang: &ldquo;{terbilangRupiah(form.jumlahBruto)}&rdquo;
                  </p>
                )}
              </div>

              {!editing && (
                <div className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-700">
                  <input
                    id="sync-bku-check"
                    type="checkbox"
                    checked={syncBku}
                    onChange={(e) => setSyncBku(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-800"
                  />
                  <label htmlFor="sync-bku-check">
                    Catat otomatis sebagai pengeluaran di <strong>Buku Kas Umum (BKU)</strong>
                  </label>
                </div>
              )}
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
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Terbitkan Kwitansi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Print Preview Modal (A4/F4 Portrait/Landscape, Tanpa Borderline Luar + Logo Wajib Tampil) */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md print:static print:bg-white print:p-0 print:backdrop-blur-none">
          <div className={`w-full ${printSettings.orientation === 'landscape' ? 'max-w-[300mm]' : 'max-w-[220mm]'} bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[94vh] overflow-auto print:shadow-none print:border-none print:max-w-full print:max-h-none print:overflow-visible`}>
            <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 no-print sticky top-0 z-10">
              <span className="text-sm font-semibold text-slate-900">
                Pratinjau Cetak Kwitansi ({getPaperLabel(printSettings)})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <PaperSettingsControl
                  value={printSettings}
                  onChangeSize={setPaperSize}
                  onChangeOrientation={setOrientation}
                  compact
                />
                <button
                  type="button"
                  onClick={() => {
                    void exportSingleKwitansiPdf(previewItem, settings, printSettings);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh PDF {printSettings.paperSize}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak {printSettings.paperSize}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 bg-slate-100/70 print:p-0 print:bg-white">
              <div className={`print-sheet print-a4-kwitansi font-print-arial text-slate-900 bg-white p-7 sm:p-9 ${printSettings.orientation === 'landscape' ? 'max-w-[275mm]' : 'max-w-[190mm]'} mx-auto shadow-sm print:shadow-none`}>
                <KopSurat
                  settings={settings}
                  forceLogo={true}
                  judulDokumen="KWITANSI PEMBAYARAN"
                  subjudul={`Nomor: ${previewItem.nomorKwitansi} · Kode Kegiatan: ${previewItem.kodeKegiatan}`}
                />

                <table className="w-full text-[13px] mt-5 border border-slate-500 border-collapse">
                  <tbody>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 w-48 font-normal text-slate-900 align-top">Sudah Terima Dari</td>
                      <td className="border border-slate-500 px-3 py-2 align-top">{previewItem.diterimaDari || `Bendahara BOS ${settings.namaMadrasah}`}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 font-normal text-slate-900 align-top">Banyaknya Uang</td>
                      <td className="border border-slate-500 px-3 py-2 align-top italic font-bold">
                        {terbilangRupiah(previewItem.jumlahBruto)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 font-normal text-slate-900 align-top">Untuk Pembayaran</td>
                      <td className="border border-slate-500 px-3 py-2 align-top">{previewItem.uraian}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 font-normal text-slate-900 align-top">Komponen BOS</td>
                      <td className="border border-slate-500 px-3 py-2 align-top">{previewItem.komponenBos}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 font-normal text-slate-900 align-top">Dibayarkan Kepada</td>
                      <td className="border border-slate-500 px-3 py-2 align-top">{previewItem.dibayarKepada}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 bg-slate-50 px-3 py-2 font-normal text-slate-900 align-top">Tanggal Transaksi</td>
                      <td className="border border-slate-500 px-3 py-2 align-top">{formatTanggalIndo(previewItem.tanggal, 'id-long')}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="mt-5 px-4 py-3 bg-slate-50 border-y-2 border-slate-900 flex items-center justify-between gap-4">
                  <span className="text-[13px] font-bold uppercase tracking-wide text-slate-900">
                    Jumlah Uang
                  </span>
                  <span className="text-xl font-bold text-slate-900 tabular-nums">
                    {formatRupiah(previewItem.jumlahBruto)}
                  </span>
                </div>

                {/* Signature Block: Top-right = Penerima; Row 2 = Kepala Madrasah (left) & Lunas bayar + Bendahara (right) */}
                <div className="mt-10 text-[13.5px] leading-snug text-black print-break-inside-avoid">
                  {/* Baris 1: Kosong di kiri, Penerima di atas kanan */}
                  <div className="grid grid-cols-2 gap-10">
                    <div />
                    <div className="text-left pl-4 sm:pl-10">
                      <p>Penerima</p>
                      <div className="h-16 flex items-center">
                        {previewItem.jumlahBruto > 5_000_000 && (
                          <span className="inline-block px-2 py-1 border border-dashed border-slate-500 text-[10px] text-slate-700">
                            Meterai Rp10.000
                          </span>
                        )}
                      </div>
                      <p className="font-bold">{previewItem.dibayarKepada}</p>
                    </div>
                  </div>

                  {/* Baris 2: Langsung di bawahnya berjajar Kepala Madrasah (kiri) & Bendahara (kanan) */}
                  <div className="mt-8 grid grid-cols-2 gap-10">
                    <div className="text-left">
                      <p>&nbsp;</p>
                      <p>Kepala Madrasah</p>
                      <div className="h-16" />
                      <p className="font-bold">{settings.namaKepala}</p>
                      {settings.tampilkanNip && settings.nipKepala && (
                        <p className="text-[12px] text-slate-700 mt-0.5">NIP. {settings.nipKepala}</p>
                      )}
                    </div>

                    <div className="text-left pl-4 sm:pl-10">
                      <p>Lunas bayar Tanggal, {formatTanggalIndo(previewItem.tanggal, 'id-long')}</p>
                      <p>Bendahara</p>
                      <div className="h-16" />
                      <p className="font-bold">{settings.namaBendahara}</p>
                      {settings.tampilkanNip && settings.nipBendahara && (
                        <p className="text-[12px] text-slate-700 mt-0.5">NIP. {settings.nipBendahara}</p>
                      )}
                    </div>
                  </div>
                </div>

                <p className="mt-8 pt-3 border-t border-slate-200 text-[10px] text-center text-slate-500 italic">
                  {settings.catatanKakiLaporan} · Developer By Umar Izzularab
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
