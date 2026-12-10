import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Boxes,
  CheckSquare,
  HardHat,
  Activity,
  LogOut,
  HardHat as Logo,
} from 'lucide-react';
import { type Permission, roleHasPermission } from '@rockfort/shared';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NotificationsBell } from '@/features/notifications/NotificationsBell';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission?: Permission;
}

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard:read' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, permission: 'project:read' },
  { to: '/materials', label: 'Materials', icon: Boxes, permission: 'material:read' },
  { to: '/approvals', label: 'Approvals', icon: CheckSquare, permission: 'approval:read' },
  { to: '/contractors', label: 'Contractors', icon: HardHat, permission: 'contractor:read' },
  { to: '/activity', label: 'Activity', icon: Activity, permission: 'activity:read' },
];

export function AppLayout() {
  const { user, clear } = useAuthStore();
  const navigate = useNavigate();

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore */
    }
    disconnectSocket();
    clear();
    navigate('/login');
  };

  const items = NAV.filter((n) => !n.permission || (user && roleHasPermission(user.role, n.permission)));

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <aside className="hidden w-60 flex-col border-r bg-card/40 md:flex">
        <div className="flex h-16 items-center gap-2 border-b px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Logo className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold leading-none">BuildGrid</p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Site Management</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-3">
          <Badge variant="outline" className="w-full justify-center">
            {user?.role.replace('_', ' ')}
          </Badge>
        </div>
      </aside>

      {/* Main */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 items-center justify-between border-b bg-card/40 px-6">
          <div className="md:hidden flex items-center gap-2 font-bold">
            <Logo className="h-5 w-5 text-primary" /> BuildGrid
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <NotificationsBell />
            <DropdownMenu>
              <DropdownMenuTrigger className="outline-none">
                <Avatar name={user?.name ?? '?'} />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>
                  <div className="font-semibold">{user?.name}</div>
                  <div className="text-xs font-normal text-muted-foreground">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive">
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
