/**
 * Zod validation schemas — reused by the API (request validation) and the web
 * client (form validation) so the contract is defined exactly once.
 */
import { z } from 'zod';
import { Role } from './roles';
import {
  ApprovalType,
  ContractorStatus,
  DocumentType,
  ExpenseType,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from './enums';

const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  sort: z.string().trim().max(100).optional(),
});

// ---- Auth ----
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const registerOrgSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.nativeEnum(Role),
});

// ---- Projects ----
export const milestoneSchema = z.object({
  name: z.string().trim().min(1).max(160),
  dueDate: z.coerce.date(),
});

export const phaseSchema = z.object({
  name: z.string().trim().min(1).max(160),
  order: z.number().int().min(0).default(0),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  milestones: z.array(milestoneSchema).default([]),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).default(''),
  location: z.string().trim().min(1).max(200),
  estimatedBudget: z.number().nonnegative(),
  startDate: z.coerce.date(),
  expectedCompletionDate: z.coerce.date(),
  managerId: objectId,
  team: z.array(objectId).default([]),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.PLANNING),
  phases: z.array(phaseSchema).default([]),
});

export const updateProjectSchema = createProjectSchema.partial();

// ---- Tasks ----
export const createTaskSchema = z.object({
  projectId: objectId,
  phaseId: objectId.optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).default(''),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  assignees: z.array(objectId).default([]),
  dueDate: z.coerce.date().optional(),
  dependencies: z.array(objectId).default([]),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000),
    priority: z.nativeEnum(TaskPriority),
    assignees: z.array(objectId),
    dueDate: z.coerce.date().nullable(),
    dependencies: z.array(objectId),
    // optimistic concurrency token — required on any mutation of an existing task
    version: z.number().int().nonnegative(),
  })
  .partial()
  .extend({ version: z.number().int().nonnegative() });

export const moveTaskSchema = z.object({
  status: z.nativeEnum(TaskStatus),
  beforeRank: z.string().optional(), // neighbour ranks for lexicographic insertion
  afterRank: z.string().optional(),
  version: z.number().int().nonnegative(),
});

export const addCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

// ---- Materials ----
export const createMaterialSchema = z.object({
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(64),
  unit: z.string().trim().min(1).max(32),
  unitCost: z.number().nonnegative(),
  totalQuantity: z.number().int().nonnegative(),
  reorderLevel: z.number().int().nonnegative().default(0),
});

export const stockAdjustmentSchema = z.object({
  delta: z.number().int(), // may be negative; service guards against going below reserved
  reason: z.string().trim().max(500).optional(),
});

export const createMaterialRequestSchema = z.object({
  materialId: objectId,
  projectId: objectId,
  quantity: z.number().int().positive(),
});

// ---- Approvals ----
export const approvalDecisionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  comment: z.string().trim().max(1000).optional(),
});

export const createApprovalSchema = z.object({
  type: z.nativeEnum(ApprovalType),
  resourceId: objectId,
  projectId: objectId.optional(),
});

// ---- Contractors / invoices ----
export const createContractorSchema = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().max(160).default(''),
  email: z.string().email(),
  phone: z.string().trim().max(40).default(''),
  specialisation: z.string().trim().max(120).default(''),
  agreedCost: z.number().nonnegative().default(0),
  status: z.nativeEnum(ContractorStatus).default(ContractorStatus.ACTIVE),
  assignedProjects: z.array(objectId).default([]),
});

export const createInvoiceSchema = z.object({
  contractorId: objectId,
  projectId: objectId,
  amount: z.number().positive(),
  description: z.string().trim().max(1000).default(''),
});

export const submitProgressSchema = z.object({
  projectId: objectId,
  note: z.string().trim().min(1).max(2000),
  percent: z.number().min(0).max(100).optional(),
});

// ---- Expenses ----
export const createExpenseSchema = z.object({
  projectId: objectId,
  type: z.nativeEnum(ExpenseType),
  amount: z.number().positive(),
  description: z.string().trim().max(1000).default(''),
  incurredAt: z.coerce.date().optional(),
});

// ---- Documents ----
export const documentMetaSchema = z.object({
  projectId: objectId,
  type: z.nativeEnum(DocumentType).default(DocumentType.OTHER),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterOrgInput = z.infer<typeof registerOrgSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;
export type CreateMaterialRequestInput = z.infer<typeof createMaterialRequestSchema>;
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;
export type CreateContractorInput = z.infer<typeof createContractorSchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
