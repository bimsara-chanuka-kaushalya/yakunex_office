import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Executive Neo-Luxury Studio Bento Card with architectural hairline & specular top edge. */
export function Card({
  className,
  hoverable = false,
  children,
}: {
  className?: string;
  hoverable?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'studio-bento rounded-[22px] transition-[transform,box-shadow,border-color] duration-300 ease-spring',
        hoverable && 'hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-lift',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  badge,
  action,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-4 px-5 pb-3.5 pt-5 sm:px-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h2 className="font-display text-[16px] font-semibold tracking-tight text-ink sm:text-[17px]">
            {title}
          </h2>
          {badge}
        </div>
        {description && <p className="mt-1 text-[12.5px] leading-snug text-muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function StatCard({
  label,
  value,
  hint,
  trend,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  trend?: { value: string; positive?: boolean };
  icon: ReactNode;
}) {
  return (
    <Card hoverable className="overflow-hidden p-5">
      <div className="flex items-center justify-between gap-2.5">
        <p className="line-clamp-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
          {label}
        </p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-gold/25 bg-gold/12 text-gold-strong shadow-2xs dark:text-gold [&_svg]:h-4 [&_svg]:w-4">
          {icon}
        </span>
      </div>
      <div className="mt-3.5 flex flex-wrap items-baseline gap-2.5">
        <p className="font-display text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
          {value}
        </p>
        {trend && (
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold',
              trend.positive
                ? 'border-success/25 bg-success/10 text-success'
                : 'border-danger/25 bg-danger/10 text-danger',
            )}
          >
            {trend.value}
          </span>
        )}
      </div>
      {hint && <p className="mt-2.5 truncate text-xs text-muted">{hint}</p>}
    </Card>
  );
}
