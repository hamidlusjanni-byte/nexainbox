import type { Timestamp } from 'firebase/firestore';

export type ChannelType = 'facebook' | 'instagram' | 'whatsapp';
export type PlanName = 'Baze' | 'Pro' | 'Ndërmarrje';
export type SubscriptionStatus = 'active' | 'trial' | 'paused' | 'expired';
export type OrderStatus = 'detected' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type CurrencyCode = 'EUR' | 'ALL' | 'MKD' | 'USD';
export type ProductCurrencyCode = 'ALL' | 'EUR' | 'MKD';

export const PRODUCT_CURRENCIES: ReadonlyArray<{
  code: ProductCurrencyCode;
  label: string;
  symbol: string;
}> = [
  { code: 'ALL', label: 'Lekë (ALL)', symbol: 'L' },
  { code: 'EUR', label: 'Euro (EUR)', symbol: '€' },
  { code: 'MKD', label: 'Denarë (MKD)', symbol: 'ден' },
];

export interface ProductRecord {
  id: string;
  businessId: string;
  name: string;
  description?: string;
  category?: string;
  sku?: string;
  price: number;
  currency: ProductCurrencyCode;
  imageUrl?: string;
  inStock: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderItem {
  product: string;
  quantity: number;
  unitPrice: number;
  variant?: string;
}

export interface BusinessRecord {
  id: string;
  name: string;
  category?: string;
  city?: string;
  ownerEmail: string;
  ownerName: string;
  planName: PlanName;
  subscriptionStatus: SubscriptionStatus;
  monthlyPriceEur: number;
  orderLimit: number;
  ordersUsed: number;
  aiRequestLimit: number;
  aiRequestsUsed: number;
  aiTokenLimit: number;
  aiTokensUsed: number;
  expiresAt: string;
  ollamaModel: string;
  autoDetectEnabled: boolean;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ConversationRecord {
  id: string;
  businessId: string;
  channel: ChannelType;
  customerName: string;
  customerHandle: string;
  lastMessage: string;
  unreadCount: number;
  status: 'open' | 'ordered' | 'closed';
  hasDetectedOrder: boolean;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  businessId: string;
  channel: ChannelType;
  direction: 'inbound' | 'outbound';
  senderName: string;
  text: string;
  aiAnalyzed: boolean;
  detectedOrderId?: string;
  createdAt?: Timestamp | null;
}

export interface OrderRecord {
  id: string;
  businessId: string;
  conversationId: string;
  channel: ChannelType;
  customerName: string;
  customerPhone?: string;
  city?: string;
  address?: string;
  items: OrderItem[];
  totalAmount: number;
  currency: CurrencyCode;
  status: OrderStatus;
  aiModel: string;
  aiConfidence: number;
  aiSource: 'ollama' | 'local-fallback' | 'manual';
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AiUsageLogRecord {
  id: string;
  businessId: string;
  conversationId: string;
  channel: ChannelType;
  model: string;
  source: 'ollama' | 'local-fallback';
  tokensUsed: number;
  latencyMs: number;
  isOrder: boolean;
  confidence: number;
  snippet: string;
  createdAt?: Timestamp | null;
}

export interface OllamaHealthResponse {
  connected: boolean;
  hostLabel: string;
  defaultModel: string;
  models: string[];
  fallbackAvailable: boolean;
  message: string;
}

export interface OrderDetectionResult {
  isOrder: boolean;
  confidence: number;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  items: OrderItem[];
  totalAmount: number;
  currency: CurrencyCode;
  suggestedReply: string;
  notes: string;
  model: string;
  source: 'ollama' | 'local-fallback';
  tokensUsed: number;
  latencyMs: number;
  ollamaNotice?: string;
}

export type PushPlatform = 'web' | 'ios' | 'android';
export type PushProvider = 'fcm' | 'expo';

export interface PushTokenRecord {
  id: string;
  businessId: string;
  userId: string;
  ownerEmail: string;
  token: string;
  platform: PushPlatform;
  provider: PushProvider;
  deviceLabel?: string;
  enabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationsStatusResponse {
  webFcmReady: boolean;
  vapidKeyConfigured: boolean;
  projectId: string;
  databaseId: string;
  messagingSenderId: string;
  expoPushAvailable: boolean;
  fcmServerDispatchConfigured: boolean;
}

export interface PlanPreset {
  name: PlanName;
  monthlyPriceEur: number;
  orderLimit: number;
  aiRequestLimit: number;
  aiTokenLimit: number;
  description: string;
}

export const SUPER_ADMIN_EMAIL = 'fniki0714@gmail.com';

export const PLAN_PRESETS: Record<PlanName, PlanPreset> = {
  Baze: {
    name: 'Baze',
    monthlyPriceEur: 39,
    orderLimit: 150,
    aiRequestLimit: 600,
    aiTokenLimit: 250000,
    description: 'Për biznese të vogla në fazë fillestare',
  },
  Pro: {
    name: 'Pro',
    monthlyPriceEur: 89,
    orderLimit: 750,
    aiRequestLimit: 3500,
    aiTokenLimit: 1500000,
    description: 'Për dyqane aktive me shitje të përditshme',
  },
  'Ndërmarrje': {
    name: 'Ndërmarrje',
    monthlyPriceEur: 199,
    orderLimit: 5000,
    aiRequestLimit: 20000,
    aiTokenLimit: 10000000,
    description: 'Për marka me volum të lartë dhe ekipe të dedikuara',
  },
};

export const DEFAULT_OLLAMA_MODEL = 'qwen3:8b';

export const OLLAMA_MODEL_SUGGESTIONS = [DEFAULT_OLLAMA_MODEL];
