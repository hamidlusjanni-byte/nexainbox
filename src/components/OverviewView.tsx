import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import {
  type AiUsageLogRecord,
  type BusinessRecord,
  type ConversationRecord,
  type OrderRecord,
} from '../types.ts';
import { formatDateTime, formatMoney } from '../lib/firestoreService.ts';
import { ChannelGlyph, channelMeta, orderStatusLabel, subscriptionStatusLabel } from './ChannelIcons.tsx';

interface OverviewViewProps {
  business: BusinessRecord;
  conversations: ConversationRecord[];
  orders: OrderRecord[];
  aiLogs: AiUsageLogRecord[];
  onNavigate: (tab: 'inbox' | 'orders' | 'ai' | 'subscriptions' | 'channels') => void;
  onSeedSamples: () => void;
  seeding: boolean;
}

export function OverviewView({
  business,
  conversations,
  orders,
  aiLogs,
  onNavigate,
  onSeedSamples,
  seeding,
}: OverviewViewProps) {
  const orderPct =
    business.orderLimit > 0 ? Math.min(100, Math.round((business.ordersUsed / business.orderLimit) * 100)) : 0;
  const aiReqPct =
    business.aiRequestLimit > 0
      ? Math.min(100, Math.round((business.aiRequestsUsed / business.aiRequestLimit) * 100))
      : 0;
  const tokenPct =
    business.aiTokenLimit > 0 ? Math.min(100, Math.round((business.aiTokensUsed / business.aiTokenLimit) * 100)) : 0;

  const revenueTotal = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const [trendMetric, setTrendMetric] = useState<'count' | 'revenue'>('count');

  const channelChartData = [
    {
      name: 'WhatsApp',
      biseda: conversations.filter((c) => c.channel === 'whatsapp').length,
      porosi: orders.filter((o) => o.channel === 'whatsapp').length,
    },
    {
      name: 'Instagram',
      biseda: conversations.filter((c) => c.channel === 'instagram').length,
      porosi: orders.filter((o) => o.channel === 'instagram').length,
    },
    {
      name: 'Facebook',
      biseda: conversations.filter((c) => c.channel === 'facebook').length,
      porosi: orders.filter((o) => o.channel === 'facebook').length,
    },
  ];

  const trend7Days = useMemo(() => {
    const toLocalDayKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const resolveDate = (ts: unknown): Date | null => {
      if (!ts) return null;
      if (ts instanceof Date) return ts;
      if (typeof ts === 'object') {
        const candidate = ts as { toDate?: () => Date; seconds?: number };
        if (typeof candidate.toDate === 'function') return candidate.toDate();
        if (typeof candidate.seconds === 'number') return new Date(candidate.seconds * 1000);
      }
      if (typeof ts === 'string' || typeof ts === 'number') {
        const parsed = new Date(ts);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      return null;
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const buckets = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - idx));
      const dayLabel = d.toLocaleDateString('sq-AL', {
        day: '2-digit',
        month: 'short',
      });
      const fullLabel = d.toLocaleDateString('sq-AL', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      });
      return {
        key: toLocalDayKey(d),
        label: dayLabel,
        fullLabel,
        porosi: 0,
        vlera: 0,
        whatsapp: 0,
        instagram: 0,
        facebook: 0,
        anuluara: 0,
      };
    });

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    for (const ord of orders) {
      const created = resolveDate(ord.createdAt);
      if (!created) continue;
      const bucket = bucketMap.get(toLocalDayKey(created));
      if (!bucket) continue;
      if (ord.status === 'cancelled') {
        bucket.anuluara += 1;
        continue;
      }
      bucket.porosi += 1;
      bucket.vlera = Number((bucket.vlera + (Number(ord.totalAmount) || 0)).toFixed(2));
      if (ord.channel === 'whatsapp') bucket.whatsapp += 1;
      else if (ord.channel === 'instagram') bucket.instagram += 1;
      else if (ord.channel === 'facebook') bucket.facebook += 1;
    }

    const totalOrders7d = buckets.reduce((sum, b) => sum + b.porosi, 0);
    const totalRevenue7d = Number(buckets.reduce((sum, b) => sum + b.vlera, 0).toFixed(2));

    return {
      buckets,
      totalOrders7d,
      totalRevenue7d,
    };
  }, [orders]);

  const subMeta = subscriptionStatusLabel(business.subscriptionStatus);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#64748B] mb-1">
            {business.name} · Plani {business.planName} ·{' '}
            <span className={subMeta.textClass}>{subMeta.label}</span>
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Përmbledhje e shitjeve dhe mesazheve
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {conversations.length === 0 ? (
            <button
              type="button"
              onClick={onSeedSamples}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              {seeding ? 'Po ngarkohet...' : 'Ngarko biseda shembull'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hap mesazhet
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* 4-column flat KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Porositë mujore / Limiti</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">{business.ordersUsed}</span>
            <span className="text-sm text-[#64748B]">/ {business.orderLimit}</span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                orderPct >= 90 ? 'bg-[#DC2626]' : orderPct >= 75 ? 'bg-[#D97706]' : 'bg-[#0F6A4A]'
              }`}
              style={{ width: `${orderPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#64748B] tabular-nums">{orderPct}% e kuotës mujore e përdorur</p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Përdorimi AI (Kërkesa)</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">{business.aiRequestsUsed}</span>
            <span className="text-sm text-[#64748B]">/ {business.aiRequestLimit}</span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                aiReqPct >= 90 ? 'bg-[#DC2626]' : aiReqPct >= 75 ? 'bg-[#D97706]' : 'bg-[#0F6A4A]'
              }`}
              style={{ width: `${aiReqPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#64748B]">
            Analizë automatike aktive
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Tokenë AI të konsumuar</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">
              {business.aiTokensUsed.toLocaleString('sq-AL')}
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-[#334155]"
              style={{ width: `${tokenPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#64748B] tabular-nums">
            Limiti: {business.aiTokenLimit.toLocaleString('sq-AL')} tokenë
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Vlera e porosive (të regjistruara)</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">
              {formatMoney(revenueTotal, 'EUR')}
            </span>
          </div>
          <p className="mt-5 text-xs text-[#64748B] tabular-nums">
            {orders.length} porosi gjithsej · {aiLogs.length} analiza AI
          </p>
        </div>
      </div>

      {/* 7-day Order Trend Chart */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Trendi i porosive (7 ditët e fundit)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              <span className="font-mono font-medium text-[#0F172A]">
                {trend7Days.totalOrders7d}
              </span>{' '}
              porosi aktive ·{' '}
              <span className="font-mono font-medium text-[#0F172A]">
                {formatMoney(trend7Days.totalRevenue7d, 'EUR')}
              </span>{' '}
              vlerë totale (pa porositë e anuluara)
            </p>
          </div>
          <div
            role="group"
            aria-label="Metrika e trendit"
            className="inline-flex items-center p-0.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setTrendMetric('count')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                trendMetric === 'count'
                  ? 'bg-white text-[#0F172A] border border-[#E4E7EC]'
                  : 'text-[#64748B] border border-transparent hover:text-[#0F172A]'
              }`}
            >
              Numri i porosive
            </button>
            <button
              type="button"
              onClick={() => setTrendMetric('revenue')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                trendMetric === 'revenue'
                  ? 'bg-white text-[#0F172A] border border-[#E4E7EC]'
                  : 'text-[#64748B] border border-transparent hover:text-[#0F172A]'
              }`}
            >
              Vlera (€)
            </button>
          </div>
        </div>

        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trend7Days.buckets}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="kuvendOrdersTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F6A4A" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#0F6A4A" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={trendMetric === 'revenue'}
                tick={{ fontSize: 12, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) => (trendMetric === 'revenue' ? `€${val}` : String(val))}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E4E7EC',
                  boxShadow: 'none',
                  fontSize: '12px',
                  backgroundColor: '#FFFFFF',
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as { fullLabel?: string } | undefined;
                  return row?.fullLabel || '';
                }}
                formatter={(value: unknown, _name, item) => {
                  const num = Number(value) || 0;
                  const row = item?.payload as
                    | {
                        porosi: number;
                        vlera: number;
                        whatsapp: number;
                        instagram: number;
                        facebook: number;
                        anuluara: number;
                      }
                    | undefined;
                  if (trendMetric === 'revenue') {
                    return [`${formatMoney(num, 'EUR')} (${row?.porosi ?? 0} porosi)`, 'Vlera'];
                  }
                  const breakdown = row
                    ? `WA ${row.whatsapp} · IG ${row.instagram} · FB ${row.facebook}`
                    : '';
                  return [
                    `${num}${breakdown ? ` (${breakdown})` : ''}`,
                    'Porosi',
                  ];
                }}
              />
              <Area
                type="monotone"
                dataKey={trendMetric === 'revenue' ? 'vlera' : 'porosi'}
                name={trendMetric === 'revenue' ? 'Vlera (€)' : 'Porosi'}
                stroke="#0F6A4A"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#kuvendOrdersTrendFill)"
                activeDot={{ r: 4, fill: '#0F6A4A', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Aktiviteti sipas kanaleve
              </h2>
              <p className="text-xs text-[#64748B]">
                Bisedat e pranuara dhe porositë e zbuluara nga WhatsApp, Instagram dhe Facebook
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('channels')}
              className="text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Konfiguro kanalet
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelChartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4E7EC',
                    boxShadow: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="biseda" name="Biseda" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="porosi" name="Porosi" fill="#0F6A4A" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Porositë e fundit
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Shiko të gjitha
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 border border-dashed border-[#E4E7EC] rounded-lg px-4">
              <p className="text-sm font-medium text-[#0F172A] mb-1">Ende nuk ka porosi</p>
              <p className="text-xs text-[#64748B] mb-4 max-w-xs">
                Hapni seksionin e mesazheve dhe analizoni një bisedë me AI për të zbuluar porosinë e parë.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] cursor-pointer whitespace-nowrap shrink-0"
              >
                Shko te mesazhet
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC] flex-1">
              {orders.slice(0, 5).map((ord) => {
                const st = orderStatusLabel(ord.status);
                const ch = channelMeta(ord.channel);
                return (
                  <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <ChannelGlyph channel={ord.channel} className="w-3.5 h-3.5" />
                        <span className="text-sm font-medium text-[#0F172A] truncate">
                          {ord.customerName}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] truncate mt-0.5">
                        {ch.label} · {ord.items[0]?.product || 'Porosi'} · {formatDateTime(ord.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono tabular-nums font-medium text-[#0F172A]">
                        {formatMoney(ord.totalAmount, ord.currency)}
                      </p>
                      <p className={`text-xs ${st.textClass}`}>{st.label}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Subscription boundary banner */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-sm text-[#475569]">
          <span className="font-medium text-[#0F172A]">Abonimi aktiv: {business.planName}</span>
          {' · '}
          €{business.monthlyPriceEur}/muaj
          {' · '}
          Skadon më <span className="font-mono tabular-nums text-[#0F172A]">{business.expiresAt}</span>
          {' · '}
          Limitet dhe plani modifikohen vetëm nga Super Admin.
        </div>
        <button
          type="button"
          onClick={() => onNavigate('ai')}
          className="text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          Detajet e AI dhe kuotave
        </button>
      </div>
    </div>
  );
}
