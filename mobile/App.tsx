import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from './src/config/firebase';
import {
  deletePushToken,
  formatMoney,
  savePushToken,
  subscribeConversations,
  subscribeOrders,
  subscribeOwnerBusinesses,
  subscribePlans,
  subscribeProducts,
  subscribePushTokens,
} from './src/services/firestoreService';
import {
  registerForMobilePushNotifications,
  showLocalMobileNotification,
  subscribeNotificationTap,
} from './src/services/notificationsService';
import { LoginScreen } from './src/screens/LoginScreen';
import { OverviewScreen } from './src/screens/OverviewScreen';
import { InboxScreen } from './src/screens/InboxScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ProductsScreen } from './src/screens/ProductsScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { COLORS } from './src/theme';
import {
  SUPER_ADMIN_EMAIL,
  type BusinessRecord,
  type ConversationRecord,
  type OrderRecord,
  type PlanName,
  type PlanPreset,
  type ProductRecord,
  type PushTokenRecord,
} from './src/types';

type TabKey = 'overview' | 'inbox' | 'orders' | 'products' | 'account';

function mapAuthError(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email-i ose fjalëkalimi nuk është i saktë.';
    case 'auth/invalid-email':
      return 'Formati i email-it nuk është i vlefshëm.';
    case 'auth/too-many-requests':
      return 'Shumë tentativa. Ju lutem prisni pak dhe provoni përsëri.';
    case 'auth/user-disabled':
      return 'Kjo llogari është çaktivizuar.';
    default:
      return 'Nuk u arrit hyrja. Kontrolloni lidhjen dhe të dhënat.';
  }
}

function KuvendApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [businessesLoading, setBusinessesLoading] = useState(false);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [plans, setPlans] = useState<Partial<Record<PlanName, PlanPreset>>>({});

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [pushTokens, setPushTokens] = useState<PushTokenRecord[]>([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [dataError, setDataError] = useState('');

  const knownUnreadRef = useRef<Map<string, number> | null>(null);
  const knownOrdersRef = useRef<Set<string> | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setBusinesses([]);
        setSelectedBusinessId(null);
        setConversations([]);
        setOrders([]);
        setProducts([]);
        setDataError('');
      }
    });
    return () => unsub();
  }, []);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const isSuperAdmin = userEmail === SUPER_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (!isFirebaseConfigured || !user || !user.emailVerified || isSuperAdmin) {
      setBusinesses([]);
      setBusinessesLoading(false);
      return;
    }
    setBusinessesLoading(true);
    setDataError('');
    const unsubBiz = subscribeOwnerBusinesses(
      userEmail,
      (items) => {
        setBusinesses(items);
        setBusinessesLoading(false);
        setSelectedBusinessId((prev) =>
          prev && items.some((b) => b.id === prev) ? prev : items[0]?.id || null,
        );
      },
      (err) => {
        setDataError(err.message);
        setBusinessesLoading(false);
      },
    );
    const unsubPlans = subscribePlans((next) => setPlans(next));
    return () => {
      unsubBiz();
      unsubPlans();
    };
  }, [user, userEmail, isSuperAdmin]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedBusinessId) || businesses[0] || null,
    [businesses, selectedBusinessId],
  );

  useEffect(() => {
    const unsub = subscribeNotificationTap((conversationId) => {
      setPendingConversationId(conversationId);
      setActiveTab('inbox');
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!activeBusiness) {
      setConversations([]);
      setOrders([]);
      setProducts([]);
      setPushTokens([]);
      knownUnreadRef.current = null;
      knownOrdersRef.current = null;
      return;
    }
    knownUnreadRef.current = null;
    knownOrdersRef.current = null;

    const unsubConv = subscribeConversations(
      activeBusiness.id,
      (items) => {
        const prev = knownUnreadRef.current;
        if (prev) {
          for (const conv of items) {
            const oldCount = prev.get(conv.id) ?? 0;
            if (conv.unreadCount > oldCount) {
              void showLocalMobileNotification({
                title: `Mesazh i ri · ${conv.customerName}`,
                body: conv.lastMessage || 'Bisedë e re në Kuvend',
                conversationId: conv.id,
              });
              break;
            }
          }
        }
        knownUnreadRef.current = new Map(items.map((c) => [c.id, c.unreadCount]));
        setConversations(items);
      },
      (err) => setDataError(err.message),
    );
    const unsubOrd = subscribeOrders(
      activeBusiness.id,
      (items) => {
        const prev = knownOrdersRef.current;
        if (prev) {
          const newest = items.find((o) => !prev.has(o.id));
          if (newest) {
            void showLocalMobileNotification({
              title: `Porosi e re · ${newest.customerName}`,
              body: `${newest.items[0]?.product || 'Porosi'} · ${formatMoney(Number(newest.totalAmount || 0), newest.currency)}`,
              conversationId: newest.conversationId,
            });
          }
        }
        knownOrdersRef.current = new Set(items.map((o) => o.id));
        setOrders(items);
      },
      (err) => setDataError(err.message),
    );
    const unsubProducts = subscribeProducts(
      activeBusiness.id,
      setProducts,
      (err) => setDataError(err.message),
    );
    const unsubTok = subscribePushTokens(activeBusiness.id, setPushTokens);
    return () => {
      unsubConv();
      unsubOrd();
      unsubProducts();
      unsubTok();
    };
  }, [activeBusiness?.id]);

  const unreadCount = useMemo(
    () => conversations.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0),
    [conversations],
  );

  const handleSignIn = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setAuthError(mapAuthError(code));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice('U dërgua email-i për rivendosjen e fjalëkalimit.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setAuthError(mapAuthError(code));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setAuthNotice('');
    await signOut(auth);
    setActiveTab('overview');
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await sendEmailVerification(user);
      setAuthNotice('Email-i i verifikimit u dërgua përsëri.');
    } catch {
      setAuthError('Nuk u dërgua email-i i verifikimit. Provoni më vonë.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!user) return;
    setAuthLoading(true);
    try {
      await reload(user);
      setUser(auth.currentUser);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEnablePush = async () => {
    if (!activeBusiness || !user?.email) return;
    setPushBusy(true);
    setPushMessage('');
    try {
      const res = await registerForMobilePushNotifications();
      if (res.token) {
        await savePushToken({
          businessId: activeBusiness.id,
          userId: user.uid,
          ownerEmail: user.email,
          token: res.token,
          platform: res.platform,
          provider: res.provider,
          deviceLabel: res.deviceLabel,
        });
      }
      setPushMessage(res.message);
    } catch (err) {
      setPushMessage(err instanceof Error ? err.message : 'Aktivizimi i njoftimeve dështoi.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    await showLocalMobileNotification({
      title: `Kuvend · ${activeBusiness?.name || 'Test'}`,
      body: 'Njoftimet Push janë aktive për mesazhe dhe porosi të reja.',
    });
    setPushMessage('Njoftimi i testit u dërgua në pajisje.');
  };

  const handleDeletePushToken = async (tokenId: string) => {
    if (!activeBusiness) return;
    try {
      await deletePushToken(activeBusiness.id, tokenId);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Fshirja e pajisjes dështoi.');
    }
  };

  if (!isFirebaseConfigured) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <Ionicons name="settings-outline" size={36} color={COLORS.accent} />
        <Text style={styles.stateTitle}>Konfigurimi Firebase mungon</Text>
        <Text style={styles.stateBody}>
          Kopjoni skedarin mobile/.env.example në mobile/.env dhe plotësoni vlerat e projektit
          Firebase përpara se të nisni aplikacionin.
        </Text>
      </SafeAreaView>
    );
  }

  if (!authReady) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.root}>
        <LoginScreen
          onSignIn={handleSignIn}
          onResetPassword={handleResetPassword}
          loading={authLoading}
          error={authError}
          notice={authNotice}
        />
      </SafeAreaView>
    );
  }

  if (!user.emailVerified) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <Ionicons name="mail-outline" size={36} color={COLORS.accent} />
        <Text style={styles.stateTitle}>Verifikoni email-in</Text>
        <Text style={styles.stateBody}>
          Dërguam një lidhje verifikimi në {userEmail}. Verifikoni adresën dhe shtypni butonin më
          poshtë.
        </Text>
        {authError ? <Text style={styles.inlineError}>{authError}</Text> : null}
        {authNotice ? <Text style={styles.inlineNotice}>{authNotice}</Text> : null}
        <Pressable
          onPress={handleRefreshVerification}
          disabled={authLoading}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Kontrollo përsëri</Text>
        </Pressable>
        <Pressable
          onPress={handleResendVerification}
          disabled={authLoading}
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>Ridërgo email-in</Text>
        </Pressable>
        <Pressable onPress={handleSignOut} style={styles.textBtn}>
          <Text style={styles.textBtnDanger}>Dil nga llogaria</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (isSuperAdmin) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <Ionicons name="shield-outline" size={36} color={COLORS.accent} />
        <Text style={styles.stateTitle}>Ky aplikacion është për bizneset</Text>
        <Text style={styles.stateBody}>
          Llogaria Super Admin ({userEmail}) menaxhon abonimet, planet dhe kanalet Meta vetëm nga
          paneli web i Kuvend.
        </Text>
        <Pressable onPress={handleSignOut} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Dil dhe hyr me llogari biznesi</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (businessesLoading) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <ActivityIndicator size="large" color={COLORS.accent} />
        <Text style={styles.stateBody}>Po ngarkohen të dhënat e biznesit...</Text>
      </SafeAreaView>
    );
  }

  if (!activeBusiness) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <Ionicons name="lock-closed-outline" size={36} color={COLORS.warning} />
        <Text style={styles.stateTitle}>Nuk ka biznes të autorizuar</Text>
        <Text style={styles.stateBody}>
          Adresa {userEmail} nuk është e lidhur me asnjë biznes aktiv në Kuvend. Kontaktoni Super
          Admin për aktivizim.
        </Text>
        {dataError ? <Text style={styles.inlineError}>{dataError}</Text> : null}
        <Pressable onPress={handleSignOut} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Dil nga llogaria</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const openConversation = (conversationId: string) => {
    setPendingConversationId(conversationId);
    setActiveTab('inbox');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Text style={styles.topBrand}>Kuvend</Text>
          <Text style={styles.topSep}>/</Text>
          <Text style={styles.topBusiness} numberOfLines={1}>
            {activeBusiness.name}
          </Text>
        </View>
        {businesses.length > 1 ? (
          <Pressable
            onPress={() => setActiveTab('account')}
            style={styles.switchChip}
            accessibilityLabel="Ndërro biznesin"
          >
            <Ionicons name="swap-horizontal-outline" size={14} color={COLORS.textSecondary} />
            <Text style={styles.switchChipText}>{businesses.length}</Text>
          </Pressable>
        ) : null}
      </View>

      {dataError ? (
        <View style={styles.globalError}>
          <Text style={styles.globalErrorText}>{dataError}</Text>
          <Pressable onPress={() => setDataError('')}>
            <Ionicons name="close" size={16} color={COLORS.danger} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.body}>
        {activeTab === 'overview' ? (
          <OverviewScreen
            business={activeBusiness}
            conversations={conversations}
            orders={orders}
            onGoInbox={() => setActiveTab('inbox')}
            onGoOrders={() => setActiveTab('orders')}
          />
        ) : null}

        {activeTab === 'inbox' ? (
          <InboxScreen
            business={activeBusiness}
            conversations={conversations}
            orders={orders}
            initialConversationId={pendingConversationId}
            onClearInitialConversation={() => setPendingConversationId(null)}
          />
        ) : null}

        {activeTab === 'orders' ? (
          <OrdersScreen
            business={activeBusiness}
            orders={orders}
            onOpenConversation={openConversation}
          />
        ) : null}

        {activeTab === 'products' ? (
          <ProductsScreen
            business={activeBusiness}
            products={products}
          />
        ) : null}

        {activeTab === 'account' ? (
          <AccountScreen
            business={activeBusiness}
            businesses={businesses}
            plans={plans}
            userEmail={userEmail}
            pushTokens={pushTokens}
            pushBusy={pushBusy}
            pushMessage={pushMessage}
            onEnablePush={() => void handleEnablePush()}
            onTestPush={() => void handleTestPush()}
            onDeletePushToken={(id) => void handleDeletePushToken(id)}
            onSelectBusiness={(id) => {
              setSelectedBusinessId(id);
              setActiveTab('overview');
            }}
            onSignOut={handleSignOut}
          />
        ) : null}
      </View>

      <View style={styles.tabBar}>
        {(
          [
            { key: 'overview', label: 'Përmbledhje', icon: 'home-outline', activeIcon: 'home' },
            {
              key: 'inbox',
              label: 'Mesazhet',
              icon: 'chatbubbles-outline',
              activeIcon: 'chatbubbles',
              badge: unreadCount,
            },
            {
              key: 'orders',
              label: 'Porositë',
              icon: 'bag-handle-outline',
              activeIcon: 'bag-handle',
            },
            {
              key: 'products',
              label: 'Produktet',
              icon: 'cube-outline',
              activeIcon: 'cube',
            },
            {
              key: 'account',
              label: 'Llogaria',
              icon: 'person-outline',
              activeIcon: 'person',
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabItem}
            >
              <View style={styles.tabIconWrap}>
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={21}
                  color={active ? COLORS.accent : COLORS.textMuted}
                />
                {'badge' in tab && tab.badge > 0 ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <KuvendApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  centerScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  stateTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  inlineError: {
    fontSize: 13,
    color: COLORS.danger,
    textAlign: 'center',
  },
  inlineNotice: {
    fontSize: 13,
    color: COLORS.accent,
    textAlign: 'center',
  },
  primaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    width: '100%',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  textBtn: {
    paddingVertical: 10,
  },
  textBtnDanger: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.danger,
  },
  topBar: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topBarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBrand: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.accent,
    letterSpacing: -0.3,
  },
  topSep: {
    fontSize: 15,
    color: COLORS.placeholder,
  },
  topBusiness: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  switchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  switchChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  globalError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.dangerBorder,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  globalErrorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconWrap: {
    position: 'relative',
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
});
