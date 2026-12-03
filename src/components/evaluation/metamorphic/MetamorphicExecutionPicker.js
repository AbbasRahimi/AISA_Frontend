import React, { useEffect, useMemo, useState } from 'react';
import apiService from '../../../services/api';
import { formatDate } from '../helpers';
import SearchableSeedPaperSelect from '../seedPaperCitations/SearchableSeedPaperSelect';
import { formatLlmSystemLabel, parseLlmSystemFromExecution } from '../../../utils/llmSystem';
import {
  executionIdOf,
  normalizeExecutionsList,
  parsePositiveIntId,
} from './metamorphicUtils';

function promptAliasOf(execution) {
  const nested = execution?.prompt?.alias;
  if (nested != null && String(nested).trim()) return String(nested).trim();
  if (execution?.prompt_alias != null && String(execution.prompt_alias).trim()) {
    return String(execution.prompt_alias).trim();
  }
  return null;
}

function llmLabelOf(execution) {
  if (execution?.llm_system_label != null && String(execution.llm_system_label).trim()) {
    return String(execution.llm_system_label).trim();
  }
  return formatLlmSystemLabel(parseLlmSystemFromExecution(execution));
}

function executionOptionLabel(execution) {
  const id = executionIdOf(execution);
  const alias = promptAliasOf(execution) || '—';
  const llm = llmLabelOf(execution);
  const date = formatDate(execution?.created_at || execution?.execution_date || execution?.started_at);
  return `#${id} · ${alias} · ${llm} · ${date}`;
}

function executionSearchHaystack(execution) {
  const id = executionIdOf(execution);
  return [
    id,
    promptAliasOf(execution),
    llmLabelOf(execution),
    execution?.status,
    execution?.prompt_version,
  ]
    .filter((v) => v != null && v !== '')
    .join(' ')
    .toLowerCase();
}

/**
 * Pick one execution by seed filter + dropdown, or by typing an ID directly.
 */
function MetamorphicExecutionPicker({
  label,
  seedPapers,
  seedPapersLoading = false,
  value,
  onChange,
  disabled = false,
  idPrefix = 'metamorphic',
  preferredSeedPaperId = null,
  preferredPromptId = null,
}) {
  const [seedPaperId, setSeedPaperId] = useState(
    preferredSeedPaperId != null ? String(preferredSeedPaperId) : '',
  );
  const [executions, setExecutions] = useState([]);
  const [loadingExecutions, setLoadingExecutions] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [idInput, setIdInput] = useState(value != null ? String(value) : '');

  useEffect(() => {
    setIdInput(value != null && value !== '' ? String(value) : '');
  }, [value]);

  useEffect(() => {
    if (preferredSeedPaperId != null && preferredSeedPaperId !== '') {
      setSeedPaperId(String(preferredSeedPaperId));
    }
  }, [preferredSeedPaperId]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!seedPaperId) {
        setExecutions([]);
        setLoadError(null);
        setLoadingExecutions(false);
        return;
      }
      setLoadingExecutions(true);
      setLoadError(null);
      try {
        const promptId = preferredPromptId != null && preferredPromptId !== ''
          ? Number(preferredPromptId)
          : null;
        const response = await apiService.getExecutions(
          null,
          Number(seedPaperId),
          Number.isFinite(promptId) && promptId > 0 ? promptId : null,
        );
        if (cancelled) return;
        const list = normalizeExecutionsList(response)
          .filter((ex) => executionIdOf(ex) != null)
          .filter((ex) => {
            const status = String(ex?.status || '').toLowerCase();
            return !status || status === 'completed';
          });
        setExecutions(list);
      } catch (err) {
        if (cancelled) return;
        setExecutions([]);
        setLoadError(err?.message || 'Failed to load executions.');
      } finally {
        if (!cancelled) setLoadingExecutions(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [seedPaperId, preferredPromptId]);

  const filteredExecutions = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return executions;
    return executions.filter((ex) => executionSearchHaystack(ex).includes(q));
  }, [executions, filterQuery]);

  const handleSeedChange = (nextId) => {
    setSeedPaperId(nextId || '');
    setFilterQuery('');
  };

  const commitId = (raw) => {
    const parsed = parsePositiveIntId(raw);
    onChange(parsed);
  };

  const selectedInList = filteredExecutions.some(
    (ex) => String(executionIdOf(ex)) === String(value || ''),
  );

  return (
    <div className="border rounded p-3 h-100 bg-light">
      <h6 className="mb-3">{label}</h6>

      <div className="mb-3">
        <SearchableSeedPaperSelect
          seedPapers={seedPapers}
          selectedSeedPaperId={seedPaperId}
          onSeedPaperChange={handleSeedChange}
          disabled={disabled}
          loading={seedPapersLoading}
          searchInputId={`${idPrefix}-seed-search`}
          selectInputId={`${idPrefix}-seed-select`}
        />
        <div className="form-text">
          {preferredPromptId
            ? 'Seed/prompt scoped from the selected pair (you can still change seed or type an ID).'
            : 'Optional — filters the execution list below.'}
        </div>
      </div>

      {seedPaperId ? (
        <div className="mb-3">
          <label className="form-label" htmlFor={`${idPrefix}-exec-filter`}>
            Filter executions
          </label>
          <input
            id={`${idPrefix}-exec-filter`}
            type="search"
            className="form-control form-control-sm mb-2"
            placeholder="Filter by id, prompt alias, LLM…"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            disabled={disabled || loadingExecutions}
          />
          <label className="form-label" htmlFor={`${idPrefix}-exec-select`}>
            Execution
          </label>
          <select
            id={`${idPrefix}-exec-select`}
            className="form-select"
            value={selectedInList ? String(value || '') : ''}
            onChange={(e) => {
              const next = e.target.value;
              setIdInput(next);
              commitId(next);
            }}
            disabled={disabled || loadingExecutions}
          >
            <option value="">
              {loadingExecutions ? 'Loading…' : '— Select execution —'}
            </option>
            {filteredExecutions.map((ex) => {
              const id = executionIdOf(ex);
              return (
                <option key={id} value={id}>
                  {executionOptionLabel(ex)}
                </option>
              );
            })}
          </select>
          {loadError && <div className="text-danger small mt-1">{loadError}</div>}
          {!loadingExecutions && seedPaperId && filteredExecutions.length === 0 && !loadError && (
            <div className="form-text">
              {preferredPromptId
                ? 'No completed executions for this seed/prompt.'
                : 'No completed executions for this seed paper.'}
            </div>
          )}
        </div>
      ) : null}

      <div>
        <label className="form-label" htmlFor={`${idPrefix}-exec-id`}>
          Execution ID <span className="text-danger">*</span>
        </label>
        <input
          id={`${idPrefix}-exec-id`}
          type="number"
          min={1}
          step={1}
          className="form-control"
          placeholder="e.g. 101"
          value={idInput}
          onChange={(e) => {
            setIdInput(e.target.value);
            commitId(e.target.value);
          }}
          disabled={disabled}
        />
        <div className="form-text">You can type a known execution id directly.</div>
      </div>
    </div>
  );
}

export default MetamorphicExecutionPicker;
