import { requireSession } from '@/lib/session';
import { DashboardNav } from './dashboard-nav';

/** The menu with only the links the signed-in user's role can use. */
export async function NavForUser() {
  const { user, platformAdmin } = await requireSession();
  return <DashboardNav role={user.role} platformAdmin={platformAdmin} />;
}
