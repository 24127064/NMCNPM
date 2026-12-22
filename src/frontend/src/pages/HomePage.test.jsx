// S03 Home – feed, empty state, search / filter params, suggested matches (FR-06, FR-08, FR-09, FR-15).
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/utils';
import HomePage from './HomePage';

vi.mock('../services/api', () => ({
  reportsApi: { list: vi.fn(), suggestions: vi.fn() },
}));
const { reportsApi } = await import('../services/api');

const report = (i) => ({
  report_id: `R${String(i).padStart(2, '0')}`,
  author_id: 'someone',
  type: i % 2 ? 'Lost' : 'Found',
  title: `Report ${i}`,
  category: 'Keys',
  location: 'Library',
  color: 'Black',
  date: '2026-12-20T00:00:00Z',
  photo_url: null,
  status: 'Available',
  created_at: '2026-12-20T00:00:00Z',
});

const page = (items, extra = {}) => ({ items, page: 1, size: 20, total_items: items.length, total_pages: items.length ? 1 : 0, ...extra });

beforeEach(() => {
  reportsApi.suggestions.mockResolvedValue({ items: [] });
});

describe('HomePage', () => {
  it('TC-22: shows 20 cards and the page selector when 21 reports exist', async () => {
    reportsApi.list.mockResolvedValue(page(Array.from({ length: 20 }, (_, i) => report(21 - i)), { total_items: 21, total_pages: 2 }));
    renderWithProviders(<HomePage />);

    expect(await screen.findAllByTestId('report-card')).toHaveLength(20);
    expect(screen.getByText('21 available reports')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/?page=2');
    expect(reportsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, size: 20 }));
  });

  it('UC-06 A2: shows the empty-state message', async () => {
    reportsApi.list.mockResolvedValue(page([]));
    renderWithProviders(<HomePage />);
    expect(await screen.findByText('There is not any available report')).toBeInTheDocument();
  });

  it('TC-35 / TC-36: passes the keyword and filters from the URL to the API', async () => {
    reportsApi.list.mockResolvedValue(page([report(1)]));
    renderWithProviders(<HomePage />, { route: '/?q=wallet&category=Wallet%2FID&location=Library&type=Found' });

    await screen.findAllByTestId('report-card');
    expect(reportsApi.list).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      q: 'wallet',
      type: 'Found',
      category: 'Wallet/ID',
      location: 'Library',
      color: '',
    });
    expect(screen.getByRole('heading', { name: /results for “wallet”/i })).toBeInTheDocument();
  });

  it('TC-26: hides "Suggested matches" when the list is empty', async () => {
    reportsApi.list.mockResolvedValue(page([report(1)]));
    renderWithProviders(<HomePage />);
    await screen.findAllByTestId('report-card');
    expect(screen.queryByText('Suggested matches')).not.toBeInTheDocument();
  });

  it('TC-30: shows "Suggested matches" above the feed when the engine returns results', async () => {
    reportsApi.list.mockResolvedValue(page([report(1)]));
    reportsApi.suggestions.mockResolvedValue({
      items: [{ match_id: 'L1_F-A', report_id: 'F-A', title: 'Found a purse', type: 'Found', category: 'Wallet/ID', location: 'Building I', color: 'Black', photo_url: null, similarity_score: 50, matched_attributes: ['category', 'color'] }],
    });
    renderWithProviders(<HomePage />);
    expect(await screen.findByText('Suggested matches')).toBeInTheDocument();
    expect(screen.getByText('Found a purse')).toBeInTheDocument();
  });

  it('shows a retry button when the API fails', async () => {
    reportsApi.list.mockRejectedValueOnce(new Error('Cannot reach the server.')).mockResolvedValue(page([report(1)]));
    renderWithProviders(<HomePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByTestId('report-card')).toHaveLength(1);
  });
});
