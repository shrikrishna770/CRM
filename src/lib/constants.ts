export const APP_NAME = 'CRM Workspace';

export const NAV_ITEMS = [
  { name: 'Dashboard', href: '/dashboard', icon: 'LayoutDashboard' },
  { name: 'Contacts', href: '/contacts', icon: 'Users' },
  { name: 'Companies', href: '/companies', icon: 'Building2' },
  { name: 'Deals', href: '/deals', icon: 'Kanban' },
  { name: 'Leads', href: '/leads', icon: 'UserPlus' },
  { name: 'Tasks', href: '/tasks', icon: 'CheckSquare' },
  { name: 'Performance', href: '/reports', icon: 'BarChart3' },
  { name: 'User Roles', href: '/admin/users', icon: 'ShieldCheck' },
  { name: 'Settings', href: '/settings', icon: 'Settings' },
];

export const USER_ROLES = [
  { id: 'admin', label: 'Admin', description: 'Full access to all CRM resources & settings' },
  { id: 'manager', label: 'Manager', description: 'Can manage pipeline, deals, and reports' },
  { id: 'sales_rep', label: 'Sales Rep', description: 'Can manage contacts, deals, and tasks' },
  { id: 'support', label: 'Support', description: 'Read-only view of customer accounts' },
  { id: 'pending', label: 'Pending Approval', description: 'Access requested, awaiting administrator review' },
] as const;



export const DEAL_STAGES = [
  { id: 'qualification', label: 'Qualification' },
  { id: 'needs_analysis', label: 'Needs Analysis' },
  { id: 'proposal', label: 'Proposal Sent' },
  { id: 'negotiation', label: 'In Negotiation' },
  { id: 'closed_won', label: 'Closed Won' },
  { id: 'closed_lost', label: 'Closed Lost' },
] as const;

// A call counts as "connected" when the employee actually spoke to the lead.
export const CALL_OUTCOMES = [
  { id: 'connected', label: 'Connected – spoke to lead', connected: true },
  { id: 'callback_requested', label: 'Connected – callback requested', connected: true },
  { id: 'no_answer', label: 'No answer', connected: false },
  { id: 'busy', label: 'Busy', connected: false },
  { id: 'switched_off', label: 'Switched off / unreachable', connected: false },
  { id: 'wrong_number', label: 'Wrong number', connected: false },
] as const;

export const CONNECTED_OUTCOME_IDS: string[] = CALL_OUTCOMES.filter((o) => o.connected).map((o) => o.id);

// Roles that can be given leads to work on.
export const ASSIGNABLE_ROLES = ['sales_rep', 'manager', 'admin'] as const;
