import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  DEFAULT_OLLAMA_MODEL,
  PLAN_PRESETS,
  type AiUsageLogRecord,
  type BusinessRecord,
  type ChannelType,
  type ConversationRecord,
  type CurrencyCode,
  type MessageRecord,
  type OrderItem,
  type OrderRecord,
  type OrderStatus,
  type PlanName,
  type PlanPreset,
  type ProductCurrencyCode,
  type ProductRecord,
  type PushPlatform,
  type PushProvider,
  type PushTokenRecord,
  type SubscriptionStatus,
} from '../types.ts';

function makeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, 160);
}

export function formatMoney(amount: number, currency: CurrencyCode = 'EUR'): string {
  if (currency === 'ALL') return `${Math.round(amount).toLocaleString('sq-AL')} Lekë`;
  if (currency === 'MKD') return `${Math.round(amount).toLocaleString('sq-AL')} den`;
  if (currency === 'USD') return `$${amount.toFixed(2)}`;
  return `€${amount.toFixed(2)}`;
}

export function formatDateTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return 'Tani';
  const candidate = ts as { toDate?: () => Date };
  if (typeof candidate.toDate !== 'function') return 'Tani';
  const date = candidate.toDate();
  return date.toLocaleString('sq-AL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return 'Tani';
  const candidate = ts as { toDate?: () => Date };
  if (typeof candidate.toDate !== 'function') return 'Tani';
  const date = candidate.toDate();
  return date.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
}

