import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const commentSchema = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    task: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 },
    editedAt: { type: Date, default: null },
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

commentSchema.index({ task: 1, createdAt: 1 });
commentSchema.index({ project: 1 });

export type CommentAttrs = InferSchemaType<typeof commentSchema>;
export type CommentDoc = HydratedDocument<CommentAttrs>;
export const Comment = model('Comment', commentSchema);
