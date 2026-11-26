/**
 * Development seed.
 *
 *   npm run seed            → idempotent: upserts the demo users and rebuilds the demo workspaces
 *   npm run seed -- --fresh → drops the whole database first
 *
 * Re-running never duplicates data: users are matched by email and the demo
 * workspaces (matched by name + seeded owner) are deleted with all their
 * children before being recreated.
 */
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import mongoose, { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Activity, Comment, Notification, PlatformSetting, Project, Task, User, Workspace, WorkspaceInvitation } from '../models/index.js';
import { createOpaqueToken } from '../services/token.service.js';
import type { ActivityType, PlatformRole, TaskPriority, TaskStatus } from '../types/index.js';

export const SEED_PASSWORD = 'Password123!';

export const SEED_USERS = [
  { key: 'admin', name: 'Alex Morgan', email: 'admin@projecttemplate.dev', role: 'admin', jobTitle: 'Platform Administrator' },
  { key: 'pm', name: 'Priya Sharma', email: 'pm@projecttemplate.dev', role: 'project_manager', jobTitle: 'Senior Project Manager' },
  { key: 'member', name: 'Daniel Kim', email: 'member@projecttemplate.dev', role: 'member', jobTitle: 'Frontend Engineer' },
  { key: 'sofia', name: 'Sofia Rossi', email: 'sofia@projecttemplate.dev', role: 'member', jobTitle: 'Product Designer' },
  { key: 'liam', name: 'Liam Carter', email: 'liam@projecttemplate.dev', role: 'member', jobTitle: 'Backend Engineer' },
  { key: 'emma', name: 'Emma Wilson', email: 'emma@projecttemplate.dev', role: 'member', jobTitle: 'QA Engineer' },
] as const satisfies ReadonlyArray<{ key: string; name: string; email: string; role: PlatformRole; jobTitle: string }>;

type UserKey = (typeof SEED_USERS)[number]['key'];

interface TaskSeed {
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee?: UserKey;
  /** Days from today (negative = past). */
  due?: number;
  labels?: string[];
  comments?: Array<[UserKey, string]>;
}

interface ProjectSeed {
  name: string;
  description: string;
  color: string;
  status: 'planning' | 'active' | 'on_hold' | 'completed';
  archived?: boolean;
  members: UserKey[];
  start: number;
  due: number;
  tasks: TaskSeed[];
}

interface WorkspaceSeed {
  name: string;
  description: string;
  color: string;
  owner: UserKey;
  members: Array<[UserKey, 'manager' | 'member']>;
  projects: ProjectSeed[];
  pendingInvites?: Array<[string, 'manager' | 'member']>;
}

