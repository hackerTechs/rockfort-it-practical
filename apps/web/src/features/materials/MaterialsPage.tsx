import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import {
  type MaterialDTO,
  type MaterialRequestDTO,
  type Paginated,
  type ProjectDTO,
} from '@rockfort/shared';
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

/**
 * The `/materials/requests/all` endpoint populates `materialId` with the full
 * material document, so at runtime it is an object, not the id string the DTO
 * type suggests. Resolve a display name from either shape.
 */
function materialName(ref: unknown): string {
  if (ref && typeof ref === 'object') {
    const m = ref as { name?: string; sku?: string };
    return m.name ?? m.sku ?? 'Material';
  }
  return typeof ref === 'string' ? `#${ref.slice(-6)}` : 'Material';
}

const REQUEST_VARIANT: Record<string, 'secondary' | 'success' | 'destructive' | 'default' | 'warning'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  FULFILLED: 'default',
  CANCELLED: 'secondary',
};

export function MaterialsPage() {
  const can = useCan();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery<Paginated<MaterialDTO>>({
    queryKey: ['materials', search],
    queryFn: async () => (await api.get('/materials', { params: { search, limit: 100 } })).data,
  });

  const { data: requests } = useQuery<Paginated<MaterialRequestDTO>>({
    queryKey: ['material-requests'],
    queryFn: async () => (await api.get('/materials/requests/all', { params: { limit: 50 } })).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Materials &amp; inventory</h1>
          <p className="text-sm text-muted-foreground">
            Stock is reserved atomically — concurrent requests can never over-allocate.
          </p>
        </div>
        {can('material:manage') && <CreateMaterialDialog />}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search materials…"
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
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Material</th>
                  <th className="px-3 py-3 font-medium">Unit cost</th>
                  <th className="px-3 py-3 text-right font-medium">Available</th>
                  <th className="px-3 py-3 text-right font-medium">Reserved</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.data.map((m) => {
                  const low = m.availableQuantity <= m.reorderLevel;
                  return (
                    <tr key={m.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <Boxes className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="font-medium">{m.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {m.sku} · per {m.unit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">{formatCurrency(m.unitCost)}</td>
                      <td className="px-3 py-3 text-right">
                        <span className={low ? 'font-semibold text-warning' : ''}>{m.availableQuantity}</span>
                        {low && <Badge variant="warning" className="ml-2">Low</Badge>}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground">{m.reservedQuantity}</td>
                      <td className="px-3 py-3 text-right text-muted-foreground">{m.totalQuantity}</td>
                      <td className="px-5 py-3 text-right">
                        {can('material:request') && <RequestMaterialDialog material={m} />}
                      </td>
                    </tr>
                  );
                })}
                {data && data.data.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">
                      No materials found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent requests</h2>
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {requests?.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="text-muted-foreground">
                    Qty <span className="font-medium text-foreground">{r.quantity}</span> ·{' '}
                    <span className="text-foreground">{materialName(r.materialId)}</span>
                  </span>
                  <Badge variant={REQUEST_VARIANT[r.status]}>{r.status}</Badge>
                </li>
              ))}
              {(!requests || requests.data.length === 0) && (
                <li className="px-5 py-6 text-center text-sm text-muted-foreground">No material requests yet.</li>
              )}
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function CreateMaterialDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', sku: '', unit: 'unit', unitCost: 0, totalQuantity: 0, reorderLevel: 0 });

  const create = useMutation({
    mutationFn: async () => api.post('/materials', form),
    onSuccess: () => {
      toast.success('Material added');
      qc.invalidateQueries({ queryKey: ['materials'] });
      setOpen(false);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> New material
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add material</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>SKU</Label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Unit</Label>
              <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Unit cost (₹)</Label>
              <Input
                type="number"
                value={form.unitCost}
                onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Total quantity</Label>
              <Input
                type="number"
                value={form.totalQuantity}
                onChange={(e) => setForm({ ...form, totalQuantity: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reorder level</Label>
              <Input
                type="number"
                value={form.reorderLevel}
                onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => create.mutate()} disabled={create.isPending || !form.name || !form.sku}>
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestMaterialDialog({ material }: { material: MaterialDTO }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const { data: projects } = useQuery<Paginated<ProjectDTO>>({
    queryKey: ['projects', 'for-request'],
    queryFn: async () => (await api.get('/projects', { params: { limit: 100 } })).data,
    enabled: open,
  });

  const request = useMutation({
    mutationFn: async () => api.post('/materials/requests', { materialId: material.id, projectId, quantity }),
    onSuccess: () => {
      toast.success('Request submitted — stock reserved pending approval');
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['material-requests'] });
      setOpen(false);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Request
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request {material.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {material.availableQuantity} {material.unit} available.
          </p>
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Select…</option>
              {projects?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Quantity</Label>
            <Input
              type="number"
              min={1}
              max={material.availableQuantity}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => request.mutate()} disabled={request.isPending || !projectId || quantity < 1}>
            {request.isPending ? <Spinner className="h-4 w-4" /> : 'Submit request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
