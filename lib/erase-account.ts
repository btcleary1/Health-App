import { deleteUser } from './users';
import { r2Del, r2List } from './r2';
import { deleteCredentialsForUser } from './webauthn-store';

// Everything the Privacy Policy says is erased with an account: health records, uploaded files,
// passkeys and the user record. Used by "Delete My Account" and by the admin's "remove user".
export async function eraseAccount(userId: string): Promise<void> {
  if (!/^[\w-]+$/.test(userId)) throw new Error('Bad user id.');
  const healthKeys = await r2List(`health-data/${userId}/`);
  if (healthKeys.length > 0) await r2Del(healthKeys);

  await deleteCredentialsForUser(userId);

  const uploadKeys = await r2List(`health-uploads/${userId}/`);
  if (uploadKeys.length > 0) await r2Del(uploadKeys);

  await deleteUser(userId);
}
