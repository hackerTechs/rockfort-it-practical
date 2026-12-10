import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { TaskPriority, TaskStatus } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const commentSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    body: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const taskSchema = new Schema({
  ...tenantFields,
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  phaseId: { type: Schema.Types.ObjectId, default: null },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  status: { type: String, enum: Object.values(TaskStatus), default: TaskStatus.TODO },
  priority: { type: String, enum: Object.values(TaskPriority), default: TaskPriority.MEDIUM },
  assignees: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
  dueDate: { type: Date, default: null },
  dependencies: { type: [{ type: Schema.Types.ObjectId, ref: 'Task' }], default: [] },
  // lexicographic board-ordering key within a column (see @rockfort/shared rank)
  rank: { type: String, required: true, default: 'n' },
  // optimistic concurrency token; incremented on every mutation
  version: { type: Number, default: 0 },
  comments: { type: [commentSchema], default: [] },
  attachments: { type: [{ type: Schema.Types.ObjectId, ref: 'Document' }], default: [] },
});
taskSchema.plugin(basePlugin);

// Board queries fetch a project's tasks ordered by column then rank.
taskSchema.index({ organizationId: 1, projectId: 1, status: 1, rank: 1 });
taskSchema.index({ organizationId: 1, assignees: 1, status: 1 });
taskSchema.index({ organizationId: 1, title: 'text', description: 'text' });

export type Task = InferSchemaType<typeof taskSchema>;
export type TaskDoc = HydratedDocument<Task>;
export const TaskModel = model('Task', taskSchema);
