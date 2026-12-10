import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { SocketEvents, TASK_COLUMNS, TaskStatus, type TaskDTO } from '@rockfort/shared';
import { api, apiError } from '@/lib/api';
import { joinProjectRoom, leaveProjectRoom } from '@/lib/socket';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { Spinner } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Column } from './Column';
import { TaskCard } from './TaskCard';
import { CreateTaskDialog } from './CreateTaskDialog';

type Board = Record<string, TaskDTO[]>;

const COLUMN_LABELS: Record<string, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  REVIEW: 'Review',
  DONE: 'Done',
};

function groupByColumn(tasks: TaskDTO[]): Board {
  const board: Board = Object.fromEntries(TASK_COLUMNS.map((c) => [c, []]));
  for (const t of [...tasks].sort((a, b) => a.rank.localeCompare(b.rank))) {
    (board[t.status] ??= []).push(t);
  }
  return board;
}

export function BoardPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [board, setBoard] = useState<Board>({});
  const [activeTask, setActiveTask] = useState<TaskDTO | null>(null);

  const { data, isLoading } = useQuery<TaskDTO[]>({
    queryKey: ['board', projectId],
    queryFn: async () => (await api.get(`/tasks/board/${projectId}`)).data,
    enabled: !!projectId,
  });

  // Rebuild local board whenever the authoritative data changes.
  useEffect(() => {
    if (data) setBoard(groupByColumn(data));
  }, [data]);

  // Join the project's live room; leave on unmount. Any task event for this
  // project re-syncs the board (authoritative state wins over optimistic).
  useEffect(() => {
    if (!projectId) return;
    joinProjectRoom(projectId);
    return () => leaveProjectRoom(projectId);
  }, [projectId]);

  const resync = () => qc.invalidateQueries({ queryKey: ['board', projectId] });
  useSocketEvent(SocketEvents.TASK_CREATED, resync);
  useSocketEvent(SocketEvents.TASK_UPDATED, resync);
  useSocketEvent(SocketEvents.TASK_MOVED, resync);
  useSocketEvent(SocketEvents.TASK_DELETED, resync);
  useSocketEvent(SocketEvents.COMMENT_ADDED, resync);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const findColumn = (taskId: string): string | undefined =>
    TASK_COLUMNS.find((col) => board[col]?.some((t) => t.id === taskId));

  const onDragStart = (e: DragStartEvent) => {
    const col = findColumn(String(e.active.id));
    setActiveTask(board[col ?? '']?.find((t) => t.id === e.active.id) ?? null);
  };

  // Move the dragged card across columns in local state as the pointer hovers.
  const onDragOver = (e: DragOverEvent) => {
    const activeId = String(e.active.id);
    const overId = String(e.over?.id ?? '');
    if (!overId) return;
    const from = findColumn(activeId);
    const to = TASK_COLUMNS.includes(overId as TaskStatus) ? overId : findColumn(overId);
    if (!from || !to || from === to) return;

    setBoard((prev) => {
      const task = prev[from].find((t) => t.id === activeId);
      if (!task) return prev;
      const overIndex = prev[to].findIndex((t) => t.id === overId);
      const insertAt = overIndex >= 0 ? overIndex : prev[to].length;
      return {
        ...prev,
        [from]: prev[from].filter((t) => t.id !== activeId),
        [to]: [...prev[to].slice(0, insertAt), task, ...prev[to].slice(insertAt)],
      };
    });
  };

  // Persist the final position with neighbour ranks + optimistic rollback.
  const onDragEnd = async (e: DragEndEvent) => {
    const activeId = String(e.active.id);
    setActiveTask(null);
    const column = findColumn(activeId);
    if (!column || !projectId) return;

    const list = board[column];
    const index = list.findIndex((t) => t.id === activeId);
    const task = list[index];
    const beforeRank = index > 0 ? list[index - 1].rank : undefined;
    const afterRank = index < list.length - 1 ? list[index + 1].rank : undefined;

    try {
      await api.post(`/tasks/${activeId}/move`, {
        status: column,
        beforeRank,
        afterRank,
        version: task.version,
      });
      resync();
    } catch (err) {
      toast.error(apiError(err, 'Move rejected'));
      resync(); // roll back to authoritative state
    }
  };

  const columns = useMemo(() => TASK_COLUMNS, []);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon">
            <Link to={`/projects/${projectId}`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold">Task board</h1>
            <p className="text-xs text-muted-foreground">
              Drag cards between columns · changes sync live · dependencies enforced
            </p>
          </div>
        </div>
        {projectId && <CreateTaskDialog projectId={projectId} onCreated={resync} />}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <div className="flex flex-1 gap-4 overflow-x-auto pb-3 scrollbar-thin">
          {columns.map((col) => (
            <Column key={col} id={col} label={COLUMN_LABELS[col]} count={board[col]?.length ?? 0}>
              <SortableContext items={(board[col] ?? []).map((t) => t.id)} strategy={verticalListSortingStrategy}>
                {(board[col] ?? []).map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </SortableContext>
            </Column>
          ))}
        </div>
        <DragOverlay>{activeTask ? <TaskCard task={activeTask} overlay /> : null}</DragOverlay>
      </DndContext>
    </div>
  );
}
