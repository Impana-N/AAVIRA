import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/session.js';
import { config } from '../config.js';
import { badRequest, handler, notFoundError } from '../lib/http.js';
import { newId, nowIso } from '../lib/util.js';
import { assertWeddingAccess } from '../services/weddings.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});

export const uploadsRouter = Router();
export const mediaRouter = Router();

interface DetectedType {
  mime: string;
  ext: string;
}

/** Magic-byte sniffing so a renamed executable or SVG can never be stored. */
function detectImage(buffer: Buffer): DetectedType | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

uploadsRouter.post(
  '/',
  requireAuth,
  (req, res, next) => {
    upload.single('file')(req, res, (error: unknown) => {
      if (error) {
        const code = (error as { code?: string }).code;
        next(
          badRequest(
            code === 'LIMIT_FILE_SIZE'
              ? 'That image is too large. Please use one under 4 MB.'
              : 'We could not read that upload. Please try another image.',
          ),
        );
        return;
      }
      next();
    });
  },
  handler(async (req, res) => {
    const db = req.db;
    const file = req.file;
    if (!file || !file.buffer?.length) throw badRequest('Please choose an image to upload.');

    const detected = detectImage(file.buffer);
    if (!detected) throw badRequest('Only JPG, PNG or WebP images are supported.');

    const weddingId = typeof req.body?.weddingId === 'string' ? req.body.weddingId : '';
    if (weddingId) assertWeddingAccess(db, req.user!.id, weddingId);

    const blobId = newId('img');
    const now = nowIso();

    db.transaction(() => {
      db.prepare('INSERT INTO media_blobs (id, mime, bytes, size, created_at) VALUES (?, ?, ?, ?, ?)').run(
        blobId,
        detected.mime,
        file.buffer,
        file.buffer.length,
        now,
      );
      if (weddingId) {
        db.prepare(
          `INSERT INTO media (id, wedding_id, kind, url, caption, uploaded_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          newId('med'),
          weddingId,
          typeof req.body?.kind === 'string' ? req.body.kind.slice(0, 30) : 'cover',
          `/api/media/${blobId}`,
          null,
          req.user!.id,
          now,
        );
      }
    })();

    res.status(201).json({
      url: `/api/media/${blobId}`,
      mime: detected.mime,
      size: file.buffer.length,
      extension: detected.ext,
    });
  }),
);

mediaRouter.get(
  '/:id',
  handler(async (req, res) => {
    const row = req.db
      .prepare('SELECT mime, bytes, size FROM media_blobs WHERE id = ?')
      .get(String(req.params.id)) as { mime: string; bytes: Buffer; size: number } | undefined;
    if (!row) throw notFoundError('That image is no longer available.');

    res.setHeader('Content-Type', row.mime);
    res.setHeader('Content-Length', String(row.size));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(row.bytes);
  }),
);
