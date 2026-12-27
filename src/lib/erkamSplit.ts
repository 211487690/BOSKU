import type { ErkamItem } from '../types/bos';

export type ErkamStageBucket = 't1' | 't2' | 'combined';

export function classifyErkamStage(sumberDana?: string | null): ErkamStageBucket {
  const src = String(sumberDana ?? '').toLowerCase().trim();
  if (!src) return 'combined';
  if (
    src.includes('i & ii') ||
    src.includes('1 & 2') ||
    src.includes('1 dan 2') ||
    src.includes('tahunan') ||
    src.includes('setahun')
  ) {
    return 'combined';
  }
  if (
    src.includes('tahap 2') ||
    src.includes('tahap ii') ||
    src.includes('triwulan 3') ||
    src.includes('triwulan 4') ||
    src.includes('triwulan iii') ||
    src.includes('triwulan iv')
  ) {
    return 't2';
  }
  if (
    src.includes('tahap 1') ||
    src.includes('tahap i') ||
    src.includes('triwulan 1') ||
    src.includes('triwulan 2') ||
    src.includes('triwulan i') ||
    src.includes('triwulan ii')
  ) {
    return 't1';
  }
  return 'combined';
}

export interface ErkamStageBreakdown {
  tahap1: number;
  tahap2: number;
  total: number;
  /**
   * True when all imported e-RKAM items are either combined/untagged OR only stored
   * under a single stage label (common when Kemenag e-RKAM annual exports stamp
   * "APBN - BOS Tahap 1" on the header row). In that case each item is split 50/50
   * so Tahap 1 and Tahap 2 receive equal per-tahap shares.
   */
  splitEvenly: boolean;
}

export function computeErkamStageTotals(
  items: Pick<ErkamItem, 'jumlahAnggaran' | 'sumberDana'>[],
): ErkamStageBreakdown {
  let explicitT1 = 0;
  let explicitT2 = 0;
  let combined = 0;

  items.forEach((e) => {
    const val = Math.max(0, Math.round(Number(e.jumlahAnggaran) || 0));
    const bucket = classifyErkamStage(e.sumberDana);
    if (bucket === 't1') explicitT1 += val;
    else if (bucket === 't2') explicitT2 += val;
    else combined += val;
  });

  const total = explicitT1 + explicitT2 + combined;
  if (total === 0) {
    return { tahap1: 0, tahap2: 0, total: 0, splitEvenly: true };
  }

  // Only keep asymmetric split when the imported file genuinely contains distinct T1 AND T2 rows
  const hasBothExplicitStages = explicitT1 > 0 && explicitT2 > 0;
  if (hasBothExplicitStages) {
    const tahap1 = explicitT1 + Math.ceil(combined / 2);
    const tahap2 = explicitT2 + Math.floor(combined / 2);
    return { tahap1, tahap2, total, splitEvenly: false };
  }

  return {
    tahap1: Math.ceil(total / 2),
    tahap2: Math.floor(total / 2),
    total,
    splitEvenly: true,
  };
}

export function getErkamItemAmountForTahap(
  item: Pick<ErkamItem, 'jumlahAnggaran' | 'sumberDana'>,
  tahapLabel: 'Tahap 1' | 'Tahap 2',
  splitEvenly: boolean,
): number {
  const val = Math.max(0, Math.round(Number(item.jumlahAnggaran) || 0));
  if (val === 0) return 0;

  if (splitEvenly) {
    return tahapLabel === 'Tahap 2' ? Math.floor(val / 2) : Math.ceil(val / 2);
  }

  const bucket = classifyErkamStage(item.sumberDana);
  if (bucket === 'combined') {
    return tahapLabel === 'Tahap 2' ? Math.floor(val / 2) : Math.ceil(val / 2);
  }
  if (bucket === 't1') return tahapLabel === 'Tahap 1' ? val : 0;
  return tahapLabel === 'Tahap 2' ? val : 0;
}

