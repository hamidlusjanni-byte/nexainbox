import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Save, ShieldCheck } from 'lucide-react';
import type { AiUsageLogRecord, BusinessRecord } from '../types.ts';
import { formatDateTime, updateBusinessPreferences } from '../lib/firestoreService.ts';
import { ChannelGlyph, channelMeta } from './ChannelIcons.tsx';

interface AiUsageViewProps {
  business: BusinessRecord;
  aiLogs: AiUsageLogRecord[];
}

export function AiUsageView({ business, aiLogs }: AiUsageViewProps) {
  const [autoDetect, setAutoDetect] = useState(business.autoDetectEnabled);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setAutoDetect(business.autoDetectEnabled);
    setNotice('');
  }, [business.id, business.autoDetectEnabled]);

  const reqPct =
    business.aiRequestLimit > 0
      ? Math.min(100, Math.round((business.aiRequestsUsed / business.aiRequestLimit) * 100))
      : 0;
  const tokenPct =
    business.aiTokenLimit > 0 ? Math.min(100, Math.round((business.aiTokensUsed / business.aiTokenLimit) * 100)) : 0;

  const tokensByChannel = [
    {
      name: 'WhatsApp',
      tokene: aiLogs.filter((l) => l.channel === 'whatsapp').reduce((s, l) => s + l.tokensUsed, 0),
    },
    {
      name: 'Instagram',
      tokene: aiLogs.filter((l) => l.channel === 'instagram').reduce((s, l) => s + l.tokensUsed, 0),
    },
    {
      name: 'Facebook',
      tokene: aiLogs.filter((l) => l.channel === 'facebook').reduce((s, l) => s + l.tokensUsed, 0),
    },
  ];

  async function handleSave() {
    setSaving(true);
    setNotice('');
    try {
      await updateBusinessPreferences(business.id, {
        autoDetectEnabled: autoDetect,
      });
      setNotice('Preferencat AI u ruajtën.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ruajtja dështoi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
          Përdorimi AI
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Monitorimi i kërkesave mujore, tokenëve dhe analizës automatike të porosive
        </p>
      </div>

      {/* Usage meters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-[#64748B]">Kërkesat mujore AI</span>
            <span className="text-xs font-mono tabular-nums text-[#0F172A] font-medium">{reqPct}%</span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            {business.aiRequestsUsed} <span className="text-sm font-normal text-[#64748B]">/ {business.aiRequestLimit}</span>
          </p>
          <div className="mt-3 h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                reqPct >= 90 ? 'bg-[#DC2626]' : reqPct >= 75 ? 'bg-[#D97706]' : 'bg-[#0F6A4A]'
              }`}
              style={{ width: `${reqPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-[#64748B]">Tokenët mujorë AI</span>
            <span className="text-xs font-mono tabular-nums text-[#0F172A] font-medium">{tokenPct}%</span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">
            {business.aiTokensUsed.toLocaleString('sq-AL')}{' '}
            <span className="text-sm font-normal text-[#64748B]">
              / {business.aiTokenLimit.toLocaleString('sq-AL')}
            </span>
          </p>
          <div className="mt-3 h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                tokenPct >= 90 ? 'bg-[#DC2626]' : tokenPct >= 75 ? 'bg-[#D97706]' : 'bg-[#334155]'
              }`}
              style={{ width: `${tokenPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Clean business AI preferences (no technical Ollama / CLI details) */}
        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
          <div className="pb-3 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Preferencat AI
            </h2>
            <span className="text-xs font-medium text-[#15803D]">Aktiv</span>
          </div>

          <p className="text-xs text-[#475569] leading-relaxed">
            Zbulimi automatik i porosive nga mesazhet menaxhohet nga platforma Kuvend pa pasur nevojë për konfigurim teknik nga biznesi juaj.
          </p>

          <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
            <span className="text-sm text-[#334155]">Analizo automatikisht mesazhet hyrëse</span>
            <input
              type="checkbox"
              checked={autoDetect}
              onChange={(e) => setAutoDetect(e.target.checked)}
              className="w-4 h-4 accent-[#0F6A4A]"
            />
          </label>

          {notice ? <p className="text-xs text-[#0F6A4A]">{notice}</p> : null}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            {saving ? 'Po ruhet...' : 'Ruaj preferencat'}
          </button>

          <div className="pt-3 border-t border-[#E4E7EC] flex items-start gap-2 text-xs text-[#64748B]">
            <ShieldCheck className="w-4 h-4 text-[#0F6A4A] shrink-0 mt-0.5" />
            <span>
              Limitet mujore dhe cilësimet teknike të AI mirëmbahen automatikisht nga administratori i platformës.
            </span>
          </div>
        </div>

        {/* Chart */}
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-[#0F172A] mb-1">
            Konsumi i tokenëve sipas kanalit
          </h2>
          <p className="text-xs text-[#64748B] mb-5">
            Totali i tokenëve të regjistruar në analizat e fundit
          </p>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tokensByChannel}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4E7EC',
                    boxShadow: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="tokene" name="Tokenë" fill="#0F6A4A" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Audit table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Historiku i analizave AI
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-4">Kanali</th>
                <th className="py-2.5 px-4">Mesazhi i analizuar</th>
                <th className="py-2.5 px-4">Rezultati</th>
                <th className="py-2.5 px-4 text-right">Tokenë</th>
                <th className="py-2.5 px-4 text-right">Koha</th>
                <th className="py-2.5 px-4">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {aiLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#64748B]">
                    Ende nuk ka analiza të regjistruara.
                  </td>
                </tr>
              ) : (
                aiLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#334155]">
                        <ChannelGlyph channel={log.channel} className="w-3.5 h-3.5" />
                        <span>{channelMeta(log.channel).label}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#334155] max-w-[300px] truncate">
                      {log.snippet}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className={log.isOrder ? 'text-[#15803D] font-medium' : 'text-[#64748B]'}>
                        {log.isOrder ? 'Porosi' : 'Jo-porosi'} ({log.confidence}%)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                      {log.tokensUsed}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#64748B]">
                      {log.latencyMs}ms
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
