import React, { useEffect, useMemo, useState } from 'react';
import apiService from '../../../services/api';
import { ComparisonProfilePurpose, METAMORPHIC_RELATIONS } from '../../../models';
import useSeedPapersAndPrompts, { seedPaperLabel } from '../../../hooks/useSeedPapersAndPrompts';
import useComparisonProfiles from '../../../hooks/useComparisonProfiles';
import MultiEntityFilter from '../../comparer/MultiEntityFilter';
import ProfileSelect from '../../comparisonProfiles/ProfileSelect';
import { formatDate } from '../helpers';
import {
  buildSystemMrOverallMatrix,
  formatPassRateCell,
  normalizeReportPairs,
  sortSystemMrPairStats,
} from './metamorphicUtils';
import MrRelationInfoButton from './MrRelationInfoButton';

const ALL_MR_IDS = METAMORPHIC_RELATIONS.map((r) => r.id);

function formatJaccard(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(3);
}

function MetamorphicReportTab({ focusRequest = null }) {
  const {
    seedPapers,
    loading: seedPapersLoading,
    error: seedPapersError,
  } = useSeedPapersAndPrompts();
  const {
    profiles: gtComparisonProfiles,
    loading: profilesLoading,
  } = useComparisonProfiles(ComparisonProfilePurpose.GT_COMPARISON);

  const [selectedSeedPaperIds, setSelectedSeedPaperIds] = useState([]);
  const [selectedMrIds, setSelectedMrIds] = useState([...ALL_MR_IDS]);
  const [latestOnly, setLatestOnly] = useState(true);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [includePartial, setIncludePartial] = useState(true);
  const [comparisonProfileId, setComparisonProfileId] = useState(null);
  const [clientSystemKeys, setClientSystemKeys] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);

  const seedItems = useMemo(
    () => (Array.isArray(seedPapers) ? seedPapers.map((p) => ({ ...p, id: p.id })) : []),
    [seedPapers],
  );

  const systemKeyItems = useMemo(() => {
    const rows = Array.isArray(report?.rows) ? report.rows : [];
    const map = new Map();
    for (const row of rows) {
      const key = row?.system_key;
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          label: row.llm_system_label || key,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [report]);

  const matrix = useMemo(() => {
    const mrCols = selectedMrIds.length ? selectedMrIds : ALL_MR_IDS;
    return buildSystemMrOverallMatrix(report?.stats_by_system_mr_overall, mrCols);
  }, [report, selectedMrIds]);

  const filteredMatrixRows = useMemo(() => {
    if (!clientSystemKeys.length) return matrix.rows;
    const set = new Set(clientSystemKeys.map(String));
    return matrix.rows.filter((r) => set.has(String(r.systemKey)));
  }, [matrix.rows, clientSystemKeys]);

  const filteredRows = useMemo(() => {
    const rows = Array.isArray(report?.rows) ? report.rows : [];
    if (!clientSystemKeys.length) return rows;
    const set = new Set(clientSystemKeys.map(String));
    return rows.filter((r) => {
      if (r?.system_key == null) return true;
      return set.has(String(r.system_key));
    });
  }, [report, clientSystemKeys]);

  const reportPairs = useMemo(
    () => normalizeReportPairs(report?.pairs ?? report),
    [report],
  );

  const pairStatsRows = useMemo(() => {
    const sorted = sortSystemMrPairStats(report?.stats_by_system_mr_pair_overall);
    if (!clientSystemKeys.length) return sorted;
    const set = new Set(clientSystemKeys.map(String));
    return sorted.filter((row) => set.has(String(row?.system_key || '')));
  }, [report, clientSystemKeys]);

  useEffect(() => {
    if (!focusRequest?.seedPaperId || focusRequest.token == null) return undefined;
    const seedId = Number(focusRequest.seedPaperId);
    setSelectedSeedPaperIds([seedId]);
    setSelectedMrIds([...ALL_MR_IDS]);
    setLatestOnly(false);
    setVerifiedOnly(false);
    setIncludePartial(true);
    setComparisonProfileId(null);
    setClientSystemKeys([]);

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await apiService.getMetamorphicReport({
          seedPaperIds: [seedId],
          mrIds: ALL_MR_IDS,
          comparisonProfileId: null,
          includePartial: true,
          verifiedOnly: false,
          latestOnly: false,
        });
        if (!cancelled) setReport(data);
      } catch (err) {
        if (!cancelled) {
          setReport(null);
          setError(err?.message || 'Failed to load metamorphic report.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [focusRequest?.token, focusRequest?.seedPaperId]);

  useEffect(() => {
    if (focusRequest?.resultId == null || !report) return;
    const el = document.getElementById(`metamorphic-result-${focusRequest.resultId}`);
    if (el) el.scrollIntoView({ block: 'center' });
  }, [focusRequest?.resultId, focusRequest?.token, report]);

  const focusMissing = Boolean(
    focusRequest?.resultId != null
    && report
    && !(Array.isArray(report.rows) ? report.rows : []).some(
      (row) => Number(row?.result_id) === Number(focusRequest.resultId),
    ),
  );

  const toggleMr = (mrId) => {
    setSelectedMrIds((prev) => (
      prev.includes(mrId)
        ? prev.filter((id) => id !== mrId)
        : [...prev, mrId]
    ));
  };

  const handleFetch = async (e) => {
    e.preventDefault();
    setError(null);
    if (!selectedSeedPaperIds.length) {
      setError('Select at least one seed paper.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiService.getMetamorphicReport({
        seedPaperIds: selectedSeedPaperIds.map(Number),
        mrIds: selectedMrIds.length ? selectedMrIds : null,
        comparisonProfileId,
        includePartial,
        verifiedOnly,
        latestOnly,
      });
      setReport(data);
      setClientSystemKeys([]);
    } catch (err) {
      setReport(null);
      setError(err?.message || 'Failed to load metamorphic report.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">
          <i className="fas fa-table me-2" aria-hidden="true" />
          Metamorphic report
        </h4>
      </div>

      <div className="alert alert-info">
        Aggregate stored metamorphic test results by LLM × MR. When multiple pairs share the same LLM and MR,
        the pooled matrix combines them; the per-pair table and pairs catalog list each pair separately.
        Cross-LLM pairs stay in the drill-down table (<code>same_llm: false</code>) but are excluded from
        system aggregates.
      </div>

      {seedPapersError && (
        <div className="alert alert-warning">Could not load seed papers: {seedPapersError}</div>
      )}

      {focusRequest?.resultId != null && (
        <div className="alert alert-info">
          Opened from an automatic run. Result #{focusRequest.resultId} is highlighted when it is in this report.
        </div>
      )}
      {focusMissing && (
        <div className="alert alert-warning">
          Result #{focusRequest.resultId} is not in the loaded report for seed paper #{focusRequest.seedPaperId}.
        </div>
      )}

      <form onSubmit={handleFetch}>
        <MultiEntityFilter
          title="Seed papers"
          items={seedItems}
          selectedIds={selectedSeedPaperIds}
          onChange={setSelectedSeedPaperIds}
          getLabel={seedPaperLabel}
          loading={seedPapersLoading}
          minSelected={0}
          emptyMessage="No seed papers available."
          idPrefix="metamorphic-report-seed"
        />

        <div className="card mb-3">
          <div className="card-body">
            <div className="mb-3">
              <div className="form-label">Metamorphic relations</div>
              <div className="d-flex flex-wrap gap-3">
                {ALL_MR_IDS.map((mrId) => (
                  <div className="form-check" key={mrId}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`metamorphic-report-mr-${mrId}`}
                      checked={selectedMrIds.includes(mrId)}
                      onChange={() => toggleMr(mrId)}
                      disabled={loading}
                    />
                    <label className="form-check-label" htmlFor={`metamorphic-report-mr-${mrId}`}>
                      {mrId}
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-report-latest-only"
                    checked={latestOnly}
                    onChange={(e) => setLatestOnly(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-report-latest-only">
                    Latest only
                  </label>
                </div>
              </div>
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-report-verified-only"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-report-verified-only">
                    Verified only
                  </label>
                </div>
              </div>
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-report-include-partial"
                    checked={includePartial}
                    onChange={(e) => setIncludePartial(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-report-include-partial">
                    Include partial
                  </label>
                </div>
              </div>
            </div>

            <ProfileSelect
              id="metamorphic-report-comparison-profile"
              label="Comparison profile filter (optional)"
              profiles={gtComparisonProfiles}
              value={comparisonProfileId}
              onChange={setComparisonProfileId}
              loading={profilesLoading}
              disabled={loading}
              helperText="When set, only stored results that used this profile are included."
              manageLinkPurpose={ComparisonProfilePurpose.GT_COMPARISON}
            />
          </div>
        </div>

        {error && (
          <div className="alert alert-danger">
            <i className="fas fa-exclamation-triangle me-2" aria-hidden="true" />
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary mb-4" disabled={loading}>
          {loading ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Loading…
            </>
          ) : (
            <>
              <i className="fas fa-sync-alt me-2" aria-hidden="true" />
              Load report
            </>
          )}
        </button>
      </form>

      {report && (
        <>
          {systemKeyItems.length > 0 && (
            <MultiEntityFilter
              title="Filter LLMs (client-side)"
              items={systemKeyItems}
              selectedIds={clientSystemKeys}
              onChange={setClientSystemKeys}
              getLabel={(item) => item.label}
              emptyMessage="No same-LLM system keys in this report."
              idPrefix="metamorphic-report-system"
            />
          )}

          {Array.isArray(report.stats_by_mr) && report.stats_by_mr.length > 0 && (
            <div className="d-flex flex-wrap gap-2 mb-3">
              {report.stats_by_mr.map((entry) => {
                const s = entry?.stats || {};
                const rate = s.pass_rate != null ? Math.round(Number(s.pass_rate) * 100) : null;
                return (
                  <span key={entry.mr_id} className="badge bg-dark">
                    {entry.mr_id}: {rate != null ? `${rate}%` : '—'}
                    {s.n != null ? ` (n=${s.n})` : ''}
                  </span>
                );
              })}
            </div>
          )}

          <div className="card mb-4">
            <div className="card-header py-2">
              <strong>Registered pairs</strong>
              <span className="text-muted small ms-2">
                ({reportPairs.length}; includes pairs with no results yet)
              </span>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-sm table-hover mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>Pair</th>
                      <th>Seed</th>
                      <th>MR</th>
                      <th>Source prompt</th>
                      <th>Follow-up prompt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportPairs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-muted p-3">
                          No registered pairs for the selected seeds / MRs.
                        </td>
                      </tr>
                    ) : (
                      reportPairs.map((pair) => (
                        <tr key={pair.id}>
                          <td>#{pair.id}</td>
                          <td>{pair.seed_paper_alias || pair.seed_paper_id || '—'}</td>
                          <td>{pair.mr_id || '—'}</td>
                          <td>{pair.source_prompt_alias || pair.source_prompt_id || '—'}</td>
                          <td>{pair.follow_up_prompt_alias || pair.follow_up_prompt_id || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card mb-4">
            <div className="card-header py-2">
              <strong>LLM × MR pass rates</strong>
              <span className="text-muted small ms-2">(pooled from stats_by_system_mr_overall)</span>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-sm table-bordered mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>LLM</th>
                      {matrix.mrColumns.map((mrId) => (
                        <th key={mrId} className="text-center">
                          <span className="d-inline-flex align-items-center justify-content-center gap-1 text-nowrap">
                            {mrId}
                            <MrRelationInfoButton mrId={mrId} />
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMatrixRows.length === 0 ? (
                      <tr>
                        <td colSpan={matrix.mrColumns.length + 1} className="text-muted p-3">
                          No same-LLM aggregate stats for the current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredMatrixRows.map((row) => (
                        <tr key={row.systemKey}>
                          <td>
                            <div>{row.label}</div>
                            <div className="small text-muted font-monospace">{row.systemKey}</div>
                          </td>
                          {matrix.mrColumns.map((mrId) => (
                            <td key={mrId} className="text-center">
                              {formatPassRateCell(row.cells[mrId])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card mb-4">
            <div className="card-header py-2">
              <strong>Per-pair pass rates</strong>
              <span className="text-muted small ms-2">
                ({pairStatsRows.length}; from stats_by_system_mr_pair_overall)
              </span>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-sm table-hover mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>LLM</th>
                      <th>Pair</th>
                      <th>MR</th>
                      <th>Source → follow-up</th>
                      <th>Pass rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pairStatsRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-muted p-3">
                          No per-pair same-LLM stats for the current filters.
                        </td>
                      </tr>
                    ) : (
                      pairStatsRows.map((row) => {
                        const pairId = row.metamorphic_prompt_pair_id;
                        const source = row.source_prompt_alias || '—';
                        const follow = row.follow_up_prompt_alias || '—';
                        return (
                          <tr key={`${row.system_key}-${pairId}-${row.mr_id}`}>
                            <td>
                              <div>{row.llm_system_label || row.system_key || '—'}</div>
                              <div className="small text-muted font-monospace">{row.system_key}</div>
                            </td>
                            <td>{pairId != null ? `#${pairId}` : '—'}</td>
                            <td>{row.mr_id || '—'}</td>
                            <td>{`${source} → ${follow}`}</td>
                            <td>{formatPassRateCell(row.stats)}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card mb-4">
            <div className="card-header py-2">
              <strong>Result rows</strong>
              <span className="text-muted small ms-2">({filteredRows.length})</span>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-sm table-hover mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>Result</th>
                      <th>MR</th>
                      <th>Passed</th>
                      <th>Jaccard</th>
                      <th>Source prompt</th>
                      <th>Follow-up prompt</th>
                      <th>LLM</th>
                      <th>Same LLM</th>
                      <th>Pair</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-muted p-3">
                          No rows returned.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr
                          key={row.result_id ?? `${row.source_execution_id}-${row.follow_up_execution_id}-${row.mr_id}`}
                          id={row.result_id != null ? `metamorphic-result-${row.result_id}` : undefined}
                          className={
                            focusRequest?.resultId != null
                            && Number(row.result_id) === Number(focusRequest.resultId)
                              ? 'table-primary'
                              : row.same_llm === false
                                ? 'table-warning'
                                : undefined
                          }
                        >
                          <td>#{row.result_id ?? '—'}</td>
                          <td>{row.mr_id}</td>
                          <td>
                            <span className={`badge ${row.passed ? 'bg-success' : 'bg-danger'}`}>
                              {row.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </td>
                          <td>{formatJaccard(row.jaccard)}</td>
                          <td>{row.source_prompt_alias || row.source_prompt_id || '—'}</td>
                          <td>{row.follow_up_prompt_alias || row.follow_up_prompt_id || '—'}</td>
                          <td>{row.llm_system_label || row.system_key || '—'}</td>
                          <td>{row.same_llm === false ? 'no' : row.same_llm === true ? 'yes' : '—'}</td>
                          <td>{row.metamorphic_prompt_pair_id != null ? `#${row.metamorphic_prompt_pair_id}` : '—'}</td>
                          <td className="small">{formatDate(row.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default MetamorphicReportTab;
