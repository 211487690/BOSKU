import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_LOGO_URL,
  KOMPONEN_BOS_LIST,
  type AuditLog,
  type BkuEntry,
  type ErkamItem,
  type KwitansiItem,
  type MadrasahSettings,
  type NotaItem,
} from '../types/bos';
import { formatRupiah, formatTanggalIndo, getTahapDisplay, parseIndoNumber, safeNumber, terbilangRupiah } from './format';
import { getJsPdfFormat, loadPrintSettings, type PrintSettings } from './printSettings';

const GRID_LINE_COLOR: [number, number, number] = [71, 85, 105];
const GRID_LINE_WIDTH = 0.25;
const HEADER_FILL_COLOR: [number, number, number] = [241, 245, 249];
const HEADER_TEXT_COLOR: [number, number, number] = [15, 23, 42];
const FOOT_FILL_COLOR: [number, number, number] = [248, 250, 252];

function createConfiguredPdf(
  settings: MadrasahSettings,
  defaultOrientation: 'portrait' | 'landscape',
  printOpts?: Partial<PrintSettings>,
): jsPDF {
  const stored = loadPrintSettings(settings.ukuranKertas === 'F4' ? 'F4' : 'A4');
  const paperSize = printOpts?.paperSize ?? stored.paperSize ?? (settings.ukuranKertas === 'F4' ? 'F4' : 'A4');
  const orientation = printOpts?.orientation ?? stored.orientation ?? defaultOrientation;
  return new jsPDF({
    orientation,
    unit: 'mm',
    format: getJsPdfFormat(paperSize),
  });
}

const GRID_BASE_OPTIONS = {
  theme: 'grid' as const,
  styles: {
    font: 'helvetica',
    textColor: [15, 23, 42] as [number, number, number],
    lineColor: GRID_LINE_COLOR,
    lineWidth: GRID_LINE_WIDTH,
  },
  headStyles: {
    fillColor: HEADER_FILL_COLOR,
    textColor: HEADER_TEXT_COLOR,
    fontStyle: 'bold' as const,
    lineColor: GRID_LINE_COLOR,
    lineWidth: GRID_LINE_WIDTH,
  },
  bodyStyles: {
    lineColor: GRID_LINE_COLOR,
    lineWidth: GRID_LINE_WIDTH,
  },
  footStyles: {
    fillColor: FOOT_FILL_COLOR,
    textColor: HEADER_TEXT_COLOR,
    fontStyle: 'bold' as const,
    lineColor: GRID_LINE_COLOR,
    lineWidth: GRID_LINE_WIDTH,
  },
};

async function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) {
    const format: 'PNG' | 'JPEG' = url.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    return { dataUrl: url, format };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 240;
        const canvas = document.createElement('canvas');
        const ratio = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
        canvas.width = ratio >= 1 ? size : Math.round(size * ratio);
        canvas.height = ratio >= 1 ? Math.round(size / ratio) : size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function resolveLogoForPdf(settings: MadrasahSettings): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  const custom = settings.logoUrl?.trim();
  if (custom) {
    const loaded = await loadImageAsDataUrl(custom);
    if (loaded) return loaded;
  }
  return loadImageAsDataUrl(DEFAULT_LOGO_URL);
}

