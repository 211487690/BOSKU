import type { MadrasahSettings, TaxCategory } from '../types/bos';

export interface TaxCalculationResult {
  dpp: number;
  ppn: number;
  pph21: number;
  pph22: number;
  pph23: number;
  pph4Ayat2: number;
  totalPajak: number;
  jumlahNetto: number;
  needsMeterai: boolean;
  catatan: string;
}

export const TAX_CATEGORY_LABELS: Record<TaxCategory, string> = {
  non_pajak: 'Bebas Pajak / Buku / ≤ Rp2 Juta (0%)',
  barang_ppn_only: 'Belanja Barang PKP (PPN saja · PPh 22 Dikecualikan)',
  jasa_pph23: 'Belanja Jasa / Katering / Sewa Alat (PPh 23: 2%)',
  honor_pph21_final5: 'Honorarium Panitia / Bendahara / Tambahan (PPh 21 Final: 5%)',
  honor_pph21_narasumber: 'Narasumber / Pelatih Eksternal Non-ASN (PPh 21: 50% × 5% = 2,5%)',
  honor_pph21_gol3: 'Honorarium Panitia PNS Gol. III (PPh 21 Final: 5%)',
  honor_pph21_gol4: 'Honorarium Panitia PNS Gol. IV (PPh 21 Final: 15%)',
  sewa_pph4_2: 'Sewa Tanah / Bangunan (PPh Final 4(2): 10%)',
  konstruksi_kecil_pph4_2: 'Jasa Konstruksi Pelaksana Kualifikasi Kecil (PPh 4(2): 2%)',
  konstruksi_non_kualifikasi_pph4_2: 'Jasa Konstruksi Non-Kualifikasi (PPh 4(2): 4%)',
  barang_ppn_pph22: 'Belanja Barang + PPh 22 Manual (Khusus Non-BOS)',
  honor_pph21: 'Honorarium Umum (Tarif PPh 21 Pengaturan)',
  manual: 'Input Pajak Manual',
};

/**
 * Calculates Indonesian BOP/BOS expenditure tax strictly aligned with
 * Kepdirjen Pendis Nomor 2067 Tahun 2025 (BAB VII Perpajakan, hlm. 60–80).
 *
 * Key rules applied:
 * - PPh Pasal 22 DIKECUALIKAN untuk pembelian barang dana BOS (negeri & swasta).
 * - PPN tidak dipungut untuk transaksi ≤ Rp2.000.000 (tidak dipecah-pecah).
 * - PPh 21 narasumber eksternal non-ASN: bruto × 50% × 5% = 2,5% efektif (+20% non-NPWP).
 * - PPh 23 jasa lainnya/katering: 2% (100% lebih tinggi / 4% jika tanpa NPWP).
 * - PPh Final 4(2): sewa tanah/bangunan 10%, konstruksi kecil 2%, non-kualifikasi 4%.
 * - Bea meterai Rp10.000 wajib jika nominal > Rp5.000.000.
 */
