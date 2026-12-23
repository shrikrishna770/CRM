import { NextResponse } from 'next/server';
import { DealService } from '@/services/dealService';
import { LeadLogService } from '@/services/leadLogService';
import { LeadService } from '@/services/leadService';
import { requireUser } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (auth.error) return auth.error;
    let deals = await DealService.getDeals();
    // Sales reps only see the deals they created
    if (auth.user.role === 'sales_rep') deals = deals.filter((d) => d.ownerId === auth.user.id);
    return NextResponse.json({ deals });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to fetch deals' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;
    const body = await request.json();
    const { role: _ignored, ...dealData } = body;

    if (dealData.leadId && user.role === 'sales_rep') {
      const lead = await LeadService.getLeadById(dealData.leadId);
      if (!lead || lead.assignedTo !== user.id) {
        return NextResponse.json({ message: 'You can only convert leads assigned to you' }, { status: 403 });
      }
    }

    if (!dealData.title || !dealData.value) {
      return NextResponse.json(
        { message: 'Deal title and value are required' },
        { status: 400 }
      );
    }

    const newDeal = await DealService.createDeal({
      title: dealData.title,
      value: Number(dealData.value) || 0,
      currency: dealData.currency || 'USD',
      stage: dealData.stage || 'closed_won',
      companyName: dealData.companyName || '',
      userName: dealData.userName || '',
      email: dealData.email || '',
      phoneNumber: dealData.phoneNumber || '',
      leadId: dealData.leadId,
      ownerId: user.id, // the signed-in employee owns the deal (not client-supplied)
      probability: dealData.probability ?? 100,
      expectedCloseDate: dealData.expectedCloseDate || new Date().toISOString(),
    });

    if (dealData.leadId) {
      await LeadLogService.createLog({
        leadId: dealData.leadId,
        type: 'deal_converted',
        creatorId: user.id,
        creatorRole: user.role,
        creatorName: user.name,
        description: `Converted lead into sales deal: ${dealData.title}`,
        details: `Value: $${dealData.value}`,
      });
    }

    return NextResponse.json({
      message: 'Deal created successfully',
      deal: newDeal,
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to create deal' },
      { status: 500 }
    );
  }
}
