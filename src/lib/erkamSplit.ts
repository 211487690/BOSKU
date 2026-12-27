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
