import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, FileSpreadsheet, ShieldCheck, ArrowRight } from 'lucide-react';
import { DEFAULT_LOGO_URL, LOGIN_ILLUSTRATION_URL } from '../types/bos';

interface LoginScreenProps {
  logoUrl?: string;
  onGoogleLogin: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function LoginScreen({ logoUrl, onGoogleLogin, loading, error }: LoginScreenProps) {
  const [heroErr, setHeroErr] = useState(false);
  const [logoErr, setLogoErr] = useState(false);
  const effectiveLogo = logoUrl?.trim() || DEFAULT_LOGO_URL;

  useEffect(() => {
    setLogoErr(false);
  }, [effectiveLogo]);

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Side: Full-screen Financial Application Illustration */}
      <div className="relative lg:col-span-7 min-h-[320px] lg:min-h-screen bg-[#0c2120] overflow-hidden flex flex-col justify-between p-8 lg:p-12">
        {!heroErr && (
          <img
            src={LOGIN_ILLUSTRATION_URL}
            alt="Ilustrasi aplikasi keuangan madrasah BOSku Berkibar"
            referrerPolicy="no-referrer"
            onError={() => setHeroErr(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-90"
          />
        )}
        {/* Measured scrim for crisp WCAG AA contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#061413]/95 via-[#071c1b]/55 to-[#061413]/65"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3 text-white">
          <div className="w-10 h-10 rounded-xl bg-white/95 border border-white/25 flex items-center justify-center overflow-hidden p-1">
            {!logoErr ? (
              <img
                src={effectiveLogo}
                alt="Logo BOSku Berkibar"
                referrerPolicy="no-referrer"
                onError={() => setLogoErr(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <BookOpen className="w-5 h-5 text-amber-300" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">BOSku Berkibar</p>
            <p className="text-xs text-emerald-100/80">Sistem LPJ BOS Madrasah Terpadu</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl my-8 lg:my-0">
          <p className="text-xs font-medium tracking-wider uppercase text-amber-300 mb-3">
            Transparansi &amp; Akuntabilitas Dana BOS
          </p>
          <h1
            className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-white leading-[1.12] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Kelola LPJ BOS Madrasah lebih cepat, tertib pajak, dan siap cetak.
          </h1>
          <p className="mt-4 text-sm sm:text-[15px] text-emerald-50/85 leading-relaxed max-w-lg">
            Satukan impor ERKAM, penerbitan kwitansi otomatis, nota penjualan, Buku Kas Umum,
            serta rekapitulasi PDF dan Excel dalam satu ruang kerja bendahara berbasis cloud Firebase.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-emerald-50/90">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Impor ERKAM &amp; cetak LPJ PDF/Excel</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Peran Admin &amp; Madrasah + Log Audit</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Kalkulasi otomatis PPN &amp; PPh 21/22/23</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Panduan larangan penggunaan dana BOS</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-emerald-100/60">
          Terhubung langsung dengan Google Cloud Firestore &amp; Autentikasi Aman
        </p>
      </div>

      {/* Right Side: Full-screen Sign-In Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white">
        <div className="hidden lg:flex justify-end text-xs text-slate-500">
          <span>Tahun Anggaran 2026</span>
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-8">
          <div className="flex items-center gap-3.5 mb-8">
            <div className="w-12 h-12 rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center p-1">
              {!logoErr ? (
                <img
                  src={effectiveLogo}
                  alt="Emblem BOSku Berkibar"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoErr(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <BookOpen className="w-6 h-6 text-emerald-800" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight leading-tight">
                BOSku Berkibar
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Portal Administrasi LPJ BOS
              </p>
            </div>
          </div>

          <div className="mb-6">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
              Masuk ke Akun
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Gunakan akun Google resmi madrasah atau administrator untuk menyinkronkan data LPJ BOS secara real-time.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              void onGoogleLogin();
            }}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            {/* Clean monochrome-friendly Google G mark */}
            <svg className="w-5 h-5 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58V6.61H1.29a12 12 0 0 0 0 10.78l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.95 6.71-4.95z"
              />
            </svg>
            <span>{loading ? 'Menghubungkan ke Firebase...' : 'Masuk dengan Google'}</span>
            {!loading && <ArrowRight className="w-4 h-4 ml-auto opacity-80" />}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-2.5 text-xs text-slate-600">
            <div className="flex items-start justify-between gap-4">
              <span className="font-medium text-slate-800">Akses Bendahara Madrasah</span>
              <span className="text-slate-500 text-right">Data terisolasi per akun</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="font-medium text-slate-800">Akses Administrator</span>
              <span className="text-slate-500 text-right">Audit, verifikasi &amp; kelola peran</span>
            </div>
          </div>
        </div>

        <footer className="text-center lg:text-left pt-6 border-t border-slate-100 text-xs text-slate-500">
          <span>Aplikasi BOSku Berkibar</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span className="font-medium text-slate-700">Developer By Umar Izzularab</span>
        </footer>
      </div>
    </div>
  );
}
