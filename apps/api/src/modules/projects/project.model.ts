import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { MilestoneStatus, ProjectStatus } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const milestoneSchema = new Schema({
  name: { type: String, required: true, trim: true },
  dueDate: { type: Date, required: true },
  status: {
    type: String,
    enum: Object.values(MilestoneStatus),
    default: MilestoneStatus.PENDING,
  },
  completedAt: { type: Date, default: null },
});

const phaseSchema = new Schema({
  name: { type: String, required: true, trim: true },
  order: { type: Number, default: 0 },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  milestones: { type: [milestoneSchema], default: [] },
});

const projectSchema = new Schema({
  ...tenantFields,
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  location: { type: String, required: true, trim: true },
  status: { type: String, enum: Object.values(ProjectStatus), default: ProjectStatus.PLANNING },
  estimatedBudget: { type: Number, required: true, min: 0 },
  // Denormalised running total of expenses; recomputed by the expense service.
  actualExpense: { type: Number, default: 0, min: 0 },
  startDate: { type: Date, required: true },
  expectedCompletionDate: { type: Date, required: true },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  managerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  team: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
  phases: { type: [phaseSchema], default: [] },
});

projectSchema.plugin(basePlugin);

// Scoped list/sort + full-text search on name/location/description.
projectSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
projectSchema.index({ organizationId: 1, name: 'text', location: 'text', description: 'text' });

export type Project = InferSchemaType<typeof projectSchema>;
export type ProjectDoc = HydratedDocument<Project>;
export const ProjectModel = model('Project', projectSchema);
