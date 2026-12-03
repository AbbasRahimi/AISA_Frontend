import { METAMORPHIC_RELATIONS } from '../../../models';

/**
 * @param {string|null|undefined} mrId
 * @returns {{
 *   id: string,
 *   name: string,
 *   userAction: string,
 *   summary: string,
 *   expected: string,
 *   thresholds: string,
 * }|null}
 */
export function getMetamorphicRelation(mrId) {
  if (!mrId) return null;
  const normalized = String(mrId).trim().toUpperCase();
  return METAMORPHIC_RELATIONS.find((r) => r.id === normalized) || null;
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
export function parseOptionalNumber(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
export function parsePositiveIntId(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null;
  return n;
}

/**
 * MR9 min-citation rules shared by manual compare and pair registration.
 * Follow-up N must be a strictly larger integer than source N.
 * @param {unknown} sourceMinCitations
 * @param {unknown} followUpMinCitations
 * @returns {string[]}
 */
export function validateMr9CitationBounds(sourceMinCitations, followUpMinCitations) {
  const errors = [];
  const sourceN = parseOptionalNumber(sourceMinCitations);
  const followUpN = parseOptionalNumber(followUpMinCitations);
  if (sourceN == null || sourceN < 0 || !Number.isInteger(sourceN)) {
    errors.push('Source min N is required for MR9 (integer ≥ 0).');
  }
  if (followUpN == null || followUpN < 0 || !Number.isInteger(followUpN)) {
    errors.push('Follow-up min N is required for MR9 (integer ≥ 0).');
  }
  if (
    sourceN != null
    && followUpN != null
    && Number.isInteger(sourceN)
    && Number.isInteger(followUpN)
    && !(followUpN > sourceN)
  ) {
    errors.push('Follow-up min N must be greater than source min N.');
  }
  return errors;
}

/**
 * @param {unknown} maxYear
 * @returns {string[]}
 */
export function validateOptionalMaxYear(maxYear) {
  if (maxYear === '' || maxYear == null) return [];
  const year = parseOptionalNumber(maxYear);
  if (year == null || !Number.isInteger(year)) {
    return ['Max publication year must be an integer.'];
  }
  return [];
}

/**
 * @param {{
 *   sourceExecutionId: unknown,
 *   followUpExecutionId: unknown,
 *   mrId: string,
 *   sourceMinCitations?: unknown,
 *   followUpMinCitations?: unknown,
 * }} form
 * @returns {string[]}
 */
export function validateMetamorphicForm(form) {
  const errors = [];
  const sourceId = parsePositiveIntId(form.sourceExecutionId);
  const followUpId = parsePositiveIntId(form.followUpExecutionId);
  const mr = getMetamorphicRelation(form.mrId);

  if (!mr) {
    errors.push('Select a metamorphic relation (MR1–MR9).');
  }
  if (sourceId == null) {
    errors.push('Source execution is required.');
  }
  if (followUpId == null) {
    errors.push('Follow-up execution is required.');
  }
  if (sourceId != null && followUpId != null && sourceId === followUpId) {
    errors.push('Source and follow-up executions must be different.');
  }

  if (mr?.id === 'MR9') {
    errors.push(...validateMr9CitationBounds(form.sourceMinCitations, form.followUpMinCitations));
  }

  return errors;
}

/**
 * Build snake_case request body for POST /api/evaluation/metamorphic/compare.
 * Empty advanced threshold fields are omitted (backend defaults apply).
 *
 * @param {{
 *   sourceExecutionId: unknown,
 *   followUpExecutionId: unknown,
 *   mrId: string,
 *   metamorphicPromptPairId?: unknown,
 *   verifiedOnly?: boolean,
 *   includePartial?: boolean,
 *   comparisonProfileId?: unknown,
 *   save?: boolean,
 *   jaccardHigh?: unknown,
 *   jaccardNearIdentical?: unknown,
 *   jaccardNearZero?: unknown,
 *   maxYear?: unknown,
 *   sourceMinCitations?: unknown,
 *   followUpMinCitations?: unknown,
 * }} form
 * @returns {object}
 */
export function buildMetamorphicComparePayload(form) {
  const mr = getMetamorphicRelation(form.mrId);
  const payload = {
    source_execution_id: parsePositiveIntId(form.sourceExecutionId),
    follow_up_execution_id: parsePositiveIntId(form.followUpExecutionId),
    mr_id: mr?.id || String(form.mrId || '').trim().toUpperCase(),
    verified_only: Boolean(form.verifiedOnly),
    include_partial: form.includePartial !== false,
    save: form.save !== false,
  };

  const pairId = parsePositiveIntId(form.metamorphicPromptPairId);
  if (pairId != null) {
    payload.metamorphic_prompt_pair_id = pairId;
  }

  const comparisonProfileId = parsePositiveIntId(form.comparisonProfileId);
  if (comparisonProfileId != null) {
    payload.comparison_profile_id = comparisonProfileId;
  }

  const jaccardHigh = parseOptionalNumber(form.jaccardHigh);
  const jaccardNearIdentical = parseOptionalNumber(form.jaccardNearIdentical);
  const jaccardNearZero = parseOptionalNumber(form.jaccardNearZero);
  if (jaccardHigh != null) payload.jaccard_high = jaccardHigh;
  if (jaccardNearIdentical != null) payload.jaccard_near_identical = jaccardNearIdentical;
  if (jaccardNearZero != null) payload.jaccard_near_zero = jaccardNearZero;

  if (mr?.id === 'MR3') {
    const maxYear = parseOptionalNumber(form.maxYear);
    if (maxYear != null && Number.isInteger(maxYear)) {
      payload.added_constraint = { max_year: maxYear };
    }
  }

  if (mr?.id === 'MR9') {
    payload.source_min_citations = parseOptionalNumber(form.sourceMinCitations);
    payload.follow_up_min_citations = parseOptionalNumber(form.followUpMinCitations);
  }

  return payload;
}

/**
 * @param {Error & { status?: number }} err
 * @returns {string}
 */
export function mapMetamorphicCompareError(err) {
  const status = err?.status;
  const message = (err?.message != null ? String(err.message) : '') || 'Request failed.';

  if (status === 404) {
    if (/comparison profile/i.test(message)) {
      return 'Comparison profile was not found. Pick another profile or use the server default.';
    }
    return 'Source or follow-up execution was not found.';
  }

  if (status === 400 && /ExecutionEvaluation/i.test(message)) {
    return 'Both executions need a stored evaluation first. Recalculate or evaluate each execution, then retry.';
  }

  return message;
}

/**
 * Normalize executions list from getExecutions response.
 * @param {unknown} response
 * @returns {object[]}
 */
export function normalizeExecutionsList(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  const list = response.executions || response.items || response.data || [];
  return Array.isArray(list) ? list : [];
}

/**
 * Normalize metamorphic pairs list from API response.
 * @param {unknown} response
 * @returns {object[]}
 */
export function normalizeMetamorphicPairsList(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  const list = response.pairs || response.items || response.data || response.results || [];
  return Array.isArray(list) ? list : [];
}

/**
 * @param {object} execution
 * @returns {number|null}
 */
export function executionIdOf(execution) {
  const id = execution?.id ?? execution?.execution_id;
  const n = Number(id);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Build LLM × MR matrix from stats_by_system_mr_overall.
 * @param {Array<{ system_key?: string, llm_system_label?: string, mr_id?: string, stats?: object }>|null|undefined} stats
 * @param {string[]} [mrIds]
 * @returns {{
 *   mrColumns: string[],
 *   rows: Array<{
 *     systemKey: string,
 *     label: string,
 *     cells: Record<string, { pass_rate: number|null, n: number|null, passed: number|null }|null>,
 *   }>,
 * }}
 */
export function buildSystemMrOverallMatrix(stats, mrIds = METAMORPHIC_RELATIONS.map((r) => r.id)) {
  const mrColumns = (Array.isArray(mrIds) && mrIds.length
    ? mrIds
    : METAMORPHIC_RELATIONS.map((r) => r.id)
  ).map((id) => String(id).toUpperCase());

  const bySystem = new Map();
  const list = Array.isArray(stats) ? stats : [];

  for (const entry of list) {
    const systemKey = entry?.system_key != null ? String(entry.system_key) : '';
    if (!systemKey) continue;
    const mrId = entry?.mr_id != null ? String(entry.mr_id).toUpperCase() : '';
    if (!mrId) continue;

    if (!bySystem.has(systemKey)) {
      bySystem.set(systemKey, {
        systemKey,
        label: entry?.llm_system_label != null && String(entry.llm_system_label).trim()
          ? String(entry.llm_system_label).trim()
          : systemKey,
        cells: Object.fromEntries(mrColumns.map((col) => [col, null])),
      });
    }

    const row = bySystem.get(systemKey);
    if (!(mrId in row.cells)) continue;
    const s = entry?.stats || {};
    row.cells[mrId] = {
      pass_rate: s.pass_rate != null && Number.isFinite(Number(s.pass_rate)) ? Number(s.pass_rate) : null,
      n: s.n != null && Number.isFinite(Number(s.n)) ? Number(s.n) : null,
      passed: s.passed != null && Number.isFinite(Number(s.passed)) ? Number(s.passed) : null,
    };
    if (entry?.llm_system_label != null && String(entry.llm_system_label).trim()) {
      row.label = String(entry.llm_system_label).trim();
    }
  }

  const rows = Array.from(bySystem.values()).sort((a, b) => a.label.localeCompare(b.label));
  return { mrColumns, rows };
}

/**
 * @param {{ pass_rate?: number|null, n?: number|null }|null|undefined} cell
 * @returns {string}
 */
export function formatPassRateCell(cell) {
  if (!cell || cell.pass_rate == null || !Number.isFinite(Number(cell.pass_rate))) return '—';
  const pct = Math.round(Number(cell.pass_rate) * 100);
  const n = cell.n != null && Number.isFinite(Number(cell.n)) ? Number(cell.n) : null;
  return n != null ? `${pct}% (${n})` : `${pct}%`;
}

/**
 * Normalize report.pairs (or a bare list) into a sorted catalog.
 * @param {unknown} pairsOrReport
 * @returns {object[]}
 */
export function normalizeReportPairs(pairsOrReport) {
  const list = Array.isArray(pairsOrReport)
    ? pairsOrReport
    : normalizeMetamorphicPairsList(pairsOrReport);
  return [...list].sort((a, b) => {
    const seedA = Number(a?.seed_paper_id) || 0;
    const seedB = Number(b?.seed_paper_id) || 0;
    if (seedA !== seedB) return seedA - seedB;
    const mrA = String(a?.mr_id || '');
    const mrB = String(b?.mr_id || '');
    if (mrA !== mrB) return mrA.localeCompare(mrB);
    return (Number(a?.id) || 0) - (Number(b?.id) || 0);
  });
}

/**
 * Sort per-pair aggregate rows for display (LLM, MR, pair id).
 * @param {Array<object>|null|undefined} stats
 * @returns {object[]}
 */
export function sortSystemMrPairStats(stats) {
  const list = Array.isArray(stats) ? [...stats] : [];
  return list.sort((a, b) => {
    const labelA = String(a?.llm_system_label || a?.system_key || '');
    const labelB = String(b?.llm_system_label || b?.system_key || '');
    if (labelA !== labelB) return labelA.localeCompare(labelB);
    const mrA = String(a?.mr_id || '');
    const mrB = String(b?.mr_id || '');
    if (mrA !== mrB) return mrA.localeCompare(mrB);
    return (Number(a?.metamorphic_prompt_pair_id) || 0) - (Number(b?.metamorphic_prompt_pair_id) || 0);
  });
}

/**
 * Format a pair for dropdown display.
 * @param {object} pair
 * @returns {string}
 */
export function metamorphicPairLabel(pair) {
  if (!pair) return '—';
  const id = pair.id != null ? `#${pair.id}` : '';
  const mr = pair.mr_id || 'MR?';
  const source = pair.source_prompt_alias || `prompt ${pair.source_prompt_id}`;
  const follow = pair.follow_up_prompt_alias || `prompt ${pair.follow_up_prompt_id}`;
  const seed = pair.seed_paper_alias ? ` · ${pair.seed_paper_alias}` : '';
  return `${id} ${mr}: ${source} → ${follow}${seed}`.trim();
}

/** Terminal automatic-run statuses. Polling stops once one of these is stored. */
export const AUTO_RUN_TERMINAL_STATUSES = ['completed', 'partial', 'failed'];

/** How often the auto-run screen reloads GET /auto-runs/{id}. */
export const AUTO_RUN_POLL_INTERVAL_MS = 3000;

/**
 * @param {unknown} status
 * @returns {boolean}
 */
export function isAutoRunTerminal(status) {
  return AUTO_RUN_TERMINAL_STATUSES.includes(String(status || '').trim().toLowerCase());
}

/**
 * @param {unknown[]} prompts
 * @param {unknown} seedPaperId
 * @returns {object[]}
 */
export function promptsForSeed(prompts, seedPaperId) {
  if (!seedPaperId) return [];
  const sid = Number(seedPaperId);
  return (Array.isArray(prompts) ? prompts : []).filter(
    (p) => Number(p?.seed_paper_id) === sid,
  );
}

/**
 * @param {unknown} response
 * @returns {object[]}
 */
export function normalizeSourcePromptsList(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  const list = response.source_prompts || response.prompts || response.items || response.data || [];
  return Array.isArray(list) ? list : [];
}

/**
 * @param {object|null|undefined} prompt
 * @returns {string}
 */
export function sourcePromptLabel(prompt) {
  if (!prompt) return '—';
  const alias = prompt.alias || `Prompt #${prompt.id}`;
  const version = prompt.version ? ` (${prompt.version})` : '';
  const count = Number(prompt.pair_count);
  const pairs = Number.isFinite(count) ? ` · ${count} pair${count === 1 ? '' : 's'}` : '';
  return `${alias}${version}${pairs}`;
}

/**
 * @param {unknown} value
 * @returns {object|null}
 */
export function parseAddedConstraint(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof value === 'object') return value;
  return null;
}

/**
 * Short label for MR-specific pair parameters.
 * @param {object|null|undefined} pair
 * @returns {string}
 */
export function describePairParams(pair) {
  const mr = String(pair?.mr_id || '').toUpperCase();
  if (mr === 'MR9') {
    const sourceN = pair?.source_min_citations;
    const followN = pair?.follow_up_min_citations;
    if (sourceN == null && followN == null) return 'min citations not set';
    return `min citations ${sourceN ?? '—'} → ${followN ?? '—'}`;
  }
  if (mr === 'MR3') {
    const constraint = parseAddedConstraint(pair?.added_constraint);
    if (constraint?.max_year == null) return 'no year cut-off';
    return `max year ${constraint.max_year}`;
  }
  return '';
}

/**
 * MR9 pairs cannot be auto-compared until both min counts are stored and ordered.
 * @param {object|null|undefined} pair
 * @returns {boolean}
 */
export function pairMissingStoredMr9Params(pair) {
  if (String(pair?.mr_id || '').toUpperCase() !== 'MR9') return false;
  return validateMr9CitationBounds(pair?.source_min_citations, pair?.follow_up_min_citations).length > 0;
}

/**
 * @param {{
 *   seedPaperId: unknown,
 *   sourcePromptId: unknown,
 *   followUpPromptId: unknown,
 *   mrId: unknown,
 *   sourceMinCitations?: unknown,
 *   followUpMinCitations?: unknown,
 *   maxYear?: unknown,
 * }} form
 * @returns {string[]}
 */
export function validateMetamorphicPairForm(form) {
  const errors = [];
  const seedId = parsePositiveIntId(form.seedPaperId);
  const sourceId = parsePositiveIntId(form.sourcePromptId);
  const followId = parsePositiveIntId(form.followUpPromptId);
  const mr = getMetamorphicRelation(form.mrId);

  if (seedId == null) errors.push('Seed paper is required.');
  if (sourceId == null) errors.push('Source prompt is required.');
  if (followId == null) errors.push('Follow-up prompt is required.');
  if (sourceId != null && followId != null && sourceId === followId) {
    errors.push('Source and follow-up prompts must be different.');
  }
  if (!mr) errors.push('Select a metamorphic relation (MR1–MR9).');
  if (mr?.id === 'MR9') {
    errors.push(...validateMr9CitationBounds(form.sourceMinCitations, form.followUpMinCitations));
  }
  if (mr?.id === 'MR3') {
    errors.push(...validateOptionalMaxYear(form.maxYear));
  }
  return errors;
}

/**
 * Body for POST /api/evaluation/metamorphic/pairs.
 * MR9 sends both min-citation counts. MR3 sends added_constraint only when max year is set.
 * @param {{
 *   seedPaperId: unknown,
 *   sourcePromptId: unknown,
 *   followUpPromptId: unknown,
 *   mrId: unknown,
 *   sourceMinCitations?: unknown,
 *   followUpMinCitations?: unknown,
 *   maxYear?: unknown,
 * }} form
 * @returns {object}
 */
export function buildMetamorphicPairPayload(form) {
  const mr = getMetamorphicRelation(form.mrId);
  const payload = {
    seed_paper_id: parsePositiveIntId(form.seedPaperId),
    source_prompt_id: parsePositiveIntId(form.sourcePromptId),
    follow_up_prompt_id: parsePositiveIntId(form.followUpPromptId),
    mr_id: mr?.id || String(form.mrId || '').trim().toUpperCase(),
  };

  if (mr?.id === 'MR9') {
    payload.source_min_citations = parseOptionalNumber(form.sourceMinCitations);
    payload.follow_up_min_citations = parseOptionalNumber(form.followUpMinCitations);
  }

  if (mr?.id === 'MR3') {
    const maxYear = parseOptionalNumber(form.maxYear);
    if (maxYear != null && Number.isInteger(maxYear)) {
      payload.added_constraint = { max_year: maxYear };
    }
  }

  return payload;
}

/**
 * @param {{
 *   seedPaperId: unknown,
 *   sourcePromptId: unknown,
 *   email: unknown,
 *   llmProvider: unknown,
 *   modelName: unknown,
 *   pairs?: object[],
 *   selectedPairIds?: unknown[],
 * }} form
 * @returns {string[]}
 */
export function validateMetamorphicAutoRunForm(form) {
  const errors = [];
  if (parsePositiveIntId(form.seedPaperId) == null) errors.push('Select a seed paper.');
  if (parsePositiveIntId(form.sourcePromptId) == null) errors.push('Select a source prompt.');

  const email = String(form.email || '').trim();
  if (!email || !email.includes('@')) errors.push('Enter an email address.');
  if (!String(form.llmProvider || '').trim()) errors.push('Select an LLM provider.');
  if (!String(form.modelName || '').trim()) errors.push('Select a model.');

  const pairs = Array.isArray(form.pairs) ? form.pairs : [];
  const selected = new Set((form.selectedPairIds || []).map((id) => Number(id)));
  const chosen = pairs.filter((pair) => selected.has(Number(pair?.id)));
  if (!chosen.length) errors.push('Select at least one follow-up pair.');

  const missing = chosen.filter(pairMissingStoredMr9Params);
  if (missing.length) {
    errors.push(
      `MR9 pairs need stored min citation counts before an automatic run: ${missing
        .map((pair) => `#${pair.id}`)
        .join(', ')}.`,
    );
  }
  return errors;
}

/**
 * Body for POST /api/evaluation/metamorphic/auto-runs.
 * pair_ids is omitted when every loaded pair is selected (backend runs all pairs for the source).
 * @param {{
 *   seedPaperId: unknown,
 *   sourcePromptId: unknown,
 *   email: unknown,
 *   llmProvider: unknown,
 *   modelName: unknown,
 *   llmFunction?: unknown,
 *   subscriptionStatus?: unknown,
 *   verifiedOnly?: boolean,
 *   includePartial?: boolean,
 *   comparisonProfileId?: unknown,
 *   selectedPairIds?: unknown[],
 *   allPairIds?: unknown[],
 * }} form
 * @returns {object}
 */
export function buildMetamorphicAutoRunPayload(form) {
  const payload = {
    seed_paper_id: parsePositiveIntId(form.seedPaperId),
    source_prompt_id: parsePositiveIntId(form.sourcePromptId),
    email: String(form.email || '').trim(),
    llm_provider: String(form.llmProvider || '').trim(),
    model_name: String(form.modelName || '').trim(),
    function: String(form.llmFunction || 'main').trim() || 'main',
    subscription_status: String(form.subscriptionStatus || 'free').trim() || 'free',
    verified_only: Boolean(form.verifiedOnly),
    include_partial: form.includePartial !== false,
  };

  const profileId = parsePositiveIntId(form.comparisonProfileId);
  if (profileId != null) payload.comparison_profile_id = profileId;

  const selected = (Array.isArray(form.selectedPairIds) ? form.selectedPairIds : [])
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);
  const all = (Array.isArray(form.allPairIds) ? form.allPairIds : [])
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);
  const selectedSet = new Set(selected);
  const allSelected = all.length > 0
    && selectedSet.size === all.length
    && all.every((id) => selectedSet.has(id));
  if (!allSelected) payload.pair_ids = selected;

  return payload;
}

/**
 * @param {unknown} response
 * @returns {object|null}
 */
export function normalizeAutoRun(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return null;
  const run = response.run && typeof response.run === 'object' ? response.run : response;
  const id = run.id ?? run.run_id ?? null;
  return {
    ...run,
    id,
    status: run.status || 'pending',
    items: Array.isArray(run.items) ? run.items : [],
  };
}

/**
 * @param {object[]|null|undefined} items
 * @returns {{ saved: number, skipped: number, error: number, passed: number }}
 */
export function summarizeAutoRunItems(items) {
  const followUps = (Array.isArray(items) ? items : []).filter((item) => item?.role === 'follow_up');
  return {
    saved: followUps.filter((item) => item.compare_status === 'saved').length,
    skipped: followUps.filter((item) => item.compare_status === 'skipped').length,
    error: followUps.filter((item) => item.compare_status === 'error').length,
    passed: followUps.filter((item) => item.passed === true).length,
  };
}
