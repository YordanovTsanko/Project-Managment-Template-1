import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ASSIGNABLE_WORKSPACE_ROLES } from '../types/index.js';

const invitationSchema = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    role: { type: String, enum: ASSIGNABLE_WORKSPACE_ROLES, default: 'member', required: true },
    /** SHA-256 of the raw token. The raw token only exists in the invitation link. */
    tokenHash: { type: String, required: true, unique: true, select: false },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['pending', 'accepted', 'revoked'], default: 'pending', required: true },
    expiresAt: { type: Date, required: true },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    acceptedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Only one pending invitation per email per workspace.
invitationSchema.index({ workspace: 1, email: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
invitationSchema.index({ email: 1, status: 1 });

export type InvitationAttrs = InferSchemaType<typeof invitationSchema>;
export type InvitationDoc = HydratedDocument<InvitationAttrs>;
export const WorkspaceInvitation = model('WorkspaceInvitation', invitationSchema);
