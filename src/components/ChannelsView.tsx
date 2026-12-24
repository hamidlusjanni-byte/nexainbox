import { ArrowRight, Bell, BellOff, Laptop, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import type { BusinessRecord, ChannelType, NotificationsStatusResponse, PushTokenRecord } from '../types.ts';
import type { BrowserPushPermission } from '../lib/fcmService.ts';
import { ChannelGlyph, channelMeta } from './ChannelIcons.tsx';

interface ChannelsViewProps {
  business: BusinessRecord;
  onOpenInbox: () => void;
  pushTokens: PushTokenRecord[];
  pushPermission: BrowserPushPermission;
  pushBusy: boolean;
  pushMessage: string;
  notificationsStatus: NotificationsStatusResponse | null;
  onEnablePush: () => void;
  onTestPush: () => void;
  onDeletePushToken: (tokenId: string) => void;
}

export function ChannelsView({
  business,
  onOpenInbox,
  pushTokens,
  pushPermission,
  pushBusy,
  pushMessage,
  notificationsStatus,
  onEnablePush,
  onTestPush,
  onDeletePushToken,
}: ChannelsViewProps) {
  const channels: Array<{
    type: ChannelType;
    enabled: boolean;
    labelValue: string;
    description: string;
  }> = [
    {
      type: 'whatsapp',
      enabled: business.whatsappEnabled,
      labelValue: business.whatsappNumber || 'Lidhur nga Super Admin',
      description: 'Mesazhet e klientëve nga WhatsApp Business mbërrijnë direkt në inbox.',
    },
    {
      type: 'instagram',
      enabled: business.instagramEnabled,
      labelValue: business.instagramHandle || 'Lidhur nga Super Admin',
      description: 'Mesazhet direkte (DM) nga Instagram menaxhohen dhe kthehen në porosi.',
    },
    {
      type: 'facebook',
      enabled: business.facebookEnabled,
      labelValue: business.facebookPageName || 'Lidhur nga Super Admin',
      description: 'Bisedat nga Facebook Messenger sinkronizohen në kohë reale me AI.',
    },
  ];

  const permissionLabel =
    pushPermission === 'granted'
      ? 'Aktive në këtë shfletues'
      : pushPermission === 'denied'
        ? 'E bllokuar nga shfletuesi'
        : pushPermission === 'unsupported'
          ? 'E pambështetur'
          : 'Joaktive';

  const permissionColor =
    pushPermission === 'granted'
      ? 'text-[#15803D]'
      : pushPermission === 'denied'
        ? 'text-[#B91C1C]'
        : 'text-[#64748B]';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Kanalet tuaja
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Facebook, Instagram dhe WhatsApp të lidhura për biznesin tuaj nga Super Admin
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenInbox}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Hap mesazhet
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {channels.map((c) => {
          const meta = channelMeta(c.type);
          return (
            <div key={c.type} className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ChannelGlyph channel={c.type} className="w-4 h-4" />
                    <h2 className="font-display text-sm font-semibold text-[#0F172A]">{meta.label}</h2>
                  </div>
                  <span className={`text-xs font-medium ${c.enabled ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                    {c.enabled ? 'Aktiv' : 'I paaktivizuar'}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#0F172A] font-mono truncate">
                  {c.enabled ? c.labelValue : '—'}
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">{c.description}</p>
              </div>
              {!c.enabled ? (
                <p className="text-[11px] text-[#64748B] pt-3 border-t border-[#E4E7EC]">
                  Për ta aktivizuar këtë kanal, kontaktoni Super Admin.
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* FCM Notifications Section */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E7EC]">
          <div className="flex items-start gap-3">
            {pushPermission === 'granted' ? (
              <Bell className="w-5 h-5 text-[#0F6A4A] mt-0.5 shrink-0" />
            ) : (
              <BellOff className="w-5 h-5 text-[#64748B] mt-0.5 shrink-0" />
            )}
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Njoftimet Push (FCM — Web & Mobil)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Merrni sinjalizime të menjëhershme për mesazhe të reja dhe porosi të zbuluara nga AI.
              </p>
            </div>
          </div>
          <span className={`text-xs font-medium whitespace-nowrap ${permissionColor}`}>
            {permissionLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onEnablePush}
            disabled={pushBusy || pushPermission === 'unsupported'}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            {pushBusy
              ? 'Duke aktivizuar...'
              : pushPermission === 'granted'
                ? 'Rifresko regjistrimin FCM'
                : 'Aktivizo njoftimet në Web'}
          </button>

          <button
            type="button"
            onClick={onTestPush}
            disabled={pushBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors cursor-pointer"
          >
            Dërgo njoftim testi
          </button>

          {notificationsStatus ? (
            <span className="text-[11px] text-[#64748B] ml-auto">
              VAPID Key:{' '}
              <span className={notificationsStatus.vapidKeyConfigured ? 'text-[#15803D] font-medium' : 'text-[#B45309] font-medium'}>
                {notificationsStatus.vapidKeyConfigured ? 'Konfiguruar' : 'Mungon (VITE_FIREBASE_VAPID_KEY)'}
              </span>
            </span>
          ) : null}
        </div>

        {pushMessage ? (
          <p className="text-xs text-[#0F6A4A] bg-[#ECFDF5] border border-[#BBF7D0] rounded-lg px-3.5 py-2.5">
            {pushMessage}
          </p>
        ) : null}

        <div className="pt-2">
          <p className="text-xs font-medium text-[#0F172A] mb-2">
            Pajisjet e regjistruara ({pushTokens.length})
          </p>
          {pushTokens.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              Ende nuk ka pajisje të regjistruara. Aktivizoni njoftimet më lart ose nga aplikacioni mobil Kuvend Biznes.
            </p>
          ) : (
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg">
              {pushTokens.map((tok) => (
                <div key={tok.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {tok.platform === 'web' ? (
                      <Laptop className="w-4 h-4 text-[#475569] shrink-0" />
                    ) : (
                      <Smartphone className="w-4 h-4 text-[#0F6A4A] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">
                        {tok.deviceLabel || `${tok.platform.toUpperCase()} pajisje`}
                      </p>
                      <p className="text-[11px] text-[#64748B] font-mono truncate">
                        {tok.provider.toUpperCase()} · {tok.platform} · {tok.token.slice(0, 18)}…
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={tok.enabled ? 'text-[#15803D] font-medium' : 'text-[#64748B]'}>
                      {tok.enabled ? 'Aktiv' : 'Joaktiv'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeletePushToken(tok.id)}
                      className="p-1 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Fshi pajisjen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex items-start gap-3">
        <ShieldCheck className="w-4 h-4 text-[#0F6A4A] mt-0.5 shrink-0" />
        <p className="text-sm text-[#475569] leading-relaxed">
          Integrimi teknik me <span className="font-medium text-[#0F172A]">Meta (Facebook Developer Business)</span>{' '}
          lidhet dhe mirëmbahet vetëm nga Super Admin. Biznesi juaj mund të hyjë dhe t&apos;i përdorë
          menjëherë kanalet aktive pa pasur nevojë për konfigurim teknik.
        </p>
      </div>
    </div>
  );
}
