import { ALL_PERMISSION_CODES, PERMISSIONS, SENSITIVE_PERMISSIONS, ASSIGNMENT_SCOPED_PERMISSIONS } from '@rms/shared';

describe('permission vocabulary', () => {
  it('contains unique permission codes', () => {
    expect(new Set(ALL_PERMISSION_CODES).size).toBe(ALL_PERMISSION_CODES.length);
  });

  it('protects sensitive interview and offer actions', () => {
    expect(SENSITIVE_PERMISSIONS.has(PERMISSIONS.INTERVIEW_EVALUATE)).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has(PERMISSIONS.OFFER_SEND)).toBe(true);
    expect(SENSITIVE_PERMISSIONS.has(PERMISSIONS.SALARY_VIEW)).toBe(true);
  });

  it('requires assignment for candidate-sensitive workflows', () => {
    expect(ASSIGNMENT_SCOPED_PERMISSIONS.has(PERMISSIONS.CANDIDATE_SEND_INTERVIEW)).toBe(true);
    expect(ASSIGNMENT_SCOPED_PERMISSIONS.has(PERMISSIONS.INTERVIEW_EVALUATE)).toBe(true);
    expect(ASSIGNMENT_SCOPED_PERMISSIONS.has(PERMISSIONS.OFFER_CREATE)).toBe(true);
  });
});
