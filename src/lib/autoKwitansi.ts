import type { ErkamItem, KwitansiItem, MadrasahSettings } from '../types/bos';
import { getTahapDisplay, normalizeTahap, type ActiveTahap } from './format';

const BULAN_NAMES = [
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

const MONTHLY_UNIT_RE = /\b(bulan|bln|ob|o\/b|org\/bln|orang\s*\/\s*bulan|orang\s*bulan|org\s*bln)\b/i;
const HAS_MONTH_NAME_RE = /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i;

export interface AutoKwitansiPayload {
  nomorKwitansi: string;
  tanggal: string;
  kodeKegiatan: string;
  erkamId: string;
  komponenBos: string;
  uraian: string;
  diterimaDari: string;
  dibayarKepada: string;
  npwpToko: string;
  alamatToko: string;
  kategoriPajak: 'non_pajak';
  jumlahBruto: number;
  ppn: number;
  pph21: number;
  pph22: number;
  pph23: number;
  pph4Ayat2: number;
  totalPajak: number;
  jumlahNetto: number;
  metodeBayar: 'transfer' | 'tunai';
  sumberDana: string;
  status: 'draft';
  dibuatOleh: string;
}

/**
 * Finds the next safe sequential number for kwitansi numbers matching the prefix.
 */
export function getNextKwitansiSeq(existing: Pick<KwitansiItem, 'nomorKwitansi'>[], prefix: string): number {
  let maxSeq = 0;
  existing.forEach((item) => {
    const numStr = String(item.nomorKwitansi || '');
    if (prefix && numStr.startsWith(prefix)) {
      const tail = numStr.slice(prefix.length).replace(/\D/g, '');
      const parsed = parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    } else {
      const m = /(\d+)$/.exec(numStr);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (Number.isFinite(parsed) && parsed < 100000 && parsed > maxSeq) maxSeq = parsed;
      }
    }
  });
  return Math.max(maxSeq, existing.length) + 1;
}

function resolveStartMonthIndex(sumberDana: string | undefined, fallbackTahap: ActiveTahap): number {
  const lower = String(sumberDana || '').toLowerCase();
  if (lower.includes('tahap 2') || lower.includes('tahap ii')) return 6; // Juli
  if (lower.includes('tahap 1') || lower.includes('tahap i')) return 0; // Januari
  return normalizeTahap(fallbackTahap) === 'Tahap II' ? 6 : 0;
}

/**
 * Generates draft Kwitansi Dana BOS records from one or more e-RKAM items.
 * Enforces the "per bulan, per nota" rule:
 * - Monthly units (bulan/bln/ob) with volume > 1 produce 1 draft kwitansi per month.
 * - Other items produce 1 draft kwitansi for the total jumlahAnggaran.
 * Strictly conforms to Firestore isValidKwitansi rules (no empty dibayarKepada, non_pajak, taxes 0).
 */
