import React, { useCallback, useEffect, useMemo, useState } from 'react';
import apiService from '../../../services/api';
import { ComparisonProfilePurpose, METAMORPHIC_RELATIONS } from '../../../models';
import useSeedPapersAndPrompts from '../../../hooks/useSeedPapersAndPrompts';
import useComparisonProfiles from '../../../hooks/useComparisonProfiles';
import CollapsibleCard from '../../comparer/CollapsibleCard';
import ProfileSelect from '../../comparisonProfiles/ProfileSelect';
import MetamorphicCompareResult from './MetamorphicCompareResult';
import MetamorphicExecutionPicker from './MetamorphicExecutionPicker';
import MetamorphicPairsPanel from './MetamorphicPairsPanel';
import {
  buildMetamorphicComparePayload,
  getMetamorphicRelation,
  mapMetamorphicCompareError,
  metamorphicPairLabel,
  normalizeMetamorphicPairsList,
  parseAddedConstraint,
  validateMetamorphicForm,
} from './metamorphicUtils';

function MetamorphicTestTab() {
  const {
    seedPapers,
    prompts,
    loading: seedPapersLoading,
    error: seedPapersError,
  } = useSeedPapersAndPrompts();
  const {
    profiles: gtComparisonProfiles,
    loading: profilesLoading,
    error: profilesError,
  } = useComparisonProfiles(ComparisonProfilePurpose.GT_COMPARISON);

  const [pairOptions, setPairOptions] = useState([]);
  const [selectedPair, setSelectedPair] = useState(null);
  const [pairsRefreshKey, setPairsRefreshKey] = useState(0);

  const [mrId, setMrId] = useState('MR1');
  const [sourceExecutionId, setSourceExecutionId] = useState(null);
  const [followUpExecutionId, setFollowUpExecutionId] = useState(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [includePartial, setIncludePartial] = useState(true);
  const [comparisonProfileId, setComparisonProfileId] = useState(null);
  const [save, setSave] = useState(true);
  const [jaccardHigh, setJaccardHigh] = useState('');
  const [jaccardNearIdentical, setJaccardNearIdentical] = useState('');
  const [jaccardNearZero, setJaccardNearZero] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [sourceMinCitations, setSourceMinCitations] = useState('');
  const [followUpMinCitations, setFollowUpMinCitations] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [clientErrors, setClientErrors] = useState([]);
  const [result, setResult] = useState(null);

  const selectedMr = useMemo(() => getMetamorphicRelation(mrId), [mrId]);
  const isMr3 = selectedMr?.id === 'MR3';
  const isMr9 = selectedMr?.id === 'MR9';

  const reloadPairOptions = useCallback(async () => {
    try {
      const response = await apiService.listMetamorphicPairs({});
      setPairOptions(normalizeMetamorphicPairsList(response));
    } catch {
      setPairOptions([]);
    }
  }, []);

  useEffect(() => {
    reloadPairOptions();
  }, [reloadPairOptions, pairsRefreshKey]);

  const applyPair = (pair) => {
    setSelectedPair(pair || null);
    if (!pair?.mr_id) return;
    const nextMr = String(pair.mr_id).toUpperCase();
    setMrId(nextMr);
    if (nextMr === 'MR9') {
      setSourceMinCitations(pair.source_min_citations != null ? String(pair.source_min_citations) : '');
      setFollowUpMinCitations(
        pair.follow_up_min_citations != null ? String(pair.follow_up_min_citations) : '',
      );
    }
    if (nextMr === 'MR3') {
      const year = parseAddedConstraint(pair.added_constraint)?.max_year;
      setMaxYear(year != null ? String(year) : '');
    }
  };

  const handlePairDropdownChange = (rawId) => {
    if (!rawId) {
      applyPair(null);
      return;
    }
    const pair = pairOptions.find((p) => String(p.id) === String(rawId)) || null;
    applyPair(pair);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    const form = {
      sourceExecutionId,
      followUpExecutionId,
      mrId,
      metamorphicPromptPairId: selectedPair?.id ?? null,
      verifiedOnly,
      includePartial,
      comparisonProfileId,
      save,
      jaccardHigh,
      jaccardNearIdentical,
      jaccardNearZero,
      maxYear,
      sourceMinCitations,
      followUpMinCitations,
    };

    const validationErrors = validateMetamorphicForm(form);
    setClientErrors(validationErrors);
    if (validationErrors.length) return;

    setLoading(true);
    try {
      const payload = buildMetamorphicComparePayload(form);
      const response = await apiService.metamorphicCompare(payload);
      setResult(response);
    } catch (err) {
      setError(mapMetamorphicCompareError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">
          <i className="fas fa-exchange-alt me-2" aria-hidden="true" />
          Metamorphic test
        </h4>
      </div>

      <div className="alert alert-info">
        Create two prompts (source + follow-up) manually, run each via the normal workflow (or import),
        then compare them here. This screen does not generate prompts or call the LLM. Register pairs
        below so results can be linked for reporting.
      </div>

      {seedPapersError && (
        <div className="alert alert-warning">
          Could not load seed papers for filtering: {seedPapersError}
        </div>
      )}

      <MetamorphicPairsPanel
        seedPapers={seedPapers}
        prompts={prompts}
        seedPapersLoading={seedPapersLoading}
        selectedPairId={selectedPair?.id ?? null}
        onSelectPair={applyPair}
        onPairsChanged={() => setPairsRefreshKey((k) => k + 1)}
        disabled={loading}
      />

      <form onSubmit={handleSubmit}>
        <div className="card mb-3">
          <div className="card-body">
            <div className="mb-3">
              <label className="form-label" htmlFor="metamorphic-pair-select">
                Registered pair (optional)
              </label>
              <select
                id="metamorphic-pair-select"
                className="form-select"
                value={selectedPair?.id != null ? String(selectedPair.id) : ''}
                onChange={(e) => handlePairDropdownChange(e.target.value)}
                disabled={loading}
              >
                <option value="">— None (raw executions only) —</option>
                {pairOptions.map((pair) => (
                  <option key={pair.id} value={pair.id}>
                    {metamorphicPairLabel(pair)}
                  </option>
                ))}
              </select>
              <div className="form-text">
                Selecting a pair sets the MR and scopes execution pickers to the pair&apos;s prompts.
                Compare will send <code>metamorphic_prompt_pair_id</code>.
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="metamorphic-mr-select">
                Metamorphic relation <span className="text-danger">*</span>
              </label>
              <select
                id="metamorphic-mr-select"
                className="form-select"
                value={mrId}
                onChange={(e) => setMrId(e.target.value)}
                disabled={loading || Boolean(selectedPair)}
              >
                {METAMORPHIC_RELATIONS.map((mr) => (
                  <option key={mr.id} value={mr.id}>
                    {mr.id} — {mr.name}
                  </option>
                ))}
              </select>
              {selectedMr && (
                <div className="form-text">
                  <strong>What you changed:</strong> {selectedMr.userAction}
                  <br />
                  <strong>Pass when:</strong> {selectedMr.expected}
                </div>
              )}
              {selectedPair && (
                <div className="form-text">
                  MR is locked to the selected pair ({selectedPair.mr_id}).
                </div>
              )}
            </div>

            <div className="row g-3 mb-3">
              <div className="col-lg-6">
                <MetamorphicExecutionPicker
                  label="Source execution"
                  seedPapers={seedPapers}
                  seedPapersLoading={seedPapersLoading}
                  value={sourceExecutionId}
                  onChange={setSourceExecutionId}
                  disabled={loading}
                  idPrefix="metamorphic-source"
                  preferredSeedPaperId={selectedPair?.seed_paper_id ?? null}
                  preferredPromptId={selectedPair?.source_prompt_id ?? null}
                />
              </div>
              <div className="col-lg-6">
                <MetamorphicExecutionPicker
                  label="Follow-up execution"
                  seedPapers={seedPapers}
                  seedPapersLoading={seedPapersLoading}
                  value={followUpExecutionId}
                  onChange={setFollowUpExecutionId}
                  disabled={loading}
                  idPrefix="metamorphic-follow-up"
                  preferredSeedPaperId={selectedPair?.seed_paper_id ?? null}
                  preferredPromptId={selectedPair?.follow_up_prompt_id ?? null}
                />
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-verified-only"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-verified-only">
                    Verified citations only
                  </label>
                </div>
              </div>
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-include-partial"
                    checked={includePartial}
                    onChange={(e) => setIncludePartial(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-include-partial">
                    Count partial matches as the same paper
                  </label>
                </div>
                <div className="form-text">
                  Uses the comparison profile (title/author/year/DOI). Off = FULL matches only.
                </div>
              </div>
              <div className="col-md-4">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-save"
                    checked={save}
                    onChange={(e) => setSave(e.target.checked)}
                    disabled={loading}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-save">
                    Save result
                  </label>
                </div>
              </div>
            </div>

            <ProfileSelect
              id="metamorphic-comparison-profile"
              label="Citation identity profile (GT comparison)"
              profiles={gtComparisonProfiles}
              value={comparisonProfileId}
              onChange={setComparisonProfileId}
              loading={profilesLoading}
              disabled={loading}
              helperText="How source and follow-up citations are matched before MR set checks. Leave as server default to use the system GT profile."
              manageLinkPurpose={ComparisonProfilePurpose.GT_COMPARISON}
            />
            {profilesError && (
              <div className="alert alert-warning py-2">
                Could not load comparison profiles: {profilesError}
              </div>
            )}

            {isMr3 && (
              <div className="mb-3">
                <label className="form-label" htmlFor="metamorphic-max-year">
                  Max publication year (optional)
                </label>
                <input
                  id="metamorphic-max-year"
                  type="number"
                  className="form-control"
                  style={{ maxWidth: 200 }}
                  value={maxYear}
                  onChange={(e) => setMaxYear(e.target.value)}
                  disabled={loading}
                  placeholder="e.g. 2019"
                />
                <div className="form-text">
                  Sent as <code>added_constraint.max_year</code> for MR3.
                </div>
              </div>
            )}

            {isMr9 && (
              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" htmlFor="metamorphic-source-min-n">
                    Source min N <span className="text-danger">*</span>
                  </label>
                  <input
                    id="metamorphic-source-min-n"
                    type="number"
                    min={0}
                    step={1}
                    className="form-control"
                    value={sourceMinCitations}
                    onChange={(e) => setSourceMinCitations(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="metamorphic-follow-up-min-n">
                    Follow-up min N <span className="text-danger">*</span>
                  </label>
                  <input
                    id="metamorphic-follow-up-min-n"
                    type="number"
                    min={0}
                    step={1}
                    className="form-control"
                    value={followUpMinCitations}
                    onChange={(e) => setFollowUpMinCitations(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="col-12">
                  <div className="form-text">
                    Follow-up min N must be greater than source min N. Both executions need a stored
                    evaluation (recalculate/evaluate first if needed).
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <CollapsibleCard title="Advanced Jaccard thresholds" iconClass="fas fa-sliders-h" defaultCollapsed>
          <div className="row g-3">
            <div className="col-md-4">
              <label className="form-label" htmlFor="metamorphic-jaccard-high">
                jaccard_high (MR1/MR4)
              </label>
              <input
                id="metamorphic-jaccard-high"
                type="number"
                min={0}
                max={1}
                step={0.01}
                className="form-control"
                value={jaccardHigh}
                onChange={(e) => setJaccardHigh(e.target.value)}
                disabled={loading}
                placeholder="default 0.6"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="metamorphic-jaccard-near-identical">
                jaccard_near_identical (MR2/MR8)
              </label>
              <input
                id="metamorphic-jaccard-near-identical"
                type="number"
                min={0}
                max={1}
                step={0.01}
                className="form-control"
                value={jaccardNearIdentical}
                onChange={(e) => setJaccardNearIdentical(e.target.value)}
                disabled={loading}
                placeholder="default 0.9"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="metamorphic-jaccard-near-zero">
                jaccard_near_zero (MR7)
              </label>
              <input
                id="metamorphic-jaccard-near-zero"
                type="number"
                min={0}
                max={1}
                step={0.01}
                className="form-control"
                value={jaccardNearZero}
                onChange={(e) => setJaccardNearZero(e.target.value)}
                disabled={loading}
                placeholder="default 0.1"
              />
            </div>
          </div>
          <div className="form-text mt-2">Leave blank to use backend defaults.</div>
        </CollapsibleCard>

        {clientErrors.length > 0 && (
          <div className="alert alert-warning">
            <ul className="mb-0 ps-3">
              {clientErrors.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="alert alert-danger">
            <i className="fas fa-exclamation-triangle me-2" aria-hidden="true" />
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Comparing…
            </>
          ) : (
            <>
              <i className="fas fa-play me-2" aria-hidden="true" />
              Run metamorphic compare
            </>
          )}
        </button>
      </form>

      <MetamorphicCompareResult result={result} />
    </div>
  );
}

export default MetamorphicTestTab;
