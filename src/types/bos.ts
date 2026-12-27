import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'madrasah';
export type UserStatus = 'active' | 'inactive';

export type TaxCategory =
  | 'non_pajak'
  | 'barang_ppn_only'
  | 'barang_ppn_pph22'
  | 'jasa_pph23'
  | 'honor_pph21_final5'
  | 'honor_pph21_narasumber'
  | 'honor_pph21_gol3'
  | 'honor_pph21_gol4'
  | 'honor_pph21'
  | 'sewa_pph4_2'
  | 'konstruksi_kecil_pph4_2'
  | 'konstruksi_non_kualifikasi_pph4_2'
  | 'manual';

export type PaymentMethod = 'tunai' | 'transfer' | 'giro';
export type KwitansiStatus = 'draft' | 'lunas' | 'terverifikasi';
export type ErkamStatus = 'belum_terealisasi' | 'sebagian' | 'selesai';
export type NotaStatus = 'valid' | 'revisi';
export type BkuJenis =
  | 'penerimaan'
  | 'pengeluaran'
  | 'pajak_pungut'
  | 'pajak_setor'
  | 'tarik_tunai'
  | 'setor_bank';
export type KasMetode = 'tunai' | 'bank';
export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'import'
  | 'export'
  | 'login'
  | 'settings'
  | 'role_change';
export type NotifType = 'transaksi' | 'pajak' | 'erkam' | 'sistem';

export type NavTab =
  | 'dashboard'
  | 'pendapatan'
  | 'erkam'
  | 'kwitansi'
  | 'penerima'
  | 'nota'
  | 'dokumentasi'
  | 'bku'
  | 'laporan'
  | 'panduan'
  | 'audit'
  | 'users'
  | 'backup'
  | 'settings';

export type PenerimaKategori = 'toko' | 'guru' | 'tendik' | 'tukang' | 'jasa' | 'lainnya';

export interface PenerimaItem {
  id: string;
  nama: string;
  kategori: PenerimaKategori;
  alamat: string;
  npwp: string;
  telepon: string;
  catatan: string;
  createdAt: number;
}

