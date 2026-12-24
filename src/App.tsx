import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  LayoutDashboard,
  MessageSquare,
  ShoppingBag,
  Cpu,
  ShieldCheck,
  Radio,
  LogOut,
  Menu,
  X,
  Building2,
  Layers,
  Webhook,
  MailCheck,
  Bell,
  Package,
} from 'lucide-react';
import { auth } from './lib/firebase.ts';
import {
  detectWebDeviceLabel,
  enableWebFcmNotifications,
  getBrowserNotificationPermission,
  showBrowserNotification,
  subscribeForegroundFcm,
  type BrowserPushPermission,
} from './lib/fcmService.ts';
import {
  deletePushToken,
  formatMoney,
  savePushToken,
  seedSampleConversationsForBusiness,
  subscribeAiLogs,
  subscribeBusinesses,
  subscribeConversations,
  subscribeOrders,
  subscribePlans,
  subscribeProducts,
  subscribePushTokens,
} from './lib/firestoreService.ts';
import {
  DEFAULT_OLLAMA_MODEL,
  PLAN_PRESETS,
  SUPER_ADMIN_EMAIL,
  type AiUsageLogRecord,
  type BusinessRecord,
  type ConversationRecord,
  type NotificationsStatusResponse,
  type OllamaHealthResponse,
  type OrderRecord,
  type PlanName,
  type PlanPreset,
  type ProductRecord,
  type PushTokenRecord,
} from './types.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginView } from './components/LoginView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { InboxView } from './components/InboxView.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { ProductsView } from './components/ProductsView.tsx';
import { AiUsageView } from './components/AiUsageView.tsx';
import { SubscriptionsView } from './components/SubscriptionsView.tsx';
import { ChannelsView } from './components/ChannelsView.tsx';
import { SuperAdminDashboard } from './components/SuperAdminDashboard.tsx';
import { SuperAdminAiView } from './components/SuperAdminAiView.tsx';
import { SuperAdminSystemView } from './components/SuperAdminSystemView.tsx';

