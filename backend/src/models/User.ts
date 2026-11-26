import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { PLATFORM_ROLES } from '../types/index.js';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: PLATFORM_ROLES, default: 'member', required: true },
    isActive: { type: Boolean, default: true },
    jobTitle: { type: String, trim: true, maxlength: 80, default: '' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    avatar: {
      url: { type: String },
      publicId: { type: String },
    },
    /** Incremented on password change / forced logout to invalidate existing refresh tokens. */
    tokenVersion: { type: Number, default: 0, select: false },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.passwordHash;
        delete ret.tokenVersion;
        delete ret.__v;
        if (ret.avatar && !(ret.avatar as { url?: string }).url) ret.avatar = null;
        else if (ret.avatar) delete (ret.avatar as { publicId?: string }).publicId;
        return ret;
      },
    },
  },
);

userSchema.index({ name: 'text', email: 'text' });
userSchema.index({ role: 1, isActive: 1 });

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserAttrs>;
export const User = model('User', userSchema);

/** Fields safe to expose when a user appears as a reference (assignee, author, member…). */
export const PUBLIC_USER_FIELDS = 'name email avatar jobTitle role isActive';