export interface KwitansiTahapSlice<T extends { erkamId?: string; jumlahBruto?: number; sumberDana?: string; tanggal?: string }> {
  item: T;
  amount: number;
}

export interface ResolvedKwitansiForTahap<
  T extends { erkamId?: string; jumlahBruto?: number; sumberDana?: string; tanggal?: string },
> {
  slices: KwitansiTahapSlice<T>[];
  orphans: T[];
  orphanTotal: number;
  splitEvenly: boolean;
}

/**
 * Resolves valid Kwitansi Dana BOS for a given stage:
 * - Separates orphaned kwitansi whose non-empty erkamId no longer exists in active e-RKAM.
 * - Uses the same explicit-vs-even stage rule so combined or single-stage-stamped annual
 *   kwitansi are never double-counted at 200% in Tahap 1 while leaving Tahap 2 at 0%.
 */
export function resolveKwitansiForTahap<
  T extends { erkamId?: string; jumlahBruto?: number; sumberDana?: string; tanggal?: string },
>(
  allKwitansi: T[],
  activeErkamIds: Set<string>,
  tahapLabel: 'Tahap 1' | 'Tahap 2',
  parentErkamSplitEvenly: boolean,
): ResolvedKwitansiForTahap<T> {
  const orphans: T[] = [];
  const valid: T[] = [];

  allKwitansi.forEach((kw) => {
    const eid = String(kw.erkamId || '').trim();
    if (eid && activeErkamIds.size > 0 && !activeErkamIds.has(eid)) {
      orphans.push(kw);
    } else {
      valid.push(kw);
    }
  });

  const orphanTotal = orphans.reduce((s, k) => s + Math.max(0, Math.round(Number(k.jumlahBruto) || 0)), 0);

  // Detect whether valid kwitansi genuinely contain both Tahap 1 and Tahap 2 entries
  let explicitT1 = 0;
  let explicitT2 = 0;
  valid.forEach((kw) => {
    const val = Math.max(0, Math.round(Number(kw.jumlahBruto) || 0));
    const bucket = classifyErkamStage(kw.sumberDana);
    if (bucket === 't1') explicitT1 += val;
    else if (bucket === 't2') explicitT2 += val;
  });

  const hasBothExplicit = explicitT1 > 0 && explicitT2 > 0;
  const splitEvenly = !hasBothExplicit && parentErkamSplitEvenly;

  const slices: KwitansiTahapSlice<T>[] = [];
  valid.forEach((kw) => {
    const val = Math.max(0, Math.round(Number(kw.jumlahBruto) || 0));
    if (val <= 0) return;

    let amount = 0;
    if (splitEvenly) {
      amount = tahapLabel === 'Tahap 2' ? Math.floor(val / 2) : Math.ceil(val / 2);
    } else {
      const bucket = classifyErkamStage(kw.sumberDana);
      if (bucket === 'combined') {
        const m = parseInt(String(kw.tanggal || '').slice(5, 7), 10);
        if (m >= 1 && m <= 6 && !/1\s*(&|dan)\s*2|i\s*(&|dan)\s*ii|tahunan/i.test(String(kw.sumberDana || ''))) {
          amount = tahapLabel === 'Tahap 1' ? val : 0;
        } else if (m >= 7 && m <= 12 && !/1\s*(&|dan)\s*2|i\s*(&|dan)\s*ii|tahunan/i.test(String(kw.sumberDana || ''))) {
          amount = tahapLabel === 'Tahap 2' ? val : 0;
        } else {
          amount = tahapLabel === 'Tahap 2' ? Math.floor(val / 2) : Math.ceil(val / 2);
        }
      } else if (bucket === 't1') {
        amount = tahapLabel === 'Tahap 1' ? val : 0;
      } else {
        amount = tahapLabel === 'Tahap 2' ? val : 0;
      }
    }

    if (amount > 0) {
      slices.push({ item: kw, amount });
    }
  });

  return { slices, orphans, orphanTotal, splitEvenly };
}
