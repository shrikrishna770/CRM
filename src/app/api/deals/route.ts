import { NextResponse } from 'next/server';
import { DealService } from '@/services/dealService';
import { LeadLogService } from '@/services/leadLogService';
import { LeadService } from '@/services/leadService';
import { requireUser } from '@/lib/session';
import { DEAL_STAGE_IDS } from '@/lib/validation';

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

    const value = Number(dealData.value);
    const probability = dealData.probability === undefined ? 100 : Number(dealData.probability);
    if (dealData.stage && !DEAL_STAGE_IDS.includes(dealData.stage)) {
      return NextResponse.json({ message: 'Invalid deal stage' }, { status: 400 });
    }
    if (dealData.value !== undefined && (!Number.isFinite(value) || value < 0)) {
      return NextResponse.json({ message: 'Deal value must be a positive number' }, { status: 400 });
    }
    if (!Number.isFinite(probability) || probability < 0 || probability > 100) {
      return NextResponse.json({ message: 'Probability must be between 0 and 100' }, { status: 400 });
    }
    if (typeof dealData.title === 'string' && dealData.title.length > 300) {
      return NextResponse.json({ message: 'Deal title is too long' }, { status: 400 });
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
