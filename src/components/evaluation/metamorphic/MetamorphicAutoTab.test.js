import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import apiService from '../../../services/api';
import { useAuthz } from '../../../auth/AuthzContext';
import MetamorphicAutoTab from './MetamorphicAutoTab';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: {
    getSeedPapers: jest.fn(),
    getPrompts: jest.fn(),
    listComparisonProfiles: jest.fn(),
    getLLMModels: jest.fn(),
    listMetamorphicSourcePrompts: jest.fn(),
    listMetamorphicPairs: jest.fn(),
    createMetamorphicPair: jest.fn(),
    deleteMetamorphicPair: jest.fn(),
    createMetamorphicAutoRun: jest.fn(),
    getMetamorphicAutoRun: jest.fn(),
  },
}));

jest.mock('../../../auth/AuthzContext', () => ({
  useAuthz: jest.fn(),
}));

const onOpenResult = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useAuthz.mockReturnValue({
    me: { email: 'user@example.com' },
    auth0User: { email: 'user@example.com' },
  });
  apiService.getSeedPapers.mockResolvedValue([
    { id: 1, alias: 's1', title: 'Seed', year: 2020 },
  ]);
  apiService.getPrompts.mockResolvedValue([
    { id: 10, alias: 'prompt01_v3', version: 'v3', seed_paper_id: 1 },
    { id: 11, alias: 'fu1', version: 'v1', seed_paper_id: 1 },
    { id: 12, alias: 'fu9', version: 'v1', seed_paper_id: 1 },
  ]);
  apiService.listComparisonProfiles.mockResolvedValue([]);
  apiService.getLLMModels.mockResolvedValue({
    chatgpt_models: ['gpt-5.1'],
    gemini_models: [],
    groq_models: [],
    cohere_models: [],
    llm_kiwi_models: [],
    openrouter_models: [],
  });
  apiService.listMetamorphicSourcePrompts.mockResolvedValue([
    { id: 10, alias: 'prompt01_v3', version: 'v3', seed_paper_id: 1, pair_count: 2 },
  ]);
  apiService.listMetamorphicPairs.mockResolvedValue([
    {
      id: 1,
      mr_id: 'MR1',
      source_prompt_id: 10,
      follow_up_prompt_id: 11,
      follow_up_prompt_alias: 'fu1',
    },
    {
      id: 2,
      mr_id: 'MR9',
      source_prompt_id: 10,
      follow_up_prompt_id: 12,
      follow_up_prompt_alias: 'fu9',
      source_min_citations: 10,
      follow_up_min_citations: 50,
    },
  ]);
});

async function chooseSource() {
  render(
    <MemoryRouter>
      <MetamorphicAutoTab onOpenResult={onOpenResult} />
    </MemoryRouter>,
  );
  await screen.findByRole('option', { name: /s1/ });
  await userEvent.selectOptions(screen.getByLabelText(/Seed paper/), '1');
  await screen.findByRole('option', { name: /prompt01_v3/ });
  await userEvent.selectOptions(screen.getByLabelText(/Source prompt/), '10');
  await screen.findAllByRole('checkbox', { name: /pair #/ });
  await waitFor(() => expect(screen.getByLabelText('Model')).toHaveValue('gpt-5.1'));
}

it('starts a subset run, shows item status, and opens the saved result', async () => {
  apiService.createMetamorphicAutoRun.mockResolvedValue({
    run_id: 42,
    status: 'pending',
    message: 'Automatic metamorphic run queued',
  });
  apiService.getMetamorphicAutoRun.mockResolvedValue({
    id: 42,
    status: 'completed',
    seed_paper_id: 1,
    source_prompt_id: 10,
    llm_provider: 'chatgpt',
    model_name: 'gpt-5.1',
    function: 'main',
    subscription_status: 'free',
    items: [
      {
        id: 1,
        role: 'source',
        prompt_id: 10,
        prompt_alias: 'prompt01_v3',
        execution_id: 101,
        execution_status: 'completed',
        compare_status: 'saved',
      },
      {
        id: 3,
        role: 'follow_up',
        prompt_id: 11,
        pair_id: 1,
        mr_id: 'MR1',
        execution_status: 'failed',
        compare_status: 'skipped',
        skip_reason: 'Follow-up execution not comparable',
      },
      {
        id: 2,
        role: 'follow_up',
        prompt_id: 12,
        pair_id: 2,
        mr_id: 'MR9',
        execution_id: 102,
        execution_status: 'completed',
        compare_status: 'saved',
        metamorphic_test_result_id: 55,
        passed: true,
      },
    ],
  });

  await chooseSource();
  const mr1 = screen.getByRole('checkbox', { name: /^MR1/ });
  const mr9 = screen.getByRole('checkbox', { name: /^MR9/ });
  await waitFor(() => expect(mr1).toBeChecked());
  expect(mr9).toBeChecked();
  await userEvent.click(mr1);
  await waitFor(() => expect(mr1).not.toBeChecked());
  expect(mr9).toBeChecked();
  await userEvent.click(screen.getByRole('button', { name: /Start automatic run/i }));

  await waitFor(() => expect(apiService.createMetamorphicAutoRun).toHaveBeenCalledTimes(1));
  const payload = apiService.createMetamorphicAutoRun.mock.calls[0][0];
  expect(payload).toMatchObject({
    seed_paper_id: 1,
    source_prompt_id: 10,
    email: 'user@example.com',
    llm_provider: 'chatgpt',
    model_name: 'gpt-5.1',
    function: 'main',
    subscription_status: 'free',
    pair_ids: [2],
    verified_only: false,
    include_partial: true,
  });
  expect(payload).not.toHaveProperty('comparison_profile_id');

  expect(await screen.findByText(/Run #42/)).toBeInTheDocument();
  expect(screen.getByText('Follow-up execution not comparable')).toBeInTheDocument();
  expect(screen.getByText('PASS')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /View in report #55/i }));
  expect(onOpenResult).toHaveBeenCalledWith(1, 55);
});

it('blocks the run when a selected MR9 pair has no stored citation counts', async () => {
  apiService.listMetamorphicPairs.mockResolvedValue([
    {
      id: 7,
      mr_id: 'MR9',
      source_prompt_id: 10,
      follow_up_prompt_id: 12,
      follow_up_prompt_alias: 'fu9',
    },
  ]);

  await chooseSource();
  expect(screen.getByText(/Store min citation counts/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Start automatic run/i }));
  expect(await screen.findByText(/before an automatic run/i)).toBeInTheDocument();
  expect(apiService.createMetamorphicAutoRun).not.toHaveBeenCalled();
});