export function buildAutoKwitansiPayloads(
  erkamEntries: Array<
    Pick<
      ErkamItem,
      | 'id'
      | 'kodeKegiatan'
      | 'komponenBos'
      | 'uraianKegiatan'
      | 'satuan'
      | 'volume'
      | 'hargaSatuan'
      | 'jumlahAnggaran'
      | 'sumberDana'
    >
  >,
  startSeq: number,
  settings: MadrasahSettings,
  activeTahap: ActiveTahap,
  dibuatOleh: string,
): AutoKwitansiPayload[] {
  const results: AutoKwitansiPayload[] = [];
  const prefix = (settings.nomorAwalKwitansi || `KWT/BOS/${settings.tahunAnggaran}/`).slice(0, 65);
  const year = /^\d{4}$/.test(settings.tahunAnggaran) ? settings.tahunAnggaran : String(new Date().getFullYear());
  const diterimaDari = `Bendahara BOS ${settings.namaMadrasah || 'Madrasah'}`.slice(0, 160);
  const author = (dibuatOleh || 'Bendahara BOS').slice(0, 120);
  let seq = Math.max(1, startSeq);

  for (const item of erkamEntries) {
    const totalBudget = Math.max(0, Math.round(Number(item.jumlahAnggaran) || 0));
    if (totalBudget <= 0) continue;

    const unitText = String(item.satuan || '').trim();
    const volRaw = Math.max(1, Math.round(Number(item.volume) || 1));
    const isMonthlyUnit = MONTHLY_UNIT_RE.test(unitText);
    const sumberDana = (item.sumberDana || `BOS ${getTahapDisplay(activeTahap)}`).slice(0, 80);
    const isCombinedStage = /1\s*(&|dan)\s*2|i\s*(&|dan)\s*ii|tahunan|setahun/i.test(sumberDana);
    const startMonthIdx = resolveStartMonthIndex(sumberDana, activeTahap);
    const baseUraian = String(item.uraianKegiatan || 'Belanja Kegiatan BOS').trim();
    const alreadyHasMonth = HAS_MONTH_NAME_RE.test(baseUraian);
    const kodeKegiatan = (item.kodeKegiatan || '02.01.01').slice(0, 40);
    const komponenBos = (item.komponenBos || '2.1 Kegiatan Rutin (Operasional, ATK, Daya & Jasa, Pemeliharaan)').slice(0, 140);

    if (isMonthlyUnit) {
      const explicitMonthMatch = /\b(\d{1,2})\s*(?:bulan|bln)\b/i.exec(unitText);
      const parsedExplicitMonths = explicitMonthMatch ? parseInt(explicitMonthMatch[1], 10) : 0;
      const monthsCount =
        parsedExplicitMonths >= 1 && parsedExplicitMonths <= 12
          ? parsedExplicitMonths
          : Math.min(12, volRaw);
      const unitHargaRaw = Math.round(Number(item.hargaSatuan) || 0);
      const perMonthDefault =
        monthsCount > 1 && unitHargaRaw > 0 && Math.abs(unitHargaRaw * monthsCount - totalBudget) <= monthsCount
          ? unitHargaRaw
          : Math.round(totalBudget / monthsCount);
      let remaining = totalBudget;

      for (let i = 0; i < monthsCount; i += 1) {
        const monthIdx = (monthsCount >= 12 ? i : (startMonthIdx + i) % 12);
        const monthNum = String(monthIdx + 1).padStart(2, '0');
        const amount = i === monthsCount - 1 ? Math.max(0, remaining) : Math.min(perMonthDefault, remaining);
        remaining -= amount;
        if (amount <= 0) continue;

        const nomorKwitansi = `${prefix}${String(seq).padStart(3, '0')}`.slice(0, 80);
        seq += 1;

        const stageSumberForMonth =
          isCombinedStage || monthsCount >= 12
            ? monthIdx < 6
              ? 'APBN - BOS Tahap 1'
              : 'APBN - BOS Tahap 2'
            : sumberDana;

        const uraianWithMonth =
          monthsCount === 1 && alreadyHasMonth
            ? baseUraian
            : `${baseUraian} — Bulan ${BULAN_NAMES[monthIdx]} ${year}`;

        results.push({
          nomorKwitansi,
          tanggal: `${year}-${monthNum}-12`,
          kodeKegiatan,
          erkamId: item.id.slice(0, 128),
          komponenBos,
          uraian: uraianWithMonth.slice(0, 360),
          diterimaDari,
          dibayarKepada: 'Penerima (lengkapi)',
          npwpToko: '',
          alamatToko: '',
          kategoriPajak: 'non_pajak',
          jumlahBruto: amount,
          ppn: 0,
          pph21: 0,
          pph22: 0,
          pph23: 0,
          pph4Ayat2: 0,
          totalPajak: 0,
          jumlahNetto: amount,
          metodeBayar: 'transfer',
          sumberDana: stageSumberForMonth,
          status: 'draft',
          dibuatOleh: author,
        });
      }
    } else if (isCombinedStage && totalBudget > 1) {
      const t1Amount = Math.ceil(totalBudget / 2);
      const t2Amount = Math.floor(totalBudget / 2);
      const splits: Array<{ amount: number; month: string; label: string; sumber: string }> = [
        { amount: t1Amount, month: '01', label: 'Tahap 1', sumber: 'APBN - BOS Tahap 1' },
        { amount: t2Amount, month: '07', label: 'Tahap 2', sumber: 'APBN - BOS Tahap 2' },
      ];
      for (const sp of splits) {
        if (sp.amount <= 0) continue;
        const nomorKwitansi = `${prefix}${String(seq).padStart(3, '0')}`.slice(0, 80);
        seq += 1;
        results.push({
          nomorKwitansi,
          tanggal: `${year}-${sp.month}-12`,
          kodeKegiatan,
          erkamId: item.id.slice(0, 128),
          komponenBos,
          uraian: `${baseUraian} — ${sp.label} ${year}`.slice(0, 360),
          diterimaDari,
          dibayarKepada: 'Penerima (lengkapi)',
          npwpToko: '',
          alamatToko: '',
          kategoriPajak: 'non_pajak',
          jumlahBruto: sp.amount,
          ppn: 0,
          pph21: 0,
          pph22: 0,
          pph23: 0,
          pph4Ayat2: 0,
          totalPajak: 0,
          jumlahNetto: sp.amount,
          metodeBayar: 'transfer',
          sumberDana: sp.sumber,
          status: 'draft',
          dibuatOleh: author,
        });
      }
    } else {
      const monthNum = String(startMonthIdx + 1).padStart(2, '0');
      const nomorKwitansi = `${prefix}${String(seq).padStart(3, '0')}`.slice(0, 80);
      seq += 1;

      results.push({
        nomorKwitansi,
        tanggal: `${year}-${monthNum}-12`,
        kodeKegiatan,
        erkamId: item.id.slice(0, 128),
        komponenBos,
        uraian: baseUraian.slice(0, 360),
        diterimaDari,
        dibayarKepada: 'Penerima (lengkapi)',
        npwpToko: '',
        alamatToko: '',
        kategoriPajak: 'non_pajak',
        jumlahBruto: totalBudget,
        ppn: 0,
        pph21: 0,
        pph22: 0,
        pph23: 0,
        pph4Ayat2: 0,
        totalPajak: 0,
        jumlahNetto: totalBudget,
        metodeBayar: 'transfer',
        sumberDana,
        status: 'draft',
        dibuatOleh: author,
      });
    }
  }

  return results;
}
