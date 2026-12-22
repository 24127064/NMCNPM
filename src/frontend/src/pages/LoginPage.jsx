// S02 Log in (UC-02, FR-02). Students land on S03, administrators on S09 (PublicOnlyRoute).
import { useState } from 'react';
import { Link } from 'react-router';
import { AuthLayout } from '../components/Layout';
import { Alert, Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { loginErrorMessage } from '../lib/authErrors';
import { MESSAGES } from '../lib/validation';

export default function LoginPage() {
  const { login, isConfigured, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(MESSAGES.loginMissing); // AC02.3
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(loginErrorMessage(err)); // AC02.2 – same message for wrong email or password
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to ReFind with your email and password.">
      {!isConfigured && (
        <Alert type="warning" className="mb-4">
          Firebase is not configured yet. Fill the VITE_FIREBASE_* variables (see .env.example).
        </Alert>
      )}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field label="Email" required>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              autoComplete="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
          )}
        </Field>
        <Field label="Password" required>
          {(a11y) => (
            <input
              {...a11y}
              type="password"
              autoComplete="current-password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          )}
        </Field>

        <Alert type="error">{error || (!submitting && authError)}</Alert>

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          {submitting ? 'Logging in…' : 'Log In'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-indigo-700 hover:underline">
          Register here
        </Link>
      </p>
    </AuthLayout>
  );
}
