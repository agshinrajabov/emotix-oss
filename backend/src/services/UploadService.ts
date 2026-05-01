import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Request } from 'express';
import { logger } from '../config/logger';

export enum UploadType {
  AVATAR = 'avatars',
  SUPPORT = 'support',
  DELIVERABLE = 'deliverables',
  BLOG = 'blog',
}

export class UploadService {
  private static uploadsDir = path.join(__dirname, '../../uploads');

  /**
   * Ensure upload directory exists
   */
  private static ensureUploadDir(type: UploadType): string {
    const dir = path.join(this.uploadsDir, type);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  /**
   * Create multer storage configuration
   */
  private static createStorage(type: UploadType) {
    return multer.diskStorage({
      destination: (_req: Request, _file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
        const dir = this.ensureUploadDir(type);
        cb(null, dir);
      },
      filename: (_req: Request, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, `${uniqueSuffix}${ext}`);
      }
    });
  }

  /**
   * File filter for different upload types
   */
  private static getFileFilter(type: UploadType) {
    return (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback): void => {
      let allowedMimeTypes: string[] = [];

      switch (type) {
        case UploadType.AVATAR:
          allowedMimeTypes = [
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'
          ];
          break;
        
        case UploadType.SUPPORT:
          allowedMimeTypes = [
            // Images
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
            // Videos
            'video/mp4', 'video/webm', 'video/quicktime',
            // Documents
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain'
          ];
          break;
        
        case UploadType.DELIVERABLE:
          allowedMimeTypes = [
            'application/pdf', 'text/html', 'application/json', 'text/markdown'
          ];
          break;

        case UploadType.BLOG:
          allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
          break;
      }

      if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type not supported for ${type}: ${file.mimetype}`));
      }
    };
  }

  /**
   * Get file size limit for upload type
   */
  private static getFileSizeLimit(type: UploadType): number {
    switch (type) {
      case UploadType.AVATAR:
        return 5 * 1024 * 1024; // 5MB
      case UploadType.SUPPORT:
        return 10 * 1024 * 1024; // 10MB
      case UploadType.DELIVERABLE:
        return 20 * 1024 * 1024; // 20MB
      case UploadType.BLOG:
        return 5 * 1024 * 1024; // 5MB
      default:
        return 10 * 1024 * 1024; // 10MB default
    }
  }

  /**
   * Create multer upload middleware for specific type
   */
  static createUploadMiddleware(type: UploadType, fieldName: string, maxFiles: number = 1) {
    const upload = multer({
      storage: this.createStorage(type),
      fileFilter: this.getFileFilter(type),
      limits: {
        fileSize: this.getFileSizeLimit(type),
        files: maxFiles
      }
    });

    if (maxFiles === 1) {
      return upload.single(fieldName);
    } else {
      return upload.array(fieldName, maxFiles);
    }
  }

  /**
   * Save base64 image to file (for avatar uploads from frontend)
   */
  static async saveBase64Image(base64String: string, type: UploadType): Promise<string> {
    try {
      // Remove data:image/xxx;base64, prefix
      const matches = base64String.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        throw new Error('Invalid base64 image string');
      }

      const mimeType = matches[1];
      const base64Data = matches[2];
      
      // Validate mime type
      const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedMimeTypes.includes(mimeType)) {
        throw new Error(`Unsupported image type: ${mimeType}`);
      }

      // Generate filename
      const ext = mimeType.split('/')[1];
      const filename = `${Date.now()}-${Math.round(Math.random() * 1E9)}.${ext}`;
      const dir = this.ensureUploadDir(type);
      const filepath = path.join(dir, filename);

      // Save file
      const buffer = Buffer.from(base64Data, 'base64');
      fs.writeFileSync(filepath, buffer as Uint8Array);

      // Return relative URL
      return `/uploads/${type}/${filename}`;
    } catch (error) {
      logger.error('Error saving base64 image', { 
        error: error instanceof Error ? error.message : String(error),
        type,
      });
      throw error;
    }
  }

  /**
   * Delete file from uploads
   */
  static deleteFile(filePath: string): void {
    try {
      if (filePath.startsWith('/uploads/')) {
        const fullPath = path.join(this.uploadsDir, filePath.replace('/uploads/', ''));
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }
    } catch (error) {
      logger.error('Error deleting file', { 
        error: error instanceof Error ? error.message : String(error),
        filePath,
      });
    }
  }

  /**
   * Clean up uploaded files (for error handling)
   */
  static cleanupFiles(files: Express.Multer.File[]): void {
    files.forEach((file) => {
      try {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch (error) {
        logger.error('Error cleaning up file', { 
          error: error instanceof Error ? error.message : String(error),
          filename: file.filename,
        });
      }
    });
  }

  /**
   * Get file info for response
   */
  static getFileInfo(file: Express.Multer.File, type: UploadType) {
    return {
      filename: file.filename,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
      url: `/uploads/${type}/${file.filename}`
    };
  }
}
