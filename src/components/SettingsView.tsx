import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, Upload } from 'lucide-react';
import {
  DEFAULT_LOGO_URL,
  type MadrasahJenjang,
  type MadrasahSettings,
  type MadrasahStatus,
  type TahapBos,
} from '../types/bos';
import { compressLogoToDataUrl, safeNumber } from '../lib/format';
import { type PaperOrientation, type PaperSize, usePrintSettings } from '../lib/printSettings';
import { KopSurat } from './KopSurat';
import type { ConfirmCardOptions } from './ConfirmCard';

interface SettingsViewProps {
  settings: MadrasahSettings;
  onSave: (next: Omit<MadrasahSettings, 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

export function SettingsView({ settings, onSave, onRequestConfirm }: SettingsViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [form, setForm] = useState<MadrasahSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [logoErr, setLogoErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleUploadLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoErr(null);
    try {
      const dataUrl = await compressLogoToDataUrl(file);
      setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch (err) {
      setLogoErr(err instanceof Error ? err.message : 'Gagal mengunggah logo.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRequestConfirm({
      title: 'Simpan Kustomisasi Aplikasi?',
      message: 'Identitas madrasah, kop surat, tarif pajak, dan format laporan cetak akan diperbarui di database Firebase.',
      detail: `${form.namaMadrasah} · ${form.jenjangMadrasah} (${form.statusMadrasah})`,
      confirmLabel: 'Simpan Pengaturan',
      variant: 'primary',
      onConfirm: async () => {
        setSaving(true);
        try {
          const { ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = form;
          await onSave(rest);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Identitas Madrasah, Logo, Kop Surat, Tarif Pajak &amp; Format Laporan Cetak
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Kustomisasi Aplikasi
          </h1>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      {/* Live Letterhead Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <p className="text-xs font-medium text-slate-500 mb-3">Pratinjau Kop Surat Otomatis</p>
        <KopSurat settings={form} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
        {/* Identitas Madrasah */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Identitas &amp; Pejabat Madrasah</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Madrasah *</label>
            <input required maxLength={160} value={form.namaMadrasah} onChange={(e) => setForm({ ...form, namaMadrasah: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
              <select value={form.jenjangMadrasah} onChange={(e) => setForm({ ...form, jenjangMadrasah: e.target.value as MadrasahJenjang })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                <option value="RA">RA (BOP)</option>
                <option value="MI">MI (BOS)</option>
                <option value="MTs">MTs (BOS)</option>
                <option value="MA/MAK">MA/MAK (BOS)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Madrasah (Pajak PPN)</label>
              <select value={form.statusMadrasah} onChange={(e) => setForm({ ...form, statusMadrasah: e.target.value as MadrasahStatus })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs">
                <option value="swasta">Swasta (Non-Wajib Pungut PPN)</option>
                <option value="negeri">Negeri (Wajib Pungut PPN)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NSM</label>
              <input maxLength={40} value={form.nsm} onChange={(e) => setForm({ ...form, nsm: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NPSN</label>
              <input maxLength={40} value={form.npsn} onChange={(e) => setForm({ ...form, npsn: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Kepala Madrasah</label>
              <input maxLength={120} value={form.namaKepala} onChange={(e) => setForm({ ...form, namaKepala: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIP Kepala</label>
              <input maxLength={50} value={form.nipKepala} onChange={(e) => setForm({ ...form, nipKepala: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Bendahara BOS</label>
              <input maxLength={120} value={form.namaBendahara} onChange={(e) => setForm({ ...form, namaBendahara: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIP Bendahara</label>
              <input maxLength={50} value={form.nipBendahara} onChange={(e) => setForm({ ...form, nipBendahara: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kabupaten / Kota</label>
              <input maxLength={120} value={form.kabupaten} onChange={(e) => setForm({ ...form, kabupaten: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Provinsi</label>
              <input maxLength={120} value={form.provinsi} onChange={(e) => setForm({ ...form, provinsi: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lengkap</label>
            <input maxLength={300} value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
        </div>

        {/* Logo, Kop Surat & Format Laporan */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Logo, Kop Surat &amp; Format Laporan</h2>

          <div className="flex items-center gap-4">
            <img
              src={form.logoUrl || DEFAULT_LOGO_URL}
              alt="Logo madrasah"
              className="w-14 h-14 rounded-lg border border-slate-200 object-contain bg-white"
            />
            <div className="flex flex-wrap gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadLogo(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Unggah Logo
              </button>
              <button type="button" onClick={() => setForm({ ...form, logoUrl: DEFAULT_LOGO_URL })} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" /> Logo Default
              </button>
            </div>
          </div>
          {logoErr && <p className="text-xs text-rose-600">{logoErr}</p>}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kop Surat Baris 1</label>
            <input maxLength={160} value={form.kopBaris1} onChange={(e) => setForm({ ...form, kopBaris1: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kop Surat Baris 2</label>
            <input maxLength={160} value={form.kopBaris2} onChange={(e) => setForm({ ...form, kopBaris2: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kop Surat Baris 3 (Alamat / Kontak)</label>
            <input maxLength={200} value={form.kopBaris3} onChange={(e) => setForm({ ...form, kopBaris3: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahun Anggaran</label>
              <select
                value={form.tahunAnggaran}
                onChange={(e) => setForm({ ...form, tahunAnggaran: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-sans tabular-nums"
              >
                {Array.from(
                  new Set([
                    form.tahunAnggaran,
                    ...Array.from({ length: 17 }, (_, i) => String(2024 + i)),
                  ]),
                )
                  .filter(Boolean)
                  .sort((a, b) => a.localeCompare(b))
                  .map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahap BOS</label>
              <select
                value={form.tahapBos === 'Tahap II' ? 'Tahap II' : 'Tahap I'}
                onChange={(e) => setForm({ ...form, tahapBos: e.target.value as TahapBos })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="Tahap I">Tahap 1</option>
                <option value="Tahap II">Tahap 2</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ukuran Kertas</label>
              <select
                value={printSettings.paperSize}
                onChange={(e) => {
                  const sz = e.target.value as PaperSize;
                  setForm({ ...form, ukuranKertas: sz });
                  setPaperSize(sz);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="F4">F4 / Folio (215 × 330 mm)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Orientasi Kertas</label>
              <select
                value={printSettings.orientation}
                onChange={(e) => setOrientation(e.target.value as PaperOrientation)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="portrait">Portrait (Tegak)</option>
                <option value="landscape">Landscape (Mendatar)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pagu Anggaran Tahunan (Rp)</label>
              <input type="number" min={0} value={form.paguAnggaran} onChange={(e) => setForm({ ...form, paguAnggaran: safeNumber(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-sans tabular-nums text-xs" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Prefix Nomor Kwitansi</label>
              <input maxLength={60} value={form.nomorAwalKwitansi} onChange={(e) => setForm({ ...form, nomorAwalKwitansi: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">PPN %</label>
              <input type="number" step="0.5" min={0} max={30} value={form.ppnRate} onChange={(e) => setForm({ ...form, ppnRate: Number(e.target.value) || 0 })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">PPh21 %</label>
              <input type="number" step="0.5" min={0} max={35} value={form.pph21Rate} onChange={(e) => setForm({ ...form, pph21Rate: Number(e.target.value) || 0 })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">PPh22 %</label>
              <input type="number" step="0.5" min={0} max={20} value={form.pph22Rate} onChange={(e) => setForm({ ...form, pph22Rate: Number(e.target.value) || 0 })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">PPh23 %</label>
              <input type="number" step="0.5" min={0} max={20} value={form.pph23Rate} onChange={(e) => setForm({ ...form, pph23Rate: Number(e.target.value) || 0 })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">4(2) %</label>
              <input type="number" step="0.5" min={0} max={25} value={form.pph4Ayat2Rate} onChange={(e) => setForm({ ...form, pph4Ayat2Rate: Number(e.target.value) || 0 })} className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.tampilkanLogoKop} onChange={(e) => setForm({ ...form, tampilkanLogoKop: e.target.checked })} className="rounded border-slate-300 text-emerald-800" />
              Tampilkan logo di kop surat
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.tampilkanNip} onChange={(e) => setForm({ ...form, tampilkanNip: e.target.checked })} className="rounded border-slate-300 text-emerald-800" />
              Tampilkan NIP pejabat
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Kaki Laporan</label>
            <input maxLength={240} value={form.catatanKakiLaporan} onChange={(e) => setForm({ ...form, catatanKakiLaporan: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
          </div>
        </div>
      </div>
    </form>
  );
}
