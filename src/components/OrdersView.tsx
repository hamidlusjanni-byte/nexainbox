import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { BusinessRecord, ChannelType, OrderRecord, OrderStatus } from '../types.ts';
import { formatDateTime, formatMoney, updateOrderStatus } from '../lib/firestoreService.ts';
import { ChannelGlyph, channelMeta, orderStatusLabel } from './ChannelIcons.tsx';

interface OrdersViewProps {
  business: BusinessRecord;
  orders: OrderRecord[];
  isSuperAdmin: boolean;
}

export function OrdersView({ business, orders, isSuperAdmin }: OrdersViewProps) {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | ChannelType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const pct =
    business.orderLimit > 0 ? Math.min(100, Math.round((business.ordersUsed / business.orderLimit) * 100)) : 0;

  const channelCounts = useMemo(
    () => ({
      all: orders.length,
      whatsapp: orders.filter((o) => o.channel === 'whatsapp').length,
      instagram: orders.filter((o) => o.channel === 'instagram').length,
      facebook: orders.filter((o) => o.channel === 'facebook').length,
    }),
    [orders],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((ord) => {
      if (channelFilter !== 'all' && ord.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.customerName.toLowerCase().includes(q) ||
        (ord.customerPhone || '').toLowerCase().includes(q) ||
        (ord.city || '').toLowerCase().includes(q) ||
        ord.items.some((it) => it.product.toLowerCase().includes(q))
      );
    });
  }, [orders, channelFilter, statusFilter, search]);

  async function handleStatusChange(ord: OrderRecord, nextStatus: OrderStatus) {
    setError('');
    setBusyId(ord.id);
    try {
      await updateOrderStatus(business.id, ord.id, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Statusi nuk u përditësua.');
    } finally {
      setBusyId('');
    }
  }

  function handleExportCsv() {
    const header = ['ID', 'Klienti', 'Telefoni', 'Qyteti', 'Kanali', 'Produkti', 'Totali', 'Monedha', 'Statusi', 'Modeli AI', 'Siguria'];
    const rows = filtered.map((o) => [
      o.id,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${(o.customerPhone || '').replace(/"/g, '""')}"`,
      `"${(o.city || '').replace(/"/g, '""')}"`,
      channelMeta(o.channel).label,
      `"${(o.items.map((i) => `${i.quantity}x ${i.product}`).join('; ')).replace(/"/g, '""')}"`,
      String(o.totalAmount),
      o.currency,
      orderStatusLabel(o.status).label,
      o.aiModel,
      `${o.aiConfidence}%`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `porosite_${business.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Porositë
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
            Përdorimi i kufirit mujor: {business.ordersUsed} / {business.orderLimit} porosi ({pct}%)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          Shkarko CSV
        </button>
      </div>

      {/* Limit bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-[#475569]">Kuota mujore e porosive ({business.planName})</span>
          <span className="font-mono tabular-nums font-medium text-[#0F172A]">
            {Math.max(0, business.orderLimit - business.ordersUsed)} të mbetura
          </span>
        </div>
        <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 90 ? 'bg-[#DC2626]' : pct >= 75 ? 'bg-[#D97706]' : 'bg-[#0F6A4A]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {pct >= 100 ? (
          <p className="text-xs text-[#B91C1C] mt-2">
            Kufiri mujor u arrit. Kontaktoni Super Admin për të rritur limitin ose për të ndryshuar planin.
          </p>
        ) : null}
      </div>

      {error ? (
        <div className="px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl">
          {error}
        </div>
      ) : null}

      {/* Quick social channel filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'facebook', 'instagram', 'whatsapp'] as const).map((ch) => {
          const active = channelFilter === ch;
          const label = ch === 'all' ? 'Të gjitha' : channelMeta(ch).label;
          return (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0F6A4A] text-white border-[#0F6A4A]'
                  : 'bg-white text-[#334155] border-[#E4E7EC] hover:bg-[#F8FAFC]'
              }`}
            >
              {ch !== 'all' ? (
                <ChannelGlyph channel={ch} className={`w-3.5 h-3.5 ${active ? '!text-white' : ''}`} />
              ) : null}
              <span>{label}</span>
              <span
                className={`font-mono tabular-nums ${
                  active ? 'text-white/85' : 'text-[#64748B]'
                }`}
              >
                {channelCounts[ch]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:max-w-xs">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kërko klient, qytet, produkt..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
            />
          </div>
          <div className="flex flex-wrap gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            {(['all', 'detected', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === st ? 'bg-white text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {st === 'all' ? 'Të gjitha' : orderStatusLabel(st).label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-4">Klienti</th>
                <th className="py-2.5 px-4">Produkti</th>
                <th className="py-2.5 px-4">Kanali</th>
                <th className="py-2.5 px-4">Qyteti / Adresa</th>
                <th className="py-2.5 px-4 text-right">Totali</th>
                <th className="py-2.5 px-4">Burimi AI</th>
                <th className="py-2.5 px-4">Statusi</th>
                <th className="py-2.5 px-4">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm text-[#64748B]">
                    Nuk u gjetën porosi për këtë filtër.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const locked = !isSuperAdmin && (ord.status === 'delivered' || ord.status === 'cancelled');
                  const statusInfo = orderStatusLabel(ord.status);
                  return (
                    <tr key={ord.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0F172A]">{ord.customerName}</p>
                        <p className="text-xs font-mono tabular-nums text-[#64748B]">
                          {ord.customerPhone || 'Pa telefon'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#0F172A]">
                          {ord.items.map((it) => `${it.quantity}x ${it.product}`).join(', ')}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5 text-xs text-[#334155]">
                          <ChannelGlyph channel={ord.channel} className="w-3.5 h-3.5" />
                          <span>{channelMeta(ord.channel).label}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569]">
                        <p className="text-[#0F172A]">{ord.city || '—'}</p>
                        <p className="truncate max-w-[180px]">{ord.address || ''}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                        {formatMoney(ord.totalAmount, ord.currency)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569] font-mono tabular-nums whitespace-nowrap">
                        {isSuperAdmin ? `${ord.aiModel} · ${ord.aiConfidence}%` : `AI · ${ord.aiConfidence}%`}
                      </td>
                      <td className="py-3 px-4">
                        {locked ? (
                          <span className={`text-xs font-medium ${statusInfo.textClass}`}>
                            {statusInfo.label}
                          </span>
                        ) : (
                          <select
                            value={ord.status}
                            disabled={busyId === ord.id}
                            onChange={(e) => void handleStatusChange(ord, e.target.value as OrderStatus)}
                            className="text-xs font-medium border border-[#E4E7EC] rounded-md px-2 py-1 bg-white text-[#0F172A] focus:outline-none focus:border-[#0F6A4A]"
                          >
                            <option value="detected">Zbuluar me AI</option>
                            <option value="confirmed">Konfirmuar</option>
                            <option value="shipped">Dërguar</option>
                            <option value="delivered">Dorëzuar</option>
                            <option value="cancelled">Anuluar</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                        {formatDateTime(ord.createdAt)}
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
