import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const imageExtensions = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};
const imageSignatures = {
  'image/jpeg': header => header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff,
  'image/png': header => header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': header => header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP'
};
const profileImageFilenamePattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.(jpg|png|webp)$/i;
const uploadDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'uploads',
  'profile-images'
);

export const PROFILE_IMAGE_UPLOAD_DIR = uploadDirectory;

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      fs.mkdir(uploadDirectory, { recursive: true })
        .then(() => callback(null, uploadDirectory))
        .catch(callback);
    },
    filename: (req, file, callback) => {
      callback(null, `${randomUUID()}${imageExtensions[file.mimetype]}`);
    }
  }),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    if (!Object.hasOwn(imageExtensions, file.mimetype)) {
      const error = new Error('Only JPEG, PNG, and WebP profile images are allowed');
      error.statusCode = 400;
      return callback(error);
    }
    return callback(null, true);
  }
});

export const uploadProfileImage = (req, res, next) => {
  upload.single('profileImage')(req, res, error => {
    if (!error) {
      const validateImage = async () => {
        if (req.file) {
          const fileHandle = await fs.open(req.file.path, 'r');
          let header;
          try {
            header = Buffer.alloc(12);
            await fileHandle.read(header, 0, header.length, 0);
          } finally {
            await fileHandle.close();
          }

          if (!imageSignatures[req.file.mimetype](header)) {
            await cleanupUploadedProfileImage(req.file);
            return res.status(400).json({
              success: false,
              message: 'The uploaded file is not a valid JPEG, PNG, or WebP image'
            });
          }
        }
        return next();
      };

      validateImage().catch(async validationError => {
        await cleanupUploadedProfileImage(req.file);
        next(validationError);
      });
      return;
    }

    if (error instanceof multer.MulterError) {
      const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(statusCode).json({
        success: false,
        message: error.code === 'LIMIT_FILE_SIZE'
          ? 'Profile image must be 5 MB or smaller'
          : error.message
      });
    }

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }

    return next(error);
  });
};

export const getProfileImageUrl = file => `/uploads/profile-images/${file.filename}`;

export const removeUploadedProfileImage = async file => {
  if (!file || !profileImageFilenamePattern.test(file.filename)) return;

  try {
    await fs.unlink(path.join(uploadDirectory, file.filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
};

export const removeStoredProfileImage = async imageUrl => {
  if (typeof imageUrl !== 'string') return;

  let pathname;
  try {
    pathname = new URL(imageUrl, 'http://localhost').pathname;
  } catch {
    return;
  }

  const prefix = '/uploads/profile-images/';
  if (!pathname.startsWith(prefix)) return;

  const filename = pathname.slice(prefix.length);
  if (!profileImageFilenamePattern.test(filename)) return;

  try {
    await fs.unlink(path.join(uploadDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
};

export const cleanupUploadedProfileImage = async file => {
  try {
    await removeUploadedProfileImage(file);
  } catch (error) {
    console.error('Failed to remove an uncommitted profile image upload:', error);
  }
};
