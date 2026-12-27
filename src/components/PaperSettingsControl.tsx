import { RectangleHorizontal, RectangleVertical } from 'lucide-react';
import type { PaperOrientation, PaperSize, PrintSettings } from '../lib/printSettings';

interface PaperSettingsControlProps {
  value: PrintSettings;
  onChangeSize: (size: PaperSize) => void;
  onChangeOrientation: (orientation: PaperOrientation) => void;
  compact?: boolean;
}

export function PaperSettingsControl({
  value,
  onChangeSize,
  onChangeOrientation,
  compact = false,
}: PaperSettingsControlProps) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg no-print ${
        compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
      }`}
      title="Pengaturan ukuran dan orientasi kertas cetak / PDF"
    >
      <select
        aria-label="Ukuran kertas"
        value={value.paperSize}
        onChange={(e) => onChangeSize(e.target.value as PaperSize)}
        className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-1"
      >
        <option value="A4">A4</option>
        <option value="F4">F4 (Folio)</option>
      </select>
      <span className="w-px h-4 bg-slate-200" aria-hidden="true" />
      <div className="inline-flex items-center gap-0.5 bg-slate-100 rounded p-0.5">
        <button
          type="button"
          onClick={() => onChangeOrientation('portrait')}
          title="Orientasi Portrait (Tegak)"
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors ${
            value.orientation === 'portrait'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <RectangleVertical className="w-3 h-3" />
          <span className={compact ? 'hidden sm:inline' : ''}>Portrait</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeOrientation('landscape')}
          title="Orientasi Landscape (Mendatar)"
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors ${
            value.orientation === 'landscape'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <RectangleHorizontal className="w-3 h-3" />
          <span className={compact ? 'hidden sm:inline' : ''}>Landscape</span>
        </button>
      </div>
    </div>
  );
}
