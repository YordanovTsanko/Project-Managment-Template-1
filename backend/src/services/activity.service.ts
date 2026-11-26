import type { ClientSession, Types } from 'mongoose';
import { Activity, PUBLIC_USER_FIELDS } from '../models/index.js';
import { realtime } from '../sockets/realtime.js';
import type { ActivityType } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface RecordInput {
  workspace: Types.ObjectId | string;
  project?: Types.ObjectId | string | null;
  task?: Types.ObjectId | string | null;
  actor: Types.ObjectId | string;
  type: ActivityType;
  message: string;
  meta?: Record<string, unknown>;
}

export async function recordActivity(input: RecordInput, session?: ClientSession) {
  try {
    const [activity] = await Activity.create([{ ...input, meta: input.meta ?? {} }], { session });
    if (!activity) return null;
    const populated = await activity.populate({ path: 'actor', select: PUBLIC_USER_FIELDS });
    const payload = populated.toJSON();
    if (input.project) realtime.toProject(input.project, 'activity:new', payload);
    else realtime.toWorkspace(input.workspace, 'activity:new', payload);
    return activity;
  } catch (err) {
    // Activity is an audit trail — never fail the primary operation because of it.
    logger.error({ err, type: input.type }, 'Failed to record activity');
    return null;
  }
}

export const STATUS_LABEL: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
};
