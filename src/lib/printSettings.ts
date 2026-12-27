import { useCallback, useEffect, useState } from 'react';

export type PaperSize = 'A4' | 'F4';
export type PaperOrientation = 'portrait' | 'landscape';

export interface PrintSettings {
  paperSize: PaperSize;
  orientation: PaperOrientation;
}

const STORAGE_KEY = 'bosku_print_settings_v1';
const CHANGE_EVENT = 'bosku-print-settings-change';
const STYLE_ELEMENT_ID = 'bosku-dynamic-page-style';

/** Returns paper dimensions in mm [width, height] in portrait order. */
export function getPaperDimensionsMm(paperSize: PaperSize): [number, number] {
  return paperSize === 'F4' ? [215, 330] : [210, 297];
}

/** Returns jsPDF-compatible format parameter. */
export function getJsPdfFormat(paperSize: PaperSize): 'a4' | [number, number] {
  return paperSize === 'F4' ? [215, 330] : 'a4';
}

export function getPaperLabel(settings: PrintSettings): string {
  const orientLabel = settings.orientation === 'landscape' ? 'Landscape' : 'Portrait';
  return `${settings.paperSize} ${orientLabel}`;
}

export function loadPrintSettings(fallbackSize: PaperSize = 'A4'): PrintSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PrintSettings>;
      return {
        paperSize: parsed.paperSize === 'F4' ? 'F4' : 'A4',
        orientation: parsed.orientation === 'landscape' ? 'landscape' : 'portrait',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { paperSize: fallbackSize, orientation: 'portrait' };
}

export function savePrintSettings(next: PrintSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
  applyPrintPageStyle(next);
  window.dispatchEvent(new CustomEvent<PrintSettings>(CHANGE_EVENT, { detail: next }));
}

/** Dynamically updates CSS @page rule so browser print honors A4/F4 + Portrait/Landscape. */
export function applyPrintPageStyle(settings: PrintSettings): void {
  if (typeof document === 'undefined') return;
  const [w, h] = getPaperDimensionsMm(settings.paperSize);
  const pageW = settings.orientation === 'landscape' ? h : w;
  const pageH = settings.orientation === 'landscape' ? w : h;
  const margin = settings.orientation === 'landscape' ? '10mm 12mm' : '12mm 14mm';

  let styleEl = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: ${pageW}mm ${pageH}mm; margin: ${margin}; } }`;
}

export function usePrintSettings(fallbackSize: PaperSize = 'A4') {
  const [printSettings, setPrintSettingsState] = useState<PrintSettings>(() =>
    loadPrintSettings(fallbackSize),
  );

  useEffect(() => {
    applyPrintPageStyle(printSettings);
  }, [printSettings]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<PrintSettings>;
      if (custom.detail) {
        setPrintSettingsState(custom.detail);
      }
    };
    window.addEventListener(CHANGE_EVENT, handler);
    return () => window.removeEventListener(CHANGE_EVENT, handler);
  }, []);

  const setPaperSize = useCallback((paperSize: PaperSize) => {
    setPrintSettingsState((prev) => {
      const next: PrintSettings = { ...prev, paperSize };
      savePrintSettings(next);
      return next;
    });
  }, []);

  const setOrientation = useCallback((orientation: PaperOrientation) => {
    setPrintSettingsState((prev) => {
      const next: PrintSettings = { ...prev, orientation };
      savePrintSettings(next);
      return next;
    });
  }, []);

  return {
    printSettings,
    setPaperSize,
    setOrientation,
  };
}
