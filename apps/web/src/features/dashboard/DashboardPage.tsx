import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FolderKanban,
  Building2,
  HardHat,
  ListTodo,
  AlertTriangle,
  PackageSearch,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { type DashboardSummary } from '@rockfort/shared';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress, Skeleton } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from '@/lib/utils';

const STATUS_COLORS: Record<string, string> = {
  TODO: 'hsl(215 20% 55%)',
  IN_PROGRESS: 'hsl(25 95% 53%)',
  BLOCKED: 'hsl(0 72% 51%)',
  REVIEW: 'hsl(262 83% 58%)',
  DONE: 'hsl(142 71% 45%)',
};

function Stat({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: typeof FolderKanban;
  label: string;
  value: string | number;
  accent?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${accent ?? 'bg-primary/15 text-primary'}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold leading-none">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const { data, isLoading } = useQuery<DashboardSummary>({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get('/dashboard')).data,
  });

  if (isLoading || !data) {
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }

  const budgetData = data.budgetByProject.map((p) => ({
    name: p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name,
    Estimated: Math.round(p.estimated / 100000),
    Actual: Math.round(p.actual / 100000),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Organization-wide overview of your construction operations.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={FolderKanban} label="Total projects" value={data.totalProjects} />
        <Stat icon={Building2} label="Active sites" value={data.activeSites} accent="bg-success/15 text-success" />
        <Stat icon={HardHat} label="Contractors" value={data.contractors} />
        <Stat icon={ListTodo} label="Pending tasks" value={data.pendingTasks} />
        <Stat icon={AlertTriangle} label="Delayed milestones" value={data.delayedMilestones} accent="bg-destructive/15 text-destructive" />
        <Stat icon={PackageSearch} label="Material requests" value={data.materialRequests} accent="bg-warning/15 text-warning" />
        <Stat icon={Wallet} label="Actual expense" value={formatCurrency(data.actualExpense)} />
        <Stat icon={TrendingUp} label="Overall progress" value={`${data.overallProgress}%`} accent="bg-success/15 text-success" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Budget vs actual spend (₹ lakhs)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={budgetData} margin={{ left: -10 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(215 20% 55%)" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(215 20% 55%)" />
                <Tooltip
                  contentStyle={{ background: 'hsl(222 44% 10%)', border: '1px solid hsl(217 33% 20%)', borderRadius: 8 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Estimated" fill="hsl(215 20% 55%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Actual" fill="hsl(25 95% 53%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tasks by status</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={data.tasksByStatus}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {data.tasksByStatus.map((s) => (
                    <Cell key={s.status} fill={STATUS_COLORS[s.status]} />
                  ))}
                </Pie>
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: 'hsl(222 44% 10%)', border: '1px solid hsl(217 33% 20%)', borderRadius: 8 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" /> Projects over budget
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.projectsOverBudget.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects currently exceed their budget. 🎉</p>
          ) : (
            <div className="space-y-3">
              {data.projectsOverBudget.map((p) => {
                const util = Math.round((p.actual / Math.max(1, p.estimated)) * 100);
                return (
                  <div key={p.projectId} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{p.name}</span>
                      <Badge variant="destructive">{util}% utilized</Badge>
                    </div>
                    <Progress value={util} />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Budget {formatCurrency(p.estimated)}</span>
                      <span>Spent {formatCurrency(p.actual)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
