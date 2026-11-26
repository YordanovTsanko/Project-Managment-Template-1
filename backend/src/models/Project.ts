import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { PROJECT_STATUSES } from '../types/index.js';

const projectSchema = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    color: { type: String, default: '#5b5bd6', match: /^#[0-9a-fA-F]{6}$/ },
    coverImage: { url: String, publicId: String },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: PROJECT_STATUSES, default: 'active' },
    startDate: { type: Date },
    dueDate: { type: Date },
    archived: { type: Boolean, default: false },
    archivedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        const cover = ret.coverImage as { url?: string } | undefined;
        ret.coverImage = cover?.url ? { url: cover.url } : null;
        return ret;
      },
    },
  },
);

projectSchema.index({ workspace: 1, archived: 1, updatedAt: -1 });
projectSchema.index({ workspace: 1, members: 1 });

export type ProjectAttrs = InferSchemaType<typeof projectSchema>;
export type ProjectDoc = HydratedDocument<ProjectAttrs>;
export const Project = model('Project', projectSchema);
