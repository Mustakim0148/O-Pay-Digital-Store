import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface StoredFile {
  filename: string;
  url: string;
  size: number;
  mimeType: string;
}

export interface StorageProvider {
  saveFile(buffer: Buffer, originalName: string, mimeType: string): Promise<StoredFile>;
  deleteFile(publicUrl: string): Promise<void>;
  getUploadDir(): string;
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export class LocalDiskStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(uploadDir: string) {
    this.baseDir = path.resolve(uploadDir);
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  getUploadDir(): string {
    return this.baseDir;
  }

  async saveFile(buffer: Buffer, originalName: string, mimeType: string): Promise<StoredFile> {
    if (!ALLOWED_MIMES.has(mimeType)) {
      throw new Error('Unsupported image format. Only JPG, PNG, and WEBP are allowed.');
    }
    const ext = path.extname(originalName).toLowerCase() || (mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg');
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new Error('Unsupported file extension.');
    }

    // Basic magic-byte signature verification
    const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      throw new Error('Invalid image file signature.');
    }

    const safeName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    const resolvedTarget = path.resolve(this.baseDir, safeName);
    if (!resolvedTarget.startsWith(this.baseDir + path.sep)) {
      throw new Error('Invalid upload target path.');
    }

    await fs.promises.writeFile(resolvedTarget, buffer);
    return {
      filename: safeName,
      url: `/uploads/${safeName}`,
      size: buffer.length,
      mimeType,
    };
  }

  async deleteFile(publicUrl: string): Promise<void> {
    if (!publicUrl || !publicUrl.startsWith('/uploads/')) {
      return;
    }
    const filename = path.basename(publicUrl);
    const resolvedTarget = path.resolve(this.baseDir, filename);
    if (!resolvedTarget.startsWith(this.baseDir + path.sep)) {
      return;
    }
    if (fs.existsSync(resolvedTarget)) {
      await fs.promises.unlink(resolvedTarget);
    }
  }
}

export const storageProvider: StorageProvider = new LocalDiskStorageProvider(
  process.env.UPLOAD_DIR ||
    (process.env.VERCEL ? '/tmp/opay-uploads' : path.resolve(process.cwd(), 'uploads'))
);
