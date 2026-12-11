import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({
  fork: () => {
    const worker = new EventEmitter();
    worker.kill = vi.fn();
    worker.send = (_input, callback) => {
      callback();
      setImmediate(() => {
        worker.emit('message', { 'watch:require': ['internal dependency'] });
        worker.emit('message', { kind: 'resumelens-parser-result', text: 'Synthetic resume text' });
      });
    };
    return worker;
  }
}));

import { parseDocument } from '../src/modules/documents/parser.js';

describe('document parser IPC', () => {
  it('ignores unrelated watch-mode messages before the parser result', async () => {
    const file = {
      originalname: 'synthetic.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-synthetic')
    };
    await expect(parseDocument(file, { PARSER_TIMEOUT_MS: 1000 })).resolves.toBe(
      'Synthetic resume text'
    );
  });
});
