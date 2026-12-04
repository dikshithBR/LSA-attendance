import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  type AttendanceRecordEntry,
  type Batch,
  type BatchCategory,
  type CurrencyCode,
  type PaymentMethod,
  type Student,
  type WeekDay,
  WEEK_DAYS,
} from './academyTypes';
import { handleFirestoreError, OperationType } from './firestoreError';
import { UID_PATTERN } from './userService';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

function sanitizeText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeDays(days: WeekDay[]): WeekDay[] {
  const allowed = new Set<string>(WEEK_DAYS);
  const filtered = WEEK_DAYS.filter((day) => days.includes(day) && allowed.has(day));
  return filtered.length > 0 ? filtered : ['Mon', 'Wed', 'Fri'];
}

function clampInt(value: number, min: number, max: number): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) {
    return min;
  }
  return Math.max(min, Math.min(max, num));
}

function clampFee(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.min(1000000, Math.round(num));
}

// -----------------------------------------------------------------------------
// Batches
// -----------------------------------------------------------------------------

export interface BatchInput {
  name: string;
  category: BatchCategory;
  days: WeekDay[];
  startTime: string;
  endTime: string;
  court: string;
  coachName: string;
  capacity: number;
  active: boolean;
}

export async function createBatch(input: BatchInput, actorUid: string): Promise<string> {
  if (!UID_PATTERN.test(actorUid)) {
    throw new Error('Invalid signed-in user identifier.');
  }
  const name = sanitizeText(input.name, 100);
  if (!name) {
    throw new Error('Batch name is required.');
  }

  const batchRef = doc(collection(db, 'batches'));
  const batchId = batchRef.id;

  const payload = {
    id: batchId,
    name,
    category: input.category,
    days: sanitizeDays(input.days),
    startTime: sanitizeText(input.startTime || '06:00', 16),
    endTime: sanitizeText(input.endTime || '07:00', 16),
    court: sanitizeText(input.court, 60),
    coachName: sanitizeText(input.coachName, 120),
    capacity: clampInt(input.capacity, 1, 200),
    active: Boolean(input.active),
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(batchRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `batches/${batchId}`);
  }

  return batchId;
}

