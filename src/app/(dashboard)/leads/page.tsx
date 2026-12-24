'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card, Button, Badge, Pagination } from '@/components/ui';
import { Lead, LeadStatus, FollowUpStatus } from '@/types';
import { ImportLeadModal } from '@/components/leads/ImportLeadModal';
import { CallLogModal, AssignModal, AutoDistributeModal } from '@/components/leads/LeadActionModals';
import { useAssignableUsers } from '@/lib/useAssignableUsers';
import { CALL_OUTCOMES } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { SupportWarningBanner } from '@/components/layout/SupportWarningBanner';
import { Building2, User, Mail, Phone, Calendar, Clock, Tag, MessageSquare, UploadCloud, Eye, Edit3, UserCheck, Wand2, Search, PhoneCall } from 'lucide-react';

const ITEMS_PER_PAGE = 25;
const STATUS_OPTIONS: LeadStatus[] = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const { user } = useAuth();
  const isSupport = user?.role === 'support';
  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const isRep = user?.role === 'sales_rep';
  const employees = useAssignableUsers(canManage);

  // Filters (server-side)
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  // Selection + modals
  const [selected, setSelected] = useState<string[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [distributeOpen, setDistributeOpen] = useState(false);
  const [callLead, setCallLead] = useState<Lead | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Defined before useEffect to avoid hoisting issues
  const loadLeads = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ page: String(currentPage), pageSize: String(ITEMS_PER_PAGE) });
      if (debouncedSearch) params.set('q', debouncedSearch);
      if (statusFilter) params.set('status', statusFilter);
      if (assigneeFilter) params.set('assignee', assigneeFilter);
      const res = await fetch(`/api/leads/list?${params}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setLeads(data.leads || []);
        setTotal(data.total || 0);
        setSelected([]);
      }
    } catch (err) {
      console.error('Error fetching leads list', err);
    } finally {
      setLoading(false);
    }
  }, [currentPage, debouncedSearch, statusFilter, assigneeFilter]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  // Any filter change goes back to page 1
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter, assigneeFilter]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 6000);
  };

  const allOnPageSelected = leads.length > 0 && leads.every((l) => selected.includes(l.id));
  const toggleAll = () => setSelected(allOnPageSelected ? [] : leads.map((l) => l.id));
  const toggleOne = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const getStatusBadgeVariant = (status: LeadStatus) => {
    switch (status) {
      case 'Closed Won': return 'success';
      case 'Proposal Sent':
      case 'Negotiation':
      case 'Qualified': return 'info';
      case 'Contacted':
      case 'New': return 'warning';
      case 'Closed Lost': return 'danger';
      default: return 'default';
    }
  };

  const getFollowUpBadgeVariant = (status: FollowUpStatus) => {
    switch (status) {
      case 'Completed': return 'success';
      case 'Scheduled': return 'info';
      case 'Pending': return 'warning';
      case 'No Answer':
      case 'Needs Reschedule': return 'danger';
      default: return 'default';
    }
  };

  return (
    <div className="space-y-8">
      <SupportWarningBanner />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Lead Management Directory</h1>
          <p className="text-slate-400 text-sm mt-1">Track inbound prospects, assigned services, follow-up dates, and activity remarks.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button variant="secondary" onClick={() => setDistributeOpen(true)} className="flex items-center gap-2">
              <Wand2 className="w-4 h-4" />
              <span>Auto-distribute</span>
            </Button>
          )}
          {!isSupport && (
            <Button
              variant="primary"
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 shadow-lg shadow-indigo-600/20"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Import / Add Leads</span>
            </Button>
          )}
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{toast}</div>
      )}

      {/* Leads Table Card */}
      <Card className="overflow-hidden p-0 border-slate-800/80">
        <div className="p-4 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-auto">
            {isRep ? 'My Leads' : 'Total Leads'} ({total})
          </span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, phone, email"
              className="pl-8 pr-3 py-2 w-64 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100 text-xs"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
          {canManage && (
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="px-3 py-2 bg-slate-950/90 border border-slate-800 rounded-lg text-slate-100 text-xs"
            >
              <option value="">All employees</option>
              <option value="unassigned">Unassigned</option>
              {employees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
          {canManage && selected.length > 0 && (
            <Button size="sm" onClick={() => setAssignOpen(true)} className="flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Assign {selected.length} selected</span>
            </Button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading leads directory...</div>
        ) : (
          <>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-sm whitespace-nowrap min-w-[1600px]">
                <thead className="bg-slate-950/80 border-b border-slate-800/80 text-slate-400">
                  <tr>
                    {canManage && (
                      <th className="px-4 py-3.5 w-10">
                        <input type="checkbox" aria-label="Select all leads on this page" checked={allOnPageSelected} onChange={toggleAll} />
                      </th>
                    )}
                    <th className="px-5 py-3.5 font-medium">Company Name</th>
                    <th className="px-5 py-3.5 font-medium">User Name</th>
                    <th className="px-5 py-3.5 font-medium">Email</th>
                    <th className="px-5 py-3.5 font-medium">Phone Number</th>
                    <th className="px-5 py-3.5 font-medium">Lead Status</th>
                    <th className="px-5 py-3.5 font-medium">Services</th>
                    <th className="px-5 py-3.5 font-medium">Lead Assign Date</th>
                    <th className="px-5 py-3.5 font-medium">Last Follow Date</th>
                    <th className="px-5 py-3.5 font-medium">Follow-Up Status</th>
                    <th className="px-5 py-3.5 font-medium">Assigned To</th>
                    <th className="px-5 py-3.5 font-medium">Last Call</th>
                    <th className="px-5 py-3.5 font-medium">Remark</th>
                    <th className="px-5 py-3.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {leads.map((lead: any) => (
                    <tr key={lead.id} className="hover:bg-slate-800/30 transition-colors">
                      {canManage && (
                        <td className="px-4 py-4">
                          <input type="checkbox" aria-label={`Select ${lead.companyName}`} checked={selected.includes(lead.id)} onChange={() => toggleOne(lead.id)} />
                        </td>
                      )}
                      <td className="px-5 py-4 font-semibold text-slate-200">
                        <Link href={lead.id ? `/leads/${lead.id}` : '#'} className="hover:text-indigo-400 flex items-center gap-2.5">
                          <Building2 className="w-4 h-4 text-indigo-400 shrink-0" />
                          <span>{lead.companyName}</span>
                        </Link>
                      </td>
                      <td className="px-5 py-4 text-slate-200">
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{lead.userName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-cyan-400 font-mono text-xs">
                        <div className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                          <span>{lead.email}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-300 font-mono text-xs">
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{lead.phoneNumber}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={getStatusBadgeVariant(lead.leadStatus)}>{lead.leadStatus}</Badge>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(lead.services || []).map((svc: string, i: number) => (
                            <span key={i} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                              <Tag className="w-2.5 h-2.5" />
                              {svc}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-400 text-xs font-mono">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>{lead.leadAssignDate}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-400 text-xs font-mono">
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>{lead.lastFollowDate}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={getFollowUpBadgeVariant(lead.followUpStatus)}>{lead.followUpStatus}</Badge>
                      </td>
                      <td className="px-5 py-4 text-xs">
                        {lead.assignedToName ? (
                          <span className="text-slate-200">{lead.assignedToName}</span>
                        ) : (
                          <span className="text-amber-400/80">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-300">
                        {lead.callOutcome
                          ? CALL_OUTCOMES.find((o) => o.id === lead.callOutcome)?.label.replace('Connected – ', '✓ ') || lead.callOutcome
                          : <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-5 py-4 text-slate-300 text-xs max-w-xs truncate">
                        <div className="flex items-center gap-2" title={lead.remark}>
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{lead.remark}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        {!isSupport && (
                          <button
                            onClick={() => setCallLead(lead)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 mr-2 bg-emerald-600/15 hover:bg-emerald-600/30 border border-emerald-500/30 rounded-lg text-xs font-semibold text-emerald-300 transition-all"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>Log call</span>
                          </button>
                        )}
                        <Link
                          href={lead.id ? `/leads/${lead.id}` : '#'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-lg text-xs font-semibold text-indigo-300 hover:text-white transition-all"
                        >
                          {isSupport ? (
                            <><Eye className="w-3.5 h-3.5" /><span>View Details</span></>
                          ) : (
                            <><Edit3 className="w-3.5 h-3.5" /><span>Edit Details</span></>
                          )}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={total}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </Card>

      {/* Modal rendered outside Card to avoid layout issues */}
      <ImportLeadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={loadLeads}
      />
      {assignOpen && (
        <AssignModal
          leadIds={selected}
          employees={employees}
          onClose={() => setAssignOpen(false)}
          onDone={(msg) => { showToast(msg); loadLeads(); }}
        />
      )}
      {distributeOpen && (
        <AutoDistributeModal
          employees={employees}
          onClose={() => setDistributeOpen(false)}
          onDone={(msg) => { showToast(msg); loadLeads(); }}
        />
      )}
      {callLead && <CallLogModal lead={callLead} onClose={() => setCallLead(null)} onDone={loadLeads} />}
    </div>
  );
}
