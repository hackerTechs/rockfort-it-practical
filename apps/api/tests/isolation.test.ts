import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { authed } from './helpers/app';
import { makeOrg, makeUser, makeProject } from './helpers/factory';
import { Role } from '@rockfort/shared';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

describe('Organization data isolation', () => {
  it('prevents a user in org B from reading, updating, or deleting org A resources', async () => {
    const orgA = await makeOrg('Org A');
    const orgB = await makeOrg('Org B');
    const adminA = await makeUser({ org: orgA, role: Role.ORG_ADMIN });
    const adminB = await makeUser({ org: orgB, role: Role.ORG_ADMIN });

    const projectA = await makeProject({ org: orgA, manager: adminA });

    // B cannot read A's project by id
    const read = await authed(adminB.token).get(`/api/projects/${projectA.id}`);
    expect(read.status).toBe(404);

    // B's project list never contains A's project
    const list = await authed(adminB.token).get('/api/projects');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);

    // B cannot update A's project
    const upd = await authed(adminB.token).patch(`/api/projects/${projectA.id}`).send({ name: 'Hijacked' });
    expect(upd.status).toBe(404);

    // B cannot delete A's project
    const del = await authed(adminB.token).delete(`/api/projects/${projectA.id}`);
    expect(del.status).toBe(404);

    // A still sees its own project intact
    const readA = await authed(adminA.token).get(`/api/projects/${projectA.id}`);
    expect(readA.status).toBe(200);
    expect(readA.body.name).toBe(projectA.name);
  });

  it('forbids a non-super-admin from spoofing another org via ?organizationId', async () => {
    const orgA = await makeOrg('Org A');
    const orgB = await makeOrg('Org B');
    const adminB = await makeUser({ org: orgB, role: Role.ORG_ADMIN });

    const res = await authed(adminB.token).get(`/api/projects?organizationId=${orgA.id}`);
    expect(res.status).toBe(403);
  });

  it('lets a super admin inspect a specific org via ?organizationId', async () => {
    const orgA = await makeOrg('Org A');
    const adminA = await makeUser({ org: orgA, role: Role.ORG_ADMIN });
    await makeProject({ org: orgA, manager: adminA });
    const superAdmin = await makeUser({ org: null, role: Role.SUPER_ADMIN });

    const res = await authed(superAdmin.token).get(`/api/projects?organizationId=${orgA.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });
});
