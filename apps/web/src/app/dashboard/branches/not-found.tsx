import Link from 'next/link';
import { Card } from '@/components/ui/card';

export default function BranchNotFound() {
  return (
    <Card title="Branch not available">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        This branch does not exist, or you are not assigned to it. The owner can assign branches on
        the Staff page.
      </p>
      <Link
        href="/dashboard/branches"
        className="mt-4 inline-block text-sm font-medium underline underline-offset-4"
      >
        Back to branches
      </Link>
    </Card>
  );
}
