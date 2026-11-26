import { afterEach, describe, expect, it } from 'vitest';
import { matchesSignature } from '../src/middleware/upload.js';
import { Task } from '../src/models/index.js';
import { setStorageProvider, type StorageProvider } from '../src/services/storage.service.js';
import { api, createProject, createTask, createUser, createWorkspace, useTestDatabase } from './helpers.js';

useTestDatabase();

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const PDF = Buffer.from('%PDF-1.7\n%test\n');

/**
 * Test double for the *external* storage service only. Real uploads to
 * Cloudinary require credentials and are not exercised by this suite.
 */
function memoryStorage() {
  const stored = new Map<string, number>();
  const removed: string[] = [];
  const provider: StorageProvider = {
    name: 'memory',
    async upload(buffer, opts) {
      const publicId = `${opts.folder}/${stored.size + 1}`;
      stored.set(publicId, buffer.length);
      return { url: `https://files.test/${publicId}`, publicId, resourceType: opts.resourceType, bytes: buffer.length };
    },
    async remove(publicId) {
      removed.push(publicId);
    },
  };
  return { provider, stored, removed };
}

async function setup() {
  const pm = await createUser('project_manager');
  const member = await createUser();
  const ws = await createWorkspace(pm, [[member, 'member']]);
  const project = await createProject(ws, pm, [member.id]);
  const task = await createTask(project, pm);
  return { pm, member, ws, project, task };
}

afterEach(() => setStorageProvider(null));

describe('file uploads', () => {
  it('returns 503 with a clear message when Cloudinary is not configured', async () => {
    const { member, task } = await setup();
    const res = await api().post(`/api/tasks/${task.id}/attachments`).set(member.auth).attach('file', PNG, 'shot.png').expect(503);
    expect(res.body.error.message).toMatch(/Cloudinary is not configured/);
    const cfg = await api().get('/api/config').expect(200);
    expect(cfg.body.data.uploadsEnabled).toBe(false);
  });

  it('validates type, extension, contents and size', async () => {
    setStorageProvider(memoryStorage().provider);
    const { member, pm, task, ws } = await setup();
    const url = `/api/tasks/${task.id}/attachments`;
    await api().post(url).set(member.auth).expect(400);
    const exe = await api()
      .post(url)
      .set(member.auth)
      .attach('file', Buffer.from('MZ...'), { filename: 'virus.exe', contentType: 'application/octet-stream' })
      .expect(400);
    expect(exe.body.error.message).toMatch(/Unsupported file type/);
    await api().post(url).set(member.auth).attach('file', PNG, { filename: 'image.pdf', contentType: 'image/png' }).expect(400);
    const fake = await api()
      .post(url)
      .set(member.auth)
      .attach('file', Buffer.from('not really a png'), { filename: 'fake.png', contentType: 'image/png' })
      .expect(400);
    expect(fake.body.error.message).toMatch(/do not match/);
    const big = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024 + 1)]);
    const tooBig = await api()
      .post(url)
      .set(member.auth)
      .attach('file', big, { filename: 'big.pdf', contentType: 'application/pdf' })
      .expect(413);
    expect(tooBig.body.error.code).toBe('FILE_TOO_LARGE');
    // Workspace logos have a smaller (2 MB) image limit.
    const bigPng = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    await api()
      .post(`/api/workspaces/${ws}/logo`)
      .set(pm.auth)
      .attach('file', bigPng, { filename: 'logo.png', contentType: 'image/png' })
      .expect(413);
  });

  it('stores attachments in the storage provider (not MongoDB) and removes them', async () => {
    const mem = memoryStorage();
    setStorageProvider(mem.provider);
    const { pm, member, task } = await setup();
    const res = await api()
      .post(`/api/tasks/${task.id}/attachments`)
      .set(member.auth)
      .attach('file', PDF, { filename: 'spec.pdf', contentType: 'application/pdf' })
      .expect(201);
    const att = res.body.data.attachments[0];
    expect(att).toMatchObject({ name: 'spec.pdf', mimeType: 'application/pdf', size: PDF.length });
    expect(att.url).toMatch(/^https:\/\/files\.test\//);
    expect(att.publicId).toBeUndefined();
    const raw = await Task.findById(task.id).lean();
    expect(JSON.stringify(raw)).not.toContain('%PDF');

    await api().delete(`/api/tasks/${task.id}/attachments/${att.id}`).set(pm.auth).expect(200);
    expect(mem.removed).toHaveLength(1);
    expect((await Task.findById(task.id))?.attachments).toHaveLength(0);
  });

  it('uploads workspace logos and project covers (managers only)', async () => {
    const mem = memoryStorage();
    setStorageProvider(mem.provider);
    const { pm, member, ws, project } = await setup();
    await api().post(`/api/workspaces/${ws}/logo`).set(member.auth).attach('file', PNG, 'logo.png').expect(403);
    const logo = await api().post(`/api/workspaces/${ws}/logo`).set(pm.auth).attach('file', PNG, 'logo.png').expect(200);
    expect(logo.body.data.logo.url).toMatch(/workspace-logos/);
    const cover = await api().post(`/api/projects/${project}/cover`).set(pm.auth).attach('file', PNG, 'cover.png').expect(200);
    expect(cover.body.data.coverImage.url).toMatch(/project-covers/);
    // Replacing deletes the previous file.
    await api().post(`/api/projects/${project}/cover`).set(pm.auth).attach('file', PNG, 'cover2.png').expect(200);
    expect(mem.removed).toEqual(['project-covers/2']);
  });

  it('detects file signatures', () => {
    expect(matchesSignature(PNG, 'image/png')).toBe(true);
    expect(matchesSignature(PDF, 'application/pdf')).toBe(true);
    expect(matchesSignature(PDF, 'image/png')).toBe(false);
    expect(matchesSignature(Buffer.from('hello,world\n1,2'), 'text/csv')).toBe(true);
    expect(matchesSignature(Buffer.from([0x68, 0x00, 0x69]), 'text/plain')).toBe(false);
  });
});
