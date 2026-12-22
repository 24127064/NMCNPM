// Form validation helpers – PA4 §3.1 equivalence partitions and boundary values.
import { describe, expect, it } from 'vitest';
import { makeFile } from '../test/utils';
import { PHOTO_ERROR } from './photo';
import {
  fieldErrorsFromApi,
  MESSAGES,
  validateClaimForm,
  validateEmail,
  validateItemDate,
  validateNewPassword,
  validatePhone,
  validateRegisterForm,
  validateReportForm,
  validateStudentId,
} from './validation';

const NOW = new Date(2026, 11, 22, 1, 30); // 01:30 local – inside the 00:00–07:00 window of the PA4 time-zone risk

const validLost = {
  type: 'Lost',
  title: 'Black leather wallet',
  category: 'Wallet/ID',
  color: 'Black',
  location: 'Library',
  date: '2026-12-22',
  description: 'Lost black wallet with a blue card inside',
  photo: { file: null, url: null },
  verification_question: '',
  verification_answer: '',
};

describe('register (FR-01)', () => {
  it('TC-03: rejects an empty or malformed email', () => {
    expect(validateEmail('')).toBe(MESSAGES.emailRequired);
    expect(validateEmail('newuser01example.com')).toBe(MESSAGES.emailInvalid);
    expect(validateEmail('newuser01@example')).toBe(MESSAGES.emailInvalid);
    expect(validateEmail('newuser01@example.com')).toBe('');
  });

  it('TC-01 / TC-04: password boundary 5 / 6 / 7 characters', () => {
    expect(validateNewPassword('Abc12')).toBe(MESSAGES.passwordTooShort);
    expect(validateNewPassword('Abc123')).toBe('');
    expect(validateNewPassword('Abc1234')).toBe('');
    expect(validateNewPassword('')).toBe(MESSAGES.passwordRequired);
  });

  it('returns no errors for a valid form', () => {
    expect(validateRegisterForm({ email: 'a@b.co', password: 'Abc123' })).toEqual({});
  });
});

describe('report form (FR-04, FR-05)', () => {
  it('TC-11: accepts a valid lost report without photo, dated today', () => {
    expect(validateReportForm(validLost, NOW)).toEqual({});
  });

  it('TC-15: flags every empty required field', () => {
    const errors = validateReportForm({ ...validLost, title: '  ', category: '', color: '', location: '', date: '', description: '' }, NOW);
    expect(Object.keys(errors).sort()).toEqual(['category', 'color', 'date', 'description', 'location', 'title']);
  });

  it('TC-16: date boundary yesterday / today / tomorrow', () => {
    expect(validateItemDate('2026-12-21', NOW)).toBe('');
    expect(validateItemDate('2026-12-22', NOW)).toBe('');
    expect(validateItemDate('2026-12-23', NOW)).toBe(MESSAGES.dateFuture);
  });

  it('TC-17: rejects a location outside the campus list (DR-01)', () => {
    expect(validateReportForm({ ...validLost, location: 'Room 999' }, NOW).location).toMatch(/valid campus location/);
  });

  it('TC-20: a found report needs a photo', () => {
    const found = { ...validLost, type: 'Found', verification_question: 'Name on the card?', verification_answer: 'Nguyen Van A' };
    expect(validateReportForm(found, NOW).photo).toBe(MESSAGES.photoRequired);
    expect(validateReportForm({ ...found, photo: { file: null, url: 'https://img/1.jpg' } }, NOW)).toEqual({});
  });

  it('TC-21: a found report needs the verification question and answer', () => {
    const found = { ...validLost, type: 'Found', photo: { file: null, url: 'https://img/1.jpg' } };
    const errors = validateReportForm(found, NOW);
    expect(errors.verification_question).toBeTruthy();
    expect(errors.verification_answer).toBeTruthy();
  });

  it('TC-13: a photo over 5 MB blocks the lost report too', () => {
    const big = makeFile('photo_5MB_plus.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1);
    expect(validateReportForm({ ...validLost, photo: { file: big, url: null } }, NOW).photo).toBe(PHOTO_ERROR);
  });
});

describe('claim form (FR-11)', () => {
  const valid = { claimant_name: 'Nguyen Van A', student_id: '24123456', phone_number: '0912345678', answer: 'Nguyen Van A' };

  it('TC-41: accepts valid data', () => {
    expect(validateClaimForm(valid)).toEqual({});
  });

  it('TC-45: student ID boundary 7 / 8 / 9 digits', () => {
    expect(validateStudentId('2412345')).toBe(MESSAGES.studentId);
    expect(validateStudentId('24123456')).toBe('');
    expect(validateStudentId('241234567')).toBe(MESSAGES.studentId);
    expect(validateStudentId('2412345a')).toBe(MESSAGES.studentId);
  });

  it('TC-46: phone boundary 9 / 10 / 11 digits and leading 0', () => {
    expect(validatePhone('091234567')).toBe(MESSAGES.phone);
    expect(validatePhone('0912345678')).toBe('');
    expect(validatePhone('09123456789')).toBe(MESSAGES.phone);
    expect(validatePhone('1912345678')).toBe(MESSAGES.phone);
  });

  it('flags empty name and answer', () => {
    const errors = validateClaimForm({ ...valid, claimant_name: ' ', answer: '' });
    expect(Object.keys(errors).sort()).toEqual(['answer', 'claimant_name']);
  });
});

describe('fieldErrorsFromApi', () => {
  it('maps backend 422 details onto known form fields', () => {
    const details = { date: 'Value error, date must not be in the future', photo_url: 'bad', other: 'x' };
    expect(fieldErrorsFromApi(details, ['date', 'photo'])).toEqual({
      date: 'date must not be in the future',
      photo: 'bad',
    });
  });
});
