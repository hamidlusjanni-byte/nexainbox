import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChannelInline, orderStatusMeta } from '../components/ChannelTag';
import {
  formatDateTime,
  formatMoney,
  normalizeText,
  updateOrderStatus,
} from '../services/firestoreService';
import { COLORS } from '../theme';
import {
  type BusinessRecord,
  type ChannelType,
  type OrderRecord,
  type OrderStatus,
} from '../types';

interface OrdersScreenProps {
  business: BusinessRecord;
  orders: OrderRecord[];
  onOpenConversation: (conversationId: string) => void;
}

const NEXT_ACTIONS: Partial<Record<OrderStatus, Array<{ next: OrderStatus; label: string }>>> = {
  detected: [
    { next: 'confirmed', label: 'Konfirmo' },
    { next: 'cancelled', label: 'Anulo' },
  ],
  confirmed: [
    { next: 'shipped', label: 'Shëno dërguar' },
    { next: 'cancelled', label: 'Anulo' },
  ],
  shipped: [
    { next: 'delivered', label: 'Shëno dorëzuar' },
    { next: 'cancelled', label: 'Anulo' },
  ],
};

export function OrdersScreen({ business, orders, onOpenConversation }: OrdersScreenProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | ChannelType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredOrders = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    return orders.filter((ord) => {
      if (channelFilter !== 'all' && ord.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (!q) return true;
      const inName = normalizeText(ord.customerName).includes(q);
      const inPhone = normalizeText(ord.customerPhone || '').includes(q);
      const inCity = normalizeText(ord.city || '').includes(q);
      const inProducts = ord.items.some((i) => normalizeText(i.product).includes(q));
      return inName || inPhone || inCity || inProducts;
    });
  }, [orders, channelFilter, statusFilter, searchQuery]);

  const handleStatusChange = async (order: OrderRecord, next: OrderStatus) => {
    if (order.status === 'delivered' || order.status === 'cancelled') return;
    setUpdatingId(order.id);
    setErrorMsg('');
    try {
      await updateOrderStatus(business.id, order.id, next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Statusi nuk u përditësua.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <View style={styles.flex}>
      <View style={styles.headerSection}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Kërko klientin, telefonin ose produktin..."
            placeholderTextColor={COLORS.placeholder}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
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
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusRow}
        >
          {(
            [
              { key: 'all', label: 'Çdo status' },
              { key: 'detected', label: 'E zbuluar' },
              { key: 'confirmed', label: 'E konfirmuar' },
              { key: 'shipped', label: 'Dërguar' },
              { key: 'delivered', label: 'Dorëzuar' },
              { key: 'cancelled', label: 'Anuluar' },
            ] as const
          ).map((st) => {
            const active = statusFilter === st.key;
            return (
              <Pressable
                key={st.key}
                onPress={() => setStatusFilter(st.key)}
                style={[styles.statusBtn, active && styles.statusBtnActive]}
              >
                <Text style={[styles.statusBtnText, active && styles.statusBtnTextActive]}>
                  {st.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Pressable onPress={() => setErrorMsg('')}>
            <Ionicons name="close" size={16} color={COLORS.danger} />
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={filteredOrders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="bag-outline" size={32} color={COLORS.placeholder} />
            <Text style={styles.emptyText}>Nuk u gjetën porosi me këto filtra.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const st = orderStatusMeta(item.status);
          const actions = NEXT_ACTIONS[item.status] || [];
          const isTerminal = item.status === 'delivered' || item.status === 'cancelled';
          const isBusy = updatingId === item.id;

          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.flex}>
                  <Text style={styles.customerName}>{item.customerName}</Text>
                  <View style={styles.metaRow}>
                    <ChannelInline channel={item.channel} size={13} />
                    <Text style={styles.dot}>·</Text>
                    <Text style={styles.dateText}>{formatDateTime(item.createdAt)}</Text>
                  </View>
                </View>

                <View style={styles.amountCol}>
                  <Text style={styles.amountText}>
                    {formatMoney(item.totalAmount, item.currency)}
                  </Text>
                  <Text style={[styles.statusLabel, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>

              <View style={styles.itemsBox}>
                {item.items.map((it, idx) => (
                  <Text key={idx} style={styles.itemLine}>
                    {it.quantity}× {it.product} · {formatMoney(it.unitPrice, item.currency)}
                  </Text>
                ))}
                {item.customerPhone || item.city || item.address ? (
                  <Text style={styles.addressLine}>
                    {[item.customerPhone, item.city, item.address].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
                <Text style={styles.aiLine}>
                  AI · {item.aiConfidence}%
                </Text>
              </View>

              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => onOpenConversation(item.conversationId)}
                  style={styles.chatLinkBtn}
                >
                  <Ionicons name="chatbubble-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.chatLinkText}>Hap bisedën</Text>
                </Pressable>

                {isTerminal ? (
                  <Text style={styles.lockedText}>Status përfundimtar</Text>
                ) : (
                  <View style={styles.statusActions}>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={COLORS.accent} />
                    ) : (
                      actions.map((act) => {
                        const danger = act.next === 'cancelled';
                        return (
                          <Pressable
                            key={act.next}
                            onPress={() => handleStatusChange(item, act.next)}
                            style={[
                              styles.actionBtn,
                              danger ? styles.actionBtnDanger : styles.actionBtnPrimary,
                            ]}
                          >
                            <Text
                              style={[
                                styles.actionBtnText,
                                danger ? styles.actionBtnDangerText : styles.actionBtnPrimaryText,
                              ]}
                            >
                              {act.label}
                            </Text>
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerSection: {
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
  filterRow: {
    flexDirection: 'row',
    gap: 16,
  },
  tabItem: {
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: COLORS.accent,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  tabTextActive: {
    color: COLORS.text,
    fontWeight: '600',
  },
  statusRow: {
    flexDirection: 'row',
    gap: 6,
  },
  statusBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  statusBtnActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  statusBtnText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  statusBtnTextActive: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  errorBanner: {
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
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  listContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  dot: {
    color: COLORS.placeholder,
    fontSize: 12,
  },
  dateText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  itemsBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  itemLine: {
    fontSize: 13,
    color: COLORS.text,
  },
  addressLine: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  aiLine: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  chatLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
  },
  chatLinkText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  lockedText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  statusActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  actionBtnPrimary: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
  },
  actionBtnDanger: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.dangerBorder,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionBtnPrimaryText: {
    color: COLORS.accent,
  },
  actionBtnDangerText: {
    color: COLORS.danger,
  },
});
