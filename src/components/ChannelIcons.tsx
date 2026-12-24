import type { ChannelType, OrderStatus, SubscriptionStatus } from '../types.ts';

export function channelMeta(channel: ChannelType): {
  label: string;
  short: string;
  colorClass: string;
  bgTint: string;
} {
  if (channel === 'whatsapp') {
    return {
      label: 'WhatsApp',
      short: 'WA',
      colorClass: 'text-[#15803D]',
      bgTint: 'bg-[#F0FDF4]',
    };
  }
  if (channel === 'instagram') {
    return {
      label: 'Instagram',
      short: 'IG',
      colorClass: 'text-[#BE185D]',
      bgTint: 'bg-[#FDF2F8]',
    };
  }
  return {
    label: 'Facebook',
    short: 'FB',
    colorClass: 'text-[#1D4ED8]',
    bgTint: 'bg-[#EFF6FF]',
  };
}

export function ChannelGlyph({ channel, className = 'h-4 w-4' }: { channel: ChannelType; className?: string }) {
  if (channel === 'whatsapp') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} text-[#15803D] shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        <path d="M9.5 9.5c.4 1.6 2.4 3.6 4 4l1.1-.9c.3-.2.7-.2 1 0l1.1.7" />
      </svg>
    );
  }
  if (channel === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} text-[#BE185D] shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={`${className} text-[#1D4ED8] shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

export function subscriptionStatusLabel(status: SubscriptionStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'active':
      return { label: 'Aktiv', textClass: 'text-[#15803D]' };
    case 'trial':
      return { label: 'Provë', textClass: 'text-[#0F6A4A]' };
    case 'paused':
      return { label: 'Pezulluar', textClass: 'text-[#B45309]' };
    case 'expired':
      return { label: 'Skaduar', textClass: 'text-[#DC2626]' };
  }
}

export function orderStatusLabel(status: OrderStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'detected':
      return { label: 'Zbuluar me AI', textClass: 'text-[#0F6A4A]' };
    case 'confirmed':
      return { label: 'Konfirmuar', textClass: 'text-[#1D4ED8]' };
    case 'shipped':
      return { label: 'Dërguar', textClass: 'text-[#B45309]' };
    case 'delivered':
      return { label: 'Dorëzuar', textClass: 'text-[#15803D]' };
    case 'cancelled':
      return { label: 'Anuluar', textClass: 'text-[#DC2626]' };
  }
}
