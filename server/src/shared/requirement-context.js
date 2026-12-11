export function requirementImportance(job, position) {
  const lineStart = job.lastIndexOf('\n', position - 1) + 1;
  const lineEnd = job.indexOf('\n', position);
  const line = job.slice(lineStart, lineEnd < 0 ? job.length : lineEnd);
  if (/\b(preferred|desirable|nice to have|optional)\b/i.test(line)) return 'preferred';
  if (/\b(required|must|essential|minimum)\b/i.test(line)) return 'required';
  for (const previous of job.slice(0, lineStart).split('\n').reverse()) {
    const heading = previous.trim();
    if (/^(?:required(?: skills| qualifications)?|requirements|must[- ]haves)\s*:?$/i.test(heading))
      return 'required';
    if (
      /^(?:preferred(?: skills| qualifications)?|nice[- ]to[- ]have|optional(?: skills)?)\s*:?$/i.test(
        heading
      )
    )
      return 'preferred';
    if (
      /^(?:responsibilities|about (?:the )?(?:role|company)|benefits|what you(?:'|’)ll do)\s*:?$/i.test(
        heading
      ) ||
      /^[a-z][a-z &/-]{2,60}:$/i.test(heading)
    )
      break;
  }
  return 'uncertain';
}
