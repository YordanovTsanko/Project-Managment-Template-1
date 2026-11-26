import { Project, Task } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { notify } from './notification.service.js';

const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Finds open, assigned tasks due within the next 24 hours that have not been
 * flagged yet, notifies the assignee and marks them so each task is notified once
 * per due date (changing the due date resets the flag).
 */
export async function checkUpcomingDeadlines(now = new Date()) {
  const tasks = await Task.find({
    status: { $ne: 'done' },
    assignee: { $ne: null },
    dueDate: { $gte: now, $lte: new Date(now.getTime() + WINDOW_MS) },
    dueSoonNotifiedAt: null,
  })
    .select('+dueSoonNotifiedAt title assignee project workspace dueDate')
    .limit(500);

  const archived = new Set(
    (
      await Project.find({ _id: { $in: tasks.map((t) => t.project) }, archived: true })
        .select('_id')
        .lean()
    ).map((p) => String(p._id)),
  );

  let count = 0;
  for (const task of tasks) {
    if (archived.has(String(task.project))) continue;
    // Claim the task atomically so two server instances never double-notify.
    const claimed = await Task.updateOne({ _id: task._id, dueSoonNotifiedAt: null }, { $set: { dueSoonNotifiedAt: now } });
    if (claimed.modifiedCount === 0) continue;
    await notify([task.assignee], {
      type: 'task.due_soon',
      title: `Due soon: ${task.title}`,
      message: `This task is due ${task.dueDate!.toUTCString()}.`,
      link: `/projects/${task.project}?task=${task._id}`,
      workspace: task.workspace,
      project: task.project,
      task: task._id,
    });
    count++;
  }
  if (count) logger.info({ count }, 'Sent due-soon notifications');
  return count;
}

export function startDeadlineScheduler(intervalMs: number) {
  if (intervalMs <= 0) return () => undefined;
  const run = () => checkUpcomingDeadlines().catch((err) => logger.error({ err }, 'Deadline check failed'));
  const first = setTimeout(run, 10_000);
  const timer = setInterval(run, intervalMs);
  first.unref();
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
