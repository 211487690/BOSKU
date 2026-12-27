export function formatRupiah(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatAngka(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return new Intl.NumberFormat('id-ID').format(num);
}

export function makeId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatTanggalIndo(
  isoDate: string | undefined | null,
  style: 'id-long' | 'id-short' | 'iso' = 'id-long',
): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const monthIdx = Number(m) - 1;
  if (style === 'iso') return isoDate;
  if (style === 'id-short') return `${d}/${m}/${y}`;
  if (monthIdx >= 0 && monthIdx < 12) {
    return `${Number(d)} ${BULAN_ID[monthIdx]} ${y}`;
  }
  return isoDate;
}

export function formatWaktuTimestamp(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
  const d = ts.toDate();
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function getMonthLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length < 2) return isoDate;
  const idx = Number(parts[1]) - 1;
  return idx >= 0 && idx < 12 ? `${BULAN_ID[idx].slice(0, 3)} ${parts[0]}` : isoDate;
}

function terbilangCore(n: number): string {
  const satuan = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  const val = Math.floor(Math.abs(n));
  if (val < 12) return satuan[val];
  if (val < 20) return `${terbilangCore(val - 10)} Belas`;
  if (val < 100) return `${terbilangCore(Math.floor(val / 10))} Puluh ${terbilangCore(val % 10)}`.trim();
  if (val < 200) return `Seratus ${terbilangCore(val - 100)}`.trim();
  if (val < 1000) return `${terbilangCore(Math.floor(val / 100))} Ratus ${terbilangCore(val % 100)}`.trim();
  if (val < 2000) return `Seribu ${terbilangCore(val - 1000)}`.trim();
  if (val < 1_000_000)
    return `${terbilangCore(Math.floor(val / 1000))} Ribu ${terbilangCore(val % 1000)}`.trim();
  if (val < 1_000_000_000)
    return `${terbilangCore(Math.floor(val / 1_000_000))} Juta ${terbilangCore(val % 1_000_000)}`.trim();
  if (val < 1_000_000_000_000)
    return `${terbilangCore(Math.floor(val / 1_000_000_000))} Miliar ${terbilangCore(
      val % 1_000_000_000,
    )}`.trim();
  return `${terbilangCore(Math.floor(val / 1_000_000_000_000))} Triliun ${terbilangCore(
    val % 1_000_000_000_000,
  )}`.trim();
}

export function terbilangRupiah(amount: number): string {
  const num = Math.round(Number(amount) || 0);
  if (num === 0) return 'Nol Rupiah';
  const prefix = num < 0 ? 'Minus ' : '';
  return `${prefix}${terbilangCore(num)} Rupiah`.replace(/\s+/g, ' ').trim();
}

export function safeNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.,-]/g, '').replace(/\./g, '').replace(',', '.');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }
  return 0;
}

/**
 * Parses numeric values from Excel/CSV exports in either Indonesian format
 * ("7.609.500", "58.000", "1.300.000,50") or standard JS/US numbers.
 */
export function parseIndoNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/[^0-9.,-]/g, '').trim();
  if (!cleaned) return 0;

  let normalized = cleaned;
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Indonesian: 1.300.000,50
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,300,000.50
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    // 58.000 or 7.609.500 -> thousand separators
    if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  } else if (hasComma) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function truncate(str: string, maxLen: number): string {
  return String(str ?? '').trim().slice(0, maxLen);
}

export type ActiveTahap = 'Tahap I' | 'Tahap II';

export function normalizeTahap(tahap?: string | null): ActiveTahap {
  const lower = String(tahap ?? '').toLowerCase();
  if (
    lower.includes('tahap ii') ||
    lower.includes('tahap 2') ||
    lower.includes('triwulan iii') ||
    lower.includes('triwulan iv') ||
    lower.includes('triwulan 3') ||
    lower.includes('triwulan 4')
  ) {
    return 'Tahap II';
  }
  return 'Tahap I';
}

export function getTahapDisplay(tahap?: string | null): string {
  return normalizeTahap(tahap) === 'Tahap II' ? 'Tahap 2' : 'Tahap 1';
}

/**
 * Checks whether a BOS record belongs to the selected Tahap 1 / Tahap 2.
 * Priority: explicit sumberDana text -> fallback to transaction month (Jan-Jun = Tahap 1, Jul-Dec = Tahap 2).
 */
export function matchesTahap(
  sumberDana?: string | null,
  tanggal?: string | null,
  target: ActiveTahap = 'Tahap I',
): boolean {
  const src = String(sumberDana ?? '').toLowerCase();
  if (src) {
    if (
      src.includes('i & ii') ||
      src.includes('1 & 2') ||
      src.includes('1 dan 2') ||
      src.includes('tahunan')
    ) {
      return true;
    }
    if (
      src.includes('tahap 2') ||
      src.includes('tahap ii') ||
      src.includes('triwulan iii') ||
      src.includes('triwulan iv') ||
      src.includes('triwulan 3') ||
      src.includes('triwulan 4')
    ) {
      return target === 'Tahap II';
    }
    if (
      src.includes('tahap 1') ||
      src.includes('tahap i') ||
      src.includes('triwulan i') ||
      src.includes('triwulan ii') ||
      src.includes('triwulan 1') ||
      src.includes('triwulan 2')
    ) {
      return target === 'Tahap I';
    }
  }

  if (tanggal && /^\d{4}-\d{2}/.test(tanggal)) {
    const month = Number(tanggal.slice(5, 7));
    if (month >= 1 && month <= 6) return target === 'Tahap I';
    if (month >= 7 && month <= 12) return target === 'Tahap II';
  }

  return true;
}

/**
 * Compresses an uploaded image file to a lightweight JPEG data URL
 * so it fits comfortably inside a Firestore document (< 40 KB).
 */
export function compressLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const maxSize = 180;
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height >= width && height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
