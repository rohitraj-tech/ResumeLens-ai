import { AppError } from '../../shared/errors/AppError.js';

// Only light formatting is accepted automatically: all substantive tokens, including numbers
// and negations, must remain in the same order. This is conservative, not a truth guarantee.
const connectors = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'to',
  'of',
  'in',
  'on',
  'for',
  'with',
  'at',
  'by'
]);
function substantive(text) {
  return (
    text
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+(?:[.+#%'-][\p{L}\p{N}]+)*[+#%]*/gu) || []
  ).filter((token) => !connectors.has(token));
}
export function validateRewrite(original, suggestion) {
  if (typeof suggestion !== 'string' || !suggestion.trim() || suggestion.length > 1500)
    throw new AppError('The provider returned an invalid suggestion.', {
      statusCode: 502,
      code: 'UNSUPPORTED_SUGGESTION'
    });
  const before = substantive(original);
  const after = substantive(suggestion);
  const currency = (text) => text.match(/[$€£₹]\s*\d[\d,.]*/g) || [];
  if (
    !before.length ||
    JSON.stringify(before) !== JSON.stringify(after) ||
    JSON.stringify(currency(original)) !== JSON.stringify(currency(suggestion))
  )
    throw new AppError(
      'The suggestion changed unsupported content. No suggestion was saved; try again.',
      { statusCode: 422, code: 'UNSUPPORTED_SUGGESTION' }
    );
  return suggestion.trim();
}
