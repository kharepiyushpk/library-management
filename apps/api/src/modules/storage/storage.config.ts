import {
  InMemoryDisk,
  LocalDisk,
  S3Disk,
  type StorageModuleOptions,
} from '@nestjs/storage';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { mkdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Env } from '../../config/env.js';

/** The one private disk for student files. Nothing on it is public: files are served through the API. */
export function createStorageOptions(
  config: ConfigService<Env, true>,
): StorageModuleOptions {
  const driver = config.get('STORAGE_DRIVER', { infer: true });
  if (driver === 'memory') return { disks: { private: new InMemoryDisk() } };
  if (driver === 'local') {
    return {
      disks: {
        private: new LocalDisk({
          root: localRoot(config.get('STORAGE_LOCAL_ROOT', { infer: true })),
        }),
      },
    };
  }
  return {
    disks: {
      private: new S3Disk({
        bucket: config.get('S3_BUCKET', { infer: true })!,
        region: config.get('S3_REGION', { infer: true }),
        endpoint: config.get('S3_ENDPOINT', { infer: true }),
        credentials: {
          accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true })!,
          secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true })!,
        },
      }),
    },
  };
}

/**
 * The folder's real path: the disk refuses keys whose real path leaves the root, so a root given
 * through a link or a Windows short name (C:/Users/NAME~1) would refuse every file.
 */
function localRoot(root: string): string {
  const absolute = resolve(root);
  try {
    mkdirSync(absolute, { recursive: true });
    return realpathSync.native(absolute);
  } catch (error) {
    // A folder the app cannot create must not stop the API: only uploads fail until it is fixed.
    new Logger('Storage').warn(
      `STORAGE_LOCAL_ROOT ${absolute} is not usable (${(error as Error).message}); uploads will fail. ` +
        'In production set STORAGE_DRIVER=s3.',
    );
    return absolute;
  }
}
