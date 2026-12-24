import { useEffect, useState } from 'react';
import { Bell, Check, Copy, ShieldCheck } from 'lucide-react';
import type { ChannelType, NotificationsStatusResponse } from '../types.ts';
import { ChannelGlyph } from './ChannelIcons.tsx';

interface WebhookInfo {
  webhookPath: string;
  appIdConfigured: boolean;
  appSecretConfigured: boolean;
  systemUserTokenConfigured: boolean;
  verifyTokenConfigured: boolean;
  ollamaHostLabel: string;
  recentEvents: Array<{
    id: string;
    channel: ChannelType;
    sender: string;
    text: string;
    receivedAt: string;
  }>;
}

export function SuperAdminSystemView() {
  const [info, setInfo] = useState<WebhookInfo | null>(null);
  const [fcmInfo, setFcmInfo] = useState<NotificationsStatusResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const webhookUrl = `${window.location.origin}/api/webhooks/meta`;

  useEffect(() => {
    fetch('/api/webhooks/meta/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setInfo(data as WebhookInfo);
      })
      .catch(() => undefined);

    fetch('/api/notifications/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setFcmInfo(data as NotificationsStatusResponse);
      })
      .catch(() => undefined);
  }, []);

  function handleCopy() {
    navigator.clipboard?.writeText(webhookUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const credentials = [
    { key: 'META_APP_ID', label: 'Meta App ID', ok: Boolean(info?.appIdConfigured) },
    { key: 'META_APP_SECRET', label: 'App Secret (verifikim HMAC)', ok: Boolean(info?.appSecretConfigured) },
    { key: 'META_SYSTEM_USER_TOKEN', label: 'System User Token (Business)', ok: Boolean(info?.systemUserTokenConfigured) },
    { key: 'META_WEBHOOK_VERIFY_TOKEN', label: 'Webhook Verify Token', ok: Boolean(info?.verifyTokenConfigured) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#0F6A4A] mb-1">Vetëm Super Admin</p>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
          Meta Developer Business & Webhooks
        </h1>
        <p className="text-xs text-[#64748B] mt-1">
          Lidhja qendrore me Facebook Messenger, Instagram DM dhe WhatsApp Business. Bizneset vetëm logohen dhe i përdorin.
        </p>
      </div>

      {/* Meta Developer Credentials Status */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E4E7EC]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Kredencialet qendrore Meta for Developers
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Vendosen në Settings → Secrets të serverit dhe mbahen të izoluara nga klientët.
            </p>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              info?.appIdConfigured && info?.systemUserTokenConfigured && info?.verifyTokenConfigured
                ? 'text-[#15803D]'
                : 'text-[#B45309]'
            }`}
          >
            {info?.appIdConfigured && info?.systemUserTokenConfigured && info?.verifyTokenConfigured
              ? 'Gati për prodhim'
              : 'Kërkon konfigurim'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {credentials.map((cred) => (
            <div key={cred.key} className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg">
              <p className="text-[11px] font-mono text-[#64748B] truncate">{cred.key}</p>
              <p className="text-xs font-medium text-[#0F172A] mt-1">{cred.label}</p>
              <p className={`text-xs font-medium mt-2 ${cred.ok ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                {cred.ok ? 'Konfiguruar' : 'Mungon'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Unified Webhook */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Webhook qendror Meta (Facebook · Instagram · WhatsApp)
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Vendosni këtë URL te Meta Developer Console → Webhooks, pastaj caktoni Page ID, IG Account ID dhe Phone Number ID për çdo biznes te seksioni <strong>Bizneset & Abonimet</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={webhookUrl}
            className="flex-1 px-3 py-2 text-xs font-mono bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[#0F172A]"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'U kopjua' : 'Kopjo URL'}
          </button>
        </div>

        <div className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-xs flex items-center justify-between gap-4">
          <span className="text-[#64748B]">Serveri Ollama (<span className="font-mono">OLLAMA_BASE_URL</span>)</span>
          <span className="font-mono font-medium text-[#0F172A]">{info?.ollamaHostLabel || '127.0.0.1:11434'}</span>
        </div>

        {info?.recentEvents && info.recentEvents.length > 0 ? (
          <div className="pt-4 border-t border-[#E4E7EC]">
            <p className="text-xs font-medium text-[#0F172A] mb-2">Ngjarjet e fundit të pranuara</p>
            <div className="divide-y divide-[#E4E7EC]">
              {info.recentEvents.map((ev) => (
                <div key={ev.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <ChannelGlyph channel={ev.channel} className="w-3.5 h-3.5" />
                    <span className="font-medium text-[#0F172A] shrink-0">{ev.sender}</span>
                    <span className="text-[#475569] truncate">{ev.text}</span>
                  </div>
                  <span className="font-mono text-[#64748B] shrink-0">{ev.receivedAt.slice(11, 19)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#64748B] pt-1">
            Ende nuk është pranuar asnjë ngjarje live nga Meta Webhook.
          </p>
        )}
      </div>

      {/* Firebase & FCM Push Notifications Status */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E4E7EC]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0F6A4A] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Firebase & FCM Notifications (Web & Mobil)
            </h2>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              fcmInfo?.webFcmReady ? 'text-[#15803D]' : 'text-[#B45309]'
            }`}
          >
            {fcmInfo?.webFcmReady ? 'Firebase konfiguruar' : 'Po kontrollohet...'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg">
            <p className="text-[11px] font-mono text-[#64748B]">PROJECT ID</p>
            <p className="font-mono font-medium text-[#0F172A] mt-1 truncate">
              {fcmInfo?.projectId || '—'}
            </p>
          </div>
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg">
            <p className="text-[11px] font-mono text-[#64748B]">MESSAGING SENDER ID</p>
            <p className="font-mono font-medium text-[#0F172A] mt-1 truncate">
              {fcmInfo?.messagingSenderId || '—'}
            </p>
          </div>
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg">
            <p className="text-[11px] font-mono text-[#64748B]">VITE_FIREBASE_VAPID_KEY</p>
            <p
              className={`font-medium mt-1 ${
                fcmInfo?.vapidKeyConfigured ? 'text-[#15803D]' : 'text-[#B45309]'
              }`}
            >
              {fcmInfo?.vapidKeyConfigured ? 'Konfiguruar' : 'Opsional / Mungon'}
            </p>
          </div>
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg">
            <p className="text-[11px] font-mono text-[#64748B]">FCM_SERVER_KEY</p>
            <p
              className={`font-medium mt-1 ${
                fcmInfo?.fcmServerDispatchConfigured ? 'text-[#15803D]' : 'text-[#64748B]'
              }`}
            >
              {fcmInfo?.fcmServerDispatchConfigured ? 'Konfiguruar' : 'Pa çelës serveri'}
            </p>
          </div>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Service Worker-i <span className="font-mono text-[#0F172A]">/firebase-messaging-sw.js</span>{' '}
          shërbehet automatikisht nga serveri me konfigurimin e projektit tuaj Firebase. Për njoftime web në
          sfond, gjeneroni një Web Push certificate në Firebase Console → Project Settings → Cloud Messaging
          dhe vendoseni si <span className="font-mono text-[#0F172A]">VITE_FIREBASE_VAPID_KEY</span>.
        </p>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0F6A4A] shrink-0" />
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Ndani rolet qartë
          </h2>
        </div>
        <div className="divide-y divide-[#E4E7EC] text-sm text-[#334155]">
          <p className="py-2.5">Super Admin lidh aplikacionin Meta Business, verifikon webhook-un dhe u cakton bizneseve ID-të e faqeve dhe numrat.</p>
          <p className="py-2.5">Bizneset nuk prekin asnjë çelës API ose webhook — ato thjesht logohen me email/fjalëkalim dhe përdorin Facebook, Instagram dhe WhatsApp.</p>
          <p className="py-2.5">Kur `META_APP_SECRET` është vendosur, çdo kërkesë webhook verifikohet automatikisht me nënshkrimin HMAC-SHA256.</p>
        </div>
      </div>
    </div>
  );
}
