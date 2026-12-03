import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import apiService from '../../../services/api';
import MetamorphicPairsPanel from './MetamorphicPairsPanel';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: {
    listMetamorphicPairs: jest.fn(),
    createMetamorphicPair: jest.fn(),
    deleteMetamorphicPair: jest.fn(),
  },
}));

const seedPapers = [{ id: 1, alias: 's1', title: 'Seed', year: 2020 }];
const prompts = [
  { id: 10, alias: 'src', version: 'v1', seed_paper_id: 1 },
  { id: 11, alias: 'fu', version: 'v1', seed_paper_id: 1 },
];

beforeEach(() => {
  jest.clearAllMocks();
  apiService.listMetamorphicPairs.mockResolvedValue([]);
  apiService.createMetamorphicPair.mockResolvedValue({ id: 1 });
});

async function choosePrompts() {
  render(<MetamorphicPairsPanel seedPapers={seedPapers} prompts={prompts} />);
  await userEvent.selectOptions(await screen.findByLabelText(/Seed paper/), '1');
  await screen.findByLabelText(/Follow-up prompt/);
  await userEvent.selectOptions(screen.getByLabelText(/Source prompt/), '10');
  await userEvent.selectOptions(screen.getByLabelText(/Follow-up prompt/), '11');
}

it('registers an MR5 pair without extra parameters', async () => {
  await choosePrompts();
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  await waitFor(() => expect(apiService.createMetamorphicPair).toHaveBeenCalledWith({
    seed_paper_id: 1,
    source_prompt_id: 10,
    follow_up_prompt_id: 11,
    mr_id: 'MR5',
  }));
  expect(await screen.findByText(/No pairs registered/i)).toBeInTheDocument();
});

it('requires and sends MR9 min citation counts', async () => {
  await choosePrompts();
  await userEvent.selectOptions(screen.getByLabelText(/^MR/), 'MR9');
  fireEvent.change(screen.getByLabelText(/Source min N/), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText(/Follow-up min N/), { target: { value: '10' } });
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  expect(await screen.findByText('Follow-up min N must be greater than source min N.')).toBeInTheDocument();
  expect(apiService.createMetamorphicPair).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText(/Follow-up min N/), { target: { value: '50' } });
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  await waitFor(() => expect(apiService.createMetamorphicPair).toHaveBeenCalledWith({
    seed_paper_id: 1,
    source_prompt_id: 10,
    follow_up_prompt_id: 11,
    mr_id: 'MR9',
    source_min_citations: 10,
    follow_up_min_citations: 50,
  }));
});

it('sends an optional MR3 max year', async () => {
  await choosePrompts();
  await userEvent.selectOptions(screen.getByLabelText(/^MR/), 'MR3');
  fireEvent.change(screen.getByLabelText(/Max publication year/), { target: { value: '2020' } });
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  await waitFor(() => expect(apiService.createMetamorphicPair).toHaveBeenCalledWith({
    seed_paper_id: 1,
    source_prompt_id: 10,
    follow_up_prompt_id: 11,
    mr_id: 'MR3',
    added_constraint: { max_year: 2020 },
  }));
});
