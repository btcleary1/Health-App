import { getAllUsers } from './users';
import { sendSignupNotice } from './email';

/** Email the admins about a new pending account. Never blocks or fails the sign-up. */
export async function notifyAdmins(name: string, email: string): Promise<void> {
  try {
    const admins = (await getAllUsers()).filter(u => u.role === 'admin').map(u => u.email);
    await sendSignupNotice(admins, name, email);
  } catch { /* the account still shows as pending in Settings */ }
}