const WORKSPACES: WorkspaceSeed[] = [
  {
    name: 'Acme Product',
    description: 'Product, design and engineering work for the Acme platform.',
    color: '#5b5bd6',
    owner: 'pm',
    members: [
      ['sofia', 'manager'],
      ['member', 'member'],
      ['liam', 'member'],
      ['emma', 'member'],
    ],
    pendingInvites: [['newhire@projecttemplate.dev', 'member']],
    projects: [
      {
        name: 'Website Redesign',
        description: 'Rebuild the marketing site with the new design system, faster pages and better SEO.',
        color: '#5b5bd6',
        status: 'active',
        members: ['pm', 'sofia', 'member', 'emma'],
        start: -21,
        due: 24,
        tasks: [
          { title: 'Audit current site analytics', status: 'done', priority: 'medium', assignee: 'sofia', due: -14, labels: ['research'] },
          { title: 'Define new information architecture', status: 'done', priority: 'high', assignee: 'sofia', due: -9, labels: ['ux'] },
          {
            title: 'Design homepage hero variants',
            description: 'Three directions for the hero section. Include mobile layouts and dark mode.',
            status: 'in_review',
            priority: 'high',
            assignee: 'sofia',
            due: 1,
            labels: ['design', 'homepage'],
            comments: [
              ['pm', 'Direction B feels closest to the brand refresh. Can we try it with the darker palette?'],
              ['sofia', 'Sure — updated mocks are attached in Figma, I will export PNGs here too.'],
            ],
          },
          {
            title: 'Implement responsive navigation',
            description: 'Sticky header, mobile drawer, keyboard accessible dropdowns.',
            status: 'in_progress',
            priority: 'urgent',
            assignee: 'member',
            due: 0,
            labels: ['frontend', 'a11y'],
            comments: [['member', 'Drawer is done, working on focus trapping now.']],
          },
          {
            title: 'Build pricing page components',
            status: 'in_progress',
            priority: 'medium',
            assignee: 'member',
            due: 5,
            labels: ['frontend'],
          },
          {
            title: 'Set up image CDN and lazy loading',
            status: 'todo',
            priority: 'medium',
            assignee: 'member',
            due: 9,
            labels: ['performance'],
          },
          { title: 'Write copy for features section', status: 'todo', priority: 'low', due: 12, labels: ['content'] },
          { title: 'Cross-browser QA pass', status: 'todo', priority: 'high', assignee: 'emma', due: 18, labels: ['qa'] },
          {
            title: 'Fix layout shift on blog index',
            status: 'todo',
            priority: 'high',
            assignee: 'member',
            due: -2,
            labels: ['bug', 'performance'],
          },
          { title: 'Configure redirects from legacy URLs', status: 'todo', priority: 'medium', due: 20, labels: ['seo'] },
          {
            title: 'Accessibility audit (WCAG 2.2 AA)',
            status: 'in_review',
            priority: 'high',
            assignee: 'emma',
            due: 3,
            labels: ['a11y', 'qa'],
          },
          { title: 'Footer and legal pages', status: 'done', priority: 'low', assignee: 'member', due: -4, labels: ['frontend'] },
        ],
      },
      {
        name: 'Mobile App v2',
        description: 'Offline-first rewrite of the mobile app with push notifications and a new onboarding flow.',
        color: '#0ea5e9',
        status: 'active',
        members: ['pm', 'liam', 'member', 'emma', 'sofia'],
        start: -30,
        due: 45,
        tasks: [
          {
            title: 'Offline sync engine spike',
            status: 'done',
            priority: 'urgent',
            assignee: 'liam',
            due: -18,
            labels: ['backend', 'spike'],
          },
          { title: 'Push notification service', status: 'in_progress', priority: 'high', assignee: 'liam', due: 4, labels: ['backend'] },
          {
            title: 'Onboarding flow screens',
            status: 'in_review',
            priority: 'medium',
            assignee: 'sofia',
            due: 2,
            labels: ['design', 'onboarding'],
            comments: [['emma', 'Step 3 copy overflows on small Android devices.']],
          },
          { title: 'Biometric login', status: 'todo', priority: 'high', assignee: 'member', due: 14, labels: ['security'] },
          {
            title: 'Crash reporting integration',
            status: 'done',
            priority: 'medium',
            assignee: 'liam',
            due: -6,
            labels: ['observability'],
          },
          { title: 'App store screenshots', status: 'todo', priority: 'low', assignee: 'sofia', due: 35, labels: ['marketing'] },
          { title: 'Regression test suite', status: 'in_progress', priority: 'high', assignee: 'emma', due: 10, labels: ['qa'] },
          { title: 'Dark mode support', status: 'todo', priority: 'medium', due: 21, labels: ['frontend'] },
          {
            title: 'Migrate API client to v3 endpoints',
            status: 'todo',
            priority: 'urgent',
            assignee: 'liam',
            due: -1,
            labels: ['backend', 'tech-debt'],
          },
        ],
      },
      {
        name: 'Q3 Marketing Launch',
        description: 'Campaign assets, landing pages and launch-day checklist for the Q3 release.',
        color: '#f59e0b',
        status: 'completed',
        members: ['pm', 'sofia', 'emma'],
        start: -60,
        due: -10,
        tasks: [
          { title: 'Launch landing page', status: 'done', priority: 'high', assignee: 'sofia', due: -12, labels: ['web'] },
          { title: 'Email announcement sequence', status: 'done', priority: 'medium', assignee: 'pm', due: -11, labels: ['email'] },
          { title: 'Launch-day smoke tests', status: 'done', priority: 'urgent', assignee: 'emma', due: -10, labels: ['qa'] },
          { title: 'Post-launch retrospective', status: 'done', priority: 'low', assignee: 'pm', due: -7, labels: ['process'] },
        ],
      },
      {
        name: 'Legacy Billing Migration',
        description: 'Paused until the payments provider contract is renewed.',
        color: '#64748b',
        status: 'on_hold',
        archived: true,
        members: ['pm', 'liam'],
        start: -90,
        due: 60,
        tasks: [
          { title: 'Map legacy invoice schema', status: 'done', priority: 'medium', assignee: 'liam', due: -70, labels: ['backend'] },
          { title: 'Dual-write prototype', status: 'todo', priority: 'high', assignee: 'liam', labels: ['backend'] },
        ],
      },
    ],
  },
  {
    name: 'Northwind Studio',
    description: 'Client work for Northwind — branding and the customer portal.',
    color: '#10b981',
    owner: 'pm',
    members: [
      ['member', 'member'],
      ['emma', 'member'],
    ],
    projects: [
      {
        name: 'Client Portal',
        description: 'Self-service portal where Northwind customers track orders and download invoices.',
        color: '#10b981',
        status: 'active',
        members: ['pm', 'member', 'emma'],
        start: -10,
        due: 30,
        tasks: [
          {
            title: 'Authentication and SSO',
            status: 'in_progress',
            priority: 'urgent',
            assignee: 'member',
            due: 3,
            labels: ['security', 'backend'],
          },
          { title: 'Order history table', status: 'todo', priority: 'high', assignee: 'member', due: 8, labels: ['frontend'] },
          { title: 'Invoice PDF downloads', status: 'todo', priority: 'medium', due: 15, labels: ['frontend'] },
          { title: 'Usability test with 5 customers', status: 'todo', priority: 'medium', assignee: 'emma', due: 22, labels: ['research'] },
          { title: 'Kick-off workshop', status: 'done', priority: 'low', assignee: 'pm', due: -8, labels: ['process'] },
        ],
      },
      {
        name: 'Brand Identity Refresh',
        description: 'New logo system, colour palette and typography for Northwind.',
        color: '#ec4899',
        status: 'planning',
        members: ['pm', 'emma'],
        start: 5,
        due: 50,
        tasks: [
          { title: 'Competitor brand review', status: 'todo', priority: 'medium', assignee: 'emma', due: 10, labels: ['research'] },
          { title: 'Moodboards', status: 'todo', priority: 'low', due: 16, labels: ['design'] },
        ],
      },
    ],
  },
  {
    name: 'Platform Ops',
    description: 'Internal infrastructure and reliability work.',
    color: '#ef4444',
    owner: 'admin',
    members: [['liam', 'manager']],
    projects: [
      {
        name: 'Infrastructure Hardening',
        description: 'Backups, monitoring and security reviews for production.',
        color: '#ef4444',
        status: 'active',
        members: ['admin', 'liam'],
        start: -14,
        due: 21,
        tasks: [
          { title: 'Automated MongoDB backups', status: 'done', priority: 'urgent', assignee: 'liam', due: -5, labels: ['database'] },
          {
            title: 'Uptime alerts to on-call channel',
            status: 'in_progress',
            priority: 'high',
            assignee: 'liam',
            due: 2,
            labels: ['observability'],
          },
          { title: 'Rotate JWT secrets', status: 'todo', priority: 'high', assignee: 'admin', due: 7, labels: ['security'] },
          { title: 'Dependency audit', status: 'todo', priority: 'medium', assignee: 'liam', due: 12, labels: ['security'] },
        ],
      },
    ],
  },
];

