import type {
  BkuEntry,
  BkuJenis,
  ErkamItem,
  ErkamStatus,
  KwitansiItem,
  KwitansiStatus,
  MadrasahJenjang,
  MadrasahSettings,
  MadrasahStatus,
  NotaItem,
  NotaLineItem,
  NotaStatus,
  PaymentMethod,
  PenerimaItem,
  PenerimaKategori,
  TahapBos,
  TaxCategory,
} from '../types/bos';
import type { DocPhotoItem } from './docPhotosDb';

export const BACKUP_APP_NAME = 'BOSku Berkibar';
export const BACKUP_FORMAT_VERSION = 1;

export type BackupSettingsData = Omit<MadrasahSettings, 'ownerId' | 'createdAt' | 'updatedAt'>;
export type BackupErkamData = Omit<ErkamItem, 'ownerId' | 'createdAt' | 'updatedAt'>;
export type BackupKwitansiData = Omit<KwitansiItem, 'ownerId' | 'createdAt' | 'updatedAt'>;
export type BackupNotaData = Omit<NotaItem, 'ownerId' | 'createdAt' | 'updatedAt'>;
export type BackupBkuData = Omit<BkuEntry, 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface BackupPayloadV1 {
  app: typeof BACKUP_APP_NAME;
  version: number;
  exportedAt: string;
  sourceUid: string;
  sourceEmail: string;
  madrasahName: string;
  counts: {
    hasSettings: boolean;
    erkam: number;
    kwitansi: number;
    nota: number;
    bku: number;
    penerima: number;
    docPhotoGroups: number;
    docPhotosTotal: number;
  };
  data: {
    settings?: BackupSettingsData;
    erkam: BackupErkamData[];
    kwitansi: BackupKwitansiData[];
    nota: BackupNotaData[];
    bku: BackupBkuData[];
    penerima: PenerimaItem[];
    docPhotos: Record<string, DocPhotoItem[]>;
  };
}

export interface RestoreOptions {
  mode: 'merge' | 'replace';
  restoreSettings: boolean;
  restoreDocPhotos: boolean;
}

export interface ResetOptions {
  resetSettings: boolean;
  includeAuditLogs: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

const VALID_TAHAP: TahapBos[] = [
  'Triwulan I',
  'Triwulan II',
  'Triwulan III',
  'Triwulan IV',
  'Tahap I',
  'Tahap II',
  'Tahunan',
];
const VALID_MADRASAH_STATUS: MadrasahStatus[] = ['negeri', 'swasta'];
const VALID_MADRASAH_JENJANG: MadrasahJenjang[] = ['RA', 'MI', 'MTs', 'MA/MAK'];
const VALID_FORMAT_TANGGAL: MadrasahSettings['formatTanggal'][] = ['id-long', 'id-short', 'iso'];
const VALID_ERKAM_STATUS: ErkamStatus[] = ['belum_terealisasi', 'sebagian', 'selesai'];
const VALID_KWITANSI_STATUS: KwitansiStatus[] = ['draft', 'lunas', 'terverifikasi'];
const VALID_PAYMENT_METHODS: PaymentMethod[] = ['tunai', 'transfer', 'giro'];
const VALID_NOTA_STATUS: NotaStatus[] = ['valid', 'revisi'];
const VALID_BKU_JENIS: BkuJenis[] = [
  'penerimaan',
  'pengeluaran',
  'pajak_pungut',
  'pajak_setor',
  'tarik_tunai',
  'setor_bank',
];
const VALID_TAX_CATEGORIES: TaxCategory[] = [
  'non_pajak',
  'barang_ppn_only',
  'barang_ppn_pph22',
  'jasa_pph23',
  'honor_pph21_final5',
  'honor_pph21_narasumber',
  'honor_pph21_gol3',
  'honor_pph21_gol4',
  'honor_pph21',
  'sewa_pph4_2',
  'konstruksi_kecil_pph4_2',
  'konstruksi_non_kualifikasi_pph4_2',
  'manual',
];
const VALID_PENERIMA_KATEGORI: PenerimaKategori[] = [
  'toko',
  'guru',
  'tendik',
  'tukang',
  'jasa',
  'lainnya',
];

function str(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

function reqStr(val: unknown, maxLen: number, fallback: string): string {
  const s = str(val, maxLen).trim();
  return (s || fallback).slice(0, maxLen);
}

function nonNegNum(val: unknown, maxVal = 100_000_000_000): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, maxVal);
}

function safeId(val: unknown, prefix: string, index: number): string {
  if (typeof val === 'string' && VALID_ID_RE.test(val)) return val;
  return `${prefix}_r_${Date.now().toString(36)}_${index}`;
}

