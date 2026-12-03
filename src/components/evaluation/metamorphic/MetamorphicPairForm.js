import React, { useMemo, useState } from 'react';
import apiService from '../../../services/api';
import { METAMORPHIC_RELATIONS } from '../../../models';
import { promptLabel } from '../../../hooks/useSeedPapersAndPrompts';
import {
  buildMetamorphicPairPayload,
  getMetamorphicRelation,
  validateMetamorphicPairForm,
} from './metamorphicUtils';

/**
 * Register one source/follow-up pair. MR9 requires min citation counts.
 * MR3 accepts an optional max publication year.
 */
function MetamorphicPairForm({
  seedPaperId,
  prompts,
  sourcePromptId = null,
  sourceLabel = '',
  disabled = false,
  onCreated = null,
  idPrefix = 'metamorphic-pair',
}) {
  const lockedSourceId = sourcePromptId != null && sourcePromptId !== '' ? String(sourcePromptId) : '';
  const [sourceId, setSourceId] = useState('');
  const [followUpPromptId, setFollowUpPromptId] = useState('');
  const [mrId, setMrId] = useState('MR5');
  const [sourceMinCitations, setSourceMinCitations] = useState('');
  const [followUpMinCitations, setFollowUpMinCitations] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [clientErrors, setClientErrors] = useState([]);

  const resolvedSourceId = lockedSourceId || sourceId;
  const selectedMr = useMemo(() => getMetamorphicRelation(mrId), [mrId]);
  const isMr3 = selectedMr?.id === 'MR3';
  const isMr9 = selectedMr?.id === 'MR9';
  const seedPrompts = Array.isArray(prompts) ? prompts : [];

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError(null);
    const form = {
      seedPaperId,
      sourcePromptId: resolvedSourceId,
      followUpPromptId,
      mrId,
      sourceMinCitations,
      followUpMinCitations,
      maxYear,
    };
    const validationErrors = validateMetamorphicPairForm(form);
    setClientErrors(validationErrors);
    if (validationErrors.length) return;

    setCreating(true);
    try {
      await apiService.createMetamorphicPair(buildMetamorphicPairPayload(form));
      if (!lockedSourceId) setSourceId('');
      setFollowUpPromptId('');
      setSourceMinCitations('');
      setFollowUpMinCitations('');
      setMaxYear('');
      setClientErrors([]);
      if (onCreated) await onCreated();
    } catch (err) {
      setCreateError(err?.message || 'Failed to register pair.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <form onSubmit={handleCreate} className="border rounded p-3 mb-3 bg-light">
      {lockedSourceId && (
        <div className="mb-3 small">
          <span className="text-muted">Source prompt: </span>
          <strong>{sourceLabel || `Prompt #${lockedSourceId}`}</strong>
        </div>
      )}
      <div className="row g-3 align-items-end">
        {!lockedSourceId && (
          <div className="col-md-4">
            <label className="form-label" htmlFor={`${idPrefix}-source-prompt`}>
              Source prompt <span className="text-danger">*</span>
            </label>
            <select
              id={`${idPrefix}-source-prompt`}
              className="form-select"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              disabled={disabled || creating}
            >
              <option value="">— Select —</option>
              {seedPrompts.map((p) => (
                <option key={p.id} value={p.id}>
                  {promptLabel(p)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={lockedSourceId ? 'col-md-5' : 'col-md-4'}>
          <label className="form-label" htmlFor={`${idPrefix}-follow-up-prompt`}>
            Follow-up prompt <span className="text-danger">*</span>
          </label>
          <select
            id={`${idPrefix}-follow-up-prompt`}
            className="form-select"
            value={followUpPromptId}
            onChange={(e) => setFollowUpPromptId(e.target.value)}
            disabled={disabled || creating}
          >
            <option value="">— Select —</option>
            {seedPrompts.map((p) => (
              <option key={p.id} value={p.id}>
                {promptLabel(p)}
              </option>
            ))}
          </select>
        </div>
        <div className={lockedSourceId ? 'col-md-3' : 'col-md-2'}>
          <label className="form-label" htmlFor={`${idPrefix}-mr`}>
            MR <span className="text-danger">*</span>
          </label>
          <select
            id={`${idPrefix}-mr`}
            className="form-select"
            value={mrId}
            onChange={(e) => setMrId(e.target.value)}
            disabled={disabled || creating}
          >
            {METAMORPHIC_RELATIONS.map((mr) => (
              <option key={mr.id} value={mr.id}>
                {mr.id}
              </option>
            ))}
          </select>
        </div>
        <div className="col-md-2">
          <button type="submit" className="btn btn-primary w-100" disabled={disabled || creating}>
            {creating ? 'Saving…' : 'Register'}
          </button>
        </div>
      </div>

      {isMr9 && (
        <div className="row g-3 mt-1">
          <div className="col-md-4">
            <label className="form-label" htmlFor={`${idPrefix}-source-min-n`}>
              Source min N <span className="text-danger">*</span>
            </label>
            <input
              id={`${idPrefix}-source-min-n`}
              type="number"
              min={0}
              step={1}
              className="form-control"
              value={sourceMinCitations}
              onChange={(e) => setSourceMinCitations(e.target.value)}
              disabled={disabled || creating}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor={`${idPrefix}-follow-up-min-n`}>
              Follow-up min N <span className="text-danger">*</span>
            </label>
            <input
              id={`${idPrefix}-follow-up-min-n`}
              type="number"
              min={0}
              step={1}
              className="form-control"
              value={followUpMinCitations}
              onChange={(e) => setFollowUpMinCitations(e.target.value)}
              disabled={disabled || creating}
            />
          </div>
          <div className="col-12">
            <div className="form-text">
              Required for MR9. Follow-up min N must be greater than source min N. These counts are
              stored on the pair and reused by automatic runs.
            </div>
          </div>
        </div>
      )}

      {isMr3 && (
        <div className="mt-3">
          <label className="form-label" htmlFor={`${idPrefix}-max-year`}>
            Max publication year (optional)
          </label>
          <input
            id={`${idPrefix}-max-year`}
            type="number"
            step={1}
            className="form-control"
            style={{ maxWidth: 200 }}
            value={maxYear}
            onChange={(e) => setMaxYear(e.target.value)}
            disabled={disabled || creating}
            placeholder="e.g. 2020"
          />
          <div className="form-text">
            Stored as <code>added_constraint.max_year</code>. Leave blank when the follow-up prompt
            already states the cut-off.
          </div>
        </div>
      )}

      {seedPrompts.length === 0 && (
        <div className="form-text mt-2">No prompts found for this seed paper.</div>
      )}
      {clientErrors.length > 0 && (
        <div className="alert alert-warning py-2 mt-3 mb-0">
          <ul className="mb-0 ps-3">
            {clientErrors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </div>
      )}
      {createError && <div className="alert alert-danger py-2 mt-3 mb-0">{createError}</div>}
    </form>
  );
}

export default MetamorphicPairForm;
