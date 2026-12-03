import type { RequestHandler } from 'express';
import { extname } from 'node:path';
import multer from 'multer';
import sharp from 'sharp';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;
const MAX_PIXELS = 16_000_000;
const formats = new Map([
  ['image/jpeg', { format: 'jpeg', extensions: ['.jpeg', '.jpg'] }],
  ['image/png', { format: 'png', extensions: ['.png'] }],
  ['image/webp', { format: 'webp', extensions: ['.webp'] }],
]);

export class InvalidPublicationPhotoError extends Error {}

const parseMultipart = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_BYTES + 1,
    files: MAX_PHOTOS,
    fields: 1,
    fieldSize: 100 * 1024,
    parts: MAX_PHOTOS + 2,
    fieldNameSize: 32,
  },
}).array('photos', MAX_PHOTOS);

let activeUploads = 0;

export const readPublicationUpload: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next();

  if (activeUploads >= 4) {
    res.status(503).json({ error: 'Envios de fotografias ocupados. Tente novamente em instantes.' });
    return;
  }
  activeUploads++;
  res.once('close', () => { activeUploads--; });

  parseMultipart(req, res, (error: unknown) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError &&
        ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE'].includes(error.code);
      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Envio grande demais. Cada foto pode ter até 5 MB.' :
          'Envio inválido. Envie os dados do caso e até três fotografias.',
      });
      return;
    }

    if (Object.keys(req.body).length !== 1 || typeof req.body.publication !== 'string') {
      res.status(400).json({ error: 'Informe os dados da publicação no campo publication.' });
      return;
    }
    try {
      req.body = JSON.parse(req.body.publication);
    } catch {
      res.status(400).json({ error: 'Os dados da publicação devem estar em JSON válido.' });
      return;
    }
    next();
  });
};

function detectPhotoFormat(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function sanitizePublicationPhoto(file: Express.Multer.File) {
  const expected = formats.get(file.mimetype);
  if (!file.buffer.length || file.buffer.length > MAX_PHOTO_BYTES) {
    throw new InvalidPublicationPhotoError('Cada fotografia deve ter entre 1 byte e 5 MB.');
  }
  if (!expected?.extensions.includes(extname(file.originalname).toLowerCase())) {
    throw new InvalidPublicationPhotoError('Use fotografias JPEG, PNG ou WebP com extensão compatível.');
  }

  if (detectPhotoFormat(file.buffer) !== expected.format) {
    throw new InvalidPublicationPhotoError('O conteúdo da fotografia não corresponde ao formato indicado.');
  }

  try {
    const image = sharp(file.buffer, { failOn: 'warning', limitInputPixels: MAX_PIXELS });
    const metadata = await image.metadata();
    if (metadata.format !== expected.format || (metadata.pages ?? 1) > 1) {
      throw new Error('Formato incompatível');
    }
    // A recodificação aplica a orientação e descarta EXIF, ICC, XMP e bytes anexados.
    const content = await image.rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (content.length > MAX_PHOTO_BYTES) throw new Error('Saída acima do limite');
    return Uint8Array.from(content);
  } catch {
    throw new InvalidPublicationPhotoError('Fotografia inválida, animada ou acima do limite de 16 megapixels.');
  }
}
