import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { API_BASE_URL, db } from '../config/firebase';
import {
  DEFAULT_OLLAMA_MODEL,
  type BusinessRecord,
  type ChannelType,
  type ConversationRecord,
  type CurrencyCode,
  type MessageRecord,
  type OrderDetectionResult,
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
} from '../types';

function makeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatMoney(amount: number, currency: CurrencyCode = 'EUR'): string {
  if (currency === 'ALL') return `${Math.round(amount).toLocaleString('sq-AL')} Lekë`;
  if (currency === 'MKD') return `${Math.round(amount).toLocaleString('sq-AL')} den`;
  if (currency === 'USD') return `$${amount.toFixed(2)}`;
  return `€${amount.toFixed(2)}`;
}

export function getTimestampMs(ts: unknown): number | null {
  if (!ts || typeof ts !== 'object') return null;
  const candidate = ts as { toDate?: () => Date; seconds?: number };
  if (typeof candidate.toDate === 'function') return candidate.toDate().getTime();
  if (typeof candidate.seconds === 'number') return candidate.seconds * 1000;
  return null;
}

export function formatShortTime(ts: unknown): string {
  const ms = getTimestampMs(ts);
  if (!ms) return 'Tani';
  return new Date(ms).toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(ts: unknown): string {
  const ms = getTimestampMs(ts);
  if (!ms) return 'Tani';
  return new Date(ms).toLocaleString('sq-AL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function subscribeOwnerBusinesses(
  email: string,
  onData: (items: BusinessRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'businesses'),
    where('ownerEmail', '==', email.trim().toLowerCase()),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BusinessRecord, 'id'>),
      }));
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => onError(new Error(err.message)),
  );
}

export function subscribePlans(
  onData: (plans: Partial<Record<PlanName, PlanPreset>>) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'plans'), limit(10)),
    (snap) => {
      const next: Partial<Record<PlanName, PlanPreset>> = {};
      for (const d of snap.docs) {
        const data = d.data() as Partial<PlanPreset>;
        if (data.name === 'Baze' || data.name === 'Pro' || data.name === 'Ndërmarrje') {
          next[data.name] = {
            name: data.name,
            monthlyPriceEur: Number(data.monthlyPriceEur) || 0,
            orderLimit: Number(data.orderLimit) || 0,
            aiRequestLimit: Number(data.aiRequestLimit) || 0,
            aiTokenLimit: Number(data.aiTokenLimit) || 0,
            description: String(data.description || ''),
          };
        }
      }
      onData(next);
    },
    () => onData({}),
  );
}

export function subscribeConversations(
  businessId: string,
  onData: (items: ConversationRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'businesses', businessId, 'conversations'),
    orderBy('lastMessageAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationRecord, 'id'>),
        })),
      );
    },
    (err) => onError(new Error(err.message)),
  );
}

export function subscribeMessages(
  businessId: string,
  conversationId: string,
  onData: (items: MessageRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'businesses', businessId, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MessageRecord, 'id'>),
        })),
      );
    },
    (err) => onError(new Error(err.message)),
  );
}

export function subscribeOrders(
  businessId: string,
  onData: (items: OrderRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'businesses', businessId, 'orders'),
    orderBy('createdAt', 'desc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        })),
      );
    },
    (err) => onError(new Error(err.message)),
  );
}

export async function markConversationRead(businessId: string, conversationId: string): Promise<void> {
  await updateDoc(doc(db, 'businesses', businessId, 'conversations', conversationId), {
    unreadCount: 0,
  });
}

