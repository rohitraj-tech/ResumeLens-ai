import PDFDocument from 'pdfkit';

export function csvCell(value) {
  let text = String(value ?? '').replace(/\0/g, '');
  // Control characters can precede a spreadsheet formula.
  // eslint-disable-next-line no-control-regex
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function skillGapCsv(analysis) {
  const rows = [['Skill', 'Importance', 'Match', 'Evidence', 'Recommendation']];
  for (const item of analysis.result?.requirements || []) {
    rows.push([
      item.skill,
      item.importance,
      item.match,
      item.evidence?.quote || '',
      (analysis.result.recommendations || []).find((r) =>
        r.text?.toLowerCase().includes(String(item.skill).toLowerCase())
      )?.text || ''
    ]);
  }
  return '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
// Strip control characters before sending text to the PDF renderer.
/* eslint-disable no-control-regex */
const safeText = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, 2000);
/* eslint-enable no-control-regex */
export function analysisPdf(analysis) {
  const doc = new PDFDocument({ margin: 48, info: { Title: 'ResumeLens AI analysis report' } });
  doc.fontSize(20).text('ResumeLens AI - Analysis report');
  doc
    .moveDown()
    .fontSize(10)
    .text(
      `Job: ${safeText(analysis.jobTitle || 'Unavailable')} | Company: ${safeText(analysis.company || 'Unavailable')}`
    );
  doc.text(
    `Created: ${new Date(analysis.createdAt).toISOString()} | Provider: ${safeText(analysis.provider)}`
  );
  doc
    .moveDown()
    .fontSize(14)
    .text(
      `Estimated job-match score: ${analysis.scoring?.total == null ? 'Unavailable' : `${analysis.scoring.total}%`}`
    );
  doc
    .fontSize(10)
    .text(
      'Not an official ATS score or hiring probability. A quotation shows text occurrence, not proof of ability.'
    );
  doc.moveDown().fontSize(14).text('Requirements and evidence');
  for (const item of (analysis.result?.requirements || []).slice(0, 100)) {
    doc
      .moveDown(0.5)
      .fontSize(11)
      .text(`${safeText(item.skill)} - ${safeText(item.importance)} - ${safeText(item.match)}`);
    doc
      .fontSize(9)
      .text(
        item.evidence?.quote
          ? `Evidence: ${safeText(item.evidence.quote)}`
          : 'No supporting evidence found.'
      );
  }
  doc.moveDown().fontSize(14).text('Recommendations');
  for (const item of (analysis.result?.recommendations || []).slice(0, 100))
    doc.fontSize(10).text(`- ${safeText(item.text)}`);
  doc.end();
  return doc;
}
