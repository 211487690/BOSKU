import { useMemo, useState } from 'react';
import { Download, Search, ShieldCheck, UserCog } from 'lucide-react';
import type {
  AuditLog,
  MadrasahSettings,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types/bos';
import { formatWaktuTimestamp } from '../lib/format';
import { exportAuditPdf } from '../lib/exports';
import { usePrintSettings } from '../lib/printSettings';
import { PaperSettingsControl } from './PaperSettingsControl';
import type { ConfirmCardOptions } from './ConfirmCard';

interface AuditUsersViewProps {
  mode: 'audit' | 'users';
  logs: AuditLog[];
  users: UserProfile[];
  currentUserUid: string;
  currentUserRole: UserRole;
  settings: MadrasahSettings;
  onUpdateUserRole: (u: UserProfile, role: UserRole, status: UserStatus) => Promise<void>;
  onRequestConfirm: (opts: ConfirmCardOptions) => void;
}

export function AuditUsersView({
  mode,
  logs,
  users,
  currentUserUid,
  currentUserRole,
  settings,
  onUpdateUserRole,
  onRequestConfirm,
}: AuditUsersViewProps) {
  const { printSettings, setPaperSize, setOrientation } = usePrintSettings(settings.ukuranKertas);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.description.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q)
      );
    });
  }, [logs, search, moduleFilter]);

  const modules = useMemo(() => Array.from(new Set(logs.map((l) => l.module))), [logs]);

  if (mode === 'users') {
    return (
      <div className="space-y-5">
        <div className="pb-5 border-b border-slate-200">
          <p className="text-xs text-slate-500">Kontrol Akses Berbasis Peran (RBAC)</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Manajemen Pengguna
          </h1>
        </div>

        {currentUserRole !== 'admin' ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">Akses Khusus Administrator</p>
            <p className="text-xs text-slate-500 mt-1">
              Hanya akun dengan peran Admin yang dapat mengubah hak akses pengguna Madrasah lainnya.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Pengguna</th>
                    <th className="text-left font-medium px-4 py-3">Madrasah</th>
                    <th className="text-left font-medium px-4 py-3">Peran</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="text-right font-medium px-5 py-3">Ubah Akses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{u.displayName}</p>
                        <p className="text-xs font-mono text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{u.madrasahName || '-'}</td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span className={u.role === 'admin' ? 'text-emerald-800' : 'text-slate-700'}>
                          {u.role === 'admin' ? 'Admin' : 'Madrasah'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <span className={u.status === 'active' ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                          {u.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {u.uid === currentUserUid ? (
                          <span className="text-xs text-slate-400">Akun Anda</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const nextRole: UserRole = u.role === 'admin' ? 'madrasah' : 'admin';
                                onRequestConfirm({
                                  title: 'Ubah Peran Pengguna?',
                                  message: `Ubah peran ${u.displayName} menjadi ${nextRole === 'admin' ? 'Administrator' : 'Bendahara Madrasah'}?`,
                                  detail: u.email,
                                  confirmLabel: 'Simpan Peran',
                                  variant: 'warning',
                                  onConfirm: () => onUpdateUserRole(u, nextRole, u.status),
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              Jadikan {u.role === 'admin' ? 'Madrasah' : 'Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextStatus: UserStatus = u.status === 'active' ? 'inactive' : 'active';
                                onRequestConfirm({
                                  title: nextStatus === 'active' ? 'Aktifkan Pengguna?' : 'Nonaktifkan Pengguna?',
                                  message: `Status akun ${u.displayName} akan diubah menjadi ${nextStatus === 'active' ? 'Aktif' : 'Nonaktif'}.`,
                                  confirmLabel: 'Konfirmasi',
                                  variant: nextStatus === 'inactive' ? 'danger' : 'primary',
                                  onConfirm: () => onUpdateUserRole(u, u.role, nextStatus),
                                });
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">Jejak Rekam Aman (Append-Only Audit Trail)</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Riwayat Log Aktivitas
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <PaperSettingsControl
            value={printSettings}
            onChangeSize={setPaperSize}
            onChangeOrientation={setOrientation}
            compact
          />
          <button
            type="button"
            onClick={() => exportAuditPdf(filteredLogs, settings, printSettings)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Audit PDF
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari aktivitas, pengguna, atau modul..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg self-start"
        >
          <option value="all">Semua Modul</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada riwayat aktivitas audit.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-5 py-3 whitespace-nowrap">Waktu</th>
                  <th className="text-left font-medium px-4 py-3">Pengguna</th>
                  <th className="text-left font-medium px-4 py-3 whitespace-nowrap">Modul / Aksi</th>
                  <th className="text-left font-medium px-5 py-3">Deskripsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatWaktuTimestamp(l.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-900">{l.actorName}</p>
                      <p className="text-[11px] font-mono text-slate-500">{l.actorEmail} · {l.actorRole}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                      {l.module} · <span className="uppercase">{l.action}</span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">{l.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
