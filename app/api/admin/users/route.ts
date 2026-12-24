import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/session';
import { getAllUsers, updateUserRole, approveUser, getUserById } from '@/lib/users';
import { eraseAccount } from '@/lib/erase-account';
import { sendWelcomeEmail } from '@/lib/email';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }
  const users = await getAllUsers();
  return NextResponse.json({ users });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }
  const { userId, role, approve } = await req.json();
  if (approve === true) {
    if (!userId || !(await approveUser(userId))) {
      return NextResponse.json({ error: 'No pending account with that id.' }, { status: 400 });
    }
    const approved = await getUserById(userId);
    if (approved) await sendWelcomeEmail(approved.email, approved.name).catch(() => {});
    return NextResponse.json({ success: true });
  }
  if (!userId || !['admin', 'user'].includes(role)) {
    return NextResponse.json({ error: 'userId and valid role required.' }, { status: 400 });
  }
  if (userId === session.userId) {
    return NextResponse.json({ error: 'You cannot change your own role.' }, { status: 400 });
  }
  await updateUserRole(userId, role);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }
  const { userId } = await req.json();
  if (!userId) return NextResponse.json({ error: 'userId required.' }, { status: 400 });
  if (userId === session.userId) {
    return NextResponse.json({ error: 'You cannot delete your own account.' }, { status: 400 });
  }
  await eraseAccount(userId);
  return NextResponse.json({ success: true });
}
