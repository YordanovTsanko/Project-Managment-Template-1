import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ACTIVITY_TYPES } from '../types/index.js';

const activitySchema = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    task: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    /** Human readable summary, e.g. `moved "Design login" to Done`. */
    message: { type: String, required: true, maxlength: 500 },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

activitySchema.index({ project: 1, createdAt: -1 });
activitySchema.index({ workspace: 1, createdAt: -1 });
activitySchema.index({ task: 1, createdAt: -1 });

export type ActivityAttrs = InferSchemaType<typeof activitySchema>;
export type ActivityDoc = HydratedDocument<ActivityAttrs>;
export const Activity = model('Activity', activitySchema);
