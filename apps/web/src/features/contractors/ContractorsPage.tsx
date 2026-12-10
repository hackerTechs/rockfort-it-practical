import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HardHat, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { ContractorStatus, type ContractorDTO, type Paginated } from '@rockfort/shared';
import { api, apiError } from '@/lib/api';
import { useCan } from '@/hooks/usePermissions';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, Spinner } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const STATUS_VARIANT: Record<string, 'success' | 'secondary' | 'destructive'> = {
  ACTIVE: 'success',
  INACTIVE: 'secondary',
  BLACKLISTED: 'destructive',
};

export function ContractorsPage() {
  const can = useCan();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery<Paginated<ContractorDTO>>({
    queryKey: ['contractors', search],
    queryFn: async () => (await api.get('/contractors', { params: { search, limit: 100 } })).data,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Contractors</h1>
          <p className="text-sm text-muted-foreground">Subcontractors and suppliers engaged across your projects.</p>
        </div>
        {can('contractor:manage') && <CreateContractorDialog />}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search contractors…"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data?.data.map((c) => (
            <Card key={c.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <HardHat className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold leading-tight">{c.name}</h3>
                      <p className="text-xs text-muted-foreground">{c.company || '—'}</p>
                    </div>
                  </div>
                  <Badge variant={STATUS_VARIANT[c.status]}>{c.status}</Badge>
                </div>
                <dl className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <dt>Specialisation</dt>
                    <dd className="text-foreground">{c.specialisation || '—'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Email</dt>
                    <dd className="truncate text-foreground">{c.email}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Agreed cost</dt>
                    <dd className="font-medium text-foreground">{formatCurrency(c.agreedCost)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Projects</dt>
                    <dd className="text-foreground">{c.assignedProjects.length}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
          {data && data.data.length === 0 && (
            <p className="col-span-full py-12 text-center text-sm text-muted-foreground">No contractors found.</p>
          )}
        </div>
      )}
    </div>
  );
}

function CreateContractorDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    specialisation: '',
    agreedCost: 0,
    status: ContractorStatus.ACTIVE as ContractorStatus,
  });

  const create = useMutation({
    mutationFn: async () => api.post('/contractors', form),
    onSuccess: () => {
      toast.success('Contractor added');
      qc.invalidateQueries({ queryKey: ['contractors'] });
      setOpen(false);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> New contractor
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add contractor</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Company</Label>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Specialisation</Label>
              <Input
                value={form.specialisation}
                onChange={(e) => setForm({ ...form, specialisation: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Agreed cost (₹)</Label>
              <Input
                type="number"
                value={form.agreedCost}
                onChange={(e) => setForm({ ...form, agreedCost: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ContractorStatus })}
            >
              {Object.values(ContractorStatus).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => create.mutate()} disabled={create.isPending || !form.name || !form.email}>
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
