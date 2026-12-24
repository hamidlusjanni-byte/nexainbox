import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  type BusinessRecord,
  type ConversationRecord,
  type OrderRecord,
} from '../types';
import { formatDateTime, formatMoney, getTimestampMs } from '../services/firestoreService';
import { channelMeta, orderStatusMeta, subscriptionStatusMeta } from '../components/ChannelTag';
import { COLORS } from '../theme';

interface OverviewScreenProps {
  business: BusinessRecord;
  conversations: ConversationRecord[];
  orders: OrderRecord[];
  onGoInbox: () => void;
  onGoOrders: () => void;
}

export function OverviewScreen({
  business,
  conversations,
  orders,
  onGoInbox,
  onGoOrders,
}: OverviewScreenProps) {
  const orderPct =
    business.orderLimit > 0
      ? Math.min(100, Math.round((business.ordersUsed / business.orderLimit) * 100))
      : 0;
  const aiPct =
    business.aiRequestLimit > 0
      ? Math.min(100, Math.round((business.aiRequestsUsed / business.aiRequestLimit) * 100))
      : 0;

  const revenueTotal = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [orders],
  );

  const trend7Days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      return {
        key,
        label: d.toLocaleDateString('sq-AL', { day: '2-digit' }),
        count: 0,
      };
    });
    const map = new Map(days.map((d) => [d.key, d]));
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const ms = getTimestampMs(o.createdAt);
      if (!ms) continue;
      const dt = new Date(ms);
      const b = map.get(`${dt.getFullYear()}-${dt.getMonth() + 1}-${dt.getDate()}`);
      if (b) b.count += 1;
    }
    const maxCount = Math.max(1, ...days.map((d) => d.count));
    return { days, maxCount, total: days.reduce((s, d) => s + d.count, 0) };
  }, [orders]);

  const sub = subscriptionStatusMeta(business.subscriptionStatus);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.kicker}>
          {business.name} · Plani {business.planName} ·{' '}
          <Text style={{ color: sub.color }}>{sub.label}</Text>
        </Text>
        <Text style={styles.title}>Përmbledhje</Text>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Porositë / Limiti</Text>
          <Text style={styles.kpiValue}>
            {business.ordersUsed}
            <Text style={styles.kpiMuted}> / {business.orderLimit}</Text>
          </Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${orderPct}%`,
                  backgroundColor:
                    orderPct >= 90 ? COLORS.danger : orderPct >= 75 ? COLORS.warning : COLORS.accent,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Kërkesa AI</Text>
          <Text style={styles.kpiValue}>
            {business.aiRequestsUsed}
            <Text style={styles.kpiMuted}> / {business.aiRequestLimit}</Text>
          </Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${aiPct}%`,
                  backgroundColor:
                    aiPct >= 90 ? COLORS.danger : aiPct >= 75 ? COLORS.warning : COLORS.accent,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Vlera e porosive</Text>
          <Text style={styles.kpiValue}>{formatMoney(revenueTotal, 'EUR')}</Text>
          <Text style={styles.kpiFoot}>{orders.length} porosi gjithsej</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Biseda aktive</Text>
          <Text style={styles.kpiValue}>{conversations.length}</Text>
          <Text style={styles.kpiFoot}>
            {conversations.filter((c) => c.unreadCount > 0).length} të palexuara
          </Text>
        </View>
      </View>

      {/* 7-day trend bar view */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Trendi i porosive (7 ditë)</Text>
          <Text style={styles.monoMeta}>{trend7Days.total} porosi</Text>
        </View>
        <View style={styles.trendRow}>
          {trend7Days.days.map((d) => {
            const pct = Math.max(8, Math.round((d.count / trend7Days.maxCount) * 100));
            return (
              <View key={d.key} style={styles.trendCol}>
                <Text style={styles.trendCount}>{d.count > 0 ? d.count : ''}</Text>
                <View style={styles.trendBarTrack}>
                  <View
                    style={[
                      styles.trendBarFill,
                      {
                        height: `${d.count > 0 ? pct : 6}%`,
                        backgroundColor: d.count > 0 ? COLORS.accent : COLORS.border,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.trendLabel}>{d.label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Quick actions */}
      <View style={styles.actionsRow}>
        <Pressable onPress={onGoInbox} style={styles.primaryAction}>
          <Ionicons name="chatbubbles-outline" size={18} color="#FFFFFF" />
          <Text style={styles.primaryActionText}>Hap mesazhet</Text>
        </Pressable>
        <Pressable onPress={onGoOrders} style={styles.secondaryAction}>
          <Ionicons name="bag-handle-outline" size={18} color={COLORS.text} />
          <Text style={styles.secondaryActionText}>Porositë</Text>
        </Pressable>
      </View>

      {/* Recent orders */}
      <View style={styles.card}>
        <View style={[styles.rowBetween, { marginBottom: 10 }]}>
          <Text style={styles.cardTitle}>Porositë e fundit</Text>
          <Pressable onPress={onGoOrders}>
            <Text style={styles.linkText}>Të gjitha</Text>
          </Pressable>
        </View>
        {orders.length === 0 ? (
          <Text style={styles.emptyText}>
            Ende nuk ka porosi të regjistruara. Analizoni një bisedë me AI nga skeda Mesazhet.
          </Text>
        ) : (
          orders.slice(0, 5).map((ord, idx) => {
            const st = orderStatusMeta(ord.status);
            const ch = channelMeta(ord.channel);
            return (
              <View
                key={ord.id}
                style={[styles.orderRow, idx > 0 && styles.orderDivider]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderName} numberOfLines={1}>
                    {ord.customerName}
                  </Text>
                  <Text style={styles.orderMeta} numberOfLines={1}>
                    {ch.label} · {ord.items[0]?.product || 'Porosi'} · {formatDateTime(ord.createdAt)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.orderPrice}>{formatMoney(ord.totalAmount, ord.currency)}</Text>
                  <Text style={[styles.orderStatus, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 28, gap: 14 },
  header: { marginBottom: 2 },
  kicker: { fontSize: 12, color: COLORS.textMuted },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
  },
  kpiLabel: { fontSize: 11, color: COLORS.textMuted, marginBottom: 6 },
  kpiValue: { fontSize: 18, fontWeight: '700', color: COLORS.text, fontVariant: ['tabular-nums'] },
  kpiMuted: { fontSize: 12, fontWeight: '400', color: COLORS.textMuted },
  kpiFoot: { fontSize: 11, color: COLORS.textMuted, marginTop: 6 },
  barTrack: {
    height: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 10,
  },
  barFill: { height: '100%', borderRadius: 3 },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 16,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  monoMeta: { fontSize: 12, fontWeight: '600', color: COLORS.accent, fontVariant: ['tabular-nums'] },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 110,
    marginTop: 14,
    gap: 8,
  },
  trendCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  trendCount: { fontSize: 10, color: COLORS.textMuted, marginBottom: 4, fontVariant: ['tabular-nums'] },
  trendBarTrack: { width: '100%', height: 68, justifyContent: 'flex-end', alignItems: 'center' },
  trendBarFill: { width: '72%', borderRadius: 4 },
  trendLabel: { fontSize: 11, color: COLORS.textSecondary, marginTop: 6, fontVariant: ['tabular-nums'] },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  secondaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    borderRadius: 10,
  },
  secondaryActionText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  linkText: { fontSize: 12, fontWeight: '600', color: COLORS.accent },
  emptyText: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  orderDivider: { borderTopWidth: 1, borderTopColor: COLORS.border },
  orderName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  orderMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  orderPrice: { fontSize: 13, fontWeight: '700', color: COLORS.text, fontVariant: ['tabular-nums'] },
  orderStatus: { fontSize: 11, fontWeight: '500', marginTop: 2 },
});
