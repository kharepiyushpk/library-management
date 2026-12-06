import { Button } from '@/components/ui/button';
import { logoutAction } from './actions';

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="secondary" className="w-full">
        Log out
      </Button>
    </form>
  );
}
