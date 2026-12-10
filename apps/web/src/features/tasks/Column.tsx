import type { ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { cn } from '@/lib/utils';

export function Column({
  id,
  label,
  count,
  children,
}: {
  id: string;
  label: string;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div className="flex w-72 shrink-0 flex-col rounded-lg bg-card/40">
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="text-sm font-semibold">{label}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{count}</span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-[120px] flex-1 flex-col gap-2 overflow-y-auto p-2 transition-colors scrollbar-thin',
          isOver && 'bg-primary/5 ring-1 ring-inset ring-primary/30',
        )}
      >
        {children}
      </div>
    </div>
  );
}
