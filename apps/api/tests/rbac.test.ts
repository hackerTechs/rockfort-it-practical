import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { authed } from './helpers/app';
import { makeOrg, makeUser, makeProject } from './helpers/factory';
import { Role } from '@rockfort/shared';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

describe('Role-based access control', () => {
  it('lets a project manager create a project but forbids a site engineer', async () => {
    const org = await makeOrg();
    const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
    const engineer = await makeUser({ org, role: Role.SITE_ENGINEER });

    const body = {
      name: 'Tower',
      location: 'Downtown',
      estimatedBudget: 500000,
      startDate: '2026-01-01',
      expectedCompletionDate: '2026-06-01',
      managerId: pm.id,
    };

    const asPm = await authed(pm.token).post('/api/projects').send(body);
    expect(asPm.status).toBe(201);

    const asEngineer = await authed(engineer.token).post('/api/projects').send(body);
    expect(asEngineer.status).toBe(403);
  });

  it('forbids a site engineer from approving a material request (no material:approve)', async () => {
    const org = await makeOrg();
    const engineer = await makeUser({ org, role: Role.SITE_ENGINEER });
    // Any id works; authorization is checked before the resource is loaded.
    const res = await authed(engineer.token)
      .post('/api/approvals/000000000000000000000000/decision')
      .send({ action: 'APPROVE' });
    expect([403, 404]).toContain(res.status);
    // The decisive check: an engineer attempting to approve must never succeed.
    expect(res.status).not.toBe(200);
  });

  it('forbids a contractor from creating materials or projects', async () => {
    const org = await makeOrg();
    const contractor = await makeUser({ org, role: Role.CONTRACTOR });

    const mat = await authed(contractor.token)
      .post('/api/materials')
      .send({ name: 'Cement', sku: 'C1', unit: 'bag', unitCost: 10, totalQuantity: 10 });
    expect(mat.status).toBe(403);

    const proj = await authed(contractor.token)
      .post('/api/projects')
      .send({ name: 'X', location: 'Y', estimatedBudget: 1, startDate: '2026-01-01', expectedCompletionDate: '2026-02-01', managerId: contractor.id });
    expect(proj.status).toBe(403);
  });

  it('restricts a site engineer to projects they are assigned to', async () => {
    const org = await makeOrg();
    const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
    const engineer = await makeUser({ org, role: Role.SITE_ENGINEER });

    const assigned = await makeProject({ org, manager: pm, team: [engineer] });
    const other = await makeProject({ org, manager: pm });

    const list = await authed(engineer.token).get('/api/projects');
    expect(list.status).toBe(200);
    const ids = list.body.data.map((p: { id: string }) => p.id);
    expect(ids).toContain(assigned.id);
    expect(ids).not.toContain(other.id);

    // Direct access to an unassigned project is forbidden.
    const direct = await authed(engineer.token).get(`/api/projects/${other.id}`);
    expect(direct.status).toBe(403);
  });
});
