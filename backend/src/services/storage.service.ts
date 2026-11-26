import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env.js';
import { serviceUnavailable } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface StoredFile {
  url: string;
  publicId: string;
  resourceType: 'image' | 'raw';
  bytes: number;
}

export interface StorageProvider {
  readonly name: string;
  upload(buffer: Buffer, opts: { folder: string; resourceType: 'image' | 'raw'; filename: string }): Promise<StoredFile>;
  remove(publicId: string, resourceType: 'image' | 'raw'): Promise<void>;
}

class CloudinaryProvider implements StorageProvider {
  readonly name = 'cloudinary';
  constructor() {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  upload(buffer: Buffer, opts: { folder: string; resourceType: 'image' | 'raw'; filename: string }) {
    return new Promise<StoredFile>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${env.CLOUDINARY_FOLDER}/${opts.folder}`,
          resource_type: opts.resourceType,
          use_filename: false,
          unique_filename: true,
          overwrite: false,
          // Raw files keep their extension so downloads open correctly.
          ...(opts.resourceType === 'raw' ? { format: opts.filename.split('.').pop() } : {}),
        },
        (err, result?: UploadApiResponse) => {
          if (err || !result) return reject(err ?? new Error('Empty Cloudinary response'));
          resolve({ url: result.secure_url, publicId: result.public_id, resourceType: opts.resourceType, bytes: result.bytes });
        },
      );
      stream.end(buffer);
    });
  }

  async remove(publicId: string, resourceType: 'image' | 'raw') {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, invalidate: true });
  }
}

let provider: StorageProvider | null = env.cloudinaryEnabled ? new CloudinaryProvider() : null;

/** Test hook: allows the test-suite to plug an in-memory provider (Cloudinary is never faked at runtime). */
export function setStorageProvider(p: StorageProvider | null) {
  provider = p;
}

export function uploadsEnabled() {
  return provider !== null;
}

export function requireStorage(): StorageProvider {
  if (!provider) {
    throw serviceUnavailable(
      'File uploads are disabled because Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.',
    );
  }
  return provider;
}

/** Best-effort deletion used after DB changes commit; failures are logged, never thrown. */
export async function removeFiles(files: Array<{ publicId?: string | null; resourceType?: string | null }>) {
  if (!provider) return;
  await Promise.all(
    files
      .filter((f) => f.publicId)
      .map((f) =>
        provider!
          .remove(f.publicId!, f.resourceType === 'image' ? 'image' : 'raw')
          .catch((err) => logger.warn({ err, publicId: f.publicId }, 'Failed to delete file from storage')),
      ),
  );
}
