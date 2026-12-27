import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatBytes,
  parseAndValidateBackupJson,
  type BackupPayloadV1,
  type ResetOptions,
  type RestoreOptions,
} from '../lib/backup';
import { getAllDocPhotos } from '../lib/docPhotosDb';
import type { UserRole } from '../types/bos';
import type { ConfirmCardOptions } from './ConfirmCard';

interface BackupRestoreViewProps {
  userRole: UserRole;
  madrasahName: string;
  counts: {
    erkam: number;
    kwitansi: number;
    nota: number;
    bku: number;
    penerima: number;
  };
  onBackup: (opts: { includeSettings: boolean; includeDocPhotos: boolean }) => Promise<void>;
  onRestore: (
    payload: BackupPayloadV1,
    opts: RestoreOptions,
    onProgress: (text: string) => void,
  ) => Promise<void>;
  onResetAll: (opts: ResetOptions, onProgress: (text: string) => void) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

export function BackupRestoreView({
  userRole,
  madrasahName,
  counts,
  onBackup,
  onRestore,
  onResetAll,
  onRequestConfirm,
}: BackupRestoreViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docPhotosCount, setDocPhotosCount] = useState<number>(0);
  const [docPhotoGroupsCount, setDocPhotoGroupsCount] = useState<number>(0);

  // Backup options
  const [includeSettings, setIncludeSettings] = useState(true);
  const [includeDocPhotos, setIncludeDocPhotos] = useState(true);
  const [backingUp, setBackingUp] = useState(false);

