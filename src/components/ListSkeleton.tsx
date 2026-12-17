type Variant = 'items' | 'stock' | 'branch' | 'history' | 'table' | 'dashboard' | 'store';
type Props = { variant?: Variant; rows?: number; label?: string };
export function ListSkeleton({ variant = 'items', rows = 3, label = 'กำลังโหลดข้อมูล…' }: Props) {
  const table = variant === 'table' || variant === 'dashboard';
  return (
    <div role="status" aria-busy="true" data-skeleton={variant} className="w-full space-y-3">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
        {['stock', 'store'].includes(variant) && (
          <div className="space-y-5 rounded-3xl bg-emerald-900/15 p-5">
            <div className="h-4 w-1/2 rounded bg-emerald-900/15" />
            <div className="h-16 rounded-xl bg-white/65" />
          </div>
        )}
        {['dashboard', 'stock'].includes(variant) && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-200 md:h-28" />
            ))}
          </div>
        )}
        {Array.from({ length: rows }, (_, i) =>
          table ? (
            <div key={i} className="grid grid-cols-5 gap-5 border-b border-slate-100 px-3 py-4">
              {[1, 2, 3, 4, 5].map((j) => (
                <div key={j} className="h-3 rounded bg-slate-200" />
              ))}
            </div>
          ) : (
            <div
              key={i}
              className={
                'flex items-center gap-3 rounded-2xl border border-slate-100 bg-white ' +
                (variant === 'branch' ? 'p-2' : 'p-4')
              }
            >
              <div
                className={
                  'shrink-0 bg-slate-200 ' +
                  (variant === 'branch' ? 'size-7 rounded-full' : 'size-12 rounded-xl')
                }
              />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-200" />
                <div className="h-2 w-1/2 rounded bg-slate-200" />
                {variant === 'history' && <div className="h-4 w-2/3 rounded bg-slate-100" />}
              </div>
              <div className="h-5 w-12 rounded-full bg-emerald-100" />
            </div>
          ),
        )}
      </div>
    </div>
  );
}
