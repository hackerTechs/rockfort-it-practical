import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, History, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApprovalStatus, type ApprovalDTO, type Paginated } from '@rockfort/shared';
import { api, apiError } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select, Spinner } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

const STATUS_VARIANT: Record<string, 'warning' | 'success' | 'destructive'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
};

const TYPE_LABEL: Record<string, string> = {
  MATERIAL_REQUEST: 'Material request',
  CONTRACTOR_INVOICE: 'Contractor invoice',
  MILESTONE: 'Milestone completion',
};

export function ApprovalsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>(ApprovalStatus.PENDING);
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data, isLoading } = useQuery<Paginated<ApprovalDTO>>({
    queryKey: ['approvals', status],
    queryFn: async () => (await api.get('/approvals', { params: { status: status || undefined, limit: 50 } })).data,
  });

  const decide = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'APPROVE' | 'REJECT' }) =>
      api.post(`/approvals/${id}/decision`, { action }),
    onSuccess: (_r, v) => {
      toast.success(v.action === 'APPROVE' ? 'Approved' : 'Rejected');
      qc.invalidateQueries({ queryKey: ['approvals'] });
      qc.invalidateQueries({ queryKey: ['materials'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Approvals</h1>
          <p className="text-sm text-muted-foreground">
            Material requests, contractor invoices and milestone completions awaiting a decision.
          </p>
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-[180px]">
          <option value="">All statuses</option>
          <option value={ApprovalStatus.PENDING}>Pending</option>
          <option value={ApprovalStatus.APPROVED}>Approved</option>
          <option value={ApprovalStatus.REJECTED}>Rejected</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="space-y-3">
          {data?.data.map((a) => (
            <Card key={a.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{TYPE_LABEL[a.type] ?? a.type}</span>
                      <Badge variant={STATUS_VARIANT[a.status]}>{a.status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Requested {formatDate(a.createdAt)} · ref {a.resourceId.slice(-6)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.status === ApprovalStatus.PENDING && (
                      <>
                        <Button
                          size="sm"
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ id: a.id, action: 'APPROVE' })}
                        >
                          <Check className="h-4 w-4" /> Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ id: a.id, action: 'REJECT' })}
                        >
                          <X className="h-4 w-4" /> Reject
                        </Button>
                      </>
                    )}
                    {a.history.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setExpanded((cur) => (cur === a.id ? null : a.id))}
                      >
                        <History className="h-4 w-4" /> History
                      </Button>
                    )}
                  </div>
                </div>

                {expanded === a.id && (
                  <ul className="space-y-1.5 border-t pt-3 text-xs text-muted-foreground">
                    {a.history.map((h, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span>
                          <span className="font-medium text-foreground">{h.reviewerName}</span> {h.action.toLowerCase()}d
                          {h.comment ? ` — ${h.comment}` : ''}
                        </span>
                        <span>{formatDate(h.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
          {data && data.data.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">Nothing to review here.</p>
          )}
        </div>
      )}
    </div>
  );
}
