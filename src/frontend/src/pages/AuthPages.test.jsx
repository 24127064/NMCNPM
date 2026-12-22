// S01 / S02 inline messages – PA4 TC-02, TC-04, TC-06, TC-07, TC-08.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeAuth, renderWithProviders } from '../test/utils';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';

const firebaseError = (code) => Object.assign(new Error(code), { code });

describe('LoginPage (S02)', () => {
  it('TC-08: asks for both fields when one is empty', async () => {
    const login = vi.fn();
    renderWithProviders(<LoginPage />, { auth: fakeAuth({ user: null, login }) });
    await userEvent.type(screen.getByLabelText(/email/i), 'studentA@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Log In' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Please provide your email and password.');
    expect(login).not.toHaveBeenCalled();
  });

  it.each(['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'])(
    'TC-06 / TC-07: shows one generic message for %s',
    async (code) => {
      const login = vi.fn().mockRejectedValue(firebaseError(code));
      renderWithProviders(<LoginPage />, { auth: fakeAuth({ user: null, login }) });
      await userEvent.type(screen.getByLabelText(/email/i), 'studentA@example.com');
      await userEvent.type(screen.getByLabelText(/password/i), 'Wrong123');
      await userEvent.click(screen.getByRole('button', { name: 'Log In' }));

      expect(login).toHaveBeenCalledWith('studentA@example.com', 'Wrong123');
      expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    },
  );
});

describe('RegisterPage (S01)', () => {
  it('TC-04: blocks a 5-character password', async () => {
    const register = vi.fn();
    renderWithProviders(<RegisterPage />, { auth: fakeAuth({ user: null, register }) });
    await userEvent.type(screen.getByLabelText(/^email/i), 'newuser02@example.com');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Abc12');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));

    expect(screen.getByText('Password must be at least 6 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('aria-invalid', 'true');
    expect(register).not.toHaveBeenCalled();
  });

  it('TC-03: flags an invalid email', async () => {
    renderWithProviders(<RegisterPage />, { auth: fakeAuth({ user: null }) });
    await userEvent.type(screen.getByLabelText(/^email/i), 'not-an-email');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Abc123');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
  });

  it('TC-02: shows "This email is already used." under the email field', async () => {
    const register = vi.fn().mockRejectedValue(firebaseError('auth/email-already-in-use'));
    renderWithProviders(<RegisterPage />, { auth: fakeAuth({ user: null, register }) });
    await userEvent.type(screen.getByLabelText(/^email/i), 'studentA@example.com');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Abc123');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByText('This email is already used.')).toBeInTheDocument();
    expect(register).toHaveBeenCalledWith('studentA@example.com', 'Abc123', '');
  });
});
