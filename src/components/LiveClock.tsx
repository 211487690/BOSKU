import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

const HARI_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatClock(now: Date): { time: string; date: string } {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const hari = HARI_ID[now.getDay()];
  const tgl = now.getDate();
  const bln = BULAN_ID_SHORT[now.getMonth()];
  const thn = now.getFullYear();
  return {
    time: `${hh}:${mm}:${ss}`,
    date: `${hari}, ${tgl} ${bln} ${thn}`,
  };
}

export function LiveClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { time, date } = formatClock(now);

  return (
    <div
      className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-[#0f2b29] text-white shrink-0 select-none"
      aria-label={`Waktu saat ini ${time}, ${date}`}
    >
      <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0" />
      <div className="leading-none">
        <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl tracking-tight text-white">
          {time}
        </p>
        <p className="text-[10px] sm:text-[11px] text-emerald-100/80 font-medium mt-0.5 whitespace-nowrap">
          {date}
        </p>
      </div>
    </div>
  );
}
