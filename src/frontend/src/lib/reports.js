// Report rules shared by several screens (PA3 §4.3.2 Report operations).
import { ROLES } from './constants';

export const isOwner = (report, user) => Boolean(report && user && report.author_id === user.uid);

/**
 * Report.isClaimableBy (DR-04, PA4 DT1): a student may claim a report only when it is a
 * Found report, it is still Available and the student did not post it.
 */
export function isClaimableBy(report, user) {
  if (!report || !user || user.role !== ROLES.STUDENT) return false;
  return report.type === 'Found' && report.status === 'Available' && !isOwner(report, user);
}

/** Owners can edit only while the report is Available (the API answers 409 otherwise). */
export const isEditable = (report) => report?.status === 'Available';
