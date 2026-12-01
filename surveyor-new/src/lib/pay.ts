import { supabase } from './supabase';

// What a surveyor will be paid for a job, shown BEFORE they claim it
// (Trevor, 16 Nov 2026). Same maths as the claim_job database function:
// (1 + on-site hours x tree band) x the surveyor's own hourly rate, plus their
// share of the urgency fee (Settings, 25% to start: Trevor, 30 Nov 2026). If
// the office has already set a figure on the job (surveyor_pay_amount), that wins.
const BAND_INDEX: Record<string, number> = { '1-20': 1, '21-40': 2, '41-60': 3, '61-80': 4, '81-100': 5 };

export interface PayContext {
  hourlyRate: number | null;
  hoursPerBand: Record<string, number>;
  hoursOnSite: Record<string, number>;
  urgencySharePct: number;
  surchargeByTier: Record<string, number>;
}

export async function loadPayContext(surveyorId: string | null): Promise<PayContext> {
  const [{ data: types }, { data: me }, { data: settings }, { data: tiers }] = await Promise.all([
    supabase.from('survey_types').select('survey_type,hours_per_band,hours_on_site'),
    surveyorId ? supabase.from('surveyors').select('hourly_rate').eq('id', surveyorId).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('pricing_settings').select('surveyor_urgency_share_pct').limit(1).maybeSingle(),
    supabase.from('deadline_surcharges').select('tier,surcharge'),
  ]);
  const surchargeByTier: Record<string, number> = {};
  (tiers || []).forEach((t: any) => { surchargeByTier[t.tier] = Number(t.surcharge) || 0; });
  // Before the 20261130002 migration the column doesn't exist: no share.
  const urgencySharePct = Number((settings as any)?.surveyor_urgency_share_pct) || 0;
  const hoursPerBand: Record<string, number> = {};
  const hoursOnSite: Record<string, number> = {};
  (types || []).forEach((t: any) => {
    hoursPerBand[t.survey_type] = Number(t.hours_per_band);
    hoursOnSite[t.survey_type] = Number(t.hours_on_site);
  });
  return { hourlyRate: (me as any)?.hourly_rate != null ? Number((me as any).hourly_rate) : null, hoursPerBand, hoursOnSite, urgencySharePct, surchargeByTier };
}

export function payFor(
  job: { survey_type: string; surveyor_pay_amount?: number | null; urgency_surcharge?: number | null; deadline_tier?: string | null },
  band: string | null | undefined,
  ctx: PayContext,
): number | null {
  if (job.surveyor_pay_amount) return Number(job.surveyor_pay_amount);
  if (!ctx.hourlyRate) return null;
  const idx = band ? BAND_INDEX[band] : undefined;
  const hours = idx && ctx.hoursPerBand[job.survey_type]
    ? ctx.hoursPerBand[job.survey_type] * idx
    : ctx.hoursOnSite[job.survey_type] ?? 1;
  // CRM jobs carry their urgency fee; website jobs use their deadline option's.
  const fee = job.urgency_surcharge != null
    ? Number(job.urgency_surcharge)
    : (job.deadline_tier ? ctx.surchargeByTier[job.deadline_tier] || 0 : 0);
  const share = fee * ctx.urgencySharePct / 100;
  return Math.round(((1 + hours) * ctx.hourlyRate + share) * 100) / 100;
}