export async function sendReplyMessage(params: {
  businessId: string;
  conversationId: string;
  channel: ChannelType;
  senderName: string;
  text: string;
}): Promise<void> {
  const msgId = makeId('msg');
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'businesses', params.businessId, 'conversations', params.conversationId, 'messages', msgId),
    {
      conversationId: params.conversationId,
      businessId: params.businessId,
      channel: params.channel,
      direction: 'outbound',
      senderName: cleanText(params.senderName, 120),
      text: cleanText(params.text, 2000),
      aiAnalyzed: true,
      createdAt: serverTimestamp(),
    },
  );
  batch.update(doc(db, 'businesses', params.businessId, 'conversations', params.conversationId), {
    lastMessage: cleanText(params.text, 500),
    unreadCount: 0,
    lastMessageAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function detectOrderWithOllama(params: {
  text: string;
  channel: ChannelType;
  customerName: string;
  conversationHistory: Array<{ direction: 'inbound' | 'outbound'; text: string }>;
}): Promise<OrderDetectionResult> {
  if (!API_BASE_URL) {
    throw new Error('Vendosni EXPO_PUBLIC_API_BASE_URL në skedarin .env për analizën Ollama.');
  }
  const response = await fetch(`${API_BASE_URL}/api/ollama/detect-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      channel: params.channel,
      customerName: params.customerName,
      model: DEFAULT_OLLAMA_MODEL,
      conversationHistory: params.conversationHistory.slice(-8),
    }),
  });
  if (!response.ok) {
    throw new Error('Analiza me Ollama dështoi. Kontrolloni lidhjen e serverit.');
  }
  return (await response.json()) as OrderDetectionResult;
}

export async function logAiUsage(params: {
  business: BusinessRecord;
  conversationId: string;
  channel: ChannelType;
  result: OrderDetectionResult;
  snippet: string;
}): Promise<void> {
  const logId = makeId('ai');
  const boundedTokens = Math.min(10000, Math.max(1, Math.round(params.result.tokensUsed)));
  const batch = writeBatch(db);
  batch.set(doc(db, 'businesses', params.business.id, 'aiLogs', logId), {
    businessId: params.business.id,
    conversationId: params.conversationId,
    channel: params.channel,
    model: cleanText(params.result.model || DEFAULT_OLLAMA_MODEL, 80),
    source: params.result.source,
    tokensUsed: boundedTokens,
    latencyMs: Math.max(1, Math.round(params.result.latencyMs)),
    isOrder: Boolean(params.result.isOrder),
    confidence: Math.min(100, Math.max(0, Math.round(params.result.confidence))),
    snippet: cleanText(params.snippet, 180),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'businesses', params.business.id), {
    aiRequestsUsed: params.business.aiRequestsUsed + 1,
    aiTokensUsed: Math.min(
      params.business.aiTokenLimit,
      params.business.aiTokensUsed + boundedTokens,
    ),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function createOrderFromConversation(params: {
  business: BusinessRecord;
  conversationId: string;
  channel: ChannelType;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  items: OrderItem[];
  totalAmount: number;
  currency: CurrencyCode;
  aiConfidence: number;
  aiSource: 'ollama' | 'local-fallback' | 'manual';
  notes?: string;
}): Promise<void> {
  const orderId = makeId('ord');
  const batch = writeBatch(db);
  batch.set(doc(db, 'businesses', params.business.id, 'orders', orderId), {
    businessId: params.business.id,
    conversationId: params.conversationId,
    channel: params.channel,
    customerName: cleanText(params.customerName, 120),
    customerPhone: cleanText(params.customerPhone, 40),
    city: cleanText(params.city, 80),
    address: cleanText(params.address, 240),
    items: params.items.slice(0, 20),
    totalAmount: Math.max(0, Number(params.totalAmount) || 0),
    currency: params.currency,
    status: 'confirmed',
    aiModel: DEFAULT_OLLAMA_MODEL,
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
  await batch.commit();
}

export async function updateOrderStatus(
  businessId: string,
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  await updateDoc(doc(db, 'businesses', businessId, 'orders', orderId), {
    status,
    updatedAt: serverTimestamp(),
  });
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
): Unsubscribe {
  const q = query(
    collection(db, 'businesses', businessId, 'pushTokens'),
    orderBy('updatedAt', 'desc'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PushTokenRecord, 'id'>),
        })),
      );
    },
    () => onData([]),
  );
}

export async function savePushToken(params: {
  businessId: string;
  userId: string;
  ownerEmail: string;
  token: string;
  platform: PushPlatform;
  provider: PushProvider;
  deviceLabel: string;
}): Promise<void> {
  const id = tokenDocIdFromToken(params.token);
  await setDoc(doc(db, 'businesses', params.businessId, 'pushTokens', id), {
    businessId: params.businessId,
    userId: params.userId,
    ownerEmail: params.ownerEmail.trim().toLowerCase(),
    token: cleanText(params.token, 512),
    platform: params.platform,
    provider: params.provider,
    deviceLabel: cleanText(params.deviceLabel, 120),
    enabled: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function deletePushToken(businessId: string, tokenId: string): Promise<void> {
  await deleteDoc(doc(db, 'businesses', businessId, 'pushTokens', tokenId));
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

function sanitizeImageUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.length > 200000) {
    throw new Error('Fotoja është shumë e madhe.');
  }
  if (/^https?:\/\/\S+$/i.test(value) || /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value;
  }
  throw new Error('URL e fotos duhet të fillojë me https:// ose http://.');
}

export function subscribeProducts(
  businessId: string,
  onData: (items: ProductRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'businesses', businessId, 'products'),
    orderBy('updatedAt', 'desc'),
    limit(120),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductRecord, 'id'>),
        })),
      );
    },
    (err) => onError(new Error(err.message)),
  );
}

export async function createProduct(businessId: string, input: ProductInput): Promise<void> {
  const id = makeId('prd');
  const name = cleanText(input.name, 120);
  if (!name) throw new Error('Shkruani emrin e produktit.');
  await setDoc(doc(db, 'businesses', businessId, 'products', id), {
    businessId,
    name,
    description: cleanText(input.description || '', 500),
    category: cleanText(input.category || '', 80),
    sku: cleanText(input.sku || '', 60),
    price: Math.min(100000000, Math.max(0, Number(input.price) || 0)),
    currency: input.currency,
    imageUrl: sanitizeImageUrl(input.imageUrl),
    inStock: Boolean(input.inStock),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateProduct(
  businessId: string,
  productId: string,
  input: ProductInput,
): Promise<void> {
  const name = cleanText(input.name, 120);
  if (!name) throw new Error('Shkruani emrin e produktit.');
  await updateDoc(doc(db, 'businesses', businessId, 'products', productId), {
    name,
    description: cleanText(input.description || '', 500),
    category: cleanText(input.category || '', 80),
    sku: cleanText(input.sku || '', 60),
    price: Math.min(100000000, Math.max(0, Number(input.price) || 0)),
    currency: input.currency,
    imageUrl: sanitizeImageUrl(input.imageUrl),
    inStock: Boolean(input.inStock),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteProduct(businessId: string, productId: string): Promise<void> {
  await deleteDoc(doc(db, 'businesses', businessId, 'products', productId));
}

