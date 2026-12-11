import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { AppError } from '../../shared/errors/AppError.js';

let active = 0;
export async function parseDocument(file, config) {
  if (!file)
    throw new AppError('Choose a PDF or DOCX file.', { statusCode: 400, code: 'FILE_REQUIRED' });
  const extension = extname(file.originalname).toLowerCase();
  const isPdf =
    extension === '.pdf' &&
    file.mimetype === 'application/pdf' &&
    file.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'));
  const isDocx =
    extension === '.docx' &&
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
    file.buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (!isPdf && !isDocx)
    throw new AppError('File extension, type, or signature is invalid. Use a PDF or DOCX file.', {
      statusCode: 415,
      code: 'INVALID_FILE'
    });
  if (active >= (config.PARSER_CONCURRENCY ?? 4))
    throw new AppError('Document processing is busy. Please retry shortly.', {
      statusCode: 503,
      code: 'PARSER_BUSY'
    });
  active++;
  try {
    return await new Promise((resolve, reject) => {
      const worker = fork(fileURLToPath(new URL('./parser.worker.js', import.meta.url)), [], {
        execArgv: ['--max-old-space-size=192'],
        stdio: ['ignore', 'ignore', 'ignore', 'ipc']
      });
      let done = false;
      const finish = (error, text) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        worker.kill();
        error ? reject(error) : resolve(text);
      };
      const timer = setTimeout(
        () =>
          finish(
            new AppError('Document processing timed out. Try a simpler document.', {
              statusCode: 422,
              code: 'PARSER_TIMEOUT'
            })
          ),
        config.PARSER_TIMEOUT_MS
      );
      worker.on('message', (result) => {
        // Node's watch mode can send its own IPC messages to forked processes.
        if (result?.kind !== 'resumelens-parser-result') return;
        if (typeof result.error === 'string') {
          finish(new AppError(result.error, { statusCode: 422, code: 'PARSER_FAILED' }));
        } else if (typeof result.text === 'string') {
          finish(null, result.text);
        } else {
          finish(
            new AppError('Document processing failed. Try another file.', {
              statusCode: 422,
              code: 'PARSER_FAILED'
            })
          );
        }
      });
      worker.once('error', () =>
        finish(
          new AppError('Document processing failed. Try another file.', {
            statusCode: 422,
            code: 'PARSER_FAILED'
          })
        )
      );
      worker.once('exit', () => {
        if (!done)
          finish(
            new AppError('Document processing failed. Try another file.', {
              statusCode: 422,
              code: 'PARSER_FAILED'
            })
          );
      });
      worker.send(
        { data: file.buffer.toString('base64'), type: isPdf ? 'pdf' : 'docx' },
        (error) => {
          if (error)
            finish(
              new AppError('Document processing failed. Try another file.', {
                statusCode: 422,
                code: 'PARSER_FAILED'
              })
            );
        }
      );
    });
  } finally {
    active--;
  }
}
