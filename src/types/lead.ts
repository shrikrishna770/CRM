export type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Proposal Sent' | 'Negotiation' | 'Closed Won' | 'Closed Lost';
export type FollowUpStatus = 'Pending' | 'Scheduled' | 'Completed' | 'No Answer' | 'Needs Reschedule';

export type CallOutcome =
  | 'connected'
  | 'callback_requested'
  | 'no_answer'
  | 'busy'
  | 'switched_off'
  | 'wrong_number';

export interface Lead {
  id: string;
  companyName: string;
  userName: string;
  email: string;
  phoneNumber: string;
  leadStatus: LeadStatus;
  services: string[];
  leadAssignDate: string;
  lastFollowDate: string;
  followUpStatus: FollowUpStatus;
  remark: string;
  assignedTo?: string;
  assignedToName?: string;
  assignedAt?: string;
  callOutcome?: CallOutcome | '';
  createdAt: string;
  updatedAt: string;
}
