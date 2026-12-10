import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { authed } from './helpers/app';
import { makeOrg, makeUser, makeProject, makeMaterial } from './helpers/factory';
import { MaterialModel } from '../src/modules/materials/material.model';
import { Role } from '@rockfort/shared';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

async function requestMaterial(qty = 30) {
  const org = await makeOrg();
  const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
  const eng = await makeUser({ org, role: Role.SITE_ENGINEER });
  const project = await makeProject({ org, manager: pm, team: [eng] });
  const material = await makeMaterial({ org, totalQuantity: 100 });

  const reqRes = await authed(eng.token)
    .post('/api/materials/requests')
    .send({ materialId: material.id, projectId: project.id, quantity: qty });
  expect(reqRes.status).toBe(201);

  const approvals = await authed(pm.token).get('/api/approvals?type=MATERIAL_REQUEST');
  const approval = approvals.body.data[0];
  return { org, pm, eng, project, material, approval, qty };
}

describe('Approval workflows', () => {
  it('reserves on request, then consumes stock on approval and records history', async () => {
    const { pm, material, approval, qty } = await requestMaterial(30);

    // Reserved up front
    let mat = await MaterialModel.findById(material.id).lean();
    expect(mat!.reservedQuantity).toBe(30);
    expect(mat!.availableQuantity).toBe(70);

    const decision = await authed(pm.token)
      .post(`/api/approvals/${approval.id}/decision`)
      .send({ action: 'APPROVE', comment: 'Looks good' });
    expect(decision.status).toBe(200);
    expect(decision.body.status).toBe('APPROVED');
    expect(decision.body.history).toHaveLength(1);
    expect(decision.body.history[0].action).toBe('APPROVE');
    expect(decision.body.history[0].comment).toBe('Looks good');

    // Reserved → consumed; available unchanged
    mat = await MaterialModel.findById(material.id).lean();
    expect(mat!.reservedQuantity).toBe(0);
    expect(mat!.consumedQuantity).toBe(30);
    expect(mat!.availableQuantity).toBe(70);
  });

  it('releases the reservation back to available stock on rejection', async () => {
    const { pm, material, approval } = await requestMaterial(30);

    const decision = await authed(pm.token)
      .post(`/api/approvals/${approval.id}/decision`)
      .send({ action: 'REJECT', comment: 'Not needed' });
    expect(decision.status).toBe(200);
    expect(decision.body.status).toBe('REJECTED');

    const mat = await MaterialModel.findById(material.id).lean();
    expect(mat!.reservedQuantity).toBe(0);
    expect(mat!.availableQuantity).toBe(100); // fully released
  });

  it('forbids an unauthorized role from deciding and prevents double-decision', async () => {
    const { eng, pm, approval } = await requestMaterial(30);

    // Engineer lacks material:approve
    const forbidden = await authed(eng.token)
      .post(`/api/approvals/${approval.id}/decision`)
      .send({ action: 'APPROVE' });
    expect(forbidden.status).toBe(403);

    // Manager approves
    const first = await authed(pm.token)
      .post(`/api/approvals/${approval.id}/decision`)
      .send({ action: 'APPROVE' });
    expect(first.status).toBe(200);

    // A second decision on the same approval is a conflict
    const second = await authed(pm.token)
      .post(`/api/approvals/${approval.id}/decision`)
      .send({ action: 'REJECT' });
    expect(second.status).toBe(409);
  });
});
