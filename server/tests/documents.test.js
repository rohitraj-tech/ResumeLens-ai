import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import PDFDocument from 'pdfkit';
import { parseDocument } from '../src/modules/documents/parser.js';
import { prepareResume } from '../src/modules/documents/document.utils.js';

const config = { PARSER_TIMEOUT_MS: 15000 };
const pdfType = 'application/pdf';
const docxType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const file = (name, mimetype, buffer) => ({ originalname: name, mimetype, buffer });
async function syntheticPdf(options = {}) {
  const doc = new PDFDocument(options);
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.text('Experience\nBuilt synthetic test software.');
  doc.end();
  return finished;
}
async function blankPdf() {
  const doc = new PDFDocument();
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.end();
  return finished;
}
async function syntheticDocx(content = 'Synthetic engineering experience') {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${content}</w:t></w:r></w:p></w:body></w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

describe('resume processing', () => {
  it('extracts synthetic PDF and DOCX documents', async () => {
    expect(
      await parseDocument(file('resume.pdf', pdfType, await syntheticPdf()), config)
    ).toContain('Built synthetic test software');
    expect(
      await parseDocument(file('resume.docx', docxType, await syntheticDocx()), config)
    ).toContain('Synthetic engineering experience');
  }, 30000);
  it('rejects mismatched signatures and corrupt documents', async () => {
    await expect(
      parseDocument(file('resume.pdf', pdfType, Buffer.from('not a pdf')), config)
    ).rejects.toMatchObject({ code: 'INVALID_FILE' });
    await expect(
      parseDocument(file('resume.pdf', pdfType, Buffer.from('%PDF-broken')), config)
    ).rejects.toMatchObject({ code: 'PARSER_FAILED' });
  }, 30000);
  it('detects a PDF without extractable text', async () => {
    const text = await parseDocument(file('scanned.pdf', pdfType, await blankPdf()), config);
    expect(() => prepareResume(text, 30000)).toThrow(/Scanned documents/);
  }, 30000);
  it('reports password-protected PDFs clearly', async () => {
    const buffer = await syntheticPdf({
      userPassword: 'synthetic-password',
      ownerPassword: 'synthetic-owner'
    });
    await expect(parseDocument(file('protected.pdf', pdfType, buffer), config)).rejects.toThrow(
      /password-protected/i
    );
  }, 30000);
  it('rejects DOCX decompression bombs', async () => {
    const buffer = await syntheticDocx('x'.repeat(11 * 1024 * 1024));
    await expect(
      parseDocument(file('resume.docx', docxType, buffer), config)
    ).rejects.toMatchObject({ code: 'PARSER_FAILED' });
  }, 30000);
  it('normalizes, identifies sections, and enforces text limits', () => {
    const prepared = prepareResume('  EXPERIENCE\r\nBuilt   things\n\n\nSKILLS\nJS ', 100);
    expect(prepared.text).toBe('EXPERIENCE\nBuilt things\n\nSKILLS\nJS');
    expect(prepared.sections).toEqual(['EXPERIENCE', 'SKILLS']);
    expect(prepared.contentHash).toBe(
      prepareResume('EXPERIENCE\nBuilt things\n\nSKILLS\nJS', 100).contentHash
    );
    expect(() => prepareResume('   ', 100)).toThrow();
    expect(() => prepareResume('x'.repeat(101), 100)).toThrow();
  });
});
