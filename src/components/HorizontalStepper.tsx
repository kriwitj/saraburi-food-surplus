import { Check } from 'lucide-react';

export function HorizontalStepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol role="list" aria-label="ขั้นตอนการทำรายการ" className="flex shrink-0 items-center gap-2 pr-1">
      {steps.map((name, index) => {
        const number = index + 1;
        const complete = number < current;
        const active = number === current;
        return (
          <li
            key={name}
            aria-current={active ? 'step' : undefined}
            className="relative"
          >
            {index > 0 && (
              <span
                aria-hidden
                className={`absolute top-1/2 right-full h-px w-2 -translate-y-1/2 ${number <= current ? 'bg-emerald-300' : 'bg-white/30'}`}
              />
            )}
            <span
              aria-hidden
              className={`relative grid size-5 place-items-center rounded-full text-[10px] font-semibold tabular-nums ${complete ? 'bg-emerald-300 text-emerald-950' : active ? 'bg-white text-emerald-950 ring-2 ring-white/30' : 'border border-white/30 bg-white/10 text-emerald-50'}`}
            >
              {complete ? <Check size={12} strokeWidth={2.5} /> : number}
            </span>
            <span className="sr-only">
              ขั้นตอนที่ {number}/{steps.length} {name}{complete ? ' เสร็จแล้ว' : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