type AdminTab = 'saas_overview' | 'saas_businesses' | 'saas_plans' | 'saas_ai' | 'saas_system';
type BusinessTab = 'overview' | 'inbox' | 'orders' | 'products' | 'ai' | 'subscriptions' | 'channels';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState('');

  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [plansMap, setPlansMap] = useState<Record<PlanName, PlanPreset>>(PLAN_PRESETS);
  const [bizLoaded, setBizLoaded] = useState(false);
  const [selectedBizId, setSelectedBizId] = useState('');
  const [dataError, setDataError] = useState('');

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [aiLogs, setAiLogs] = useState<AiUsageLogRecord[]>([]);
  const [pushTokens, setPushTokens] = useState<PushTokenRecord[]>([]);

  const [pushPermission, setPushPermission] = useState<BrowserPushPermission>(() =>
    getBrowserNotificationPermission(),
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [notificationsStatus, setNotificationsStatus] = useState<NotificationsStatusResponse | null>(
    null,
  );
  const [toastAlert, setToastAlert] = useState<{ title: string; body: string } | null>(null);
  const knownConvUnreadRef = useRef<Map<string, number> | null>(null);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);

  const [adminTab, setAdminTab] = useState<AdminTab>('saas_overview');
  const [businessTab, setBusinessTab] = useState<BusinessTab>('overview');
  const [openCreateSignal, setOpenCreateSignal] = useState(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ollamaHealth, setOllamaHealth] = useState<OllamaHealthResponse | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const pushToast = useCallback((title: string, body: string) => {
    setToastAlert({ title, body });
    showBrowserNotification({ title, body });
    window.setTimeout(() => {
      setToastAlert((prev) => (prev && prev.title === title && prev.body === body ? null : prev));
    }, 5500);
  }, []);

  const isSuperAdmin = useMemo(() => {
    return Boolean(
      user?.email && user.emailVerified && user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase(),
    );
  }, [user]);

  const activeBusiness = useMemo(() => {
    return businesses.find((b) => b.id === selectedBizId) || businesses[0] || null;
  }, [businesses, selectedBizId]);

  const checkOllamaHealth = useCallback(async () => {
    setCheckingOllama(true);
    try {
      const res = await fetch('/api/ollama/health');
      if (res.ok) {
        const data = (await res.json()) as OllamaHealthResponse;
        setOllamaHealth(data);
      }
    } catch {
      setOllamaHealth({
        connected: false,
        hostLabel: '127.0.0.1:11434',
        defaultModel: DEFAULT_OLLAMA_MODEL,
        models: [DEFAULT_OLLAMA_MODEL],
        fallbackAvailable: true,
        message: 'Lidhja me serverin Ollama nuk u verifikua.',
      });
    } finally {
      setCheckingOllama(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
      if (!current) {
        setBusinesses([]);
        setBizLoaded(false);
        setSelectedBizId('');
        setConversations([]);
        setOrders([]);
        setProducts([]);
        setAiLogs([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    void checkOllamaHealth();
    fetch('/api/notifications/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setNotificationsStatus(data as NotificationsStatusResponse);
      })
      .catch(() => undefined);
  }, [checkOllamaHealth]);

  useEffect(() => {
    let cleanup = () => {};
    void subscribeForegroundFcm((payload) => {
      pushToast(payload.title, payload.body);
    }).then((unsub) => {
      cleanup = unsub;
    });
    return () => cleanup();
  }, [pushToast]);

  useEffect(() => {
    if (!authReady || !user?.email) return;
    setDataError('');
    setBizLoaded(false);
    const unsub = subscribeBusinesses(
      user.email,
      isSuperAdmin,
      (list) => {
        setBusinesses(list);
        setBizLoaded(true);
        setSelectedBizId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0]?.id || ''));
      },
      (err) => {
        setDataError(err.message);
        setBizLoaded(true);
      },
    );
    const unsubPlans = subscribePlans(
      (nextPlans) => setPlansMap(nextPlans),
      () => setPlansMap(PLAN_PRESETS),
    );
    return () => {
      unsub();
      unsubPlans();
    };
  }, [authReady, user?.email, isSuperAdmin]);

  // Only subscribe to tenant messages/orders when logged in as a Business Operator (NOT Super Admin)
  useEffect(() => {
    if (!authReady || !user || isSuperAdmin || !activeBusiness) {
      setConversations([]);
      setOrders([]);
      setProducts([]);
      setAiLogs([]);
      setPushTokens([]);
      knownConvUnreadRef.current = null;
      knownOrderIdsRef.current = null;
      return;
    }

    knownConvUnreadRef.current = null;
    knownOrderIdsRef.current = null;

    const unsubConv = subscribeConversations(
      activeBusiness.id,
      (list) => {
        const prev = knownConvUnreadRef.current;
        if (prev) {
          for (const conv of list) {
            const oldUnread = prev.get(conv.id) ?? 0;
            if (conv.unreadCount > oldUnread) {
              pushToast(
                `Mesazh i ri · ${conv.customerName}`,
                conv.lastMessage || 'Bisedë e re në inbox',
              );
              break;
            }
          }
        }
        knownConvUnreadRef.current = new Map(list.map((c) => [c.id, c.unreadCount]));
        setConversations(list);
      },
      (err) => setDataError(err.message),
    );
    const unsubOrders = subscribeOrders(
      activeBusiness.id,
      (list) => {
        const prev = knownOrderIdsRef.current;
        if (prev) {
          const newest = list.find((o) => !prev.has(o.id));
          if (newest) {
            pushToast(
              `Porosi e re · ${newest.customerName}`,
              `${newest.items[0]?.product || 'Porosi'} · ${formatMoney(Number(newest.totalAmount || 0), newest.currency)}`,
            );
          }
        }
        knownOrderIdsRef.current = new Set(list.map((o) => o.id));
        setOrders(list);
      },
      (err) => setDataError(err.message),
    );
    const unsubLogs = subscribeAiLogs(
      activeBusiness.id,
      (list) => setAiLogs(list),
      (err) => setDataError(err.message),
    );
    const unsubProducts = subscribeProducts(
      activeBusiness.id,
      (list) => setProducts(list),
      (err) => setDataError(err.message),
    );
    const unsubTokens = subscribePushTokens(
      activeBusiness.id,
      (list) => setPushTokens(list),
      () => undefined,
    );

    return () => {
      unsubConv();
      unsubOrders();
      unsubLogs();
      unsubProducts();
      unsubTokens();
    };
  }, [authReady, user, isSuperAdmin, activeBusiness?.id, pushToast]);

  function translateAuthError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Hyrja me Email dhe Fjalëkalim nuk është aktivizuar ende në Firebase Console. Aktivizojeni te Authentication → Sign-in method → Email/Password.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Email-i ose fjalëkalimi nuk është i saktë.';
    }
    if (code === 'auth/invalid-email') {
      return 'Adresa e email-it nuk është e vlefshme.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Shumë tentativa të pasakta. Prisni pak minuta dhe provoni përsëri.';
    }
    if (code === 'auth/user-disabled') {
      return 'Kjo llogari është çaktivizuar nga administratori.';
    }
    return err instanceof Error ? err.message : 'Identifikimi dështoi. Provoni përsëri.';
  }

  async function handleSignIn(email: string, password: string) {
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(translateAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleResetPassword(email: string) {
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice('Lidhja për rivendosjen e fjalëkalimit u dërgua në email-in tuaj.');
    } catch (err) {
      setAuthError(translateAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSendVerification() {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyMessage('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyMessage('Email-i i verifikimit u dërgua. Kontrolloni inbox-in dhe klikoni lidhjen.');
    } catch (err) {
      setVerifyMessage(err instanceof Error ? err.message : 'Dërgimi i verifikimit dështoi.');
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleRefreshVerification() {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyMessage('');
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setUser(auth.currentUser);
      if (!auth.currentUser.emailVerified) {
        setVerifyMessage('Email-i ende nuk figuron i verifikuar.');
      }
    } catch (err) {
      setVerifyMessage(err instanceof Error ? err.message : 'Rifreskimi dështoi.');
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleSignOut() {
    setVerifyMessage('');
    setAuthError('');
    setAuthNotice('');
    await signOut(auth);
  }

  async function handleSeedSampleThreads() {
    if (!activeBusiness) return;
    setSeeding(true);
    setDataError('');
    try {
      await seedSampleConversationsForBusiness(activeBusiness);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Ngarkimi i shembujve dështoi.');
    } finally {
      setSeeding(false);
    }
  }

  function handleOpenCreateFromDashboard() {
    setAdminTab('saas_businesses');
    setOpenCreateSignal((n) => n + 1);
  }

  async function handleEnableWebPush() {
    if (!activeBusiness || !user?.email) return;
    setPushBusy(true);
    setPushMessage('');
    try {
      const result = await enableWebFcmNotifications();
      setPushPermission(result.permission);
      if (result.token) {
        await savePushToken({
          businessId: activeBusiness.id,
          userId: user.uid,
          ownerEmail: user.email,
          token: result.token,
          platform: 'web',
          provider: 'fcm',
          deviceLabel: detectWebDeviceLabel(),
        });
      }
      setPushMessage(result.message);
    } catch (err) {
      setPushMessage(err instanceof Error ? err.message : 'Aktivizimi i njoftimeve dështoi.');
    } finally {
      setPushBusy(false);
    }
  }

  function handleTestPush() {
    pushToast(
      `Kuvend · ${activeBusiness?.name || 'Test'}`,
      'Njoftimet Push janë aktive për mesazhe dhe porosi të reja.',
    );
    setPushMessage('Njoftimi i testit u shfaq.');
  }

  async function handleDeletePushToken(tokenId: string) {
    if (!activeBusiness) return;
    try {
      await deletePushToken(activeBusiness.id, tokenId);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Fshirja e pajisjes dështoi.');
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
        <p className="text-sm text-[#64748B]">Po ngarkohet Kuvend...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        onResetPassword={handleResetPassword}
        loading={authLoading}
        error={authError}
        notice={authNotice}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center">
          <MailCheck className="w-8 h-8 text-[#0F6A4A] mx-auto mb-3" />
          <h1 className="font-display text-xl font-semibold text-[#0F172A] mb-2">
            Verifikoni email-in tuaj
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed mb-5">
            Për sigurinë e llogarive dhe abonimeve, adresa{' '}
            <span className="font-mono text-[#0F172A]">{user.email}</span> duhet të
            verifikohet përpara hyrjes.
          </p>
          {verifyMessage ? (
            <p className="mb-4 text-xs text-[#0F6A4A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
              {verifyMessage}
            </p>
          ) : null}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void handleSendVerification()}
              disabled={verifyBusy}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-60 cursor-pointer"
            >
              Dërgo email verifikimi
            </button>
            <button
              type="button"
              onClick={() => void handleRefreshVerification()}
              disabled={verifyBusy}
              className="w-full py-2.5 px-4 text-sm font-medium text-[#0F172A] border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
            >
              Kam verifikuar — rifresko
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full py-2 px-4 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Dil nga llogaria
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!bizLoaded) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
        <p className="text-sm text-[#64748B]">Po verifikohet autorizimi...</p>
      </div>
    );
  }

  // ===================== SUPER ADMIN SAAS WORKSPACE =====================
  if (isSuperAdmin) {
    const adminNavItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
      { id: 'saas_overview', label: 'Përmbledhje SaaS', icon: LayoutDashboard },
      { id: 'saas_businesses', label: 'Bizneset & Abonimet', icon: Building2 },
      { id: 'saas_plans', label: 'Planet & Limitet', icon: Layers },
      { id: 'saas_ai', label: 'Përdorimi AI', icon: Cpu },
      { id: 'saas_system', label: 'Webhooks & Sistemi', icon: Webhook },
    ];

    const adminTabTitles: Record<AdminTab, string> = {
      saas_overview: 'Përmbledhje SaaS',
      saas_businesses: 'Bizneset & Abonimet',
      saas_plans: 'Planet & Limitet',
      saas_ai: 'Përdorimi AI & Ollama',
      saas_system: 'Webhooks & Sistemi',
    };

    return (
      <div className="min-h-screen bg-[#F6F7F9] flex">
        <aside className="hidden lg:flex w-[256px] shrink-0 bg-white border-r border-[#E4E7EC] flex-col justify-between">
          <div>
            <div className="px-5 py-5 border-b border-[#E4E7EC]">
              <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
                Kuvend
              </span>
              <p className="text-xs text-[#0F6A4A] font-medium mt-0.5">Super Admin · SaaS</p>
            </div>

            <nav className="p-3 space-y-1">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const active = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#ECFDF5] text-[#0F6A4A]'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-[#E4E7EC] space-y-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={user.photoURL || '/src/assets/images/avatar_superadmin_1798104211732.jpg'}
                alt="Super Admin"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#E4E7EC] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#0F172A] truncate">
                  {user.displayName || 'Super Admin'}
                </p>
                <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Dil
            </button>
          </div>
        </aside>

        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-[#0F172A]/40" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-64 bg-white h-full flex flex-col justify-between p-4 border-r border-[#E4E7EC]">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E4E7EC] mb-4">
                  <div>
                    <span className="font-display text-lg font-bold text-[#0F172A]">Kuvend</span>
                    <p className="text-[11px] text-[#0F6A4A] font-medium">Super Admin · SaaS</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 text-[#64748B]"
                    aria-label="Mbyll menynë"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {adminNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = adminTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setAdminTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                          active ? 'bg-[#ECFDF5] text-[#0F6A4A]' : 'text-[#475569]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Dil
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 lg:px-8 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                aria-label="Hap menynë"
              >
                <Menu className="w-5 h-5" />
              </button>
              <p className="text-sm text-[#64748B] truncate whitespace-nowrap">
                <span className="text-[#0F172A] font-medium">Kuvend SaaS</span>
                {' / '}
                <span>{adminTabTitles[adminTab]}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#475569] whitespace-nowrap">
                <span
                  className={`w-2 h-2 rounded-full ${
                    ollamaHealth?.connected ? 'bg-[#16A34A]' : 'bg-[#D97706]'
                  }`}
                />
                {ollamaHealth?.connected ? 'Ollama aktiv' : 'Fallback lokal'}
              </span>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">
            {dataError ? (
              <div className="mb-4 px-4 py-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl">
                {dataError}
              </div>
            ) : null}

            {adminTab === 'saas_overview' ? (
              <SuperAdminDashboard
                businesses={businesses}
                ollamaHealth={ollamaHealth}
                onNavigate={setAdminTab}
                onOpenCreateBusiness={handleOpenCreateFromDashboard}
              />
            ) : null}

            {adminTab === 'saas_businesses' ? (
              <SubscriptionsView
                isSuperAdmin
                adminUid={user.uid}
                businesses={businesses}
                plans={plansMap}
                mode="businesses"
                openCreateSignal={openCreateSignal}
              />
            ) : null}

            {adminTab === 'saas_plans' ? (
              <SubscriptionsView
                isSuperAdmin
                adminUid={user.uid}
                businesses={businesses}
                plans={plansMap}
                mode="plans"
              />
            ) : null}

            {adminTab === 'saas_ai' ? (
              <SuperAdminAiView
                businesses={businesses}
                ollamaHealth={ollamaHealth}
                onRefreshOllama={() => void checkOllamaHealth()}
                checkingOllama={checkingOllama}
              />
            ) : null}

            {adminTab === 'saas_system' ? <SuperAdminSystemView /> : null}
          </main>
        </div>
      </div>
    );
  }

  // ===================== UNAUTHORIZED GATE (NO SIGNUP) =====================
  if (businesses.length === 0) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center">
          <h1 className="font-display text-xl font-semibold text-[#0F172A] mb-2">
            Qasja nuk është e autorizuar
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed mb-4">
            Kjo platformë funksionon pa regjistrim publik. Llogaria{' '}
            <span className="font-mono text-[#0F172A]">{user.email}</span> nuk është e lidhur
            me asnjë biznes aktiv. Kontaktoni Super Admin për aktivizimin e abonimit.
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Dil nga llogaria
          </button>
        </div>
      </div>
    );
  }

  if (!activeBusiness) return null;

  // ===================== BUSINESS TENANT WORKSPACE =====================
  const businessNavItems: Array<{ id: BusinessTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Përmbledhje', icon: LayoutDashboard },
    { id: 'inbox', label: 'Mesazhet', icon: MessageSquare },
    { id: 'orders', label: 'Porositë', icon: ShoppingBag },
    { id: 'products', label: 'Produktet', icon: Package },
    { id: 'ai', label: 'Përdorimi AI', icon: Cpu },
    { id: 'subscriptions', label: 'Plani im', icon: ShieldCheck },
    { id: 'channels', label: 'Kanalet', icon: Radio },
  ];

  const businessTabTitles: Record<BusinessTab, string> = {
    overview: 'Përmbledhje',
    inbox: 'Mesazhet',
    orders: 'Porositë',
    products: 'Produktet',
    ai: 'Përdorimi AI',
    subscriptions: 'Plani im',
    channels: 'Kanalet',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      <aside className="hidden lg:flex w-[252px] shrink-0 bg-white border-r border-[#E4E7EC] flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-[#E4E7EC]">
            <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
              Kuvend
            </span>
          </div>

          <div className="px-4 py-4 border-b border-[#E4E7EC]">
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Biznesi
            </label>
            {businesses.length > 1 ? (
              <select
                value={activeBusiness.id}
                onChange={(e) => setSelectedBizId(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm font-semibold text-[#0F172A] truncate">{activeBusiness.name}</p>
            )}
          </div>

          <nav className="p-3 space-y-1">
            {businessNavItems.map((item) => {
              const Icon = item.icon;
              const active = businessTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBusinessTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#ECFDF5] text-[#0F6A4A]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E4E7EC] space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={user.photoURL || '/src/assets/images/avatar_business_boutique_1798104212745.jpg'}
              alt="Profili"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E4E7EC] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0F172A] truncate">
                {user.displayName || activeBusiness.ownerName}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            Dil
          </button>
        </div>
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0F172A]/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white h-full flex flex-col justify-between p-4 border-r border-[#E4E7EC]">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#E4E7EC] mb-4">
                <span className="font-display text-lg font-bold text-[#0F172A]">Kuvend</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-[#64748B]"
                  aria-label="Mbyll menynë"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {businessNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = businessTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setBusinessTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                        active ? 'bg-[#ECFDF5] text-[#0F6A4A]' : 'text-[#475569]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Dil
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              aria-label="Hap menynë"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm text-[#64748B] truncate whitespace-nowrap">
              <span className="text-[#0F172A] font-medium">{activeBusiness.name}</span>
              {' / '}
              <span>{businessTabTitles[businessTab]}</span>
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void handleEnableWebPush()}
              disabled={pushBusy}
              title={pushPermission === 'granted' ? 'Njoftimet Push aktive' : 'Aktivizo njoftimet Push'}
              aria-label="Njoftimet Push"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                pushPermission === 'granted'
                  ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#0F6A4A]'
                  : 'border-[#E4E7EC] bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {pushPermission === 'granted' ? 'Njoftime aktive' : 'Aktivizo njoftimet'}
              </span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#475569] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
              AI aktiv
            </span>
          </div>
        </header>

        {toastAlert ? (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border border-[#E4E7EC] rounded-xl shadow-lg px-4 py-3 flex items-start gap-3">
            <Bell className="w-4 h-4 text-[#0F6A4A] mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#0F172A] truncate">{toastAlert.title}</p>
              <p className="text-xs text-[#475569] mt-0.5 line-clamp-2">{toastAlert.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              className="text-[#94A3B8] hover:text-[#0F172A] cursor-pointer"
              aria-label="Mbyll njoftimin"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">
          {dataError ? (
            <div className="mb-4 px-4 py-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl">
              {dataError}
            </div>
          ) : null}

          {businessTab === 'overview' ? (
            <OverviewView
              business={activeBusiness}
              conversations={conversations}
              orders={orders}
              aiLogs={aiLogs}
              onNavigate={setBusinessTab}
              onSeedSamples={() => void handleSeedSampleThreads()}
              seeding={seeding}
            />
          ) : null}

          {businessTab === 'inbox' ? (
            <InboxView
              business={activeBusiness}
              conversations={conversations}
              orders={orders}
              ollamaHealth={ollamaHealth}
              onOpenOrders={() => setBusinessTab('orders')}
            />
          ) : null}

          {businessTab === 'orders' ? (
            <OrdersView
              business={activeBusiness}
              orders={orders}
              isSuperAdmin={false}
            />
          ) : null}

          {businessTab === 'products' ? (
            <ProductsView
              business={activeBusiness}
              products={products}
            />
          ) : null}

          {businessTab === 'ai' ? (
            <AiUsageView
              business={activeBusiness}
              aiLogs={aiLogs}
            />
          ) : null}

          {businessTab === 'subscriptions' ? (
            <SubscriptionsView
              isSuperAdmin={false}
              adminUid={user.uid}
              businesses={businesses}
              plans={plansMap}
              activeBusiness={activeBusiness}
            />
          ) : null}

          {businessTab === 'channels' ? (
            <ChannelsView
              business={activeBusiness}
              onOpenInbox={() => setBusinessTab('inbox')}
              pushTokens={pushTokens}
              pushPermission={pushPermission}
              pushBusy={pushBusy}
              pushMessage={pushMessage}
              notificationsStatus={notificationsStatus}
              onEnablePush={() => void handleEnableWebPush()}
              onTestPush={handleTestPush}
              onDeletePushToken={(id) => void handleDeletePushToken(id)}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
