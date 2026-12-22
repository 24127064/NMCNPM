// ReportForm (PA3 §4.2.1, screen S04 and S08): one form with a Lost/Found selector. Found adds the
// verification question and its private answer. On submit: validate → upload photo → onSubmit(payload).
import { useEffect, useRef, useState } from 'react';
import {
  CATEGORIES,
  COLORS,
  LOCATIONS,
  REPORT_TYPES,
  SENSITIVE_CATEGORIES,
  SENSITIVE_CATEGORY_WARNING,
} from '../lib/constants';
import { dateInputToIso, todayInputValue } from '../lib/dates';
import { ApiError, errorMessage } from '../lib/apiClient';
import { uploadPhoto } from '../lib/photo';
import { fieldErrorsFromApi, validateReportForm } from '../lib/validation';
import PhotoUploader from './PhotoUploader';
import { Alert, Field, Spinner } from './ui';

export const EMPTY_REPORT = {
  type: 'Lost',
  title: '',
  category: '',
  color: '',
  location: '',
  date: '',
  description: '',
  photo: { file: null, url: null },
  verification_question: '',
  verification_answer: '',
};

const FIELDS = Object.keys(EMPTY_REPORT);

/** Form values → request body of POST/PUT /reports. */
export function toReportPayload(values, photoUrl) {
  const isFound = values.type === 'Found';
  return {
    type: values.type,
    title: values.title.trim(),
    description: values.description.trim(),
    category: values.category,
    location: values.location,
    color: values.color,
    date: dateInputToIso(values.date),
    photo_url: photoUrl || null,
    verification_question: isFound ? values.verification_question.trim() : null,
    verification_answer: isFound ? values.verification_answer.trim() : null,
  };
}

