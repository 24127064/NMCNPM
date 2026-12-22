// S06 Claim form (UC-11, FR-11, DR-03, DR-04): full name, student ID, phone, answer to the finder's
// question and an optional supporting photo. The claim is saved as Pending, then back to S05.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import PhotoUploader from '../components/PhotoUploader';
import { Alert, ErrorState, Field, LoadingBlock, PageHeader, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, errorMessage } from '../lib/apiClient';
import { uploadPhoto } from '../lib/photo';
import { isClaimableBy, isOwner } from '../lib/reports';
import { useAsync } from '../lib/useAsync';
import { fieldErrorsFromApi, MESSAGES, validateClaimForm } from '../lib/validation';
import { claimsApi, reportsApi } from '../services/api';

const FIELDS = ['claimant_name', 'student_id', 'phone_number', 'answer', 'photo'];

export default function ClaimFormPage() {
  const { reportId } = useParams();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const { data: report, loading, error, reload } = useAsync(() => reportsApi.get(reportId), [reportId]);

  const [values, setValues] = useState({
    claimant_name: currentUser?.username || '',
    student_id: '',
    phone_number: '',
    answer: '',
    photo: { file: null, url: null },
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [closed, setClosed] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [submitCount, setSubmitCount] = useState(0);
  const formRef = useRef(null);
  const busy = phase !== 'idle';

  useEffect(() => {
    if (submitCount) formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [submitCount]);

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    if (errors[name]) setErrors((err) => ({ ...err, [name]: '' }));
  };
  const blur = (name) => () => setErrors((e) => ({ ...e, [name]: validateClaimForm(values)[name] || '' }));

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    const found = validateClaimForm(values);
    if (Object.keys(found).length) {
      setErrors(found);
      setSubmitCount((n) => n + 1);
      return;
    }

    try {
      let photoUrl = values.photo.url;
      if (values.photo.file) {
        setPhase('uploading');
        photoUrl = await uploadPhoto(values.photo.file);
        setValues((v) => ({ ...v, photo: { file: null, url: photoUrl } }));
      }
      setPhase('saving');
      await claimsApi.submit(reportId, {
        claimant_name: values.claimant_name.trim(),
        student_id: values.student_id.trim(),
        phone_number: values.phone_number.trim(),
        answer: values.answer.trim(),
        photo_url: photoUrl || null,
      });
      navigate(`/reports/${reportId}`, {
        replace: true,
        state: { flash: 'Your claim has been submitted. An administrator will review it soon.' },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setClosed(true); // DR-04: report locked or closed meanwhile
      } else if (err instanceof ApiError && err.status === 422) {
        setErrors((e) => ({ ...e, ...fieldErrorsFromApi(err.details, FIELDS) }));
        setFormError('Please fix the highlighted fields.');
      } else {
        setFormError(errorMessage(err));
      }
    } finally {
      setPhase('idle');
    }
  }

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const back = (
    <Link to={`/reports/${reportId}`} className="mb-4 inline-block text-sm font-medium text-indigo-700 hover:underline">
      ‹ Back to report
    </Link>
  );

  if (closed || !isClaimableBy(report, currentUser)) {
    const message = isOwner(report, currentUser)
      ? 'You cannot claim an item you posted yourself.'
      : report.type !== 'Found'
        ? 'Only found items can be claimed.'
        : MESSAGES.notAcceptingClaims;
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <Alert type="warning">{message}</Alert>
      </div>
    );
  }

  const input = (name, label, props = {}) => (
    <Field label={label} required error={errors[name]} hint={props.hint}>
      {(a11y) => (
        <input
          {...a11y}
          name={name}
          className={`input ${errors[name] ? 'input-error' : ''}`}
          value={values[name]}
          onChange={set(name)}
          onBlur={blur(name)}
          disabled={busy}
          {...props.input}
        />
      )}
    </Field>
  );

  return (
    <div className="mx-auto max-w-2xl">
      {back}
      <PageHeader title="Claim this item" description="Prove that the item is yours. An administrator compares your answer with the finder's." />

      <div className="card space-y-6 p-5 sm:p-8">
        <dl className="space-y-3 rounded-lg bg-slate-50 p-4">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Item</dt>
            <dd className="font-semibold text-slate-900">{report.title}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Finder&apos;s question</dt>
            <dd className="text-slate-900">{report.verification_question || '—'}</dd>
          </div>
        </dl>

        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
          <Alert type="error">{formError}</Alert>

          {input('claimant_name', 'Full name', { input: { type: 'text', autoComplete: 'name', maxLength: 100 } })}
          <div className="grid gap-5 sm:grid-cols-2">
            {input('student_id', 'Student ID', {
              hint: '8 digits, e.g. 24123456',
              input: { type: 'text', inputMode: 'numeric', maxLength: 8, autoComplete: 'off' },
            })}
            {input('phone_number', 'Phone number', {
              hint: '10 digits starting with 0',
              input: { type: 'tel', inputMode: 'numeric', maxLength: 10, autoComplete: 'tel' },
            })}
          </div>

          <Field label="Your answer" required error={errors.answer} hint="Answer the finder's question as precisely as you can.">
            {(a11y) => (
              <textarea
                {...a11y}
                name="answer"
                rows={3}
                maxLength={500}
                className={`input ${errors.answer ? 'input-error' : ''}`}
                value={values.answer}
                onChange={set('answer')}
                onBlur={blur('answer')}
                disabled={busy}
              />
            )}
          </Field>

          <PhotoUploader
            label="Supporting photo"
            value={values.photo}
            error={errors.photo}
            disabled={busy}
            hint="Optional: e.g. an old photo of you with the item. JPG or PNG, up to 5 MB."
            onChange={(photo, err) => {
              setValues((v) => ({ ...v, photo }));
              setErrors((e) => ({ ...e, photo: err }));
            }}
          />

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
            <Link to={`/reports/${reportId}`} className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn-primary min-w-36" disabled={busy}>
              {busy && <Spinner className="h-4 w-4 text-white" />}
              {phase === 'uploading' ? 'Uploading photo…' : phase === 'saving' ? 'Submitting…' : 'Submit Claim'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
