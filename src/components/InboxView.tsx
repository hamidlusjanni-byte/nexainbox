import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  AlertTriangle,
  User,
  X,
} from 'lucide-react';
import {
  DEFAULT_OLLAMA_MODEL,
  type BusinessRecord,
  type ChannelType,
  type ConversationRecord,
  type CurrencyCode,
  type MessageRecord,
  type OllamaHealthResponse,
  type OrderDetectionResult,
  type OrderRecord,
} from '../types.ts';
import {
  appendMessage,
  createInboundConversationAndMessage,
  createOrderFromConversation,
  fetchConversationMessages,
  formatDateTime,
  formatMoney,
  formatShortTime,
  logAiUsage,
  markConversationRead,
  subscribeMessages,
} from '../lib/firestoreService.ts';
import { ChannelGlyph, channelMeta, orderStatusLabel } from './ChannelIcons.tsx';

type SearchScope = 'all' | 'customer' | 'content';
type MessageDirectionFilter = 'all' | 'inbound' | 'outbound';
type DateRangeFilter = 'all' | 'today' | '7d' | '30d';
type OrderStateFilter = 'all' | 'withOrders' | 'withoutOrders';

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getTimestampMs(ts: unknown): number | null {
  if (!ts || typeof ts !== 'object') return null;
  const candidate = ts as { toDate?: () => Date; seconds?: number };
  if (typeof candidate.toDate === 'function') return candidate.toDate().getTime();
  if (typeof candidate.seconds === 'number') return candidate.seconds * 1000;
  return null;
}

function highlightMatch(text: string, rawQuery: string, isDarkSurface = false): ReactNode {
  const queryNorm = normalizeSearchText(rawQuery.trim());
  if (!queryNorm || !text) return text;

  const chars = Array.from(text);
  let normalized = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];
  let cursor = 0;

  for (const ch of chars) {
    const chLen = ch.length;
    const chNorm = normalizeSearchText(ch);
    for (let i = 0; i < chNorm.length; i += 1) {
      normalized += chNorm[i];
      origStart.push(cursor);
      origEnd.push(cursor + chLen);
    }
    cursor += chLen;
  }

  const parts: ReactNode[] = [];
  let searchFrom = 0;
  let lastOrigPos = 0;
  let key = 0;

  while (searchFrom < normalized.length) {
    const foundAt = normalized.indexOf(queryNorm, searchFrom);
    if (foundAt === -1) break;

    const matchStart = origStart[foundAt];
    const matchEnd = origEnd[foundAt + queryNorm.length - 1];

    if (matchStart > lastOrigPos) {
      parts.push(text.slice(lastOrigPos, matchStart));
    }
    parts.push(
      <mark
        key={key++}
        className={`rounded-sm px-0.5 ${
          isDarkSurface
            ? 'bg-[#FDE68A] text-[#0F172A]'
            : 'bg-[#FEF08A] text-[#0F172A]'
        }`}
      >
        {text.slice(matchStart, matchEnd)}
      </mark>,
    );
    lastOrigPos = matchEnd;
    searchFrom = foundAt + queryNorm.length;
  }

  if (parts.length === 0) return text;
  if (lastOrigPos < text.length) {
    parts.push(text.slice(lastOrigPos));
  }
  return parts;
}

function getDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function phonesMatch(a: string, b: string): boolean {
  const da = getDigits(a);
  const db = getDigits(b);
  if (da.length < 7 || db.length < 7) return false;
  return da.slice(-7) === db.slice(-7);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function conversationStatusLabel(status: ConversationRecord['status']): string {
  if (status === 'ordered') return 'Me porosi';
  if (status === 'closed') return 'E mbyllur';
  return 'E hapur';
}

interface InboxViewProps {
  business: BusinessRecord;
  conversations: ConversationRecord[];
  orders?: OrderRecord[];
  ollamaHealth: OllamaHealthResponse | null;
  onRefreshBusinessNote?: (msg: string) => void;
  onOpenOrders?: () => void;
}

const SAMPLE_PRESETS: Array<{ label: string; channel: ChannelType; name: string; handle: string; text: string }> = [
  {
    label: 'WhatsApp — Porosi këmishë',
    channel: 'whatsapp',
    name: 'Besnik Shala',
    handle: '+383 49 331 209',
    text: 'Përshëndetje, dua të porosis 2 këmisha të bardha masa L, 35 EUR copa. Adresa: Rr. Dëshmorët e Kombit 41, Prishtinë. Tel 049331209.',
  },
  {
    label: 'Instagram — Porosi atlete',
    channel: 'instagram',
    name: 'Sara Berisha',
    handle: '@sara.berisha',
    text: 'Më sill një palë atlete bezhë masa 38 në Tiranë, Rr. e Kavajës 12. Çmimi 55 EUR, numri 0684455667.',
  },
  {
    label: 'Facebook — Pyetje info',
    channel: 'facebook',
    name: 'Gentian Kola',
    handle: 'Gentian Kola',
    text: 'A keni në gjendje xhaketa dimërore blu dhe sa kushton dërgesa në Durrës?',
  },
];

export function InboxView({
  business,
  conversations,
  orders = [],
  ollamaHealth,
  onOpenOrders,
}: InboxViewProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | ChannelType>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [orderStateFilter, setOrderStateFilter] = useState<OrderStateFilter>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [directionFilter, setDirectionFilter] = useState<MessageDirectionFilter>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>('all');
  const [matchOnlyInThread, setMatchOnlyInThread] = useState(false);

  const [messagesCache, setMessagesCache] = useState<Record<string, MessageRecord[]>>({});
  const [indexingHistory, setIndexingHistory] = useState(false);
  const fetchedConvIdsRef = useRef<Set<string>>(new Set());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const [rightPaneTab, setRightPaneTab] = useState<'customer' | 'ai'>('customer');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [simChannel, setSimChannel] = useState<ChannelType>('whatsapp');
  const [simName, setSimName] = useState('');
  const [simHandle, setSimHandle] = useState('');
  const [simText, setSimText] = useState('');
  const [simLoading, setSimLoading] = useState(false);

  const [detecting, setDetecting] = useState(false);
  const [detection, setDetection] = useState<OrderDetectionResult | null>(null);
  const [editProduct, setEditProduct] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editUnitPrice, setEditUnitPrice] = useState(0);
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>('EUR');
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isSubscriptionActive =
    business.subscriptionStatus === 'active' || business.subscriptionStatus === 'trial';
  const orderLimitReached = business.ordersUsed >= business.orderLimit;
  const aiLimitReached =
    business.aiRequestsUsed >= business.aiRequestLimit || business.aiTokensUsed >= business.aiTokenLimit;

  useEffect(() => {
    setMessagesCache({});
    fetchedConvIdsRef.current = new Set();
    setSearch('');
    setDebouncedSearch('');
    setSelectedId('');
    setMatchOnlyInThread(false);
  }, [business.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (e.key === '/' && !isEditing && !showSimulateModal) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSimulateModal]);

  useEffect(() => {
    const norm = normalizeSearchText(debouncedSearch);
    if (norm.length < 2 || searchScope === 'customer' || conversations.length === 0) return;

    const toFetch = conversations
      .filter((c) => !fetchedConvIdsRef.current.has(c.id))
      .slice(0, 20);
    if (toFetch.length === 0) return;

    let cancelled = false;
    setIndexingHistory(true);
    toFetch.forEach((c) => fetchedConvIdsRef.current.add(c.id));

    void Promise.all(
      toFetch.map(async (conv) => {
        try {
          const items = await fetchConversationMessages(business.id, conv.id, 40);
          return [conv.id, items] as const;
        } catch {
          return [conv.id, null] as const;
        }
      }),
    )
      .then((results) => {
        if (cancelled) return;
        setMessagesCache((prev) => {
          const next = { ...prev };
          for (const [convId, items] of results) {
            if (items) next[convId] = items;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setIndexingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, searchScope, conversations, business.id]);

  const channelCounts = useMemo(
    () => ({
      all: conversations.length,
      facebook: conversations.filter((c) => c.channel === 'facebook').length,
      instagram: conversations.filter((c) => c.channel === 'instagram').length,
      whatsapp: conversations.filter((c) => c.channel === 'whatsapp').length,
      withOrders: conversations.filter((c) => c.hasDetectedOrder).length,
    }),
    [conversations],
  );

  const normalizedQuery = useMemo(() => normalizeSearchText(search.trim()), [search]);
  const hasActiveAdvancedFilters =
    orderStateFilter !== 'all' ||
    unreadOnly ||
    directionFilter !== 'all' ||
    dateRangeFilter !== 'all';
  const hasAnyActiveFilter =
    Boolean(normalizedQuery) ||
    searchScope !== 'all' ||
    channelFilter !== 'all' ||
    hasActiveAdvancedFilters;

  const activeAdvancedCount =
    (orderStateFilter !== 'all' ? 1 : 0) +
    (unreadOnly ? 1 : 0) +
    (directionFilter !== 'all' ? 1 : 0) +
    (dateRangeFilter !== 'all' ? 1 : 0);

  const filteredResults = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    return conversations
      .map((conv) => {
        if (channelFilter !== 'all' && conv.channel !== channelFilter) return null;
        if (orderStateFilter === 'withOrders' && !conv.hasDetectedOrder) return null;
        if (orderStateFilter === 'withoutOrders' && conv.hasDetectedOrder) return null;
        if (unreadOnly && conv.unreadCount <= 0) return null;

        if (dateRangeFilter !== 'all') {
          const msgMs = getTimestampMs(conv.lastMessageAt) ?? getTimestampMs(conv.createdAt);
          if (msgMs !== null) {
            if (dateRangeFilter === 'today' && msgMs < todayMs) return null;
            if (dateRangeFilter === '7d' && now - msgMs > 7 * 24 * 60 * 60 * 1000) return null;
            if (dateRangeFilter === '30d' && now - msgMs > 30 * 24 * 60 * 60 * 1000) return null;
          }
        }

        const cachedMsgs = messagesCache[conv.id] || [];

        if (!normalizedQuery) {
          if (directionFilter !== 'all' && cachedMsgs.length > 0) {
            const hasDir = cachedMsgs.some((m) => m.direction === directionFilter);
            if (!hasDir) return null;
          }
          return {
            conv,
            matchedCustomer: false,
            matchedMessage: null as MessageRecord | null,
            matchedMessageCount: 0,
          };
        }

        const matchCustomer =
          searchScope !== 'content' &&
          (normalizeSearchText(conv.customerName).includes(normalizedQuery) ||
            normalizeSearchText(conv.customerHandle).includes(normalizedQuery));

        let matchedMsg: MessageRecord | null = null;
        let matchedMsgCount = 0;

        if (searchScope !== 'customer') {
          const matchesInThread = cachedMsgs.filter((m) => {
            if (directionFilter !== 'all' && m.direction !== directionFilter) return false;
            return normalizeSearchText(m.text).includes(normalizedQuery);
          });
          matchedMsgCount = matchesInThread.length;
          if (matchesInThread.length > 0) {
            matchedMsg = matchesInThread[matchesInThread.length - 1];
          } else if (
            directionFilter === 'all' &&
            normalizeSearchText(conv.lastMessage).includes(normalizedQuery)
          ) {
            matchedMsgCount = 1;
          }
        }

        if (searchScope === 'customer' && !matchCustomer) return null;
        if (searchScope === 'content' && matchedMsgCount === 0) return null;
        if (searchScope === 'all' && !matchCustomer && matchedMsgCount === 0) return null;

        return {
          conv,
          matchedCustomer: matchCustomer,
          matchedMessage: matchedMsg,
          matchedMessageCount: matchedMsgCount,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [
    conversations,
    channelFilter,
    orderStateFilter,
    unreadOnly,
    dateRangeFilter,
    directionFilter,
    normalizedQuery,
    searchScope,
    messagesCache,
  ]);

  const filteredConversations = useMemo(
    () => filteredResults.map((r) => r.conv),
    [filteredResults],
  );

  const activeConv = useMemo(
    () => filteredConversations.find((c) => c.id === selectedId) || filteredConversations[0] || null,
    [filteredConversations, selectedId],
  );

  const activeThreadMatchCount = useMemo(() => {
    if (!normalizedQuery || searchScope === 'customer') return 0;
    return messages.filter((m) => {
      if (directionFilter !== 'all' && m.direction !== directionFilter) return false;
      return normalizeSearchText(m.text).includes(normalizedQuery);
    }).length;
  }, [messages, normalizedQuery, searchScope, directionFilter]);

  const displayedMessages = useMemo(() => {
    let list = messages;
    if (directionFilter !== 'all') {
      list = list.filter((m) => m.direction === directionFilter);
    }
    if (matchOnlyInThread && normalizedQuery && searchScope !== 'customer') {
      list = list.filter((m) => normalizeSearchText(m.text).includes(normalizedQuery));
    }
    return list;
  }, [messages, directionFilter, matchOnlyInThread, normalizedQuery, searchScope]);

  function resetAllFilters() {
    setSearch('');
    setDebouncedSearch('');
    setSearchScope('all');
    setChannelFilter('all');
    setOrderStateFilter('all');
    setUnreadOnly(false);
    setDirectionFilter('all');
    setDateRangeFilter('all');
    setMatchOnlyInThread(false);
  }

  useEffect(() => {
    if (!activeConv) {
      setMessages([]);
      return;
    }
    setSelectedId(activeConv.id);
    if (activeConv.unreadCount > 0 && activeConv.createdAt && isSubscriptionActive && !unreadOnly) {
      void markConversationRead(business.id, activeConv.id).catch(() => undefined);
    }
    const unsub = subscribeMessages(
      business.id,
      activeConv.id,
      (list) => {
        setMessages(list);
        fetchedConvIdsRef.current.add(activeConv.id);
        setMessagesCache((prev) => ({ ...prev, [activeConv.id]: list }));
      },
      () => setMessages([]),
    );
    return () => unsub();
  }, [business.id, activeConv?.id, isSubscriptionActive]);

  useEffect(() => {
    setDetection(null);
    setFeedback(null);
    setExpandedOrderId(null);
    setCopiedPhone(false);
  }, [activeConv?.id]);

  const customerOrders = useMemo(() => {
    if (!activeConv) return [];
    const convNameNorm = normalizeSearchText(activeConv.customerName.trim());
    return orders
      .filter((ord) => {
        if (ord.conversationId === activeConv.id) return true;
        if (convNameNorm && normalizeSearchText(ord.customerName.trim()) === convNameNorm) return true;
        if (ord.customerPhone && phonesMatch(ord.customerPhone, activeConv.customerHandle)) return true;
        return false;
      })
      .sort((a, b) => {
        const msA = getTimestampMs(a.createdAt) ?? 0;
        const msB = getTimestampMs(b.createdAt) ?? 0;
        return msB - msA;
      });
  }, [orders, activeConv]);

  const customerProfile = useMemo(() => {
    if (!activeConv) {
      return {
        phone: '',
        city: '',
        address: '',
        totalOrders: 0,
        activeOrdersCount: 0,
        totalSpent: 0,
        channels: [] as ChannelType[],
      };
    }
    const latestWithPhone = customerOrders.find((o) => Boolean(o.customerPhone?.trim()));
    const latestWithCity = customerOrders.find((o) => Boolean(o.city?.trim()));
    const latestWithAddress = customerOrders.find((o) => Boolean(o.address?.trim()));
    const handleHasPhone = getDigits(activeConv.customerHandle).length >= 7;

    const nonCancelled = customerOrders.filter((o) => o.status !== 'cancelled');
    const totalSpent = Number(
      nonCancelled.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0).toFixed(2),
    );
    const channelSet = new Set<ChannelType>([activeConv.channel]);
    for (const o of customerOrders) channelSet.add(o.channel);

    return {
      phone: latestWithPhone?.customerPhone?.trim() || (handleHasPhone ? activeConv.customerHandle : ''),
      city: latestWithCity?.city?.trim() || '',
      address: latestWithAddress?.address?.trim() || '',
      totalOrders: customerOrders.length,
      activeOrdersCount: nonCancelled.length,
      totalSpent,
      channels: Array.from(channelSet),
    };
  }, [activeConv, customerOrders]);

  function handleCopyPhone(phone: string) {
    if (!phone || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(phone)
      .then(() => {
        setCopiedPhone(true);
        window.setTimeout(() => setCopiedPhone(false), 1800);
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!normalizedQuery || searchScope === 'customer') {
      setMatchOnlyInThread(false);
    }
  }, [normalizedQuery, searchScope]);

  function populateDraftFromDetection(res: OrderDetectionResult) {
    setDetection(res);
    const first = res.items[0];
    setEditProduct(first?.product || 'Produkt nga biseda');
    setEditQty(first?.quantity || 1);
    setEditUnitPrice(first?.unitPrice || 0);
    setEditPhone(res.customerPhone || '');
    setEditCity(res.city || '');
    setEditAddress(res.address || '');
    setEditCurrency(res.currency || 'EUR');
  }

  async function runOrderDetection(targetConv: ConversationRecord, targetMessages: MessageRecord[], messageToMark?: MessageRecord) {
    setRightPaneTab('ai');
    if (!isSubscriptionActive) {
      setFeedback({ type: 'err', text: 'Abonimi i biznesit është pezulluar ose skaduar.' });
      return;
    }
    if (aiLimitReached) {
      setFeedback({
        type: 'err',
        text: 'Kufiri mujor i përdorimit të AI-së u arrit. Kontaktoni Super Admin për të rritur limitin.',
      });
      return;
    }
    const latestInbound =
      messageToMark || [...targetMessages].reverse().find((m) => m.direction === 'inbound') || targetMessages[targetMessages.length - 1];
    if (!latestInbound) return;

    setDetecting(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/ollama/detect-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: latestInbound.text,
          channel: targetConv.channel,
          customerName: targetConv.customerName,
          model: DEFAULT_OLLAMA_MODEL,
          conversationHistory: targetMessages.slice(-8).map((m) => ({
            direction: m.direction,
            text: m.text,
          })),
        }),
      });
      if (!response.ok) {
        throw new Error('Analiza AI dështoi.');
      }
      const data = (await response.json()) as OrderDetectionResult;
      populateDraftFromDetection(data);

      await logAiUsage({
        business,
        conversationId: targetConv.id,
        channel: targetConv.channel,
        model: data.model,
        source: data.source,
        tokensUsed: data.tokensUsed,
        latencyMs: data.latencyMs,
        isOrder: data.isOrder,
        confidence: data.confidence,
        snippet: latestInbound.text.slice(0, 140),
        messageId: messageToMark?.id,
      });

      if (data.isOrder) {
        setFeedback({
          type: 'ok',
          text: `U zbulua porosi (${data.confidence}% siguri) · ${data.tokensUsed} tokenë.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Nuk u gjet porosi e qartë (${data.confidence}%). · ${data.tokensUsed} tokenë.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gabim gjatë analizës AI.',
      });
    } finally {
      setDetecting(false);
    }
  }

  async function handleConfirmOrder() {
    if (!activeConv || !detection) return;
    if (!isSubscriptionActive) {
      setFeedback({ type: 'err', text: 'Abonimi nuk është aktiv.' });
      return;
    }
    if (orderLimitReached) {
      setFeedback({
        type: 'err',
        text: 'Kufiri mujor i porosive u arrit. Kontaktoni Super Admin për të rritur limitin.',
      });
      return;
    }
    const qty = Math.max(1, Math.round(Number(editQty) || 1));
    const unit = Math.max(0, Number(editUnitPrice) || 0);
    const total = Number((qty * unit).toFixed(2));

    setConfirmingOrder(true);
    setFeedback(null);
    try {
      await createOrderFromConversation({
        business,
        conversationId: activeConv.id,
        channel: activeConv.channel,
        customerName: activeConv.customerName,
        customerPhone: editPhone,
        city: editCity,
        address: editAddress,
        items: [{ product: editProduct.trim() || 'Produkt', quantity: qty, unitPrice: unit }],
        totalAmount: total,
        currency: editCurrency,
        status: 'confirmed',
        aiModel: detection.model,
        aiConfidence: detection.confidence,
        aiSource: detection.source,
        notes: detection.notes,
      });
      setFeedback({
        type: 'ok',
        text: `Porosia u regjistrua (${formatMoney(total, editCurrency)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u arrit ruajtja e porosisë.',
      });
    } finally {
      setConfirmingOrder(false);
    }
  }

  async function handleSendReply(customText?: string) {
    if (!activeConv) return;
    const text = (customText ?? replyText).trim();
    if (!text) return;
    setSending(true);
    setFeedback(null);
    try {
      await appendMessage({
        businessId: business.id,
        conversationId: activeConv.id,
        channel: activeConv.channel,
        direction: 'outbound',
        senderName: business.name,
        text,
        unreadCount: 0,
      });
      if (!customText) setReplyText('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Mesazhi nuk u dërgua.',
      });
    } finally {
      setSending(false);
    }
  }

  async function handleSimulateInbound() {
    if (!simName.trim() || !simText.trim()) return;
    const channelEnabled =
      (simChannel === 'facebook' && business.facebookEnabled) ||
      (simChannel === 'instagram' && business.instagramEnabled) ||
      (simChannel === 'whatsapp' && business.whatsappEnabled);

    if (!channelEnabled) {
      setFeedback({
        type: 'err',
        text: `Kanali ${channelMeta(simChannel).label} nuk është aktivizuar në planin tuaj nga Super Admin.`,
      });
      return;
    }

    setSimLoading(true);
    try {
      const created = await createInboundConversationAndMessage({
        businessId: business.id,
        channel: simChannel,
        customerName: simName.trim(),
        customerHandle: simHandle.trim() || simName.trim(),
        text: simText.trim(),
      });
      setSelectedId(created.conversationId);
      setShowSimulateModal(false);
      setSimName('');
      setSimHandle('');
      setSimText('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u krijua mesazhi hyrës.',
      });
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Mesazhet e unifikuara
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Facebook, Instagram dhe WhatsApp · Porositë: {business.ordersUsed}/{business.orderLimit} · AI: {business.aiRequestsUsed}/{business.aiRequestLimit}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSimulateModal(true)}
          disabled={!isSubscriptionActive}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          Simulo mesazh hyrës
        </button>
      </div>

      {!isSubscriptionActive ? (
        <div className="px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#B91C1C] flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Abonimi është {business.subscriptionStatus === 'paused' ? 'pezulluar' : 'skaduar'}. Veprimet janë të kufizuara derisa Super Admin ta riaktivizojë.</span>
        </div>
      ) : null}

      {/* Quick social & order filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'facebook', 'instagram', 'whatsapp'] as const).map((ch) => {
            const active = channelFilter === ch;
            const label = ch === 'all' ? 'Të gjitha' : channelMeta(ch).label;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F6A4A] text-white border-[#0F6A4A]'
                    : 'bg-white text-[#334155] border-[#E4E7EC] hover:bg-[#F8FAFC]'
                }`}
              >
                {ch !== 'all' ? (
                  <ChannelGlyph channel={ch} className={`w-3.5 h-3.5 ${active ? '!text-white' : ''}`} />
                ) : null}
                <span>{label}</span>
                <span className={`font-mono tabular-nums ${active ? 'text-white/85' : 'text-[#64748B]'}`}>
                  {channelCounts[ch]}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            setOrderStateFilter((prev) => (prev === 'withOrders' ? 'all' : 'withOrders'))
          }
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            orderStateFilter === 'withOrders'
              ? 'bg-[#0F172A] text-white border-[#0F172A]'
              : 'bg-white text-[#334155] border-[#E4E7EC] hover:bg-[#F8FAFC]'
          }`}
        >
          <span>Vetëm me porosi</span>
          <span
            className={`font-mono tabular-nums ${
              orderStateFilter === 'withOrders' ? 'text-white/80' : 'text-[#64748B]'
            }`}
          >
            {channelCounts.withOrders}
          </span>
        </button>
      </div>

      {/* Advanced Search Bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-2.5 flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (search) {
                    setSearch('');
                    setDebouncedSearch('');
                  } else if (showAdvancedFilters) {
                    setShowAdvancedFilters(false);
                  } else {
                    e.currentTarget.blur();
                  }
                }
              }}
              placeholder="Kërko sipas emrit të klientit, @handle, telefonit ose përmbajtjes së mesazhit..."
              aria-label="Kërko mesazhe dhe klientë"
              className="w-full pl-9 pr-20 py-2 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F6A4A]/20 focus:border-[#0F6A4A] focus:bg-white transition-colors"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {indexingHistory ? (
                <Loader2 className="w-3.5 h-3.5 text-[#0F6A4A] animate-spin" aria-label="Po kërkon historikun" />
              ) : null}
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Pastro kërkimin"
                  className="p-0.5 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-[#94A3B8] bg-white border border-[#E4E7EC] rounded">
                  /
                </kbd>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Search scope segmented control */}
            <div
              role="group"
              aria-label="Fusha e kërkimit"
              className="inline-flex items-center p-0.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg"
            >
              {(
                [
                  { id: 'all', label: 'Të gjitha' },
                  { id: 'customer', label: 'Klienti' },
                  { id: 'content', label: 'Përmbajtja' },
                ] as const
              ).map((opt) => {
                const active = searchScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSearchScope(opt.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#0F172A] border border-[#E4E7EC]'
                        : 'text-[#64748B] border border-transparent hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAdvancedFilters || activeAdvancedCount > 0
                  ? 'bg-[#ECFDF5]/80 text-[#0F6A4A] border-[#A7F3D0]'
                  : 'bg-white text-[#334155] border-[#E4E7EC] hover:bg-[#F8FAFC]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Filtra</span>
              {activeAdvancedCount > 0 ? (
                <span className="font-mono tabular-nums text-[11px]">({activeAdvancedCount})</span>
              ) : null}
            </button>

            <span className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap px-1">
              {filteredResults.length} biseda
            </span>
          </div>
        </div>

        {showAdvancedFilters ? (
          <div className="px-3 py-3 bg-[#F8FAFC] border-t border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Gjendja e porosisë
              </label>
              <select
                value={orderStateFilter}
                onChange={(e) => setOrderStateFilter(e.target.value as OrderStateFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#0F6A4A]"
              >
                <option value="all">Të gjitha bisedat</option>
                <option value="withOrders">Vetëm me porosi</option>
                <option value="withoutOrders">Pa porosi të regjistruar</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Drejtimi i mesazhit
              </label>
              <select
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value as MessageDirectionFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#0F6A4A]"
              >
                <option value="all">Të gjitha drejtimet</option>
                <option value="inbound">Vetëm nga klienti</option>
                <option value="outbound">Vetëm përgjigjet tona</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Periudha
              </label>
              <select
                value={dateRangeFilter}
                onChange={(e) => setDateRangeFilter(e.target.value as DateRangeFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E4E7EC] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#0F6A4A]"
              >
                <option value="all">Të gjitha kohët</option>
                <option value="today">Sot</option>
                <option value="7d">7 ditët e fundit</option>
                <option value="30d">30 ditët e fundit</option>
              </select>
            </div>

            <div className="flex items-end justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-[#334155] py-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => setUnreadOnly(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-[#CBD5E1] text-[#0F6A4A] focus:ring-[#0F6A4A]/20"
                />
                <span>Vetëm të palexuara</span>
              </label>
              {hasAnyActiveFilter ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Pastro
                </button>
              ) : null}
            </div>
          </div>
        ) : hasAnyActiveFilter ? (
          <div className="px-3 py-1.5 bg-[#F8FAFC] border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
            <p className="truncate">
              {normalizedQuery ? (
                <>
                  Kërkim: <span className="font-medium text-[#0F172A]">&ldquo;{search.trim()}&rdquo;</span>
                  {' · '}
                  {searchScope === 'customer'
                    ? 'Klienti'
                    : searchScope === 'content'
                      ? 'Përmbajtja e mesazhit'
                      : 'Klienti dhe përmbajtja'}
                </>
              ) : (
                'Filtra aktivë'
              )}
              {directionFilter !== 'all'
                ? ` · ${directionFilter === 'inbound' ? 'Nga klienti' : 'Përgjigjet tona'}`
                : ''}
              {dateRangeFilter !== 'all'
                ? ` · ${dateRangeFilter === 'today' ? 'Sot' : dateRangeFilter === '7d' ? '7 ditë' : '30 ditë'}`
                : ''}
              {unreadOnly ? ' · Të palexuara' : ''}
              {orderStateFilter === 'withoutOrders' ? ' · Pa porosi' : ''}
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Pastro filtrat
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden min-h-[620px]">
        {/* Left Pane: Thread list */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E4E7EC] flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-[#E4E7EC] flex items-center justify-between gap-2 bg-[#F8FAFC]/60">
            <span className="text-xs font-medium text-[#475569]">
              Bisedat
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
              {filteredResults.length}/{conversations.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E4E7EC] max-h-[560px]">
            {filteredResults.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-[#0F172A] mb-1">
                  {hasAnyActiveFilter ? 'Nuk u gjetën rezultate' : 'Nuk ka biseda'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {hasAnyActiveFilter
                    ? 'Provoni një fjalë tjetër ose pastroni filtrat aktivë.'
                    : 'Simuloni një mesazh nga WhatsApp, Instagram ose Facebook për të filluar.'}
                </p>
                {hasAnyActiveFilter ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="mt-3 px-3 py-1.5 text-xs font-medium text-[#0F6A4A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Pastro filtrat
                  </button>
                ) : null}
              </div>
            ) : (
              filteredResults.map(({ conv, matchedMessage, matchedMessageCount }) => {
                const selected = activeConv?.id === conv.id;
                const ch = channelMeta(conv.channel);
                const showMatchedSnippet =
                  Boolean(normalizedQuery) &&
                  searchScope !== 'customer' &&
                  matchedMessage !== null &&
                  matchedMessage.text !== conv.lastMessage;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(conv.id);
                      setRightPaneTab('customer');
                    }}
                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                      selected ? 'bg-[#ECFDF5]/60' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ChannelGlyph channel={conv.channel} className="w-3.5 h-3.5" />
                        <span className="text-sm font-medium text-[#0F172A] truncate">
                          {searchScope !== 'content'
                            ? highlightMatch(conv.customerName, search)
                            : conv.customerName}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                        {formatShortTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] truncate">
                      {showMatchedSnippet && matchedMessage ? (
                        <>
                          <span className="text-[#0F6A4A] font-medium">
                            {matchedMessage.direction === 'outbound' ? 'Ju: ' : 'Klienti: '}
                          </span>
                          {highlightMatch(matchedMessage.text, search)}
                        </>
                      ) : searchScope !== 'customer' ? (
                        highlightMatch(conv.lastMessage, search)
                      ) : (
                        conv.lastMessage
                      )}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1">
                      {ch.label}
                      {conv.hasDetectedOrder ? ' · Porosi e regjistruar' : ''}
                      {conv.unreadCount > 0 ? ` · ${conv.unreadCount} e palexuar` : ''}
                      {normalizedQuery && searchScope !== 'customer' && matchedMessageCount > 0
                        ? ` · ${matchedMessageCount} përputhje`
                        : ''}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center Pane: Conversation */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#E4E7EC] flex flex-col">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-[#0F172A] mb-1">Zgjidhni një bisedë</p>
              <p className="text-xs text-[#64748B]">
                Mesazhet e klientëve nga të tre kanalet shfaqen këtu.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ChannelGlyph channel={activeConv.channel} className="w-4 h-4" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {activeConv.customerName}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {channelMeta(activeConv.channel).label} · {activeConv.customerHandle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void runOrderDetection(activeConv, messages)}
                  disabled={detecting || messages.length === 0 || !isSubscriptionActive}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5 shrink-0" />
                  {detecting ? 'Po analizon...' : 'Zbulo porosinë'}
                </button>
              </div>

              {normalizedQuery && searchScope !== 'customer' ? (
                <div className="px-4 py-2 bg-[#ECFDF5]/50 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#334155]">
                    <span className="font-mono tabular-nums font-medium text-[#0F6A4A]">
                      {activeThreadMatchCount}
                    </span>{' '}
                    {activeThreadMatchCount === 1 ? 'mesazh përputhet' : 'mesazhe përputhen'} me &ldquo;{search.trim()}&rdquo;
                  </span>
                  {activeThreadMatchCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setMatchOnlyInThread((v) => !v)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                        matchOnlyInThread
                          ? 'bg-[#0F6A4A] text-white border-[#0F6A4A]'
                          : 'bg-white text-[#334155] border-[#E4E7EC] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {matchOnlyInThread ? 'Shfaq të gjitha' : 'Vetëm përputhjet'}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] max-h-[460px]">
                {displayedMessages.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#64748B]">
                    Nuk ka mesazhe që përputhen me filtrat aktivë në këtë bisedë.
                  </div>
                ) : (
                  displayedMessages.map((msg) => {
                    const outbound = msg.direction === 'outbound';
                    const shouldHighlight = Boolean(normalizedQuery) && searchScope !== 'customer';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${outbound ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            outbound
                              ? 'bg-[#0F6A4A] text-white'
                              : 'bg-white border border-[#E4E7EC] text-[#0F172A]'
                          }`}
                        >
                          <p>
                            {shouldHighlight
                              ? highlightMatch(msg.text, search, outbound)
                              : msg.text}
                          </p>
                        </div>
                        <span className="text-[11px] text-[#64748B] mt-1 font-mono tabular-nums px-1">
                          {msg.senderName} · {formatShortTime(msg.createdAt)}
                          {msg.aiAnalyzed && !outbound ? ' · Analizuar' : ''}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-[#E4E7EC] bg-white">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendReply();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={!isSubscriptionActive || sending}
                    placeholder="Shkruaj përgjigjen për klientin..."
                    className="flex-1 px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F6A4A]/20 focus:border-[#0F6A4A]"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || sending || !isSubscriptionActive}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    Dërgo
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right Pane: Customer Details & Order History / Ollama AI Inspector */}
        <div className="lg:col-span-4 flex flex-col bg-white min-w-0">
          <div className="grid grid-cols-2 border-b border-[#E4E7EC] shrink-0">
            <button
              type="button"
              onClick={() => setRightPaneTab('customer')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                rightPaneTab === 'customer'
                  ? 'border-[#0F6A4A] text-[#0F6A4A] bg-[#ECFDF5]/35'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Klienti</span>
              {activeConv ? (
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  ({customerOrders.length})
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setRightPaneTab('ai')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                rightPaneTab === 'ai'
                  ? 'border-[#0F6A4A] text-[#0F6A4A] bg-[#ECFDF5]/35'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              <span>Asistenti AI</span>
            </button>
          </div>

          {rightPaneTab === 'customer' ? (
            !activeConv ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <User className="w-6 h-6 text-[#94A3B8] mb-2" />
                <p className="text-sm font-medium text-[#0F172A] mb-1">Asnjë klient i zgjedhur</p>
                <p className="text-xs text-[#64748B] max-w-[26ch]">
                  Klikoni një bisedë në të majtë për të parë detajet e klientit dhe historikun e porosive.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[560px]">
                {/* Customer Identity */}
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F6A4A] font-display text-sm font-semibold flex items-center justify-center shrink-0">
                    {getInitials(activeConv.customerName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-sm font-semibold text-[#0F172A] truncate">
                      {activeConv.customerName}
                    </h2>
                    <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5 truncate">
                      <ChannelGlyph channel={activeConv.channel} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {channelMeta(activeConv.channel).label} · {activeConv.customerHandle}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1">
                      Statusi: <span className="text-[#0F172A] font-medium">{conversationStatusLabel(activeConv.status)}</span>
                      {activeConv.createdAt ? ` · Kontakt: ${formatDateTime(activeConv.createdAt)}` : ''}
                    </p>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="border-t border-[#E4E7EC] pt-3 space-y-2">
                  <p className="text-[11px] font-medium text-[#64748B] uppercase tracking-wider">
                    Të dhënat e kontaktit
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[#334155] min-w-0">
                      <Phone className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                      <span className="font-mono tabular-nums truncate">
                        {customerProfile.phone || 'Nuk është regjistruar'}
                      </span>
                    </div>
                    {customerProfile.phone ? (
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(customerProfile.phone)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedPhone ? (
                          <>
                            <Check className="w-3 h-3" />
                            U kopjua
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Kopjo
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex items-start gap-2 text-xs text-[#334155]">
                    <MapPin className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {customerProfile.city || customerProfile.address
                        ? [customerProfile.address, customerProfile.city].filter(Boolean).join(', ')
                        : 'Adresa e dërgesës nuk është regjistruar ende'}
                    </span>
                  </div>
                  {customerProfile.channels.length > 1 ? (
                    <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-[#64748B]">
                      <span>Kanalet:</span>
                      {customerProfile.channels.map((ch) => (
                        <span key={ch} className="inline-flex items-center gap-1 text-[#334155]">
                          <ChannelGlyph channel={ch} className="w-3 h-3" />
                          {channelMeta(ch).label}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* 3-col compact customer stats */}
                <div className="grid grid-cols-3 border border-[#E4E7EC] rounded-lg divide-x divide-[#E4E7EC] bg-[#F8FAFC]">
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                      {customerProfile.totalOrders}
                    </p>
                    <p className="text-[11px] text-[#64748B]">Porosi</p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A] truncate">
                      {formatMoney(customerProfile.totalSpent, 'EUR')}
                    </p>
                    <p className="text-[11px] text-[#64748B]">Totali</p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                      {messages.length}
                    </p>
                    <p className="text-[11px] text-[#64748B]">Mesazhe</p>
                  </div>
                </div>

                {/* Order History */}
                <div className="border-t border-[#E4E7EC] pt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-[#64748B] uppercase tracking-wider">
                      Historiku i porosive
                    </p>
                    {onOpenOrders && customerOrders.length > 0 ? (
                      <button
                        type="button"
                        onClick={onOpenOrders}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0F6A4A] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Të gjitha
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    ) : null}
                  </div>

                  {customerOrders.length === 0 ? (
                    <div className="border border-dashed border-[#E4E7EC] rounded-lg px-4 py-6 text-center">
                      <ShoppingBag className="w-5 h-5 text-[#94A3B8] mx-auto mb-2" />
                      <p className="text-xs font-medium text-[#0F172A] mb-1">
                        Ende nuk ka porosi për këtë klient
                      </p>
                      <p className="text-[11px] text-[#64748B] mb-3">
                        Analizoni bisedën me AI për të zbuluar dhe regjistruar porosinë.
                      </p>
                      <button
                        type="button"
                        onClick={() => void runOrderDetection(activeConv, messages)}
                        disabled={detecting || messages.length === 0 || !isSubscriptionActive}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Cpu className="w-3.5 h-3.5 shrink-0" />
                        Zbulo porosinë me AI
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg overflow-hidden">
                      {customerOrders.map((ord) => {
                        const st = orderStatusLabel(ord.status);
                        const ch = channelMeta(ord.channel);
                        const isExpanded = expandedOrderId === ord.id;
                        const firstItem = ord.items[0];
                        const extraItemsCount = Math.max(0, ord.items.length - 1);
                        return (
                          <div key={ord.id} className="bg-white">
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                              className="w-full text-left px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium text-[#0F172A] truncate">
                                    {firstItem ? `${firstItem.quantity}× ${firstItem.product}` : 'Porosi'}
                                    {extraItemsCount > 0 ? ` +${extraItemsCount}` : ''}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] flex items-center gap-1 mt-0.5 truncate">
                                    <ChannelGlyph channel={ord.channel} className="w-3 h-3 shrink-0" />
                                    <span className="truncate">
                                      {ch.label} · {formatDateTime(ord.createdAt)}
                                    </span>
                                  </p>
                                </div>
                                <div className="text-right shrink-0 flex items-start gap-1.5">
                                  <div>
                                    <p className="text-xs font-mono tabular-nums font-semibold text-[#0F172A]">
                                      {formatMoney(ord.totalAmount, ord.currency)}
                                    </p>
                                    <p className={`text-[11px] ${st.textClass}`}>{st.label}</p>
                                  </div>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-[#94A3B8] mt-0.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-[#94A3B8] mt-0.5" />
                                  )}
                                </div>
                              </div>
                            </button>

                            {isExpanded ? (
                              <div className="px-3 pb-3 pt-2 bg-[#F8FAFC] border-t border-[#E4E7EC] space-y-2 text-[11px] text-[#475569]">
                                <div className="space-y-1">
                                  {ord.items.map((it, idx) => (
                                    <div key={`${ord.id}-it-${idx}`} className="flex items-center justify-between gap-2">
                                      <span className="text-[#0F172A] truncate">
                                        {it.quantity}× {it.product}
                                        {it.variant ? ` (${it.variant})` : ''}
                                      </span>
                                      <span className="font-mono tabular-nums shrink-0">
                                        {formatMoney(it.quantity * it.unitPrice, ord.currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                {(ord.address || ord.city || ord.customerPhone) ? (
                                  <div className="pt-1.5 border-t border-[#E4E7EC] space-y-0.5">
                                    {ord.customerPhone ? (
                                      <p className="font-mono tabular-nums">Tel: {ord.customerPhone}</p>
                                    ) : null}
                                    {(ord.address || ord.city) ? (
                                      <p>
                                        Adresa: {[ord.address, ord.city].filter(Boolean).join(', ')}
                                      </p>
                                    ) : null}
                                  </div>
                                ) : null}
                                <p className="pt-1.5 border-t border-[#E4E7EC] text-[#64748B]">
                                  Zbuluar me AI ·{' '}
                                  <span className="font-mono tabular-nums">{ord.aiConfidence}%</span> siguri
                                </p>
                                {ord.notes ? (
                                  <p className="text-[#64748B] italic">{ord.notes}</p>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="flex-1 flex flex-col p-4 overflow-y-auto max-h-[560px]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E7EC] mb-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                    Zbulimi i porosisë (AI)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Analizë automatike e mesazheve
                  </p>
                </div>
              </div>

              {feedback ? (
                <div
                  className={`mb-3 px-3 py-2.5 rounded-lg text-xs border ${
                    feedback.type === 'ok'
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  }`}
                >
                  <p>{feedback.text}</p>
                  {feedback.type === 'ok' && feedback.text.includes('u regjistrua') ? (
                    <button
                      type="button"
                      onClick={() => setRightPaneTab('customer')}
                      className="mt-1.5 font-medium text-[#0F6A4A] hover:underline cursor-pointer"
                    >
                      Shiko te historiku i klientit →
                    </button>
                  ) : null}
                </div>
              ) : null}

          {!detection ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 border border-dashed border-[#E4E7EC] rounded-lg">
              <Cpu className="w-6 h-6 text-[#64748B] mb-2" />
              <p className="text-sm font-medium text-[#0F172A] mb-1">Gati për analizë</p>
              <p className="text-xs text-[#64748B] max-w-[26ch]">
                Klikoni &ldquo;Zbulo porosinë&rdquo; për të nxjerrë produktin, sasinë, telefonin dhe qytetin nga biseda.
              </p>
            </div>
          ) : (
            <div className="space-y-3 flex-1 overflow-y-auto">
              <div className="text-xs text-[#475569] pb-2 border-b border-[#E4E7EC] space-y-1">
                <p>
                  <span className="font-medium text-[#0F172A]">
                    {detection.isOrder ? 'Porosi e zbuluar' : 'Nuk u zbulua porosi'}
                  </span>
                  {' · '}
                  <span className="font-mono tabular-nums">{detection.confidence}%</span> siguri
                  {' · '}
                  <span className="font-mono tabular-nums">{detection.tokensUsed}</span> tokenë
                </p>
                <p className="text-[#64748B]">
                  Analizë AI ·{' '}
                  <span className="font-mono tabular-nums">{detection.latencyMs}ms</span>
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs text-[#475569] mb-1">Produkti</label>
                  <input
                    type="text"
                    value={editProduct}
                    onChange={(e) => setEditProduct(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Sasia</label>
                    <input
                      type="number"
                      min={1}
                      value={editQty}
                      onChange={(e) => setEditQty(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Çmimi</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={editUnitPrice}
                      onChange={(e) => setEditUnitPrice(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Monedha</label>
                    <select
                      value={editCurrency}
                      onChange={(e) => setEditCurrency(e.target.value as CurrencyCode)}
                      className="w-full px-2 py-1.5 text-sm border border-[#E4E7EC] rounded-lg bg-white focus:outline-none focus:border-[#0F6A4A]"
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="ALL">ALL (Lekë)</option>
                      <option value="MKD">MKD (Denarë)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Telefoni</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+383 / +355"
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Qyteti</label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="Prishtinë / Tiranë"
                      className="w-full px-3 py-1.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#475569] mb-1">Adresa</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#E4E7EC] flex items-center justify-between text-sm">
                <span className="text-[#475569]">Totali</span>
                <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatMoney(Math.max(1, editQty) * Math.max(0, editUnitPrice), editCurrency)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleConfirmOrder()}
                disabled={confirmingOrder || orderLimitReached || !isSubscriptionActive}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {orderLimitReached
                  ? 'Limiti i porosive u arrit'
                  : confirmingOrder
                    ? 'Po ruhet...'
                    : 'Konfirmo dhe ruaj porosinë'}
              </button>

              {detection.suggestedReply ? (
                <div className="pt-3 border-t border-[#E4E7EC]">
                  <p className="text-xs text-[#64748B] mb-1.5">Përgjigje e sugjeruar</p>
                  <p className="text-xs text-[#334155] leading-relaxed bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg p-2.5 mb-2">
                    {detection.suggestedReply}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSendReply(detection.suggestedReply)}
                    disabled={sending || !isSubscriptionActive}
                    className="w-full py-1.5 px-3 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    Dërgo këtë përgjigje klientit
                  </button>
                </div>
              ) : null}
            </div>
          )}
            </div>
          )}
        </div>
      </div>

      {/* Simulate Inbound Modal */}
      {showSimulateModal ? (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Simulo mesazh hyrës
              </h2>
              <button
                type="button"
                onClick={() => setShowSimulateModal(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label="Mbyll"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              {SAMPLE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setSimChannel(p.channel);
                    setSimName(p.name);
                    setSimHandle(p.handle);
                    setSimText(p.text);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded-md hover:bg-[#E2E8F0] transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#475569] mb-1">Kanali</label>
                <select
                  value={simChannel}
                  onChange={(e) => setSimChannel(e.target.value as ChannelType)}
                  className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg bg-white"
                >
                  <option value="whatsapp">WhatsApp Business</option>
                  <option value="instagram">Instagram DM</option>
                  <option value="facebook">Facebook Messenger</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#475569] mb-1">Emri i klientit</label>
                  <input
                    type="text"
                    value={simName}
                    onChange={(e) => setSimName(e.target.value)}
                    placeholder="p.sh. Arta Krasniqi"
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#475569] mb-1">Numri / @handle</label>
                  <input
                    type="text"
                    value={simHandle}
                    onChange={(e) => setSimHandle(e.target.value)}
                    placeholder="+383 44 ..."
                    className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#475569] mb-1">Mesazhi i klientit</label>
                <textarea
                  rows={4}
                  value={simText}
                  onChange={(e) => setSimText(e.target.value)}
                  placeholder="Shkruani një mesazh porosie në shqip ose anglisht..."
                  className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg resize-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSimulateModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
              >
                Anulo
              </button>
              <button
                type="button"
                onClick={() => void handleSimulateInbound()}
                disabled={simLoading || !simName.trim() || !simText.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 cursor-pointer"
              >
                {simLoading ? 'Po dërgohet...' : 'Prano mesazhin'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
