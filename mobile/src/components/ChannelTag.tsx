import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ChannelType, OrderStatus, SubscriptionStatus } from '../types';
import { COLORS } from '../theme';

export function channelMeta(channel: ChannelType): {
  label: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
} {
  if (channel === 'whatsapp') {
    return { label: 'WhatsApp', color: COLORS.whatsapp, icon: 'logo-whatsapp' };
  }
  if (channel === 'instagram') {
    return { label: 'Instagram', color: COLORS.instagram, icon: 'logo-instagram' };
  }
  return { label: 'Facebook', color: COLORS.facebook, icon: 'logo-facebook' };
}

export function orderStatusMeta(status: OrderStatus): { label: string; color: string } {
  switch (status) {
    case 'detected':
      return { label: 'E zbuluar', color: COLORS.warning };
    case 'confirmed':
      return { label: 'E konfirmuar', color: '#0369A1' };
    case 'shipped':
      return { label: 'Dërguar', color: '#6D28D9' };
    case 'delivered':
      return { label: 'Dorëzuar', color: COLORS.accent };
    case 'cancelled':
      return { label: 'Anuluar', color: COLORS.danger };
  }
}

export function subscriptionStatusMeta(status: SubscriptionStatus): { label: string; color: string } {
  switch (status) {
    case 'active':
      return { label: 'Aktiv', color: COLORS.accent };
    case 'trial':
      return { label: 'Provë', color: COLORS.warning };
    case 'paused':
      return { label: 'Pezulluar', color: COLORS.danger };
    case 'expired':
      return { label: 'Skaduar', color: COLORS.danger };
  }
}

export function ChannelInline({ channel, size = 14 }: { channel: ChannelType; size?: number }) {
  const meta = channelMeta(channel);
  return (
    <View style={styles.row}>
      <Ionicons name={meta.icon} size={size} color={meta.color} />
      <Text style={[styles.label, { color: COLORS.textMuted }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
  },
});
