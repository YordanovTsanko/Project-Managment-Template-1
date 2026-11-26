import type { RequestHandler } from 'express';
import multer from 'multer';
import { requireStorage } from '../services/storage.service.js';
import { badRequest } from '../utils/errors.js';

export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string[]> = {
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
};

const ATTACHMENT_TYPES: Record<string, string[]> = {
  ...IMAGE_TYPES,
  'application/pdf': ['pdf'],
  'text/plain': ['txt', 'log'],
  'text/csv': ['csv'],
  'text/markdown': ['md'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
};

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

/** Magic-number check so a renamed executable cannot pass as an image/PDF/ZIP. */
export function matchesSignature(buffer: Buffer, mime: string): boolean {
  const starts = (...bytes: number[]) => bytes.every((b, i) => buffer[i] === b);
  switch (mime) {
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff);
    case 'image/gif':
      return buffer.subarray(0, 6).toString('ascii').startsWith('GIF8');
    case 'image/webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'application/zip':
    case 'application/x-zip-compressed':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return starts(0x50, 0x4b, 0x03, 0x04);
    default:
      // Text formats: reject anything containing NUL bytes in the first 8 KB.
      return !buffer.subarray(0, 8192).includes(0);
  }
}

function build(kind: 'image' | 'attachment') {
  const allowed = kind === 'image' ? IMAGE_TYPES : ATTACHMENT_TYPES;
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: kind === 'image' ? IMAGE_MAX_BYTES : ATTACHMENT_MAX_BYTES, files: 1, fields: 5 },
    fileFilter: (_req, file, cb) => {
      const exts = allowed[file.mimetype];
      if (!exts || !exts.includes(ext(file.originalname))) {
        return cb(badRequest(`Unsupported file type. Allowed: ${[...new Set(Object.values(allowed).flat())].join(', ')}`));
      }
      cb(null, true);
    },
  }).single('file');
}

const imageParser = build('image');
const attachmentParser = build('attachment');

/** Ensures storage is configured *before* the upload body is parsed, then validates the file contents. */
const pipeline =
  (parser: RequestHandler): RequestHandler =>
  (req, res, next) => {
    requireStorage();
    parser(req, res, (err?: unknown) => {
      if (err) return next(err);
      if (!req.file) return next(badRequest('No file uploaded. Send the file in a "file" form field.'));
      if (!matchesSignature(req.file.buffer, req.file.mimetype)) {
        return next(badRequest('File contents do not match its declared type'));
      }
      next();
    });
  };

export const uploadImage = pipeline(imageParser);
export const uploadAttachment = pipeline(attachmentParser);
