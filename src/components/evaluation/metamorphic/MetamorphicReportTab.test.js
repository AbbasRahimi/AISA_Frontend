import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import apiService from '../../../services/api';
import { METAMORPHIC_RELATIONS } from '../../../models';
import MetamorphicReportTab from './MetamorphicReportTab';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: {
    getSeedPapers: jest.fn(),
    getPrompts: jest.fn(),
    listComparisonProfiles: jest.fn(),
    getMetamorphicReport: jest.fn(),
  },
}));

const report = {
  stats_by_mr: [],
  pairs: [
    {
      id: 10,
      seed_paper_id: 1,
      seed_paper_alias: 's1',
      mr_id: 'MR1',
      source_prompt_alias: 'src-a',
      follow_up_prompt_alias: 'fu-a',
    },
    {
      id: 11,
      seed_paper_id: 1,
      seed_paper_alias: 's1',
      mr_id: 'MR1',
      source_prompt_alias: 'src-b',
      follow_up_prompt_alias: 'fu-b',
    },
  ],
  stats_by_system_mr_overall: [
    {
      system_key: 'openai:gpt',
      llm_system_label: 'GPT',
      mr_id: 'MR1',
      stats: { pass_rate: 0.5, n: 2, passed: 1 },
    },
  ],
  stats_by_system_mr_pair_overall: [
    {
      system_key: 'openai:gpt',
      llm_system_label: 'GPT',
      mr_id: 'MR1',
      metamorphic_prompt_pair_id: 10,
      source_prompt_alias: 'src-a',
      follow_up_prompt_alias: 'fu-a',
      stats: { pass_rate: 1, n: 1, passed: 1 },
    },
    {
      system_key: 'openai:gpt',
      llm_system_label: 'GPT',
      mr_id: 'MR1',
      metamorphic_prompt_pair_id: 11,
      source_prompt_alias: 'src-b',
      follow_up_prompt_alias: 'fu-b',
      stats: { pass_rate: 0, n: 1, passed: 0 },
    },
  ],
  rows: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  apiService.getSeedPapers.mockResolvedValue([
    { id: 1, alias: 's1', title: 'Seed', year: 2020 },
  ]);
  apiService.getPrompts.mockResolvedValue([]);
  apiService.listComparisonProfiles.mockResolvedValue([]);
  apiService.getMetamorphicReport.mockResolvedValue(report);
});

async function loadReport() {
  render(
    <MemoryRouter>
      <MetamorphicReportTab />
    </MemoryRouter>,
  );
  const seed = await screen.findByRole('checkbox', { name: /Seed \(2020\)/ });
  await userEvent.click(seed);
  await userEvent.click(screen.getByRole('button', { name: /Load report/ }));
  await screen.findByText('LLM × MR pass rates');
}

describe('MetamorphicReportTab MR headers', () => {
  it('adds an info button to each MR1–MR9 pass-rate header', async () => {
    await loadReport();

    for (const relation of METAMORPHIC_RELATIONS) {
      expect(screen.getByRole('button', {
        name: `About ${relation.id}: ${relation.name}`,
      })).toBeInTheDocument();
    }

    await userEvent.click(screen.getByRole('button', { name: 'About MR9: Minimum Number Constraint' }));
    const dialog = screen.getByRole('dialog', { name: 'MR9 Minimum Number Constraint' });
    expect(dialog).toHaveTextContent('Metarelation');
    expect(dialog).toHaveTextContent('strictly larger minimum citation count');
    expect(dialog).toHaveTextContent('Expected output');
    expect(dialog).toHaveTextContent('Follow-up precision ≤ source precision');
    expect(dialog).toHaveTextContent('Thresholds');
    expect(dialog).toHaveTextContent('follow_up_min_citations must be greater than source_min_citations');

    await waitFor(() => {
      expect(apiService.getMetamorphicReport).toHaveBeenCalled();
    });
  });
});

describe('MetamorphicReportTab pairs', () => {
  it('shows the pairs catalog and per-pair pass rates', async () => {
    await loadReport();

    expect(screen.getByText('Registered pairs')).toBeInTheDocument();
    expect(screen.getByText('src-a')).toBeInTheDocument();
    expect(screen.getByText('src-b')).toBeInTheDocument();
    expect(screen.getByText('Per-pair pass rates')).toBeInTheDocument();
    expect(screen.getAllByText('#10').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('#11').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('src-a → fu-a')).toBeInTheDocument();
    expect(screen.getByText('src-b → fu-b')).toBeInTheDocument();
    expect(screen.getByText('100% (1)')).toBeInTheDocument();
    expect(screen.getByText('0% (1)')).toBeInTheDocument();
    expect(screen.getByText('50% (2)')).toBeInTheDocument();
  });
});
