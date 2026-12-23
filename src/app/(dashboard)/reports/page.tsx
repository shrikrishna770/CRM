'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, Badge } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency } from '@/lib/utils';
import { Phone, PhoneCall, RefreshCw, Handshake } from 'lucide-react';

interface Row {
  userId: string;
  name: string;
  role: string;
  leadsAssignedInRange: number;
  leadsAssignedTotal: number;
  leadsUntouched: number;
  callsMade: number;
  connectedCalls: number;
  connectRate: number;
  statusUpdates: number;
  dealsCreated: number;
  dealValue: number;
  conversionRate: number;
}

const iso = (d: Date) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().split('T')[0];
};

export default function PerformancePage() {
  const { user } = useAuth();
  const [from, setFrom] = useState(iso(new Date()));
  const [to, setTo] = useState(iso(new Date()));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/performance?from=${from}&to=${to}`, { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Failed to load report');
      setRows(d.employees || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const preset = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setFrom(iso(start));
    setTo(iso(end));
  };

  const sum = (k: keyof Row) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const totalCalls = sum('callsMade');
  const totalConnected = sum('connectedCalls');
  const totalDeals = sum('dealsCreated');
  const isRep = user?.role === 'sales_rep';

  const kpis = [
    { label: 'Calls made', value: totalCalls, icon: Phone, tone: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
    { label: 'Connected', value: `${totalConnected}${totalCalls ? ` (${Math.round((totalConnected / totalCalls) * 100)}%)` : ''}`, icon: PhoneCall, tone: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
    { label: 'Status updates', value: sum('statusUpdates'), icon: RefreshCw, tone: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
    { label: 'Converted to deals', value: totalDeals, icon: Handshake, tone: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  ];

  return (
    <div className="space-y-8 max-w-7xl">
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
            {isRep ? 'My Performance' : 'Employee Performance'}
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Calls, connected leads, status updates and deals converted, for the selected dates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button onClick={() => preset(1)} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">Today</button>
          <button onClick={() => preset(7)} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">7 days</button>
          <button onClick={() => preset(30)} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">30 days</button>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100" />
          <span className="text-slate-500">to</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100" />
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{k.label}</p>
                <p className="text-2xl font-bold text-white mt-2">{k.value}</p>
              </div>
              <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${k.tone}`}>
                <Icon className="w-6 h-6" />
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-950/80 border-b border-slate-800/80 text-slate-400">
              <tr>
                <th className="px-5 py-3.5 font-medium">Employee</th>
                <th className="px-4 py-3.5 font-medium text-right">Assigned (period)</th>
                <th className="px-4 py-3.5 font-medium text-right">On plate</th>
                <th className="px-4 py-3.5 font-medium text-right">Untouched</th>
                <th className="px-4 py-3.5 font-medium text-right">Calls</th>
                <th className="px-4 py-3.5 font-medium text-right">Connected</th>
                <th className="px-4 py-3.5 font-medium text-right">Connect %</th>
                <th className="px-4 py-3.5 font-medium text-right">Status updates</th>
                <th className="px-4 py-3.5 font-medium text-right">Deals</th>
                <th className="px-4 py-3.5 font-medium text-right">Deal value</th>
                <th className="px-4 py-3.5 font-medium text-right">Conversion %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && (
                <tr><td colSpan={11} className="px-5 py-8 text-center text-slate-400">Loading…</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={11} className="px-5 py-8 text-center text-slate-500">No employees found.</td></tr>
              )}
              {!loading && rows.map((r) => (
                <tr key={r.userId} className="hover:bg-slate-800/30">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-slate-200">{r.name}</div>
                    <div className="mt-0.5"><Badge variant="default">{r.role.replace('_', ' ')}</Badge></div>
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-300">{r.leadsAssignedInRange}</td>
                  <td className="px-4 py-3.5 text-right text-slate-300">{r.leadsAssignedTotal}</td>
                  <td className="px-4 py-3.5 text-right text-amber-300">{r.leadsUntouched}</td>
                  <td className="px-4 py-3.5 text-right text-slate-100 font-semibold">{r.callsMade}</td>
                  <td className="px-4 py-3.5 text-right text-emerald-300 font-semibold">{r.connectedCalls}</td>
                  <td className="px-4 py-3.5 text-right text-slate-300">{r.connectRate}%</td>
                  <td className="px-4 py-3.5 text-right text-slate-300">{r.statusUpdates}</td>
                  <td className="px-4 py-3.5 text-right text-slate-100 font-semibold">{r.dealsCreated}</td>
                  <td className="px-4 py-3.5 text-right text-emerald-400">{formatCurrency(r.dealValue)}</td>
                  <td className="px-4 py-3.5 text-right text-slate-300">{r.conversionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-[11px] text-slate-500">
        Connected = the employee spoke to the lead. Conversion % = leads converted to deals ÷ connected calls. Only calls logged
        through &quot;Log call&quot; count towards Calls / Connected.
      </p>
    </div>
  );
}
