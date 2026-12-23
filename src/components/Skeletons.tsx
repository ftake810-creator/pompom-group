export function VideoCardSkeleton() {
  return (
    <div className="space-y-3">
      <div className="skeleton-shimmer aspect-video w-full rounded-xl" />
      <div className="space-y-2 px-0.5">
        <div className="skeleton-shimmer h-4 w-4/5 rounded-md" />
        <div className="skeleton-shimmer h-3 w-3/5 rounded-md" />
      </div>
    </div>
  );
}

export function VideoGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <VideoCardSkeleton key={i} />
      ))}
    </div>
  );
}
