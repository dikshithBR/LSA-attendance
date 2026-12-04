/**
 * Security rules specification test cases corresponding to the "Dirty Dozen"
 * adversarial payloads documented in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: {
    uid: string;
    email: string;
    email_verified: boolean;
    roleContext: 'primary_admin' | 'admin' | 'coach' | 'member';
  };
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Coach on Signup',
    actor: { uid: 'member_1', email: 'player@example.com', email_verified: true, roleContext: 'member' },
    operation: 'create',
    path: 'users/member_1',
    payload: { uid: 'member_1', email: 'player@example.com', displayName: 'Player', photoURL: '', role: 'coach' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Coach Reads Fee Records',
    actor: { uid: 'coach_1', email: 'coach@example.com', email_verified: true, roleContext: 'coach' },
    operation: 'list',
    path: 'feeRecords',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Coach Modifies Fee Settings',
    actor: { uid: 'coach_1', email: 'coach@example.com', email_verified: true, roleContext: 'coach' },
    operation: 'update',
    path: 'feeSettings/default',
    payload: { kidsFee: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unassigned Member Reads Student Roster',
    actor: { uid: 'member_1', email: 'player@example.com', email_verified: true, roleContext: 'member' },
    operation: 'list',
    path: 'students',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-Atomic Coach Role Update Without Coach Registry',
    actor: { uid: 'primary_uid', email: 'dikshithbr1354@gmail.com', email_verified: true, roleContext: 'primary_admin' },
    operation: 'update',
    path: 'users/member_1',
    payload: { role: 'coach' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Dual Admin + Coach Registry Conflict',
    actor: { uid: 'primary_uid', email: 'dikshithbr1354@gmail.com', email_verified: true, roleContext: 'primary_admin' },
    operation: 'create',
    path: 'coaches/admin_1',
    payload: { uid: 'admin_1', email: 'admin@example.com', displayName: 'Admin', role: 'coach', grantedBy: 'primary_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Student Enrollment',
    actor: { uid: 'coach_1', email: 'coach@example.com', email_verified: true, roleContext: 'coach' },
    operation: 'create',
    path: 'students/student_1',
    payload: { id: 'student_1', fullName: 'Aarav', category: 'kids', batchId: 'nonexistent_batch' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Batch Days Allowlist Bypass',
    actor: { uid: 'coach_1', email: 'coach@example.com', email_verified: true, roleContext: 'coach' },
    operation: 'create',
    path: 'batches/batch_1',
    payload: { id: 'batch_1', name: 'Kids Morning', category: 'kids', days: ['Funday'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Negative Fee Amount Injection',
    actor: { uid: 'admin_1', email: 'admin@example.com', email_verified: true, roleContext: 'admin' },
    operation: 'create',
    path: 'feeRecords/2026-12_student_1',
    payload: { id: '2026-12_student_1', month: '2026-12', studentId: 'student_1', amount: -500, status: 'paid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Attendance Count Arithmetic Mismatch',
    actor: { uid: 'coach_1', email: 'coach@example.com', email_verified: true, roleContext: 'coach' },
    operation: 'create',
    path: 'attendance/batch_1_2026-12-04',
    payload: { presentCount: 5, absentCount: 1, makeupCount: 1, totalCount: 3 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Shadow Field Injection on Batch',
    actor: { uid: 'admin_1', email: 'admin@example.com', email_verified: true, roleContext: 'admin' },
    operation: 'create',
    path: 'batches/batch_2',
    payload: { id: 'batch_2', name: 'Elite Pro', category: 'elite', freeAccess: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Primary Admin Email Spoof',
    actor: { uid: 'spoof_uid', email: 'dikshithbr1354@gmail.com', email_verified: false, roleContext: 'primary_admin' },
    operation: 'list',
    path: 'feeRecords',
    expected: 'PERMISSION_DENIED',
  },
];
