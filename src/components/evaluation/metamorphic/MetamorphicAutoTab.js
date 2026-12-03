import React, { useCallback, useEffect, useMemo, useState } from 'react';
import apiService from '../../../services/api';
import {
  ComparisonProfilePurpose,
  EMPTY_LLM_MODELS,
  getLlmModelsForProvider,
  LLM_PROVIDER_OPTIONS,
  LLMProvider,
} from '../../../models';
import {
  DEFAULT_LLM_FUNCTION,
  DEFAULT_LLM_SUBSCRIPTION_STATUS,
  LLM_SYSTEM_FUNCTIONS,
  LLM_SUBSCRIPTION_STATUSES,
} from '../../../utils/llmSystem';
import useSeedPapersAndPrompts from '../../../hooks/useSeedPapersAndPrompts';
import useComparisonProfiles from '../../../hooks/useComparisonProfiles';
import { useAuthz } from '../../../auth/AuthzContext';
import ProfileSelect from '../../comparisonProfiles/ProfileSelect';
import SearchableSeedPaperSelect from '../seedPaperCitations/SearchableSeedPaperSelect';
import { getStatusBadgeClass } from '../helpers';
import MetamorphicPairForm from './MetamorphicPairForm';
import {
  AUTO_RUN_POLL_INTERVAL_MS,
  buildMetamorphicAutoRunPayload,
  describePairParams,
  isAutoRunTerminal,
  normalizeAutoRun,
  normalizeMetamorphicPairsList,
  normalizeSourcePromptsList,
  pairMissingStoredMr9Params,
  promptsForSeed,
  sourcePromptLabel,
  summarizeAutoRunItems,
  validateMetamorphicAutoRunForm,
} from './metamorphicUtils';

function runStatusAlertClass(status) {
  switch (String(status || '').toLowerCase()) {
    case 'completed':
      return 'alert-success';
    case 'partial':
      return 'alert-warning';
    case 'failed':
      return 'alert-danger';
    default:
      return 'alert-info';
  }
}

function compareStatusClass(status) {
  switch (String(status || '').toLowerCase()) {
    case 'saved':
      return 'bg-success';
    case 'skipped':
      return 'bg-secondary';
    case 'error':
      return 'bg-danger';
    case 'running':
      return 'bg-warning text-dark';
    case 'pending':
      return 'bg-info text-dark';
    default:
      return 'bg-light text-dark';
  }
}

