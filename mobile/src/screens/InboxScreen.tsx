import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChannelInline, channelMeta, orderStatusMeta } from '../components/ChannelTag';
import {
  createOrderFromConversation,
  detectOrderWithOllama,
  formatDateTime,
  formatMoney,
  formatShortTime,
  logAiUsage,
  markConversationRead,
  normalizeText,
  sendReplyMessage,
  subscribeMessages,
} from '../services/firestoreService';
import { COLORS } from '../theme';
import {
  type BusinessRecord,
  type ChannelType,
  type ConversationRecord,
  type CurrencyCode,
  type MessageRecord,
  type OrderDetectionResult,
  type OrderRecord,
} from '../types';

type SearchScope = 'all' | 'customer' | 'content';

interface InboxScreenProps {
  business: BusinessRecord;
  conversations: ConversationRecord[];
  orders: OrderRecord[];
  initialConversationId?: string | null;
  onClearInitialConversation?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function phoneSuffix(value?: string): string {
  const digits = (value || '').replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-7) : '';
}

export function InboxScreen({
  business,
  conversations,
  orders,
  initialConversationId,
  onClearInitialConversation,
}: InboxScreenProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | ChannelType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [onlyOrdered, setOnlyOrdered] = useState(false);

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const [detecting, setDetecting] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [detectionResult, setDetectionResult] = useState<OrderDetectionResult | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const [draftCustomerName, setDraftCustomerName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftProduct, setDraftProduct] = useState('');
  const [draftQty, setDraftQty] = useState('1');
  const [draftUnitPrice, setDraftUnitPrice] = useState('0');
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode>('EUR');
  const [draftNotes, setDraftNotes] = useState('');

  const listRef = useRef<FlatList<MessageRecord>>(null);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedConversationId(initialConversationId);
      onClearInitialConversation?.();
    }
  }, [initialConversationId, onClearInitialConversation]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) || null,
    [conversations, selectedConversationId],
  );

  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }
    setMessagesLoading(true);
    setErrorMsg('');
    const unsub = subscribeMessages(
      business.id,
      selectedConversation.id,
      (items) => {
        setMessages(items);
        setMessagesLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setMessagesLoading(false);
      },
    );
    if (selectedConversation.unreadCount > 0) {
      markConversationRead(business.id, selectedConversation.id).catch(() => {});
    }
    return () => unsub();
  }, [business.id, selectedConversation?.id]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
    }
  }, [messages.length]);

  const filteredConversations = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    return conversations.filter((conv) => {
      if (channelFilter !== 'all' && conv.channel !== channelFilter) return false;
      if (onlyOrdered && !conv.hasDetectedOrder && conv.status !== 'ordered') return false;
      if (!q) return true;
      const inCustomer =
        normalizeText(conv.customerName).includes(q) ||
        normalizeText(conv.customerHandle).includes(q);
      const inContent = normalizeText(conv.lastMessage).includes(q);
      if (searchScope === 'customer') return inCustomer;
      if (searchScope === 'content') return inContent;
      return inCustomer || inContent;
    });
  }, [conversations, channelFilter, onlyOrdered, searchQuery, searchScope]);

  const customerOrders = useMemo(() => {
    if (!selectedConversation) return [];
    const targetName = normalizeText(selectedConversation.customerName);
    const handleDigits = phoneSuffix(selectedConversation.customerHandle);
    return orders.filter((ord) => {
      if (ord.conversationId === selectedConversation.id) return true;
      if (normalizeText(ord.customerName) === targetName) return true;
      const ordDigits = phoneSuffix(ord.customerPhone);
      if (handleDigits && ordDigits && handleDigits === ordDigits) return true;
      return false;
    });
  }, [orders, selectedConversation]);

  const customerTotalSpent = useMemo(
    () =>
      customerOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [customerOrders],
  );

  const latestCustomerOrder = customerOrders[0] || null;
  const displayPhone =
    latestCustomerOrder?.customerPhone ||
    (selectedConversation && /\d{7,}/.test(selectedConversation.customerHandle)
      ? selectedConversation.customerHandle
      : '');

  const handleSendReply = async () => {
    const text = replyText.trim();
    if (!text || !selectedConversation || sendingReply) return;
    setSendingReply(true);
    setErrorMsg('');
    try {
      await sendReplyMessage({
        businessId: business.id,
        conversationId: selectedConversation.id,
        channel: selectedConversation.channel,
        senderName: business.name,
        text,
      });
      setReplyText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Mesazhi nuk u dërgua.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDetectOrder = async () => {
    if (!selectedConversation || detecting) return;
    if (business.subscriptionStatus === 'paused' || business.subscriptionStatus === 'expired') {
      setErrorMsg('Abonimi juaj është i pezulluar ose i skaduar. Kontaktoni administratorin.');
      return;
    }
    if (business.aiRequestsUsed >= business.aiRequestLimit) {
      setErrorMsg('Keni arritur limitin mujor të kërkesave AI.');
      return;
    }
    if (business.aiTokensUsed >= business.aiTokenLimit) {
      setErrorMsg('Keni arritur limitin mujor të tokenëve AI.');
      return;
    }

    const inboundMessages = messages.filter((m) => m.direction === 'inbound');
    const latestText =
      inboundMessages[inboundMessages.length - 1]?.text || selectedConversation.lastMessage;
    if (!latestText.trim()) {
      setErrorMsg('Nuk ka tekst mesazhi për analizë.');
      return;
    }

    setDetecting(true);
    setErrorMsg('');
    try {
      const result = await detectOrderWithOllama({
        text: latestText,
        channel: selectedConversation.channel,
        customerName: selectedConversation.customerName,
        conversationHistory: messages.map((m) => ({
          direction: m.direction,
          text: m.text,
        })),
      });

      await logAiUsage({
        business,
        conversationId: selectedConversation.id,
        channel: selectedConversation.channel,
        result,
        snippet: latestText,
      });

      setDetectionResult(result);
      const firstItem = result.items[0];
      setDraftCustomerName(result.customerName || selectedConversation.customerName);
      setDraftPhone(result.customerPhone || displayPhone);
      setDraftCity(result.city || '');
      setDraftAddress(result.address || '');
      setDraftProduct(firstItem?.product || 'Produkt nga biseda');
      setDraftQty(String(firstItem?.quantity || 1));
      setDraftUnitPrice(String(firstItem?.unitPrice || result.totalAmount || 0));
      setDraftCurrency(result.currency || 'EUR');
      setDraftNotes(result.notes || '');
      setAiModalOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analiza AI dështoi.');
    } finally {
      setDetecting(false);
    }
  };

  const draftQtyNum = Math.max(1, parseInt(draftQty, 10) || 1);
  const draftPriceNum = Math.max(0, parseFloat(draftUnitPrice.replace(',', '.')) || 0);
  const draftTotal = draftQtyNum * draftPriceNum;

  const handleConfirmOrder = async () => {
    if (!selectedConversation || savingOrder) return;
    if (business.ordersUsed >= business.orderLimit) {
      setErrorMsg('Keni arritur limitin mujor të porosive për planin tuaj.');
      return;
    }
    if (!draftProduct.trim()) {
      setErrorMsg('Shkruani emrin e produktit.');
      return;
    }

    setSavingOrder(true);
    setErrorMsg('');
    try {
      await createOrderFromConversation({
        business,
        conversationId: selectedConversation.id,
        channel: selectedConversation.channel,
        customerName: draftCustomerName.trim() || selectedConversation.customerName,
        customerPhone: draftPhone.trim(),
        city: draftCity.trim(),
        address: draftAddress.trim(),
        items: [
          {
            product: draftProduct.trim(),
            quantity: draftQtyNum,
            unitPrice: draftPriceNum,
          },
        ],
        totalAmount: draftTotal,
        currency: draftCurrency,
        aiConfidence: detectionResult?.confidence || 80,
        aiSource: detectionResult?.source || 'ollama',
        notes: draftNotes.trim(),
      });
      setAiModalOpen(false);
      setDetectionResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ruajtja e porosisë dështoi.');
    } finally {
      setSavingOrder(false);
    }
  };

  if (selectedConversation) {
    const ch = channelMeta(selectedConversation.channel);
    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View style={styles.threadHeader}>
          <Pressable
            onPress={() => setSelectedConversationId(null)}
            style={styles.iconBtn}
            accessibilityLabel="Kthehu te bisedat"
          >
            <Ionicons name="chevron-back" size={22} color={COLORS.text} />
          </Pressable>

          <View style={styles.threadHeaderInfo}>
            <Text style={styles.threadName} numberOfLines={1}>
              {selectedConversation.customerName}
            </Text>
            <View style={styles.threadChannelRow}>
              <Ionicons name={ch.icon} size={13} color={ch.color} />
              <Text style={styles.threadHandle} numberOfLines={1}>
                {ch.label} · {selectedConversation.customerHandle}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => setCustomerModalOpen(true)}
            style={styles.iconBtn}
            accessibilityLabel="Detajet e klientit"
          >
            <Ionicons name="person-outline" size={20} color={COLORS.text} />
          </Pressable>
        </View>

        <View style={styles.threadActionBar}>
          <Pressable
            onPress={handleDetectOrder}
            disabled={detecting}
            style={[styles.aiBtn, detecting && styles.btnDisabled]}
          >
            {detecting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sparkles-outline" size={16} color="#FFFFFF" />
            )}
            <Text style={styles.aiBtnText}>
              {detecting ? 'Duke analizuar...' : 'Zbulo porosinë me AI'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCustomerModalOpen(true)}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>
              Klienti ({customerOrders.length})
            </Text>
          </Pressable>
        </View>

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{errorMsg}</Text>
            <Pressable onPress={() => setErrorMsg('')}>
              <Ionicons name="close" size={16} color={COLORS.danger} />
            </Pressable>
          </View>
        ) : null}

        {messagesLoading ? (
          <View style={styles.centerFill}>
            <ActivityIndicator color={COLORS.accent} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Nuk ka mesazhe në këtë bisedë ende.</Text>
            }
            renderItem={({ item }) => {
              const outbound = item.direction === 'outbound';
              return (
                <View style={[styles.bubbleWrap, outbound ? styles.bubbleRight : styles.bubbleLeft]}>
                  <View style={[styles.bubble, outbound ? styles.bubbleOutbound : styles.bubbleInbound]}>
                    <Text style={[styles.bubbleText, outbound && styles.bubbleTextOut]}>
                      {item.text}
                    </Text>
                    <Text style={[styles.bubbleTime, outbound && styles.bubbleTimeOut]}>
                      {formatShortTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={styles.replyBar}>
          <TextInput
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Shkruani përgjigjen..."
            placeholderTextColor={COLORS.placeholder}
            style={styles.replyInput}
            multiline
            maxLength={2000}
          />
          <Pressable
            onPress={handleSendReply}
            disabled={!replyText.trim() || sendingReply}
            style={[
              styles.sendBtn,
              (!replyText.trim() || sendingReply) && styles.btnDisabled,
            ]}
          >
            {sendingReply ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>

        <Modal
          visible={customerModalOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setCustomerModalOpen(false)}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detajet e klientit</Text>
              <Pressable onPress={() => setCustomerModalOpen(false)} style={styles.iconBtn}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.customerCard}>
                <View style={styles.avatarLg}>
                  <Text style={styles.avatarLgText}>
                    {getInitials(selectedConversation.customerName)}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.customerNameLg}>{selectedConversation.customerName}</Text>
                  <ChannelInline channel={selectedConversation.channel} />
                  <Text style={styles.customerSub}>{selectedConversation.customerHandle}</Text>
                </View>
              </View>

              <View style={styles.metricRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Porosi</Text>
                  <Text style={styles.metricValue}>{customerOrders.length}</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Totali</Text>
                  <Text style={styles.metricValue}>{formatMoney(customerTotalSpent, 'EUR')}</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Mesazhe</Text>
                  <Text style={styles.metricValue}>{messages.length}</Text>
                </View>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Kontakti</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Telefoni</Text>
                  <Text style={styles.infoValue}>{displayPhone || 'Pa numër'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Qyteti</Text>
                  <Text style={styles.infoValue}>{latestCustomerOrder?.city || 'Pa qytet'}</Text>
                </View>
                <View style={[styles.infoRow, styles.noBorder]}>
                  <Text style={styles.infoLabel}>Adresa</Text>
                  <Text style={styles.infoValue}>
                    {latestCustomerOrder?.address || 'Pa adresë'}
                  </Text>
                </View>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Historiku i porosive</Text>
                {customerOrders.length === 0 ? (
                  <Text style={styles.emptyInline}>
                    Ky klient nuk ka porosi të regjistruara ende.
                  </Text>
                ) : (
                  customerOrders.map((ord, idx) => {
                    const st = orderStatusMeta(ord.status);
                    const expanded = expandedOrderId === ord.id;
                    return (
                      <Pressable
                        key={ord.id}
                        onPress={() => setExpandedOrderId(expanded ? null : ord.id)}
                        style={[
                          styles.historyRow,
                          idx === customerOrders.length - 1 && styles.noBorder,
                        ]}
                      >
                        <View style={styles.historyTop}>
                          <View style={styles.flex}>
                            <Text style={styles.historyTitle}>
                              {formatMoney(ord.totalAmount, ord.currency)}
                            </Text>
                            <Text style={styles.historyDate}>
                              {formatDateTime(ord.createdAt)} · {ord.items.length} artikuj
                            </Text>
                          </View>
                          <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                        </View>
                        {expanded ? (
                          <View style={styles.historyDetails}>
                            {ord.items.map((it, i) => (
                              <Text key={i} style={styles.historyItem}>
                                • {it.quantity}× {it.product} ({formatMoney(it.unitPrice, ord.currency)})
                              </Text>
                            ))}
                            <Text style={styles.historyMeta}>
                              Zbuluar me AI · Besueshmëria {ord.aiConfidence}%
                            </Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })
                )}
              </View>
            </ScrollView>
          </View>
        </Modal>

        <Modal
          visible={aiModalOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setAiModalOpen(false)}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Porosi e zbuluar me AI</Text>
              <Pressable onPress={() => setAiModalOpen(false)} style={styles.iconBtn}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
              {detectionResult ? (
                <View style={styles.aiSummaryBox}>
                  <Text style={styles.aiSummaryTitle}>
                    {detectionResult.isOrder
                      ? `Porosi e identifikuar (${detectionResult.confidence}%)`
                      : `Sinjal i ulët porosie (${detectionResult.confidence}%)`}
                  </Text>
                  <Text style={styles.aiSummaryMeta}>
                    Analizë AI · {detectionResult.latencyMs} ms · {detectionResult.tokensUsed} tokenë
                  </Text>
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>Emri i klientit</Text>
              <TextInput
                value={draftCustomerName}
                onChangeText={setDraftCustomerName}
                style={styles.input}
                placeholder="Emri i klientit"
                placeholderTextColor={COLORS.placeholder}
              />

              <Text style={styles.fieldLabel}>Telefoni</Text>
              <TextInput
                value={draftPhone}
                onChangeText={setDraftPhone}
                style={styles.input}
                keyboardType="phone-pad"
                placeholder="+355 / +383 ..."
                placeholderTextColor={COLORS.placeholder}
              />

              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Text style={styles.fieldLabel}>Qyteti</Text>
                  <TextInput
                    value={draftCity}
                    onChangeText={setDraftCity}
                    style={styles.input}
                    placeholder="Tiranë / Prishtinë"
                    placeholderTextColor={COLORS.placeholder}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.fieldLabel}>Monedha</Text>
                  <View style={styles.currencyRow}>
                    {(['ALL', 'EUR', 'MKD'] as CurrencyCode[]).map((cur) => (
                      <Pressable
                        key={cur}
                        onPress={() => setDraftCurrency(cur)}
                        style={[
                          styles.currencyBtn,
                          draftCurrency === cur && styles.currencyBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.currencyText,
                            draftCurrency === cur && styles.currencyTextActive,
                          ]}
                        >
                          {cur}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Adresa</Text>
              <TextInput
                value={draftAddress}
                onChangeText={setDraftAddress}
                style={styles.input}
                placeholder="Rruga, lagjja..."
                placeholderTextColor={COLORS.placeholder}
              />

              <Text style={styles.fieldLabel}>Produkti</Text>
              <TextInput
                value={draftProduct}
                onChangeText={setDraftProduct}
                style={styles.input}
                placeholder="Emri i produktit"
                placeholderTextColor={COLORS.placeholder}
              />

              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Text style={styles.fieldLabel}>Sasia</Text>
                  <TextInput
                    value={draftQty}
                    onChangeText={setDraftQty}
                    style={styles.input}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.fieldLabel}>Çmimi për njësi</Text>
                  <TextInput
                    value={draftUnitPrice}
                    onChangeText={setDraftUnitPrice}
                    style={styles.input}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Shënime</Text>
              <TextInput
                value={draftNotes}
                onChangeText={setDraftNotes}
                style={[styles.input, styles.textArea]}
                multiline
                placeholder="Detaje shtesë për dërgesën"
                placeholderTextColor={COLORS.placeholder}
              />

              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>Totali i porosisë</Text>
                <Text style={styles.totalValue}>{formatMoney(draftTotal, draftCurrency)}</Text>
              </View>

              <Pressable
                onPress={handleConfirmOrder}
                disabled={savingOrder}
                style={[styles.primaryModalBtn, savingOrder && styles.btnDisabled]}
              >
                {savingOrder ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryModalBtnText}>Konfirmo dhe ruaj porosinë</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={styles.searchSection}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Kërko sipas klientit ose mesazhit..."
            placeholderTextColor={COLORS.placeholder}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.scopeRow}>
          {(
            [
              { key: 'all', label: 'Të gjitha' },
              { key: 'customer', label: 'Klienti' },
              { key: 'content', label: 'Përmbajtja' },
            ] as const
          ).map((scope) => (
            <Pressable
              key={scope.key}
              onPress={() => setSearchScope(scope.key)}
              style={[
                styles.scopeBtn,
                searchScope === scope.key && styles.scopeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.scopeText,
                  searchScope === scope.key && styles.scopeTextActive,
                ]}
              >
                {scope.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setOnlyOrdered((prev) => !prev)}
            style={[styles.scopeBtn, onlyOrdered && styles.scopeBtnActive]}
          >
            <Text style={[styles.scopeText, onlyOrdered && styles.scopeTextActive]}>
              Me porosi
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.channelFilterRow}
        >
          {(
            [
              { key: 'all', label: 'Të gjitha' },
              { key: 'facebook', label: 'Facebook' },
              { key: 'instagram', label: 'Instagram' },
              { key: 'whatsapp', label: 'WhatsApp' },
            ] as const
          ).map((item) => {
            const active = channelFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setChannelFilter(item.key)}
                style={[styles.filterTab, active && styles.filterTabActive]}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="chatbubbles-outline" size={32} color={COLORS.placeholder} />
            <Text style={styles.emptyText}>Nuk u gjetën biseda me këto filtra.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const ch = channelMeta(item.channel);
          return (
            <Pressable
              onPress={() => setSelectedConversationId(item.id)}
              style={({ pressed }) => [styles.convRow, pressed && styles.convRowPressed]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(item.customerName)}</Text>
                <View style={styles.channelBadgeDot}>
                  <Ionicons name={ch.icon} size={11} color={ch.color} />
                </View>
              </View>

              <View style={styles.flex}>
                <View style={styles.convTopRow}>
                  <Text style={styles.convName} numberOfLines={1}>
                    {item.customerName}
                  </Text>
                  <Text style={styles.convTime}>{formatShortTime(item.lastMessageAt)}</Text>
                </View>

                <View style={styles.convBottomRow}>
                  <Text
                    style={[
                      styles.convPreview,
                      item.unreadCount > 0 && styles.convPreviewUnread,
                    ]}
                    numberOfLines={1}
                  >
                    {item.lastMessage || 'Bisedë e re'}
                  </Text>

                  <View style={styles.convIndicators}>
                    {item.hasDetectedOrder || item.status === 'ordered' ? (
                      <Ionicons name="bag-check-outline" size={15} color={COLORS.accent} />
                    ) : null}
                    {item.unreadCount > 0 ? (
                      <View style={styles.unreadBox}>
                        <Text style={styles.unreadText}>{item.unreadCount}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchSection: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 0,
  },
  scopeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  scopeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  scopeBtnActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  scopeText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  scopeTextActive: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  channelFilterRow: {
    flexDirection: 'row',
    gap: 16,
    paddingTop: 2,
  },
  filterTab: {
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterTabActive: {
    borderBottomColor: COLORS.accent,
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  filterTabTextActive: {
    color: COLORS.text,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  convRowPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  channelBadgeDot: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  convName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  convTime: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  convBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  convPreview: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  convPreviewUnread: {
    color: COLORS.text,
    fontWeight: '600',
  },
  convIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadBox: {
    minWidth: 20,
    height: 20,
    borderRadius: 5,
    paddingHorizontal: 5,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadHeaderInfo: {
    flex: 1,
  },
  threadName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  threadChannelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  threadHandle: {
    fontSize: 12,
    color: COLORS.textMuted,
    flex: 1,
  },
  threadActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  aiBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    height: 36,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  aiBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.dangerBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesList: {
    padding: 14,
    gap: 8,
  },
  bubbleWrap: {
    flexDirection: 'row',
  },
  bubbleLeft: { justifyContent: 'flex-start' },
  bubbleRight: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  bubbleInbound: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleOutbound: {
    backgroundColor: COLORS.accent,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
  },
  bubbleTextOut: {
    color: '#FFFFFF',
  },
  bubbleTime: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  bubbleTimeOut: {
    color: 'rgba(255,255,255,0.8)',
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  replyInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: COLORS.text,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  modalContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 36,
  },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
  },
  avatarLg: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLgText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.accent,
  },
  customerNameLg: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  customerSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  metricLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  infoLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  infoValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.text,
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  emptyInline: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  historyRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  historyDate: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  historyDetails: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    gap: 4,
  },
  historyItem: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  historyMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  aiSummaryBox: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  aiSummaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accentDark,
  },
  aiSummaryMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  aiNotice: {
    fontSize: 12,
    color: COLORS.warning,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    color: COLORS.text,
  },
  textArea: {
    height: 76,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  currencyRow: {
    flexDirection: 'row',
    gap: 4,
    height: 42,
  },
  currencyBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
  },
  currencyText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  currencyTextActive: {
    color: COLORS.accent,
  },
  totalBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 14,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  primaryModalBtn: {
    backgroundColor: COLORS.accent,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryModalBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
