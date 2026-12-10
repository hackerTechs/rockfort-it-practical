import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, FileUp, KanbanSquare, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  DocumentType,
  MilestoneStatus,
  type DocumentDTO,
  type ExpenseDTO,
  type Paginated,
  type ProjectDTO,
} from '@rockfort/shared';
import { api, apiError } from '@/lib/api';
import { useCan } from '@/hooks/usePermissions';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress, Spinner } from '@/components/ui/misc';

const MILESTONE_VARIANT: Record<string, 'secondary' | 'default' | 'success' | 'warning'> = {
  PENDING: 'secondary',
  IN_PROGRESS: 'default',
  COMPLETED: 'success',
  DELAYED: 'warning',
};

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: project, isLoading } = useQuery<ProjectDTO>({
    queryKey: ['project', id],
    queryFn: async () => (await api.get(`/projects/${id}`)).data,
    enabled: !!id,
  });

  const { data: documents } = useQuery<DocumentDTO[]>({
    queryKey: ['documents', id],
    queryFn: async () => (await api.get(`/documents/project/${id}`)).data,
    enabled: !!id,
  });

  const { data: expenses } = useQuery<Paginated<ExpenseDTO>>({
    queryKey: ['expenses', id],
    queryFn: async () => (await api.get('/expenses', { params: { projectId: id, limit: 50 } })).data,
    enabled: !!id && can('budget:read'),
  });

  const requestCompletion = useMutation({
    mutationFn: async (milestoneId: string) =>
      api.post(`/projects/${id}/milestones/${milestoneId}/request-completion`),
    onSuccess: () => {
      toast.success('Completion requested — sent for approval');
      qc.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('projectId', id!);
      fd.append('type', DocumentType.OTHER);
      return api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => {
      toast.success('Document uploaded');
      qc.invalidateQueries({ queryKey: ['documents', id] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  if (isLoading || !project) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const overBudget = project.actualExpense > project.estimatedBudget;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon">
            <Link to="/projects">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{project.name}</h1>
            <p className="text-sm text-muted-foreground">{project.location}</p>
          </div>
        </div>
        <Button asChild>
          <Link to={`/projects/${project.id}/board`}>
            <KanbanSquare className="h-4 w-4" /> Task board
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Status" value={project.status.replace('_', ' ')} />
        <Stat label="Estimated budget" value={formatCurrency(project.estimatedBudget)} />
        <Stat
          label="Actual expense"
          value={formatCurrency(project.actualExpense)}
          tone={overBudget ? 'danger' : undefined}
          hint={overBudget ? 'Over budget' : undefined}
        />
        <Stat label="Completion" value={formatDate(project.expectedCompletionDate)} />
      </div>

      <Card>
        <CardContent className="space-y-2 p-5">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Overall progress</span>
            <span className="font-semibold">{project.progress}%</span>
          </div>
          <Progress value={project.progress} />
          {project.description && <p className="pt-2 text-sm text-muted-foreground">{project.description}</p>}
        </CardContent>
      </Card>

      {/* Phases & milestones */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Phases &amp; milestones</h2>
        {project.phases.length === 0 && (
          <p className="text-sm text-muted-foreground">No phases defined for this project.</p>
        )}
        <div className="space-y-3">
          {project.phases
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((phase) => (
              <Card key={phase.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">{phase.name}</h3>
                    <span className="text-xs text-muted-foreground">
                      {phase.milestones.filter((m) => m.status === MilestoneStatus.COMPLETED).length}/
                      {phase.milestones.length} milestones
                    </span>
                  </div>
                  <ul className="divide-y">
                    {phase.milestones.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{m.name}</p>
                          <p className="text-xs text-muted-foreground">Due {formatDate(m.dueDate)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={MILESTONE_VARIANT[m.status]}>{m.status.replace('_', ' ')}</Badge>
                          {m.status !== MilestoneStatus.COMPLETED && can('task:update') && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={requestCompletion.isPending}
                              onClick={() => requestCompletion.mutate(m.id)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Request completion
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                    {phase.milestones.length === 0 && (
                      <li className="py-2 text-xs text-muted-foreground">No milestones.</li>
                    )}
                  </ul>
                </CardContent>
              </Card>
            ))}
        </div>
      </section>

      {/* Documents */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Documents</h2>
          {can('document:upload') && (
            <>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) upload.mutate(f);
                  e.target.value = '';
                }}
              />
              <Button variant="outline" size="sm" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
                {upload.isPending ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />} Upload
              </Button>
            </>
          )}
        </div>
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {documents?.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{d.originalName}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.type} · {(d.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="ghost" size="sm">
                    <a href={`/api/documents/${d.id}/download`}>Download</a>
                  </Button>
                </li>
              ))}
              {(!documents || documents.length === 0) && (
                <li className="px-5 py-6 text-center text-sm text-muted-foreground">No documents uploaded.</li>
              )}
            </ul>
          </CardContent>
        </Card>
      </section>

      {/* Expenses */}
      {can('budget:read') && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Expenses</h2>
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y">
                {expenses?.data.map((ex) => (
                  <li key={ex.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{ex.description || ex.type.replace('_', ' ')}</p>
                      <p className="text-xs text-muted-foreground">
                        {ex.type.replace('_', ' ')} · {formatDate(ex.incurredAt)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">{formatCurrency(ex.amount)}</span>
                  </li>
                ))}
                {(!expenses || expenses.data.length === 0) && (
                  <li className="px-5 py-6 text-center text-sm text-muted-foreground">No expenses recorded.</li>
                )}
              </ul>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: 'danger';
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-semibold ${tone === 'danger' ? 'text-destructive' : ''}`}>{value}</p>
        {hint && <p className="text-xs text-destructive">{hint}</p>}
      </CardContent>
    </Card>
  );
}
