/* eslint-disable no-console */
import { faker } from '@faker-js/faker';
import { Types } from 'mongoose';
import {
  ApprovalStatus,
  ApprovalType,
  ContractorStatus,
  ExpenseType,
  InvoiceStatus,
  MaterialRequestStatus,
  MilestoneStatus,
  NotificationType,
  ProjectStatus,
  Role,
  TaskPriority,
  TaskStatus,
  initialRank,
  rankBetween,
} from '@rockfort/shared';
import { connectDatabase, disconnectDatabase } from '../../config/db';
import { env, isProd } from '../../config/env';
import { hashPassword } from '../../common/utils/password';
import { OrganizationModel } from '../../modules/organizations/organization.model';
import { UserModel } from '../../modules/users/user.model';
import { ProjectModel } from '../../modules/projects/project.model';
import { TaskModel } from '../../modules/tasks/task.model';
import { MaterialModel } from '../../modules/materials/material.model';
import { MaterialRequestModel } from '../../modules/materials/materialRequest.model';
import { ContractorModel } from '../../modules/contractors/contractor.model';
import { InvoiceModel } from '../../modules/contractors/invoice.model';
import { ApprovalModel } from '../../modules/approvals/approval.model';
import { ExpenseModel } from '../../modules/expenses/expense.model';
import { NotificationModel } from '../../modules/notifications/notification.model';
import {
  MATERIAL_CATALOG,
  ORG_NAMES,
  PHASE_NAMES,
  PROJECT_TEMPLATES,
  SPECIALISATIONS,
  TASK_TITLES,
} from './data';

faker.seed(42);

const pick = <T>(arr: T[]): T => arr[faker.number.int({ min: 0, max: arr.length - 1 })];
const some = <T>(arr: T[], n: number): T[] => faker.helpers.arrayElements(arr, n);

