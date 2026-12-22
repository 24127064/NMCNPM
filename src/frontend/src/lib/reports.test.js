// Report.isClaimableBy – PA4 decision table DT1 (claim eligibility).
import { describe, expect, it } from 'vitest';
import { ADMIN, STUDENT_A, STUDENT_B } from '../test/utils';
import { isClaimableBy, isEditable, isOwner } from './reports';

const found = { report_id: 'F-E', author_id: STUDENT_B.uid, type: 'Found', status: 'Available' };

describe('isClaimableBy (DT1)', () => {
  it('R1 – Found, Available, not the owner → claimable (TC-41)', () => {
    expect(isClaimableBy(found, STUDENT_A)).toBe(true);
  });
  it('R2 – the owner cannot claim (TC-42)', () => {
    expect(isClaimableBy(found, STUDENT_B)).toBe(false);
  });
  it('R3 – not Available any more (TC-43)', () => {
    expect(isClaimableBy({ ...found, status: 'Awaiting Pickup' }, STUDENT_A)).toBe(false);
    expect(isClaimableBy({ ...found, status: 'Closed' }, STUDENT_A)).toBe(false);
  });
  it('R4 – lost reports cannot be claimed (TC-44)', () => {
    expect(isClaimableBy({ ...found, type: 'Lost' }, STUDENT_A)).toBe(false);
  });
  it('admins and anonymous users never see the claim action', () => {
    expect(isClaimableBy(found, ADMIN)).toBe(false);
    expect(isClaimableBy(found, null)).toBe(false);
  });
});

describe('ownership helpers', () => {
  it('isOwner / isEditable', () => {
    expect(isOwner(found, STUDENT_B)).toBe(true);
    expect(isOwner(found, STUDENT_A)).toBe(false);
    expect(isEditable(found)).toBe(true);
    expect(isEditable({ ...found, status: 'Closed' })).toBe(false);
  });
});
