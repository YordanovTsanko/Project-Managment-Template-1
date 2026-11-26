import { Router } from 'express';
import * as authC from '../controllers/auth.controller.js';
import * as invC from '../controllers/invitation.controller.js';
import * as misc from '../controllers/misc.controller.js';
import * as projC from '../controllers/project.controller.js';
import * as taskC from '../controllers/task.controller.js';
import * as wsC from '../controllers/workspace.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { uploadAttachment, uploadImage } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from '../validators/auth.validators.js';
import { objectId } from '../validators/common.js';
import {
  adminListQuery,
  adminUpdateUserSchema,
  adminUserParams,
  adminUsersQuery,
  dashboardQuery,
  listNotificationsQuery,
  notificationIdParams,
  settingsSchema,
} from '../validators/misc.validators.js';
import {
  activityQuery,
  addProjectMemberSchema,
  createProjectSchema,
  listProjectsQuery,
  projectIdParams,
  projectMemberParams,
  updateProjectSchema,
} from '../validators/project.validators.js';
import {
  attachmentParams,
  commentIdParams,
  commentSchema,
  createTaskSchema,
  listCommentsQuery,
  listTasksQuery,
  moveTaskSchema,
  myTasksQuery,
  taskIdParams,
  updateTaskSchema,
} from '../validators/task.validators.js';
import {
  createInvitationSchema,
  createWorkspaceSchema,
  invitationParams,
  listMembersQuery,
  memberParams,
  tokenParams,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  workspaceIdParams,
} from '../validators/workspace.validators.js';
import { z } from 'zod';

export const router = Router();

// --------------------------------------------------------------- public
router.get('/health', misc.health);
router.get('/config', misc.publicConfig);

// ----------------------------------------------------------------- auth
const auth = Router();
auth.post('/register', authLimiter, validate({ body: registerSchema }), authC.register);
auth.post('/login', authLimiter, validate({ body: loginSchema }), authC.login);
auth.post('/refresh', authC.refresh);
auth.post('/logout', authC.logout);
auth.get('/me', authenticate, authC.me);
auth.patch('/me', authenticate, validate({ body: updateProfileSchema }), authC.updateProfile);
auth.patch('/me/password', authenticate, authLimiter, validate({ body: changePasswordSchema }), authC.changePassword);
auth.post('/me/avatar', authenticate, uploadImage, authC.uploadAvatar);
auth.delete('/me/avatar', authenticate, authC.removeAvatar);
router.use('/auth', auth);

// Public invitation preview (the raw token itself is the credential).
router.get('/invitations/token/:token', validate({ params: tokenParams }), invC.preview);

// ------------------------------------------------------ authenticated only
router.use(authenticate);

router.get('/invitations', invC.mine);
router.post('/invitations/token/:token/accept', validate({ params: tokenParams }), invC.acceptToken);
router.post('/invitations/:invitationId/accept', validate({ params: z.object({ invitationId: objectId }) }), invC.acceptId);
router.post('/invitations/:invitationId/decline', validate({ params: z.object({ invitationId: objectId }) }), invC.declineId);

// Workspaces
router.get('/workspaces', wsC.list);
router.post('/workspaces', requireRole('admin', 'project_manager'), validate({ body: createWorkspaceSchema }), wsC.create);
router.get('/workspaces/:workspaceId', validate({ params: workspaceIdParams }), wsC.get);
router.patch('/workspaces/:workspaceId', validate({ params: workspaceIdParams, body: updateWorkspaceSchema }), wsC.update);
router.delete('/workspaces/:workspaceId', validate({ params: workspaceIdParams }), wsC.remove);
router.post('/workspaces/:workspaceId/logo', validate({ params: workspaceIdParams }), uploadImage, wsC.uploadLogo);
router.delete('/workspaces/:workspaceId/logo', validate({ params: workspaceIdParams }), wsC.removeLogo);

router.get('/workspaces/:workspaceId/members', validate({ params: workspaceIdParams, query: listMembersQuery }), wsC.listMembers);
router.get('/workspaces/:workspaceId/members/:userId', validate({ params: memberParams }), wsC.getMember);
router.patch(
  '/workspaces/:workspaceId/members/:userId',
  validate({ params: memberParams, body: updateMemberRoleSchema }),
  wsC.updateMember,
);
router.delete('/workspaces/:workspaceId/members/:userId', validate({ params: memberParams }), wsC.removeMember);