const DAY = 86_400_000;
const atDays = (base: Date, days: number, hour = 17) => {
  const d = new Date(base.getTime() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const RANK = { low: 0, medium: 1, high: 2, urgent: 3 } as const;

async function deleteWorkspaceTree(ids: Types.ObjectId[]) {
  if (!ids.length) return;
  const f = { workspace: { $in: ids } };
  await Promise.all([
    Comment.deleteMany(f),
    Task.deleteMany(f),
    Activity.deleteMany(f),
    Notification.deleteMany(f),
    WorkspaceInvitation.deleteMany(f),
  ]);
  await Project.deleteMany(f);
  await Workspace.deleteMany({ _id: { $in: ids } });
}

export async function runSeed(opts: { fresh?: boolean; log?: (msg: string) => void } = {}) {
  const log = opts.log ?? ((m: string) => console.info(m));
  if (opts.fresh) {
    await mongoose.connection.dropDatabase();
    log('Dropped database');
  }
  await Promise.all(
    [User, Workspace, WorkspaceInvitation, Project, Task, Comment, Activity, Notification, PlatformSetting].map((m) => m.syncIndexes()),
  );

  await PlatformSetting.updateOne(
    { key: 'platform' },
    { $set: { allowRegistration: true, defaultUserRole: 'member', announcement: '' } },
    { upsert: true },
  );

  // ---- users (upsert by email, reset password + role so demo logins always work)
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, env.BCRYPT_ROUNDS);
  const users = {} as Record<UserKey, Types.ObjectId>;
  for (const u of SEED_USERS) {
    const doc = await User.findOneAndUpdate(
      { email: u.email },
      {
        $set: { name: u.name, role: u.role, jobTitle: u.jobTitle, isActive: true, passwordHash },
        $inc: { tokenVersion: 1 },
        $setOnInsert: { email: u.email, bio: '' },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
    users[u.key] = doc!._id;
  }
  log(`Users ready: ${SEED_USERS.length}`);

  // ---- remove previously seeded workspaces (same name + same seeded owner)
  const previous = await Workspace.find({
    $or: WORKSPACES.map((w) => ({ name: w.name, owner: users[w.owner] })),
  }).select('_id');
  await deleteWorkspaceTree(previous.map((w) => w._id));

  const now = new Date();
  let taskCount = 0;
  for (const ws of WORKSPACES) {
    const workspace = await Workspace.create({
      name: ws.name,
      description: ws.description,
      color: ws.color,
      owner: users[ws.owner],
      members: [
        { user: users[ws.owner], role: 'owner', joinedAt: atDays(now, -40) },
        ...ws.members.map(([k, role], i) => ({ user: users[k], role, joinedAt: atDays(now, -38 + i) })),
      ],
    });
    const activities: Array<Record<string, unknown>> = [];
    const act = (type: ActivityType, actor: UserKey, message: string, createdAt: Date, extra: Record<string, unknown> = {}) =>
      activities.push({ workspace: workspace._id, actor: users[actor], type, message, createdAt, meta: {}, ...extra });

    act('workspace.created', ws.owner, `created the workspace "${ws.name}"`, atDays(now, -40, 9));
    ws.members.forEach(([k, role], i) => act('member.joined', k, `joined the workspace as ${role}`, atDays(now, -38 + i, 10)));

    for (const ps of ws.projects) {
      const project = await Project.create({
        workspace: workspace._id,
        name: ps.name,
        description: ps.description,
        color: ps.color,
        status: ps.status,
        archived: ps.archived ?? false,
        archivedAt: ps.archived ? atDays(now, -3) : undefined,
        owner: users[ws.owner],
        members: ps.members.map((k) => users[k]),
        startDate: atDays(now, ps.start, 9),
        dueDate: atDays(now, ps.due),
      });
      act('project.created', ws.owner, `created the project "${ps.name}"`, atDays(now, Math.min(ps.start, -1), 9), {
        project: project._id,
      });

      const positions: Record<string, number> = {};
      const taskDocs: Array<Record<string, unknown>> = [];
      const comments: Array<Record<string, unknown>> = [];
      ps.tasks.forEach((ts, i) => {
        const createdAt = new Date(Math.max(atDays(now, ps.start, 9).getTime(), now.getTime() - (20 - (i % 14)) * DAY));
        if (createdAt > now) createdAt.setTime(now.getTime() - DAY);
        positions[ts.status] = (positions[ts.status] ?? 0) + 1024;
        const _id = new Types.ObjectId();
        const completedAt = ts.status === 'done' ? new Date(Math.min(now.getTime() - (i % 12) * DAY - 3_600_000, Date.now())) : null;
        taskDocs.push({
          _id,
          workspace: workspace._id,
          project: project._id,
          title: ts.title,
          description: ts.description ?? '',
          status: ts.status,
          priority: ts.priority,
          priorityRank: RANK[ts.priority],
          assignee: ts.assignee ? users[ts.assignee] : null,
          creator: users[ws.owner],
          startDate: null,
          dueDate: ts.due !== undefined ? atDays(now, ts.due) : null,
          labels: ts.labels ?? [],
          position: positions[ts.status],
          attachments: [],
          commentCount: ts.comments?.length ?? 0,
          completedAt,
          // Prevent the scheduler from re-notifying seeded "due today" tasks — a seeded notification exists instead.
          dueSoonNotifiedAt: ts.due !== undefined && ts.due <= 1 ? now : null,
          createdAt,
          updatedAt: completedAt ?? new Date(createdAt.getTime() + DAY),
        });
        act('task.created', ws.owner, `created task "${ts.title}"`, createdAt, { project: project._id, task: _id });
        if (ts.assignee) {
          const name = SEED_USERS.find((u) => u.key === ts.assignee)!.name;
          act('task.assigned', ws.owner, `assigned "${ts.title}" to ${name}`, new Date(createdAt.getTime() + 60_000), {
            project: project._id,
            task: _id,
          });
        }
        if (completedAt)
          act('task.completed', ts.assignee ?? ws.owner, `completed "${ts.title}"`, completedAt, { project: project._id, task: _id });
        ts.comments?.forEach(([author, body], j) => {
          const at = new Date(Math.min(createdAt.getTime() + (j + 1) * 3 * 3_600_000, now.getTime() - 60_000));
          comments.push({
            workspace: workspace._id,
            project: project._id,
            task: _id,
            author: users[author],
            body,
            createdAt: at,
            updatedAt: at,
            editedAt: null,
          });
          act('comment.added', author, `commented on "${ts.title}"`, at, { project: project._id, task: _id });
        });
      });
      // Validate through Mongoose, then insert raw to keep historical timestamps.
      await Promise.all(taskDocs.map((d) => new Task(d).validate()));
      await Task.collection.insertMany(taskDocs as never[]);
      if (comments.length) await Comment.collection.insertMany(comments as never[]);
      taskCount += taskDocs.length;

      // A few realistic notifications for the demo member account.
      const notifications = taskDocs
        .filter((t) => String(t.assignee) === String(users.member))
        .slice(0, 3)
        .map((t, i) => ({
          user: users.member,
          type: i === 0 && (t.dueDate as Date | null) && (t.dueDate as Date) <= atDays(now, 1) ? 'task.due_soon' : 'task.assigned',
          title:
            i === 0 && (t.dueDate as Date | null) && (t.dueDate as Date) <= atDays(now, 1)
              ? `Due soon: ${t.title}`
              : `Assigned to you: ${t.title}`,
          message: `${ps.name}`,
          link: `/projects/${project._id}?task=${t._id}`,
          actor: users[ws.owner],
          workspace: workspace._id,
          project: project._id,
          task: t._id,
          readAt: i === 2 ? now : null,
          createdAt: new Date(now.getTime() - (i + 1) * 3_600_000),
          updatedAt: now,
        }));
      if (notifications.length) await Notification.collection.insertMany(notifications as never[]);
    }

    for (const [email, role] of ws.pendingInvites ?? []) {
      await WorkspaceInvitation.create({
        workspace: workspace._id,
        email,
        role,
        tokenHash: createOpaqueToken().hash,
        invitedBy: users[ws.owner],
        expiresAt: atDays(now, 5),
      });
      act('member.invited', ws.owner, `invited ${email} as ${role}`, atDays(now, -1, 11));
    }
    await Activity.collection.insertMany(activities as never[]);
  }

  log(`Seeded ${WORKSPACES.length} workspaces, ${WORKSPACES.reduce((n, w) => n + w.projects.length, 0)} projects, ${taskCount} tasks`);
  return { users };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fresh = process.argv.includes('--fresh');
  connectDatabase(env.MONGODB_URI)
    .then(() => runSeed({ fresh }))
    .then(async () => {
      console.info(`\nDemo accounts (password: ${SEED_PASSWORD})`);
      for (const u of SEED_USERS) console.info(`  ${u.role.padEnd(16)} ${u.email}`);
      await disconnectDatabase();
    })
    .catch(async (err) => {
      console.error(err);
      await disconnectDatabase();
      process.exit(1);
    });
}
