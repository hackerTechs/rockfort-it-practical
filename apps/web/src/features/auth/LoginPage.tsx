import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { HardHat } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/misc';

const DEMO = [
  { label: 'Org Admin', email: 'admin@summit-infrastructure.dev' },
  { label: 'Project Manager', email: 'pm1@summit-infrastructure.dev' },
  { label: 'Site Engineer', email: 'engineer1@summit-infrastructure.dev' },
  { label: 'Contractor', email: 'contractor@summit-infrastructure.dev' },
  { label: 'Super Admin', email: 'superadmin@rockfort.dev' },
];

export function LoginPage() {
  const { user, setAuth } = useAuthStore();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@summit-infrastructure.dev');
  const [password, setPassword] = useState('Password123!');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      setAuth(res.data.user, res.data.accessToken);
      navigate('/dashboard');
    } catch (err) {
      toast.error(apiError(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-xl border shadow-xl md:grid-cols-2">
        {/* Brand panel */}
        <div className="hidden flex-col justify-between bg-gradient-to-br from-primary/90 to-primary p-8 text-primary-foreground md:flex">
          <div className="flex items-center gap-2 font-bold">
            <HardHat className="h-6 w-6" /> BuildGrid
          </div>
          <div>
            <h1 className="text-2xl font-bold leading-tight">
              Coordinate every site, contractor and milestone — in real time.
            </h1>
            <p className="mt-3 text-sm text-primary-foreground/80">
              Multi-tenant construction operations: projects, Kanban tasks, inventory,
              approvals and budgets.
            </p>
          </div>
          <p className="text-xs text-primary-foreground/70">Demo data · fictional organizations</p>
        </div>

        {/* Form */}
        <div className="bg-card p-8">
          <Card className="border-0 shadow-none">
            <CardHeader className="px-0">
              <CardTitle className="text-xl">Sign in</CardTitle>
              <CardDescription>Use a demo account below or your credentials.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 px-0">
              <form onSubmit={submit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? <Spinner className="h-4 w-4" /> : 'Sign in'}
                </Button>
              </form>

              <div className="pt-2">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Quick demo logins (password: Password123!)</p>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO.map((d) => (
                    <Button
                      key={d.email}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEmail(d.email);
                        setPassword('Password123!');
                      }}
                    >
                      {d.label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
