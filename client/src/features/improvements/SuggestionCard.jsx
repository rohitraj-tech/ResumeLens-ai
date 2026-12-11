import { diffWordsWithSpace } from 'diff';

export function SuggestionCard({ item, index, busy, onEdit, onDecide, onCopy }) {
  return (
    <article className="studio-suggestion">
      <div className="studio-suggestion-header">
        <span className="eyebrow">SUGGESTION / {String(index + 1).padStart(2, '0')}</span>
        <span className="status-pill">
          {item.provider === 'mock' ? 'Mock simulation' : item.model}
          {item.cached ? ' · Cached' : ''} · {item.status}
        </span>
      </div>
      <p className="studio-reason">
        <strong>Why this change</strong>
        <br />
        {item.explanation}
      </p>
      <div className="studio-diff-label">
        <span>− Removed</span>
        <span>+ Added</span>
      </div>
      <div className="version-diff" aria-label="Suggestion comparison">
        {diffWordsWithSpace(item.original, item.suggestion).map((part, i) =>
          part.added ? (
            <ins key={i}>{part.value}</ins>
          ) : part.removed ? (
            <del key={i}>{part.value}</del>
          ) : (
            <span key={i}>{part.value}</span>
          )
        )}
      </div>
      <label className="auth-field">
        Edit suggestion
        <input
          value={item.suggestion}
          disabled={busy || item.status !== 'pending'}
          onChange={(event) => onEdit(index, event.target.value)}
        />
      </label>
      {item.edited && <p>Edited by you — check the factual accuracy before accepting.</p>}
      <div className="document-actions">
        <button
          className="button primary"
          disabled={busy || item.status !== 'pending'}
          onClick={() => onDecide(index, 'accepted')}
        >
          Accept
        </button>
        <button
          className="button secondary"
          disabled={busy || item.status !== 'pending'}
          onClick={() => onDecide(index, 'rejected')}
        >
          Reject
        </button>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => onCopy(item.suggestion)}
        >
          Copy improved bullet
        </button>
      </div>
    </article>
  );
}
