import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Banknote,
  Bell,
  BookOpen,
  Camera,
  Check,
  Contact,
  DatabaseBackup,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_LOGO_URL,
  DEFAULT_SETTINGS,
  type AppNotification,
  type AuditAction,
  type AuditLog,
  type BkuEntry,
  type ErkamItem,
  type KwitansiItem,
  type MadrasahSettings,
  type NavTab,
  type NotaItem,
  type NotifType,
  type PenerimaItem,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from './types/bos';
import {
  formatRupiah,
  formatWaktuTimestamp,
  getTahapDisplay,
  makeId,
  matchesTahap,
  normalizeTahap,
  truncate,
  type ActiveTahap,
} from './lib/format';
import { buildAutoKwitansiPayloads, getNextKwitansiSeq } from './lib/autoKwitansi';
import { computeErkamStageTotals } from './lib/erkamSplit';
import { clearAllDocPhotos, deleteDocPhotosByKeys, getAllDocPhotos, saveDocPhotos } from './lib/docPhotosDb';
import {
  buildBackupPayload,
  downloadBackupJson,
  type BackupPayloadV1,
  type ResetOptions,
  type RestoreOptions,
} from './lib/backup';
import { loadPenerimaList, savePenerimaList } from './lib/penerimaStore';
import type { ParsedErkamRow } from './lib/exports';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfirmCard, type ConfirmCardOptions } from './components/ConfirmCard';
import { LiveClock } from './components/LiveClock';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { PendapatanView } from './components/PendapatanView';
import { ErkamView } from './components/ErkamView';
import { KwitansiView } from './components/KwitansiView';
import { PenerimaView } from './components/PenerimaView';
import { NotaView } from './components/NotaView';
import { DokumentasiView } from './components/DokumentasiView';
import { BkuView } from './components/BkuView';
import { LaporanView } from './components/LaporanView';
import { PanduanView } from './components/PanduanView';
import { AuditUsersView } from './components/AuditUsersView';
import { BackupRestoreView } from './components/BackupRestoreView';
import { SettingsView } from './components/SettingsView';

interface ToastMessage {
  id: string;
  title: string;
  message: string;
  variant: 'emerald' | 'amber' | 'rose';
}

const CACHED_LOGO_STORAGE_KEY = 'bosku_cached_logo_url';

