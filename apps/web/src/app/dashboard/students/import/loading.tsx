import { PageSkeleton } from '@/components/ui/page-skeleton';

// Lets navigations into this segment show instantly while its data streams in.
export default function Loading() {
  return <PageSkeleton />;
}
