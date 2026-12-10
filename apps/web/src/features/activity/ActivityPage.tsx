import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { type ActivityLogDTO, type Paginated } from '@rockfort/shared';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, Spinner } from '@/components/ui/misc';
import { Card, CardContent } from '@/components/ui/card';

export function ActivityPage() {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery<Paginated<ActivityLogDTO>>({
    queryKey: ['activity', page],
    queryFn: async () => (await api.get('/activity', { params: { page, limit: 25 } })).data,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Activity log</h1>
        <p className="text-sm text-muted-foreground">
          Immutable audit trail of every meaningful action in your organization.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y">
                {data?.data.map((log) => (
                  <li key={log.id} className="flex items-start gap-3 px-5 py-3">
                    <Avatar name={log.actorName} className="h-8 w-8" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{log.actorName}</span>{' '}
                        <span className="text-muted-foreground">{log.summary}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {log.action} · {log.resourceType} · {formatDate(log.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
                {data && data.data.length === 0 && (
                  <li className="px-5 py-10 text-center text-sm text-muted-foreground">
                    <Activity className="mx-auto mb-2 h-6 w-6 opacity-50" />
                    No activity recorded yet.
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
