// "Suggested matches" – PA4 DT3: hidden when empty (TC-26..TC-28), at most 5 cards (TC-33).
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../test/utils';
import SuggestedMatches from './SuggestedMatches';

const match = (id, score) => ({
  match_id: `L1_${id}`,
  report_id: id,
  title: `Wallet ${id}`,
  type: 'Found',
  category: 'Wallet/ID',
  location: 'Library',
  color: 'Black',
  photo_url: null,
  similarity_score: score,
  matched_attributes: ['category', 'color'],
});

describe('SuggestedMatches', () => {
  it('is hidden when there are no suggestions', () => {
    renderWithProviders(<SuggestedMatches items={[]} />);
    expect(screen.queryByText('Suggested matches')).not.toBeInTheDocument();
  });

  it('shows the cards in the order returned by the server, with the score', () => {
    renderWithProviders(<SuggestedMatches items={[match('F-E', 100), match('F-A', 50)]} />);
    const cards = screen.getAllByTestId('suggested-match');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('Wallet F-E');
    expect(cards[0]).toHaveTextContent('100% match');
    expect(cards[0]).toHaveAttribute('href', '/reports/F-E');
  });

  it('never shows more than 5 cards', () => {
    const six = ['F-E', 'F-G', 'F-H', 'F-D', 'F-A', 'F-I'].map((id, i) => match(id, 100 - i * 10));
    renderWithProviders(<SuggestedMatches items={six} />);
    expect(screen.getAllByTestId('suggested-match')).toHaveLength(5);
    expect(screen.queryByText('Wallet F-I')).not.toBeInTheDocument();
  });
});
