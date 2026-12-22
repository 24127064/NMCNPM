// Client-side form validation (PA3 screen specs S01, S02, S04, S06; PA4 §3.1).
// Each validator returns '' when the value is valid, otherwise the message shown under the field.
// The backend validates again, so these only exist to give fast inline feedback.
import { CATEGORIES, COLORS, LOCATIONS, REPORT_TYPES } from './constants';
import { isFutureDateInput } from './dates';
import { validatePhotoFile } from './photo';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MESSAGES = {
  emailRequired: 'Email is required.',
  emailInvalid: 'Please enter a valid email address.',
  passwordRequired: 'Password is required.',
  passwordTooShort: 'Password must be at least 6 characters.',
  loginMissing: 'Please provide your email and password.',
  loginInvalid: 'Invalid email or password.',
  emailInUse: 'This email is already used.',
  dateFuture: 'The date cannot be in the future.',
  photoRequired: 'A photo is required for found items.',
  studentId: 'Student ID must have exactly 8 digits.',
  phone: 'Phone number must have 10 digits and start with 0.',
  notAcceptingClaims: 'This item is no longer accepting claims',
};

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

export function required(value, label) {
  return isBlank(value) ? `${label} is required.` : '';
}

export function oneOf(value, list, label) {
  if (isBlank(value)) return `Please select a ${label.toLowerCase()}.`;
  return list.includes(value) ? '' : `Please select a valid ${label.toLowerCase()}.`;
}

export function validateEmail(value) {
  if (isBlank(value)) return MESSAGES.emailRequired;
  return EMAIL_RE.test(String(value).trim()) ? '' : MESSAGES.emailInvalid;
}

/** Register: at least 6 characters (Firebase Authentication minimum, PA4 A3). */
export function validateNewPassword(value) {
  if (!value) return MESSAGES.passwordRequired;
  return value.length >= 6 ? '' : MESSAGES.passwordTooShort;
}

export function validateStudentId(value) {
  if (isBlank(value)) return 'Student ID is required.';
  return /^\d{8}$/.test(String(value).trim()) ? '' : MESSAGES.studentId;
}

export function validatePhone(value) {
  if (isBlank(value)) return 'Phone number is required.';
  return /^0\d{9}$/.test(String(value).trim()) ? '' : MESSAGES.phone;
}

export function validateItemDate(value, now = new Date()) {
  if (isBlank(value)) return 'Date is required.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Please enter a valid date.';
  return isFutureDateInput(value, now) ? MESSAGES.dateFuture : '';
}

/** Drops empty messages so `Object.keys(errors).length === 0` means "valid". */
function compact(errors) {
  return Object.fromEntries(Object.entries(errors).filter(([, msg]) => msg));
}

export function validateRegisterForm({ email, password }) {
  return compact({ email: validateEmail(email), password: validateNewPassword(password) });
}

/**
 * S04 / S08 report form.
 * values.photo is { file: File|null, url: string|null } as produced by <PhotoUploader>.
 */
export function validateReportForm(values, now = new Date()) {
  const isFound = values.type === 'Found';
  const photo = values.photo || {};
  let photoError = photo.file ? validatePhotoFile(photo.file) : '';
  if (!photoError && isFound && !photo.file && !photo.url) photoError = MESSAGES.photoRequired;

  return compact({
    type: oneOf(values.type, REPORT_TYPES, 'Report type'),
    title: required(values.title, 'Item name'),
    category: oneOf(values.category, CATEGORIES, 'Category'),
    color: oneOf(values.color, COLORS, 'Colour'),
    location: oneOf(values.location, LOCATIONS, 'Campus location'),
    date: validateItemDate(values.date, now),
    description: required(values.description, 'Description'),
    photo: photoError,
    verification_question: isFound ? required(values.verification_question, 'Verification question') : '',
    verification_answer: isFound ? required(values.verification_answer, 'Verification answer') : '',
  });
}

/** S06 claim form. */
export function validateClaimForm(values) {
  return compact({
    claimant_name: required(values.claimant_name, 'Full name'),
    student_id: validateStudentId(values.student_id),
    phone_number: validatePhone(values.phone_number),
    answer: required(values.answer, 'Your answer'),
    photo: values.photo?.file ? validatePhotoFile(values.photo.file) : '',
  });
}

/** Maps the backend's 422 `details` ({ field: message }) onto form fields we know about. */
export function fieldErrorsFromApi(details, knownFields) {
  const result = {};
  Object.entries(details || {}).forEach(([field, message]) => {
    const key = field === 'photo_url' ? 'photo' : field;
    if (knownFields.includes(key)) result[key] = String(message).replace(/^Value error, /, '');
  });
  return result;
}
