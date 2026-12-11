export function csvCell(value) {
  let text = String(value ?? '').replace(/\0/g, '');
  // Control characters can precede a spreadsheet formula.
  // eslint-disable-next-line no-control-regex
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function benchmarkCsv(report) {
  const keys = [
    'strategy',
    'cacheMode',
    'samples',
    'providerCalls',
    'cacheHits',
    'cacheMisses',
    'validationFailures',
    'otherFailures',
    'retryCount',
    'inputTokens',
    'outputTokens',
    'queueWaitMs',
    'p50Ms',
    'p95Ms'
  ];
  return (
    '\ufeff' +
    [keys, ...report.results.map((row) => keys.map((key) => row[key]))]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n') +
    '\r\n'
  );
}
