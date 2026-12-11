import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import yauzl from 'yauzl';

async function validateArchive(buffer) {
  return new Promise((resolve, reject) =>
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(error);
      let count = 0;
      let total = 0;
      let hasDocument = false;
      zip.on('error', reject);
      zip.on('end', () => (hasDocument ? resolve() : reject(new Error('Invalid DOCX archive'))));
      zip.on('entry', (entry) => {
        count += 1;
        total += entry.uncompressedSize;
        if (entry.fileName === 'word/document.xml') hasDocument = true;
        if (
          count > 1000 ||
          total > 20 * 1024 * 1024 ||
          entry.uncompressedSize > 10 * 1024 * 1024 ||
          entry.generalPurposeBitFlag & 1
        ) {
          zip.close();
          return reject(new Error('DOCX archive exceeds safety limits or is encrypted'));
        }
        if (/\/$/.test(entry.fileName)) return zip.readEntry();
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);
          let actual = 0;
          stream.on('data', (chunk) => {
            actual += chunk.length;
            if (actual > entry.uncompressedSize || actual > 10 * 1024 * 1024) {
              stream.destroy();
              zip.close();
              reject(new Error('DOCX decompression limit exceeded'));
            }
          });
          stream.on('error', reject);
          stream.on('end', () => zip.readEntry());
        });
      });
      zip.readEntry();
    })
  );
}
async function parse(input) {
  const buffer = Buffer.from(input.data, 'base64');
  if (input.type === 'docx') {
    await validateArchive(buffer);
    return (await mammoth.extractRawText({ buffer })).value;
  }
  const parser = new PDFParse({ data: new Uint8Array(buffer), verbosity: 0 });
  try {
    return (await parser.getText({ pageJoiner: '\n' })).text;
  } finally {
    await parser.destroy();
  }
}
process.once('message', async (input) => {
  try {
    process.send({ kind: 'resumelens-parser-result', text: await parse(input) });
  } catch (error) {
    process.send({
      kind: 'resumelens-parser-result',
      error: /password|encrypted/i.test(String(error.message))
        ? 'This document is password-protected or encrypted. Please upload an unlocked copy.'
        : 'The document could not be parsed. It may be corrupted or exceed safety limits.'
    });
  }
});
