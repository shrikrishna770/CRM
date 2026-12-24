'use client';

import React, { useState } from 'react';
import { Button, Input } from '@/components/ui';
import { Lead, LeadStatus, FollowUpStatus } from '@/types';
import { Dialog } from '@/components/ui/Dialog';
import { Assignee } from '@/lib/useAssignableUsers';
import { CALL_OUTCOMES } from '@/lib/constants';
import { X, Phone, UserCheck, Wand2 } from 'lucide-react';

const selectCls =
  'w-full px-3.5 py-2.5 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100 text-sm focus:outline-none focus:border-indigo-500';

function Shell({ title, icon, onClose, children }: { title: string; icon: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <Dialog label={title} onClose={onClose} panelClassName="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto outline-none">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              {icon}
            </div>
            <h2 className="text-base font-bold text-slate-100">{title}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-5 space-y-4">{children}</div>
    </Dialog>
  );
}

const Err = ({ msg }: { msg: string | null }) =>
  msg ? <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">{msg}</div> : null;

/* ---------- Log a call (employee) ---------- */
const STATUSES: LeadStatus[] = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
const FOLLOWUPS: FollowUpStatus[] = ['Pending', 'Scheduled', 'Completed', 'No Answer', 'Needs Reschedule'];

export function CallLogModal({ lead, onClose, onDone }: { lead: Lead; onClose: () => void; onDone: () => void }) {
  const [outcome, setOutcome] = useState('connected');
  const [status, setStatus] = useState<LeadStatus>(lead.leadStatus);
  const [followUp, setFollowUp] = useState<FollowUpStatus>(lead.followUpStatus);
  const [remark, setRemark] = useState(lead.remark || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: { callOutcome: outcome, leadStatus: status, followUpStatus: followUp, remark } }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Failed to save');
      onDone();
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell title={`Log call – ${lead.userName}`} icon={<Phone className="w-4 h-4" />} onClose={onClose}>
      <p className="text-xs text-slate-400 -mt-1">
        {lead.companyName} · <span className="font-mono">{lead.phoneNumber || 'no phone'}</span>
      </p>
      <Err msg={error} />
      <div>
        <label className="text-xs font-medium text-slate-300">Call outcome</label>
        <select className={`${selectCls} mt-1.5`} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {CALL_OUTCOMES.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-slate-300">Lead status</label>
          <select className={`${selectCls} mt-1.5`} value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-300">Follow-up</label>
          <select className={`${selectCls} mt-1.5`} value={followUp} onChange={(e) => setFollowUp(e.target.value as FollowUpStatus)}>
            {FOLLOWUPS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="text-xs font-medium text-slate-300">Remark</label>
        <textarea
          className={`${selectCls} mt-1.5 min-h-[80px]`}
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          placeholder="What was discussed?"
        />
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save call'}</Button>
      </div>
    </Shell>
  );
}

/* ---------- Manual assign (admin / manager) ---------- */
export function AssignModal({
  leadIds, employees, onClose, onDone,
}: { leadIds: string[]; employees: Assignee[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [assignee, setAssignee] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/leads/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds, assigneeId: assignee || null }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Failed to assign');
      onDone(d.message);
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell title={`Assign ${leadIds.length} lead${leadIds.length > 1 ? 's' : ''}`} icon={<UserCheck className="w-4 h-4" />} onClose={onClose}>
      <Err msg={error} />
      <div>
        <label className="text-xs font-medium text-slate-300">Assign to</label>
        <select className={`${selectCls} mt-1.5`} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">— Unassign —</option>
          {employees.map((u) => (
            <option key={u.id} value={u.id}>{u.name} ({u.role.replace('_', ' ')})</option>
          ))}
        </select>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Apply'}</Button>
      </div>
    </Shell>
  );
}

/* ---------- Auto distribute (admin / manager) ---------- */
export function AutoDistributeModal({
  employees, onClose, onDone,
}: { employees: Assignee[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [perDay, setPerDay] = useState('50');
  const [selected, setSelected] = useState<string[]>(employees.filter((e) => e.role === 'sales_rep').map((e) => e.id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const run = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/leads/auto-assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ perEmployeePerDay: Number(perDay), employeeIds: selected }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Failed to distribute');
      const detail = (d.assigned || []).filter((a: any) => a.assigned).map((a: any) => `${a.name}: ${a.assigned}`).join(', ');
      onDone(detail ? `${d.message} (${detail})` : d.message);
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell title="Auto-distribute leads" icon={<Wand2 className="w-4 h-4" />} onClose={onClose}>
      <p className="text-xs text-slate-400 -mt-1">
        Hands out the oldest unassigned leads, evenly, up to the daily limit. Leads already given to someone today count
        towards their limit, so you can press this again safely.
      </p>
      <Err msg={error} />
      <Input label="Leads per employee per day" type="number" min={1} value={perDay} onChange={(e) => setPerDay(e.target.value)} />
      <div>
        <label className="text-xs font-medium text-slate-300">Employees</label>
        <div className="mt-1.5 max-h-48 overflow-y-auto border border-slate-800 rounded-lg divide-y divide-slate-800/70">
          {employees.length === 0 && <div className="p-3 text-xs text-slate-500">No employees found.</div>}
          {employees.map((u) => (
            <label key={u.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm text-slate-200 cursor-pointer hover:bg-slate-800/40">
              <input type="checkbox" checked={selected.includes(u.id)} onChange={() => toggle(u.id)} />
              <span className="flex-1">{u.name}</span>
              <span className="text-[11px] text-slate-500">{u.role.replace('_', ' ')}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={run} disabled={saving || selected.length === 0}>{saving ? 'Distributing…' : 'Distribute'}</Button>
      </div>
    </Shell>
  );
}
