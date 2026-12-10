import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { authed } from './helpers/app';
import { makeOrg, makeUser, makeProject } from './helpers/factory';
import { Role, TaskStatus } from '@rockfort/shared';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

async function setup() {
  const org = await makeOrg();
  const pm = await makeUser({ org, role: Role.PROJECT_MANAGER });
  const project = await makeProject({ org, manager: pm });
  const createTask = (title: string, dependencies: string[] = []) =>
    authed(pm.token)
      .post('/api/tasks')
      .send({ projectId: project.id, title, dependencies });
  return { org, pm, project, createTask };
}

describe('Task dependencies', () => {
  it('prevents completing a task while a prerequisite is unfinished, and allows it once done', async () => {
    const { pm, createTask } = await setup();

    const a = (await createTask('Foundation')).body;
    const b = (await createTask('Walls', [a.id])).body;

    // B depends on A (still TODO) → cannot move to DONE
    const blocked = await authed(pm.token)
      .post(`/api/tasks/${b.id}/move`)
      .send({ status: TaskStatus.DONE, version: b.version });
    expect(blocked.status).toBe(422);

    // Complete A
    const doneA = await authed(pm.token)
      .post(`/api/tasks/${a.id}/move`)
      .send({ status: TaskStatus.DONE, version: a.version });
    expect(doneA.status).toBe(200);

    // Now B can be completed
    const doneB = await authed(pm.token)
      .post(`/api/tasks/${b.id}/move`)
      .send({ status: TaskStatus.DONE, version: b.version });
    expect(doneB.status).toBe(200);
    expect(doneB.body.status).toBe(TaskStatus.DONE);
  });

  it('rejects a dependency that would create a cycle', async () => {
    const { pm, createTask } = await setup();
    const a = (await createTask('A')).body;
    const b = (await createTask('B', [a.id])).body;

    // Making A depend on B closes the loop A→B→A
    const res = await authed(pm.token)
      .patch(`/api/tasks/${a.id}`)
      .send({ dependencies: [b.id], version: a.version });
    expect(res.status).toBe(400);
  });

  it('rejects a self-dependency', async () => {
    const { pm, createTask } = await setup();
    const a = (await createTask('A')).body;
    const res = await authed(pm.token)
      .patch(`/api/tasks/${a.id}`)
      .send({ dependencies: [a.id], version: a.version });
    expect(res.status).toBe(400);
  });
});

describe('Optimistic concurrency', () => {
  it('rejects a stale update with 409 and accepts a fresh one', async () => {
    const { pm, createTask } = await setup();
    const task = (await createTask('Edit me')).body;
    expect(task.version).toBe(0);

    // First update succeeds and bumps the version to 1.
    const first = await authed(pm.token)
      .patch(`/api/tasks/${task.id}`)
      .send({ title: 'First', version: 0 });
    expect(first.status).toBe(200);
    expect(first.body.version).toBe(1);

    // Second update with the now-stale version 0 is a conflict.
    const stale = await authed(pm.token)
      .patch(`/api/tasks/${task.id}`)
      .send({ title: 'Second', version: 0 });
    expect(stale.status).toBe(409);

    // Retrying with the current version succeeds.
    const retry = await authed(pm.token)
      .patch(`/api/tasks/${task.id}`)
      .send({ title: 'Second', version: 1 });
    expect(retry.status).toBe(200);
  });
});