export function sanitizeSettingsForBackup(settings: MadrasahSettings): BackupSettingsData {
  return {
    namaMadrasah: reqStr(settings.namaMadrasah, 160, 'Madrasah'),
    statusMadrasah: VALID_MADRASAH_STATUS.includes(settings.statusMadrasah) ? settings.statusMadrasah : 'swasta',
    jenjangMadrasah: VALID_MADRASAH_JENJANG.includes(settings.jenjangMadrasah) ? settings.jenjangMadrasah : 'MI',
    nsm: str(settings.nsm, 40),
    npsn: str(settings.npsn, 40),
    alamat: str(settings.alamat, 300),
    kabupaten: str(settings.kabupaten, 120),
    provinsi: str(settings.provinsi, 120),
    namaKepala: str(settings.namaKepala, 120),
    nipKepala: str(settings.nipKepala, 50),
    namaBendahara: str(settings.namaBendahara, 120),
    nipBendahara: str(settings.nipBendahara, 50),
    logoUrl: str(settings.logoUrl, 80_000),
    kopBaris1: str(settings.kopBaris1, 160),
    kopBaris2: str(settings.kopBaris2, 160),
    kopBaris3: str(settings.kopBaris3, 200),
    tahunAnggaran: reqStr(settings.tahunAnggaran, 10, String(new Date().getFullYear())),
    tahapBos: VALID_TAHAP.includes(settings.tahapBos) ? settings.tahapBos : 'Tahap I',
    paguAnggaran: nonNegNum(settings.paguAnggaran),
    ppnRate: nonNegNum(settings.ppnRate, 30),
    pph21Rate: nonNegNum(settings.pph21Rate, 35),
    pph22Rate: nonNegNum(settings.pph22Rate, 20),
    pph23Rate: nonNegNum(settings.pph23Rate, 20),
    pph4Ayat2Rate: nonNegNum(settings.pph4Ayat2Rate, 25),
    nomorAwalKwitansi: str(settings.nomorAwalKwitansi, 60),
    formatTanggal: VALID_FORMAT_TANGGAL.includes(settings.formatTanggal) ? settings.formatTanggal : 'id-long',
    tampilkanNip: Boolean(settings.tampilkanNip),
    tampilkanLogoKop: Boolean(settings.tampilkanLogoKop),
    ukuranKertas: settings.ukuranKertas === 'F4' ? 'F4' : 'A4',
    catatanKakiLaporan: str(settings.catatanKakiLaporan, 240),
  };
}

