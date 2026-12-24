import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus, AlertTriangle } from 'lucide-react';
import type { BusinessRecord, OllamaHealthResponse } from '../types.ts';
import { subscriptionStatusLabel } from './ChannelIcons.tsx';

interface SuperAdminDashboardProps {
  businesses: BusinessRecord[];
  ollamaHealth: OllamaHealthResponse | null;
  onNavigate: (tab: 'saas_businesses' | 'saas_plans' | 'saas_ai' | 'saas_system') => void;
  onOpenCreateBusiness: () => void;
}

export function SuperAdminDashboard({
  businesses,
  ollamaHealth,
  onNavigate,
  onOpenCreateBusiness,
}: SuperAdminDashboardProps) {
  const activeCount = businesses.filter((b) => b.subscriptionStatus === 'active').length;
  const trialCount = businesses.filter((b) => b.subscriptionStatus === 'trial').length;
  const pausedOrExpired = businesses.filter(
    (b) => b.subscriptionStatus === 'paused' || b.subscriptionStatus === 'expired',
  ).length;

  const mrr = businesses
    .filter((b) => b.subscriptionStatus === 'active')
    .reduce((sum, b) => sum + (Number(b.monthlyPriceEur) || 0), 0);

  const totalOrdersUsed = businesses.reduce((s, b) => s + (Number(b.ordersUsed) || 0), 0);
  const totalOrdersLimit = businesses.reduce((s, b) => s + (Number(b.orderLimit) || 0), 0);
  const totalAiRequests = businesses.reduce((s, b) => s + (Number(b.aiRequestsUsed) || 0), 0);
  const totalAiLimit = businesses.reduce((s, b) => s + (Number(b.aiRequestLimit) || 0), 0);
  const totalAiTokens = businesses.reduce((s, b) => s + (Number(b.aiTokensUsed) || 0), 0);

  const chartData = businesses.slice(0, 8).map((b) => ({
    name: b.name.length > 14 ? `${b.name.slice(0, 14)}…` : b.name,
    porosi: b.ordersUsed,
    limiti: b.orderLimit,
    ai: b.aiRequestsUsed,
  }));

  const alerts = businesses.filter((b) => {
    const orderPct = b.orderLimit > 0 ? (b.ordersUsed / b.orderLimit) * 100 : 0;
    const aiPct = b.aiRequestLimit > 0 ? (b.aiRequestsUsed / b.aiRequestLimit) * 100 : 0;
    return orderPct >= 75 || aiPct >= 75 || b.subscriptionStatus === 'paused' || b.subscriptionStatus === 'expired';
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F6A4A] mb-1">
            Paneli qendror SaaS · Kontroll i plotë abonimesh
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Përmbledhje e platformës Kuvend
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenCreateBusiness}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Shto biznes të ri
        </button>
      </div>

      {/* 4-column SaaS KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Të ardhura mujore (MRR)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            €{mrr.toLocaleString('sq-AL')}
          </p>
          <p className="mt-2 text-xs text-[#64748B] tabular-nums">
            {activeCount} aktive · {trialCount} provë · {pausedOrExpired} pezull/skaduar
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Biznese të regjistruara</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            {businesses.length}
          </p>
          <p className="mt-2 text-xs text-[#64748B]">
            Vetëm me autorizim · Pa regjistrim publik
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Porosi në platformë / Kapaciteti</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">
              {totalOrdersUsed.toLocaleString('sq-AL')}
            </span>
            <span className="text-sm text-[#64748B]">
              / {totalOrdersLimit.toLocaleString('sq-AL')}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#64748B] tabular-nums">
            {totalOrdersLimit > 0 ? Math.round((totalOrdersUsed / totalOrdersLimit) * 100) : 0}% e limitit total
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-2">Përdorimi AI (Gjithë platforma)</p>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#0F172A]">
              {totalAiRequests.toLocaleString('sq-AL')}
            </span>
            <span className="text-sm text-[#64748B]">
              / {totalAiLimit.toLocaleString('sq-AL')}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#64748B] tabular-nums">
            {totalAiTokens.toLocaleString('sq-AL')} tokenë ·{' '}
            {ollamaHealth?.connected ? 'Ollama aktiv' : 'Fallback lokal'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Porositë vs limiti mujor sipas biznesit
              </h2>
              <p className="text-xs text-[#64748B]">
                Monitoroni shpejt cilët klientë po i afrohen kufirit të planit
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('saas_businesses')}
              className="text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Menaxho bizneset
            </button>
          </div>

          {businesses.length === 0 ? (
            <div className="h-[260px] flex flex-col items-center justify-center border border-dashed border-[#E4E7EC] rounded-lg text-center px-6">
              <p className="text-sm font-medium text-[#0F172A] mb-1">Ende nuk ka biznese klient</p>
              <p className="text-xs text-[#64748B] max-w-sm mb-4">
                Shtoni biznesin e parë duke vendosur email-in e autorizuar të pronarit, planin e abonimit dhe limitet mujore.
              </p>
              <button
                type="button"
                onClick={onOpenCreateBusiness}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] cursor-pointer"
              >
                Shto biznesin e parë
              </button>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={6}>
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
                  <Bar dataKey="porosi" name="Porosi të përdorura" fill="#0F6A4A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="limiti" name="Limiti mujor" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Sinjale abonimesh & kuotash
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('saas_businesses')}
              className="text-xs font-medium text-[#0F6A4A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Shiko të gjitha
            </button>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[#E4E7EC] rounded-lg px-4 py-8 text-center">
              <p className="text-sm font-medium text-[#0F172A] mb-1">Gjithçka brenda limiteve</p>
              <p className="text-xs text-[#64748B]">
                Asnjë biznes nuk ka kaluar 75% të kuotës mujore ose status të pezulluar.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC] flex-1">
              {alerts.slice(0, 6).map((b) => {
                const st = subscriptionStatusLabel(b.subscriptionStatus);
                const orderPct = b.orderLimit > 0 ? Math.round((b.ordersUsed / b.orderLimit) * 100) : 0;
                const aiPct = b.aiRequestLimit > 0 ? Math.round((b.aiRequestsUsed / b.aiRequestLimit) * 100) : 0;
                return (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                        <span className="text-sm font-medium text-[#0F172A] truncate">{b.name}</span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                        Porosi {orderPct}% · AI {aiPct}% · <span className={st.textClass}>{st.label}</span>
                      </p>
                    </div>
                    <span className="text-xs font-mono text-[#64748B] shrink-0">{b.planName}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick SaaS shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('saas_businesses')}
          className="text-left bg-white border border-[#E4E7EC] rounded-xl p-5 hover:border-[#0F6A4A] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-display text-sm font-semibold text-[#0F172A]">Bizneset & Abonimet</span>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#0F6A4A]" />
          </div>
          <p className="text-xs text-[#64748B]">
            Shto klientë, cakto limitet e porosive, ndrysho planet dhe pezullo ose aktivizo llogaritë.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saas_ai')}
          className="text-left bg-white border border-[#E4E7EC] rounded-xl p-5 hover:border-[#0F6A4A] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-display text-sm font-semibold text-[#0F172A]">Përdorimi AI & Ollama</span>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#0F6A4A]" />
          </div>
          <p className="text-xs text-[#64748B]">
            Shiko konsumin e tokenëve në gjithë platformën dhe kontrollo gjendjen e serverit Ollama.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saas_system')}
          className="text-left bg-white border border-[#E4E7EC] rounded-xl p-5 hover:border-[#0F6A4A] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-display text-sm font-semibold text-[#0F172A]">Webhooks & Sistemi</span>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#0F6A4A]" />
          </div>
          <p className="text-xs text-[#64748B]">
            Menaxho endpoint-in Meta për Facebook, Instagram, WhatsApp dhe gjendjen e verifikimit.
          </p>
        </button>
      </div>
    </div>
  );
}
