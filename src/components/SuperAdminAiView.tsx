import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { DEFAULT_OLLAMA_MODEL, type BusinessRecord, type OllamaHealthResponse } from '../types.ts';

interface SuperAdminAiViewProps {
  businesses: BusinessRecord[];
  ollamaHealth: OllamaHealthResponse | null;
  onRefreshOllama: () => void;
  checkingOllama: boolean;
}

export function SuperAdminAiView({
  businesses,
  ollamaHealth,
  onRefreshOllama,
  checkingOllama,
}: SuperAdminAiViewProps) {
  const totalRequests = businesses.reduce((s, b) => s + (Number(b.aiRequestsUsed) || 0), 0);
  const totalRequestLimit = businesses.reduce((s, b) => s + (Number(b.aiRequestLimit) || 0), 0);
  const totalTokens = businesses.reduce((s, b) => s + (Number(b.aiTokensUsed) || 0), 0);
  const totalTokenLimit = businesses.reduce((s, b) => s + (Number(b.aiTokenLimit) || 0), 0);

  const chartData = businesses.slice(0, 10).map((b) => ({
    name: b.name.length > 14 ? `${b.name.slice(0, 14)}…` : b.name,
    kerkesa: b.aiRequestsUsed,
    tokeneK: Math.round(b.aiTokensUsed / 1000),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F6A4A] mb-1">Infrastruktura AI e SaaS</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Përdorimi AI & Serveri Ollama
          </h1>
        </div>
        <button
          type="button"
          onClick={onRefreshOllama}
          disabled={checkingOllama}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 shrink-0 ${checkingOllama ? 'animate-spin' : ''}`} />
          Kontrollo lidhjen Ollama
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-1">Gjendja e serverit Ollama</p>
          <p className={`text-lg font-semibold ${ollamaHealth?.connected ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
            {ollamaHealth?.connected ? 'Aktiv & i lidhur' : 'Fallback lokal aktiv'}
          </p>
          <p className="mt-2 text-xs font-mono text-[#64748B]">
            Host: {ollamaHealth?.hostLabel || '127.0.0.1:11434'}
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-1">Kërkesa AI (Të gjitha bizneset)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            {totalRequests.toLocaleString('sq-AL')}{' '}
            <span className="text-sm font-normal text-[#64748B]">
              / {totalRequestLimit.toLocaleString('sq-AL')}
            </span>
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B] mb-1">Tokenë të konsumuar (Platformë)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            {totalTokens.toLocaleString('sq-AL')}{' '}
            <span className="text-sm font-normal text-[#64748B]">
              / {totalTokenLimit.toLocaleString('sq-AL')}
            </span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Konfigurimi i serverit lokal
          </h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            {ollamaHealth?.message ||
              'Konfiguroni OLLAMA_BASE_URL dhe OLLAMA_DEFAULT_MODEL në variablat e serverit për të drejtuar zbulimin e porosive te modeli juaj lokal.'}
          </p>
          <div className="space-y-2 text-xs">
            <p className="font-medium text-[#334155]">Modeli aktiv i platformës:</p>
            <p className="font-mono text-[#0F172A] bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg px-3 py-2">
              {DEFAULT_OLLAMA_MODEL}
            </p>
          </div>
          <div className="space-y-2 pt-3 border-t border-[#E4E7EC] text-xs text-[#64748B]">
            <p className="font-medium text-[#334155]">Nisja e Ollama në hostin tuaj:</p>
            <p className="font-mono bg-[#F8FAFC] border border-[#E4E7EC] rounded-md px-2.5 py-1.5 text-[#0F172A]">
              ollama pull {DEFAULT_OLLAMA_MODEL}
            </p>
            <p className="font-mono bg-[#F8FAFC] border border-[#E4E7EC] rounded-md px-2.5 py-1.5 text-[#0F172A]">
              OLLAMA_HOST=0.0.0.0:11434 ollama serve
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-[#0F172A] mb-1">
            Kërkesat AI sipas biznesit
          </h2>
          <p className="text-xs text-[#64748B] mb-5">
            Krahasimi i konsumit mujor ndërmjet bizneseve klient
          </p>
          {businesses.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center border border-dashed border-[#E4E7EC] rounded-lg text-xs text-[#64748B]">
              Ende nuk ka biznese për të shfaqur përdorimin AI.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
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
                  <Bar dataKey="kerkesa" name="Kërkesa AI" fill="#0F6A4A" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Per-business AI quota table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Kuotat AI sipas biznesit
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-4">Biznesi</th>
                <th className="py-2.5 px-4">Modeli</th>
                <th className="py-2.5 px-4 text-right">Kërkesa AI</th>
                <th className="py-2.5 px-4 text-right">Tokenë</th>
                <th className="py-2.5 px-4 text-right">Përdorimi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {businesses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[#64748B]">
                    Nuk ka ende biznese të regjistruara.
                  </td>
                </tr>
              ) : (
                businesses.map((b) => {
                  const pct =
                    b.aiRequestLimit > 0 ? Math.min(100, Math.round((b.aiRequestsUsed / b.aiRequestLimit) * 100)) : 0;
                  return (
                    <tr key={b.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-medium text-[#0F172A]">{b.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#475569]">{DEFAULT_OLLAMA_MODEL}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                        {b.aiRequestsUsed.toLocaleString('sq-AL')} / {b.aiRequestLimit.toLocaleString('sq-AL')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#475569]">
                        {b.aiTokensUsed.toLocaleString('sq-AL')} / {b.aiTokenLimit.toLocaleString('sq-AL')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium">
                        <span className={pct >= 90 ? 'text-[#DC2626]' : pct >= 75 ? 'text-[#B45309]' : 'text-[#15803D]'}>
                          {pct}%
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