  // Restore state
  const [loadedFileName, setLoadedFileName] = useState<string>('');
  const [loadedFileSize, setLoadedFileSize] = useState<number>(0);
  const [parsedBackup, setParsedBackup] = useState<BackupPayloadV1 | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreSettings, setRestoreSettings] = useState(true);
  const [restoreDocPhotos, setRestoreDocPhotos] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<string>('');

  // Reset state
  const [resetSettings, setResetSettings] = useState(false);
  const [includeAuditLogs, setIncludeAuditLogs] = useState(false);
  const [resetKeyword, setResetKeyword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetProgress, setResetProgress] = useState<string>('');

  const refreshPhotoStats = async () => {
    const all = await getAllDocPhotos();
    const groups = Object.keys(all);
    const total = groups.reduce((sum, key) => sum + (all[key]?.length ?? 0), 0);
    setDocPhotoGroupsCount(groups.length);
    setDocPhotosCount(total);
  };

  useEffect(() => {
    void refreshPhotoStats();
  }, [counts.kwitansi, counts.nota]);

  const isBusy = backingUp || restoring || resetting;
  const resetUnlocked = resetKeyword.trim().toUpperCase() === 'RESET';

  const handleRunBackup = async () => {
    if (isBusy) return;
    setBackingUp(true);
    try {
      await onBackup({ includeSettings, includeDocPhotos });
    } finally {
      setBackingUp(false);
    }
  };

  const handleFileChange = async (file: File | undefined | null) => {
    if (!file) return;
    setParseError(null);
    setParsedBackup(null);
    setLoadedFileName(file.name);
    setLoadedFileSize(file.size);
    try {
      const text = await file.text();
      const validated = parseAndValidateBackupJson(text);
      setParsedBackup(validated);
      setRestoreSettings(validated.counts.hasSettings);
      setRestoreDocPhotos(validated.counts.docPhotosTotal > 0);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal membaca file backup.');
    }
  };

  const handleClearFile = () => {
    setParsedBackup(null);
    setParseError(null);
    setLoadedFileName('');
    setLoadedFileSize(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmRestore = () => {
    if (!parsedBackup || isBusy) return;
    const isReplace = restoreMode === 'replace';
    onRequestConfirm({
      title: isReplace ? 'Ganti Seluruh Data dengan Backup?' : 'Pulihkan & Gabungkan Data?',
      message: isReplace
        ? 'Seluruh data transaksi saat ini (ERKAM, Kwitansi, Nota, BKU, Penerima, dan Foto Dokumentasi) akan dihapus terlebih dahulu, lalu diganti dengan isi file backup ini.'
        : 'Data dari file backup akan ditambahkan atau diperbarui ke data Anda saat ini tanpa menghapus catatan lain.',
      detail: `${loadedFileName} · ERKAM: ${parsedBackup.counts.erkam} · Kwitansi: ${parsedBackup.counts.kwitansi} · Nota: ${parsedBackup.counts.nota} · BKU: ${parsedBackup.counts.bku} · Penerima: ${parsedBackup.counts.penerima} · Foto: ${parsedBackup.counts.docPhotosTotal}`,
      confirmLabel: isReplace ? 'Ya, Ganti Seluruh Data' : 'Ya, Pulihkan Data',
      variant: isReplace ? 'warning' : 'primary',
      onConfirm: async () => {
        setRestoring(true);
        setRestoreProgress('Menyiapkan pemulihan data...');
        try {
          await onRestore(
            parsedBackup,
            {
              mode: restoreMode,
              restoreSettings: restoreSettings && parsedBackup.counts.hasSettings,
              restoreDocPhotos,
            },
            (msg) => setRestoreProgress(msg),
          );
          await refreshPhotoStats();
          handleClearFile();
        } finally {
          setRestoring(false);
          setRestoreProgress('');
        }
      },
    });
  };

  const handleConfirmReset = () => {
    if (!resetUnlocked || isBusy) return;
    onRequestConfirm({
      title: 'Reset Seluruh Data Aplikasi?',
      message: `Tindakan ini akan menghapus permanen seluruh data BOS milik akun ini pada ${madrasahName} (ERKAM, Kwitansi BOS, Nota Penjualan, BKU, Daftar Penerima, Foto Dokumentasi, dan Notifikasi)${resetSettings ? ' termasuk mengembalikan Profil, Kop Surat & Tarif Pajak ke bawaan awal' : ''}${userRole === 'admin' && includeAuditLogs ? ' serta Log Aktivitas' : ''}. Tindakan ini tidak dapat dibatalkan.`,
      detail: `ERKAM: ${counts.erkam} · Kwitansi: ${counts.kwitansi} · Nota: ${counts.nota} · BKU: ${counts.bku} · Penerima: ${counts.penerima} · Foto: ${docPhotosCount}`,
      confirmLabel: 'Ya, Reset Permanen',
      variant: 'danger',
      onConfirm: async () => {
        setResetting(true);
        setResetProgress('Menghapus seluruh data...');
        try {
          await onResetAll(
            {
              resetSettings,
              includeAuditLogs: userRole === 'admin' && includeAuditLogs,
            },
            (msg) => setResetProgress(msg),
          );
          setResetKeyword('');
          setResetSettings(false);
          setIncludeAuditLogs(false);
          await refreshPhotoStats();
        } finally {
          setResetting(false);
          setResetProgress('');
        }
      },
    });
  };

  const statItems = [
    { label: 'Impor ERKAM', value: counts.erkam },
    { label: 'Kwitansi BOS', value: counts.kwitansi },
    { label: 'Nota Penjualan', value: counts.nota },
    { label: 'Buku Kas Umum', value: counts.bku },
    { label: 'Daftar Penerima', value: counts.penerima },
    { label: 'Foto Dokumentasi', value: docPhotosCount, sub: `${docPhotoGroupsCount} kartu` },
  ];

  const totalCurrentRecords =
    counts.erkam + counts.kwitansi + counts.nota + counts.bku + counts.penerima + docPhotosCount;

  const formattedBackupDate = parsedBackup
    ? new Date(parsedBackup.exportedAt).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Pemeliharaan &amp; Keamanan Arsip Lokal</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Backup, Restore &amp; Reset Data
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Cadangkan seluruh data LPJ BOS ke file JSON, pulihkan kapan saja, atau bersihkan seluruh data untuk memulai tahun/arsip baru.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2 shrink-0">
          <DatabaseBackup className="w-4 h-4 text-emerald-700" />
          <span>
            Total tersimpan: <strong className="text-slate-900 tabular-nums">{totalCurrentRecords}</strong> item
          </span>
        </div>
      </div>

      {/* Live Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statItems.map((s) => (
          <div key={s.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-xs text-slate-500 truncate">{s.label}</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{s.value}</p>
            {s.sub && <p className="text-[11px] text-slate-400 mt-0.5">{s.sub}</p>}
          </div>
        ))}
      </div>

      {/* Backup & Restore Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Backup */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Backup Data (.json)</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Unduh salinan lengkap ERKAM, Kwitansi BOS, Nota Penjualan, Buku Kas Umum, dan Daftar Penerima ke perangkat Anda.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={includeSettings}
                onChange={(e) => setIncludeSettings(e.target.checked)}
                disabled={isBusy}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">Sertakan Profil &amp; Kop Surat</p>
                <p className="text-xs text-slate-500">Nama madrasah, logo, kepala/bendahara, tahun anggaran &amp; tarif pajak.</p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={includeDocPhotos}
                onChange={(e) => setIncludeDocPhotos(e.target.checked)}
                disabled={isBusy}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Sertakan Foto Dokumentasi ({docPhotosCount} foto)
                </p>
                <p className="text-xs text-slate-500">
                  Menyimpan seluruh foto dokumentasi kwitansi agar ikut berpindah saat pindah perangkat/browser.
                </p>
              </div>
            </label>
          </div>

          <button
            type="button"
            onClick={() => void handleRunBackup()}
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {backingUp ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Menyiapkan File Backup...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Unduh File Backup (.json)
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Simpan file backup di Google Drive atau folder aman. File ini dapat digunakan untuk memulihkan data jika sewaktu-waktu diperlukan.
          </p>
        </section>

        {/* Card 2: Restore */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Restore Data (.json)</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Unggah file backup resmi BOSku Berkibar untuk mengembalikan data secara utuh.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            disabled={isBusy}
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
            className="hidden"
          />

          {!parsedBackup ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-300 hover:border-emerald-600 hover:bg-emerald-50/40 rounded-xl px-4 py-8 flex flex-col items-center justify-center text-center transition-colors cursor-pointer disabled:opacity-60"
            >
              <FileJson className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-800">Pilih File Backup (.json)</p>
              <p className="text-xs text-slate-500 mt-1">
                Klik di sini untuk memilih file hasil unduhan Backup BOSku Berkibar
              </p>
            </button>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{loadedFileName}</p>
                    <p className="text-xs text-slate-600">
                      {parsedBackup.madrasahName} · {formatBytes(loadedFileSize)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Dicadangkan: {formattedBackupDate}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearFile}
                  disabled={isBusy}
                  aria-label="Hapus file terpilih"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200/70 text-xs">
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">ERKAM</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.erkam}</p>
                </div>
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">Kwitansi</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.kwitansi}</p>
                </div>
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">Nota</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.nota}</p>
                </div>
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">BKU</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.bku}</p>
                </div>
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">Penerima</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.penerima}</p>
                </div>
                <div className="bg-white/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">Foto</span>
                  <p className="font-bold text-slate-900 tabular-nums">{parsedBackup.counts.docPhotosTotal}</p>
                </div>
              </div>
            </div>
          )}

          {parseError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{parseError}</span>
            </div>
          )}

          {parsedBackup && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    restoreMode === 'merge'
                      ? 'border-emerald-700 bg-emerald-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'merge'}
                      onChange={() => setRestoreMode('merge')}
                      disabled={isBusy}
                      className="text-emerald-700 focus:ring-emerald-600"
                    />
                    <span className="text-sm font-medium text-slate-900">Gabungkan</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 pl-6">
                    Tambahkan &amp; perbarui tanpa menghapus data lain.
                  </p>
                </label>

                <label
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    restoreMode === 'replace'
                      ? 'border-amber-600 bg-amber-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                      disabled={isBusy}
                      className="text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-sm font-medium text-slate-900">Ganti Semua</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 pl-6">
                    Hapus data lama lalu isi sesuai file backup.
                  </p>
                </label>
              </div>

              {parsedBackup.counts.hasSettings && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restoreSettings}
                    onChange={(e) => setRestoreSettings(e.target.checked)}
                    disabled={isBusy}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Pulihkan juga Profil, Kop Surat &amp; Tarif Pajak</span>
                </label>
              )}

              {parsedBackup.counts.docPhotosTotal > 0 && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restoreDocPhotos}
                    onChange={(e) => setRestoreDocPhotos(e.target.checked)}
                    disabled={isBusy}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Pulihkan juga Foto Dokumentasi ({parsedBackup.counts.docPhotosTotal} foto)</span>
                </label>
              )}

              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isBusy}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  restoreMode === 'replace'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-800 hover:bg-emerald-900'
                }`}
              >
                {restoring ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    {restoreProgress || 'Memulihkan Data...'}
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Pulihkan Data Sekarang
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Card 3: Danger Zone - Reset All Data */}
      <section className="bg-white border border-rose-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-rose-900">Reset Seluruh Data (Zona Berbahaya)</h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-2xl">
                Menghapus permanen seluruh data transaksi milik akun ini — <strong>Impor ERKAM</strong>, <strong>Kwitansi BOS</strong>, <strong>Nota Penjualan</strong>, <strong>Buku Kas Umum</strong>, <strong>Daftar Penerima</strong>, <strong>Foto Dokumentasi</strong>, dan <strong>Notifikasi</strong>. Disarankan mengunduh backup terlebih dahulu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRunBackup()}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            Backup Dulu
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-rose-100">
          <label className="flex items-start gap-2.5 pt-3 cursor-pointer">
            <input
              type="checkbox"
              checked={resetSettings}
              onChange={(e) => setResetSettings(e.target.checked)}
              disabled={isBusy}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            <div>
              <p className="text-sm font-medium text-slate-900">Kembalikan Pengaturan ke Bawaan</p>
              <p className="text-xs text-slate-500">
                Jika dicentang, logo, profil kop surat, dan tarif pajak juga direset.
              </p>
            </div>
          </label>

          {userRole === 'admin' && (
            <label className="flex items-start gap-2.5 pt-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAuditLogs}
                onChange={(e) => setIncludeAuditLogs(e.target.checked)}
                disabled={isBusy}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">Hapus Juga Log Aktivitas</p>
                <p className="text-xs text-slate-500">
                  Khusus Admin: bersihkan seluruh riwayat log aktivitas milik akun ini.
                </p>
              </div>
            </label>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 max-w-xs">
            <label htmlFor="reset-confirm-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Ketik <span className="font-mono font-bold text-rose-700">RESET</span> untuk mengaktifkan tombol
            </label>
            <input
              id="reset-confirm-input"
              type="text"
              value={resetKeyword}
              onChange={(e) => setResetKeyword(e.target.value)}
              disabled={isBusy}
              placeholder="RESET"
              className="w-full px-3.5 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 disabled:opacity-60"
            />
          </div>

          <button
            type="button"
            onClick={handleConfirmReset}
            disabled={!resetUnlocked || isBusy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {resetting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                {resetProgress || 'Mereset Data...'}
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                Reset Seluruh Data
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
