import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { TASK_PRIORITIES, TASK_STATUSES } from '../types/index.js';

const attachmentSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    resourceType: { type: String, default: 'raw' },
    name: { type: String, required: true, maxlength: 255 },
    size: { type: Number, required: true },
    mimeType: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: () => new Date() },
  },
  { _id: true },
);

const taskSchema = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 10_000, default: '' },
    status: { type: String, enum: TASK_STATUSES, default: 'todo', required: true },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'medium', required: true },
    /** Numeric rank for priority sorting (low=0 … urgent=3). Kept in sync by a pre-validate hook. */
    priorityRank: { type: Number, default: 1 },
    assignee: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    labels: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
      default: [],
      validate: [(v: string[]) => v.length <= 10, 'A task can have at most 10 labels'],
    },
    /** Ordering inside a Kanban column (sparse floats; rebalanced when gaps get too small). */
    position: { type: Number, required: true, default: 0 },
    attachments: { type: [attachmentSchema], default: [] },
    commentCount: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
    dueSoonNotifiedAt: { type: Date, default: null, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        delete ret.priorityRank;
        delete ret.dueSoonNotifiedAt;
        if (Array.isArray(ret.attachments)) {
          ret.attachments = (ret.attachments as Record<string, unknown>[]).map(({ publicId: _p, ...rest }) => ({
            id: String(rest._id),
            ...rest,
          }));
        }
        return ret;
      },
    },
  },
);

const RANK = { low: 0, medium: 1, high: 2, urgent: 3 } as const;
taskSchema.pre('validate', function () {
  this.priorityRank = RANK[this.priority as keyof typeof RANK] ?? 1;
});

taskSchema.index({ project: 1, status: 1, position: 1 });
taskSchema.index({ project: 1, updatedAt: -1 });
taskSchema.index({ workspace: 1, assignee: 1, status: 1 });
taskSchema.index({ project: 1, dueDate: 1 });
taskSchema.index({ dueDate: 1, status: 1 });
taskSchema.index({ project: 1, labels: 1 });

export type TaskAttrs = InferSchemaType<typeof taskSchema>;
export type TaskDoc = HydratedDocument<TaskAttrs>;
export const Task = model('Task', taskSchema);
