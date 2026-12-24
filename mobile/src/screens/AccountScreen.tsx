import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionStatusMeta } from '../components/ChannelTag';
import { COLORS } from '../theme';
import {
  type BusinessRecord,
  type PlanName,
  type PlanPreset,
  type PushTokenRecord,
} from '../types';

interface AccountScreenProps {
  business: BusinessRecord;
  businesses: BusinessRecord[];
  plans: Partial<Record<PlanName, PlanPreset>>;
  userEmail: string;
  pushTokens: PushTokenRecord[];
  pushBusy: boolean;
  pushMessage: string;
  onEnablePush: () => void;
  onTestPush: () => void;
  onDeletePushToken: (tokenId: string) => void;
  onSelectBusiness: (businessId: string) => void;
  onSignOut: () => void;
}

function UsageBar({ used, limit, label }: { used: number; limit: number; label: string }) {
  const safeLimit = Math.max(1, limit);
  const ratio = Math.min(1, Math.max(0, used / safeLimit));
  const nearLimit = ratio >= 0.85;
  return (
    <View style={styles.usageItem}>
      <View style={styles.usageTop}>
        <Text style={styles.usageLabel}>{label}</Text>
        <Text style={styles.usageNumbers}>
          {used.toLocaleString('sq-AL')} / {limit.toLocaleString('sq-AL')}
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(ratio * 100)}%`,
              backgroundColor: nearLimit ? COLORS.danger : COLORS.accent,
            },
          ]}
        />
      </View>
    </View>
  );
}

export function AccountScreen({
  business,
  businesses,
  plans,
  userEmail,
  pushTokens,
  pushBusy,
  pushMessage,
  onEnablePush,
  onTestPush,
  onDeletePushToken,
  onSelectBusiness,
  onSignOut,
}: AccountScreenProps) {
  const subMeta = subscriptionStatusMeta(business.subscriptionStatus);
  const livePlan = plans[business.planName];
  const displayPrice = livePlan ? livePlan.monthlyPriceEur : business.monthlyPriceEur;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Biznesi aktiv</Text>
        <Text style={styles.businessName}>{business.name}</Text>
        <Text style={styles.businessMeta}>
          {[business.category, business.city].filter(Boolean).join(' · ') || 'Llogari biznesi'}
        </Text>
        <Text style={styles.emailText}>{userEmail}</Text>

        {businesses.length > 1 ? (
          <View style={styles.switcherSection}>
            <Text style={styles.switcherLabel}>Ndërro biznesin</Text>
            <View style={styles.switcherList}>
              {businesses.map((b) => {
                const active = b.id === business.id;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => onSelectBusiness(b.id)}
                    style={[styles.switcherBtn, active && styles.switcherBtnActive]}
                  >
                    <Text style={[styles.switcherText, active && styles.switcherTextActive]}>
                      {b.name}
                    </Text>
                    {active ? (
                      <Ionicons name="checkmark" size={16} color={COLORS.accent} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Abonimi (vetëm lexim)</Text>
          <Text style={[styles.statusText, { color: subMeta.color }]}>{subMeta.label}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Plani</Text>
          <Text style={styles.infoValue}>
            {business.planName} · €{displayPrice}/muaj
          </Text>
        </View>
        {livePlan?.description ? (
          <Text style={styles.planDesc}>{livePlan.description}</Text>
        ) : null}
        <View style={[styles.infoRow, styles.noBorder]}>
          <Text style={styles.infoLabel}>Skadon më</Text>
          <Text style={styles.infoValue}>{business.expiresAt || '—'}</Text>
        </View>

        <Text style={styles.readOnlyNote}>
          Abonimi dhe limitet menaxhohen vetëm nga Super Admin i platformës Kuvend.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Përdorimi mujor</Text>
        <UsageBar label="Porosi" used={business.ordersUsed} limit={business.orderLimit} />
        <UsageBar
          label="Kërkesa AI"
          used={business.aiRequestsUsed}
          limit={business.aiRequestLimit}
        />
        <UsageBar
          label="Tokenë AI"
          used={business.aiTokensUsed}
          limit={business.aiTokenLimit}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Kanalet Meta të aktivizuara</Text>
        <Text style={styles.channelNote}>
          Lidhja me Meta Developer Business menaxhohet nga Super Admin.
        </Text>

        <View style={styles.channelRow}>
          <Ionicons name="logo-facebook" size={18} color={COLORS.facebook} />
          <View style={styles.flex}>
            <Text style={styles.channelTitle}>Facebook Messenger</Text>
            <Text style={styles.channelSub}>
              {business.facebookPageName || 'Nuk është caktuar faqe'}
            </Text>
          </View>
          <Text
            style={[
              styles.channelState,
              { color: business.facebookEnabled ? COLORS.accent : COLORS.textMuted },
            ]}
          >
            {business.facebookEnabled ? 'Aktiv' : 'Joaktiv'}
          </Text>
        </View>

        <View style={styles.channelRow}>
          <Ionicons name="logo-instagram" size={18} color={COLORS.instagram} />
          <View style={styles.flex}>
            <Text style={styles.channelTitle}>Instagram DM</Text>
            <Text style={styles.channelSub}>
              {business.instagramHandle || 'Nuk është caktuar llogari'}
            </Text>
          </View>
          <Text
            style={[
              styles.channelState,
              { color: business.instagramEnabled ? COLORS.accent : COLORS.textMuted },
            ]}
          >
            {business.instagramEnabled ? 'Aktiv' : 'Joaktiv'}
          </Text>
        </View>

        <View style={[styles.channelRow, styles.noBorder]}>
          <Ionicons name="logo-whatsapp" size={18} color={COLORS.whatsapp} />
          <View style={styles.flex}>
            <Text style={styles.channelTitle}>WhatsApp Business</Text>
            <Text style={styles.channelSub}>
              {business.whatsappNumber || 'Nuk është caktuar numër'}
            </Text>
          </View>
          <Text
            style={[
              styles.channelState,
              { color: business.whatsappEnabled ? COLORS.accent : COLORS.textMuted },
            ]}
          >
            {business.whatsappEnabled ? 'Aktiv' : 'Joaktiv'}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Njoftimet Push (FCM / Expo)</Text>
          <Text style={styles.tokenCount}>{pushTokens.length} pajisje</Text>
        </View>
        <Text style={styles.channelNote}>
          Merrni sinjalizime për mesazhe të reja dhe porosi të zbuluara nga AI.
        </Text>

        <View style={styles.pushBtnRow}>
          <Pressable
            onPress={onEnablePush}
            disabled={pushBusy}
            style={[styles.pushPrimaryBtn, pushBusy && styles.disabledBtn]}
          >
            {pushBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="notifications-outline" size={16} color="#FFFFFF" />
                <Text style={styles.pushPrimaryText}>Aktivizo njoftimet</Text>
              </>
            )}
          </Pressable>
          <Pressable onPress={onTestPush} style={styles.pushSecondaryBtn}>
            <Text style={styles.pushSecondaryText}>Testo</Text>
          </Pressable>
        </View>

        {pushMessage ? (
          <View style={styles.pushNotice}>
            <Text style={styles.pushNoticeText}>{pushMessage}</Text>
          </View>
        ) : null}

        {pushTokens.map((tok, idx) => (
          <View
            key={tok.id}
            style={[styles.deviceRow, idx === pushTokens.length - 1 && styles.noBorder]}
          >
            <Ionicons
              name={tok.platform === 'web' ? 'laptop-outline' : 'phone-portrait-outline'}
              size={17}
              color={COLORS.textSecondary}
            />
            <View style={styles.flex}>
              <Text style={styles.channelTitle} numberOfLines={1}>
                {tok.deviceLabel || tok.platform.toUpperCase()}
              </Text>
              <Text style={styles.channelSub} numberOfLines={1}>
                {tok.provider.toUpperCase()} · {tok.platform}
              </Text>
            </View>
            <Pressable
              onPress={() => onDeletePushToken(tok.id)}
              accessibilityLabel="Fshi pajisjen"
              style={styles.trashBtn}
            >
              <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
            </Pressable>
          </View>
        ))}
      </View>

      <Pressable onPress={onSignOut} style={styles.signOutBtn}>
        <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
        <Text style={styles.signOutText}>Dil nga llogaria</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  businessName: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.text,
  },
  businessMeta: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  emailText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  switcherSection: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  switcherLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  switcherList: {
    gap: 6,
  },
  switcherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: COLORS.bg,
  },
  switcherBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
  },
  switcherText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.text,
  },
  switcherTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  infoLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  planDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  readOnlyNote: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    lineHeight: 17,
  },
  usageItem: {
    gap: 6,
    marginTop: 4,
  },
  usageTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  usageLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  usageNumbers: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  channelNote: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
    marginBottom: 4,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  channelTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  channelSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  channelState: {
    fontSize: 12,
    fontWeight: '600',
  },
  tokenCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  pushBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  pushPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
  },
  pushPrimaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pushSecondaryBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushSecondaryText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pushNotice: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pushNoticeText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.accentDark,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  trashBtn: {
    padding: 6,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 10,
    height: 46,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
});
