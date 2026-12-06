import { LogoutButton } from '@/features/auth/logout-button';
import { requireSession } from '@/lib/session';

export async function UserMenu() {
  const { user, library } = await requireSession();
  return (
    <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <div className="text-sm">
        <p className="font-medium">{user.name}</p>
        <p className="text-zinc-500">{library.name}</p>
      </div>
      <LogoutButton />
    </div>
  );
}
