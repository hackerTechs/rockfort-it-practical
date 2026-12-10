import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { authed } from './helpers/app';
import { makeOrg, makeUser, makeProject, makeMaterial } from './helpers/factory';
import { MaterialModel } from '../src/modules/materials/material.model';
import { Role } from '@rockfort/shared';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

/**
 * The headline engineering scenario: two site engineers simultaneously request
 * the same limited inventory for different projects. The platform must prevent
 * over-allocation and keep inventory consistent.
 */
describe('Inventory allocation under concurrency', () => {
  it('lets only one of two simultaneous oversized requests succeed (no over-allocation)', async () => {
    const org = await makeOrg();
    const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
    const eng1 = await makeUser({ org, role: Role.SITE_ENGINEER });
    const eng2 = await makeUser({ org, role: Role.SITE_ENGINEER });

    const projectA = await makeProject({ org, manager: pm, team: [eng1] });
    const projectB = await makeProject({ org, manager: pm, team: [eng2] });
    const material = await makeMaterial({ org, totalQuantity: 100 });

    // Both want 60 of 100 — only one can be satisfied.
    const [r1, r2] = await Promise.all([
      authed(eng1.token)
        .post('/api/materials/requests')
        .send({ materialId: material.id, projectId: projectA.id, quantity: 60 }),
      authed(eng2.token)
        .post('/api/materials/requests')
        .send({ materialId: material.id, projectId: projectB.id, quantity: 60 }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 422]); // exactly one wins, one is rejected

    const after = await MaterialModel.findById(material.id).lean();
    expect(after!.reservedQuantity).toBe(60);
    expect(after!.availableQuantity).toBe(40);
    // Invariant must always hold
    expect(after!.availableQuantity).toBeGreaterThanOrEqual(0);
    expect(after!.reservedQuantity + after!.availableQuantity + after!.consumedQuantity).toBe(
      after!.totalQuantity,
    );
  });

  it('never over-allocates under heavy concurrency (20 requests of 10 against stock of 100)', async () => {
    const org = await makeOrg();
    const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
    const eng = await makeUser({ org, role: Role.SITE_ENGINEER });
    const project = await makeProject({ org, manager: pm, team: [eng] });
    const material = await makeMaterial({ org, totalQuantity: 100 });

    const attempts = Array.from({ length: 20 }, () =>
      authed(eng.token)
        .post('/api/materials/requests')
        .send({ materialId: material.id, projectId: project.id, quantity: 10 }),
    );
    const results = await Promise.all(attempts);

    const succeeded = results.filter((r) => r.status === 201).length;
    const rejected = results.filter((r) => r.status === 422).length;

    expect(succeeded).toBe(10); // 10 × 10 = 100, the exact stock
    expect(rejected).toBe(10);

    const after = await MaterialModel.findById(material.id).lean();
    expect(after!.reservedQuantity).toBe(100);
    expect(after!.availableQuantity).toBe(0);
    expect(after!.availableQuantity).toBeGreaterThanOrEqual(0); // never negative
  });

  it('prevents a stock write-off from pushing available inventory below zero', async () => {
    const org = await makeOrg();
    const admin = await makeUser({ org, role: Role.ORG_ADMIN });
    const material = await makeMaterial({ org, totalQuantity: 50 });

    const res = await authed(admin.token)
      .post(`/api/materials/${material.id}/adjust`)
      .send({ delta: -80 });
    expect(res.status).toBe(422);

    const after = await MaterialModel.findById(material.id).lean();
    expect(after!.availableQuantity).toBe(50); // unchanged
  });
});