router.get('/workspaces/:workspaceId/invitations', validate({ params: workspaceIdParams }), wsC.listInvitations);
router.post(
  '/workspaces/:workspaceId/invitations',
  validate({ params: workspaceIdParams, body: createInvitationSchema }),
  wsC.createInvitation,
);
router.delete('/workspaces/:workspaceId/invitations/:invitationId', validate({ params: invitationParams }), wsC.revokeInvitation);

router.get('/workspaces/:workspaceId/projects', validate({ params: workspaceIdParams, query: listProjectsQuery }), projC.list);
router.post('/workspaces/:workspaceId/projects', validate({ params: workspaceIdParams, body: createProjectSchema }), projC.create);

// Projects
router.get('/projects/:projectId', validate({ params: projectIdParams }), projC.get);
router.patch('/projects/:projectId', validate({ params: projectIdParams, body: updateProjectSchema }), projC.update);
router.delete('/projects/:projectId', validate({ params: projectIdParams }), projC.remove);
router.post('/projects/:projectId/archive', validate({ params: projectIdParams }), projC.archive);
router.post('/projects/:projectId/unarchive', validate({ params: projectIdParams }), projC.unarchive);
router.post('/projects/:projectId/members', validate({ params: projectIdParams, body: addProjectMemberSchema }), projC.addMember);
router.delete('/projects/:projectId/members/:userId', validate({ params: projectMemberParams }), projC.removeMember);
router.post('/projects/:projectId/cover', validate({ params: projectIdParams }), uploadImage, projC.uploadCover);
router.delete('/projects/:projectId/cover', validate({ params: projectIdParams }), projC.removeCover);
router.get('/projects/:projectId/stats', validate({ params: projectIdParams }), projC.stats);
router.get('/projects/:projectId/activity', validate({ params: projectIdParams, query: activityQuery }), projC.activity);
router.get('/projects/:projectId/tasks', validate({ params: projectIdParams, query: listTasksQuery }), projC.listTasks);
router.post('/projects/:projectId/tasks', validate({ params: projectIdParams, body: createTaskSchema }), projC.createTask);

// Tasks
router.get('/tasks/mine', validate({ query: myTasksQuery }), taskC.mine);
router.get('/tasks/:taskId', validate({ params: taskIdParams }), taskC.get);
router.patch('/tasks/:taskId', validate({ params: taskIdParams, body: updateTaskSchema }), taskC.update);
router.patch('/tasks/:taskId/move', validate({ params: taskIdParams, body: moveTaskSchema }), taskC.move);
router.delete('/tasks/:taskId', validate({ params: taskIdParams }), taskC.remove);
router.post('/tasks/:taskId/attachments', validate({ params: taskIdParams }), uploadAttachment, taskC.addAttachment);
router.delete('/tasks/:taskId/attachments/:attachmentId', validate({ params: attachmentParams }), taskC.removeAttachment);
router.get('/tasks/:taskId/comments', validate({ params: taskIdParams, query: listCommentsQuery }), taskC.listComments);
router.post('/tasks/:taskId/comments', validate({ params: taskIdParams, body: commentSchema }), taskC.addComment);
router.patch('/comments/:commentId', validate({ params: commentIdParams, body: commentSchema }), taskC.updateComment);
router.delete('/comments/:commentId', validate({ params: commentIdParams }), taskC.deleteComment);

// Dashboard & notifications
router.get('/dashboard', validate({ query: dashboardQuery }), misc.dashboard);
router.get('/notifications', validate({ query: listNotificationsQuery }), misc.listNotifications);
router.get('/notifications/unread-count', misc.unreadCount);
router.patch('/notifications/read-all', misc.markAllRead);
router.patch('/notifications/:notificationId/read', validate({ params: notificationIdParams }), misc.markRead);

// Admin
const admin = Router();
admin.use(requireRole('admin'));
admin.get('/stats', misc.adminStats);
admin.get('/users', validate({ query: adminUsersQuery }), misc.adminUsers);
admin.patch('/users/:userId', validate({ params: adminUserParams, body: adminUpdateUserSchema }), misc.adminUpdateUser);
admin.get('/workspaces', validate({ query: adminListQuery }), misc.adminWorkspaces);
admin.get('/projects', validate({ query: adminListQuery }), misc.adminProjects);
admin.get('/settings', misc.getSettings);
admin.patch('/settings', validate({ body: settingsSchema }), misc.updateSettings);
router.use('/admin', admin);
