import { Button } from '@/components/ui/button';
import { getT } from '@/lib/i18n/server';
import { logoutAction } from './actions';

export async function LogoutButton() {
  const t = await getT();
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="secondary" className="w-full">
        {t('Log out')}
      </Button>
    </form>
  );
}