function buildHeaderPdf(
  doc: jsPDF,
  settings: MadrasahSettings,
  judul: string,
  subjudul?: string,
  logo?: { dataUrl: string; format: 'PNG' | 'JPEG' } | null,
  options?: { marginX?: number; topY?: number },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = options?.marginX ?? 14;
  const topY = options?.topY ?? 14;
  const centerX = pageWidth / 2;

  if (logo) {
    try {
      doc.addImage(logo.dataUrl, logo.format, marginX + 2, topY - 2, 18, 18);
    } catch {
      // Ignore image placement issues so PDF generation always succeeds
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.kopBaris1 || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA', centerX, topY + 1, { align: 'center' });

  doc.setFontSize(12.5);
  doc.setTextColor(6, 78, 59);
  doc.text((settings.kopBaris2 || settings.namaMadrasah).toUpperCase(), centerX, topY + 7.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const metaLine = [
    settings.nsm ? `NSM: ${settings.nsm}` : '',
    settings.npsn ? `NPSN: ${settings.npsn}` : '',
    settings.kopBaris3 || settings.alamat,
  ]
    .filter(Boolean)
    .join(' · ');
  doc.text(metaLine, centerX, topY + 12.8, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginX, topY + 17.6, pageWidth - marginX, topY + 17.6);
  doc.setLineWidth(0.25);
  doc.line(marginX, topY + 19, pageWidth - marginX, topY + 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(judul, centerX, topY + 28, { align: 'center' });

  if (subjudul) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(subjudul, centerX, topY + 33, { align: 'center' });
    return topY + 39;
  }
  return topY + 34;
}

function appendSignaturesPdf(doc: jsPDF, settings: MadrasahSettings, startY: number): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = startY + 12;
  if (y + 36 > pageHeight) {
    doc.addPage();
    y = 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  doc.text('Mengetahui,', 30, y);
  doc.text(`Kepala ${settings.namaMadrasah}`, 30, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaKepala || '_______________________', 30, y + 26);
  if (settings.tampilkanNip && settings.nipKepala) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`NIP. ${settings.nipKepala}`, 30, y + 30.5);
  }

  const rightX = pageWidth - 82;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${settings.kabupaten || 'Kota'}, ${formatTanggalIndo(new Date().toISOString().slice(0, 10), settings.formatTanggal)}`, rightX, y);
  doc.text('Bendahara BOS,', rightX, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaBendahara || '_______________________', rightX, y + 26);
  if (settings.tampilkanNip && settings.nipBendahara) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`NIP. ${settings.nipBendahara}`, rightX, y + 30.5);
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(settings.catatanKakiLaporan || 'Dicetak melalui Aplikasi BOSku Berkibar', pageWidth / 2, pageHeight - 8, {
    align: 'center',
  });
}

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const maybe = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return maybe?.finalY ?? fallback;
}

export async function exportKwitansiPdf(
  items: KwitansiItem[],
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): Promise<void> {
  const doc = createConfiguredPdf(settings, 'landscape', printOpts);
  const logo = await resolveLogoForPdf(settings);
  const startY = buildHeaderPdf(
    doc,
    settings,
    'DAFTAR KWITANSI PENGELUARAN DANA BOS',
    `Tahun Anggaran ${settings.tahunAnggaran} · ${getTahapDisplay(settings.tahapBos)}`,
    logo,
  );
  const totalBruto = items.reduce((sum, k) => sum + (k.jumlahBruto || 0), 0);

  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY,
    margin: { left: 14, right: 14 },
    head: [['No', 'Nomor Kwitansi', 'Tanggal', 'Kegiatan / Uraian', 'Penerima', 'Jumlah (Rp)', 'Status']],
    body: items.map((k, idx) => [
      idx + 1,
      k.nomorKwitansi,
      formatTanggalIndo(k.tanggal, 'id-short'),
      `${k.kodeKegiatan} — ${k.uraian}`,
      k.dibayarKepada,
      formatRupiah(k.jumlahBruto),
      k.status === 'terverifikasi' ? 'Terverifikasi' : k.status === 'lunas' ? 'Lunas' : 'Draft',
    ]),
    foot: [[
      { content: 'TOTAL', colSpan: 5, styles: { halign: 'right' } },
      { content: formatRupiah(totalBruto), styles: { halign: 'right' } },
      '',
    ]],
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 8, cellPadding: 2.5 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles, halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'center', cellWidth: 22 },
    },
  });

  appendSignaturesPdf(doc, settings, getLastAutoTableY(doc, startY + 20));
  doc.save(`Kwitansi_BOS_${settings.tahunAnggaran}.pdf`);
}

export async function exportSingleKwitansiPdf(
  item: KwitansiItem,
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): Promise<void> {
  const doc = createConfiguredPdf(settings, 'portrait', printOpts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logo = await resolveLogoForPdf(settings);

  const innerMarginX = 16;

  const y = buildHeaderPdf(
    doc,
    settings,
    'KWITANSI PEMBAYARAN',
    `Nomor: ${item.nomorKwitansi} · Kode Kegiatan: ${item.kodeKegiatan}`,
    logo,
    { marginX: innerMarginX, topY: 16 },
  );

  // Tabel rincian kwitansi dengan garis penuh sesuai pratinjau (tanpa bingkai luar kwitansi)
  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY: y,
    margin: { left: innerMarginX, right: innerMarginX },
    styles: {
      ...GRID_BASE_OPTIONS.styles,
      fontSize: 9.8,
      cellPadding: { top: 3.2, bottom: 3.2, left: 3.6, right: 3.6 },
    },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'normal', fillColor: [248, 250, 252] },
    },
    body: [
      ['Sudah Terima Dari', item.diterimaDari || `Bendahara BOS ${settings.namaMadrasah}`],
      ['Banyaknya Uang', { content: terbilangRupiah(item.jumlahBruto), styles: { fontStyle: 'bolditalic' as unknown as 'bolditalic' } }],
      ['Untuk Pembayaran', item.uraian],
      ['Komponen BOS', item.komponenBos],
      ['Dibayarkan Kepada', item.dibayarKepada],
      ['Tanggal Transaksi', formatTanggalIndo(item.tanggal, 'id-long')],
    ],
  });

  // Kotak nominal tegas sejajar garis atas & bawah sesuai pratinjau
  const amtY = getLastAutoTableY(doc, y + 66) + 6;
  doc.setFillColor(248, 250, 252);
  doc.rect(innerMarginX, amtY, pageWidth - innerMarginX * 2, 13, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(innerMarginX, amtY, pageWidth - innerMarginX, amtY);
  doc.line(innerMarginX, amtY + 13, pageWidth - innerMarginX, amtY + 13);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('JUMLAH UANG', innerMarginX + 5, amtY + 8.3);
  doc.setFontSize(13.5);
  doc.text(formatRupiah(item.jumlahBruto), pageWidth - innerMarginX - 5, amtY + 8.5, { align: 'right' });

  // Format tanda tangan sesuai contoh (nama tebal tanpa garis bawah):
  // Baris 1 (Atas Kanan): Penerima
  // Baris 2 (Langsung di bawahnya, berjajar): Kiri = Kepala Madrasah | Kanan = Lunas bayar Tanggal, ... / Bendahara
  const sigY = amtY + 24;
  const leftX = innerMarginX + 4;
  const rightX = pageWidth / 2 + 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(0, 0, 0);

  // Baris 1 Kanan: Penerima
  doc.text('Penerima', rightX, sigY);
  if (item.jumlahBruto > 5_000_000) {
    doc.setDrawColor(100, 116, 139);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.rect(rightX, sigY + 4, 32, 12);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Meterai Rp10.000', rightX + 16, sigY + 11, { align: 'center' });
    doc.setFontSize(9.8);
    doc.setTextColor(0, 0, 0);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(item.dibayarKepada || '_______________________', rightX, sigY + 23);

  // Baris 2 Berjajar: Kiri = Kepala Madrasah, Kanan = Lunas bayar Tanggal + Bendahara
  const row2Y = sigY + 38;
  doc.setFont('helvetica', 'normal');
  doc.text('Kepala Madrasah', leftX, row2Y + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaKepala || '_______________________', leftX, row2Y + 28);
  let bottomContentY = row2Y + 33;
  if (settings.tampilkanNip && settings.nipKepala) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(`NIP. ${settings.nipKepala}`, leftX, row2Y + 33);
    bottomContentY = row2Y + 37;
    doc.setFontSize(9.8);
  }

  doc.setFont('helvetica', 'normal');
  doc.text(`Lunas bayar Tanggal, ${formatTanggalIndo(item.tanggal, 'id-long')}`, rightX, row2Y);
  doc.text('Bendahara', rightX, row2Y + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaBendahara || '_______________________', rightX, row2Y + 28);
  if (settings.tampilkanNip && settings.nipBendahara) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(`NIP. ${settings.nipBendahara}`, rightX, row2Y + 33);
    bottomContentY = Math.max(bottomContentY, row2Y + 37);
  }

  // Catatan kaki di dalam bingkai kwitansi
  const footerY = Math.min(pageHeight - 16, bottomContentY + 12);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${settings.catatanKakiLaporan || 'Dicetak melalui Aplikasi BOSku Berkibar'} · Developer By Umar Izzularab`,
    pageWidth / 2,
    footerY,
    { align: 'center' },
  );

  doc.save(`Kwitansi_${item.nomorKwitansi.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export async function exportBkuPdf(
  entries: BkuEntry[],
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): Promise<void> {
  const doc = createConfiguredPdf(settings, 'landscape', printOpts);
  const logo = await resolveLogoForPdf(settings);
  const startY = buildHeaderPdf(
    doc,
    settings,
    'BUKU KAS UMUM (BKU) DANA BOS',
    `Tahun Anggaran ${settings.tahunAnggaran} · ${getTahapDisplay(settings.tahapBos)}`,
    logo,
  );

  let saldo = 0;
  let totalDebit = 0;
  let totalKredit = 0;
  const rows = entries.map((e, idx) => {
    totalDebit += e.debit || 0;
    totalKredit += e.kredit || 0;
    saldo += (e.debit || 0) - (e.kredit || 0);
    return [
      idx + 1,
      formatTanggalIndo(e.tanggal, 'id-short'),
      e.noBukti,
      e.kodeRekening || '-',
      e.uraian,
      e.metodeKas === 'bank' ? 'Bank' : 'Tunai',
      e.debit ? formatRupiah(e.debit) : '-',
      e.kredit ? formatRupiah(e.kredit) : '-',
      formatRupiah(saldo),
    ];
  });

  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY,
    margin: { left: 14, right: 14 },
    head: [['No', 'Tanggal', 'No. Bukti', 'Kode Rek.', 'Uraian', 'Kas', 'Debit', 'Kredit', 'Saldo']],
    body: rows,
    foot: [[
      { content: 'TOTAL / SALDO AKHIR', colSpan: 6, styles: { halign: 'right' } },
      { content: formatRupiah(totalDebit), styles: { halign: 'right' } },
      { content: formatRupiah(totalKredit), styles: { halign: 'right' } },
      { content: formatRupiah(saldo), styles: { halign: 'right' } },
    ]],
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 7.8, cellPadding: 2.3 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles, halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'center', cellWidth: 20 },
      5: { halign: 'center', cellWidth: 14 },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
    },
  });

  appendSignaturesPdf(doc, settings, getLastAutoTableY(doc, startY + 20));
  doc.save(`BKU_BOS_${settings.tahunAnggaran}.pdf`);
}

export async function exportRekapPdf(
  rekapKomponen: { komponen: string; anggaran: number; realisasi: number; sisa: number; persen: number }[],
  totals: { pagu: number; realisasi: number; saldo: number; ppn: number; pph21: number; pph22: number; pph23: number; pph42: number; totalPajak: number },
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): Promise<void> {
  const doc = createConfiguredPdf(settings, 'portrait', printOpts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const tahapLabel = getTahapDisplay(settings.tahapBos);
  const logo = await resolveLogoForPdf(settings);
  const startY = buildHeaderPdf(
    doc,
    settings,
    'LAPORAN REKAPITULASI REALISASI PENGGUNAAN DANA BOS',
    `Jenjang ${settings.jenjangMadrasah} (${settings.statusMadrasah === 'negeri' ? 'Negeri' : 'Swasta'}) · Tahun Anggaran ${settings.tahunAnggaran} · ${tahapLabel}`,
    logo,
    { marginX },
  );

  // Kotak ringkasan KPI sesuai pratinjau
  const cardGap = 3;
  const cardW = (pageWidth - marginX * 2 - cardGap * 3) / 4;
  const cardH = 14;
  const summaryCards = [
    { label: `Pagu / ERKAM ${tahapLabel}`, val: formatRupiah(totals.pagu), color: [15, 23, 42] as [number, number, number] },
    { label: 'Total Realisasi', val: formatRupiah(totals.realisasi), color: [6, 95, 70] as [number, number, number] },
    { label: 'Sisa Anggaran', val: formatRupiah(totals.saldo), color: [15, 23, 42] as [number, number, number] },
    { label: 'Total Pajak (K-3)', val: formatRupiah(totals.totalPajak), color: [180, 83, 9] as [number, number, number] },
  ];
  summaryCards.forEach((c, idx) => {
    const x = marginX + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, cardW, cardH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x + 2.5, startY + 4.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.text(c.val, x + 2.5, startY + 10.6);
  });

  const secAY = startY + cardH + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('A. Rekapitulasi per Komponen Penggunaan Dana (BAB IV.B Juknis 2067/2025)', marginX, secAY);

  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY: secAY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Komponen Penggunaan Dana BOS', 'Anggaran (Rp)', 'Realisasi (Rp)', 'Sisa (Rp)', 'Serapan']],
    body:
      rekapKomponen.length === 0
        ? [[{ content: 'Belum ada data realisasi untuk direkapitulasi.', colSpan: 6, styles: { halign: 'center', textColor: [100, 116, 139] } }]]
        : rekapKomponen.map((r, i) => [
            i + 1,
            r.komponen,
            formatRupiah(r.anggaran),
            formatRupiah(r.realisasi),
            formatRupiah(r.sisa),
            `${r.persen.toFixed(1)}%`,
          ]),
    foot: [[
      { content: `TOTAL ${tahapLabel.toUpperCase()}`, colSpan: 2, styles: { halign: 'right' } },
      { content: formatRupiah(totals.pagu), styles: { halign: 'right' } },
      { content: formatRupiah(totals.realisasi), styles: { halign: 'right', textColor: [6, 78, 59] } },
      { content: formatRupiah(totals.saldo), styles: { halign: 'right' } },
      { content: `${totals.pagu > 0 ? ((totals.realisasi / totals.pagu) * 100).toFixed(1) : '0.0'}%`, styles: { halign: 'right' } },
    ]],
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 7.8, cellPadding: 2.5 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', cellWidth: 17 },
    },
  });

  const taxY = getLastAutoTableY(doc, secAY + 40) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('B. Buku Pembantu Pajak (Formulir BOS K-3 / BOS-13)', marginX, taxY);

  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY: taxY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['PPN', 'PPh 21', 'PPh 22*', 'PPh 23', 'PPh 4(2)', 'Total Pajak']],
    body: [[
      formatRupiah(totals.ppn),
      formatRupiah(totals.pph21),
      formatRupiah(totals.pph22),
      formatRupiah(totals.pph23),
      formatRupiah(totals.pph42),
      { content: formatRupiah(totals.totalPajak), styles: { textColor: [146, 64, 14], fontStyle: 'bold' } },
    ]],
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 8, halign: 'right', fontStyle: 'bold', cellPadding: 2.8 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles, halign: 'right' },
  });

  const noteY = getLastAutoTableY(doc, taxY + 22) + 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    '*Berdasarkan Kepdirjen Pendis No. 2067 Tahun 2025 BAB VII.D.2, pembelian barang dana BOS dikecualikan dari pemungutan PPh Pasal 22 baik bagi madrasah negeri maupun swasta.',
    marginX,
    noteY,
    { maxWidth: pageWidth - marginX * 2 },
  );

  appendSignaturesPdf(doc, settings, noteY + 6);
  doc.save(`Rekapitulasi_LPJ_BOS_${tahapLabel.replace(/\s+/g, '_')}_${settings.tahunAnggaran}.pdf`);
}

export function exportExcelWorkbook(
  filename: string,
  sheets: { name: string; rows: Record<string, string | number>[] }[],
): void {
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => {
    const ws = XLSX.utils.json_to_sheet(s.rows.length > 0 ? s.rows : [{ Info: 'Belum ada data' }]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  });
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportAuditPdf(
  logs: AuditLog[],
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): void {
  const doc = createConfiguredPdf(settings, 'landscape', printOpts);
  const startY = buildHeaderPdf(doc, settings, 'RIWAYAT LOG AKTIVITAS AUDIT SISTEM', `Aplikasi BOSku Berkibar · TA ${settings.tahunAnggaran}`);
  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY,
    margin: { left: 14, right: 14 },
    head: [['No', 'Pengguna', 'Email', 'Peran', 'Aksi', 'Modul', 'Deskripsi']],
    body: logs.map((l, i) => [
      i + 1,
      l.actorName,
      l.actorEmail,
      l.actorRole.toUpperCase(),
      l.action.toUpperCase(),
      l.module,
      l.description,
    ]),
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 7.5, cellPadding: 2.2 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles },
    columnStyles: { 0: { halign: 'center', cellWidth: 9 } },
  });
  doc.save(`Audit_Log_BOSku_${settings.tahunAnggaran}.pdf`);
}

export async function exportNotaPdf(
  nota: NotaItem,
  settings: MadrasahSettings,
  printOpts?: Partial<PrintSettings>,
): Promise<void> {
  const doc = createConfiguredPdf(settings, 'portrait', printOpts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const logo = await resolveLogoForPdf(settings);
  const y = buildHeaderPdf(
    doc,
    settings,
    'LAMPIRAN NOTA PENJUALAN / FAKTUR',
    `No. Nota: ${nota.nomorNota} · ${nota.namaToko}`,
    logo,
    { marginX },
  );

  // Info toko dan tanggal sesuai pratinjau
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(nota.namaToko, marginX, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  let metaLeftY = y + 4;
  if (nota.alamatToko) {
    doc.text(nota.alamatToko, marginX, metaLeftY);
    metaLeftY += 4;
  }
  if (nota.npwpToko) {
    doc.text(`NPWP: ${nota.npwpToko}`, marginX, metaLeftY);
    metaLeftY += 4;
  }
  doc.text(`Tanggal: ${formatTanggalIndo(nota.tanggal, settings.formatTanggal)}`, pageWidth - marginX, y, { align: 'right' });
  if (nota.nomorKwitansi) {
    doc.text(`Ref. Kwitansi: ${nota.nomorKwitansi}`, pageWidth - marginX, y + 4, { align: 'right' });
  }

  const tableStartY = Math.max(metaLeftY, y + 8) + 2;
  autoTable(doc, {
    ...GRID_BASE_OPTIONS,
    startY: tableStartY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Nama Barang / Jasa', 'Qty', 'Harga', 'Subtotal']],
    body: nota.items.map((it, i) => [
      i + 1,
      it.namaBarang,
      `${it.qty} ${it.satuan}`,
      formatRupiah(it.hargaSatuan),
      formatRupiah(it.subtotal),
    ]),
    foot: [
      [{ content: 'Subtotal', colSpan: 4, styles: { halign: 'right', fontStyle: 'normal' } }, { content: formatRupiah(nota.subtotal), styles: { halign: 'right', fontStyle: 'normal' } }],
      [{ content: 'PPN / PPh', colSpan: 4, styles: { halign: 'right', fontStyle: 'normal' } }, { content: formatRupiah((nota.ppn || 0) + (nota.pph || 0)), styles: { halign: 'right', fontStyle: 'normal' } }],
      [{ content: 'Total Bersih', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } }, { content: formatRupiah(nota.totalAkhir), styles: { halign: 'right', fontStyle: 'bold', textColor: [6, 78, 59] } }],
    ],
    styles: { ...GRID_BASE_OPTIONS.styles, fontSize: 8.5, cellPadding: 2.6 },
    headStyles: { ...GRID_BASE_OPTIONS.headStyles },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      2: { halign: 'center', cellWidth: 24 },
      3: { halign: 'right', cellWidth: 32 },
      4: { halign: 'right', cellWidth: 32 },
    },
  });

  let afterTableY = getLastAutoTableY(doc, tableStartY + 40);
  if (nota.catatan) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Catatan: ${nota.catatan}`, marginX, afterTableY + 6);
    afterTableY += 8;
  }

  appendSignaturesPdf(doc, settings, afterTableY);
  doc.save(`Nota_${nota.nomorNota.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export function downloadErkamTemplateExcel(settings?: MadrasahSettings): void {
  const tahun = settings?.tahunAnggaran || '2026';
  const namaMadr = (settings?.namaMadrasah || 'MI ALMAARIF 06 TOYOMARTO').toUpperCase();
  const kab = (settings?.kabupaten || 'MALANG').toUpperCase();
  const prov = settings?.provinsi || 'Jawa Timur';

  const aoa: (string | number)[][] = [
    [`RENCANA KEGIATAN DAN ANGGARAN MADRASAH (RKAM) KEGIATAN T.A. ${tahun}`],
    [`Madr : ${namaMadr}`],
    ['Kec : Singosari'],
    [`Kab : ${kab}`],
    [`Prov : ${prov}`],
    [],
    ['No', 'Kode', 'Sumber Dana', 'Uraian', 'Koefisien', 'Harga', 'Pajak', 'Jumlah', 'Tahap I', 'Tahap II'],
    [1, '', 'APBN - BOS Tahap 1', '', '', '', '', '', '', ''],
    [2, '2.1', '', '1. Penyusunan Perangkat Pembelajaran', '', '', '', 384000, 384000, 0],
    [3, '2.1.10', '', 'A. Penyusunan Program Kesiswaan', '', '', '', 290000, 290000, 0],
    [4, '', '', '>-->> Spidol Board Marker | -', '5 dos', 58000, 0, 290000, 290000, 0],
    [5, '2.1.12', '', 'A. Penyusunan Perangkat Pembelajaran', '', '', '', 94000, 94000, 0],
    [6, '', '', '>-->> Plastik Bening | -', '2 pak', 47000, 0, 94000, 94000, 0],
    [7, '6.2', '', '2. Penyediaan Sarana dan Prasarana Pembelajaran', '', '', '', 1825000, 1825000, 0],
    [8, '6.2.10', '', 'B. Rehab Ringan Ruang kelas', '', '', '', 1825000, 1825000, 0],
    [9, '', '', '>-->> Upah Tukang/Jasa Service | -', '7 hari', 175000, 0, 1225000, 1225000, 0],
    [10, '', '', '>-->> Semen | -', '10 zak', 60000, 0, 600000, 600000, 0],
    [11, '8.2', '', '6. Penyediaan Beban Operasional Madrasah', '', '', '', 1548000, 1548000, 0],
    [12, '8.2.1', '', 'F. Penyediaan Beban Operasional Madrasah (ATK, listrik, telp, air, keamanan)', '', '', '', 1548000, 1548000, 0],
    [13, '', '', '>-->> Kertas HVS | -', '6 box', 258000, 0, 1548000, 1548000, 0],
    [14, '3.2', '', '9. Proses Pembelajaran dilaksanakan dengan tepat', '', '', '', 45657000, 45657000, 0],
    [15, '3.2.1', '', 'I. Pelaksanaan Kegiatan Belajar Mengajar', '', '', '', 45657000, 45657000, 0],
    [16, '', '', '>-->> Gaji/Honor Rutin PTK/Operator | -', '6 bulan', 7609500, 0, 45657000, 45657000, 0],
    ['Sub Total', '', '', '', '', '', '', 49414000, 49414000, 0],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 22 },
    { wch: 46 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan-eRKAM');
  XLSX.writeFile(wb, `Template_Laporan_eRKAM_${tahun}.xlsx`);
}

export interface ParsedErkamRow {
  kodeKegiatan: string;
  kodeRekening: string;
  uraianKegiatan: string;
  komponenBos: string;
  subKategori: string;
  satuan: string;
  volume: number;
  hargaSatuan: number;
  jumlahAnggaran: number;
  sumberDana: string;
  koefisienRaw?: string;
  pajak?: number;
  tahap1?: number;
  tahap2?: number;
}

const ARROW_MARKER_RE = /(?:^|\s)(?:>--+>>?|--+>>?|-+>>?|>>+)\s*/;

function cleanCell(val: unknown): string {
  return String(val ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeHeaderToken(val: unknown): string {
  return cleanCell(val)
    .toLowerCase()
    .replace(/\(\s*rp\.?\s*\)/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function cleanErkamDetailText(raw: string): string {
  const cleaned = cleanCell(raw);
  const arrowMatch = cleaned.match(ARROW_MARKER_RE);
  let text = arrowMatch && arrowMatch.index !== undefined
    ? cleaned.slice(arrowMatch.index + arrowMatch[0].length).trim()
    : cleaned;
  // Remove empty trailing "| -" placeholder used by e-RKAM PDF/Excel exports
  text = text.replace(/\s*\|\s*-?\s*$/, '').trim();
  // Tidy remaining "Name | Spec" into "Name — Spec"
  text = text.replace(/\s*\|\s*/g, ' — ').trim();
  return text;
}

function parseKoefisien(raw: unknown): { volume: number; satuan: string; rawText: string } {
  const rawText = cleanCell(raw);
  if (!rawText) return { volume: 1, satuan: 'Paket', rawText: '1 Paket' };

  // Handle compound Kemenag e-RKAM coefficients like "2 org x 12 bln" or "3 orang × 6 bulan"
  if (/[x×*]/i.test(rawText)) {
    const parts = rawText.split(/\s*[x×*]\s*/i).filter(Boolean);
    let totalVol = 1;
    let foundFactor = false;
    const unitParts: string[] = [];
    for (const part of parts) {
      const m = part.trim().match(/^([0-9]+(?:[.,][0-9]+)?)\s*(.*)$/);
      if (m) {
        const factor = parseIndoNumber(m[1]);
        if (factor > 0) {
          totalVol *= factor;
          foundFactor = true;
        }
        unitParts.push(part.trim());
      } else {
        unitParts.push(part.trim());
      }
    }
    if (foundFactor && totalVol > 0) {
      const roundedVol = Number.isInteger(totalVol) ? totalVol : Number(totalVol.toFixed(2));
      return {
        volume: Math.max(0.01, roundedVol),
        satuan: unitParts.join(' x ').slice(0, 40) || 'Paket',
        rawText,
      };
    }
  }

  const match = rawText.match(/^([0-9]+(?:[.,][0-9]+)?)\s*(.*)$/);
  if (!match) {
    return { volume: 1, satuan: rawText.slice(0, 40) || 'Paket', rawText };
  }
  const volume = Math.max(0.01, parseIndoNumber(match[1]) || 1);
  const satuan = match[2].trim().slice(0, 40) || 'Paket';
  return { volume, satuan, rawText };
}

/**
 * Maps official e-RKAM detail item & parent activity/program to
 * Kepdirjen Pendis No. 2067 Tahun 2025 BAB IV.B KOMPONEN_BOS_LIST.
 */
function mapErkamToKomponenBos(uraian: string, subKegiatan: string, program: string): string {
  const text = `${uraian} ${subKegiatan} ${program}`.toLowerCase();

  // 1.1 Honor Rutin GBPNS / Tendik Non-PNS
  if (/gaji\/honor rutin|honor rutin|gbpns|gaji guru/.test(text)) {
    return KOMPONEN_BOS_LIST[0];
  }
  // 1.3 Honor Operator EMIS / e-RKAM / IT
  if (/honor\s*(tidak rutin\s*)?(ptk\/)?operator|operator\s*(emis|erkam|e-rkam|it)/.test(text) && !/gaji/.test(text)) {
    return KOMPONEN_BOS_LIST[2];
  }
  // 1.2 Honor Kegiatan (Kepanitiaan / Narasumber / Ujian / TKA)
  if (/honor lainnya|honor tka|honor panitia|honor narasumber|honor pengawas|honor proktor|asesmen|ujian/.test(text)) {
    return KOMPONEN_BOS_LIST[1];
  }
  // 2.2.2 Non-Rutin Non-Fisik (Pelatihan Guru/Tendik & Potensi Siswa)
  if (/\bkkg\b|\bmgmp\b|\bkkks\b|\bmkks\b|pelatihan|workshop|peningkatan kompetensi|kompetensi guru|kompetensi kepala/.test(text)) {
    return KOMPONEN_BOS_LIST[5];
  }
  // 2.2.1 Non-Rutin Fisik (Pengadaan Baru, Rehab Ringan, Peralatan, Sanitasi, Buku)
  if (
    /rehab ringan|upah tukang|jasa service|semen|tegel|cat tembok|kuas|toilet|sanitasi|printer|monitor|komputer|proyektor|hard disk|processor|laptop|genset|solar panel|papan pajang|meja|kursi|bola kaki|bendera|buku\b|pengadaan|sarana dan prasarana pembelajaran|sarana dan prasarana pendukung/.test(
      text,
    )
  ) {
    return KOMPONEN_BOS_LIST[4];
  }
  // 4. Lain-lain (Administrasi Bank & Ongkos Kirim)
  if (/administrasi bank|biaya bank|ongkos kirim|ongkir/.test(text)) {
    return KOMPONEN_BOS_LIST[7];
  }
  // 3. Kegiatan Khusus (Kesehatan, Lingkungan Hidup, MBG)
  if (/makan bergizi|\bmbg\b|pandemi|lingkungan hidup|kesehatan|uks/.test(text)) {
    return KOMPONEN_BOS_LIST[6];
  }
  // Default: 2.1 Kegiatan Rutin (Operasional, ATK, Daya & Jasa, Pemeliharaan)
  return KOMPONEN_BOS_LIST[3];
}

function deriveKodeRekening(kodeKegiatan: string, komponenBos: string): string {
  if (komponenBos.startsWith('1.1')) return '5.1.02.02.01.0013';
  if (komponenBos.startsWith('1.2') || komponenBos.startsWith('1.3')) return '5.1.02.02.01.0003';
  if (komponenBos.startsWith('2.2.1')) return '5.2.02.05';
  if (komponenBos.startsWith('2.2.2')) return '5.1.02.04';
  if (komponenBos.startsWith('4.')) return '5.1.02.02';
  return kodeKegiatan ? `5.1.02 (${kodeKegiatan})`.slice(0, 40) : '5.1.02.01';
}

function isFooterOrStopRow(rowText: string): boolean {
  return /^(sub\s*total|total|jumlah\s*total|grand\s*total|mengetahui|ketua\s*komite(\s*madrasah)?|kepala\s*madrasah)$/i.test(
    rowText,
  );
}

/**
 * Pure parser operating on a 2D array of Excel/CSV sheet rows.
 * Supports:
 *  1. Official Kemenag Laporan e-RKAM layout (metadata header rows, No/Kode/Sumber Dana/Uraian/Koefisien/Harga/Pajak/Jumlah/Tahap I/Tahap II, hierarchical ">-->>" detail rows, "Sub Total" footer)
 *  2. Legacy/flat spreadsheet template (kode_kegiatan, uraian_kegiatan, volume, harga_satuan, jumlah_anggaran, ...)
 */
export function parseErkamSheetMatrix(matrix: unknown[][]): ParsedErkamRow[] {
  if (!matrix || matrix.length === 0) return [];

  // 1. Detect header row within first 30 rows
  let headerRowIdx = -1;
  let isOfficialErkam = false;
  let colMap = {
    no: -1,
    kode: -1,
    sumberDana: -1,
    uraian: -1,
    koefisien: -1,
    harga: -1,
    pajak: -1,
    jumlah: -1,
    tahap1: -1,
    tahap2: -1,
  };

  for (let i = 0; i < Math.min(matrix.length, 30); i++) {
    const row = matrix[i] || [];
    const tokens = row.map(normalizeHeaderToken);
    const hasUraian = tokens.some((t) => t === 'uraian' || t === 'uraiankegiatan');
    const hasKoef = tokens.some((t) => t === 'koefisien' || t === 'koef');
    const hasTahap1 = tokens.some((t) => t === 'tahapi' || t === 'tahap1');
    const hasSumberDana = tokens.some((t) => t === 'sumberdana');
    const hasJumlah = tokens.some((t) => t === 'jumlah' || t === 'jumlahanggaran' || t === 'total' || t === 'pagu');
    const hasHarga = tokens.some((t) => t === 'harga' || t === 'hargasatuan');

    if (hasUraian && (hasKoef || hasTahap1 || (hasSumberDana && hasHarga && hasJumlah))) {
      headerRowIdx = i;
      isOfficialErkam = true;
      tokens.forEach((t, cIdx) => {
        if (t === 'no' && colMap.no === -1) colMap.no = cIdx;
        else if ((t === 'kode' || t === 'kodekegiatan') && colMap.kode === -1) colMap.kode = cIdx;
        else if (t === 'sumberdana' && colMap.sumberDana === -1) colMap.sumberDana = cIdx;
        else if ((t === 'uraian' || t === 'uraiankegiatan') && colMap.uraian === -1) colMap.uraian = cIdx;
        else if ((t === 'koefisien' || t === 'koef') && colMap.koefisien === -1) colMap.koefisien = cIdx;
        else if ((t === 'harga' || t === 'hargasatuan') && colMap.harga === -1) colMap.harga = cIdx;
        else if (t === 'pajak' && colMap.pajak === -1) colMap.pajak = cIdx;
        else if ((t === 'jumlah' || t === 'jumlahanggaran' || t === 'total') && colMap.jumlah === -1) colMap.jumlah = cIdx;
        else if ((t === 'tahapi' || t === 'tahap1') && colMap.tahap1 === -1) colMap.tahap1 = cIdx;
        else if ((t === 'tahapii' || t === 'tahap2') && colMap.tahap2 === -1) colMap.tahap2 = cIdx;
      });
      break;
    }
  }

  // 2. Official Kemenag Laporan e-RKAM hierarchical parser
  if (isOfficialErkam && headerRowIdx >= 0) {
    const results: ParsedErkamRow[] = [];
    let currentSumberDana = 'APBN - BOS Tahap 1 & 2';
    let currentProgram = '';
    let currentKodeKegiatan = '';
    let currentSubKegiatan = '';

    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const noStr = colMap.no >= 0 ? cleanCell(row[colMap.no]) : '';
      const kodeStr = colMap.kode >= 0 ? cleanCell(row[colMap.kode]) : '';
      const sumberDanaStr = colMap.sumberDana >= 0 ? cleanCell(row[colMap.sumberDana]) : '';
      const uraianStr = colMap.uraian >= 0 ? cleanCell(row[colMap.uraian]) : '';
      const koefStr = colMap.koefisien >= 0 ? cleanCell(row[colMap.koefisien]) : '';
      const hargaVal = colMap.harga >= 0 ? parseIndoNumber(row[colMap.harga]) : 0;
      const pajakVal = colMap.pajak >= 0 ? parseIndoNumber(row[colMap.pajak]) : 0;
      const jumlahVal = colMap.jumlah >= 0 ? parseIndoNumber(row[colMap.jumlah]) : 0;
      const tahap1Val = colMap.tahap1 >= 0 ? parseIndoNumber(row[colMap.tahap1]) : 0;
      const tahap2Val = colMap.tahap2 >= 0 ? parseIndoNumber(row[colMap.tahap2]) : 0;

      // Skip blank rows
      if (!noStr && !kodeStr && !sumberDanaStr && !uraianStr && !koefStr && jumlahVal === 0 && hargaVal === 0) {
        continue;
      }

      // Stop / skip Sub Total and signature footer block
      if (
        isFooterOrStopRow(noStr) ||
        isFooterOrStopRow(kodeStr) ||
        isFooterOrStopRow(sumberDanaStr) ||
        isFooterOrStopRow(uraianStr)
      ) {
        if (/^(mengetahui|ketua\s*komite|kepala\s*madrasah)$/i.test(noStr || kodeStr || sumberDanaStr || uraianStr)) {
          break;
        }
        continue;
      }

      // Detect ">-->>" / "-->>" detail item marker (either in Uraian or shifted into Sumber Dana)
      const uraianIsArrow = ARROW_MARKER_RE.test(uraianStr);
      const sumberIsArrow = ARROW_MARKER_RE.test(sumberDanaStr);
      const hasDetailMarker = uraianIsArrow || sumberIsArrow;

      // Source of funds header row (e.g. "APBN - BOS Tahap 1")
      if (!kodeStr && !hasDetailMarker && sumberDanaStr && !koefStr && hargaVal === 0 && jumlahVal === 0) {
        currentSumberDana = sumberDanaStr;
        continue;
      }
      if (!kodeStr && !hasDetailMarker && /^apbn|^bos\s*tahap/i.test(sumberDanaStr) && !uraianStr) {
        currentSumberDana = sumberDanaStr;
        continue;
      }

      // Hierarchy group rows (Kode column populated, e.g., 2.1, 2.1.10, 6.2.10, 8.2.1)
      if (kodeStr && !hasDetailMarker) {
        const segs = kodeStr.split('.').filter(Boolean);
        if (segs.length <= 2) {
          currentProgram = uraianStr || sumberDanaStr;
          currentKodeKegiatan = kodeStr;
          currentSubKegiatan = '';
        } else {
          currentKodeKegiatan = kodeStr;
          currentSubKegiatan = uraianStr || sumberDanaStr;
        }
        continue;
      }

      // Detail / belanja row
      const rawDetailText = uraianIsArrow
        ? uraianStr
        : sumberIsArrow
          ? sumberDanaStr
          : uraianStr || sumberDanaStr;

      // Skip rows that have neither arrow marker nor koefisien/value
      if (!hasDetailMarker && !koefStr && !(hargaVal > 0 || jumlahVal > 0)) {
        continue;
      }

      const cleanedUraian = cleanErkamDetailText(rawDetailText);
      if (!cleanedUraian) continue;

      const koef = parseKoefisien(koefStr);
      const stageSum = Math.round(tahap1Val + tahap2Val);
      const total =
        jumlahVal > 0
          ? Math.round(jumlahVal)
          : stageSum > 0
            ? stageSum
            : Math.round(koef.volume * hargaVal);
      if (total <= 0) continue;

      const resolvedHarga =
        hargaVal > 0 ? Math.round(hargaVal) : koef.volume > 0 ? Math.round(total / koef.volume) : total;

      let resolvedSumber = currentSumberDana;
      const isFullYearMonthly =
        /\b(bulan|bln|ob|o\/b|org\/bln|orang\s*\/\s*bulan|orang\s*bulan)\b/i.test(koef.satuan) &&
        Math.round(koef.volume) >= 12;

      if (tahap1Val > 0 && tahap2Val > 0) {
        resolvedSumber = 'APBN - BOS Tahap 1 & 2';
      } else if (tahap2Val > 0 && tahap1Val === 0) {
        resolvedSumber = 'APBN - BOS Tahap 2';
      } else if (tahap1Val > 0 && tahap2Val === 0) {
        resolvedSumber = 'APBN - BOS Tahap 1';
      } else if (isFullYearMonthly) {
        resolvedSumber = 'APBN - BOS Tahap 1 & 2';
      } else if (!currentSumberDana) {
        resolvedSumber = 'APBN - BOS Tahap 1 & 2';
      }

      const komponenBos = mapErkamToKomponenBos(cleanedUraian, currentSubKegiatan, currentProgram);
      const kodeKegiatan = (currentKodeKegiatan || `ERK-${String(results.length + 1).padStart(3, '0')}`).slice(0, 40);

      results.push({
        kodeKegiatan,
        kodeRekening: deriveKodeRekening(currentKodeKegiatan, komponenBos),
        uraianKegiatan: cleanedUraian.slice(0, 260),
        komponenBos,
        subKategori: (currentSubKegiatan || currentProgram || 'Belanja Operasional').slice(0, 140),
        satuan: koef.satuan,
        volume: koef.volume,
        hargaSatuan: resolvedHarga,
        jumlahAnggaran: total,
        sumberDana: resolvedSumber.slice(0, 80),
        koefisienRaw: koef.rawText,
        pajak: Math.round(pajakVal),
        tahap1: Math.round(tahap1Val),
        tahap2: Math.round(tahap2Val),
      });
    }

    return results;
  }

  // 3. Fallback: flat spreadsheet template (e.g. legacy CSV/Excel)
  let flatHeaderIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const tokens = (matrix[i] || []).map(normalizeHeaderToken);
    if (tokens.some((t) => ['uraiankegiatan', 'uraian', 'kegiatan', 'namakegiatan', 'deskripsi', 'rincian'].includes(t))) {
      flatHeaderIdx = i;
      break;
    }
  }
  const headers = (matrix[flatHeaderIdx] || []).map(normalizeHeaderToken);
  const pickIdx = (candidates: string[]): number => headers.findIndex((h) => candidates.includes(h));

  const idxKode = pickIdx(['kodekegiatan', 'kodekeg', 'kdgiat', 'kode']);
  const idxRek = pickIdx(['koderekening', 'koderek', 'rekening', 'kdrek', 'akun']);
  const idxUraian = pickIdx(['uraiankegiatan', 'uraian', 'kegiatan', 'namakegiatan', 'deskripsi', 'rincian']);
  const idxKomp = pickIdx(['komponenbos', 'komponen', 'snp', 'standar']);
  const idxSub = pickIdx(['subkategori', 'subkegiatan', 'jenisbelanja', 'kategori']);
  const idxSatuan = pickIdx(['satuan', 'unit']);
  const idxVol = pickIdx(['volume', 'vol', 'qty', 'jumlahunit']);
  const idxKoef = pickIdx(['koefisien', 'koef']);
  const idxHarga = pickIdx(['hargasatuan', 'harga', 'tarif', 'satuanharga']);
  const idxTotal = pickIdx(['jumlahanggaran', 'total', 'pagu', 'jumlah', 'anggaran', 'nominal']);
  const idxSumber = pickIdx(['sumberdana', 'sumber', 'tahap']);
  const idxPajak = pickIdx(['pajak']);
  const idxT1 = pickIdx(['tahapi', 'tahap1']);
  const idxT2 = pickIdx(['tahapii', 'tahap2']);

  const flatRows: ParsedErkamRow[] = [];
  for (let r = flatHeaderIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const uraianRaw = idxUraian >= 0 ? cleanCell(row[idxUraian]) : '';
    const uraian = cleanErkamDetailText(uraianRaw);
    if (!uraian || isFooterOrStopRow(uraian)) continue;

    const koef = idxKoef >= 0 ? parseKoefisien(row[idxKoef]) : null;
    const volume =
      idxVol >= 0
        ? Math.max(1, parseIndoNumber(row[idxVol]) || 1)
        : koef?.volume ?? 1;
    const satuan =
      (idxSatuan >= 0 ? cleanCell(row[idxSatuan]) : '') || koef?.satuan || 'Paket';
    const hargaSatuan = idxHarga >= 0 ? parseIndoNumber(row[idxHarga]) : 0;
    const totalRaw = idxTotal >= 0 ? parseIndoNumber(row[idxTotal]) : 0;
    const jumlahAnggaran = totalRaw > 0 ? Math.round(totalRaw) : Math.round(volume * hargaSatuan);
    if (jumlahAnggaran <= 0) continue;

    const resolvedHarga =
      hargaSatuan > 0 ? Math.round(hargaSatuan) : volume > 0 ? Math.round(jumlahAnggaran / volume) : jumlahAnggaran;
    const kodeKegiatan = (idxKode >= 0 ? cleanCell(row[idxKode]) : '') || `ERK-${String(flatRows.length + 1).padStart(3, '0')}`;
    const subKategori = (idxSub >= 0 ? cleanCell(row[idxSub]) : '') || 'Belanja Operasional';
    const komponenBos =
      (idxKomp >= 0 ? cleanCell(row[idxKomp]) : '') || mapErkamToKomponenBos(uraian, subKategori, '');

    flatRows.push({
      kodeKegiatan: kodeKegiatan.slice(0, 40),
      kodeRekening: ((idxRek >= 0 ? cleanCell(row[idxRek]) : '') || deriveKodeRekening(kodeKegiatan, komponenBos)).slice(0, 40),
      uraianKegiatan: uraian.slice(0, 260),
      komponenBos: komponenBos.slice(0, 140),
      subKategori: subKategori.slice(0, 140),
      satuan: satuan.slice(0, 40),
      volume,
      hargaSatuan: resolvedHarga,
      jumlahAnggaran,
      sumberDana: ((idxSumber >= 0 ? cleanCell(row[idxSumber]) : '') || 'APBN - BOS Tahap 1 & 2').slice(0, 80),
      koefisienRaw: `${volume} ${satuan}`,
      pajak: idxPajak >= 0 ? Math.round(parseIndoNumber(row[idxPajak])) : 0,
      tahap1: idxT1 >= 0 ? Math.round(parseIndoNumber(row[idxT1])) : 0,
      tahap2: idxT2 >= 0 ? Math.round(parseIndoNumber(row[idxT2])) : 0,
    });
  }

  return flatRows;
}

export async function parseErkamFile(file: File): Promise<ParsedErkamRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
    const parsed = parseErkamSheetMatrix(matrix);
    if (parsed.length > 0) return parsed;
  }

  // Fallback for Indonesian Excel CSV files using semicolon delimiter
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(buf);
    if (text.includes(';')) {
      const wbSemi = XLSX.read(text, { type: 'string', FS: ';' });
      for (const sheetName of wbSemi.SheetNames) {
        const sheet = wbSemi.Sheets[sheetName];
        if (!sheet) continue;
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
          raw: true,
        });
        const parsed = parseErkamSheetMatrix(matrix);
        if (parsed.length > 0) return parsed;
      }
    }
  }

  return [];
}

export function exportErkamExcel(items: ErkamItem[], settings: MadrasahSettings): void {
  const totalAnggaran = items.reduce((s, e) => s + (e.jumlahAnggaran || 0), 0);
  const aoa: (string | number)[][] = [
    [`RENCANA KEGIATAN DAN ANGGARAN MADRASAH (RKAM) KEGIATAN T.A. ${settings.tahunAnggaran}`],
    [`Madr : ${settings.namaMadrasah.toUpperCase()}`],
    [`Kab : ${(settings.kabupaten || '-').toUpperCase()}`],
    [`Prov : ${settings.provinsi || '-'}`],
    [],
    ['No', 'Kode', 'Sumber Dana', 'Uraian', 'Koefisien', 'Harga', 'Pajak', 'Jumlah', 'Realisasi', 'Sisa', 'Komponen BOS', 'Status'],
    ...items.map((e, i) => [
      i + 1,
      e.kodeKegiatan,
      e.sumberDana || `BOS ${getTahapDisplay(settings.tahapBos)}`,
      e.uraianKegiatan,
      `${e.volume} ${e.satuan}`,
      e.hargaSatuan,
      0,
      e.jumlahAnggaran,
      e.realisasiJumlah,
      Math.max(0, e.jumlahAnggaran - e.realisasiJumlah),
      e.komponenBos,
      e.status,
    ]),
    ['Sub Total', '', '', '', '', '', '', totalAnggaran, items.reduce((s, e) => s + (e.realisasiJumlah || 0), 0), Math.max(0, totalAnggaran - items.reduce((s, e) => s + (e.realisasiJumlah || 0), 0)), '', ''],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 22 },
    { wch: 44 },
    { wch: 14 },
    { wch: 14 },
    { wch: 8 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 36 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'ERKAM');
  XLSX.writeFile(wb, `ERKAM_${settings.tahunAnggaran}.xlsx`);
}