export function subscribeBusinesses(
  userEmail: string,
  isSuperAdmin: boolean,
  onData: (items: BusinessRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const colRef = collection(db, 'businesses');
  const q = isSuperAdmin
    ? query(colRef, limit(50))
    : query(colRef, where('ownerEmail', '==', normalizeEmail(userEmail)), limit(20));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: BusinessRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BusinessRecord, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'businesses');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export interface CreateBusinessInput {
  name: string;
  category: string;
  city: string;
  ownerEmail: string;
  ownerName: string;
  planName: PlanName;
  subscriptionStatus: SubscriptionStatus;
  monthlyPriceEur: number;
  orderLimit: number;
  aiRequestLimit: number;
  aiTokenLimit: number;
  expiresAt: string;
  ollamaModel: string;
  facebookEnabled: boolean;
  instagramEnabled: boolean;
  whatsappEnabled: boolean;
  facebookPageName?: string;
  facebookPageId?: string;
  instagramHandle?: string;
  instagramAccountId?: string;
  whatsappNumber?: string;
  whatsappPhoneNumberId?: string;
  createdBy: string;
}

export async function createBusiness(input: CreateBusinessInput): Promise<string> {
  const id = makeId('biz');
  const path = `businesses/${id}`;
  try {
    await setDoc(doc(db, 'businesses', id), {
      name: cleanText(input.name, 120),
      category: cleanText(input.category || 'Tregti', 80),
      city: cleanText(input.city || 'Prishtinë', 80),
      ownerEmail: normalizeEmail(input.ownerEmail),
      ownerName: cleanText(input.ownerName, 120),
      planName: input.planName,
      subscriptionStatus: input.subscriptionStatus,
      monthlyPriceEur: Math.max(0, Number(input.monthlyPriceEur) || 0),
      orderLimit: Math.max(0, Math.round(Number(input.orderLimit) || 0)),
      ordersUsed: 0,
      aiRequestLimit: Math.max(0, Math.round(Number(input.aiRequestLimit) || 0)),
      aiRequestsUsed: 0,
      aiTokenLimit: Math.max(0, Math.round(Number(input.aiTokenLimit) || 0)),
      aiTokensUsed: 0,
      expiresAt: cleanText(input.expiresAt, 40),
      ollamaModel: cleanText(input.ollamaModel || DEFAULT_OLLAMA_MODEL, 80).replace(/[^a-zA-Z0-9._:/-]/g, '') || DEFAULT_OLLAMA_MODEL,
      autoDetectEnabled: true,
      facebookEnabled: Boolean(input.facebookEnabled),
      instagramEnabled: Boolean(input.instagramEnabled),
      whatsappEnabled: Boolean(input.whatsappEnabled),
      facebookPageName: cleanText(input.facebookPageName || '', 120),
      facebookPageId: cleanText(input.facebookPageId || '', 80),
      instagramHandle: cleanText(input.instagramHandle || '', 120),
      instagramAccountId: cleanText(input.instagramAccountId || '', 80),
      whatsappNumber: cleanText(input.whatsappNumber || '', 40),
      whatsappPhoneNumberId: cleanText(input.whatsappPhoneNumberId || '', 80),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBusinessSubscription(
  businessId: string,
  updates: Partial<
    Pick<
      BusinessRecord,
      | 'name'
      | 'ownerEmail'
      | 'ownerName'
      | 'planName'
      | 'subscriptionStatus'
      | 'monthlyPriceEur'
      | 'orderLimit'
      | 'ordersUsed'
      | 'aiRequestLimit'
      | 'aiRequestsUsed'
      | 'aiTokenLimit'
      | 'aiTokensUsed'
      | 'expiresAt'
      | 'ollamaModel'
      | 'autoDetectEnabled'
      | 'facebookEnabled'
      | 'instagramEnabled'
      | 'whatsappEnabled'
      | 'facebookPageName'
      | 'facebookPageId'
      | 'instagramHandle'
      | 'instagramAccountId'
      | 'whatsappNumber'
      | 'whatsappPhoneNumberId'
    >
  >,
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    const payload: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
    if (typeof updates.ownerEmail === 'string') {
      payload.ownerEmail = normalizeEmail(updates.ownerEmail);
    }
    await updateDoc(doc(db, 'businesses', businessId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBusinessPreferences(
  businessId: string,
  updates: {
    ollamaModel?: string;
    autoDetectEnabled?: boolean;
  },
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.ollamaModel !== undefined) {
      payload.ollamaModel = cleanText(updates.ollamaModel, 80).replace(/[^a-zA-Z0-9._:/-]/g, '') || DEFAULT_OLLAMA_MODEL;
    }
    if (updates.autoDetectEnabled !== undefined) {
      payload.autoDetectEnabled = Boolean(updates.autoDetectEnabled);
    }
    await updateDoc(doc(db, 'businesses', businessId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBusinessRecord(businessId: string): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function planDocId(name: PlanName): string {
  if (name === 'Baze') return 'baze';
  if (name === 'Pro') return 'pro';
  return 'ndermarrje';
}

export function subscribePlans(
  onData: (plans: Record<PlanName, PlanPreset>) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'plans'), limit(10));
  return onSnapshot(
    q,
    (snapshot) => {
      const merged: Record<PlanName, PlanPreset> = {
        Baze: { ...PLAN_PRESETS.Baze },
        Pro: { ...PLAN_PRESETS.Pro },
        'Ndërmarrje': { ...PLAN_PRESETS['Ndërmarrje'] },
      };
      for (const snap of snapshot.docs) {
        const data = snap.data() as Partial<PlanPreset>;
        const name = data.name;
        if (name === 'Baze' || name === 'Pro' || name === 'Ndërmarrje') {
          merged[name] = {
            name,
            monthlyPriceEur: Math.max(0, Number(data.monthlyPriceEur ?? merged[name].monthlyPriceEur) || 0),
            orderLimit: Math.max(0, Math.round(Number(data.orderLimit ?? merged[name].orderLimit) || 0)),
            aiRequestLimit: Math.max(0, Math.round(Number(data.aiRequestLimit ?? merged[name].aiRequestLimit) || 0)),
            aiTokenLimit: Math.max(0, Math.round(Number(data.aiTokenLimit ?? merged[name].aiTokenLimit) || 0)),
            description: cleanText(String(data.description ?? merged[name].description), 240),
          };
        }
      }
      onData(merged);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'plans');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function savePlanPreset(plan: PlanPreset, adminUid: string): Promise<void> {
  const id = planDocId(plan.name);
  const path = `plans/${id}`;
  try {
    await setDoc(doc(db, 'plans', id), {
      name: plan.name,
      monthlyPriceEur: Math.max(0, Math.min(100000, Number(plan.monthlyPriceEur) || 0)),
      orderLimit: Math.max(0, Math.min(1000000, Math.round(Number(plan.orderLimit) || 0))),
      aiRequestLimit: Math.max(0, Math.min(10000000, Math.round(Number(plan.aiRequestLimit) || 0))),
      aiTokenLimit: Math.max(0, Math.min(1000000000, Math.round(Number(plan.aiTokenLimit) || 0))),
      description: cleanText(plan.description || '', 240),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncBusinessesToPlan(plan: PlanPreset, businessIds: string[]): Promise<void> {
  const boundedIds = businessIds.slice(0, 450);
  if (boundedIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const bizId of boundedIds) {
      batch.update(doc(db, 'businesses', bizId), {
        monthlyPriceEur: Math.max(0, Math.min(100000, Number(plan.monthlyPriceEur) || 0)),
        orderLimit: Math.max(0, Math.min(1000000, Math.round(Number(plan.orderLimit) || 0))),
        aiRequestLimit: Math.max(0, Math.min(10000000, Math.round(Number(plan.aiRequestLimit) || 0))),
        aiTokenLimit: Math.max(0, Math.min(1000000000, Math.round(Number(plan.aiTokenLimit) || 0))),
        ollamaModel: DEFAULT_OLLAMA_MODEL,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'businesses');
  }
}

export function subscribeConversations(
  businessId: string,
  onData: (items: ConversationRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/conversations`;
  const q = query(collection(db, path), orderBy('lastMessageAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ConversationRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeMessages(
  businessId: string,
  conversationId: string,
  onData: (items: MessageRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/conversations/${conversationId}/messages`;
  const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(80));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MessageRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function fetchConversationMessages(
  businessId: string,
  conversationId: string,
  maxCount = 40,
): Promise<MessageRecord[]> {
  const path = `businesses/${businessId}/conversations/${conversationId}/messages`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxCount));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MessageRecord, 'id'>),
    }));
    return items.reverse();
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeOrders(
  businessId: string,
  onData: (items: OrderRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/orders`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeAiLogs(
  businessId: string,
  onData: (items: AiUsageLogRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/aiLogs`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AiUsageLogRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createInboundConversationAndMessage(params: {
  businessId: string;
  channel: ChannelType;
  customerName: string;
  customerHandle: string;
  text: string;
}): Promise<{ conversationId: string; messageId: string }> {
  const convId = makeId('conv');
  const msgId = makeId('msg');
  const convRef = doc(db, 'businesses', params.businessId, 'conversations', convId);
  const msgRef = doc(db, 'businesses', params.businessId, 'conversations', convId, 'messages', msgId);

  try {
    const batch = writeBatch(db);
    batch.set(convRef, {
      businessId: params.businessId,
      channel: params.channel,
      customerName: cleanText(params.customerName, 120),
      customerHandle: cleanText(params.customerHandle, 120),
      lastMessage: cleanText(params.text, 500),
      unreadCount: 1,
      status: 'open',
      hasDetectedOrder: false,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    batch.set(msgRef, {
      conversationId: convId,
      businessId: params.businessId,
      channel: params.channel,
      direction: 'inbound',
      senderName: cleanText(params.customerName, 120),
      text: cleanText(params.text, 2000),
      aiAnalyzed: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { conversationId: convId, messageId: msgId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${params.businessId}/conversations/${convId}`);
  }
}

export async function appendMessage(params: {
  businessId: string;
  conversationId: string;
  channel: ChannelType;
  direction: 'inbound' | 'outbound';
  senderName: string;
  text: string;
  unreadCount: number;
}): Promise<string> {
  const msgId = makeId('msg');
  const convRef = doc(db, 'businesses', params.businessId, 'conversations', params.conversationId);
  const msgRef = doc(db, 'businesses', params.businessId, 'conversations', params.conversationId, 'messages', msgId);
  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      conversationId: params.conversationId,
      businessId: params.businessId,
      channel: params.channel,
      direction: params.direction,
      senderName: cleanText(params.senderName, 120),
      text: cleanText(params.text, 2000),
      aiAnalyzed: params.direction === 'outbound',
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessage: cleanText(params.text, 500),
      unreadCount: params.unreadCount,
      lastMessageAt: serverTimestamp(),
    });
    await batch.commit();
    return msgId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `businesses/${params.businessId}/conversations/${params.conversationId}/messages`,
    );
  }
}

export async function markConversationRead(businessId: string, conversationId: string): Promise<void> {
  const path = `businesses/${businessId}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, path), { unreadCount: 0 });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logAiUsage(params: {
  business: BusinessRecord;
  conversationId: string;
  channel: ChannelType;
  model: string;
  source: 'ollama' | 'local-fallback';
  tokensUsed: number;
  latencyMs: number;
  isOrder: boolean;
  confidence: number;
  snippet: string;
  messageId?: string;
}): Promise<void> {
  const logId = makeId('ai');
  const boundedTokens = Math.min(10000, Math.max(1, Math.round(params.tokensUsed)));
  const newRequestsUsed = params.business.aiRequestsUsed + 1;
  const newTokensUsed = Math.min(params.business.aiTokenLimit, params.business.aiTokensUsed + boundedTokens);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', params.business.id, 'aiLogs', logId), {
      businessId: params.business.id,
      conversationId: params.conversationId,
      channel: params.channel,
      model: cleanText(params.model, 80),
      source: params.source,
      tokensUsed: boundedTokens,
      latencyMs: Math.max(1, Math.round(params.latencyMs)),
      isOrder: Boolean(params.isOrder),
      confidence: Math.min(100, Math.max(0, Math.round(params.confidence))),
      snippet: cleanText(params.snippet, 180),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', params.business.id), {
      aiRequestsUsed: newRequestsUsed,
      aiTokensUsed: newTokensUsed,
      updatedAt: serverTimestamp(),
    });
    if (params.messageId) {
      batch.update(
        doc(db, 'businesses', params.business.id, 'conversations', params.conversationId, 'messages', params.messageId),
        { aiAnalyzed: true },
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${params.business.id}/aiLogs/${logId}`);
  }
}

export async function createOrderFromConversation(params: {
  business: BusinessRecord;
  conversationId: string;
  channel: ChannelType;
  customerName: string;
  customerPhone?: string;
  city?: string;
  address?: string;
  items: OrderItem[];
  totalAmount: number;
  currency: CurrencyCode;
  status?: OrderStatus;
  aiModel: string;
  aiConfidence: number;
  aiSource: 'ollama' | 'local-fallback' | 'manual';
  notes?: string;
  messageId?: string;
}): Promise<string> {
  const orderId = makeId('ord');
  const sanitizedItems = params.items.slice(0, 20).map((it) => ({
    product: cleanText(it.product || 'Produkt', 120),
    quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
    unitPrice: Math.max(0, Number(it.unitPrice) || 0),
    ...(it.variant ? { variant: cleanText(it.variant, 80) } : {}),
  }));

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', params.business.id, 'orders', orderId), {
      businessId: params.business.id,
      conversationId: params.conversationId,
      channel: params.channel,
      customerName: cleanText(params.customerName, 120),
      customerPhone: cleanText(params.customerPhone || '', 40),
      city: cleanText(params.city || '', 80),
      address: cleanText(params.address || '', 240),
      items: sanitizedItems,
      totalAmount: Math.max(0, Number(params.totalAmount) || 0),
      currency: params.currency,
      status: params.status || 'confirmed',
      aiModel: cleanText(params.aiModel || DEFAULT_OLLAMA_MODEL, 80),
      aiConfidence: Math.min(100, Math.max(0, Math.round(params.aiConfidence))),
      aiSource: params.aiSource,
      notes: cleanText(params.notes || '', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', params.business.id, 'conversations', params.conversationId), {
      status: 'ordered',
      hasDetectedOrder: true,
    });
    batch.update(doc(db, 'businesses', params.business.id), {
      ordersUsed: params.business.ordersUsed + 1,
      updatedAt: serverTimestamp(),
    });
    if (params.messageId) {
      batch.update(
        doc(db, 'businesses', params.business.id, 'conversations', params.conversationId, 'messages', params.messageId),
        { aiAnalyzed: true, detectedOrderId: orderId },
      );
    }
    await batch.commit();
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${params.business.id}/orders/${orderId}`);
  }
}

export async function updateOrderStatus(
  businessId: string,
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  const path = `businesses/${businessId}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, path), { status, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedSampleConversationsForBusiness(business: BusinessRecord): Promise<void> {
  const existingSnap = await getDocs(
    query(collection(db, 'businesses', business.id, 'conversations'), limit(1)),
  );
  if (!existingSnap.empty) return;

  const sampleThreads: Array<{
    channel: ChannelType;
    customerName: string;
    customerHandle: string;
    text: string;
    reply?: string;
    order?: {
      phone: string;
      city: string;
      address: string;
      items: OrderItem[];
      total: number;
      confidence: number;
    };
  }> = [
    {
      channel: 'whatsapp',
      customerName: 'Arta Krasniqi',
      customerHandle: '+383 44 512 890',
      text: 'Përshëndetje, dua të porosis 2 këmisha lino bezhë masa M, 45 EUR secila. Adresa: Rr. Bulevardi Bill Clinton nr. 14, Prishtinë. Tel 044512890.',
      order: {
        phone: '044512890',
        city: 'Prishtinë',
        address: 'Rr. Bulevardi Bill Clinton nr. 14',
        items: [{ product: 'Këmishë lino', quantity: 2, unitPrice: 45, variant: 'Bezhë, Masa M' }],
        total: 90,
        confidence: 96,
      },
    },
    {
      channel: 'instagram',
      customerName: 'Dritan Hoxha',
      customerHandle: '@dritan.hoxha',
      text: 'Më sill një xhaketë të zezë masa L për Tiranë, Rr. Myslym Shyri 28. Çmimi 65 EUR, numri 0692233445.',
      order: {
        phone: '0692233445',
        city: 'Tiranë',
        address: 'Rr. Myslym Shyri 28',
        items: [{ product: 'Xhaketë', quantity: 1, unitPrice: 65, variant: 'E zezë, Masa L' }],
        total: 65,
        confidence: 94,
      },
    },
    {
      channel: 'facebook',
      customerName: 'Elira Gashi',
      customerHandle: 'Elira Gashi',
      text: 'Përshëndetje, a keni ende në stok çantën lëkure kafe dhe sa ditë merr dërgesa në Shkodër?',
    },
  ];

  for (const t of sampleThreads) {
    const conv = await createInboundConversationAndMessage({
      businessId: business.id,
      channel: t.channel,
      customerName: t.customerName,
      customerHandle: t.customerHandle,
      text: t.text,
    });
    if (t.order) {
      await createOrderFromConversation({
        business: { ...business, ordersUsed: business.ordersUsed },
        conversationId: conv.conversationId,
        channel: t.channel,
        customerName: t.customerName,
        customerPhone: t.order.phone,
        city: t.order.city,
        address: t.order.address,
        items: t.order.items,
        totalAmount: t.order.total,
        currency: 'EUR',
        status: 'detected',
        aiModel: business.ollamaModel,
        aiConfidence: t.order.confidence,
        aiSource: 'local-fallback',
        notes: 'Porosi shembull e zbuluar nga konteksti i bisedës.',
        messageId: conv.messageId,
      });
      business = { ...business, ordersUsed: business.ordersUsed + 1 };
      await logAiUsage({
        business,
        conversationId: conv.conversationId,
        channel: t.channel,
        model: business.ollamaModel,
        source: 'local-fallback',
        tokensUsed: 245,
        latencyMs: 148,
        isOrder: true,
        confidence: t.order.confidence,
        snippet: t.text.slice(0, 120),
        messageId: conv.messageId,
      });
      business = {
        ...business,
        aiRequestsUsed: business.aiRequestsUsed + 1,
        aiTokensUsed: business.aiTokensUsed + 245,
      };
    }
  }
}

function tokenDocIdFromToken(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i += 1) {
    hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
  }
  return `tok_${hash.toString(36)}_${token.slice(-10).replace(/[^a-zA-Z0-9_-]/g, 'x')}`.slice(0, 80);
}

export function subscribePushTokens(
  businessId: string,
  onData: (items: PushTokenRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/pushTokens`;
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(
        snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PushTokenRecord, 'id'>),
        })),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function savePushToken(params: {
  businessId: string;
  userId: string;
  ownerEmail: string;
  token: string;
  platform: PushPlatform;
  provider: PushProvider;
  deviceLabel?: string;
}): Promise<string> {
  const id = tokenDocIdFromToken(params.token);
  const path = `businesses/${params.businessId}/pushTokens/${id}`;
  try {
    await setDoc(doc(db, 'businesses', params.businessId, 'pushTokens', id), {
      businessId: params.businessId,
      userId: params.userId,
      ownerEmail: normalizeEmail(params.ownerEmail),
      token: cleanText(params.token, 512),
      platform: params.platform,
      provider: params.provider,
      deviceLabel: cleanText(params.deviceLabel || `${params.platform} device`, 120),
      enabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setPushTokenEnabled(
  businessId: string,
  tokenId: string,
  enabled: boolean,
): Promise<void> {
  const path = `businesses/${businessId}/pushTokens/${tokenId}`;
  try {
    await updateDoc(doc(db, 'businesses', businessId, 'pushTokens', tokenId), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePushToken(businessId: string, tokenId: string): Promise<void> {
  const path = `businesses/${businessId}/pushTokens/${tokenId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId, 'pushTokens', tokenId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const MAX_PRODUCT_IMAGE_LENGTH = 200000;

export function sanitizeProductImageUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.length > MAX_PRODUCT_IMAGE_LENGTH) {
    throw new Error('Fotoja është shumë e madhe. Përdorni një imazh më të vogël ose një URL.');
  }
  if (/^https?:\/\/\S+$/i.test(value)) {
    return value;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value;
  }
  throw new Error('URL e fotos duhet të fillojë me https://, http:// ose të jetë foto e ngarkuar.');
}

export interface ProductInput {
  name: string;
  description?: string;
  category?: string;
  sku?: string;
  price: number;
  currency: ProductCurrencyCode;
  imageUrl?: string;
  inStock: boolean;
}

export function subscribeProducts(
  businessId: string,
  onData: (items: ProductRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `businesses/${businessId}/products`;
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(
        snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductRecord, 'id'>),
        })),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createProduct(businessId: string, input: ProductInput): Promise<string> {
  const id = makeId('prd');
  const path = `businesses/${businessId}/products/${id}`;
  const cleanName = cleanText(input.name, 120);
  if (!cleanName) {
    throw new Error('Shkruani emrin e produktit.');
  }
  const safePrice = Math.min(100000000, Math.max(0, Number(input.price) || 0));
  const safeImageUrl = sanitizeProductImageUrl(input.imageUrl);
  try {
    await setDoc(doc(db, 'businesses', businessId, 'products', id), {
      businessId,
      name: cleanName,
      description: cleanText(input.description || '', 500),
      category: cleanText(input.category || '', 80),
      sku: cleanText(input.sku || '', 60),
      price: safePrice,
      currency: input.currency,
      imageUrl: safeImageUrl,
      inStock: Boolean(input.inStock),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(
  businessId: string,
  productId: string,
  input: ProductInput,
): Promise<void> {
  const path = `businesses/${businessId}/products/${productId}`;
  const cleanName = cleanText(input.name, 120);
  if (!cleanName) {
    throw new Error('Shkruani emrin e produktit.');
  }
  const safePrice = Math.min(100000000, Math.max(0, Number(input.price) || 0));
  const safeImageUrl = sanitizeProductImageUrl(input.imageUrl);
  try {
    await updateDoc(doc(db, 'businesses', businessId, 'products', productId), {
      name: cleanName,
      description: cleanText(input.description || '', 500),
      category: cleanText(input.category || '', 80),
      sku: cleanText(input.sku || '', 60),
      price: safePrice,
      currency: input.currency,
      imageUrl: safeImageUrl,
      inStock: Boolean(input.inStock),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(businessId: string, productId: string): Promise<void> {
  const path = `businesses/${businessId}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

