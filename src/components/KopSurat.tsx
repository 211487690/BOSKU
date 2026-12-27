import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { DEFAULT_LOGO_URL, type MadrasahSettings } from '../types/bos';

interface KopSuratProps {
  settings: MadrasahSettings;
  judulDokumen?: string;
  subjudul?: string;
  /** Forces the Madrasah logo to always display (e.g., on official Kwitansi). */
  forceLogo?: boolean;
}

export function KopSurat({ settings, judulDokumen, subjudul, forceLogo = false }: KopSuratProps) {
  const logoSrc = settings.logoUrl || DEFAULT_LOGO_URL;
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [logoSrc]);

  const showLogo = forceLogo || settings.tampilkanLogoKop !== false;

  return (
    <div className="w-full">
      <div className="flex items-center gap-4 pb-3 border-b-[3px] border-double border-slate-900">
        {showLogo && (
          <div className="w-[70px] h-[70px] shrink-0 flex items-center justify-center rounded-lg overflow-hidden bg-white">
            {!imgErr ? (
              <img
                src={logoSrc}
                alt={`Logo ${settings.namaMadrasah}`}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (logoSrc !== DEFAULT_LOGO_URL) {
                    setImgErr(true);
                  } else {
                    setImgErr(true);
                  }
                }}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center border border-slate-200 rounded-lg bg-emerald-50">
                <BookOpen className="w-8 h-8 text-emerald-800" />
              </div>
            )}
          </div>
        )}
        <div className="flex-1 text-center leading-tight min-w-0">
          {settings.kopBaris1 && (
            <p className="text-[11px] font-bold tracking-wider text-slate-800 uppercase">
              {settings.kopBaris1}
            </p>
          )}
          <h2 className="text-[18px] font-bold tracking-tight text-emerald-950 uppercase mt-0.5">
            {settings.kopBaris2 || settings.namaMadrasah}
          </h2>
          <p className="text-[10.5px] text-slate-600 mt-0.5">
            {[
              settings.nsm ? `NSM: ${settings.nsm}` : '',
              settings.npsn ? `NPSN: ${settings.npsn}` : '',
              settings.kopBaris3 || settings.alamat,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {showLogo && <div className="w-[70px] shrink-0" aria-hidden="true" />}
      </div>

      {judulDokumen && (
        <div className="text-center mt-4 mb-3">
          <h3 className="text-[15px] font-bold tracking-wide text-slate-900 uppercase underline underline-offset-4">
            {judulDokumen}
          </h3>
          {subjudul && <p className="text-[11.5px] text-slate-700 mt-1">{subjudul}</p>}
        </div>
      )}
    </div>
  );
}
