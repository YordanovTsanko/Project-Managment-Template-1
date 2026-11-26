import type { Types } from 'mongoose';
import { Notification, PUBLIC_USER_FIELDS } from '../models/index.js';
import { realtime } from '../sockets/realtime.js';
import type { NotificationType } from '../types/index.js';
import { logger } from '../utils/logger.js';

type Id = Types.ObjectId | string;

interface NotifyInput {
  type: NotificationType;
  title: string;
  message?: string;
  link?: string | null;
  actor?: Id | null;
  workspace?: Id | null;
  project?: Id | null;
  task?: Id | null;
}

/**
 * Persists one notification per recipient (skipping the actor and duplicates)
 * and pushes each one to the recipient's private Socket.IO room.
 */
export async function notify(recipients: Array<Id | null | undefined>, input: NotifyInput) {
  const actorId = input.actor ? String(input.actor) : null;
  const unique = [...new Set(recipients.filter(Boolean).map(String))].filter((id) => id !== actorId);
  if (unique.length === 0) return [];
  try {
    const docs = await Notification.insertMany(unique.map((user) => ({ ...input, user })));
    const populated = await Notification.populate(docs, { path: 'actor', select: PUBLIC_USER_FIELDS });
    for (const n of populated) realtime.toUser(n.user, 'notification:new', n.toJSON());
    return populated;
  } catch (err) {
    logger.error({ err, type: input.type }, 'Failed to create notifications');
    return [];
  }
}
