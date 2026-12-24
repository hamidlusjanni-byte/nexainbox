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
  { code: 'ALL', label: 'Lekë', symbol: 'L' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'MKD', label: 'Denarë', symbol: 'ден' },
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

export const DEFAULT_OLLAMA_MODEL = 'qwen3:8b';
export const SUPER_ADMIN_EMAIL = 'fniki0714@gmail.com';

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
  instagramHandle?: string;
  whatsappNumber?: string;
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

export interface PlanPreset {
  name: PlanName;
  monthlyPriceEur: number;
  orderLimit: number;
  aiRequestLimit: number;
  aiTokenLimit: number;
  description: string;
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
