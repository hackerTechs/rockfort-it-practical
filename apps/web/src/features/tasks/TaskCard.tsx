import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarClock, GitBranch, MessageSquare, Users } from 'lucide-react';
import { TaskPriority, type TaskDTO } from '@rockfort/shared';
import { cn, formatDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

const PRIORITY: Record<string, { variant: 'secondary' | 'default' | 'warning' | 'destructive'; label: string }> = {
  [TaskPriority.LOW]: { variant: 'secondary', label: 'Low' },
  [TaskPriority.MEDIUM]: { variant: 'default', label: 'Medium' },
  [TaskPriority.HIGH]: { variant: 'warning', label: 'High' },
  [TaskPriority.URGENT]: { variant: 'destructive', label: 'Urgent' },
};

export function TaskCard({ task, overlay }: { task: TaskDTO; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style = { transform: CSS.Translate.toString(transform), transition };
  const prio = PRIORITY[task.priority];
  const overdue = task.dueDate && new Date(task.dueDate) < new Date();

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'cursor-grab rounded-md border bg-card p-3 shadow-sm transition-shadow active:cursor-grabbing',
        isDragging && !overlay && 'opacity-40',
        overlay && 'rotate-2 shadow-lg',
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-sm font-medium leading-snug">{task.title}</p>
        <Badge variant={prio.variant} className="shrink-0">
          {prio.label}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {task.dueDate && (
          <span className={cn('flex items-center gap-1', overdue && 'text-destructive')}>
            <CalendarClock className="h-3 w-3" /> {formatDate(task.dueDate)}
          </span>
        )}
        {task.assignees.length > 0 && (
          <span className="flex items-center gap-1">
            <Users className="h-3 w-3" /> {task.assignees.length}
          </span>
        )}
        {task.dependencies.length > 0 && (
          <span className="flex items-center gap-1" title="Has prerequisites">
            <GitBranch className="h-3 w-3" /> {task.dependencies.length}
          </span>
        )}
        {task.comments.length > 0 && (
          <span className="flex items-center gap-1">
            <MessageSquare className="h-3 w-3" /> {task.comments.length}
          </span>
        )}
      </div>
    </div>
  );
}