function MetamorphicAutoTab({ onOpenResult = null }) {
  const { me, auth0User } = useAuthz();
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

  const [seedPaperId, setSeedPaperId] = useState('');
  const [sourcePrompts, setSourcePrompts] = useState([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourcesError, setSourcesError] = useState(null);
  const [sourcePromptId, setSourcePromptId] = useState('');

  const [pairs, setPairs] = useState([]);
  const [loadingPairs, setLoadingPairs] = useState(false);
  const [pairsError, setPairsError] = useState(null);
  const [selectedPairIds, setSelectedPairIds] = useState([]);
  const [deleteError, setDeleteError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [llmModels, setLlmModels] = useState(EMPTY_LLM_MODELS);
  const [modelsError, setModelsError] = useState(null);
  const [llmProvider, setLlmProvider] = useState(LLMProvider.CHATGPT);
  const [modelName, setModelName] = useState('');
  const [llmFunction, setLlmFunction] = useState(DEFAULT_LLM_FUNCTION);
  const [subscriptionStatus, setSubscriptionStatus] = useState(DEFAULT_LLM_SUBSCRIPTION_STATUS);
  const [email, setEmail] = useState(() => me?.email || auth0User?.email || '');
  const [emailTouched, setEmailTouched] = useState(false);

  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [includePartial, setIncludePartial] = useState(true);
  const [comparisonProfileId, setComparisonProfileId] = useState(null);

  const [clientErrors, setClientErrors] = useState([]);
  const [submitError, setSubmitError] = useState(null);
  const [starting, setStarting] = useState(false);
  const [run, setRun] = useState(null);
  const [pollError, setPollError] = useState(null);

  const availableModels = useMemo(
    () => getLlmModelsForProvider(llmModels, llmProvider),
    [llmModels, llmProvider],
  );
  const seedPrompts = useMemo(
    () => promptsForSeed(prompts, seedPaperId),
    [prompts, seedPaperId],
  );
  const selectedSource = sourcePrompts.find((p) => String(p.id) === String(sourcePromptId)) || null;
  const runInProgress = Boolean(run && !isAutoRunTerminal(run.status));
  const summary = useMemo(() => summarizeAutoRunItems(run?.items), [run]);

  useEffect(() => {
    if (emailTouched) return;
    const next = me?.email || auth0User?.email || '';
    if (next) setEmail(next);
  }, [me, auth0User, emailTouched]);

  useEffect(() => {
    let cancelled = false;
    apiService.getLLMModels()
      .then((data) => {
        if (!cancelled) setLlmModels(data || EMPTY_LLM_MODELS);
      })
      .catch((err) => {
        if (!cancelled) setModelsError(err?.message || 'Failed to load LLM models.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (availableModels.length > 0 && !availableModels.includes(modelName)) {
      setModelName(availableModels[0]);
    }
  }, [availableModels, modelName]);

  const loadSourcePrompts = useCallback(async (paperId) => {
    if (!paperId) {
      setSourcePrompts([]);
      setSourcesError(null);
      return;
    }
    setLoadingSources(true);
    setSourcesError(null);
    try {
      const response = await apiService.listMetamorphicSourcePrompts(Number(paperId));
      setSourcePrompts(normalizeSourcePromptsList(response));
    } catch (err) {
      setSourcePrompts([]);
      setSourcesError(err?.message || 'Failed to load source prompts.');
    } finally {
      setLoadingSources(false);
    }
  }, []);

  const loadPairs = useCallback(async (promptId) => {
    if (!promptId) {
      setPairs([]);
      setPairsError(null);
      return;
    }
    setLoadingPairs(true);
    setPairsError(null);
    try {
      const response = await apiService.listMetamorphicPairs({
        source_prompt_id: Number(promptId),
      });
      setPairs(normalizeMetamorphicPairsList(response));
    } catch (err) {
      setPairs([]);
      setPairsError(err?.message || 'Failed to load pairs.');
    } finally {
      setLoadingPairs(false);
    }
  }, []);

  useEffect(() => {
    setSourcePromptId('');
    setPairs([]);
    loadSourcePrompts(seedPaperId);
  }, [seedPaperId, loadSourcePrompts]);

  useEffect(() => {
    loadPairs(sourcePromptId);
  }, [sourcePromptId, loadPairs]);

  useEffect(() => {
    setSelectedPairIds(pairs.map((pair) => Number(pair.id)));
  }, [pairs]);

  useEffect(() => {
    const runId = run?.id;
    if (runId == null || isAutoRunTerminal(run?.status)) return undefined;
    let cancelled = false;

    const poll = async () => {
      try {
        const next = normalizeAutoRun(await apiService.getMetamorphicAutoRun(runId));
        if (!cancelled && next) {
          setRun(next);
          setPollError(null);
        }
      } catch (err) {
        if (!cancelled) setPollError(err?.message || 'Failed to refresh run status.');
      }
    };

    const timer = setInterval(poll, AUTO_RUN_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [run?.id, run?.status]);

  const handleSeedChange = (nextId) => {
    setSeedPaperId(nextId || '');
    setDeleteError(null);
  };

  const togglePair = (pairId) => {
    const id = Number(pairId);
    setSelectedPairIds((prev) => (
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]
    ));
  };

  const handleDeletePair = async (pairId) => {
    setDeleteError(null);
    setDeletingId(pairId);
    try {
      await apiService.deleteMetamorphicPair(pairId);
      await loadPairs(sourcePromptId);
      await loadSourcePrompts(seedPaperId);
    } catch (err) {
      setDeleteError(err?.message || 'Failed to delete pair.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    setPollError(null);
    const form = {
      seedPaperId,
      sourcePromptId,
      email,
      llmProvider,
      modelName,
      llmFunction,
      subscriptionStatus,
      verifiedOnly,
      includePartial,
      comparisonProfileId,
      pairs,
      selectedPairIds,
      allPairIds: pairs.map((pair) => pair.id),
    };
    const validationErrors = validateMetamorphicAutoRunForm(form);
    setClientErrors(validationErrors);
    if (validationErrors.length) return;

    setStarting(true);
    try {
      const queued = await apiService.createMetamorphicAutoRun(buildMetamorphicAutoRunPayload(form));
      const runId = queued?.run_id ?? queued?.id;
      if (runId == null) throw new Error('Backend did not return run_id.');
      try {
        const detail = normalizeAutoRun(await apiService.getMetamorphicAutoRun(runId));
        setRun(detail || {
          id: runId,
          status: queued.status || 'pending',
          message: queued.message || 'Automatic metamorphic run queued',
          items: [],
        });
      } catch (pollErr) {
        setRun({
          id: runId,
          status: queued.status || 'pending',
          message: queued.message || 'Automatic metamorphic run queued',
          items: [],
        });
        setPollError(pollErr?.message || 'Run was queued. Status will refresh shortly.');
      }
    } catch (err) {
      setSubmitError(err?.message || 'Failed to start automatic run.');
    } finally {
      setStarting(false);
    }
  };

  const openResult = (resultId) => {
    if (!onOpenResult || resultId == null) return;
    const seedId = run?.seed_paper_id ?? seedPaperId;
    onOpenResult(seedId, resultId);
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">
          <i className="fas fa-robot me-2" aria-hidden="true" />
          Metamorphic auto
        </h4>
      </div>

      <div className="alert alert-info">
        An automatic run executes the main workflow for the source prompt and each selected follow-up
        with one LLM configuration, then compares each pair and stores the results. Empty, failed, or
        unparsable executions are skipped. The skip reason is shown on that run item. Manual compare
        stays on the Metamorphic test tab.
      </div>

      {seedPapersError && (
        <div className="alert alert-warning">Could not load seed papers: {seedPapersError}</div>
      )}

      <div className="card mb-3">
        <div className="card-body">
          <SearchableSeedPaperSelect
            seedPapers={seedPapers}
            selectedSeedPaperId={seedPaperId}
            onSeedPaperChange={handleSeedChange}
            disabled={starting || runInProgress}
            loading={seedPapersLoading}
            searchInputId="metamorphic-auto-seed-search"
            selectInputId="metamorphic-auto-seed-select"
          />

          {seedPaperId && (
            <div className="mt-3">
              <label className="form-label" htmlFor="metamorphic-auto-source">
                Source prompt <span className="text-danger">*</span>
              </label>
              <select
                id="metamorphic-auto-source"
                className="form-select"
                value={sourcePromptId}
                onChange={(e) => setSourcePromptId(e.target.value)}
                disabled={starting || runInProgress || loadingSources}
              >
                <option value="">
                  {loadingSources ? 'Loading source prompts…' : '— Select source prompt —'}
                </option>
                {sourcePrompts.map((prompt) => (
                  <option key={prompt.id} value={prompt.id}>
                    {sourcePromptLabel(prompt)}
                  </option>
                ))}
              </select>
              <div className="form-text">
                Source prompts are prompts for this seed that are not registered as a follow-up.
                Create prompts on the main workflow, then register follow-up pairs here.
              </div>
              {sourcesError && <div className="alert alert-warning py-2 mt-2 mb-0">{sourcesError}</div>}
              {!loadingSources && sourcePrompts.length === 0 && !sourcesError && (
                <div className="alert alert-info py-2 mt-2 mb-0">
                  No source prompts for this seed yet.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {sourcePromptId && (
        <>
          <div className="card mb-3">
            <div className="card-header py-2">
              <strong>Register a follow-up</strong>
            </div>
            <div className="card-body">
              <MetamorphicPairForm
                key={`${seedPaperId}-${sourcePromptId}`}
                seedPaperId={seedPaperId}
                prompts={seedPrompts}
                sourcePromptId={sourcePromptId}
                sourceLabel={sourcePromptLabel(selectedSource)}
                disabled={starting}
                idPrefix="metamorphic-auto-register"
                onCreated={async () => {
                  await loadPairs(sourcePromptId);
                  await loadSourcePrompts(seedPaperId);
                }}
              />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header py-2 d-flex justify-content-between align-items-center">
              <strong>Follow-up pairs to run</strong>
              <div>
                <button
                  type="button"
                  className="btn btn-link btn-sm"
                  onClick={() => setSelectedPairIds(pairs.map((pair) => Number(pair.id)))}
                  disabled={starting || runInProgress || pairs.length === 0}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="btn btn-link btn-sm"
                  onClick={() => setSelectedPairIds([])}
                  disabled={starting || runInProgress || pairs.length === 0}
                >
                  Select none
                </button>
              </div>
            </div>
            <div className="card-body">
              {pairsError && <div className="alert alert-warning py-2">{pairsError}</div>}
              {deleteError && <div className="alert alert-danger py-2">{deleteError}</div>}
              {loadingPairs ? (
                <div className="text-muted">Loading pairs…</div>
              ) : pairs.length === 0 ? (
                <div className="text-muted">
                  No follow-up pairs for this source. Register one above. At most one pair per MR.
                </div>
              ) : (
                pairs.map((pair) => {
                  const checked = selectedPairIds.includes(Number(pair.id));
                  const missing = pairMissingStoredMr9Params(pair);
                  const params = describePairParams(pair);
                  const followLabel = pair.follow_up_prompt_alias || `prompt ${pair.follow_up_prompt_id}`;
                  return (
                    <div key={pair.id} className="d-flex align-items-start gap-2 mb-2">
                      <div className="form-check flex-grow-1">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`metamorphic-auto-pair-${pair.id}`}
                          checked={checked}
                          onChange={() => togglePair(pair.id)}
                          disabled={starting || runInProgress}
                        />
                        <label className="form-check-label" htmlFor={`metamorphic-auto-pair-${pair.id}`}>
                          <span className="badge bg-secondary me-2">{pair.mr_id}</span>
                          {followLabel}
                          {params ? <span className="text-muted"> · {params}</span> : null}
                          <span className="text-muted"> · pair #{pair.id}</span>
                        </label>
                        {missing && (
                          <div className="small text-warning">
                            Store min citation counts on this pair before running.
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        disabled={starting || runInProgress || deletingId === pair.id}
                        onClick={() => handleDeletePair(pair.id)}
                      >
                        {deletingId === pair.id ? '…' : 'Delete'}
                      </button>
                    </div>
                  );
                })
              )}
              <div className="form-text">
                Leave every pair selected to run the full set. A subset is sent as <code>pair_ids</code>.
              </div>
            </div>
          </div>
        </>
      )}

      <form onSubmit={handleStart}>
        <div className="card mb-3">
          <div className="card-header py-2">
            <strong>Workflow LLM configuration</strong>
          </div>
          <div className="card-body">
            <div className="mb-3">
              <label className="form-label" htmlFor="metamorphic-auto-email">
                <i className="fas fa-envelope me-1" aria-hidden="true" />
                Email address <span className="text-danger">*</span>
              </label>
              <input
                id="metamorphic-auto-email"
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => {
                  setEmailTouched(true);
                  setEmail(e.target.value);
                }}
                placeholder="your.email@example.com"
                required
                disabled={starting || runInProgress}
              />
              <div className="form-text">Required for OpenAlex API access, same as the main workflow.</div>
            </div>

            <div className="mb-3">
              <div className="form-label">LLM configuration</div>
              <div className="row g-2">
                <div className="col-md-6">
                  <label className="form-label small text-muted mb-1" htmlFor="metamorphic-auto-provider">
                    Provider
                  </label>
                  <select
                    id="metamorphic-auto-provider"
                    className="form-select"
                    value={llmProvider}
                    onChange={(e) => setLlmProvider(e.target.value)}
                    disabled={starting || runInProgress}
                  >
                    {LLM_PROVIDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small text-muted mb-1" htmlFor="metamorphic-auto-model">
                    Model
                  </label>
                  <select
                    id="metamorphic-auto-model"
                    className="form-select"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    disabled={starting || runInProgress}
                  >
                    <option value="">Select model...</option>
                    {availableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small text-muted mb-1" htmlFor="metamorphic-auto-function">
                    Function
                  </label>
                  <select
                    id="metamorphic-auto-function"
                    className="form-select"
                    value={llmFunction}
                    onChange={(e) => setLlmFunction(e.target.value)}
                    disabled={starting || runInProgress}
                  >
                    {LLM_SYSTEM_FUNCTIONS.map((fn) => (
                      <option key={fn} value={fn}>
                        {fn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small text-muted mb-1" htmlFor="metamorphic-auto-subscription">
                    Subscription
                  </label>
                  <select
                    id="metamorphic-auto-subscription"
                    className="form-select"
                    value={subscriptionStatus}
                    onChange={(e) => setSubscriptionStatus(e.target.value)}
                    disabled={starting || runInProgress}
                  >
                    {LLM_SUBSCRIPTION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-text">
                Same fields as the main workflow configuration: <code>llm_provider</code>,{' '}
                <code>model_name</code>, <code>function</code>, and <code>subscription_status</code>.
              </div>
              {modelsError && <div className="alert alert-warning py-2 mt-2 mb-0">{modelsError}</div>}
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-auto-verified-only"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    disabled={starting || runInProgress}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-auto-verified-only">
                    Verified citations only
                  </label>
                </div>
              </div>
              <div className="col-md-6">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="metamorphic-auto-include-partial"
                    checked={includePartial}
                    onChange={(e) => setIncludePartial(e.target.checked)}
                    disabled={starting || runInProgress}
                  />
                  <label className="form-check-label" htmlFor="metamorphic-auto-include-partial">
                    Count partial matches as the same paper
                  </label>
                </div>
              </div>
            </div>

            <ProfileSelect
              id="metamorphic-auto-comparison-profile"
              label="Citation identity profile (GT comparison)"
              profiles={gtComparisonProfiles}
              value={comparisonProfileId}
              onChange={setComparisonProfileId}
              loading={profilesLoading}
              disabled={starting || runInProgress}
              helperText="How source and follow-up citations are matched before MR set checks."
              manageLinkPurpose={ComparisonProfilePurpose.GT_COMPARISON}
            />
            {profilesError && (
              <div className="alert alert-warning py-2">
                Could not load comparison profiles: {profilesError}
              </div>
            )}
          </div>
        </div>

        {clientErrors.length > 0 && (
          <div className="alert alert-warning">
            <ul className="mb-0 ps-3">
              {clientErrors.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          </div>
        )}
        {submitError && (
          <div className="alert alert-danger">
            <i className="fas fa-exclamation-triangle me-2" aria-hidden="true" />
            {submitError}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary mb-4"
          disabled={starting || runInProgress}
        >
          {starting ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Queuing…
            </>
          ) : runInProgress ? (
            'Run in progress'
          ) : (
            <>
              <i className="fas fa-play me-2" aria-hidden="true" />
              Start automatic run
            </>
          )}
        </button>
      </form>

      {run && (
        <div aria-live="polite">
          <div className={`alert ${runStatusAlertClass(run.status)}`}>
            <div className="d-flex flex-wrap align-items-center gap-2">
              {!isAutoRunTerminal(run.status) && (
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
              )}
              <strong>Run #{run.id}</strong>
              <span className="text-uppercase">{run.status}</span>
            </div>
            {run.message && <div className="mt-1">{run.message}</div>}
            <div className="small mt-1">
              {[run.llm_provider, run.model_name, run.function, run.subscription_status]
                .filter(Boolean)
                .join(' · ')}
              {run.items?.length ? (
                <>
                  {' '}
                  · saved {summary.saved}, skipped {summary.skipped}, errors {summary.error}, passed {summary.passed}
                </>
              ) : null}
            </div>
          </div>
          {pollError && <div className="alert alert-warning py-2">{pollError}</div>}

          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Prompt</th>
                  <th>MR</th>
                  <th>Execution</th>
                  <th>Compare</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {(run.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-muted">
                      Waiting for workflow items…
                    </td>
                  </tr>
                ) : (
                  run.items.map((item) => (
                    <tr key={item.id ?? `${item.role}-${item.prompt_id}-${item.pair_id}`}>
                      <td>
                        <span className={`badge ${item.role === 'source' ? 'bg-dark' : 'bg-secondary'}`}>
                          {item.role === 'follow_up' ? 'follow-up' : item.role || '—'}
                        </span>
                      </td>
                      <td>{item.prompt_alias || (item.prompt_id != null ? `#${item.prompt_id}` : '—')}</td>
                      <td>{item.mr_id || '—'}</td>
                      <td>
                        {item.execution_id != null ? `#${item.execution_id}` : '—'}
                        {item.execution_status && (
                          <span className={`badge ms-2 ${getStatusBadgeClass(item.execution_status)}`}>
                            {item.execution_status}
                          </span>
                        )}
                      </td>
                      <td>
                        {item.compare_status ? (
                          <span className={`badge ${compareStatusClass(item.compare_status)}`}>
                            {item.compare_status}
                          </span>
                        ) : '—'}
                        {item.skip_reason && (
                          <div className="small text-muted mt-1">{item.skip_reason}</div>
                        )}
                      </td>
                      <td>
                        {item.metamorphic_test_result_id != null ? (
                          <div>
                            {item.passed != null && (
                              <span className={`badge me-2 ${item.passed ? 'bg-success' : 'bg-danger'}`}>
                                {item.passed ? 'PASS' : 'FAIL'}
                              </span>
                            )}
                            {onOpenResult ? (
                              <button
                                type="button"
                                className="btn btn-link btn-sm p-0"
                                onClick={() => openResult(item.metamorphic_test_result_id)}
                              >
                                View in report #{item.metamorphic_test_result_id}
                              </button>
                            ) : (
                              <span>#{item.metamorphic_test_result_id}</span>
                            )}
                          </div>
                        ) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default MetamorphicAutoTab;
