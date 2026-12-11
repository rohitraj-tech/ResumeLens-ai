import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { isVerifiedEvidence } from '@/features/analysis/EvidenceExplorer';

export function SkillEvidence({ item, analysisId }) {
  const [open, setOpen] = useState(false);
  const detail = useQuery({
    queryKey: ['analysis-detail', analysisId],
    queryFn: () => documentRequest(`/analyses/${analysisId}`),
    enabled: open,
    retry: false,
    staleTime: 30000
  });
  const analysis = detail.data?.analysis;
  return (
    <details className="skill-evidence" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>View evidence</summary>
      {open && (
        <div>
          {detail.isPending && <p role="status">Checking saved quotations…</p>}
          {detail.isError && (
            <div role="alert">
              <p>Could not load evidence.</p>
              <button className="button secondary" onClick={() => detail.refetch()}>
                Retry evidence
              </button>
            </div>
          )}
          {analysis && (
            <>
              <p>
                <strong>Job:</strong>{' '}
                {isVerifiedEvidence(item.jobEvidence, analysis.jobSnapshot)
                  ? `“${item.jobEvidence.quote}”`
                  : 'Quotation unavailable or not verifiable.'}
              </p>
              <p>
                <strong>Resume:</strong>{' '}
                {!item.evidence
                  ? 'No supporting evidence found.'
                  : isVerifiedEvidence(item.evidence, analysis.resumeSnapshot)
                    ? `“${item.evidence.quote}”`
                    : 'Quotation unavailable or not verifiable.'}
              </p>
              <p>Verified quotations confirm text presence, not professional ability.</p>
              <Link to={`/app/analysis?id=${analysisId}`}>
                Open analysis and Evidence Explorer →
              </Link>
            </>
          )}
        </div>
      )}
    </details>
  );
}