export async function updateBatch(
  batchId: string,
  input: BatchInput,
  enrolledStudentsToSync?: Student[],
): Promise<void> {
  if (!UID_PATTERN.test(batchId)) {
    throw new Error('Invalid batch identifier.');
  }
  const name = sanitizeText(input.name, 100);
  if (!name) {
    throw new Error('Batch name is required.');
  }

  const batchRef = doc(db, 'batches', batchId);
  const updatePayload = {
    name,
    category: input.category,
    days: sanitizeDays(input.days),
    startTime: sanitizeText(input.startTime || '06:00', 16),
    endTime: sanitizeText(input.endTime || '07:00', 16),
    court: sanitizeText(input.court, 60),
    coachName: sanitizeText(input.coachName, 120),
    capacity: clampInt(input.capacity, 1, 200),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  const studentsNeedingCategorySync = (enrolledStudentsToSync ?? []).filter(
    (student) => student.batchId === batchId && student.category !== input.category,
  );

  if (studentsNeedingCategorySync.length > 0) {
    const wb = writeBatch(db);
    wb.update(batchRef, updatePayload);
    for (const student of studentsNeedingCategorySync) {
      wb.update(doc(db, 'students', student.id), {
        category: input.category,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `batches/${batchId}`);
    }
    return;
  }

  try {
    await updateDoc(batchRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `batches/${batchId}`);
  }
}

export async function deleteBatch(batchId: string): Promise<void> {
  if (!UID_PATTERN.test(batchId)) {
    throw new Error('Invalid batch identifier.');
  }
  try {
    await deleteDoc(doc(db, 'batches', batchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `batches/${batchId}`);
  }
}

// -----------------------------------------------------------------------------
// Students
// -----------------------------------------------------------------------------

export interface StudentInput {
  fullName: string;
  category: BatchCategory;
  batchId: string;
  guardianName: string;
  phone: string;
  joinDate: string;
  active: boolean;
  notes: string;
}

export async function createStudent(input: StudentInput, actorUid: string): Promise<string> {
  if (!UID_PATTERN.test(actorUid)) {
    throw new Error('Invalid signed-in user identifier.');
  }
  const fullName = sanitizeText(input.fullName, 120);
  if (!fullName) {
    throw new Error('Student name is required.');
  }
  if (!UID_PATTERN.test(input.batchId)) {
    throw new Error('Please assign the student to a valid batch.');
  }
  if (!DATE_PATTERN.test(input.joinDate)) {
    throw new Error('Join date must use YYYY-MM-DD format.');
  }

  const studentRef = doc(collection(db, 'students'));
  const studentId = studentRef.id;

  const payload = {
    id: studentId,
    fullName,
    category: input.category,
    batchId: input.batchId,
    guardianName: sanitizeText(input.guardianName, 120),
    phone: sanitizeText(input.phone, 30),
    joinDate: input.joinDate,
    active: Boolean(input.active),
    notes: sanitizeText(input.notes, 500),
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(studentRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
  }

  return studentId;
}

export async function updateStudent(studentId: string, input: StudentInput): Promise<void> {
  if (!UID_PATTERN.test(studentId)) {
    throw new Error('Invalid student identifier.');
  }
  const fullName = sanitizeText(input.fullName, 120);
  if (!fullName) {
    throw new Error('Student name is required.');
  }
  if (!UID_PATTERN.test(input.batchId)) {
    throw new Error('Please assign the student to a valid batch.');
  }
  if (!DATE_PATTERN.test(input.joinDate)) {
    throw new Error('Join date must use YYYY-MM-DD format.');
  }

  try {
    await updateDoc(doc(db, 'students', studentId), {
      fullName,
      category: input.category,
      batchId: input.batchId,
      guardianName: sanitizeText(input.guardianName, 120),
      phone: sanitizeText(input.phone, 30),
      joinDate: input.joinDate,
      active: Boolean(input.active),
      notes: sanitizeText(input.notes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
  }
}

export async function deleteStudent(studentId: string): Promise<void> {
  if (!UID_PATTERN.test(studentId)) {
    throw new Error('Invalid student identifier.');
  }
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
  }
}

// -----------------------------------------------------------------------------
// Attendance Sessions
// -----------------------------------------------------------------------------

export interface SaveAttendanceInput {
  batch: Batch;
  date: string; // YYYY-MM-DD
  records: Record<string, AttendanceRecordEntry>;
  note: string;
  actorUid: string;
  actorName: string;
}

export async function saveAttendanceSession(input: SaveAttendanceInput): Promise<string> {
  if (!UID_PATTERN.test(input.batch.id) || !UID_PATTERN.test(input.actorUid)) {
    throw new Error('Invalid batch or user identifier.');
  }
  if (!DATE_PATTERN.test(input.date)) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }

  const sessionId = `${input.batch.id}_${input.date}`;
  const sessionRef = doc(db, 'attendance', sessionId);

  const sanitizedRecords: Record<string, AttendanceRecordEntry> = {};
  let presentCount = 0;
  let absentCount = 0;
  let makeupCount = 0;

  for (const [studentId, entry] of Object.entries(input.records)) {
    if (!UID_PATTERN.test(studentId)) {
      continue;
    }
    const status =
      entry.status === 'present' || entry.status === 'absent' || entry.status === 'makeup'
        ? entry.status
        : 'present';
    sanitizedRecords[studentId] = {
      status,
      studentName: sanitizeText(entry.studentName || 'Student', 120),
    };
    if (status === 'present') presentCount += 1;
    else if (status === 'absent') absentCount += 1;
    else makeupCount += 1;
  }

  const totalCount = presentCount + absentCount + makeupCount;
  const markedByName = sanitizeText(input.actorName || 'LSA Staff', 120);
  const note = sanitizeText(input.note, 500);

  let existingSnap;
  try {
    existingSnap = await getDoc(sessionRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `attendance/${sessionId}`);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(sessionRef, {
        batchName: sanitizeText(input.batch.name, 100),
        category: input.batch.category,
        records: sanitizedRecords,
        presentCount,
        absentCount,
        makeupCount,
        totalCount,
        note,
        markedByUid: input.actorUid,
        markedByName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendance/${sessionId}`);
    }
  } else {
    try {
      await setDoc(sessionRef, {
        id: sessionId,
        batchId: input.batch.id,
        batchName: sanitizeText(input.batch.name, 100),
        category: input.batch.category,
        date: input.date,
        records: sanitizedRecords,
        presentCount,
        absentCount,
        makeupCount,
        totalCount,
        note,
        markedByUid: input.actorUid,
        markedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `attendance/${sessionId}`);
    }
  }

  return sessionId;
}

// -----------------------------------------------------------------------------
// Fee Settings & Fee Records (Admin Only)
// -----------------------------------------------------------------------------

export interface SaveFeeSettingsInput {
  kidsFee: number;
  adultsFee: number;
  eliteFee: number;
  currency: CurrencyCode;
  actorUid: string;
}

export async function saveFeeSettings(input: SaveFeeSettingsInput): Promise<void> {
  if (!UID_PATTERN.test(input.actorUid)) {
    throw new Error('Invalid administrator identifier.');
  }

  const settingsRef = doc(db, 'feeSettings', 'default');
  let existingSnap;
  try {
    existingSnap = await getDoc(settingsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'feeSettings/default');
  }

  const payload = {
    kidsFee: clampFee(input.kidsFee),
    adultsFee: clampFee(input.adultsFee),
    eliteFee: clampFee(input.eliteFee),
    currency: input.currency,
    updatedByUid: input.actorUid,
    updatedAt: serverTimestamp(),
  };

  if (existingSnap.exists()) {
    try {
      await updateDoc(settingsRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'feeSettings/default');
    }
  } else {
    try {
      await setDoc(settingsRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'feeSettings/default');
    }
  }
}

export interface UpsertFeeRecordInput {
  month: string; // YYYY-MM
  student: Student;
  amount: number;
  status: 'paid' | 'pending';
  paymentMethod: PaymentMethod;
  paidAt: string; // YYYY-MM-DD or ''
  note: string;
  actorUid: string;
}

export async function upsertFeeRecord(input: UpsertFeeRecordInput): Promise<string> {
  if (!MONTH_PATTERN.test(input.month)) {
    throw new Error('Month must use YYYY-MM format.');
  }
  if (!UID_PATTERN.test(input.student.id) || !UID_PATTERN.test(input.actorUid)) {
    throw new Error('Invalid student or administrator identifier.');
  }
  const cleanPaidAt = input.status === 'paid' && DATE_PATTERN.test(input.paidAt) ? input.paidAt : '';
  const cleanMethod: PaymentMethod = input.status === 'paid' ? input.paymentMethod : '';

  const recordId = `${input.month}_${input.student.id}`;
  const recordRef = doc(db, 'feeRecords', recordId);

  let existingSnap;
  try {
    existingSnap = await getDoc(recordRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `feeRecords/${recordId}`);
  }

  const commonFields = {
    studentName: sanitizeText(input.student.fullName, 120),
    batchId: input.student.batchId,
    category: input.student.category,
    amount: clampFee(input.amount),
    status: input.status,
    paymentMethod: cleanMethod,
    paidAt: cleanPaidAt,
    note: sanitizeText(input.note, 300),
    updatedByUid: input.actorUid,
    updatedAt: serverTimestamp(),
  };

  if (existingSnap.exists()) {
    try {
      await updateDoc(recordRef, commonFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `feeRecords/${recordId}`);
    }
  } else {
    try {
      await setDoc(recordRef, {
        id: recordId,
        month: input.month,
        studentId: input.student.id,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `feeRecords/${recordId}`);
    }
  }

  return recordId;
}
