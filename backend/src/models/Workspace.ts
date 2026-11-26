import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { WORKSPACE_ROLES } from '../types/index.js';

const memberSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: WORKSPACE_ROLES, required: true, default: 'member' },
    joinedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const workspaceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    color: { type: String, default: '#5b5bd6', match: /^#[0-9a-fA-F]{6}$/ },
    logo: { url: String, publicId: String },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: { type: [memberSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        const logo = ret.logo as { url?: string; publicId?: string } | undefined;
        ret.logo = logo?.url ? { url: logo.url } : null;
        return ret;
      },
    },
  },
);

workspaceSchema.index({ 'members.user': 1 });
workspaceSchema.index({ owner: 1 });

export type WorkspaceAttrs = InferSchemaType<typeof workspaceSchema>;
export type WorkspaceDoc = HydratedDocument<WorkspaceAttrs>;
export const Workspace = model('Workspace', workspaceSchema);
