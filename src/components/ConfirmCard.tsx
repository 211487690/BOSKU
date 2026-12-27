import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2, X } from 'lucide-react';

export interface ConfirmCardOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  detail?: string;
  onConfirm: () => void | Promise<void>;
}

interface ConfirmCardProps {
  options: ConfirmCardOptions | null;
  loading?: boolean;
  onClose: () => void;
}

export function ConfirmCard({ options, loading = false, onClose }: ConfirmCardProps) {
  useEffect(() => {
    if (!options) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [options, loading, onClose]);

  if (!options) return null;

  const variant = options.variant ?? 'primary';
  const iconBox =
    variant === 'danger'
      ? 'bg-rose-50 text-rose-600 border-rose-200/80'
      : variant === 'warning'
        ? 'bg-amber-50 text-amber-600 border-amber-200/80'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200/80';

  const confirmBtn =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500'
      : variant === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-500'
        : 'bg-emerald-800 hover:bg-emerald-900 text-white focus-visible:ring-emerald-600';

  const Icon =
    variant === 'danger'
      ? Trash2
      : variant === 'warning'
        ? AlertTriangle
        : variant === 'primary'
          ? CheckCircle2
          : Info;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-card-title"
    >
      {/* Blurred & darkened backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity"
        onClick={() => {
          if (!loading) onClose();
        }}
      />

      {/* Elevated Confirmation Card */}
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 animate-card-pop">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="Tutup konfirmasi"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        <div className={`w-12 h-12 rounded-xl border flex items-center justify-center mb-4 ${iconBox}`}>
          <Icon className="w-6 h-6" />
        </div>

        <h2 id="confirm-card-title" className="text-lg font-semibold text-slate-900 tracking-tight pr-8">
          {options.title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{options.message}</p>

        {options.detail && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 break-words">
            {options.detail}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {options.cancelLabel ?? 'Batal'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              await options.onConfirm();
            }}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap ${confirmBtn}`}
          >
            {loading ? 'Memproses...' : (options.confirmLabel ?? 'Ya, Lanjutkan')}
          </button>
        </div>
      </div>
    </div>
  );
}
