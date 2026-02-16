// Skeleton loaders for better perceived performance

export function CardSkeleton() {
  return (
    <div className="animate-pulse rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="mb-4 h-4 w-3/4 rounded bg-slate-200"></div>
      <div className="space-y-2">
        <div className="h-3 w-full rounded bg-slate-100"></div>
        <div className="h-3 w-5/6 rounded bg-slate-100"></div>
      </div>
    </div>
  );
}

export function TaskSkeleton() {
  return (
    <div className="animate-pulse rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <div className="mb-2 h-4 w-3/4 rounded bg-slate-200"></div>
          <div className="h-3 w-1/2 rounded bg-slate-100"></div>
        </div>
        <div className="h-8 w-20 rounded bg-slate-200"></div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="animate-pulse rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-4">
            <div className="h-10 w-10 rounded-full bg-slate-200"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-slate-200"></div>
              <div className="h-3 w-1/4 rounded bg-slate-100"></div>
            </div>
            <div className="h-6 w-20 rounded bg-slate-200"></div>
          </div>
        </div>
      ))}
    </div>
  );
}

