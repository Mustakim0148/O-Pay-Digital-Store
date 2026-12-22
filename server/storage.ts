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
  private readonly preferredDir: string;
  private resolvedDir: string | null = null;

  constructor(uploadDir: string) {
    this.preferredDir = path.resolve(uploadDir);
  }

  getUploadDir(): string {
    if (this.resolvedDir) {
      return this.resolvedDir;
    }
    try {
      if (!fs.existsSync(this.preferredDir)) {
        fs.mkdirSync(this.preferredDir, { recursive: true });
      }
      fs.accessSync(this.preferredDir, fs.constants.W_OK);
      this.resolvedDir = this.preferredDir;
    } catch {
      const fallback = '/tmp/opay-uploads';
      if (!fs.existsSync(fallback)) {
        fs.mkdirSync(fallback, { recursive: true });
      }
      this.resolvedDir = fallback;
    }
    return this.resolvedDir;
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

    const uploadDir = this.getUploadDir();
    const safeName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    const resolvedTarget = path.resolve(uploadDir, safeName);
    if (!resolvedTarget.startsWith(uploadDir + path.sep)) {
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
    const uploadDir = this.getUploadDir();
    const filename = path.basename(publicUrl);
    const resolvedTarget = path.resolve(uploadDir, filename);
    if (!resolvedTarget.startsWith(uploadDir + path.sep)) {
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
