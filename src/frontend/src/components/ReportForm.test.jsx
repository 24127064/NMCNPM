// S04 report form – PA4 TC-15, TC-18, TC-19, TC-20 and the submit payload.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFile, renderWithProviders } from '../test/utils';
import ReportForm from './ReportForm';

vi.mock('../lib/photo', async (importOriginal) => ({
  ...(await importOriginal()),
  uploadPhoto: vi.fn(async () => 'https://res.cloudinary.com/demo/photo.jpg'),
}));

// jsdom cannot build object URLs for the fake files used here; the preview is not under test.
beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

async function fillCommon(user) {
  await user.type(screen.getByLabelText(/item name/i), 'Black leather wallet');
  await user.selectOptions(screen.getByLabelText(/category/i), 'Wallet/ID');
  await user.selectOptions(screen.getByLabelText(/colour/i), 'Black');
  await user.selectOptions(screen.getByLabelText(/campus location/i), 'Library');
  await user.type(screen.getByLabelText(/^date/i), '2026-01-15');
  await user.type(screen.getByLabelText(/description/i), 'Lost black wallet with a blue card inside');
}

describe('ReportForm', () => {
  it('TC-15: shows inline messages for empty required fields and does not submit', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ReportForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(screen.getByText('Item name is required.')).toBeInTheDocument();
    expect(screen.getByText('Description is required.')).toBeInTheDocument();
    expect(screen.getByText('Please select a category.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/item name/i)).toHaveFocus();
  });

  it('TC-18: warns to hide ID / card numbers for the Wallet/ID category (DR-02)', async () => {
    renderWithProviders(<ReportForm onSubmit={vi.fn()} />);
    expect(screen.queryByText(/hide your id or card numbers/i)).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/category/i), 'Wallet/ID');
    expect(screen.getByText(/hide your id or card numbers in the photo/i)).toBeInTheDocument();
  });

  it('TC-11: submits a lost report without photo and with null verification fields', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<ReportForm onSubmit={onSubmit} />);
    expect(screen.queryByLabelText(/verification question/i)).not.toBeInTheDocument();

    await fillCommon(user);
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0][0];
    expect(payload).toMatchObject({
      type: 'Lost',
      title: 'Black leather wallet',
      category: 'Wallet/ID',
      color: 'Black',
      location: 'Library',
      photo_url: null,
      verification_question: null,
      verification_answer: null,
    });
    expect(new Date(payload.date).getTime()).toBe(new Date(2026, 0, 15).getTime());
  });

  it('TC-20: a found report without photo is blocked', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<ReportForm onSubmit={onSubmit} />);
    await user.selectOptions(screen.getByLabelText(/report type/i), 'Found');
    await fillCommon(user);
    await user.type(screen.getByLabelText(/verification question/i), 'What is the name on the card inside?');
    await user.type(screen.getByLabelText(/private answer/i), 'Nguyen Van A');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(screen.getByText('A photo is required for found items.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('TC-19: uploads the photo, then submits the found report with the private answer', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<ReportForm onSubmit={onSubmit} />);
    await user.selectOptions(screen.getByLabelText(/report type/i), 'Found');
    await fillCommon(user);
    await user.type(screen.getByLabelText(/verification question/i), 'What is the name on the card inside?');
    await user.type(screen.getByLabelText(/private answer/i), 'Nguyen Van A');
    await user.upload(screen.getByLabelText(/^photo/i), makeFile('photo_valid.jpg', 'image/jpeg', 1024 * 1024));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'Found',
        photo_url: 'https://res.cloudinary.com/demo/photo.jpg',
        verification_question: 'What is the name on the card inside?',
        verification_answer: 'Nguyen Van A',
      }),
    );
  });

  it('TC-13: shows the size message as soon as a too-large photo is chosen', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderWithProviders(<ReportForm onSubmit={vi.fn()} />);
    await user.upload(screen.getByLabelText(/^photo/i), makeFile('photo_5MB_plus.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1));
    expect(screen.getByRole('alert')).toHaveTextContent('You can only upload a jpg or png file that doesn’t exceed 5 MB');
  });
});
