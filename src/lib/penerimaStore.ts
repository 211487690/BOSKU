import type { PenerimaItem, PenerimaKategori } from '../types/bos';

export const PENERIMA_KATEGORI_LABELS: Record<PenerimaKategori, string> = {
  toko: 'Toko / Penyedia',
  guru: 'Guru / Pendidik',
  tendik: 'Tendik / Operator',
  tukang: 'Tukang / Pekerja',
  jasa: 'Penyedia Jasa',
  lainnya: 'Lainnya',
};

function getStorageKey(uid: string): string {
  return `bosku_penerima_${uid || 'guest'}`;
}

export function loadPenerimaList(uid: string): PenerimaItem[] {
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is PenerimaItem => Boolean(item && typeof item.nama === 'string' && item.nama.trim()))
      .map((item) => ({
        id: String(item.id || `pnr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
        nama: item.nama.trim().slice(0, 160),
        kategori: (['toko', 'guru', 'tendik', 'tukang', 'jasa', 'lainnya'] as PenerimaKategori[]).includes(
          item.kategori,
        )
          ? item.kategori
          : 'toko',
        alamat: String(item.alamat || '').trim().slice(0, 240),
        npwp: String(item.npwp || '').trim().slice(0, 40),
        telepon: String(item.telepon || '').trim().slice(0, 40),
        catatan: String(item.catatan || '').trim().slice(0, 200),
        createdAt: Number(item.createdAt) || Date.now(),
      }));
  } catch {
    return [];
  }
}

export function savePenerimaList(uid: string, list: PenerimaItem[]): void {
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
