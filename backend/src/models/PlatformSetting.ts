import { Schema, model, type InferSchemaType } from 'mongoose';

/** Singleton document holding platform-wide settings that administrators can change at runtime. */
const platformSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'platform' },
    allowRegistration: { type: Boolean, default: true },
    defaultUserRole: { type: String, enum: ['member', 'project_manager'], default: 'member' },
    announcement: { type: String, maxlength: 280, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        delete ret._id;
        delete ret.key;
        return ret;
      },
    },
  },
);

export type PlatformSettingAttrs = InferSchemaType<typeof platformSettingSchema>;
export const PlatformSetting = model('PlatformSetting', platformSettingSchema);

export async function getPlatformSettings() {
  return PlatformSetting.findOneAndUpdate(
    { key: 'platform' },
    { $setOnInsert: { key: 'platform' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
}