export type MadrasahStatus = 'negeri' | 'swasta';
export type MadrasahJenjang = 'RA' | 'MI' | 'MTs' | 'MA/MAK';
export type TahapBos =
  | 'Triwulan I'
  | 'Triwulan II'
  | 'Triwulan III'
  | 'Triwulan IV'
  | 'Tahap I'
  | 'Tahap II'
  | 'Tahunan';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  madrasahName: string;
  status: UserStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MadrasahSettings {
  ownerId: string;
  namaMadrasah: string;
  statusMadrasah: MadrasahStatus;
  jenjangMadrasah: MadrasahJenjang;
  nsm: string;
  npsn: string;
  alamat: string;
  kabupaten: string;
  provinsi: string;
  namaKepala: string;
  nipKepala: string;
  namaBendahara: string;
  nipBendahara: string;
  logoUrl: string;
  kopBaris1: string;
  kopBaris2: string;
  kopBaris3: string;
  tahunAnggaran: string;
  tahapBos: TahapBos;
  paguAnggaran: number;
  ppnRate: number;
  pph21Rate: number;
  pph22Rate: number;
  pph23Rate: number;
  pph4Ayat2Rate: number;
  nomorAwalKwitansi: string;
  formatTanggal: 'id-long' | 'id-short' | 'iso';
  tampilkanNip: boolean;
  tampilkanLogoKop: boolean;
  ukuranKertas: 'A4' | 'F4';
  catatanKakiLaporan: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ErkamItem {
  id: string;
  ownerId: string;
  kodeKegiatan: string;
  kodeRekening: string;
  uraianKegiatan: string;
  komponenBos: string;
  subKategori: string;
  satuan: string;
  volume: number;
  hargaSatuan: number;
  jumlahAnggaran: number;
  realisasiJumlah: number;
  sumberDana: string;
  status: ErkamStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface KwitansiItem {
  id: string;
  ownerId: string;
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
  kategoriPajak: TaxCategory;
  jumlahBruto: number;
  ppn: number;
  pph21: number;
  pph22: number;
  pph23: number;
  pph4Ayat2: number;
  totalPajak: number;
  jumlahNetto: number;
  metodeBayar: PaymentMethod;
  sumberDana: string;
  status: KwitansiStatus;
  dibuatOleh: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotaLineItem {
  namaBarang: string;
  qty: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

export interface NotaItem {
  id: string;
  ownerId: string;
  nomorNota: string;
  kwitansiId: string;
  nomorKwitansi: string;
  tanggal: string;
  namaToko: string;
  alamatToko: string;
  teleponToko: string;
  npwpToko: string;
  items: NotaLineItem[];
  subtotal: number;
  ppn: number;
  pph: number;
  totalAkhir: number;
  catatan: string;
  status: NotaStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BkuEntry {
  id: string;
  ownerId: string;
  tanggal: string;
  noBukti: string;
  kodeRekening: string;
  uraian: string;
  jenis: BkuJenis;
  debit: number;
  kredit: number;
  metodeKas: KasMetode;
  refKwitansiId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  module: string;
  entityId: string;
  description: string;
  createdAt?: Timestamp | null;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  type: NotifType;
  isRead: boolean;
  refModule: string;
  createdAt?: Timestamp | null;
}

export const DEFAULT_LOGO_URL = '/src/assets/images/bosku_logo_emblem_1798285018019.jpg';
export const LOGIN_ILLUSTRATION_URL = '/src/assets/images/login_finance_illustration_1798285017473.jpg';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'zaeymar@gmail.com';

/**
 * Ruang Lingkup Komponen Penggunaan Dana BOP & BOS
 * sesuai Kepdirjen Pendis Nomor 2067 Tahun 2025 (BAB IV.B, hlm. 28–44)
 */
export const KOMPONEN_BOS_LIST: string[] = [
  '1.1 Honor Rutin GBPNS / Tendik Non-PNS',
  '1.2 Honor Kegiatan (Kepanitiaan / Narasumber / Ujian)',
  '1.3 Honor Operator EMIS / e-RKAM / IT',
  '2.1 Kegiatan Rutin (Operasional, ATK, Daya & Jasa, Pemeliharaan)',
  '2.2.1 Non-Rutin Fisik (Pengadaan Baru, WC/Sanitasi, Sewa, Rehab Ringan)',
  '2.2.2 Non-Rutin Non-Fisik (Pelatihan Guru/Tendik & Potensi Siswa)',
  '3. Kegiatan Khusus (Kesehatan, Lingkungan Hidup, Pendamping MBG)',
  '4. Lain-lain (Administrasi Bank & Ongkos Kirim Online)',
];

export const DEFAULT_SETTINGS = (ownerId: string, madrasahName?: string): MadrasahSettings => ({
  ownerId,
  namaMadrasah: madrasahName || 'MI Almaarif 06 Toyomarto',
  statusMadrasah: 'swasta',
  jenjangMadrasah: 'MI',
  nsm: '111235070247',
  npsn: '60715247',
  alamat: 'Jl. Raya Toyomarto, Kec. Singosari, Kab. Malang',
  kabupaten: 'Malang',
  provinsi: 'Jawa Timur',
  namaKepala: 'Ahmad Syaikhu, S.Pd.I',
  nipKepala: '',
  namaBendahara: 'Moh. Umar Jaelani, S.Pd.I',
  nipBendahara: '',
  logoUrl: DEFAULT_LOGO_URL,
  kopBaris1: 'YAYASAN PENDIDIKAN ALMAARIF SINGOSARI',
  kopBaris2: 'MADRASAH IBTIDAIYAH ALMAARIF 06 TOYOMARTO',
  kopBaris3: 'Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur',
  tahunAnggaran: '2026',
  tahapBos: 'Tahap I',
  paguAnggaran: 0,
  ppnRate: 11,
  pph21Rate: 5,
  pph22Rate: 0, // Dikecualikan berdasarkan Kepdirjen Pendis No. 2067 Tahun 2025 BAB VII.D.2
  pph23Rate: 2,
  pph4Ayat2Rate: 10,
  nomorAwalKwitansi: 'KWT/BOS/2026/',
  formatTanggal: 'id-long',
  tampilkanNip: false,
  tampilkanLogoKop: true,
  ukuranKertas: 'A4',
  catatanKakiLaporan:
    'Dokumen LPJ disusun sesuai Juknis Pengelolaan BOP & BOS (Kepdirjen Pendis No. 2067 Tahun 2025).',
});

export interface TaxRuleGuide {
  id: string;
  kategori: string;
  jenisPajak: string;
  tarif: string;
  ambangBatas: string;
  batasBayarLapor: string;
  contohBelanja: string;
  keterangan: string;
}

/**
 * Panduan Perpajakan Dana BOP & BOS
 * sesuai Kepdirjen Pendis Nomor 2067 Tahun 2025 (BAB VII, hlm. 60–80)
 */
export const TAX_RULES_GUIDE: TaxRuleGuide[] = [
  {
    id: 'tax-pph22',
    kategori: 'Pembelian Barang (BOS)',
    jenisPajak: 'PPh Pasal 22 (DIKECUALIKAN)',
    tarif: '0% — Dikecualikan bagi Madrasah Negeri maupun Swasta',
    ambangBatas: 'Seluruh pembelian barang sumber dana BOS (BAB VII.D.2, hlm. 67)',
    batasBayarLapor: 'Jika ada kasus khusus: Bayar hari yang sama · Lapor tgl 20 bulan berikutnya',
    contohBelanja: 'Pembelian ATK, peralatan IT, sarana prasarana pembelajaran',
    keterangan:
      'Sesuai Kepdirjen Pendis No. 2067 Tahun 2025 BAB VII huruf D angka 2: "Pembayaran untuk pembelian barang sehubungan penggunaan dana BOS dikecualikan dari pemungutan PPh Pasal 22 baik untuk madrasah negeri maupun swasta."',
  },
  {
    id: 'tax-ppn',
    kategori: 'Pembelian BKP/JKP dari PKP',
    jenisPajak: 'PPN (Pajak Pertambahan Nilai)',
    tarif: 'Tarif efektif 11% (12% khusus kategori barang mewah · hlm. 72)',
    ambangBatas: 'Tidak dipungut untuk pembayaran ≤ Rp2.000.000 (tidak dipecah-pecah)',
    batasBayarLapor: 'Bayar tgl 7 bulan berikutnya · Lapor akhir bulan berikutnya (SPT 1107-PUT)',
    contohBelanja: 'Pengadaan komputer, proyektor, meja/kursi, bahan habis pakai dari PKP ber-e-Faktur',
    keterangan:
      'Madrasah Negeri wajib pungut PPN jika penyedia PKP + e-Faktur. Madrasah Swasta bukan wajib pungut PPN, namun tetap membayar PPN yang dipungut penjual PKP. Jika transaksi dengan Non-PKP, wajib melampirkan Surat Pernyataan Bukan PKP bermeterai Rp10.000. Buku pelajaran umum, agama & kitab suci dibebaskan PPN.',
  },
  {
    id: 'tax-pph21',
    kategori: 'Honorarium / Upah / Narasumber',
    jenisPajak: 'PPh Pasal 21',
    tarif: 'Panitia/Tambahan: 5% final · Narasumber eksternal Non-ASN: 50% × Bruto × 5% (2,5%) · PNS Gol I–II: 0%, III: 5%, IV: 15% · Non-NPWP +20%',
    ambangBatas: 'Honor rutin non-ASN: (Bruto − PTKP Rp4.500.000/bln) × tarif · Harian lepas: (Bruto − Rp450.000/hari) × 5%',
    batasBayarLapor: 'Bayar tgl 10 bulan berikutnya · Lapor tgl 20 bulan berikutnya',
    contohBelanja: 'Honor GBPNS, Bendahara BOS, pelatih ekstrakurikuler, narasumber eksternal, operator non-ASN, pengawas ujian',
    keterangan:
      'Guru/Tendik ASN tidak diperkenankan menerima honor rutin maupun sebagai narasumber; hanya dapat menerima honor sebagai panitia kegiatan (5% final).',
  },
  {
    id: 'tax-pph23',
    kategori: 'Belanja Jasa & Sewa Non-Bangunan',
    jenisPajak: 'PPh Pasal 23',
    tarif: '2% dari jumlah bruto (4% atau 100% lebih tinggi jika tanpa NPWP)',
    ambangBatas: 'Tanpa batas minimal transaksi · 15% untuk hadiah/penghargaan selain PPh 21',
    batasBayarLapor: 'Bayar tgl 10 bulan berikutnya · Lapor tgl 20 bulan berikutnya',
    contohBelanja: 'Jasa servis AC/komputer, cetak banner/spanduk, katering/tata boga, website, kebersihan, sewa peralatan/kendaraan',
    keterangan:
      'Jasa boga/katering (bukan rumah makan/toko langsung) termasuk objek PPh 23 dan merupakan Non-JKP (bebas PPN). Daftar lengkap sesuai PMK-141/PMK.03/2015.',
  },
  {
    id: 'tax-pph42',
    kategori: 'Sewa Tanah/Bangunan & Konstruksi',
    jenisPajak: 'PPh Final Pasal 4 Ayat (2)',
    tarif: 'Sewa tanah/bangunan: 10% · Konstruksi pelaksana kecil: 2% · Tanpa kualifikasi: 4% · Lainnya: 3% · Perencana/pengawas: 4% / 6%',
    ambangBatas: 'Berlaku untuk seluruh nilai transaksi sewa gedung atau jasa konstruksi',
    batasBayarLapor: 'Bayar tgl 10 bulan berikutnya · Lapor tgl 20 bulan berikutnya',
    contohBelanja: 'Sewa aula/gedung kegiatan madrasah, pekerjaan rehabilitasi ringan oleh penyedia jasa konstruksi',
    keterangan: 'Bersifat final dan wajib disetorkan dengan kode billing DJP.',
  },
  {
    id: 'tax-meterai',
    kategori: 'Bea Meterai Dokumen Keuangan',
    jenisPajak: 'Bea Meterai (Rp10.000)',
    tarif: 'Rp10.000 per dokumen yang memenuhi syarat',
    ambangBatas: 'Kwitansi/bukti penerimaan uang dengan nilai nominal lebih dari Rp5.000.000',
    batasBayarLapor: 'Ditempel / e-Meterai saat penandatanganan dokumen',
    contohBelanja: 'Kwitansi > Rp5.000.000, Surat Pernyataan Non-PKP, SPTJM, Perjanjian Kerja Sama (PKS)',
    keterangan:
      'Berdasarkan BAB VII huruf I (hlm. 74): dokumen yang menyatakan jumlah uang > Rp5.000.000 wajib dibubuhi bea meterai Rp10.000.',
  },
];

export interface ForbiddenGuideItem {
  id: string;
  nomor: string;
  kategori:
    | 'Keuangan & Pengelolaan'
    | 'Pengadaan & Aset'
    | 'Kegiatan Non-Prioritas'
    | 'Honor & Pembukuan';
  judul: string;
  penjelasan: string;
  tingkat: 'Larangan Mutlak' | 'Wajib Dipatuhi';
  rujukan: string;
}

/**
 * 14 Larangan Resmi BAB IV.C + Larangan Tambahan BAB II, IV.B, dan VI
 * sesuai Kepdirjen Pendis Nomor 2067 Tahun 2025
 */
export const FORBIDDEN_BOS_GUIDES: ForbiddenGuideItem[] = [
  {
    id: 'l-1',
    nomor: '01',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Membiayai Operasional Penyelenggara Madrasah (Yayasan)',
    penjelasan: 'Dilarang membiayai operasional dan/atau kegiatan/keperluan penyelenggara madrasah (yayasan).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 1',
  },
  {
    id: 'l-2',
    nomor: '02',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Disimpan dengan Maksud Dibungakan',
    penjelasan: 'Dana BOP/BOS dilarang disimpan dalam jangka waktu tertentu dengan maksud memperoleh bunga bank.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 2',
  },
  {
    id: 'l-3',
    nomor: '03',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Disimpan di Rekening Pribadi',
    penjelasan: 'Dana BOP/BOS wajib berada pada rekening resmi madrasah/BPP dan dilarang keras disimpan di rekening pribadi.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 3',
  },
  {
    id: 'l-4',
    nomor: '04',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Dipinjamkan kepada Pihak Lain',
    penjelasan: 'Dana BOP/BOS dilarang dipinjamkan kepada pihak lain dengan alasan apa pun.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 4',
  },
  {
    id: 'l-5',
    nomor: '05',
    kategori: 'Pengadaan & Aset',
    judul: 'Membeli Software Pelaporan Keuangan BOP/BOS',
    penjelasan: 'Dilarang membeli perangkat lunak (software) atau aplikasi pelaporan keuangan BOP/BOS atau software sejenis.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 5',
  },
  {
    id: 'l-6',
    nomor: '06',
    kategori: 'Kegiatan Non-Prioritas',
    judul: 'Studi Banding, Karya Wisata, dan Kegiatan Non-Prioritas',
    penjelasan: 'Dilarang membiayai kegiatan yang tidak menjadi prioritas RA/Madrasah, antara lain studi banding, karya wisata, dan sejenisnya.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 6',
  },
  {
    id: 'l-7',
    nomor: '07',
    kategori: 'Kegiatan Non-Prioritas',
    judul: 'Pakaian, Seragam, atau Sepatu Pribadi (Bukan Inventaris)',
    penjelasan: 'Dilarang membeli pakaian, seragam, atau sepatu bagi guru atau peserta didik untuk kepentingan pribadi (bukan inventaris).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 7',
  },
  {
    id: 'l-8',
    nomor: '08',
    kategori: 'Pengadaan & Aset',
    judul: 'Rehabilitasi Sarpras Rusak Sedang dan Rusak Berat',
    penjelasan: 'Dana BOS hanya boleh membiayai pemeliharaan/rehab ringan (komponen non-struktural: atap, plafon, lantai, dinding pengisi).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 8',
  },
  {
    id: 'l-9',
    nomor: '09',
    kategori: 'Pengadaan & Aset',
    judul: 'Membangun Gedung atau Ruangan Baru',
    penjelasan: 'Dilarang membangun gedung atau ruang kelas/perpustakaan baru (pengecualian khusus: toilet/WC & sanitasi sesuai kebutuhan).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 9',
  },
  {
    id: 'l-10',
    nomor: '10',
    kategori: 'Pengadaan & Aset',
    judul: 'Membeli Lembar Kerja Siswa (LKS)',
    penjelasan: 'Dilarang menggunakan dana BOP/BOS untuk membeli Lembar Kerja Siswa (LKS).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 10',
  },
  {
    id: 'l-11',
    nomor: '11',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Membeli Saham atau Instrumen Investasi',
    penjelasan: 'Dilarang menggunakan dana BOP/BOS untuk membeli saham atau instrumen investasi sejenis.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 11',
  },
  {
    id: 'l-12',
    nomor: '12',
    kategori: 'Kegiatan Non-Prioritas',
    judul: 'Upacara Peringatan Hari Besar Nasional & Keagamaan',
    penjelasan: 'Dilarang membiayai penyelenggaraan upacara peringatan hari besar nasional maupun upacara/acara keagamaan.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 12',
  },
  {
    id: 'l-13',
    nomor: '13',
    kategori: 'Kegiatan Non-Prioritas',
    judul: 'Haflah, Pelepasan/Wisuda & Hadiah Non-Mutu',
    penjelasan: 'Dilarang membiayai haflah, pelepasan/wisuda peserta didik, serta pembelian hadiah yang tidak mendukung peningkatan mutu dan kompetensi.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 13',
  },
  {
    id: 'l-14',
    nomor: '14',
    kategori: 'Keuangan & Pengelolaan',
    judul: 'Pembiayaan Ganda (Double Accounting)',
    penjelasan: 'Dilarang membiayai kegiatan yang telah dibiayai secara penuh dari sumber pendanaan lain (APBN/APBD/DIPA/K/L lain).',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.C poin 14',
  },
  {
    id: 'l-15',
    nomor: '15',
    kategori: 'Honor & Pembukuan',
    judul: 'Honor PNS, Koreksi/Penyusunan Soal PTS/PAS/PAT/Harian',
    penjelasan: 'Dilarang membayar honor/gaji PNS, narasumber dari internal madrasah/Kemenag, panitia PTS & Penilaian Harian, serta koreksi/penyusunan soal PAS/PAT/PTS/Harian.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB IV.B.2 (1.1–1.3)',
  },
  {
    id: 'l-16',
    nomor: '16',
    kategori: 'Honor & Pembukuan',
    judul: 'Pembukuan Ditulis Tangan atau Dicatat Sebelum Dana Cair',
    penjelasan: 'Pembukuan wajib menggunakan komputer/e-RKAM, dicetak per bulan (termasuk nihil), dan dilarang mencatat realisasi apabila dana BOP/BOS belum diterima.',
    tingkat: 'Wajib Dipatuhi',
    rujukan: 'BAB VI.A poin 1',
  },
  {
    id: 'l-17',
    nomor: '17',
    kategori: 'Honor & Pembukuan',
    judul: 'Honor Rutin Non-ASN Melebihi 60% Tanpa Persetujuan Kemenag',
    penjelasan: 'Gaji/honor rutin pegawai non-ASN beserta BPJS yang melebihi 60% total BOS/tahun wajib mendapat persetujuan Kepala Kantor Kemenag Kab/Kota.',
    tingkat: 'Wajib Dipatuhi',
    rujukan: 'BAB IV.A poin 7',
  },
  {
    id: 'l-18',
    nomor: '18',
    kategori: 'Pengadaan & Aset',
    judul: 'Memaksa Pengadaan / Menjadi Distributor / Memecah Nota',
    penjelasan: 'Tim pengelola dilarang memaksa pembelian atau bertindak sebagai distributor/pengecer, serta dilarang memecah transaksi > Rp2.000.000 untuk menghindari PPN.',
    tingkat: 'Larangan Mutlak',
    rujukan: 'BAB II.D & BAB VII.G.3',
  },
];

export const PROHIBITED_KEYWORDS = [
  'yayasan',
  'lks',
  'lembar kerja siswa',
  'saham',
  'wisata',
  'study tour',
  'studi banding',
  'karya wisata',
  'haflah',
  'wisuda',
  'pelepasan',
  'rehab berat',
  'rusak berat',
  'rusak sedang',
  'gedung baru',
  'ruang kelas baru',
  'pembangunan ruang',
  'seragam pribadi',
  'software pelaporan',
  'aplikasi bos',
  'upacara hari besar',
  'koreksi soal',
  'penyusunan soal pts',
  'penyusunan soal pas',
  'penyusunan soal pat',
  'honor pns',
  'bunga bank',
  'pinjaman',
];

/**
 * Checks if an expenditure description matches any prohibited BOS category
 * under Kepdirjen Pendis No. 2067 Tahun 2025.
 */
export function detectProhibitedKeyword(text: string): string | null {
  const lower = (text || '').toLowerCase();
  for (const kw of PROHIBITED_KEYWORDS) {
    if (lower.includes(kw)) return kw;
  }
  return null;
}

export const JUKNIS_LIMITS = {
  maxHonorRatioPct: 60, // BAB IV.A poin 7
  minQuarterRealizationPct: 80, // BAB III.D poin 1.c.2
  ppnThreshold: 2_000_000, // BAB VII.G poin 3.a
  meteraiThreshold: 5_000_000, // BAB VII.I poin 3.g
  spekTeknisThreshold: 10_000_000, // BAB V.B.1.a.1
  epurchasingDirectMax: 50_000_000, // BAB V.B.2.b.1
  epurchasingNegotiationMax: 200_000_000, // BAB V.B.2.b.2
  minEpurchasingPct: 30, // BAB V.A poin 2
  minUmkmPct: 40, // BAB V.A poin 3
};

export const BOS_HELP_DESK = {
  website: 'https://pendis.kemenag.go.id/ditkskkmadrasah',
  email: 'kelembagaankerjasama@madrasah.kemenag.go.id',
  whatsapp: '0811-1968-6999',
  formatSurat: 'https://bos.kemenag.go.id/formatsurat',
  erkamGuide: 'https://mrc.kemenag.go.id/?p=757',
};

export interface SatuanBiayaItem {
  provinsi: string;
  kabKota: string;
  mi: number;
  mts: number;
  ma: number;
  highlight?: boolean;
}

/**
 * Cuplikan Satuan Biaya BOS Majemuk Tahun 2025/2026 per peserta didik/tahun
 * Sumber: Lampiran BOS-14 Kepdirjen Pendis Nomor 2067 Tahun 2025 (hlm. 90–106)
 * BOP RA berlaku nasional Rp600.000/siswa/tahun (BAB III.B, hlm. 21)
 */
export const SATUAN_BIAYA_BOS_DATA: SatuanBiayaItem[] = [
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Malang', mi: 950000, mts: 1160000, ma: 1590000, highlight: true },
  { provinsi: 'Jawa Timur', kabKota: 'Kota Malang', mi: 900000, mts: 1100000, ma: 1500000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kota Batu', mi: 900000, mts: 1110000, ma: 1510000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Pasuruan', mi: 920000, mts: 1130000, ma: 1540000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kota Pasuruan', mi: 900000, mts: 1100000, ma: 1510000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Sidoarjo', mi: 1030000, mts: 1260000, ma: 1720000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kota Surabaya', mi: 1020000, mts: 1250000, ma: 1700000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Gresik', mi: 1120000, mts: 1390000, ma: 1900000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Jember', mi: 960000, mts: 1180000, ma: 1600000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Banyuwangi', mi: 970000, mts: 1180000, ma: 1610000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Sumenep', mi: 1050000, mts: 1330000, ma: 1860000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Kediri', mi: 900000, mts: 1100000, ma: 1510000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Blitar', mi: 940000, mts: 1160000, ma: 1590000 },
  { provinsi: 'Jawa Timur', kabKota: 'Kabupaten Lumajang', mi: 1000000, mts: 1250000, ma: 1700000 },
  { provinsi: 'D.I. Yogyakarta', kabKota: 'Kota Yogyakarta', mi: 940000, mts: 1140000, ma: 1560000 },
  { provinsi: 'Jawa Tengah', kabKota: 'Kota Semarang', mi: 900000, mts: 1100000, ma: 1500000 },
  { provinsi: 'Jawa Barat', kabKota: 'Kota Bandung', mi: 980000, mts: 1200000, ma: 1630000 },
  { provinsi: 'D.K.I. Jakarta', kabKota: 'Kota Jakarta Pusat', mi: 970000, mts: 1190000, ma: 1620000 },
  { provinsi: 'Bali', kabKota: 'Kota Denpasar', mi: 1060000, mts: 1300000, ma: 1770000 },
  { provinsi: 'Kalimantan Timur', kabKota: 'Kota Samarinda', mi: 970000, mts: 1190000, ma: 1620000 },
  { provinsi: 'Sulawesi Selatan', kabKota: 'Kota Makassar', mi: 900000, mts: 1100000, ma: 1500000 },
  { provinsi: 'Sumatera Utara', kabKota: 'Kota Medan', mi: 920000, mts: 1120000, ma: 1530000 },
];

export const TAX_DEADLINES_LIST = [
  { jenis: 'PPh Pasal 21', spt: 'SPT Masa PPh Pasal 21', bayar: 'Tanggal 10 bulan berikutnya', lapor: 'Tanggal 20 bulan berikutnya' },
  { jenis: 'PPh Pasal 22', spt: 'SPT Masa PPh Pasal 22', bayar: 'Hari yang sama dgn transaksi (BOS: dikecualikan 0%)', lapor: 'Tanggal 20 bulan berikutnya' },
  { jenis: 'PPh Pasal 23', spt: 'SPT Masa PPh Pasal 23', bayar: 'Tanggal 10 bulan berikutnya', lapor: 'Tanggal 20 bulan berikutnya' },
  { jenis: 'PPh Pasal 4(2)', spt: 'SPT Masa PPh Pasal 4(2)', bayar: 'Tanggal 10 bulan berikutnya', lapor: 'Tanggal 20 bulan berikutnya' },
  { jenis: 'PPN', spt: 'SPT Masa PPN 1107-PUT', bayar: 'Tanggal 7 bulan berikutnya', lapor: 'Akhir bulan berikutnya' },
];

export const BOS_TIMELINE_LIST = [
  { bulan: 'Mei (T-1)', pihak: 'Madrasah', kegiatan: 'Pendataan EMIS & Pemutakhiran EDM' },
  { bulan: 'Juni (T-1)', pihak: 'Madrasah & Kemenag', kegiatan: 'Penyusunan RKA Pagu Indikatif (T), penyampaian LPJ Tahap I (T-1), upload pagu indikatif ke Portal BOS' },
  { bulan: 'Juli–Agustus (T-1)', pihak: 'Madrasah', kegiatan: 'Update data EMIS hasil PPDB' },
  { bulan: 'September (T-1)', pihak: 'Kemenag', kegiatan: 'Konsolidasi data EMIS & penyusunan pagu definitif (T)' },
  { bulan: 'Oktober (T-1)', pihak: 'Madrasah', kegiatan: 'Penyusunan RKA Pagu Definitif (T)' },
  { bulan: 'November (T-1)', pihak: 'Kemenag', kegiatan: 'Penetapan pagu anggaran definitif (T)' },
  { bulan: 'Desember (T-1)', pihak: 'Madrasah', kegiatan: 'Penyampaian LPJ BOS (T-1) & upload persyaratan BOS (T) di Portal BOS' },
  { bulan: 'Januari (T)', pihak: 'Madrasah & Kemenag', kegiatan: 'Update EMIS semester genap & distribusi dana BOS (T) ke rekening Madrasah' },
];

export const BOS_LAMPIRAN_LIST = [
  { kode: 'BOS-04', nama: 'Template Surat Permohonan Penyaluran Dana BOP/BOS' },
  { kode: 'BOS-05', nama: 'Template Surat Pernyataan Tanggung Jawab Mutlak (SPTJM)' },
  { kode: 'BOS-06', nama: 'Template Perjanjian Kerja Sama (PKS)' },
  { kode: 'BOS-07', nama: 'Template Surat Pernyataan Tanggung Jawab Belanja (SPTJB)' },
  { kode: 'BOS-08', nama: 'Template Laporan Pertanggungjawaban Bantuan Operasional' },
  { kode: 'BOS-09', nama: 'Template Kuitansi Penerimaan Bantuan Operasional' },
  { kode: 'BOS-10', nama: 'Rencana Kerja dan Anggaran Madrasah (RKAM)' },
  { kode: 'BOS-11', nama: 'Buku Kas Umum (BKU)' },
  { kode: 'BOS-12', nama: 'Laporan Pertanggungjawaban Bendahara Pengeluaran' },
  { kode: 'BOS-13', nama: 'Buku Pembantu Pajak (Formulir BOS K-3)' },
  { kode: 'BOS-14', nama: 'Satuan Biaya BOS Majemuk per Kab/Kota' },
  { kode: 'BOS-K7b', nama: 'Formulir Cash Opname / Register Penutupan Kas (hlm. 58)' },
];

export const BOS_SANKSI_LIST = [
  'Penerapan sanksi kepegawaian sesuai peraturan perundang-undangan (pemberhentian, penurunan pangkat, atau mutasi kerja).',
  'Penerapan tuntutan perbendaharaan dan ganti rugi: dana BOP/BOS yang disalahgunakan wajib dikembalikan ke Kas Negara.',
  'Proses hukum (penyelidikan, penyidikan, dan peradilan) bagi pihak yang diduga atau terbukti melakukan penyimpangan.',
  'Pemblokiran dana dan penundaan pencairan dari rekening madrasah apabila tidak menyusun LPJ atau terbukti menyimpang.',
  'Penghentian sementara seluruh bantuan pendidikan APBN tahun berikutnya apabila pelanggaran disengaja dan tersistem.',
];

