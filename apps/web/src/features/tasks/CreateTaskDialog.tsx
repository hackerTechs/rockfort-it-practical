import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { TaskPriority, type Paginated, type TaskDTO, type UserDTO } from '@rockfort/shared';
import { api, apiError } from '@/lib/api';
import { useCan } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select, Spinner } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/**
 * Create-task form. Posts to POST /tasks with the project id; dependencies can be
 * chosen from the project's existing tasks so the board can enforce the
 * "can't complete before prerequisites" rule.
 */
export function CreateTaskDialog({ projectId, onCreated }: { projectId: string; onCreated: () => void }) {
  const can = useCan();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: TaskPriority.MEDIUM as TaskPriority,
    dueDate: '',
    assignees: [] as string[],
    dependencies: [] as string[],
  });

  const { data: users } = useQuery<Paginated<UserDTO>>({
    queryKey: ['users', 'assignees'],
    queryFn: async () => (await api.get('/users', { params: { limit: 100 } })).data,
    enabled: open,
  });

  const { data: tasks } = useQuery<TaskDTO[]>({
    queryKey: ['board', projectId],
    queryFn: async () => (await api.get(`/tasks/board/${projectId}`)).data,
    enabled: open,
  });

  const create = useMutation({
    mutationFn: async () =>
      api.post('/tasks', {
        projectId,
        title: form.title,
        description: form.description,
        priority: form.priority,
        assignees: form.assignees,
        dependencies: form.dependencies,
        ...(form.dueDate ? { dueDate: form.dueDate } : {}),
      }),
    onSuccess: () => {
      toast.success('Task created');
      qc.invalidateQueries({ queryKey: ['board', projectId] });
      onCreated();
      setOpen(false);
      setForm({ title: '', description: '', priority: TaskPriority.MEDIUM, dueDate: '', assignees: [], dependencies: [] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  if (!can('task:create')) return null;

  const toggle = (key: 'assignees' | 'dependencies', id: string) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id],
    }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> New task
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create task</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
              >
                {Object.values(TaskPriority).map((p) => (
                  <option key={p} value={p}>
                    {p.charAt(0) + p.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Due date</Label>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
          </div>

          {users && users.data.length > 0 && (
            <div className="space-y-1.5">
              <Label>Assignees</Label>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-2">
                {users.data.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggle('assignees', u.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      form.assignees.includes(u.id)
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:border-primary/40'
                    }`}
                  >
                    {u.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tasks && tasks.length > 0 && (
            <div className="space-y-1.5">
              <Label>Depends on (prerequisites)</Label>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-2">
                {tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggle('dependencies', t.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      form.dependencies.includes(t.id)
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:border-primary/40'
                    }`}
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => create.mutate()} disabled={create.isPending || !form.title}>
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
