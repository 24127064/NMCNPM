// S05 – Claim button visibility (PA4 DT1: TC-41..TC-44) and NFR-06 (no verification answer shown).
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN, fakeAuth, renderWithProviders, STUDENT_A, STUDENT_B } from '../test/utils';
import ReportDetailsPage, { ClaimSection } from './ReportDetailsPage';

vi.mock('../services/api', () => ({
  reportsApi: { get: vi.fn(), remove: vi.fn() },
  claimsApi: { list: vi.fn() },
}));
const { reportsApi, claimsApi } = await import('../services/api');

const FE = {
  report_id: 'F-E',
  author_id: STUDENT_B.uid,
  type: 'Found',
  title: 'Black leather wallet',
  description: 'Wallet found near the library door',
  category: 'Wallet/ID',
  location: 'Library',
  color: 'Black',
  date: '2026-12-20T17:00:00.000000Z',
  photo_url: null,
  verification_question: 'What is the name on the card inside?',
  status: 'Available',
  created_at: '2026-12-21T10:00:00.000000Z',
  updated_at: '2026-12-21T10:00:00.000000Z',
};

const renderSection = (report, user, myClaims = []) =>
  renderWithProviders(<ClaimSection report={report} user={user} myClaims={myClaims} />);

describe('ClaimSection', () => {
  it('R1: shows the Claim button to another student', () => {
    renderSection(FE, STUDENT_A);
    expect(screen.getByRole('link', { name: /claim/i })).toHaveAttribute('href', '/reports/F-E/claim');
  });

  it('R2: hides it from the owner', () => {
    renderSection(FE, STUDENT_B);
    expect(screen.queryByRole('link', { name: /claim/i })).not.toBeInTheDocument();
  });

  it('R3: shows "no longer accepting claims" when the report is locked', () => {
    renderSection({ ...FE, status: 'Awaiting Pickup' }, STUDENT_A);
    expect(screen.queryByRole('link', { name: /claim/i })).not.toBeInTheDocument();
    expect(screen.getByText(/this item is no longer accepting claims/i)).toBeInTheDocument();
  });

  it('R4: nothing for lost reports', () => {
    renderSection({ ...FE, type: 'Lost' }, STUDENT_A);
    expect(screen.queryByRole('link', { name: /claim/i })).not.toBeInTheDocument();
  });

  it('shows the status of a claim already sent instead of a second Claim button', () => {
    renderSection(FE, STUDENT_A, [{ claim_id: 'c1', status: 'Pending', created_at: '2026-12-21T11:00:00Z' }]);
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /claim/i })).not.toBeInTheDocument();
  });
});

describe('ReportDetailsPage', () => {
  it('TC-24 / TC-25: shows the public fields, never a verification answer', async () => {
    reportsApi.get.mockResolvedValue(FE);
    claimsApi.list.mockResolvedValue({ items: [] });
    renderWithProviders(<ReportDetailsPage />, { auth: fakeAuth({ user: STUDENT_A }), route: '/reports/F-E', path: '/reports/:reportId' });

    expect(await screen.findByRole('heading', { name: 'Black leather wallet' })).toBeInTheDocument();
    expect(screen.getByText('Library')).toBeInTheDocument();
    expect(screen.getByText('Wallet found near the library door')).toBeInTheDocument();
    expect(screen.queryByText(/what is the name on the card/i)).not.toBeInTheDocument();
    expect(reportsApi.get).toHaveBeenCalledWith('F-E');
    expect(await screen.findByRole('link', { name: /claim/i })).toBeInTheDocument();
    expect(claimsApi.list).toHaveBeenCalledWith({ report_id: 'F-E' });
  });

  it('shows Edit and Delete only to the owner (FR-10)', async () => {
    reportsApi.get.mockResolvedValue(FE);
    renderWithProviders(<ReportDetailsPage />, { auth: fakeAuth({ user: STUDENT_B }), route: '/reports/F-E', path: '/reports/:reportId' });
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/reports/F-E/edit');
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('no owner actions and no claim button for an administrator', async () => {
    reportsApi.get.mockResolvedValue(FE);
    renderWithProviders(<ReportDetailsPage />, { auth: fakeAuth({ user: ADMIN }), route: '/reports/F-E', path: '/reports/:reportId' });
    await screen.findByRole('heading', { name: 'Black leather wallet' });
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /claim/i })).not.toBeInTheDocument();
  });
});