export function calculateBosTax(
  jumlahBruto: number,
  kategori: TaxCategory,
  settings: Pick<
    MadrasahSettings,
    'ppnRate' | 'pph21Rate' | 'pph22Rate' | 'pph23Rate' | 'pph4Ayat2Rate' | 'statusMadrasah'
  >,
  hasNpwp = true,
  manualValues?: { ppn: number; pph21: number; pph22: number; pph23: number; pph4Ayat2: number },
): TaxCalculationResult {
  const bruto = Math.max(0, Math.round(Number(jumlahBruto) || 0));
  const needsMeterai = bruto > 5_000_000;
  const meteraiNote = needsMeterai ? ' · Wajib Bea Meterai Rp10.000 (> Rp5 jt).' : '';

  if (kategori === 'manual' && manualValues) {
    const ppn = Math.max(0, Math.round(manualValues.ppn));
    const pph21 = Math.max(0, Math.round(manualValues.pph21));
    const pph22 = Math.max(0, Math.round(manualValues.pph22));
    const pph23 = Math.max(0, Math.round(manualValues.pph23));
    const pph4Ayat2 = Math.max(0, Math.round(manualValues.pph4Ayat2));
    const totalPajak = ppn + pph21 + pph22 + pph23 + pph4Ayat2;
    return {
      dpp: bruto,
      ppn,
      pph21,
      pph22,
      pph23,
      pph4Ayat2,
      totalPajak,
      jumlahNetto: Math.max(0, bruto - totalPajak),
      needsMeterai,
      catatan: `Perhitungan pajak disesuaikan manual oleh bendahara.${meteraiNote}`,
    };
  }

  if (kategori === 'non_pajak' || bruto === 0) {
    return {
      dpp: bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: 0,
      jumlahNetto: bruto,
      needsMeterai,
      catatan: `Tidak dipungut PPN/PPh (≤ Rp2 jt / buku pelajaran / kitab suci / Non-PKP).${meteraiNote}`,
    };
  }

  if (kategori === 'barang_ppn_only') {
    const statusLabel =
      settings.statusMadrasah === 'negeri'
        ? 'Madrasah Negeri wajib pungut PPN jika penyedia PKP + e-Faktur.'
        : 'Madrasah Swasta membayar PPN yang dipungut penjual PKP (bukan wajib pungut).';
    if (bruto <= 2_000_000) {
      return {
        dpp: bruto,
        ppn: 0,
        pph21: 0,
        pph22: 0,
        pph23: 0,
        pph4Ayat2: 0,
        totalPajak: 0,
        jumlahNetto: bruto,
        needsMeterai,
        catatan: `Total ≤ Rp2.000.000: PPN tidak dipungut (jangan dipecah-pecah). PPh 22 dikecualikan (Kepdirjen 2067/2025).`,
      };
    }
    const dpp = Math.round((bruto * 100) / (100 + settings.ppnRate));
    const ppn = bruto - dpp;
    return {
      dpp,
      ppn,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: ppn,
      jumlahNetto: Math.max(0, bruto - ppn),
      needsMeterai,
      catatan: `PPh 22 DIKECUALIKAN (0%). PPN ${settings.ppnRate}% dihitung inklusif. ${statusLabel}${meteraiNote}`,
    };
  }

  if (kategori === 'barang_ppn_pph22') {
    const dpp = Math.round((bruto * 100) / (100 + settings.ppnRate));
    const ppn = bruto - dpp;
    const basePph22 = settings.pph22Rate > 0 ? settings.pph22Rate : 0;
    const effectivePph22Rate = hasNpwp ? basePph22 : basePph22 * 2;
    const pph22 = Math.round((dpp * effectivePph22Rate) / 100);
    const totalPajak = ppn + pph22;
    return {
      dpp,
      ppn,
      pph21: 0,
      pph22,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak,
      jumlahNetto: Math.max(0, bruto - totalPajak),
      needsMeterai,
      catatan: `PPN ${settings.ppnRate}% + PPh 22 ${effectivePph22Rate}%. Catatan: Untuk BOS Madrasah, PPh 22 sebenarnya dikecualikan (BAB VII.D.2).${meteraiNote}`,
    };
  }

  if (kategori === 'jasa_pph23') {
    const effectiveRate = hasNpwp ? settings.pph23Rate : settings.pph23Rate * 2;
    const pph23 = Math.round((bruto * effectiveRate) / 100);
    return {
      dpp: bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23,
      pph4Ayat2: 0,
      totalPajak: pph23,
      jumlahNetto: Math.max(0, bruto - pph23),
      needsMeterai,
      catatan: `PPh Pasal 23 sebesar ${effectiveRate}% (${hasNpwp ? 'ber-NPWP' : 'non-NPWP: 100% lebih tinggi'}).${meteraiNote}`,
    };
  }

  if (kategori === 'honor_pph21_final5' || kategori === 'honor_pph21_gol3') {
    const pph21 = Math.round(bruto * 0.05);
    return {
      dpp: bruto,
      ppn: 0,
      pph21,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: pph21,
      jumlahNetto: Math.max(0, bruto - pph21),
      needsMeterai,
      catatan: `PPh Pasal 21 Final 5% (${kategori === 'honor_pph21_gol3' ? 'PNS Gol. III' : 'Panitia / Honor Tambahan'}).${meteraiNote}`,
    };
  }

  if (kategori === 'honor_pph21_gol4') {
    const pph21 = Math.round(bruto * 0.15);
    return {
      dpp: bruto,
      ppn: 0,
      pph21,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: pph21,
      jumlahNetto: Math.max(0, bruto - pph21),
      needsMeterai,
      catatan: `PPh Pasal 21 Final 15% (PNS Golongan IV / Pejabat Negara).${meteraiNote}`,
    };
  }

  if (kategori === 'honor_pph21_narasumber') {
    const dpp = Math.round(bruto * 0.5);
    const rate = hasNpwp ? 0.05 : 0.06; // +20% bila non-NPWP (BAB VII.C.16)
    const pph21 = Math.round(dpp * rate);
    return {
      dpp,
      ppn: 0,
      pph21,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: pph21,
      jumlahNetto: Math.max(0, bruto - pph21),
      needsMeterai,
      catatan: `Narasumber/Pelatih Eksternal Non-ASN: (50% × Bruto) × ${hasNpwp ? '5%' : '6% (non-NPWP +20%)'}.${meteraiNote}`,
    };
  }

  if (kategori === 'honor_pph21') {
    const rate = hasNpwp ? settings.pph21Rate : Number((settings.pph21Rate * 1.2).toFixed(2));
    const pph21 = Math.round((bruto * rate) / 100);
    return {
      dpp: bruto,
      ppn: 0,
      pph21,
      pph22: 0,
      pph23: 0,
      pph4Ayat2: 0,
      totalPajak: pph21,
      jumlahNetto: Math.max(0, bruto - pph21),
      needsMeterai,
      catatan: `PPh Pasal 21 sebesar ${rate}% (${hasNpwp ? 'ber-NPWP' : 'non-NPWP +20%'}).${meteraiNote}`,
    };
  }

  if (kategori === 'konstruksi_kecil_pph4_2') {
    const pph4Ayat2 = Math.round(bruto * 0.02);
    return {
      dpp: bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pph4Ayat2,
      totalPajak: pph4Ayat2,
      jumlahNetto: Math.max(0, bruto - pph4Ayat2),
      needsMeterai,
      catatan: `PPh Final Pasal 4(2) 2% (Pelaksana konstruksi kualifikasi usaha kecil).${meteraiNote}`,
    };
  }

  if (kategori === 'konstruksi_non_kualifikasi_pph4_2') {
    const pph4Ayat2 = Math.round(bruto * 0.04);
    return {
      dpp: bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pph4Ayat2,
      totalPajak: pph4Ayat2,
      jumlahNetto: Math.max(0, bruto - pph4Ayat2),
      needsMeterai,
      catatan: `PPh Final Pasal 4(2) 4% (Pelaksana konstruksi tidak memiliki kualifikasi usaha).${meteraiNote}`,
    };
  }

  // sewa_pph4_2
  const pph4Ayat2 = Math.round((bruto * settings.pph4Ayat2Rate) / 100);
  return {
    dpp: bruto,
    ppn: 0,
    pph21: 0,
    pph22: 0,
    pph23: 0,
    pph4Ayat2,
    totalPajak: pph4Ayat2,
    jumlahNetto: Math.max(0, bruto - pph4Ayat2),
    needsMeterai,
    catatan: `PPh Final Pasal 4 Ayat (2) sebesar ${settings.pph4Ayat2Rate}% atas sewa tanah/bangunan.${meteraiNote}`,
  };
}
