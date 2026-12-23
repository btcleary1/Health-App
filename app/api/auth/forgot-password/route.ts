import { HUMAN_CHECK_FAILED, isBotTrap, verifyHuman } from '@/lib/turnstile';
import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { getUserByEmail } from '@/lib/users';
import { createResetCode } from '@/lib/reset-tokens';
import { checkRateLimit, recordFailure } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    await checkRateLimit(ip, 5, 'forgot-password');
    const { email, turnstile, website } = await req.json();
    if (isBotTrap(website)) return NextResponse.json({ success: true });
    if (!(await verifyHuman(turnstile, ip))) return NextResponse.json({ error: HUMAN_CHECK_FAILED }, { status: 400 });
    if (!email) return NextResponse.json({ error: 'Email is required.' }, { status: 400 });

    // Every request counts, so the limit never shows which emails have accounts.
    await recordFailure(ip, 5, 'forgot-password');

    // Always return success even if email not found (prevents user enumeration)
    const user = await getUserByEmail(email);
    if (!user) return NextResponse.json({ success: true });

    const code = await createResetCode(email);

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: 'Cleary Health <onboarding@resend.dev>',
      to: email,
      subject: 'Your Cleary Health password reset code',
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #111827; margin-bottom: 8px;">Password Reset</h2>
          <p style="color: #6b7280; margin-bottom: 24px;">
            Use the code below to reset your Cleary Health password. It expires in 15 minutes.
          </p>
          <div style="background: #f3f4f6; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #111827;">${code}</span>
          </div>
          <p style="color: #9ca3af; font-size: 13px;">
            If you didn't request this, you can safely ignore this email. Your password won't change.
          </p>
        </div>
      `,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('Too many')) {
      return NextResponse.json({ error: msg }, { status: 429 });
    }
    return NextResponse.json({ error: 'An error occurred. Please try again.' }, { status: 500 });
  }
}
