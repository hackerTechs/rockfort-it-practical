import { Bell } from 'lucide-react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { SocketEvents, type NotificationDTO } from '@rockfort/shared';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { formatDate } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

interface NotificationList {
  data: NotificationDTO[];
  unread: number;
}

export function NotificationsBell() {
  const qc = useQueryClient();
  const { data } = useQuery<NotificationList>({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications?limit=12')).data,
    refetchInterval: 60_000,
  });

  // Live push: a new notification arrives → toast + refresh the list/badge.
  useSocketEvent<NotificationDTO>(SocketEvents.NOTIFICATION, (n) => {
    toast(n.title, { description: n.message });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  });

  const markAll = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unread = data?.unread ?? 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="relative rounded-md p-2 hover:bg-accent outline-none">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={() => markAll.mutate()}>
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {data?.data.length ? (
            data.data.map((n) => (
              <div
                key={n.id}
                className={`border-b px-3 py-2.5 text-sm last:border-0 ${n.read ? 'opacity-60' : 'bg-primary/5'}`}
              >
                <div className="font-medium">{n.title}</div>
                <div className="text-xs text-muted-foreground">{n.message}</div>
                <div className="mt-1 text-[10px] text-muted-foreground">{formatDate(n.createdAt)}</div>
              </div>
            ))
          ) : (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">No notifications</div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
