// S01 Register (UC-01, FR-01): Firebase account, then POST /auth/profile. On success the
// PublicOnlyRoute guard redirects the new student to Home (S03).
import { useState } from 'react';
import { Link } from 'react-router';
import { AuthLayout } from '../components/Layout';
import { Alert, Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { registerErrorMessage } from '../lib/authErrors';
import { validateEmail, validateNewPassword, validateRegisterForm } from '../lib/validation';

export default function RegisterPage() {
  const { register, isConfigured } = useAuth();
  const [values, setValues] = useState({ username: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    if (errors[name]) setErrors((err) => ({ ...err, [name]: '' }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    const found = validateRegisterForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await register(values.email, values.password, values.username);
    } catch (err) {
      const { field, message } = registerErrorMessage(err);
      if (field) setErrors((e) => ({ ...e, [field]: message }));
      else setFormError(message);
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Report lost items, post found ones and get matched automatically.">
      {!isConfigured && (
        <Alert type="warning" className="mb-4">
          Firebase is not configured yet. Fill the VITE_FIREBASE_* variables (see .env.example).
        </Alert>
      )}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Alert type="error">{formError}</Alert>

        <Field label="Display name" hint="Optional. Defaults to the first part of your email.">
          {(a11y) => (
            <input {...a11y} type="text" autoComplete="name" className="input" value={values.username} onChange={set('username')} disabled={submitting} />
          )}
        </Field>

        <Field label="Email" required error={errors.email}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              autoComplete="email"
              className={`input ${errors.email ? 'input-error' : ''}`}
              value={values.email}
              onChange={set('email')}
              onBlur={() => values.email && setErrors((e) => ({ ...e, email: validateEmail(values.email) }))}
              disabled={submitting}
            />
          )}
        </Field>

        <Field label="Password" required error={errors.password} hint="At least 6 characters.">
          {(a11y) => (
            <input
              {...a11y}
              type="password"
              autoComplete="new-password"
              className={`input ${errors.password ? 'input-error' : ''}`}
              value={values.password}
              onChange={set('password')}
              onBlur={() => values.password && setErrors((e) => ({ ...e, password: validateNewPassword(values.password) }))}
              disabled={submitting}
            />
          )}
        </Field>

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          {submitting ? 'Creating account…' : 'Register'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-indigo-700 hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
