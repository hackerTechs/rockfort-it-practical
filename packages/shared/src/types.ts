/** Transport DTO shapes shared between API responses and the web client. */
import type { Role } from './roles';
import type {
  ApprovalStatus,
  ApprovalType,
  ContractorStatus,
  DocumentType,
  ExpenseType,
  InvoiceStatus,
  MaterialRequestStatus,
  MilestoneStatus,
  NotificationType,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from './enums';

export interface AuthUser {
  id: string;
  organizationId: string | null; // null only for SUPER_ADMIN
  email: string;
  name: string;
  role: Role;
}

export interface AuthTokens {
  accessToken: string;
  // refresh token is delivered as an httpOnly cookie, not in the body
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

/** Standard envelope for every list endpoint. */
export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Shared query params for list endpoints (server-side search/sort/filter/page). */
export interface ListQuery {
  page?: number;
  limit?: number;
  search?: string;
  sort?: string; // e.g. "-createdAt" or "name"
  [filterKey: string]: unknown;
}

export interface OrganizationDTO {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

export interface UserDTO {
  id: string;
  organizationId: string | null;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface MilestoneDTO {
  id: string;
  name: string;
  dueDate: string;
  status: MilestoneStatus;
  completedAt?: string | null;
}

export interface PhaseDTO {
  id: string;
  name: string;
  order: number;
  startDate?: string | null;
  endDate?: string | null;
  milestones: MilestoneDTO[];
}

export interface ProjectDTO {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  location: string;
  status: ProjectStatus;
  estimatedBudget: number;
  actualExpense: number;
  startDate: string;
  expectedCompletionDate: string;
  progress: number; // 0..100
  managerId: string;
  team: string[];
  phases: PhaseDTO[];
  createdAt: string;
}

export interface TaskCommentDTO {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface TaskDTO {
  id: string;
  organizationId: string;
  projectId: string;
  phaseId?: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignees: string[];
  dueDate?: string | null;
  dependencies: string[];
  rank: string; // lexicographic ordering key within a column
  version: number; // optimistic concurrency token
  comments: TaskCommentDTO[];
  attachments: string[]; // document ids
  createdAt: string;
  updatedAt: string;
}

export interface MaterialDTO {
  id: string;
  organizationId: string;
  name: string;
  sku: string;
  unit: string;
  unitCost: number;
  totalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  consumedQuantity: number;
  reorderLevel: number;
}

export interface MaterialRequestDTO {
  id: string;
  organizationId: string;
  materialId: string;
  projectId: string;
  requestedBy: string;
  quantity: number;
  status: MaterialRequestStatus;
  createdAt: string;
}

export interface ContractorDTO {
  id: string;
  organizationId: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  specialisation: string;
  status: ContractorStatus;
  agreedCost: number;
  assignedProjects: string[];
  userId?: string | null; // linked login account
}

export interface InvoiceDTO {
  id: string;
  organizationId: string;
  contractorId: string;
  projectId: string;
  amount: number;
  status: InvoiceStatus;
  description: string;
  createdAt: string;
}

export interface ApprovalDTO {
  id: string;
  organizationId: string;
  type: ApprovalType;
  resourceId: string;
  projectId?: string | null;
  status: ApprovalStatus;
  requestedBy: string;
  history: ApprovalHistoryEntry[];
  createdAt: string;
}

export interface ApprovalHistoryEntry {
  reviewerId: string;
  reviewerName: string;
  action: 'APPROVE' | 'REJECT' | 'REQUEST';
  comment?: string;
  at: string;
}

export interface ExpenseDTO {
  id: string;
  organizationId: string;
  projectId: string;
  type: ExpenseType;
  amount: number;
  description: string;
  incurredAt: string;
}

export interface DocumentDTO {
  id: string;
  organizationId: string;
  projectId: string;
  type: DocumentType;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLogDTO {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalProjects: number;
  activeSites: number;
  contractors: number;
  pendingTasks: number;
  delayedMilestones: number;
  materialRequests: number;
  estimatedBudget: number;
  actualExpense: number;
  overallProgress: number;
  budgetByProject: { projectId: string; name: string; estimated: number; actual: number }[];
  tasksByStatus: { status: TaskStatus; count: number }[];
  projectsOverBudget: { projectId: string; name: string; estimated: number; actual: number }[];
}