function readCachedLogoUrl(): string {
  try {
    return window.localStorage.getItem(CACHED_LOGO_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

function writeCachedLogoUrl(url?: string | null): void {
  try {
    const clean = (url || '').trim();
    if (clean) {
      window.localStorage.setItem(CACHED_LOGO_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(CACHED_LOGO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard; group: 'utama' | 'panduan' | 'kontrol' }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'utama' },
  { id: 'pendapatan', label: 'Pendapatan BOS', icon: Banknote, group: 'utama' },
  { id: 'erkam', label: 'Impor ERKAM', icon: FileSpreadsheet, group: 'utama' },
  { id: 'kwitansi', label: 'Kwitansi BOS', icon: Receipt, group: 'utama' },
  { id: 'penerima', label: 'Penerima', icon: Contact, group: 'utama' },
  { id: 'nota', label: 'Nota Penjualan', icon: FileText, group: 'utama' },
  { id: 'dokumentasi', label: 'Dokumentasi', icon: Camera, group: 'utama' },
  { id: 'bku', label: 'Buku Kas Umum', icon: Wallet, group: 'utama' },
  { id: 'laporan', label: 'Laporan & Rekap', icon: FileBarChart2, group: 'utama' },
  { id: 'panduan', label: 'Panduan Juknis BOS', icon: ShieldAlert, group: 'panduan' },
  { id: 'audit', label: 'Log Aktivitas', icon: History, group: 'kontrol' },
  { id: 'users', label: 'Manajemen User', icon: Users, group: 'kontrol' },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup, group: 'kontrol' },
  { id: 'settings', label: 'Kustomisasi', icon: Settings, group: 'kontrol' },
];

function BoskuApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('madrasah');
  const [profileReady, setProfileReady] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [prefillErkam, setPrefillErkam] = useState<ErkamItem | null>(null);
  const [prefillPenerima, setPrefillPenerima] = useState<PenerimaItem | null>(null);
  const [penerimaList, setPenerimaList] = useState<PenerimaItem[]>([]);

  const [settings, setSettings] = useState<MadrasahSettings>(() => DEFAULT_SETTINGS('guest'));
  const [erkam, setErkam] = useState<ErkamItem[]>([]);
  const [kwitansi, setKwitansi] = useState<KwitansiItem[]>([]);
  const [nota, setNota] = useState<NotaItem[]>([]);
  const [bku, setBku] = useState<BkuEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (!user) {
      setPenerimaList([]);
      return;
    }
    setPenerimaList(loadPenerimaList(user.uid));
  }, [user]);

  const handleSavePenerimaList = useCallback(
    (next: PenerimaItem[]) => {
      setPenerimaList(next);
      if (user) savePenerimaList(user.uid, next);
    },
    [user],
  );

  const [confirmOptions, setConfirmOptions] = useState<ConfirmCardOptions | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [sidebarLogoErr, setSidebarLogoErr] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const migratedSettingsRef = useRef(false);

  const showToast = useCallback(
    (title: string, message: string, variant: ToastMessage['variant'] = 'emerald') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const id = makeId('tst');
      setToast({ id, title, message, variant });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 4200);
    },
    [],
  );

  const handleQuickSavePenerima = useCallback(
    (data: Omit<PenerimaItem, 'id' | 'createdAt'>) => {
      const namaClean = data.nama.trim();
      if (!namaClean) return;
      setPenerimaList((prev) => {
        if (prev.some((p) => p.nama.trim().toLowerCase() === namaClean.toLowerCase())) return prev;
        const created: PenerimaItem = {
          id: makeId('pnr'),
          ...data,
          nama: namaClean.slice(0, 160),
          createdAt: Date.now(),
        };
        const next = [created, ...prev];
        if (user) savePenerimaList(user.uid, next);
        return next;
      });
      showToast('Penerima Tersimpan', `"${namaClean}" siap dipilih cepat pada kwitansi berikutnya.`);
    },
    [user, showToast],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setUserRole('madrasah');
        setProfileReady(false);
        setErkam([]);
        setKwitansi([]);
        setNota([]);
        setBku([]);
        setAuditLogs([]);
        setNotifications([]);
        setUsersList([]);
        setSettings(DEFAULT_SETTINGS('guest'));
      }
    });
    return () => unsub();
  }, []);

  // Bootstrap / upsert user profile & resolve effective role
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const bootstrapProfile = async () => {
      if (!user.emailVerified) {
        setLoginError('Akun Google Anda belum terverifikasi. Gunakan akun Google dengan email terverifikasi.');
        setProfileReady(true);
        return;
      }

      const isBootstrapped = user.email === BOOTSTRAPPED_ADMIN_EMAIL;
      let resolvedRole: UserRole = isBootstrapped ? 'admin' : 'madrasah';

      try {
        // Check admin grant doc for non-bootstrapped accounts
        if (!isBootstrapped) {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (adminSnap.exists()) {
            resolvedRole = 'admin';
          }
        }

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          const profilePayload = {
            uid: user.uid,
            email: user.email || '',
            displayName: (user.displayName || user.email || 'Pengguna Madrasah').slice(0, 120),
            role: resolvedRole,
            madrasahName: '',
            status: 'active' as UserStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, profilePayload);

          // Log initial login
          await setDoc(doc(db, 'auditLogs', makeId('log')), {
            ownerId: user.uid,
            actorUid: user.uid,
            actorEmail: user.email || '',
            actorName: (user.displayName || user.email || 'Pengguna').slice(0, 120),
            actorRole: resolvedRole,
            action: 'login',
            module: 'Autentikasi',
            entityId: user.uid,
            description: `Login pertama sebagai ${resolvedRole === 'admin' ? 'Administrator' : 'Madrasah'}.`,
            createdAt: serverTimestamp(),
          });
        } else {
          const data = userSnap.data() as UserProfile;
          if (data.status === 'inactive' && !isBootstrapped) {
            setLoginError('Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi admin sistem.');
            await signOut(auth);
            return;
          }
          // Only trust admin grant doc or bootstrapped email for actual rule-enforced admin role
          if (isBootstrapped) resolvedRole = 'admin';
        }

        // Ensure default settings doc exists for this user
        const settingsRef = doc(db, 'settings', user.uid);
        const settingsSnap = await getDoc(settingsRef);
        if (!settingsSnap.exists()) {
          const def = DEFAULT_SETTINGS(user.uid);
          await setDoc(settingsRef, {
            ...def,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!cancelled) {
          setUserRole(resolvedRole);
          setProfileReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      }
    };

    void bootstrapProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Scoped real-time Firestore listeners (never write inside onSnapshot)
  useEffect(() => {
    if (!authReady || !user || !profileReady || !user.emailVerified) return;
    const isAdmin = userRole === 'admin';
    const uid = user.uid;

    const unsubs: (() => void)[] = [];

    // Settings (current user's own settings doc)
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as Partial<MadrasahSettings>;
            const mergedLogo = (d.logoUrl ?? '').trim();
            if (mergedLogo) writeCachedLogoUrl(mergedLogo);
            setSettings({
              ...DEFAULT_SETTINGS(uid),
              ...d,
              ownerId: uid,
            });
          }
          setSettingsLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `settings/${uid}`),
      ),
    );

    const makeScopedQuery = (colName: string, maxRows: number) =>
      isAdmin
        ? query(collection(db, colName), orderBy('createdAt', 'desc'), limit(maxRows))
        : query(
            collection(db, colName),
            where('ownerId', '==', uid),
            limit(maxRows),
          );

    const sortByCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } | null }>(arr: T[]) =>
      [...arr].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

    unsubs.push(
      onSnapshot(
        makeScopedQuery('erkam', 1000),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ErkamItem, 'id'>) }));
          setErkam(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'erkam'),
      ),
    );

    unsubs.push(
      onSnapshot(
        makeScopedQuery('kwitansi', 1500),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KwitansiItem, 'id'>) }));
          setKwitansi(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'kwitansi'),
      ),
    );

    unsubs.push(
      onSnapshot(
        makeScopedQuery('nota', 500),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotaItem, 'id'>) }));
          setNota(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'nota'),
      ),
    );

    unsubs.push(
      onSnapshot(
        makeScopedQuery('bku', 1000),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BkuEntry, 'id'>) }));
          setBku(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bku'),
      ),
    );

    unsubs.push(
      onSnapshot(
        makeScopedQuery('auditLogs', 100),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
          setAuditLogs(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs'),
      ),
    );

    unsubs.push(
      onSnapshot(
        makeScopedQuery('notifications', 50),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
          setNotifications(sortByCreatedDesc(rows));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
      ),
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            setUsersList(snap.docs.map((d) => d.data() as UserProfile));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
        ),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, profileReady, userRole]);

  // One-time migration for legacy placeholder settings ("MTs Swasta Contoh Berkibar" / "Triwulan ...")
  useEffect(() => {
    if (!user || !profileReady || !settingsLoaded || migratedSettingsRef.current) return;
    const isLegacyName =
      /contoh berkibar/i.test(settings.namaMadrasah || '') ||
      /mts swasta contoh/i.test(settings.namaMadrasah || '');
    const isLegacyTahap = /triwulan/i.test(settings.tahapBos || '');

    if (!isLegacyName && !isLegacyTahap) return;
    migratedSettingsRef.current = true;

    const defaults = DEFAULT_SETTINGS(user.uid);
    const patch: Partial<MadrasahSettings> = {
      ...(isLegacyName
        ? {
            namaMadrasah: defaults.namaMadrasah,
            jenjangMadrasah: defaults.jenjangMadrasah,
            statusMadrasah: defaults.statusMadrasah,
            nsm: defaults.nsm,
            npsn: defaults.npsn,
            alamat: defaults.alamat,
            kabupaten: defaults.kabupaten,
            provinsi: defaults.provinsi,
            namaKepala: defaults.namaKepala,
            namaBendahara: defaults.namaBendahara,
            kopBaris1: defaults.kopBaris1,
            kopBaris2: defaults.kopBaris2,
            kopBaris3: defaults.kopBaris3,
            tampilkanNip: defaults.tampilkanNip,
            tahunAnggaran: defaults.tahunAnggaran,
            paguAnggaran: defaults.paguAnggaran,
          }
        : {}),
      ...(isLegacyTahap ? { tahapBos: normalizeTahap(settings.tahapBos) } : {}),
    };

    void (async () => {
      try {
        await updateDoc(doc(db, 'settings', user.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        if (isLegacyName) {
          await updateDoc(doc(db, 'users', user.uid), {
            madrasahName: defaults.namaMadrasah,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `settings/${user.uid}`);
      }
    })();
  }, [user, profileReady, settingsLoaded, settings.namaMadrasah, settings.tahapBos]);

  const activeTahap: ActiveTahap = useMemo(() => normalizeTahap(settings.tahapBos), [settings.tahapBos]);

  const effectiveSettings = useMemo<MadrasahSettings>(() => {
    const isLegacyName =
      /contoh berkibar/i.test(settings.namaMadrasah || '') ||
      /mts swasta contoh/i.test(settings.namaMadrasah || '');
    const defaults = DEFAULT_SETTINGS(settings.ownerId);
    return {
      ...settings,
      ...(isLegacyName
        ? {
            namaMadrasah: defaults.namaMadrasah,
            jenjangMadrasah: defaults.jenjangMadrasah,
            statusMadrasah: defaults.statusMadrasah,
            kopBaris1: defaults.kopBaris1,
            kopBaris2: defaults.kopBaris2,
            kopBaris3: defaults.kopBaris3,
            alamat: defaults.alamat,
            kabupaten: defaults.kabupaten,
            provinsi: defaults.provinsi,
            namaKepala: defaults.namaKepala,
            namaBendahara: defaults.namaBendahara,
          }
        : {}),
      tahapBos: activeTahap,
    };
  }, [settings, activeTahap]);

  // Global Tahap 1 / Tahap 2 filtering so every view follows the active stage
  const filteredErkam = useMemo(
    () => erkam.filter((e) => matchesTahap(e.sumberDana, undefined, activeTahap)),
    [erkam, activeTahap],
  );

  const filteredKwitansi = useMemo(
    () => kwitansi.filter((k) => matchesTahap(k.sumberDana, k.tanggal, activeTahap)),
    [kwitansi, activeTahap],
  );

  const kwitansiIdSetAll = useMemo(() => new Map(kwitansi.map((k) => [k.id, k])), [kwitansi]);

  const filteredNota = useMemo(
    () =>
      nota.filter((n) => {
        if (n.kwitansiId) {
          const linked = kwitansiIdSetAll.get(n.kwitansiId);
          if (linked) return matchesTahap(linked.sumberDana, linked.tanggal, activeTahap);
        }
        return matchesTahap(undefined, n.tanggal, activeTahap);
      }),
    [nota, kwitansiIdSetAll, activeTahap],
  );

  const filteredBku = useMemo(
    () =>
      bku.filter((b) => {
        if (b.refKwitansiId) {
          const linked = kwitansiIdSetAll.get(b.refKwitansiId);
          if (linked) return matchesTahap(linked.sumberDana, linked.tanggal, activeTahap);
        }
        return matchesTahap(b.uraian, b.tanggal, activeTahap);
      }),
    [bku, kwitansiIdSetAll, activeTahap],
  );

  const handleChangeTahap = async (next: ActiveTahap) => {
    setSettings((prev) => ({ ...prev, tahapBos: next }));
    showToast(`Menampilkan BOS ${getTahapDisplay(next)}`, `Seluruh data LPJ disesuaikan ke ${getTahapDisplay(next)}.`);
    if (!user) return;
    try {
      await updateDoc(doc(db, 'settings', user.uid), {
        tahapBos: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `settings/${user.uid}`);
    }
  };

  // Helpers: audit log & automatic notification
  const writeAudit = useCallback(
    async (
      action: AuditAction,
      module: string,
      entityId: string,
      description: string,
      targetOwnerId?: string,
    ) => {
      if (!user) return;
      const id = makeId('log');
      try {
        await setDoc(doc(db, 'auditLogs', id), {
          ownerId: targetOwnerId || user.uid,
          actorUid: user.uid,
          actorEmail: (user.email || '').slice(0, 160),
          actorName: (user.displayName || user.email || 'Pengguna').slice(0, 120),
          actorRole: userRole,
          action,
          module: module.slice(0, 60),
          entityId: entityId.slice(0, 128),
          description: truncate(description, 355),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
      }
    },
    [user, userRole],
  );

  const pushNotif = useCallback(
    async (
      title: string,
      message: string,
      type: NotifType,
      refModule: string,
      toastVariant: ToastMessage['variant'] = 'emerald',
    ) => {
      if (!user) return;
      const id = makeId('ntf');
      try {
        await setDoc(doc(db, 'notifications', id), {
          ownerId: user.uid,
          title: truncate(title, 118),
          message: truncate(message, 295),
          type,
          isRead: false,
          refModule: refModule.slice(0, 60),
          createdAt: serverTimestamp(),
        });
        showToast(title, message, toastVariant);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
      }
    },
    [user, showToast],
  );

  const requestConfirm = useCallback((opts: ConfirmCardOptions) => {
    setConfirmOptions({
      ...opts,
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await opts.onConfirm();
        } catch (err) {
          console.error('Action failed:', err);
          showToast(
            'Gagal Memproses Permintaan',
            'Terjadi kendala saat menyimpan data ke server. Silakan periksa koneksi dan coba lagi.',
            'rose',
          );
        } finally {
          setConfirmOptions(null);
          setConfirmLoading(false);
        }
      },
    });
  }, [showToast]);

  const handleGoogleLogin = async () => {
    setLoginError(null);
    setLoginLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      console.error('Google Sign-In error:', code, err);
      const host = window.location.hostname;
      if (code === 'auth/popup-closed-by-user') {
        setLoginError('Jendela login Google ditutup sebelum proses selesai.');
      } else if (code === 'auth/cancelled-popup-request') {
        setLoginError('Permintaan login sebelumnya dibatalkan. Silakan klik tombol Masuk sekali saja dan tunggu jendela Google muncul.');
      } else if (code === 'auth/popup-blocked') {
        setLoginError('Pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini pada ikon di bilah alamat browser, lalu coba lagi.');
      } else if (code === 'auth/unauthorized-domain') {
        setLoginError(
          `Domain "${host}" belum terdaftar di Authorized domains Firebase. Buka Firebase Console (project extended-nature-271nt) → Authentication → Settings → Authorized domains, lalu tambahkan "${host}".`,
        );
      } else if (code === 'auth/operation-not-allowed') {
        setLoginError('Metode login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method → Google).');
      } else if (code === 'auth/network-request-failed') {
        setLoginError('Koneksi ke server autentikasi Google gagal. Periksa koneksi internet, VPN, atau firewall jaringan Anda.');
      } else if (code === 'auth/web-storage-unsupported') {
        setLoginError('Browser memblokir cookie/penyimpanan pihak ketiga. Izinkan cookie untuk situs ini atau buka langsung di tab baru.');
      } else {
        setLoginError(
          `Gagal masuk dengan Google${code ? ` (${code})` : ''}. Pastikan pop-up diizinkan, domain sudah terdaftar di Firebase, dan koneksi internet stabil.`,
        );
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setActiveTab('dashboard');
    setNotifOpen(false);
  };

  // ---- Helper: write auto-generated draft kwitansi in safe 350-op chunks ----
  const writeAutoKwitansiDocs = async (
    erkamEntries: Array<
      Pick<
        ErkamItem,
        | 'id'
        | 'kodeKegiatan'
        | 'komponenBos'
        | 'uraianKegiatan'
        | 'satuan'
        | 'volume'
        | 'hargaSatuan'
        | 'jumlahAnggaran'
        | 'sumberDana'
      >
    >,
  ): Promise<number> => {
    if (!user || erkamEntries.length === 0) return 0;
    const startSeq = getNextKwitansiSeq(kwitansi, effectiveSettings.nomorAwalKwitansi);
    const payloads = buildAutoKwitansiPayloads(
      erkamEntries,
      startSeq,
      effectiveSettings,
      activeTahap,
      user.displayName || user.email || 'Bendahara BOS',
    );
    if (payloads.length === 0) return 0;

    const CHUNK_SIZE = 350;
    for (let i = 0; i < payloads.length; i += CHUNK_SIZE) {
      const chunk = payloads.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      chunk.forEach((p) => {
        batch.set(doc(db, 'kwitansi', makeId('kwt')), {
          ownerId: user.uid,
          ...p,
          createdAt: ts,
          updatedAt: ts,
        });
      });
      await batch.commit();
    }
    return payloads.length;
  };

  // ---- ERKAM items that don't yet have any linked kwitansi ----
  const missingKwitansiErkam = useMemo(() => {
    const linkedIds = new Set(kwitansi.map((k) => k.erkamId).filter(Boolean));
    return filteredErkam.filter((e) => e.jumlahAnggaran > 0 && !linkedIds.has(e.id));
  }, [filteredErkam, kwitansi]);

  const handleGenerateMissingKwitansi = async () => {
    if (!user || missingKwitansiErkam.length === 0) return;
    try {
      const count = await writeAutoKwitansiDocs(missingKwitansiErkam);
      await writeAudit(
        'create',
        'Kwitansi',
        'auto_sync_erkam',
        `Membuat otomatis ${count} draft Kwitansi Dana BOS dari ${missingKwitansiErkam.length} item e-RKAM.`,
      );
      await pushNotif(
        'Kwitansi Otomatis Dibuat',
        `${count} draft kwitansi (per bulan/nota) berhasil dibuat dari e-RKAM.`,
        'transaksi',
        'kwitansi',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'kwitansi_auto_generate');
    }
  };

  // ---- ERKAM CRUD ----
  const handleCreateErkam = async (
    data: Omit<ErkamItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    const id = makeId('erk');
    const safeSumberDana = (data.sumberDana || `BOS ${getTahapDisplay(activeTahap)}`).slice(0, 80);
    const safeErkam = {
      id,
      kodeKegiatan: (data.kodeKegiatan || '02.01.01').slice(0, 40),
      kodeRekening: (data.kodeRekening || '5.1.02.01.01.0024').slice(0, 40),
      uraianKegiatan: data.uraianKegiatan.slice(0, 260),
      komponenBos: (data.komponenBos || '2.1 Kegiatan Rutin (Operasional, ATK, Daya & Jasa, Pemeliharaan)').slice(0, 140),
      subKategori: (data.subKategori || '').slice(0, 140),
      satuan: (data.satuan || 'Paket').slice(0, 40),
      volume: Math.max(0, Number(data.volume) || 0),
      hargaSatuan: Math.max(0, Number(data.hargaSatuan) || 0),
      jumlahAnggaran: Math.max(0, Number(data.jumlahAnggaran) || 0),
      realisasiJumlah: Math.max(0, Number(data.realisasiJumlah) || 0),
      sumberDana: safeSumberDana,
      status: data.status,
    };
    try {
      await setDoc(doc(db, 'erkam', id), {
        ownerId: user.uid,
        kodeKegiatan: safeErkam.kodeKegiatan,
        kodeRekening: safeErkam.kodeRekening,
        uraianKegiatan: safeErkam.uraianKegiatan,
        komponenBos: safeErkam.komponenBos,
        subKategori: safeErkam.subKategori,
        satuan: safeErkam.satuan,
        volume: safeErkam.volume,
        hargaSatuan: safeErkam.hargaSatuan,
        jumlahAnggaran: safeErkam.jumlahAnggaran,
        realisasiJumlah: safeErkam.realisasiJumlah,
        sumberDana: safeErkam.sumberDana,
        status: safeErkam.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const autoCount = await writeAutoKwitansiDocs([safeErkam]);
      await writeAudit(
        'create',
        'ERKAM',
        id,
        `Menambah rencana ERKAM: ${data.uraianKegiatan} (${formatRupiah(data.jumlahAnggaran)}) & otomatis membuat ${autoCount} draft kwitansi.`,
      );
      await pushNotif(
        'ERKAM & Kwitansi Otomatis Dibuat',
        `${data.kodeKegiatan} — ${data.uraianKegiatan} (${autoCount} draft kwitansi otomatis).`,
        'erkam',
        'erkam',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `erkam/${id}`);
    }
  };

  const handleUpdateErkam = async (
    id: string,
    data: Partial<Omit<ErkamItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => {
    try {
      await updateDoc(doc(db, 'erkam', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
      await writeAudit('update', 'ERKAM', id, `Memperbarui item ERKAM: ${data.uraianKegiatan || id}`);
      showToast('ERKAM Diperbarui', 'Perubahan rencana anggaran berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `erkam/${id}`);
    }
  };

  const handleDeleteErkam = async (item: ErkamItem) => {
    try {
      await deleteDoc(doc(db, 'erkam', item.id));
      await writeAudit('delete', 'ERKAM', item.id, `Menghapus rencana ERKAM: ${item.uraianKegiatan}`, item.ownerId);
      showToast('ERKAM Dihapus', `${item.kodeKegiatan} telah dihapus.`, 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `erkam/${item.id}`);
    }
  };

  const handleBulkDeleteErkam = async (itemsToDelete: ErkamItem[]) => {
    if (!user || itemsToDelete.length === 0) return;
    const CHUNK_SIZE = 350;

    const deletedErkamIds = new Set(itemsToDelete.map((it) => it.id));
    const deletedKodeSet = new Set(
      itemsToDelete.map((it) => (it.kodeKegiatan || '').trim()).filter(Boolean),
    );
    const remainingErkam = erkam.filter((it) => !deletedErkamIds.has(it.id));
    const remainingErkamIds = new Set(remainingErkam.map((it) => it.id));
    const remainingKodeSet = new Set(
      remainingErkam.map((it) => (it.kodeKegiatan || '').trim()).filter(Boolean),
    );
    const deletingAllErkam = remainingErkam.length === 0;

    // Identify every Kwitansi Dana BOS (which powers Dokumentasi Kwitansi Dana BOS 1:1)
    // that belongs to the deleted ERKAM items or is orphaned.
    const matchedKwitansi = deletingAllErkam
      ? kwitansi
      : kwitansi.filter((kw) => {
          const erkId = (kw.erkamId || '').trim();
          if (erkId) {
            // Linked to deleted ERKAM OR orphaned from an already-deleted ERKAM
            return deletedErkamIds.has(erkId) || !remainingErkamIds.has(erkId);
          }
          const kode = (kw.kodeKegiatan || '').trim();
          return Boolean(kode) && deletedKodeSet.has(kode) && !remainingKodeSet.has(kode);
        });

    const deletableKwitansi = matchedKwitansi.filter(
      (kw) => userRole === 'admin' || kw.status !== 'terverifikasi',
    );
    const skippedLockedCount = matchedKwitansi.length - deletableKwitansi.length;

    const deleteRefs: Array<{ col: 'erkam' | 'kwitansi'; id: string }> = [
      ...itemsToDelete.map((it) => ({ col: 'erkam' as const, id: it.id })),
      ...deletableKwitansi.map((kw) => ({ col: 'kwitansi' as const, id: kw.id })),
    ];

    try {
      for (let i = 0; i < deleteRefs.length; i += CHUNK_SIZE) {
        const chunk = deleteRefs.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((ref) => {
          batch.delete(doc(db, ref.col, ref.id));
        });
        await batch.commit();
      }

      // Clean up Dokumentasi Kwitansi Dana BOS photos stored in IndexedDB so zero photos linger
      if (deletingAllErkam && skippedLockedCount === 0) {
        await clearAllDocPhotos();
      } else if (deletableKwitansi.length > 0) {
        const deletedKwIds = new Set(deletableKwitansi.map((kw) => kw.id));
        const deletedKwNomors = new Set(
          deletableKwitansi
            .map((kw) => (kw.nomorKwitansi || '').trim().toLowerCase())
            .filter(Boolean),
        );
        const photoKeys: string[] = [];
        deletableKwitansi.forEach((kw) => {
          photoKeys.push(`kwt_${kw.id}`);
        });
        nota.forEach((n) => {
          const normNomor = (n.nomorKwitansi || '').trim().toLowerCase();
          if (
            (n.kwitansiId && deletedKwIds.has(n.kwitansiId)) ||
            (normNomor && deletedKwNomors.has(normNomor))
          ) {
            photoKeys.push(n.id);
          }
        });
        await deleteDocPhotosByKeys(photoKeys);
      }

      const detailNote =
        deletableKwitansi.length > 0
          ? ` beserta ${deletableKwitansi.length} Kwitansi Dana BOS & Dokumentasi Kwitansi terkait`
          : '';
      const lockedNote =
        skippedLockedCount > 0
          ? ` (${skippedLockedCount} kwitansi terverifikasi tidak dihapus karena terkunci)`
          : '';

      await writeAudit(
        'delete',
        'ERKAM',
        'bulk_delete',
        `Menghapus massal ${itemsToDelete.length} item rencana ERKAM${detailNote}${lockedNote} (${getTahapDisplay(activeTahap)}).`,
      );
      showToast(
        'Hapus Massal Berhasil',
        `${itemsToDelete.length} item ERKAM${detailNote} telah dihapus bersih.${lockedNote}`,
        'amber',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'erkam_bulk_delete');
    }
  };

  const syncPendapatanFromErkam = useCallback(
    async (
      erkamSource: Array<Pick<ErkamItem, 'jumlahAnggaran' | 'sumberDana'>>,
      targetYear?: string,
    ): Promise<{ tahap1: number; tahap2: number; count: number; year: string }> => {
      const year =
        targetYear && /^\d{4}$/.test(targetYear)
          ? targetYear
          : /^\d{4}$/.test(effectiveSettings.tahunAnggaran)
            ? effectiveSettings.tahunAnggaran
            : String(new Date().getFullYear());
      if (!user) return { tahap1: 0, tahap2: 0, count: 0, year };

      const breakdown = computeErkamStageTotals(erkamSource);
      const stages: Array<{
        key: 't1' | 't2';
        label: 'Tahap 1' | 'Tahap 2';
        amount: number;
        tanggal: string;
        noBukti: string;
      }> = [
        {
          key: 't1',
          label: 'Tahap 1',
          amount: breakdown.tahap1,
          tanggal: `${year}-01-15`,
          noBukti: `BKM/BOS/${year}/T1-ERKAM`,
        },
        {
          key: 't2',
          label: 'Tahap 2',
          amount: breakdown.tahap2,
          tanggal: `${year}-07-15`,
          noBukti: `BKM/BOS/${year}/T2-ERKAM`,
        },
      ];

      let count = 0;
      const uidPart = user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'usr';

      for (const st of stages) {
        if (st.amount <= 0) continue;
        const docId = `bkm_sync_${uidPart}_${year}_${st.key}`;
        const existing = bku.find((b) => b.id === docId || b.noBukti === st.noBukti);
        const uraian = `Penerimaan Dana BOS ${st.label} Tahun ${year} — Sinkronisasi e-RKAM`.slice(
          0,
          320,
        );
        const payload = {
          tanggal: st.tanggal,
          noBukti: st.noBukti,
          kodeRekening: '4.2.01',
          uraian,
          jenis: 'penerimaan' as const,
          debit: Math.round(st.amount),
          kredit: 0,
          metodeKas: 'bank' as const,
          refKwitansiId: '',
        };

        if (existing) {
          await updateDoc(doc(db, 'bku', existing.id), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'bku', docId), {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        count += 1;
      }

      return { tahap1: breakdown.tahap1, tahap2: breakdown.tahap2, count, year };
    },
    [bku, effectiveSettings.tahunAnggaran, user],
  );

  const handleSyncPendapatanFromErkam = useCallback(
    async (tahun: string) => {
      if (!user) return;
      try {
        const res = await syncPendapatanFromErkam(erkam, tahun);
        if (res.count === 0) {
          showToast(
            'Data e-RKAM Kosong',
            'Impor berkas e-RKAM terlebih dahulu agar Pendapatan BOS Tahap 1 & 2 dapat disinkronkan.',
            'amber',
          );
          return;
        }
        await writeAudit(
          'update',
          'Pendapatan BOS',
          `sync_${res.year}`,
          `Sinkronisasi Pendapatan BOS TA ${res.year} dari e-RKAM (Tahap 1: ${formatRupiah(res.tahap1)}, Tahap 2: ${formatRupiah(res.tahap2)}).`,
        );
        showToast(
          'Pendapatan BOS Tersinkron',
          `TA ${res.year} — Tahap 1: ${formatRupiah(res.tahap1)} · Tahap 2: ${formatRupiah(res.tahap2)}.`,
          'emerald',
        );
      } catch (err) {
        showToast(
          'Sinkronisasi Gagal',
          'Tidak dapat menyinkronkan Pendapatan BOS dari e-RKAM. Silakan coba lagi.',
          'rose',
        );
        handleFirestoreError(err, OperationType.WRITE, 'bku_sync_erkam');
      }
    },
    [erkam, showToast, syncPendapatanFromErkam, user, writeAudit],
  );

  const handleImportErkamBatch = async (rows: ParsedErkamRow[]) => {
    if (!user || rows.length === 0) return;
    const CHUNK_SIZE = 350;
    const createdErkamEntries: Array<
      Pick<
        ErkamItem,
        | 'id'
        | 'kodeKegiatan'
        | 'komponenBos'
        | 'uraianKegiatan'
        | 'satuan'
        | 'volume'
        | 'hargaSatuan'
        | 'jumlahAnggaran'
        | 'sumberDana'
      >
    > = [];

    try {
      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const chunk = rows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        const ts = serverTimestamp();

        chunk.forEach((r) => {
          const id = makeId('erk');
          const docFields = {
            kodeKegiatan: (r.kodeKegiatan || '02.01.01').slice(0, 40),
            kodeRekening: (r.kodeRekening || '5.1.02.01.01.0024').slice(0, 40),
            uraianKegiatan: (r.uraianKegiatan || 'Kegiatan BOS').slice(0, 260),
            komponenBos: (r.komponenBos || '2.1 Kegiatan Rutin (Operasional, ATK, Daya & Jasa, Pemeliharaan)').slice(0, 140),
            subKategori: (r.subKategori || '').slice(0, 140),
            satuan: (r.satuan || 'Paket').slice(0, 40),
            volume: Math.max(0, Number(r.volume) || 1),
            hargaSatuan: Math.max(0, Number(r.hargaSatuan) || 0),
            jumlahAnggaran: Math.max(0, Number(r.jumlahAnggaran) || 0),
            sumberDana: (r.sumberDana || `BOS ${getTahapDisplay(activeTahap)}`).slice(0, 80),
          };
          createdErkamEntries.push({ id, ...docFields });

          // Do NOT include `id` inside the Firestore document (disallowed by isValidErkam hasOnly)
          batch.set(doc(db, 'erkam', id), {
            ownerId: user.uid,
            kodeKegiatan: docFields.kodeKegiatan,
            kodeRekening: docFields.kodeRekening,
            uraianKegiatan: docFields.uraianKegiatan,
            komponenBos: docFields.komponenBos,
            subKategori: docFields.subKategori,
            satuan: docFields.satuan,
            volume: docFields.volume,
            hargaSatuan: docFields.hargaSatuan,
            jumlahAnggaran: docFields.jumlahAnggaran,
            realisasiJumlah: 0,
            sumberDana: docFields.sumberDana,
            status: 'belum_terealisasi',
            createdAt: ts,
            updatedAt: ts,
          });
        });

        await batch.commit();
      }

      let autoCount = 0;
      try {
        autoCount = await writeAutoKwitansiDocs(createdErkamEntries);
      } catch (kwitErr) {
        console.error('Auto kwitansi generation failed after ERKAM import:', kwitErr);
      }

      let syncedIncome: { tahap1: number; tahap2: number; count: number; year: string } | null =
        null;
      try {
        syncedIncome = await syncPendapatanFromErkam(
          [...erkam, ...createdErkamEntries],
          effectiveSettings.tahunAnggaran,
        );
      } catch (syncErr) {
        console.error('Auto Pendapatan BOS sync failed after ERKAM import:', syncErr);
      }

      const incomeNote =
        syncedIncome && syncedIncome.count > 0
          ? ` Pendapatan BOS TA ${syncedIncome.year} otomatis disinkronkan (T1: ${formatRupiah(syncedIncome.tahap1)}, T2: ${formatRupiah(syncedIncome.tahap2)}).`
          : '';

      await writeAudit(
        'import',
        'ERKAM',
        'batch',
        `Mengimpor ${rows.length} baris Laporan e-RKAM & otomatis membuat ${autoCount} draft Kwitansi Dana BOS.${incomeNote}`,
      );
      if (autoCount > 0) {
        await pushNotif(
          'Impor e-RKAM & Kwitansi Otomatis',
          `${rows.length} item e-RKAM diimpor dan ${autoCount} draft kwitansi (per bulan/nota) otomatis dibuat.${incomeNote}`,
          'erkam',
          'erkam',
        );
      } else {
        await pushNotif(
          'Impor e-RKAM Berhasil',
          `${rows.length} item rencana e-RKAM berhasil disimpan ke database.${incomeNote}`,
          'erkam',
          'erkam',
        );
      }
    } catch (err) {
      showToast(
        'Impor e-RKAM Gagal',
        err instanceof Error && err.message.includes('permission')
          ? 'Akses ditolak saat menyimpan data ERKAM. Pastikan Anda sudah masuk dengan akun yang terverifikasi.'
          : 'Gagal menyimpan data impor e-RKAM ke database. Silakan coba lagi.',
        'rose',
      );
      handleFirestoreError(err, OperationType.WRITE, 'erkam_import_batch');
    }
  };

  // ---- KWITANSI CRUD ----
  const handleCreateKwitansi = async (
    data: Omit<KwitansiItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    syncBku: boolean,
  ) => {
    if (!user) return;
    const id = makeId('kwt');
    const ts = serverTimestamp();
    const batch = writeBatch(db);

    const safeStatus = data.status === 'terverifikasi' && userRole !== 'admin' ? 'lunas' : data.status;

    batch.set(doc(db, 'kwitansi', id), {
      ownerId: user.uid,
      nomorKwitansi: data.nomorKwitansi.slice(0, 80),
      tanggal: data.tanggal.slice(0, 20),
      kodeKegiatan: data.kodeKegiatan.slice(0, 40),
      erkamId: (data.erkamId || '').slice(0, 128),
      komponenBos: data.komponenBos.slice(0, 140),
      uraian: data.uraian.slice(0, 360),
      diterimaDari: (data.diterimaDari || '').slice(0, 160),
      dibayarKepada: data.dibayarKepada.slice(0, 160),
      npwpToko: (data.npwpToko || '').slice(0, 40),
      alamatToko: (data.alamatToko || '').slice(0, 240),
      kategoriPajak: data.kategoriPajak,
      jumlahBruto: data.jumlahBruto,
      ppn: data.ppn,
      pph21: data.pph21,
      pph22: data.pph22,
      pph23: data.pph23,
      pph4Ayat2: data.pph4Ayat2,
      totalPajak: data.totalPajak,
      jumlahNetto: data.jumlahNetto,
      metodeBayar: data.metodeBayar,
      sumberDana: (data.sumberDana || `BOS ${getTahapDisplay(activeTahap)}`).slice(0, 80),
      status: safeStatus,
      dibuatOleh: (data.dibuatOleh || user.displayName || 'Bendahara').slice(0, 120),
      createdAt: ts,
      updatedAt: ts,
    });

    if (syncBku) {
      batch.set(doc(db, 'bku', makeId('bku')), {
        ownerId: user.uid,
        tanggal: data.tanggal.slice(0, 20),
        noBukti: data.nomorKwitansi.slice(0, 80),
        kodeRekening: data.kodeKegiatan.slice(0, 60),
        uraian: `${data.uraian} (${data.dibayarKepada})`.slice(0, 320),
        jenis: 'pengeluaran',
        debit: 0,
        kredit: data.jumlahBruto,
        metodeKas: data.metodeBayar === 'tunai' ? 'tunai' : 'bank',
        refKwitansiId: id,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    // Update linked ERKAM item realization
    if (data.erkamId) {
      const targetErkam = erkam.find((e) => e.id === data.erkamId);
      if (targetErkam) {
        const nextRealisasi = (targetErkam.realisasiJumlah || 0) + data.jumlahBruto;
        const nextStatus =
          nextRealisasi >= targetErkam.jumlahAnggaran && targetErkam.jumlahAnggaran > 0
            ? 'selesai'
            : nextRealisasi > 0
              ? 'sebagian'
              : 'belum_terealisasi';
        batch.update(doc(db, 'erkam', targetErkam.id), {
          realisasiJumlah: nextRealisasi,
          status: nextStatus,
          updatedAt: ts,
        });
      }
    }

    try {
      await batch.commit();
      await writeAudit(
        'create',
        'Kwitansi',
        id,
        `Menerbitkan kwitansi ${data.nomorKwitansi} sebesar ${formatRupiah(data.jumlahBruto)}${data.totalPajak > 0 ? ` (pajak ${formatRupiah(data.totalPajak)})` : ''}.`,
      );
      await pushNotif(
        'Transaksi Kwitansi Baru',
        `${data.nomorKwitansi} · ${formatRupiah(data.jumlahBruto)} kepada ${data.dibayarKepada}${syncBku ? ' (sinkron ke BKU)' : ''}.`,
        data.totalPajak > 0 ? 'pajak' : 'transaksi',
        'kwitansi',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `kwitansi/${id}`);
    }
  };

  const syncErkamRealisasiFromKwitansi = useCallback(
    async (affectedErkamIds: string[], nextKwitansiList: KwitansiItem[]) => {
      const uniqueIds = Array.from(new Set(affectedErkamIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      const CHUNK_SIZE = 350;
      const updates: Array<{ id: string; realisasiJumlah: number; status: ErkamItem['status'] }> = [];

      uniqueIds.forEach((erkId) => {
        const target = erkam.find((e) => e.id === erkId);
        if (!target) return;
        const sumRealisasi = nextKwitansiList
          .filter((k) => k.erkamId === erkId)
          .reduce((s, k) => s + (Number(k.jumlahBruto) || 0), 0);
        const rounded = Math.max(0, Math.round(sumRealisasi));
        const nextStatus: ErkamItem['status'] =
          rounded >= target.jumlahAnggaran && target.jumlahAnggaran > 0
            ? 'selesai'
            : rounded > 0
              ? 'sebagian'
              : 'belum_terealisasi';
        if (rounded !== (target.realisasiJumlah || 0) || nextStatus !== target.status) {
          updates.push({ id: erkId, realisasiJumlah: rounded, status: nextStatus });
        }
      });

      for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        updates.slice(i, i + CHUNK_SIZE).forEach((u) => {
          batch.update(doc(db, 'erkam', u.id), {
            realisasiJumlah: u.realisasiJumlah,
            status: u.status,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    },
    [erkam],
  );

  const handleUpdateKwitansi = async (
    id: string,
    data: Partial<Omit<KwitansiItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => {
    const prevKw = kwitansi.find((k) => k.id === id);
    try {
      await updateDoc(doc(db, 'kwitansi', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
      if (prevKw) {
        const nextList = kwitansi.map((k) => (k.id === id ? { ...k, ...data } : k));
        await syncErkamRealisasiFromKwitansi([prevKw.erkamId, data.erkamId || ''], nextList);
      }
      await writeAudit('update', 'Kwitansi', id, `Memperbarui kwitansi ${data.nomorKwitansi || id}.`);
      showToast('Kwitansi Diperbarui', 'Perubahan bukti kwitansi tersimpan ke Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `kwitansi/${id}`);
    }
  };

  const handleVerifyKwitansi = async (item: KwitansiItem) => {
    if (userRole !== 'admin') return;
    try {
      await updateDoc(doc(db, 'kwitansi', item.id), {
        status: 'terverifikasi',
        updatedAt: serverTimestamp(),
      });
      await writeAudit('update', 'Kwitansi', item.id, `Memverifikasi & mengunci kwitansi ${item.nomorKwitansi}.`, item.ownerId);
      await pushNotif(
        'Kwitansi Diverifikasi',
        `${item.nomorKwitansi} telah diverifikasi dan dikunci oleh Administrator.`,
        'transaksi',
        'kwitansi',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `kwitansi/${item.id}`);
    }
  };

  const handleDeleteKwitansi = async (item: KwitansiItem) => {
    try {
      await deleteDoc(doc(db, 'kwitansi', item.id));
      await deleteDocPhotosByKeys([`kwt_${item.id}`]);
      if (item.erkamId) {
        const nextList = kwitansi.filter((k) => k.id !== item.id);
        await syncErkamRealisasiFromKwitansi([item.erkamId], nextList);
      }
      await writeAudit('delete', 'Kwitansi', item.id, `Menghapus kwitansi ${item.nomorKwitansi} (${formatRupiah(item.jumlahBruto)}).`, item.ownerId);
      showToast('Kwitansi Dihapus', `${item.nomorKwitansi} dan dokumentasinya telah dihapus.`, 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `kwitansi/${item.id}`);
    }
  };

  const handleBulkDeleteKwitansi = async (itemsToDelete: KwitansiItem[]) => {
    if (!user || itemsToDelete.length === 0) return;
    const CHUNK_SIZE = 350;

    const deletable = itemsToDelete.filter(
      (kw) => userRole === 'admin' || kw.status !== 'terverifikasi',
    );
    const skippedLockedCount = itemsToDelete.length - deletable.length;

    if (deletable.length === 0) {
      showToast(
        'Tidak Ada yang Dapat Dihapus',
        'Kwitansi yang dipilih berstatus terverifikasi dan terkunci oleh Administrator.',
        'amber',
      );
      return;
    }

    const deletedIds = new Set(deletable.map((kw) => kw.id));
    const remainingKwitansi = kwitansi.filter((kw) => !deletedIds.has(kw.id));
    const deletingAll = remainingKwitansi.length === 0;

    try {
      for (let i = 0; i < deletable.length; i += CHUNK_SIZE) {
        const chunk = deletable.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((kw) => {
          batch.delete(doc(db, 'kwitansi', kw.id));
        });
        await batch.commit();
      }

      // Clean up Dokumentasi Kwitansi Dana BOS photos stored in IndexedDB
      if (deletingAll && skippedLockedCount === 0) {
        await clearAllDocPhotos();
      } else {
        const deletedNomors = new Set(
          deletable
            .map((kw) => (kw.nomorKwitansi || '').trim().toLowerCase())
            .filter(Boolean),
        );
        const photoKeys: string[] = [];
        deletable.forEach((kw) => {
          photoKeys.push(`kwt_${kw.id}`);
        });
        nota.forEach((n) => {
          const normNomor = (n.nomorKwitansi || '').trim().toLowerCase();
          if (
            (n.kwitansiId && deletedIds.has(n.kwitansiId)) ||
            (normNomor && deletedNomors.has(normNomor))
          ) {
            photoKeys.push(n.id);
          }
        });
        await deleteDocPhotosByKeys(photoKeys);
      }

      // Recalculate affected ERKAM realization totals so numbers stay exact
      const affectedErkamIds = deletable.map((kw) => kw.erkamId).filter(Boolean);
      if (affectedErkamIds.length > 0) {
        await syncErkamRealisasiFromKwitansi(affectedErkamIds, remainingKwitansi);
      }

      const lockedNote =
        skippedLockedCount > 0
          ? ` (${skippedLockedCount} kwitansi terverifikasi tidak dihapus karena terkunci)`
          : '';
      await writeAudit(
        'delete',
        'Kwitansi',
        'bulk_delete',
        `Menghapus massal ${deletable.length} Kwitansi Dana BOS beserta Dokumentasi Kwitansi terkait${lockedNote} (${getTahapDisplay(activeTahap)}).`,
      );
      showToast(
        'Hapus Massal Berhasil',
        `${deletable.length} Kwitansi Dana BOS dan dokumentasinya telah dihapus bersih.${lockedNote}`,
        'amber',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'kwitansi_bulk_delete');
    }
  };

  // ---- NOTA CRUD ----
  const handleCreateNota = async (
    data: Omit<NotaItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    const id = makeId('nta');
    try {
      await setDoc(doc(db, 'nota', id), {
        ownerId: user.uid,
        nomorNota: data.nomorNota.slice(0, 80),
        kwitansiId: (data.kwitansiId || '').slice(0, 128),
        nomorKwitansi: (data.nomorKwitansi || '').slice(0, 80),
        tanggal: data.tanggal.slice(0, 20),
        namaToko: data.namaToko.slice(0, 160),
        alamatToko: (data.alamatToko || '').slice(0, 240),
        teleponToko: (data.teleponToko || '').slice(0, 40),
        npwpToko: (data.npwpToko || '').slice(0, 40),
        items: data.items.slice(0, 40),
        subtotal: data.subtotal,
        ppn: data.ppn,
        pph: data.pph,
        totalAkhir: data.totalAkhir,
        catatan: (data.catatan || '').slice(0, 240),
        status: data.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('create', 'Nota', id, `Menambah nota ${data.nomorNota} dari ${data.namaToko} (${formatRupiah(data.totalAkhir)}).`);
      await pushNotif('Nota Penjualan Baru', `${data.nomorNota} · ${data.namaToko} (${formatRupiah(data.totalAkhir)})`, 'transaksi', 'nota');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `nota/${id}`);
    }
  };

  const handleUpdateNota = async (
    id: string,
    data: Partial<Omit<NotaItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => {
    try {
      await updateDoc(doc(db, 'nota', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
      await writeAudit('update', 'Nota', id, `Memperbarui nota ${data.nomorNota || id}.`);
      showToast('Nota Diperbarui', 'Perubahan rincian nota penjualan tersimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `nota/${id}`);
    }
  };

  const handleDeleteNota = async (item: NotaItem) => {
    try {
      await deleteDoc(doc(db, 'nota', item.id));
      await writeAudit('delete', 'Nota', item.id, `Menghapus nota ${item.nomorNota} (${item.namaToko}).`, item.ownerId);
      showToast('Nota Dihapus', `${item.nomorNota} telah dihapus.`, 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `nota/${item.id}`);
    }
  };

  // ---- BKU CRUD ----
  const handleCreateBku = async (
    data: Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    const id = makeId('bku');
    try {
      await setDoc(doc(db, 'bku', id), {
        ownerId: user.uid,
        tanggal: data.tanggal.slice(0, 20),
        noBukti: data.noBukti.slice(0, 80),
        kodeRekening: (data.kodeRekening || '').slice(0, 60),
        uraian: data.uraian.slice(0, 320),
        jenis: data.jenis,
        debit: data.debit,
        kredit: data.kredit,
        metodeKas: data.metodeKas,
        refKwitansiId: (data.refKwitansiId || '').slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const amount = data.debit > 0 ? data.debit : data.kredit;
      await writeAudit('create', 'BKU', id, `Mencatat BKU ${data.noBukti} (${data.jenis}): ${formatRupiah(amount)}.`);
      await pushNotif('Entri BKU Baru', `${data.noBukti} · ${data.uraian}`, 'transaksi', 'bku');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `bku/${id}`);
    }
  };

  const handleUpdateBku = async (
    id: string,
    data: Partial<Omit<BkuEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => {
    try {
      await updateDoc(doc(db, 'bku', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
      await writeAudit('update', 'BKU', id, `Memperbarui entri BKU ${data.noBukti || id}.`);
      showToast('BKU Diperbarui', 'Perubahan Buku Kas Umum berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bku/${id}`);
    }
  };

  const handleDeleteBku = async (item: BkuEntry) => {
    try {
      await deleteDoc(doc(db, 'bku', item.id));
      await writeAudit('delete', 'BKU', item.id, `Menghapus entri BKU ${item.noBukti}.`, item.ownerId);
      showToast('Entri BKU Dihapus', `${item.noBukti} telah dihapus.`, 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bku/${item.id}`);
    }
  };

  // ---- SETTINGS ----
  const handleSaveSettings = async (
    next: Omit<MadrasahSettings, 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'settings', user.uid), {
        ...next,
        updatedAt: serverTimestamp(),
      });
      writeCachedLogoUrl(next.logoUrl);
      // Sync madrasahName in user profile for admin directory clarity
      await updateDoc(doc(db, 'users', user.uid), {
        madrasahName: next.namaMadrasah.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('settings', 'Pengaturan', user.uid, `Memperbarui profil & kop surat ${next.namaMadrasah}.`);
      await pushNotif('Kustomisasi Disimpan', `Profil ${next.namaMadrasah} & format cetak diperbarui.`, 'sistem', 'settings');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `settings/${user.uid}`);
    }
  };

  // ---- BACKUP, RESTORE & RESET DATA ----
  const handleBackupData = async (opts: { includeSettings: boolean; includeDocPhotos: boolean }) => {
    if (!user) return;
    try {
      const uid = user.uid;
      const fetchOwned = async <T extends { id: string }>(colName: string, fallback: T[]): Promise<T[]> => {
        const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', uid)));
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) })) as T[];
        if (rows.length === 0 && userRole === 'admin' && fallback.length > 0) {
          return fallback;
        }
        return rows;
      };

      const [erkamRows, kwitansiRows, notaRows, bkuRows, docPhotos] = await Promise.all([
        fetchOwned<ErkamItem>('erkam', erkam),
        fetchOwned<KwitansiItem>('kwitansi', kwitansi),
        fetchOwned<NotaItem>('nota', nota),
        fetchOwned<BkuEntry>('bku', bku),
        opts.includeDocPhotos ? getAllDocPhotos() : Promise.resolve({}),
      ]);

      const payload = buildBackupPayload({
        sourceUid: uid,
        sourceEmail: user.email || '',
        settings: effectiveSettings,
        erkam: erkamRows,
        kwitansi: kwitansiRows,
        nota: notaRows,
        bku: bkuRows,
        penerima: penerimaList,
        docPhotos,
        includeSettings: opts.includeSettings,
        includeDocPhotos: opts.includeDocPhotos,
      });

      const fileName = downloadBackupJson(payload);
      await writeAudit(
        'export',
        'Backup Data',
        uid,
        `Mengunduh backup ${fileName} (ERKAM: ${payload.counts.erkam}, Kwitansi: ${payload.counts.kwitansi}, Nota: ${payload.counts.nota}, BKU: ${payload.counts.bku}, Foto: ${payload.counts.docPhotosTotal}).`,
      );
      showToast(
        'Backup Berhasil Diunduh',
        `${fileName} (${payload.counts.erkam} ERKAM · ${payload.counts.kwitansi} Kwitansi · ${payload.counts.docPhotosTotal} Foto).`,
        'emerald',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file backup.';
      showToast('Backup Gagal', msg, 'rose');
    }
  };

  const handleRestoreBackup = async (
    payload: BackupPayloadV1,
    opts: RestoreOptions,
    onProgress: (text: string) => void,
  ) => {
    if (!user) return;
    const uid = user.uid;
    const CHUNK_SIZE = 300;
    const isAdmin = userRole === 'admin';

    try {
      let skippedLocked = 0;

      // Track existing document ownership for this account so updates satisfy firestore.rules
      const fetchOwnedIds = async (colName: string) => {
        const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', uid)));
        return snap.docs;
      };

      const [existingErkamDocs, existingKwDocs, existingNotaDocs, existingBkuDocs] = await Promise.all([
        fetchOwnedIds('erkam'),
        fetchOwnedIds('kwitansi'),
        fetchOwnedIds('nota'),
        fetchOwnedIds('bku'),
      ]);

      const ownedErkamIds = new Set(existingErkamDocs.map((d) => d.id));
      const ownedKwIds = new Set(existingKwDocs.map((d) => d.id));
      const ownedNotaIds = new Set(existingNotaDocs.map((d) => d.id));
      const ownedBkuIds = new Set(existingBkuDocs.map((d) => d.id));

      // Step 1: If replacing all data, remove existing owned records first
      if (opts.mode === 'replace') {
        onProgress('Menghapus data lama...');
        const toDelete: Array<{ col: string; id: string }> = [];
        existingErkamDocs.forEach((d) => toDelete.push({ col: 'erkam', id: d.id }));
        existingKwDocs.forEach((d) => {
          const st = (d.data() as { status?: string }).status;
          if (isAdmin || st !== 'terverifikasi') {
            toDelete.push({ col: 'kwitansi', id: d.id });
          } else {
            skippedLocked += 1;
          }
        });
        existingNotaDocs.forEach((d) => toDelete.push({ col: 'nota', id: d.id }));
        existingBkuDocs.forEach((d) => toDelete.push({ col: 'bku', id: d.id }));

        for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
          const chunk = toDelete.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          chunk.forEach((r) => batch.delete(doc(db, r.col, r.id)));
          await batch.commit();
        }
        ownedErkamIds.clear();
        ownedKwIds.clear();
        ownedNotaIds.clear();
        ownedBkuIds.clear();
        if (opts.restoreDocPhotos) {
          await clearAllDocPhotos();
        }
      }

      // Check IDs that exist in current view owned by someone else to avoid permission errors on cross-account restore
      const foreignIds = new Set<string>();
      if (isAdmin) {
        erkam.forEach((x) => { if (x.ownerId !== uid) foreignIds.add(x.id); });
        kwitansi.forEach((x) => { if (x.ownerId !== uid) foreignIds.add(x.id); });
        nota.forEach((x) => { if (x.ownerId !== uid) foreignIds.add(x.id); });
        bku.forEach((x) => { if (x.ownerId !== uid) foreignIds.add(x.id); });
      }

      const erkamIdMap = new Map<string, string>();
      const kwIdMap = new Map<string, string>();
      const notaIdMap = new Map<string, string>();

      const resolveId = (origId: string, prefix: string, ownedSet: Set<string>, map: Map<string, string>) => {
        const nextId = foreignIds.has(origId) || (payload.sourceUid && payload.sourceUid !== uid && !ownedSet.has(origId))
          ? makeId(prefix)
          : origId;
        map.set(origId, nextId);
        return nextId;
      };

      type BatchOp =
        | { kind: 'set'; col: string; id: string; data: Record<string, unknown> }
        | { kind: 'update'; col: string; id: string; data: Record<string, unknown> };

      const ops: BatchOp[] = [];

      // ERKAM
      payload.data.erkam.forEach((item) => {
        const targetId = resolveId(item.id, 'erk', ownedErkamIds, erkamIdMap);
        const { id: _id, ...fields } = item;
        if (opts.mode === 'merge' && ownedErkamIds.has(targetId)) {
          ops.push({ kind: 'update', col: 'erkam', id: targetId, data: { ...fields, updatedAt: serverTimestamp() } });
        } else {
          ops.push({
            kind: 'set',
            col: 'erkam',
            id: targetId,
            data: { ...fields, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          });
        }
      });

      // Kwitansi
      payload.data.kwitansi.forEach((item) => {
        const targetId = resolveId(item.id, 'kwt', ownedKwIds, kwIdMap);
        const { id: _id, ...fields } = item;
        const mappedErkamId = fields.erkamId ? (erkamIdMap.get(fields.erkamId) ?? fields.erkamId) : '';
        const safeStatus = !isAdmin && fields.status === 'terverifikasi' ? 'lunas' : fields.status;
        if (opts.mode === 'merge' && ownedKwIds.has(targetId)) {
          ops.push({
            kind: 'update',
            col: 'kwitansi',
            id: targetId,
            data: { ...fields, erkamId: mappedErkamId, status: safeStatus, updatedAt: serverTimestamp() },
          });
        } else {
          ops.push({
            kind: 'set',
            col: 'kwitansi',
            id: targetId,
            data: {
              ...fields,
              erkamId: mappedErkamId,
              status: safeStatus,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      });

      // Nota
      payload.data.nota.forEach((item) => {
        const targetId = resolveId(item.id, 'nta', ownedNotaIds, notaIdMap);
        const { id: _id, ...fields } = item;
        const mappedKwId = fields.kwitansiId ? (kwIdMap.get(fields.kwitansiId) ?? fields.kwitansiId) : '';
        if (opts.mode === 'merge' && ownedNotaIds.has(targetId)) {
          ops.push({
            kind: 'update',
            col: 'nota',
            id: targetId,
            data: { ...fields, kwitansiId: mappedKwId, updatedAt: serverTimestamp() },
          });
        } else {
          ops.push({
            kind: 'set',
            col: 'nota',
            id: targetId,
            data: {
              ...fields,
              kwitansiId: mappedKwId,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      });

      // BKU
      payload.data.bku.forEach((item) => {
        const targetId =
          foreignIds.has(item.id) || (payload.sourceUid && payload.sourceUid !== uid && !ownedBkuIds.has(item.id))
            ? makeId('bku')
            : item.id;
        const { id: _id, ...fields } = item;
        const mappedKwId = fields.refKwitansiId ? (kwIdMap.get(fields.refKwitansiId) ?? fields.refKwitansiId) : '';
        if (opts.mode === 'merge' && ownedBkuIds.has(targetId)) {
          ops.push({
            kind: 'update',
            col: 'bku',
            id: targetId,
            data: { ...fields, refKwitansiId: mappedKwId, updatedAt: serverTimestamp() },
          });
        } else {
          ops.push({
            kind: 'set',
            col: 'bku',
            id: targetId,
            data: {
              ...fields,
              refKwitansiId: mappedKwId,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      });

      // Commit in chunks
      const totalOps = ops.length;
      for (let i = 0; i < totalOps; i += CHUNK_SIZE) {
        const done = Math.min(i + CHUNK_SIZE, totalOps);
        onProgress(`Memulihkan data (${done}/${totalOps})...`);
        const chunk = ops.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((op) => {
          const ref = doc(db, op.col, op.id);
          if (op.kind === 'update') {
            batch.update(ref, op.data);
          } else {
            batch.set(ref, op.data);
          }
        });
        await batch.commit();
      }

      // Restore settings if selected
      if (opts.restoreSettings && payload.data.settings) {
        onProgress('Memulihkan profil & kop surat...');
        await updateDoc(doc(db, 'settings', uid), {
          ...payload.data.settings,
          updatedAt: serverTimestamp(),
        });
        writeCachedLogoUrl(payload.data.settings.logoUrl);
        await updateDoc(doc(db, 'users', uid), {
          madrasahName: payload.data.settings.namaMadrasah.slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      }

      // Restore penerima list (localStorage)
      if (opts.mode === 'replace') {
        handleSavePenerimaList(payload.data.penerima);
      } else if (payload.data.penerima.length > 0) {
        const byId = new Map<string, PenerimaItem>();
        penerimaList.forEach((p) => byId.set(p.id, p));
        payload.data.penerima.forEach((p) => byId.set(p.id, p));
        handleSavePenerimaList(Array.from(byId.values()));
      }

      // Restore documentation photos (IndexedDB) with remapped keys
      if (opts.restoreDocPhotos && Object.keys(payload.data.docPhotos).length > 0) {
        onProgress('Memulihkan foto dokumentasi...');
        const entries = Object.entries(payload.data.docPhotos);
        for (const [origKey, photos] of entries) {
          let targetKey = origKey;
          if (origKey.startsWith('kwt_')) {
            const origKwId = origKey.slice(4);
            const mapped = kwIdMap.get(origKwId);
            if (mapped) targetKey = `kwt_${mapped}`;
          } else if (notaIdMap.has(origKey)) {
            targetKey = notaIdMap.get(origKey)!;
          }
          await saveDocPhotos(targetKey, photos);
        }
      }

      await writeAudit(
        'import',
        'Backup Data',
        uid,
        `Memulihkan backup (${opts.mode === 'replace' ? 'Ganti Semua' : 'Gabungkan'}) — ERKAM: ${payload.counts.erkam}, Kwitansi: ${payload.counts.kwitansi}, Nota: ${payload.counts.nota}, BKU: ${payload.counts.bku}, Foto: ${opts.restoreDocPhotos ? payload.counts.docPhotosTotal : 0}.`,
      );
      showToast(
        'Restore Berhasil',
        `Data berhasil dipulihkan (${payload.counts.erkam} ERKAM · ${payload.counts.kwitansi} Kwitansi · ${payload.counts.bku} BKU)${skippedLocked > 0 ? `. ${skippedLocked} kwitansi terverifikasi tidak diubah.` : '.'}`,
        'emerald',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'restore_backup');
    }
  };

  const handleResetAllData = async (opts: ResetOptions, onProgress: (text: string) => void) => {
    if (!user) return;
    const uid = user.uid;
    const CHUNK_SIZE = 300;
    const isAdmin = userRole === 'admin';

    try {
      const targetCols = ['erkam', 'kwitansi', 'nota', 'bku', 'notifications'];
      if (isAdmin && opts.includeAuditLogs) {
        targetCols.push('auditLogs');
      }

      let skippedLocked = 0;
      const deleteRefs: Array<{ col: string; id: string }> = [];

      onProgress('Mengumpulkan seluruh data...');
      for (const colName of targetCols) {
        const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', uid)));
        snap.docs.forEach((d) => {
          if (colName === 'kwitansi' && !isAdmin) {
            const st = (d.data() as { status?: string }).status;
            if (st === 'terverifikasi') {
              skippedLocked += 1;
              return;
            }
          }
          deleteRefs.push({ col: colName, id: d.id });
        });
      }

      const total = deleteRefs.length;
      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const done = Math.min(i + CHUNK_SIZE, total);
        onProgress(`Menghapus data (${done}/${total})...`);
        const chunk = deleteRefs.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((r) => batch.delete(doc(db, r.col, r.id)));
        await batch.commit();
      }

      // Clear local penerima list & IndexedDB documentation photos
      onProgress('Membersihkan daftar penerima & foto...');
      handleSavePenerimaList([]);
      await clearAllDocPhotos();

      if (opts.resetSettings) {
        onProgress('Mengembalikan pengaturan ke bawaan...');
        const def = DEFAULT_SETTINGS(uid);
        const { ownerId: _o, createdAt: _c, updatedAt: _u, ...resetFields } = def;
        await updateDoc(doc(db, 'settings', uid), {
          ...resetFields,
          updatedAt: serverTimestamp(),
        });
        writeCachedLogoUrl('');
        await updateDoc(doc(db, 'users', uid), {
          madrasahName: resetFields.namaMadrasah.slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      }

      if (!(isAdmin && opts.includeAuditLogs)) {
        await writeAudit(
          'delete',
          'Reset Data',
          uid,
          `Mereset seluruh data aplikasi (${total} dokumen Firestore, penerima & foto dokumentasi)${opts.resetSettings ? ' termasuk pengaturan bawaan' : ''}.`,
        );
      }

      showToast(
        'Reset Data Selesai',
        skippedLocked > 0
          ? `${total} data berhasil dihapus. ${skippedLocked} kwitansi terverifikasi dipertahankan (hanya Admin dapat menghapus).`
          : `Seluruh data berhasil dibersihkan (${total} dokumen + penerima & foto dokumentasi).`,
        'amber',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'reset_all_data');
    }
  };

  // ---- USERS / RBAC (Admin only) ----
  const handleUpdateUserRole = async (
    target: UserProfile,
    nextRole: UserRole,
    nextStatus: UserStatus,
  ) => {
    if (!user || userRole !== 'admin') return;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        role: nextRole,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      const adminGrantRef = doc(db, 'admins', target.uid);
      if (nextRole === 'admin') {
        await setDoc(adminGrantRef, {
          uid: target.uid,
          email: target.email,
          grantedBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } else if (target.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
        const snap = await getDoc(adminGrantRef);
        if (snap.exists()) {
          await deleteDoc(adminGrantRef);
        }
      }

      await writeAudit(
        'role_change',
        'Pengguna',
        target.uid,
        `Mengubah akses ${target.email} menjadi peran ${nextRole} (${nextStatus}).`,
      );
      showToast('Akses Diperbarui', `${target.displayName} sekarang ${nextRole === 'admin' ? 'Admin' : 'Madrasah'} (${nextStatus === 'active' ? 'Aktif' : 'Nonaktif'}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
    }
  };

  // ---- NOTIFICATIONS ----
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const handleMarkNotifRead = async (n: AppNotification) => {
    if (n.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${n.id}`);
    }
  };

  const handleMarkAllNotifsRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.slice(0, 40).forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'notifications_mark_all');
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  // ---- RENDERING ----
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-800 border-t-transparent animate-spin" />
        <p className="text-sm font-medium text-slate-600">Memuat Aplikasi BOSku Berkibar...</p>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return (
      <LoginScreen
        logoUrl={readCachedLogoUrl()}
        onGoogleLogin={handleGoogleLogin}
        loading={loginLoading}
        error={loginError}
      />
    );
  }

  if (!profileReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-800 border-t-transparent animate-spin" />
        <p className="text-sm font-medium text-slate-600">Menyiapkan ruang kerja &amp; hak akses...</p>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0f2b29] text-emerald-50">
      {/* Brand */}
      <div className="px-4 py-3.5 border-b border-white/10 flex items-center gap-3 shrink-0">
        <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
          {!sidebarLogoErr ? (
            <img
              src={settings.logoUrl || DEFAULT_LOGO_URL}
              alt="Logo Madrasah"
              referrerPolicy="no-referrer"
              onError={() => setSidebarLogoErr(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <BookOpen className="w-5 h-5 text-amber-300" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[15.5px] font-bold text-white tracking-tight truncate">BOSku Berkibar</p>
          <p className="text-[11px] text-emerald-200/75 truncate">LPJ BOS · Juknis 2067/2025</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden ml-auto p-1 text-emerald-200 hover:text-white cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5">
        <div>
          <p className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-emerald-200/55">
            Penatausahaan LPJ
          </p>
          <div className="space-y-1.5">
            {NAV_ITEMS.filter((i) => i.group === 'utama').map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-emerald-100/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className={`w-[17px] h-[17px] shrink-0 ${isActive ? 'text-amber-300' : 'text-emerald-200/75'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-emerald-200/55">
            Panduan &amp; Regulasi
          </p>
          <div className="space-y-1.5">
            {NAV_ITEMS.filter((i) => i.group === 'panduan').map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-emerald-100/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className={`w-[17px] h-[17px] shrink-0 ${isActive ? 'text-amber-300' : 'text-amber-300/85'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-emerald-200/55">
            Sistem &amp; Kontrol
          </p>
          <div className="space-y-1.5">
            {NAV_ITEMS.filter((i) => i.group === 'kontrol').map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-emerald-100/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className={`w-[17px] h-[17px] shrink-0 ${isActive ? 'text-amber-300' : 'text-emerald-200/75'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Active Madrasah & Role Footer */}
      <div className="px-4 py-3 border-t border-white/10 text-xs shrink-0">
        <p className="text-[13px] font-semibold text-white truncate">{effectiveSettings.namaMadrasah}</p>
        <p className="text-[11px] text-emerald-200/70 mt-0.5 truncate">
          {userRole === 'admin' ? 'Administrator' : 'Bendahara Madrasah'} · TA {effectiveSettings.tahunAnggaran} · {getTahapDisplay(activeTahap)}
        </p>
        <button
          type="button"
          onClick={() =>
            requestConfirm({
              title: 'Keluar dari Aplikasi?',
              message: 'Sesi login Google Anda akan diakhiri. Data LPJ BOS tetap tersimpan aman di Firebase.',
              confirmLabel: 'Ya, Keluar',
              variant: 'warning',
              onConfirm: handleLogout,
            })
          }
          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar Akun
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#f5f6f4] flex print:h-auto print:overflow-visible">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden no-print">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen lg:h-screen lg:overflow-hidden min-w-0 print:h-auto print:overflow-visible print:pl-0">
        {/* Static Top Bar */}
        <header className="shrink-0 z-20 min-h-[64px] py-2 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-base font-bold text-slate-900 truncate">{activeNavLabel}</p>
              <p className="hidden md:block text-xs text-slate-500 truncate">
                {effectiveSettings.namaMadrasah} · {effectiveSettings.jenjangMadrasah} {effectiveSettings.statusMadrasah === 'negeri' ? 'Negeri' : 'Swasta'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Global Tahap 1 / Tahap 2 Dropdown */}
            <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
              <label htmlFor="global-tahap-select" className="hidden sm:inline text-xs font-semibold text-emerald-900 whitespace-nowrap">
                Periode:
              </label>
              <select
                id="global-tahap-select"
                value={activeTahap}
                onChange={(e) => {
                  void handleChangeTahap(e.target.value as ActiveTahap);
                }}
                className="bg-transparent text-xs sm:text-sm font-bold text-emerald-900 focus:outline-none cursor-pointer pr-1"
              >
                <option value="Tahap I">Tahap 1</option>
                <option value="Tahap II">Tahap 2</option>
              </select>
            </div>

            {/* Large Prominent Live Clock */}
            <LiveClock />

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi transaksi"
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden animate-card-pop">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        Notifikasi ({unreadCount} belum dibaca)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleMarkAllNotifsRead();
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Tandai semua
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">
                          Belum ada notifikasi aktivitas transaksi.
                        </p>
                      ) : (
                        notifications.slice(0, 15).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              void handleMarkNotifRead(n);
                              if (n.refModule && NAV_ITEMS.some((i) => i.id === n.refModule)) {
                                setActiveTab(n.refModule as NavTab);
                              }
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                              n.isRead ? 'bg-white' : 'bg-emerald-50/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                              {!n.isRead && (
                                <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                            <p className="text-[10px] font-mono text-slate-400 mt-1">
                              {formatWaktuTimestamp(n.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-slate-200">
              <div className="text-right leading-tight">
                <p className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                  {user.displayName || user.email}
                </p>
                <p className="text-[10px] text-slate-500">
                  {userRole === 'admin' ? 'Admin' : 'Madrasah'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Keluar dari Aplikasi?',
                    message: 'Apakah Anda yakin ingin keluar dari sesi login saat ini?',
                    confirmLabel: 'Ya, Keluar',
                    variant: 'warning',
                    onConfirm: handleLogout,
                  })
                }
                aria-label="Keluar"
                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Active View (Scrollable middle area) */}
        <main className="flex-1 min-h-0 lg:overflow-y-auto w-full print:overflow-visible">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 print:p-0 print:max-w-none">
          {activeTab === 'dashboard' && (
            <DashboardView
              settings={effectiveSettings}
              erkam={filteredErkam}
              allErkam={erkam}
              kwitansi={filteredKwitansi}
              allKwitansi={kwitansi}
              bku={filteredBku}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'pendapatan' && (
            <PendapatanView
              bku={bku}
              erkam={erkam}
              settings={effectiveSettings}
              onSyncFromErkam={handleSyncPendapatanFromErkam}
              onCreate={handleCreateBku}
              onUpdate={handleUpdateBku}
              onDelete={handleDeleteBku}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'erkam' && (
            <ErkamView
              items={filteredErkam}
              settings={effectiveSettings}
              onCreate={handleCreateErkam}
              onUpdate={handleUpdateErkam}
              onDelete={handleDeleteErkam}
              onBulkDelete={handleBulkDeleteErkam}
              onImportBatch={handleImportErkamBatch}
              onProcessToKwitansi={(item) => {
                setPrefillErkam(item);
                setActiveTab('kwitansi');
              }}
              missingKwitansiCount={missingKwitansiErkam.length}
              onGenerateMissingKwitansi={handleGenerateMissingKwitansi}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'kwitansi' && (
            <KwitansiView
              items={filteredKwitansi}
              erkamList={filteredErkam}
              notaList={filteredNota}
              penerimaList={penerimaList}
              settings={effectiveSettings}
              userRole={userRole}
              userName={user.displayName || user.email || 'Bendahara'}
              prefillErkam={prefillErkam}
              onClearPrefill={() => setPrefillErkam(null)}
              prefillPenerima={prefillPenerima}
              onClearPrefillPenerima={() => setPrefillPenerima(null)}
              onQuickSavePenerima={handleQuickSavePenerima}
              onOpenPenerima={() => setActiveTab('penerima')}
              onCreate={handleCreateKwitansi}
              onUpdate={handleUpdateKwitansi}
              onDelete={handleDeleteKwitansi}
              onBulkDelete={handleBulkDeleteKwitansi}
              onVerify={handleVerifyKwitansi}
              missingKwitansiCount={missingKwitansiErkam.length}
              onGenerateMissingKwitansi={handleGenerateMissingKwitansi}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'penerima' && (
            <PenerimaView
              items={penerimaList}
              kwitansiList={kwitansi}
              notaList={nota}
              onSaveAll={(next) => {
                handleSavePenerimaList(next);
                showToast('Daftar Penerima Diperbarui', `${next.length} penerima tersimpan untuk pilihan cepat Kwitansi.`);
              }}
              onUseInKwitansi={(p) => {
                setPrefillPenerima(p);
                setActiveTab('kwitansi');
              }}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'nota' && (
            <NotaView
              items={filteredNota}
              kwitansiList={filteredKwitansi}
              settings={effectiveSettings}
              onCreate={handleCreateNota}
              onUpdate={handleUpdateNota}
              onDelete={handleDeleteNota}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'dokumentasi' && (
            <DokumentasiView
              notaList={filteredNota}
              kwitansiList={filteredKwitansi}
              settings={effectiveSettings}
              userRole={userRole}
              onBulkDeleteKwitansi={handleBulkDeleteKwitansi}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'bku' && (
            <BkuView
              entries={filteredBku}
              settings={effectiveSettings}
              onCreate={handleCreateBku}
              onUpdate={handleUpdateBku}
              onDelete={handleDeleteBku}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'laporan' && (
            <LaporanView
              settings={effectiveSettings}
              erkam={filteredErkam}
              allErkam={erkam}
              kwitansi={filteredKwitansi}
              allKwitansi={kwitansi}
              bku={filteredBku}
              onCleanupOrphans={handleBulkDeleteKwitansi}
              onRequestConfirm={requestConfirm}
              onLogExport={(format) => {
                void writeAudit('export', 'Laporan', 'rekap', `Mengekspor Laporan Rekapitulasi LPJ BOS ${getTahapDisplay(activeTahap)} ke format ${format}.`);
                showToast(`Ekspor ${format} Berhasil`, 'Dokumen laporan rekapitulasi siap digunakan.');
              }}
            />
          )}

          {activeTab === 'panduan' && <PanduanView settings={effectiveSettings} />}

          {(activeTab === 'audit' || activeTab === 'users') && (
            <AuditUsersView
              mode={activeTab}
              logs={auditLogs}
              users={usersList}
              currentUserUid={user.uid}
              currentUserRole={userRole}
              settings={effectiveSettings}
              onUpdateUserRole={handleUpdateUserRole}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'backup' && (
            <BackupRestoreView
              userRole={userRole}
              madrasahName={effectiveSettings.namaMadrasah}
              counts={{
                erkam: erkam.length,
                kwitansi: kwitansi.length,
                nota: nota.length,
                bku: bku.length,
                penerima: penerimaList.length,
              }}
              onBackup={handleBackupData}
              onRestore={handleRestoreBackup}
              onResetAll={handleResetAllData}
              onRequestConfirm={requestConfirm}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={effectiveSettings}
              onSave={handleSaveSettings}
              onRequestConfirm={requestConfirm}
            />
          )}
          </div>
        </main>

        {/* Static Global Footer */}
        <footer className="shrink-0 px-4 sm:px-6 lg:px-8 py-3 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>
            Aplikasi BOSku Berkibar · Rujukan Kepdirjen Pendis Nomor 2067 Tahun 2025
          </span>
          <span className="font-semibold text-slate-700">Developer By Umar Izzularab</span>
        </footer>
      </div>

      {/* Blurred Card Confirmation Modal */}
      <ConfirmCard
        options={confirmOptions}
        loading={confirmLoading}
        onClose={() => {
          if (!confirmLoading) setConfirmOptions(null);
        }}
      />

      {/* Wrap execute button cleanly via cloned ConfirmCard handler */}
      {toast && (
        <div
          key={toast.id}
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg p-4 flex items-start gap-3 animate-toast-in no-print"
          role="status"
        >
          <span
            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
              toast.variant === 'rose'
                ? 'bg-rose-600'
                : toast.variant === 'amber'
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
            }`}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">{toast.title}</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BoskuApp />
    </ErrorBoundary>
  );
}
