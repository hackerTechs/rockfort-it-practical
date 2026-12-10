import * as React from 'react';
import { cn } from '@/lib/utils';

export const Skeleton = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />
);

export const Spinner = ({ className }: { className?: string }) => (
  <div
    className={cn(
      'h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary',
      className,
    )}
  />
);

/** A simple progress bar. */
export function Progress({ value, className }: { value: number; className?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  const tone = clamped >= 100 ? 'bg-success' : clamped >= 50 ? 'bg-primary' : 'bg-warning';
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full transition-all', tone)} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <div
    className={cn(
      'flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary',
      className,
    )}
  >
    {name
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()}
  </div>
);

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';