async function run(): Promise<void> {
  if (isProd) {
    throw new Error('Refusing to run the seeder with NODE_ENV=production');
  }

  await connectDatabase();
  console.log('🌱 Seeding database — clearing existing data…');
  await Promise.all([
    OrganizationModel.deleteMany({}),
    UserModel.deleteMany({}),
    ProjectModel.deleteMany({}),
    TaskModel.deleteMany({}),
    MaterialModel.deleteMany({}),
    MaterialRequestModel.deleteMany({}),
    ContractorModel.deleteMany({}),
    InvoiceModel.deleteMany({}),
    ApprovalModel.deleteMany({}),
    ExpenseModel.deleteMany({}),
    NotificationModel.deleteMany({}),
  ]);

  const password = await hashPassword(env.SEED_PASSWORD);

  // ---- Super Admin (platform) ----
  const superAdmin = await UserModel.create({
    organizationId: null,
    name: 'Platform Owner',
    email: 'superadmin@rockfort.dev',
    passwordHash: password,
    role: Role.SUPER_ADMIN,
  });

  const logins: { role: string; email: string; org: string }[] = [
    { role: 'SUPER_ADMIN', email: superAdmin.email, org: '—' },
  ];

  const allProjects: Types.ObjectId[] = [];
  const projectContexts: { orgId: Types.ObjectId; projectId: Types.ObjectId; engineers: Types.ObjectId[] }[] = [];
  const TOTAL_TASKS = 100;
  let materialBudget = 50;
  let contractorBudget = 20;
  let approvalBudget = 30;

  // Distribute 10 projects across 3 orgs: 4, 3, 3
  const projectsPerOrg = [4, 3, 3];

  for (let o = 0; o < ORG_NAMES.length; o++) {
    const org = await OrganizationModel.create({
      name: ORG_NAMES[o],
      slug: faker.helpers.slugify(ORG_NAMES[o]).toLowerCase(),
    });

    // ---- Users for this org ----
    const admin = await UserModel.create({
      organizationId: org._id,
      name: faker.person.fullName(),
      email: `admin@${org.slug}.dev`,
      passwordHash: password,
      role: Role.ORG_ADMIN,
    });
    const managers = await UserModel.create(
      Array.from({ length: 2 }, (_, i) => ({
        organizationId: org._id,
        name: faker.person.fullName(),
        email: `pm${i + 1}@${org.slug}.dev`,
        passwordHash: password,
        role: Role.PROJECT_MANAGER,
      })),
    );
    const engineerCount = o === 0 ? 3 : 2; // org 0 gets an extra → 20 users total
    const engineers = await UserModel.create(
      Array.from({ length: engineerCount }, (_, i) => ({
        organizationId: org._id,
        name: faker.person.fullName(),
        email: `engineer${i + 1}@${org.slug}.dev`,
        passwordHash: password,
        role: Role.SITE_ENGINEER,
      })),
    );
    const contractorUser = await UserModel.create({
      organizationId: org._id,
      name: faker.person.fullName(),
      email: `contractor@${org.slug}.dev`,
      passwordHash: password,
      role: Role.CONTRACTOR,
    });

    if (o === 0) {
      logins.push(
        { role: 'ORG_ADMIN', email: admin.email, org: org.name },
        { role: 'PROJECT_MANAGER', email: managers[0].email, org: org.name },
        { role: 'SITE_ENGINEER', email: engineers[0].email, org: org.name },
        { role: 'CONTRACTOR', email: contractorUser.email, org: org.name },
      );
    }

    // ---- Materials ----
    const orgMaterialCount = o === 0 ? 18 : 16;
    const materials = [];
    for (let m = 0; m < orgMaterialCount && materialBudget > 0; m++, materialBudget--) {
      const cat = MATERIAL_CATALOG[m % MATERIAL_CATALOG.length];
      const total = faker.number.int({ min: 200, max: 5000 });
      materials.push(
        await MaterialModel.create({
          organizationId: org._id,
          name: cat.name,
          sku: `${org.slug.slice(0, 3).toUpperCase()}-${cat.name.slice(0, 3).toUpperCase()}-${m}`,
          unit: cat.unit,
          unitCost: cat.cost,
          totalQuantity: total,
          reservedQuantity: 0,
          consumedQuantity: 0,
          availableQuantity: total,
          reorderLevel: faker.number.int({ min: 50, max: 200 }),
        }),
      );
    }

    // ---- Projects ----
    const orgProjects = [];
    for (let p = 0; p < projectsPerOrg[o]; p++) {
      const template = PROJECT_TEMPLATES[(o * 4 + p) % PROJECT_TEMPLATES.length];
      const manager = pick(managers);
      const start = faker.date.past({ years: 1 });
      const end = faker.date.future({ years: 1, refDate: start });
      const estimatedBudget = faker.number.int({ min: 5_000_000, max: 80_000_000 });

      const phases = some(PHASE_NAMES, faker.number.int({ min: 2, max: 4 })).map((name, idx) => ({
        name,
        order: idx,
        startDate: start,
        endDate: end,
        milestones: Array.from({ length: faker.number.int({ min: 1, max: 3 }) }, () => {
          const due = faker.date.between({ from: start, to: end });
          const overdue = due < new Date();
          return {
            name: `${name} — ${faker.commerce.productName()}`,
            dueDate: due,
            status: overdue
              ? faker.helpers.arrayElement([MilestoneStatus.DELAYED, MilestoneStatus.IN_PROGRESS])
              : MilestoneStatus.PENDING,
          };
        }),
      }));

      const project = await ProjectModel.create({
        organizationId: org._id,
        name: template.name,
        description: faker.lorem.sentences(2),
        location: template.location,
        status: faker.helpers.arrayElement([
          ProjectStatus.PLANNING,
          ProjectStatus.ACTIVE,
          ProjectStatus.ACTIVE,
          ProjectStatus.ON_HOLD,
        ]),
        estimatedBudget,
        actualExpense: 0,
        startDate: start,
        expectedCompletionDate: end,
        progress: 0,
        managerId: manager._id,
        team: [...engineers.map((e) => e._id), manager._id],
        phases,
      });
      orgProjects.push(project);
      allProjects.push(project._id);
      projectContexts.push({
        orgId: org._id,
        projectId: project._id,
        engineers: engineers.map((e) => e._id),
      });
    }

    // ---- Contractors ----
    const orgContractorCount = o === 0 ? 8 : 6;
    const orgContractors = [];
    for (let c = 0; c < orgContractorCount && contractorBudget > 0; c++, contractorBudget--) {
      const linked = c === 0; // first one is the login-linked contractor
      const contractor = await ContractorModel.create({
        organizationId: org._id,
        name: linked ? contractorUser.name : faker.person.fullName(),
        company: faker.company.name(),
        email: linked ? contractorUser.email : faker.internet.email().toLowerCase(),
        phone: faker.phone.number(),
        specialisation: pick(SPECIALISATIONS),
        status: faker.helpers.arrayElement([
          ContractorStatus.ACTIVE,
          ContractorStatus.ACTIVE,
          ContractorStatus.INACTIVE,
        ]),
        agreedCost: faker.number.int({ min: 200_000, max: 8_000_000 }),
        assignedProjects: some(orgProjects, faker.number.int({ min: 1, max: 2 })).map((p) => p._id),
        userId: linked ? contractorUser._id : null,
      });
      orgContractors.push(contractor);
    }

    // ---- Expenses (and keep project.actualExpense in step) ----
    for (const project of orgProjects) {
      const expenseCount = faker.number.int({ min: 2, max: 5 });
      let total = 0;
      for (let e = 0; e < expenseCount; e++) {
        const amount = faker.number.int({ min: 200_000, max: 15_000_000 });
        total += amount;
        await ExpenseModel.create({
          organizationId: org._id,
          projectId: project._id,
          type: pick(Object.values(ExpenseType)),
          amount,
          description: faker.commerce.productName(),
          incurredAt: faker.date.recent({ days: 90 }),
        });
      }
      await ProjectModel.updateOne({ _id: project._id }, { $set: { actualExpense: total } });
    }

    // ---- Approval requests: material requests, invoices, milestones ----
    const orgApprovalTarget = o === 0 ? 12 : 9;
    for (let a = 0; a < orgApprovalTarget && approvalBudget > 0; a++, approvalBudget--) {
      const kind = faker.helpers.arrayElement([
        ApprovalType.MATERIAL_REQUEST,
        ApprovalType.MATERIAL_REQUEST,
        ApprovalType.CONTRACTOR_INVOICE,
        ApprovalType.MILESTONE,
      ]);
      const decided = faker.datatype.boolean({ probability: 0.5 });
      const approved = faker.datatype.boolean();
      const requester = pick(engineers);
      const project = pick(orgProjects);

      let resourceId: Types.ObjectId;
      if (kind === ApprovalType.MATERIAL_REQUEST && materials.length) {
        const material = pick(materials);
        const qty = faker.number.int({ min: 10, max: 80 });
        const canReserve = material.availableQuantity >= qty;
        const status = !decided
          ? MaterialRequestStatus.PENDING
          : approved
            ? MaterialRequestStatus.FULFILLED
            : MaterialRequestStatus.REJECTED;
        const request = await MaterialRequestModel.create({
          organizationId: org._id,
          materialId: material._id,
          projectId: project._id,
          requestedBy: requester._id,
          quantity: qty,
          status,
          reservationHeld: status === MaterialRequestStatus.PENDING,
        });
        // Keep inventory invariant consistent with the request's state.
        if (canReserve) {
          if (status === MaterialRequestStatus.PENDING) {
            material.reservedQuantity += qty;
            material.availableQuantity -= qty;
          } else if (status === MaterialRequestStatus.FULFILLED) {
            material.consumedQuantity += qty;
            material.availableQuantity -= qty;
          }
          await material.save();
        }
        resourceId = request._id;
      } else if (kind === ApprovalType.CONTRACTOR_INVOICE && orgContractors.length) {
        const contractor = pick(orgContractors);
        const invoice = await InvoiceModel.create({
          organizationId: org._id,
          contractorId: contractor._id,
          projectId: project._id,
          amount: faker.number.int({ min: 100_000, max: 5_000_000 }),
          description: faker.commerce.productDescription(),
          status: !decided
            ? InvoiceStatus.SUBMITTED
            : approved
              ? InvoiceStatus.APPROVED
              : InvoiceStatus.REJECTED,
        });
        resourceId = invoice._id;
      } else {
        // Milestone approval — point at a milestone of the chosen project.
        const milestone = project.phases.flatMap((ph) => ph.milestones)[0];
        resourceId = (milestone?._id as Types.ObjectId) ?? new Types.ObjectId();
      }

      const history = decided
        ? [
            {
              reviewerId: admin._id,
              reviewerName: admin.name,
              action: approved ? ('APPROVE' as const) : ('REJECT' as const),
              comment: faker.lorem.sentence(),
              at: faker.date.recent({ days: 20 }),
            },
          ]
        : [];

      await ApprovalModel.create({
        organizationId: org._id,
        type: kind,
        resourceId,
        projectId: project._id,
        status: !decided
          ? ApprovalStatus.PENDING
          : approved
            ? ApprovalStatus.APPROVED
            : ApprovalStatus.REJECTED,
        requestedBy: requester._id,
        history,
      });
    }

    // ---- Notifications ----
    for (const user of [admin, ...managers, ...engineers]) {
      const count = faker.number.int({ min: 1, max: 3 });
      for (let i = 0; i < count; i++) {
        await NotificationModel.create({
          organizationId: org._id,
          userId: user._id,
          type: pick(Object.values(NotificationType)),
          title: faker.helpers.arrayElement([
            'Task assigned to you',
            'Approval requested',
            'Milestone deadline approaching',
            'Material request update',
          ]),
          message: faker.lorem.sentence(),
          read: faker.datatype.boolean(),
        });
      }
    }
  }

  // ---- Tasks: exactly TOTAL_TASKS, round-robin across all projects ----
  const perProjectTasks = new Map<string, Types.ObjectId[]>();
  const rankCursor = new Map<string, string>(); // key: projectId|status
  for (let i = 0; i < TOTAL_TASKS; i++) {
    const ctx = projectContexts[i % projectContexts.length];
    const key = ctx.projectId.toString();
    const siblings = perProjectTasks.get(key) ?? [];
    const status = faker.helpers.arrayElement(Object.values(TaskStatus));
    const rankKey = `${key}|${status}`;
    const prev = rankCursor.get(rankKey) ?? null;
    const rank = prev ? rankBetween(prev, null) : initialRank();
    rankCursor.set(rankKey, rank);
    // ~30% of tasks depend on an earlier task in the same project (acyclic by order).
    const deps =
      siblings.length > 0 && faker.datatype.boolean({ probability: 0.3 }) ? [pick(siblings)] : [];
    const task = await TaskModel.create({
      organizationId: ctx.orgId,
      projectId: ctx.projectId,
      title: pick(TASK_TITLES),
      description: faker.lorem.sentence(),
      status,
      priority: faker.helpers.arrayElement(Object.values(TaskPriority)),
      assignees: ctx.engineers.length
        ? some(ctx.engineers, faker.number.int({ min: 0, max: Math.min(2, ctx.engineers.length) }))
        : [],
      dueDate: faker.date.soon({ days: 60 }),
      dependencies: deps,
      rank,
      version: 0,
      comments: faker.datatype.boolean({ probability: 0.4 })
        ? [{ authorId: pick(ctx.engineers), authorName: faker.person.fullName(), body: faker.lorem.sentence() }]
        : [],
    });
    siblings.push(task._id);
    perProjectTasks.set(key, siblings);
  }

  // ---- Recompute project progress from task completion ----
  for (const projectId of allProjects) {
    const [total, done] = await Promise.all([
      TaskModel.countDocuments({ projectId }),
      TaskModel.countDocuments({ projectId, status: TaskStatus.DONE }),
    ]);
    const progress = total === 0 ? 0 : Math.round((done / total) * 100);
    await ProjectModel.updateOne({ _id: projectId }, { $set: { progress } });
  }

  // ---- Summary ----
  const counts = {
    organizations: await OrganizationModel.countDocuments(),
    users: await UserModel.countDocuments(),
    projects: await ProjectModel.countDocuments(),
    tasks: await TaskModel.countDocuments(),
    contractors: await ContractorModel.countDocuments(),
    materials: await MaterialModel.countDocuments(),
    materialRequests: await MaterialRequestModel.countDocuments(),
    approvals: await ApprovalModel.countDocuments(),
    invoices: await InvoiceModel.countDocuments(),
    expenses: await ExpenseModel.countDocuments(),
    notifications: await NotificationModel.countDocuments(),
  };

  console.log('\n✅ Seed complete:');
  console.table(counts);

  console.log(`\n🔑 Test logins (password for all: "${env.SEED_PASSWORD}")`);
  console.table(logins);
  console.log('\nℹ️  Every seeded account in every org uses the same password.');
  console.log('   Org admins: admin@<org-slug>.dev · PMs: pm1/pm2@… · Engineers: engineer1…@… · Contractor: contractor@…\n');

  await disconnectDatabase();
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  });
