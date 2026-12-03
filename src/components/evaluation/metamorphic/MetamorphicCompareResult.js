import React, { useState } from 'react';

function formatJaccard(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(3);
}

function MetaCard({ title, meta }) {
  if (!meta) return null;
  return (
    <div className="card h-100">
      <div className="card-header py-2">
        <strong>{title}</strong>
      </div>
      <div className="card-body py-2">
        <dl className="row mb-0 small">
          <dt className="col-5">Execution</dt>
          <dd className="col-7">#{meta.execution_id ?? '—'}</dd>
          <dt className="col-5">Prompt alias</dt>
          <dd className="col-7">{meta.prompt_alias || '—'}</dd>
          <dt className="col-5">Prompt version</dt>
          <dd className="col-7">{meta.prompt_version || '—'}</dd>
          <dt className="col-5">LLM</dt>
          <dd className="col-7">{meta.llm_system_label || '—'}</dd>
          <dt className="col-5">Seed paper</dt>
          <dd className="col-7">{meta.seed_paper_id ?? '—'}</dd>
          <dt className="col-5">Status</dt>
          <dd className="col-7">{meta.status || '—'}</dd>
        </dl>
      </div>
    </div>
  );
}

function KeysPreview({ title, keys }) {
  const [open, setOpen] = useState(false);
  const list = Array.isArray(keys) ? keys : [];
  if (list.length === 0) return null;

  return (
    <div className="mb-2">
      <button
        type="button"
        className="btn btn-link btn-sm p-0 text-decoration-none"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <i className={`fas fa-chevron-${open ? 'down' : 'right'} me-1`} aria-hidden="true" />
        {title} ({list.length})
      </button>
      {open && (
        <ul className="small mb-0 mt-1 ps-3">
          {list.map((key) => (
            <li key={key} className="font-monospace">
              {key}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DetailValue({ value }) {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    return (
      <pre className="small mb-0 bg-light border rounded p-2 overflow-auto">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }
  return String(value);
}

function MetamorphicCompareResult({ result }) {
  if (!result) return null;

  const metrics = result.metrics || {};
  const details = result.details && typeof result.details === 'object' ? result.details : {};
  const identitySummary =
    details.identity && typeof details.identity === 'object' ? details.identity : null;
  const passed = Boolean(result.passed);

  const detailEntries = Object.entries(details).filter(
    ([key]) => key !== 'expected' && key !== 'identity',
  );

  return (
    <div className="mt-4">
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <span
          className={`badge fs-5 ${passed ? 'bg-success' : 'bg-danger'}`}
          style={{ letterSpacing: '0.04em' }}
        >
          {passed ? 'PASS' : 'FAIL'}
        </span>
        <div>
          <div className="fw-semibold">
            {result.mr_id}
            {result.mr_name ? ` — ${result.mr_name}` : ''}
          </div>
          {details.expected != null && (
            <div className="text-muted small">Expected: {String(details.expected)}</div>
          )}
        </div>
        {result.result_id != null && (
          <span className="badge bg-secondary">Saved as result #{result.result_id}</span>
        )}
        {result.metamorphic_prompt_pair_id != null && (
          <span className="badge bg-info text-dark">
            Pair #{result.metamorphic_prompt_pair_id}
          </span>
        )}
      </div>

      <div className="d-flex flex-wrap gap-2 mb-3">
        <span className="badge bg-primary">|source| {metrics.source_size ?? '—'}</span>
        <span className="badge bg-primary">|follow-up| {metrics.follow_up_size ?? '—'}</span>
        <span className="badge bg-info text-dark">|∩| {metrics.intersection_size ?? '—'}</span>
        <span className="badge bg-dark">Jaccard {formatJaccard(metrics.jaccard)}</span>
        <span className={`badge ${metrics.follow_up_subseteq_source ? 'bg-success' : 'bg-secondary'}`}>
          follow-up ⊆ source: {metrics.follow_up_subseteq_source ? 'yes' : 'no'}
        </span>
        <span className={`badge ${metrics.source_subseteq_follow_up ? 'bg-success' : 'bg-secondary'}`}>
          source ⊆ follow-up: {metrics.source_subseteq_follow_up ? 'yes' : 'no'}
        </span>
        {result.verified_only ? (
          <span className="badge bg-warning text-dark">verified only</span>
        ) : null}
        <span className={`badge ${result.include_partial !== false ? 'bg-success' : 'bg-secondary'}`}>
          partial identity: {result.include_partial !== false ? 'on' : 'off'}
        </span>
        {result.comparison_profile_id != null && (
          <span className="badge bg-secondary">
            profile #{result.comparison_profile_id}
          </span>
        )}
        {identitySummary && (
          <>
            <span className="badge bg-info text-dark">
              FULL pairs {identitySummary.full_pairs ?? '—'}
            </span>
            <span className="badge bg-info text-dark">
              PARTIAL pairs {identitySummary.partial_pairs ?? '—'}
            </span>
          </>
        )}
      </div>

      {detailEntries.length > 0 && (
        <div className="card mb-3">
          <div className="card-header py-2">
            <strong>Details</strong>
          </div>
          <div className="card-body py-2">
            <dl className="row mb-0 small">
              {detailEntries.map(([key, value]) => (
                <React.Fragment key={key}>
                  <dt className="col-sm-3">{key}</dt>
                  <dd className="col-sm-9">
                    <DetailValue value={value} />
                  </dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        </div>
      )}

      <div className="row g-3 mb-3">
        <div className="col-md-6">
          <MetaCard title="Source execution" meta={result.source} />
        </div>
        <div className="col-md-6">
          <MetaCard title="Follow-up execution" meta={result.follow_up} />
        </div>
      </div>

      <div className="card">
        <div className="card-header py-2">
          <strong>Citation key previews</strong>
        </div>
        <div className="card-body py-2">
          <KeysPreview title="Source keys" keys={metrics.source_keys_preview} />
          <KeysPreview title="Follow-up keys" keys={metrics.follow_up_keys_preview} />
          <KeysPreview title="Intersection keys" keys={metrics.intersection_keys_preview} />
          {!metrics.source_keys_preview?.length
            && !metrics.follow_up_keys_preview?.length
            && !metrics.intersection_keys_preview?.length && (
              <div className="text-muted small mb-0">No key previews returned.</div>
            )}
        </div>
      </div>
    </div>
  );
}

export default MetamorphicCompareResult;
