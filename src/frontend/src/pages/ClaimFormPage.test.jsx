import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { claimsApi, reportsApi } from '../services/api';
import ClaimFormPage from './ClaimFormPage';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'u1', username: 'Nguyen Van A', role: 'Student' } }),
}));

vi.mock('../services/api', () => ({
  reportsApi: { get: vi.fn() },
  claimsApi: { submit: vi.fn() },
}));

const FOUND_REPORT = {
  report_id: 'rep_1',
  author_id: 'u2',
  type: 'Found',
  status: 'Available',
  title: 'Casio FX-580VN',
  verification_question: 'What sticker is on the back?',
};

function renderClaimPage() {
  return render(
    <MemoryRouter initialEntries={['/reports/rep_1/claim']}>
      <Routes>
        <Route path="/reports/:reportId/claim" element={<ClaimFormPage />} />
        <Route path="/reports/:reportId" element={<div>Report Details</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClaimFormPage (S06)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportsApi.get.mockResolvedValue(FOUND_REPORT);
  });

  it('TC-45 / TC-46: blocks invalid student_id and phone_number on submit', async () => {
    const user = userEvent.setup();
    renderClaimPage();

    await screen.findByText('What sticker is on the back?');

    await user.type(screen.getByLabelText(/student id/i), '2412345'); // 7 digits
    await user.type(screen.getByLabelText(/phone/i), '1912345678'); // not starting with 0
    await user.click(screen.getByRole('button', { name: /submit claim/i }));

    expect(claimsApi.submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/student id/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/phone number must have 10 digits and start with 0/i)).toBeInTheDocument();
    expect(screen.getByText(/your answer is required/i)).toBeInTheDocument();
  });

  it('TC-41: submits valid claim and navigates back to report details', async () => {
    const user = userEvent.setup();
    claimsApi.submit.mockResolvedValue({ claim_id: 'clm_1', status: 'Pending' });
    renderClaimPage();

    await screen.findByText('What sticker is on the back?');

    await user.type(screen.getByLabelText(/student id/i), '24123456');
    await user.type(screen.getByLabelText(/phone/i), '0912345678');
    await user.type(screen.getByLabelText(/your answer/i), 'Hello Kitty');
    await user.click(screen.getByRole('button', { name: /submit claim/i }));

    await waitFor(() => {
      expect(claimsApi.submit).toHaveBeenCalledWith('rep_1', {
        claimant_name: 'Nguyen Van A',
        student_id: '24123456',
        phone_number: '0912345678',
        answer: 'Hello Kitty',
        photo_url: null,
      });
    });
    expect(await screen.findByText('Report Details')).toBeInTheDocument();
  });
});
