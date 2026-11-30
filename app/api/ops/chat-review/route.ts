import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { readReview, REVIEW_DAYS } from '@/lib/review-log';

// Weekly guardrail review data for the Guardrail Agent (Authorization: Bearer CRON_SECRET). Returns the
// last 7 days of counts: chat messages answered, and refusals by rule (chat and saved fields) and saves the purpose check could not check. No message
// text, names or health details. Printed only to this private repo's workflow log. Modeled on Cleary
// Trading's /api/ops/chet-review, with counts instead of text because this app holds health data.
export const dynamic = 'force-dynamic';

function authorized(req: NextRequest): boolean {
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const t = process.env.CRON_SECRET || '';
  return t.length >= 16 && given.length === t.length && timingSafeEqual(Buffer.from(given), Buffer.from(t));
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const days = Math.min(REVIEW_DAYS, Math.max(1, Number(req.nextUrl.searchParams.get('days')) || 7));
  const perDay = await readReview(days);
  const answered = perDay.reduce((n, d) => n + d.answered, 0);
  const flagged = perDay.reduce<Record<string, number>>((m, d) => {
    for (const [k, v] of Object.entries(d.flagged)) m[k] = (m[k] || 0) + v;
    return m;
  }, {});
  return NextResponse.json({ days, answered, flagged, perDay });
}
