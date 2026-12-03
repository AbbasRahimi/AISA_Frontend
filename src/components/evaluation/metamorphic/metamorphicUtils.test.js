import {
  buildMetamorphicAutoRunPayload,
  buildMetamorphicComparePayload,
  buildMetamorphicPairPayload,
  buildSystemMrOverallMatrix,
  normalizeReportPairs,
  sortSystemMrPairStats,
  describePairParams,
  formatPassRateCell,
  getMetamorphicRelation,
  isAutoRunTerminal,
  mapMetamorphicCompareError,
  normalizeAutoRun,
  pairMissingStoredMr9Params,
  parseOptionalNumber,
  parsePositiveIntId,
  sourcePromptLabel,
  summarizeAutoRunItems,
  validateMetamorphicAutoRunForm,
  validateMetamorphicForm,
  validateMetamorphicPairForm,
} from './metamorphicUtils';

describe('metamorphicUtils', () => {
  describe('getMetamorphicRelation', () => {
    it('resolves case-insensitively', () => {
      expect(getMetamorphicRelation('mr5')?.name).toBe('Scope Narrowing');
      expect(getMetamorphicRelation('MR2')?.id).toBe('MR2');
    });
  });

  describe('parse helpers', () => {
    it('parses optional numbers and positive ids', () => {
      expect(parseOptionalNumber('')).toBeNull();
      expect(parseOptionalNumber('0.6')).toBe(0.6);
      expect(parsePositiveIntId('101')).toBe(101);
      expect(parsePositiveIntId('0')).toBeNull();
      expect(parsePositiveIntId('1.5')).toBeNull();
    });
  });

  describe('validateMetamorphicForm', () => {
    it('requires distinct execution ids', () => {
      const errors = validateMetamorphicForm({
        sourceExecutionId: 10,
        followUpExecutionId: 10,
        mrId: 'MR1',
      });
      expect(errors.some((e) => /different/i.test(e))).toBe(true);
    });

    it('requires MR9 min N fields and follow-up > source', () => {
      expect(
        validateMetamorphicForm({
          sourceExecutionId: 1,
          followUpExecutionId: 2,
          mrId: 'MR9',
        }).length,
      ).toBeGreaterThan(0);

      expect(
        validateMetamorphicForm({
          sourceExecutionId: 1,
          followUpExecutionId: 2,
          mrId: 'MR9',
          sourceMinCitations: 20,
          followUpMinCitations: 20,
        }).some((e) => /greater than/i.test(e)),
      ).toBe(true);

      expect(
        validateMetamorphicForm({
          sourceExecutionId: 1,
          followUpExecutionId: 2,
          mrId: 'MR9',
          sourceMinCitations: 20,
          followUpMinCitations: 50,
        }),
      ).toEqual([]);
    });

    it('accepts a valid MR2 form', () => {
      expect(
        validateMetamorphicForm({
          sourceExecutionId: 101,
          followUpExecutionId: 102,
          mrId: 'MR2',
        }),
      ).toEqual([]);
    });
  });

  describe('buildMetamorphicComparePayload', () => {
    it('builds a basic payload and omits empty thresholds', () => {
      const payload = buildMetamorphicComparePayload({
        sourceExecutionId: 101,
        followUpExecutionId: 102,
        mrId: 'MR2',
        verifiedOnly: false,
        save: true,
        jaccardHigh: '',
        jaccardNearIdentical: '',
        jaccardNearZero: '',
      });
      expect(payload).toEqual({
        source_execution_id: 101,
        follow_up_execution_id: 102,
        mr_id: 'MR2',
        verified_only: false,
        include_partial: true,
        save: true,
      });
      expect(payload).not.toHaveProperty('jaccard_high');
      expect(payload).not.toHaveProperty('added_constraint');
      expect(payload).not.toHaveProperty('comparison_profile_id');
    });

    it('includes threshold overrides and MR3 max_year', () => {
      const payload = buildMetamorphicComparePayload({
        sourceExecutionId: 101,
        followUpExecutionId: 103,
        mrId: 'MR3',
        maxYear: 2019,
        jaccardHigh: 0.7,
      });
      expect(payload.added_constraint).toEqual({ max_year: 2019 });
      expect(payload.jaccard_high).toBe(0.7);
    });

    it('includes MR9 min citation fields', () => {
      const payload = buildMetamorphicComparePayload({
        sourceExecutionId: 101,
        followUpExecutionId: 104,
        mrId: 'MR9',
        sourceMinCitations: 20,
        followUpMinCitations: 50,
        save: false,
      });
      expect(payload.source_min_citations).toBe(20);
      expect(payload.follow_up_min_citations).toBe(50);
      expect(payload.save).toBe(false);
    });

    it('includes include_partial and comparison_profile_id when set', () => {
      const payload = buildMetamorphicComparePayload({
        sourceExecutionId: 101,
        followUpExecutionId: 102,
        mrId: 'MR5',
        includePartial: false,
        comparisonProfileId: 9,
      });
      expect(payload.include_partial).toBe(false);
      expect(payload.comparison_profile_id).toBe(9);
    });

    it('includes metamorphic_prompt_pair_id when set', () => {
      const payload = buildMetamorphicComparePayload({
        sourceExecutionId: 101,
        followUpExecutionId: 102,
        mrId: 'MR5',
        metamorphicPromptPairId: 7,
      });
      expect(payload.metamorphic_prompt_pair_id).toBe(7);
    });
  });

  describe('buildSystemMrOverallMatrix', () => {
    it('pivots stats into LLM × MR cells', () => {
      const { mrColumns, rows } = buildSystemMrOverallMatrix(
        [
          {
            system_key: 'chatgpt.main_x',
            llm_system_label: 'ChatGPT',
            mr_id: 'MR5',
            stats: { n: 2, passed: 2, pass_rate: 1 },
          },
          {
            system_key: 'chatgpt.main_x',
            llm_system_label: 'ChatGPT',
            mr_id: 'MR1',
            stats: { n: 1, passed: 0, pass_rate: 0 },
          },
        ],
        ['MR1', 'MR5'],
      );
      expect(mrColumns).toEqual(['MR1', 'MR5']);
      expect(rows).toHaveLength(1);
      expect(rows[0].label).toBe('ChatGPT');
      expect(formatPassRateCell(rows[0].cells.MR5)).toBe('100% (2)');
      expect(formatPassRateCell(rows[0].cells.MR1)).toBe('0% (1)');
      expect(formatPassRateCell(null)).toBe('—');
    });
  });

  describe('normalizeReportPairs / sortSystemMrPairStats', () => {
    it('sorts report pairs by seed, MR, then id', () => {
      const pairs = normalizeReportPairs({
        pairs: [
          { id: 3, seed_paper_id: 1, mr_id: 'MR5' },
          { id: 1, seed_paper_id: 1, mr_id: 'MR1' },
          { id: 2, seed_paper_id: 2, mr_id: 'MR1' },
        ],
      });
      expect(pairs.map((p) => p.id)).toEqual([1, 3, 2]);
    });

    it('sorts per-pair stats by LLM, MR, then pair id', () => {
      const sorted = sortSystemMrPairStats([
        {
          system_key: 'b',
          llm_system_label: 'B',
          mr_id: 'MR1',
          metamorphic_prompt_pair_id: 2,
        },
        {
          system_key: 'a',
          llm_system_label: 'A',
          mr_id: 'MR5',
          metamorphic_prompt_pair_id: 9,
        },
        {
          system_key: 'a',
          llm_system_label: 'A',
          mr_id: 'MR1',
          metamorphic_prompt_pair_id: 4,
        },
      ]);
      expect(sorted.map((r) => r.metamorphic_prompt_pair_id)).toEqual([4, 9, 2]);
    });
  });

  describe('pair registration', () => {
    it('requires MR9 bounds and sends them on the pair payload', () => {
      expect(validateMetamorphicPairForm({
        seedPaperId: 1,
        sourcePromptId: 10,
        followUpPromptId: 11,
        mrId: 'MR9',
        sourceMinCitations: 10,
        followUpMinCitations: 10,
      }).some((e) => /greater than/i.test(e))).toBe(true);

      expect(buildMetamorphicPairPayload({
        seedPaperId: 1,
        sourcePromptId: 10,
        followUpPromptId: 11,
        mrId: 'MR9',
        sourceMinCitations: 10,
        followUpMinCitations: 50,
      })).toEqual({
        seed_paper_id: 1,
        source_prompt_id: 10,
        follow_up_prompt_id: 11,
        mr_id: 'MR9',
        source_min_citations: 10,
        follow_up_min_citations: 50,
      });
    });

    it('sends MR3 max year only when provided', () => {
      const withYear = buildMetamorphicPairPayload({
        seedPaperId: 1,
        sourcePromptId: 10,
        followUpPromptId: 11,
        mrId: 'MR3',
        maxYear: 2020,
      });
      expect(withYear.added_constraint).toEqual({ max_year: 2020 });
      expect(withYear).not.toHaveProperty('source_min_citations');

      const plain = buildMetamorphicPairPayload({
        seedPaperId: 1,
        sourcePromptId: 10,
        followUpPromptId: 11,
        mrId: 'MR5',
      });
      expect(plain).not.toHaveProperty('added_constraint');
      expect(describePairParams({
        mr_id: 'MR3',
        added_constraint: { max_year: 2020 },
      })).toBe('max year 2020');
      expect(describePairParams({ mr_id: 'MR9' })).toBe('min citations not set');
    });
  });

  describe('automatic runs', () => {
    const base = {
      seedPaperId: 1,
      sourcePromptId: 10,
      email: ' user@example.com ',
      llmProvider: 'chatgpt',
      modelName: 'gpt-5.1',
      pairs: [
        { id: 1, mr_id: 'MR1' },
        { id: 2, mr_id: 'MR9', source_min_citations: 10, follow_up_min_citations: 50 },
      ],
    };

    it('omits pair_ids when every pair is selected', () => {
      const payload = buildMetamorphicAutoRunPayload({
        ...base,
        selectedPairIds: [1, 2],
        allPairIds: [1, 2],
        includePartial: true,
      });
      expect(payload.email).toBe('user@example.com');
      expect(payload.function).toBe('main');
      expect(payload.subscription_status).toBe('free');
      expect(payload).not.toHaveProperty('pair_ids');
    });

    it('sends a subset and blocks MR9 pairs that lack stored counts', () => {
      const payload = buildMetamorphicAutoRunPayload({
        ...base,
        selectedPairIds: [2],
        allPairIds: [1, 2],
        comparisonProfileId: 9,
        verifiedOnly: true,
      });
      expect(payload.pair_ids).toEqual([2]);
      expect(payload.comparison_profile_id).toBe(9);
      expect(payload.verified_only).toBe(true);

      expect(validateMetamorphicAutoRunForm({
        ...base,
        selectedPairIds: [3],
        pairs: [{ id: 3, mr_id: 'MR9' }],
      }).some((e) => /stored min citation counts/i.test(e))).toBe(true);

      expect(pairMissingStoredMr9Params({ id: 3, mr_id: 'MR9' })).toBe(true);
      expect(pairMissingStoredMr9Params({ id: 1, mr_id: 'MR1' })).toBe(false);
      expect(validateMetamorphicAutoRunForm({
        ...base,
        selectedPairIds: [1, 2],
      })).toEqual([]);
    });

    it('normalizes a polled run and treats completed, partial, and failed as terminal', () => {
      expect(isAutoRunTerminal('completed')).toBe(true);
      expect(isAutoRunTerminal('partial')).toBe(true);
      expect(isAutoRunTerminal('failed')).toBe(true);
      expect(isAutoRunTerminal('running')).toBe(false);

      const run = normalizeAutoRun({
        run_id: 42,
        status: 'pending',
        items: [{ role: 'follow_up', compare_status: 'saved', passed: true }],
      });
      expect(run.id).toBe(42);
      expect(summarizeAutoRunItems(run.items)).toEqual({
        saved: 1,
        skipped: 0,
        error: 0,
        passed: 1,
      });
      expect(sourcePromptLabel({
        id: 10,
        alias: 'prompt01_v3',
        version: 'v3',
        pair_count: 1,
      })).toBe('prompt01_v3 (v3) · 1 pair');
    });
  });

  describe('mapMetamorphicCompareError', () => {
    it('maps 404 and ExecutionEvaluation 400', () => {
      expect(mapMetamorphicCompareError({ status: 404, message: 'missing' })).toMatch(/not found/i);
      expect(
        mapMetamorphicCompareError({
          status: 400,
          message: 'ExecutionEvaluation missing for follow-up',
        }),
      ).toMatch(/stored evaluation/i);
      expect(mapMetamorphicCompareError({ status: 400, message: 'bad mr' })).toBe('bad mr');
    });
  });
});