export default function ReportForm({
  initialValues = EMPTY_REPORT,
  onSubmit,
  submitLabel = 'Submit',
  typeLocked = false,
  answerHint,
  onCancel,
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [phase, setPhase] = useState('idle'); // idle | uploading | saving
  const [formError, setFormError] = useState('');
  const [submitCount, setSubmitCount] = useState(0);
  const formRef = useRef(null);

  const isFound = values.type === 'Found';
  const busy = phase !== 'idle';
  const showSensitiveWarning = SENSITIVE_CATEGORIES.includes(values.category);

  // After a failed submit, move keyboard focus to the first invalid field.
  useEffect(() => {
    if (submitCount === 0) return;
    formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [submitCount]);

  function setField(name, value) {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  }

  function validateField(name) {
    const message = validateReportForm(values)[name] || '';
    setErrors((e) => ({ ...e, [name]: message }));
  }

  function handleTypeChange(type) {
    setValues((v) => ({ ...v, type }));
    setErrors((e) => ({ ...e, type: '', photo: '', verification_question: '', verification_answer: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setFormError('');

    const found = validateReportForm(values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setSubmitCount((n) => n + 1);
      return;
    }

    try {
      let photoUrl = values.photo.url;
      if (values.photo.file) {
        setPhase('uploading');
        photoUrl = await uploadPhoto(values.photo.file);
        // Keep the uploaded URL so a failed save does not upload the photo again.
        setValues((v) => ({ ...v, photo: { file: null, url: photoUrl } }));
      }
      setPhase('saving');
      await onSubmit(toReportPayload(values, photoUrl));
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        const fieldErrors = fieldErrorsFromApi(err.details, FIELDS);
        setErrors((e) => ({ ...e, ...fieldErrors }));
        setFormError(Object.keys(fieldErrors).length ? 'Please fix the highlighted fields.' : err.message);
      } else {
        setFormError(errorMessage(err));
      }
    } finally {
      setPhase('idle');
    }
  }

  const select = (name, label, options, extra = {}) => (
    <Field label={label} required error={errors[name]} hint={extra.hint}>
      {(a11y) => (
        <select
          {...a11y}
          name={name}
          className={`input ${errors[name] ? 'input-error' : ''}`}
          value={values[name]}
          onChange={(e) => (extra.onChange ? extra.onChange(e.target.value) : setField(name, e.target.value))}
          onBlur={() => !extra.onChange && values[name] !== '' && validateField(name)}
          disabled={busy || extra.disabled}
        >
          {!extra.noPlaceholder && <option value="">Select {label.toLowerCase()}</option>}
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </Field>
  );

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      <Alert type="error">{formError}</Alert>

      <div className="grid gap-5 sm:grid-cols-2">
        {select('type', 'Report type', REPORT_TYPES, {
          onChange: handleTypeChange,
          noPlaceholder: true,
          disabled: typeLocked,
          hint: typeLocked ? 'The report type cannot be changed after posting.' : 'Lost: you lost it. Found: you found it.',
        })}

        <Field label="Item name" required error={errors.title}>
          {(a11y) => (
            <input
              {...a11y}
              name="title"
              type="text"
              maxLength={120}
              className={`input ${errors.title ? 'input-error' : ''}`}
              value={values.title}
              onChange={(e) => setField('title', e.target.value)}
              onBlur={() => validateField('title')}
              placeholder="e.g. Black leather wallet"
              disabled={busy}
            />
          )}
        </Field>

        <div className="space-y-2">
          {select('category', 'Category', CATEGORIES)}
          {showSensitiveWarning && (
            <Alert type="warning" className="py-2!">
              <strong>Privacy:</strong> {SENSITIVE_CATEGORY_WARNING}.
            </Alert>
          )}
        </div>

        {select('color', 'Colour', COLORS)}
        {select('location', 'Campus location', LOCATIONS)}

        <Field label={isFound ? 'Date found' : 'Date lost'} required error={errors.date}>
          {(a11y) => (
            <input
              {...a11y}
              name="date"
              type="date"
              max={todayInputValue()}
              className={`input ${errors.date ? 'input-error' : ''}`}
              value={values.date}
              onChange={(e) => setField('date', e.target.value)}
              onBlur={() => values.date && validateField('date')}
              disabled={busy}
            />
          )}
        </Field>
      </div>

      <Field label="Description" required error={errors.description}>
        {(a11y) => (
          <textarea
            {...a11y}
            name="description"
            rows={4}
            maxLength={1000}
            className={`input ${errors.description ? 'input-error' : ''}`}
            value={values.description}
            onChange={(e) => setField('description', e.target.value)}
            onBlur={() => validateField('description')}
            placeholder="Where exactly, distinctive marks, what was inside…"
            disabled={busy}
          />
        )}
      </Field>

      <PhotoUploader
        label="Photo"
        required={isFound}
        value={values.photo}
        error={errors.photo}
        disabled={busy}
        hint={isFound ? 'Required for found items. JPG or PNG, up to 5 MB.' : 'Optional for lost items. JPG or PNG, up to 5 MB.'}
        onChange={(photo, error) => {
          setValues((v) => ({ ...v, photo }));
          setErrors((e) => ({ ...e, photo: error }));
        }}
      />

      {isFound && (
        <fieldset className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <legend className="px-1 text-sm font-semibold text-emerald-900">Ownership verification</legend>
          <Field
            label="Verification question"
            required
            error={errors.verification_question}
            hint="Shown to people who claim this item, e.g. “What sticker is on the back?”"
          >
            {(a11y) => (
              <input
                {...a11y}
                name="verification_question"
                type="text"
                maxLength={200}
                className={`input ${errors.verification_question ? 'input-error' : ''}`}
                value={values.verification_question}
                onChange={(e) => setField('verification_question', e.target.value)}
                onBlur={() => validateField('verification_question')}
                disabled={busy}
              />
            )}
          </Field>
          <Field
            label="Private answer"
            required
            error={errors.verification_answer}
            hint={answerHint || 'Never shown publicly. Only campus administrators see it when reviewing claims.'}
          >
            {(a11y) => (
              <input
                {...a11y}
                name="verification_answer"
                type="text"
                maxLength={200}
                autoComplete="off"
                className={`input ${errors.verification_answer ? 'input-error' : ''}`}
                value={values.verification_answer}
                onChange={(e) => setField('verification_answer', e.target.value)}
                onBlur={() => validateField('verification_answer')}
                disabled={busy}
              />
            )}
          </Field>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary min-w-32" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />}
          {phase === 'uploading' ? 'Uploading photo…' : phase === 'saving' ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
