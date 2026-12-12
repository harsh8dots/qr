import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env';
import { BadRequestError } from '../../utils/errors';

export type StorageFolder = 'logos' | 'documents';

export interface UploadBufferInput {
  buffer: Buffer;
  mimeType: string;
  folder: StorageFolder;
  extension: string;
  originalName?: string;
}

export interface StoredObjectResult {
  url: string;
  storageKey: string;
}

export interface StorageProvider {
  uploadBuffer(input: UploadBufferInput): Promise<StoredObjectResult>;
  deleteObject(storageKey: string): Promise<void>;
  getObjectDataUri(storageKey: string, fallbackUrl?: string | null): Promise<string | null>;
}

class LocalStorageProvider implements StorageProvider {
  private readonly rootDir: string;

  constructor() {
    this.rootDir = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR);
  }

  private resolveSafePath(storageKey: string): string {
    const cleanKey = storageKey.replace(/^local:/, '');
    const resolved = path.resolve(this.rootDir, cleanKey);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new BadRequestError('Invalid storage key path');
    }
    return resolved;
  }

  async uploadBuffer(input: UploadBufferInput): Promise<StoredObjectResult> {
    const fileId = crypto.randomUUID();
    const relPath = `${input.folder}/${fileId}.${input.extension}`;
    const fullPath = this.resolveSafePath(relPath);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.buffer);

    const base = env.LOCAL_PUBLIC_BASE_URL.replace(/\/+$/, '');
    return {
      url: `${base}/uploads/${relPath}`,
      storageKey: `local:${relPath}`,
    };
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (!storageKey.startsWith('local:')) return;
    try {
      const fullPath = this.resolveSafePath(storageKey);
      await fs.unlink(fullPath);
    } catch {
      // File may already be deleted; ignore cleanly
    }
  }

  async getObjectDataUri(storageKey: string): Promise<string | null> {
    if (!storageKey.startsWith('local:')) return null;
    try {
      const fullPath = this.resolveSafePath(storageKey);
      const buffer = await fs.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase().replace('.', '');
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext || 'png'}`;
      return `data:${mime};base64,${buffer.toString('base64')}`;
    } catch {
      return null;
    }
  }
}

class S3StorageProvider implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    if (!env.AWS_S3_BUCKET || !env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
      throw new Error('AWS S3 credentials and bucket must be configured when STORAGE_PROVIDER=s3');
    }
    this.bucket = env.AWS_S3_BUCKET;
    this.client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  async uploadBuffer(input: UploadBufferInput): Promise<StoredObjectResult> {
    const key = `${input.folder}/${crypto.randomUUID()}.${input.extension}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    const publicBase = env.AWS_S3_PUBLIC_URL
      ? env.AWS_S3_PUBLIC_URL.replace(/\/+$/, '')
      : `https://${this.bucket}.s3.${env.AWS_REGION}.amazonaws.com`;

    return {
      url: `${publicBase}/${key}`,
      storageKey: `s3:${key}`,
    };
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (!storageKey.startsWith('s3:')) return;
    const key = storageKey.slice(3);
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (err) {
      console.warn('Failed to delete S3 object:', key, err);
    }
  }

  async getObjectDataUri(storageKey: string): Promise<string | null> {
    if (!storageKey.startsWith('s3:')) return null;
    const key = storageKey.slice(3);
    try {
      const response = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key })
      );
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      const mime = response.ContentType ?? 'image/png';
      return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
    } catch {
      return null;
    }
  }
}

class CloudinaryStorageProvider implements StorageProvider {
  constructor() {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      throw new Error(
        'Cloudinary credentials must be configured when STORAGE_PROVIDER=cloudinary'
      );
    }
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  async uploadBuffer(input: UploadBufferInput): Promise<StoredObjectResult> {
    const resourceType = input.folder === 'documents' ? 'raw' : 'image';
    const folder = `${env.CLOUDINARY_FOLDER}/${input.folder}`;
    const publicId = `${crypto.randomUUID()}${resourceType === 'raw' ? `.${input.extension}` : ''}`;

    const uploaded = await new Promise<{ secure_url: string; public_id: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            public_id: publicId,
            resource_type: resourceType,
            overwrite: false,
          },
          (error, result) => {
            if (error || !result) {
              reject(error ?? new Error('Cloudinary upload failed'));
              return;
            }
            resolve({ secure_url: result.secure_url, public_id: result.public_id });
          }
        );
        stream.end(input.buffer);
      }
    );

    return {
      url: uploaded.secure_url,
      storageKey: `cloudinary:${resourceType}:${uploaded.public_id}`,
    };
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (!storageKey.startsWith('cloudinary:')) return;
    const [, resourceType, ...rest] = storageKey.split(':');
    const publicId = rest.join(':');
    if (!publicId) return;
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: (resourceType as 'image' | 'raw') ?? 'image',
      });
    } catch (err) {
      console.warn('Failed to delete Cloudinary asset:', publicId, err);
    }
  }

  async getObjectDataUri(
    _storageKey: string,
    fallbackUrl?: string | null
  ): Promise<string | null> {
    if (!fallbackUrl) return null;
    try {
      const res = await fetch(fallbackUrl);
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? 'image/png';
      const arrayBuf = await res.arrayBuffer();
      return `data:${contentType};base64,${Buffer.from(arrayBuf).toString('base64')}`;
    } catch {
      return null;
    }
  }
}

let cachedStorageProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedStorageProvider) return cachedStorageProvider;

  switch (env.STORAGE_PROVIDER) {
    case 's3':
      cachedStorageProvider = new S3StorageProvider();
      break;
    case 'cloudinary':
      cachedStorageProvider = new CloudinaryStorageProvider();
      break;
    case 'local':
    default:
      cachedStorageProvider = new LocalStorageProvider();
      break;
  }

  return cachedStorageProvider;
}
