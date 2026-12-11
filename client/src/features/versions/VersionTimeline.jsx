export function VersionTimeline({ items, selectedId, onSelect, busy }) {
  if (!items.length) return <p>No versions on this page.</p>;
  return (
    <div className="version-timeline">
      <div className="version-timeline-heading">
        <div>
          <span className="eyebrow">SAVED SNAPSHOTS</span>
          <h2>Version timeline</h2>
        </div>
        <span>Newest first · branches may exist</span>
      </div>
      <ol>
        {items.map((item) => (
          <li key={item._id}>
            <button
              type="button"
              className={`version-timeline-item ${selectedId === item._id ? 'is-selected' : ''}`}
              aria-pressed={selectedId === item._id}
              disabled={busy}
              onClick={() => onSelect(item._id)}
            >
              <span className="version-dot" aria-hidden="true" />
              <span className="version-timeline-content">
                <strong>{item.label || 'Original snapshot'}</strong>
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
                <span>{item.changeSummary || 'Saved snapshot'}</span>
                <small>{item.parentVersion ? 'Child version' : 'Original snapshot'}</small>
              </span>
              <span aria-hidden="true">↗</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
