import { describe, it, expect } from 'vitest';
import { hasOlderStudentProfile, studentOAuthOptions } from '@/lib/student-auth';

describe('student OAuth rules', () => {
  it('returns to the student profile on the same origin, not a supplied path', () => {
    expect(studentOAuthOptions('google', 'https://motion-rich-media.lovable.app/other').options.redirectTo).toBe('https://motion-rich-media.lovable.app/student');
  });
  it('requires the email scope for Microsoft identity linking', () => {
    expect(studentOAuthOptions('azure', 'https://motion-rich-media.lovable.app').options.scopes).toBe('email');
  });
  it('detects a conflicting older student profile without deleting it', () => {
    expect(hasOlderStudentProfile([{ created_at: '2026-11-01T00:00:00Z' }], '2026-11-19T00:00:00Z')).toBe(true);
    expect(hasOlderStudentProfile([], '2026-11-19T00:00:00Z')).toBe(false);
  });
});