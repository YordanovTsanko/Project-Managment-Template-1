import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { NOTIFICATION_TYPES } from '../types/index.js';

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 200 },
    message: { type: String, default: '', maxlength: 500 },
    /** Frontend route to open when the notification is clicked. */
    link: { type: String, default: null, maxlength: 300 },
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', default: null },
    project: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    task: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    readAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });

export type NotificationAttrs = InferSchemaType<typeof notificationSchema>;
export type NotificationDoc = HydratedDocument<NotificationAttrs>;
export const Notification = model('Notification', notificationSchema);