export function buildBackupPayload(params: {
  sourceUid: string;
  sourceEmail: string;
  settings: MadrasahSettings;
  erkam: ErkamItem[];
  kwitansi: KwitansiItem[];
  nota: NotaItem[];
  bku: BkuEntry[];
  penerima: PenerimaItem[];
  docPhotos: Record<string, DocPhotoItem[]>;
  includeSettings: boolean;
  includeDocPhotos: boolean;
}): BackupPayloadV1 {
  const {
    sourceUid,
    sourceEmail,
    settings,
    erkam,
    kwitansi,
    nota,
    bku,
    penerima,
    docPhotos,
    includeSettings,
    includeDocPhotos,
  } = params;

  const cleanErkam: BackupErkamData[] = erkam.map(({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest);
  const cleanKwitansi: BackupKwitansiData[] = kwitansi.map(
    ({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest,
  );
  const cleanNota: BackupNotaData[] = nota.map(({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest);
  const cleanBku: BackupBkuData[] = bku.map(({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest);

  const cleanPhotos: Record<string, DocPhotoItem[]> = {};
  let docPhotosTotal = 0;
  if (includeDocPhotos) {
    Object.entries(docPhotos).forEach(([key, arr]) => {
      if (Array.isArray(arr) && arr.length > 0) {
        cleanPhotos[key] = arr.filter(
          (p) => p && typeof p.dataUrl === 'string' && p.dataUrl.startsWith('data:image/'),
        );
        docPhotosTotal += cleanPhotos[key].length;
      }
    });
  }

  return {
    app: BACKUP_APP_NAME,
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    sourceUid,
    sourceEmail,
    madrasahName: settings.namaMadrasah || 'Madrasah',
    counts: {
      hasSettings: includeSettings,
      erkam: cleanErkam.length,
      kwitansi: cleanKwitansi.length,
      nota: cleanNota.length,
      bku: cleanBku.length,
      penerima: penerima.length,
      docPhotoGroups: Object.keys(cleanPhotos).length,
      docPhotosTotal,
    },
    data: {
      ...(includeSettings ? { settings: sanitizeSettingsForBackup(settings) } : {}),
      erkam: cleanErkam,
      kwitansi: cleanKwitansi,
      nota: cleanNota,
      bku: cleanBku,
      penerima,
      docPhotos: cleanPhotos,
    },
  };
}

export function downloadBackupJson(payload: BackupPayloadV1): string {
  const safeName = (payload.madrasahName || 'Madrasah')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'Madrasah';
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `Backup_BOSku_${safeName}_${datePart}.json`;
  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export function parseAndValidateBackupJson(rawText: string): BackupPayloadV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur file backup tidak dikenali.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== BACKUP_APP_NAME) {
    throw new Error(`File ini bukan file backup resmi ${BACKUP_APP_NAME}.`);
  }
  if (!obj.data || typeof obj.data !== 'object') {
    throw new Error('Bagian data pada file backup tidak ditemukan.');
  }

  const d = obj.data as Record<string, unknown>;

  const rawSettings = d.settings && typeof d.settings === 'object' ? (d.settings as MadrasahSettings) : undefined;
  const settings = rawSettings ? sanitizeSettingsForBackup(rawSettings) : undefined;

  const rawErkam = Array.isArray(d.erkam) ? d.erkam : [];
  const erkam: BackupErkamData[] = rawErkam
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: safeId(item.id, 'erk', idx),
      kodeKegiatan: reqStr(item.kodeKegiatan, 40, '-'),
      kodeRekening: reqStr(item.kodeRekening, 40, '-'),
      uraianKegiatan: reqStr(item.uraianKegiatan, 260, 'Kegiatan e-RKAM'),
      komponenBos: reqStr(item.komponenBos, 140, 'Lainnya'),
      subKategori: str(item.subKategori, 140),
      satuan: str(item.satuan, 40),
      volume: nonNegNum(item.volume),
      hargaSatuan: nonNegNum(item.hargaSatuan),
      jumlahAnggaran: nonNegNum(item.jumlahAnggaran),
      realisasiJumlah: nonNegNum(item.realisasiJumlah),
      sumberDana: str(item.sumberDana, 80),
      status: VALID_ERKAM_STATUS.includes(item.status as ErkamStatus)
        ? (item.status as ErkamStatus)
        : 'belum_terealisasi',
    }));

  const rawKwitansi = Array.isArray(d.kwitansi) ? d.kwitansi : [];
  const kwitansi: BackupKwitansiData[] = rawKwitansi
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: safeId(item.id, 'kwt', idx),
      nomorKwitansi: reqStr(item.nomorKwitansi, 80, `KWT-${idx + 1}`),
      tanggal: reqStr(item.tanggal, 20, new Date().toISOString().slice(0, 10)),
      kodeKegiatan: reqStr(item.kodeKegiatan, 40, '-'),
      erkamId: str(item.erkamId, 128),
      komponenBos: reqStr(item.komponenBos, 140, 'Lainnya'),
      uraian: reqStr(item.uraian, 360, 'Belanja BOS'),
      diterimaDari: str(item.diterimaDari, 160),
      dibayarKepada: reqStr(item.dibayarKepada, 160, 'Penerima'),
      npwpToko: str(item.npwpToko, 40),
      alamatToko: str(item.alamatToko, 240),
      kategoriPajak: VALID_TAX_CATEGORIES.includes(item.kategoriPajak as TaxCategory)
        ? (item.kategoriPajak as TaxCategory)
        : 'non_pajak',
      jumlahBruto: nonNegNum(item.jumlahBruto),
      ppn: nonNegNum(item.ppn),
      pph21: nonNegNum(item.pph21),
      pph22: nonNegNum(item.pph22),
      pph23: nonNegNum(item.pph23),
      pph4Ayat2: nonNegNum(item.pph4Ayat2),
      totalPajak: nonNegNum(item.totalPajak),
      jumlahNetto: nonNegNum(item.jumlahNetto),
      metodeBayar: VALID_PAYMENT_METHODS.includes(item.metodeBayar as PaymentMethod)
        ? (item.metodeBayar as PaymentMethod)
        : 'tunai',
      sumberDana: str(item.sumberDana, 80),
      status: VALID_KWITANSI_STATUS.includes(item.status as KwitansiStatus)
        ? (item.status as KwitansiStatus)
        : 'lunas',
      dibuatOleh: str(item.dibuatOleh, 120),
    }));

  const rawNota = Array.isArray(d.nota) ? d.nota : [];
  const nota: BackupNotaData[] = rawNota
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const rawItems = Array.isArray(item.items) ? item.items : [];
      const parsedItems: NotaLineItem[] = rawItems
        .filter((li): li is Record<string, unknown> => Boolean(li && typeof li === 'object'))
        .slice(0, 40)
        .map((li) => ({
          namaBarang: reqStr(li.namaBarang, 200, 'Barang/Jasa'),
          qty: nonNegNum(li.qty) || 1,
          satuan: str(li.satuan, 40, 'pcs'),
          hargaSatuan: nonNegNum(li.hargaSatuan),
          subtotal: nonNegNum(li.subtotal ?? li.jumlah),
        }));
      const items: NotaLineItem[] =
        parsedItems.length > 0
          ? parsedItems
          : [{ namaBarang: 'Item Nota', qty: 1, satuan: 'paket', hargaSatuan: 0, subtotal: 0 }];
      return {
        id: safeId(item.id, 'nta', idx),
        nomorNota: reqStr(item.nomorNota, 80, `NTA-${idx + 1}`),
        kwitansiId: str(item.kwitansiId, 128),
        nomorKwitansi: str(item.nomorKwitansi, 80),
        tanggal: reqStr(item.tanggal, 20, new Date().toISOString().slice(0, 10)),
        namaToko: reqStr(item.namaToko, 160, 'Toko/Penyedia'),
        alamatToko: str(item.alamatToko, 240),
        teleponToko: str(item.teleponToko, 40),
        npwpToko: str(item.npwpToko, 40),
        items,
        subtotal: nonNegNum(item.subtotal),
        ppn: nonNegNum(item.ppn),
        pph: nonNegNum(item.pph),
        totalAkhir: nonNegNum(item.totalAkhir),
        catatan: str(item.catatan, 240),
        status: VALID_NOTA_STATUS.includes(item.status as NotaStatus) ? (item.status as NotaStatus) : 'valid',
      };
    });

  const rawBku = Array.isArray(d.bku) ? d.bku : [];
  const bku: BackupBkuData[] = rawBku
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: safeId(item.id, 'bku', idx),
      tanggal: reqStr(item.tanggal, 20, new Date().toISOString().slice(0, 10)),
      noBukti: reqStr(item.noBukti, 80, `BKU-${idx + 1}`),
      kodeRekening: str(item.kodeRekening, 60),
      uraian: reqStr(item.uraian, 320, 'Transaksi BKU'),
      jenis: VALID_BKU_JENIS.includes(item.jenis as BkuJenis) ? (item.jenis as BkuJenis) : 'pengeluaran',
      debit: nonNegNum(item.debit),
      kredit: nonNegNum(item.kredit),
      metodeKas: item.metodeKas === 'bank' ? 'bank' : 'tunai',
      refKwitansiId: str(item.refKwitansiId, 128),
    }));

  const rawPenerima = Array.isArray(d.penerima) ? d.penerima : [];
  const penerima: PenerimaItem[] = rawPenerima
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: safeId(item.id, 'pnr', idx),
      nama: reqStr(item.nama, 160, 'Penerima'),
      kategori: VALID_PENERIMA_KATEGORI.includes(item.kategori as PenerimaKategori)
        ? (item.kategori as PenerimaKategori)
        : 'lainnya',
      alamat: str(item.alamat, 240),
      npwp: str(item.npwp, 40),
      telepon: str(item.telepon, 40),
      catatan: str(item.catatan, 240),
      createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
    }));

  const docPhotos: Record<string, DocPhotoItem[]> = {};
  let docPhotosTotal = 0;
  if (d.docPhotos && typeof d.docPhotos === 'object') {
    Object.entries(d.docPhotos as Record<string, unknown>).forEach(([key, arr]) => {
      if (!key || !Array.isArray(arr)) return;
      const validArr = arr
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .filter((p) => typeof p.dataUrl === 'string' && p.dataUrl.startsWith('data:image/'))
        .map((p, idx) => ({
          id: typeof p.id === 'string' && p.id ? p.id : `ph_${Date.now().toString(36)}_${idx}`,
          name: str(p.name, 160, 'foto.jpg'),
          dataUrl: p.dataUrl as string,
          addedAt: typeof p.addedAt === 'number' && Number.isFinite(p.addedAt) ? p.addedAt : Date.now(),
        }));
      if (validArr.length > 0) {
        docPhotos[key] = validArr;
        docPhotosTotal += validArr.length;
      }
    });
  }

  return {
    app: BACKUP_APP_NAME,
    version: typeof obj.version === 'number' ? obj.version : BACKUP_FORMAT_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    sourceUid: typeof obj.sourceUid === 'string' ? obj.sourceUid : '',
    sourceEmail: typeof obj.sourceEmail === 'string' ? obj.sourceEmail : '',
    madrasahName: typeof obj.madrasahName === 'string' ? obj.madrasahName : settings?.namaMadrasah || 'Madrasah',
    counts: {
      hasSettings: Boolean(settings),
      erkam: erkam.length,
      kwitansi: kwitansi.length,
      nota: nota.length,
      bku: bku.length,
      penerima: penerima.length,
      docPhotoGroups: Object.keys(docPhotos).length,
      docPhotosTotal,
    },
    data: {
      ...(settings ? { settings } : {}),
      erkam,
      kwitansi,
      nota,
      bku,
      penerima,
      docPhotos,
    },
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
