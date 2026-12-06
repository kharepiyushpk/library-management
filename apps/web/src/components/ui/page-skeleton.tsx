/** Placeholder shown while a page's data loads (used by loading.tsx files). */
export function PageSkeleton({ blocks = 2 }: { blocks?: number }) {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true" aria-label="Loading">
      {Array.from({ length: blocks }, (_, index) => (
        <div
          key={index}
          className="h-40 rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
        />
      ))}
    </div>
  );
}
