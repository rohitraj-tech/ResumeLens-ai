import { createHash } from 'node:crypto';
import { AppError } from '../../shared/errors/AppError.js';

// Control characters are removed deliberately before text is saved or hashed.
/* eslint-disable no-control-regex */
export function normalizeText(input) {
  return input
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[\t \u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
/* eslint-enable no-control-regex */
export function prepareResume(input, maxChars) {
  const text = normalizeText(input);
  if (!text)
    throw new AppError(
      'Resume text is empty. Scanned documents require OCR and are not supported.',
      { statusCode: 422, code: 'EMPTY_RESUME' }
    );
  if (text.length > maxChars)
    throw new AppError(`Resume text exceeds ${maxChars} characters.`, {
      statusCode: 413,
      code: 'RESUME_TOO_LARGE'
    });
  const headings =
    /^(summary|profile|objective|experience|work experience|employment|education|skills|technical skills|projects|certifications|awards|volunteer experience)\s*:??$/i;
  const sections = [
    ...new Set(
      text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => headings.test(line))
        .map((line) => line.replace(/:$/, ''))
    )
  ];
  return { text, contentHash: createHash('sha256').update(text, 'utf8').digest('hex'), sections };
}
