// Shared enums. They must stay in sync with the backend (app/schemas.py) and the
// API contract (docs/design/refind_rest_api_contract.md, section 2).

export const REPORT_TYPES = ['Lost', 'Found'];

export const REPORT_STATUSES = ['Available', 'Awaiting Pickup', 'Closed'];

export const CLAIM_STATUSES = ['Pending', 'Approved', 'Rejected'];

export const CATEGORIES = [
  'Electronics',
  'Wallet/ID',
  'Keys',
  'Accessories',
  'Books/Stationery',
  'Other',
];

/** DR-01: predefined campus locations only, no free text. */
export const LOCATIONS = [
  'Building A',
  'Building B',
  'Building C',
  'Building E',
  'Building F',
  'Building I',
  'Library',
  'Cafeteria',
  'Parking Lot',
  'Courtyard',
];

/** Predefined colours used by the matching engine (PA3 S04 control 4). */
export const COLORS = [
  'Black',
  'White',
  'Gray',
  'Silver',
  'Blue',
  'Red',
  'Green',
  'Yellow',
  'Orange',
  'Pink',
  'Purple',
  'Brown',
  'Gold',
  'Other',
];

/** DR-02: categories that may show an ID or bank card in the photo. */
export const SENSITIVE_CATEGORIES = ['Wallet/ID'];
export const SENSITIVE_CATEGORY_WARNING = 'Hide your ID or card numbers in the photo';

export const FEED_PAGE_SIZE = 20;
export const MAX_SUGGESTIONS = 5;

export const ROLES = { STUDENT: 'Student', ADMIN: 'Admin' };
