import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentRequest } from '@/features/documents/api';
import { benchmarkCsv } from '@/utils/csv';
import { ExecutionTimeline } from './ExecutionTimeline';
import { BenchmarkResults } from './BenchmarkResults';
import { CacheInspector } from './CacheInspector';
import { SystemHealth } from './SystemHealth';
import './lab.css';

export function LabPage() {
  const [samples, setSamples] = useState(20);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const controller = useRef(null);
  const executions = useQuery({
    queryKey: ['lab-executions'],
    queryFn: () => documentRequest('/lab/executions'),
    retry: false
  });
  const validSamples =
    Number.isInteger(Number(samples)) && Number(samples) >= 1 && Number(samples) <= 100;
  useEffect(() => () => controller.current?.abort(), []);
  async function run() {
    if (controller.current || !validSamples) return;
    setError('');
    setReport(null);
    setRunning(true);
    const active = new AbortController();
    controller.current = active;
    try {
      const result = await documentRequest('/lab/benchmark', {
        method: 'POST',
        body: { sampleCount: Number(samples) },
        signal: active.signal
      });
      if (result.cancelled) setError('Benchmark cancelled.');
      else setReport(result);
    } catch (err) {
      setError(err.name === 'AbortError' ? 'Benchmark cancelled.' : err.message);
    } finally {
      controller.current = null;
      setRunning(false);
    }
  }
  function exportReport(format = 'json') {
    const url = URL.createObjectURL(
      new Blob([format === 'csv' ? benchmarkCsv(report) : JSON.stringify(report, null, 2)], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumelens-synthetic-benchmark.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <main className="overview page-width document-page lab-page lab-workspace">
      <div className="eyebrow">WORKSPACE / AI ENGINEERING LAB</div>
      <h1>Measure the machinery.</h1>
      <p>
        Inspect your application's recorded events and run a reproducible experiment on fictional
        examples. These are application traces, not private model reasoning.
      </p>
      <section className="lab-panel lab-intro">
        <div>
          <span className="eyebrow">EXPERIMENT / DETERMINISTIC MOCK</span>
          <h2>Compare request strategies</h2>
          <p>
            Measure sequential and grouped requests using the mock provider. Cold and warm runs use
            an isolated in-memory experiment cache, not the application's analysis cache.
          </p>
          <p>
            Live provider benchmarks are not available in this application. No external AI provider
            is called by this experiment.
          </p>
        </div>
        <div className="lab-controls">
          <label htmlFor="samples">Samples per configuration</label>
          <input
            id="samples"
            type="number"
            min="1"
            max="100"
            value={samples}
            onChange={(event) => setSamples(event.target.value)}
            disabled={running}
          />
          <small>1–100 samples · p95 requires 20</small>
          <div className="lab-actions">
            <button className="button primary" onClick={run} disabled={running || !validSamples}>
              Run benchmark
            </button>
            {running && (
              <button className="button secondary" onClick={() => controller.current?.abort()}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </section>
      {error && <p role="status">{error}</p>}
      {running && <p role="status">Running synthetic experiment…</p>}
      {report && <BenchmarkResults report={report} onExport={exportReport} />}
      <CacheInspector report={report} running={running} onRefresh={run} canRun={validSamples} />
      <ExecutionTimeline executions={executions} />
      <SystemHealth executions={executions} />
    </main>
  );
}
