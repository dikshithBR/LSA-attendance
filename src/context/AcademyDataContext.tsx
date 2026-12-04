import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { db } from '../firebase';
import {
  type AttendanceRecordEntry,
  type AttendanceSession,
  type Batch,
  type BatchCategory,
  type CurrencyCode,
  DEFAULT_FEE_SETTINGS,
  type FeeRecord,
  type FeeSettings,
  type PaymentMethod,
  type Student,
  type WeekDay,
} from '../lib/academyTypes';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { useAuth } from './AuthContext';

interface AcademyDataContextValue {
  batches: Batch[];
  students: Student[];
  attendanceSessions: AttendanceSession[];
  feeSettings: FeeSettings;
  feeRecords: FeeRecord[];
  batchesLoading: boolean;
  studentsLoading: boolean;
  attendanceLoading: boolean;
  feesLoading: boolean;
}

const DEFAULT_SETTINGS_STATE: FeeSettings = {
  ...DEFAULT_FEE_SETTINGS,
  updatedByUid: '',
  updatedAt: null,
};

const AcademyDataContext = createContext<AcademyDataContextValue | null>(null);

export function AcademyDataProvider({ children }: { children: ReactNode }) {
  const { authReady, firebaseUser, profileLoading, isAdmin, isStaff } = useAuth();

  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [feeSettings, setFeeSettings] = useState<FeeSettings>(DEFAULT_SETTINGS_STATE);
  const [feeRecords, setFeeRecords] = useState<FeeRecord[]>([]);

  const [batchesLoading, setBatchesLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [feesLoading, setFeesLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Operational collections: Admins & Coaches
  useEffect(() => {
    if (!authReady || profileLoading || !firebaseUser || !isStaff) {
      setBatches([]);
      setStudents([]);
      setAttendanceSessions([]);
      setBatchesLoading(false);
      setStudentsLoading(false);
      setAttendanceLoading(false);
      return;
    }

    setBatchesLoading(true);
    setStudentsLoading(true);
    setAttendanceLoading(true);

    const unsubBatches = onSnapshot(
      query(collection(db, 'batches'), orderBy('createdAt', 'desc')),
      (snapshot) => {
        const list: Batch[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            name: String(d.name ?? ''),
            category: (d.category as BatchCategory) ?? 'kids',
            days: Array.isArray(d.days) ? (d.days as WeekDay[]) : ['Mon', 'Wed', 'Fri'],
            startTime: String(d.startTime ?? '06:00'),
            endTime: String(d.endTime ?? '07:00'),
            court: String(d.court ?? ''),
            coachName: String(d.coachName ?? ''),
            capacity: Number(d.capacity ?? 12),
            active: Boolean(d.active ?? true),
            createdByUid: String(d.createdByUid ?? ''),
            createdAt: (d.createdAt as Timestamp | null) ?? null,
            updatedAt: (d.updatedAt as Timestamp | null) ?? null,
          };
        });
        setBatches(list);
        setBatchesLoading(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'batches');
        } catch (err) {
          setFatalError(err as Error);
        }
      },
    );

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), orderBy('fullName', 'asc')),
      (snapshot) => {
        const list: Student[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            fullName: String(d.fullName ?? ''),
            category: (d.category as BatchCategory) ?? 'kids',
            batchId: String(d.batchId ?? ''),
            guardianName: String(d.guardianName ?? ''),
            phone: String(d.phone ?? ''),
            joinDate: String(d.joinDate ?? ''),
            active: Boolean(d.active ?? true),
            notes: String(d.notes ?? ''),
            createdByUid: String(d.createdByUid ?? ''),
            createdAt: (d.createdAt as Timestamp | null) ?? null,
            updatedAt: (d.updatedAt as Timestamp | null) ?? null,
          };
        });
        setStudents(list);
        setStudentsLoading(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'students');
        } catch (err) {
          setFatalError(err as Error);
        }
      },
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, 'attendance'), orderBy('date', 'desc')),
      (snapshot) => {
        const list: AttendanceSession[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            batchId: String(d.batchId ?? ''),
            batchName: String(d.batchName ?? ''),
            category: (d.category as BatchCategory) ?? 'kids',
            date: String(d.date ?? ''),
            records: (d.records as Record<string, AttendanceRecordEntry>) ?? {},
            presentCount: Number(d.presentCount ?? 0),
            absentCount: Number(d.absentCount ?? 0),
            makeupCount: Number(d.makeupCount ?? 0),
            totalCount: Number(d.totalCount ?? 0),
            note: String(d.note ?? ''),
            markedByUid: String(d.markedByUid ?? ''),
            markedByName: String(d.markedByName ?? ''),
            createdAt: (d.createdAt as Timestamp | null) ?? null,
            updatedAt: (d.updatedAt as Timestamp | null) ?? null,
          };
        });
        setAttendanceSessions(list);
        setAttendanceLoading(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'attendance');
        } catch (err) {
          setFatalError(err as Error);
        }
      },
    );

    return () => {
      unsubBatches();
      unsubStudents();
      unsubAttendance();
    };
  }, [authReady, profileLoading, firebaseUser, isStaff]);

  // Fee collections: Strictly Admins ONLY (never attached for Coaches or Members)
  useEffect(() => {
    if (!authReady || profileLoading || !firebaseUser || !isAdmin) {
      setFeeSettings(DEFAULT_SETTINGS_STATE);
      setFeeRecords([]);
      setFeesLoading(false);
      return;
    }

    setFeesLoading(true);
    let settingsLoaded = false;
    let recordsLoaded = false;
    const syncLoading = () => {
      if (settingsLoaded && recordsLoaded) {
        setFeesLoading(false);
      }
    };

    const unsubFeeSettings = onSnapshot(
      doc(db, 'feeSettings', 'default'),
      (snapshot) => {
        if (snapshot.exists()) {
          const d = snapshot.data();
          setFeeSettings({
            kidsFee: Number(d.kidsFee ?? DEFAULT_FEE_SETTINGS.kidsFee),
            adultsFee: Number(d.adultsFee ?? DEFAULT_FEE_SETTINGS.adultsFee),
            eliteFee: Number(d.eliteFee ?? DEFAULT_FEE_SETTINGS.eliteFee),
            currency: (d.currency as CurrencyCode) ?? DEFAULT_FEE_SETTINGS.currency,
            updatedByUid: String(d.updatedByUid ?? ''),
            updatedAt: (d.updatedAt as Timestamp | null) ?? null,
          });
        } else {
          setFeeSettings(DEFAULT_SETTINGS_STATE);
        }
        settingsLoaded = true;
        syncLoading();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'feeSettings/default');
        } catch (err) {
          setFatalError(err as Error);
        }
      },
    );

    const unsubFeeRecords = onSnapshot(
      query(collection(db, 'feeRecords'), orderBy('month', 'desc')),
      (snapshot) => {
        const list: FeeRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            month: String(d.month ?? ''),
            studentId: String(d.studentId ?? ''),
            studentName: String(d.studentName ?? ''),
            batchId: String(d.batchId ?? ''),
            category: (d.category as BatchCategory) ?? 'kids',
            amount: Number(d.amount ?? 0),
            status: d.status === 'paid' ? 'paid' : 'pending',
            paymentMethod: (d.paymentMethod as PaymentMethod) ?? '',
            paidAt: String(d.paidAt ?? ''),
            note: String(d.note ?? ''),
            updatedByUid: String(d.updatedByUid ?? ''),
            createdAt: (d.createdAt as Timestamp | null) ?? null,
            updatedAt: (d.updatedAt as Timestamp | null) ?? null,
          };
        });
        setFeeRecords(list);
        recordsLoaded = true;
        syncLoading();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'feeRecords');
        } catch (err) {
          setFatalError(err as Error);
        }
      },
    );

    return () => {
      unsubFeeSettings();
      unsubFeeRecords();
    };
  }, [authReady, profileLoading, firebaseUser, isAdmin]);

  if (fatalError) {
    throw fatalError;
  }

  return (
    <AcademyDataContext.Provider
      value={{
        batches,
        students,
        attendanceSessions,
        feeSettings,
        feeRecords,
        batchesLoading,
        studentsLoading,
        attendanceLoading,
        feesLoading,
      }}
    >
      {children}
    </AcademyDataContext.Provider>
  );
}

export function useAcademyData(): AcademyDataContextValue {
  const ctx = useContext(AcademyDataContext);
  if (!ctx) {
    throw new Error('useAcademyData must be used inside AcademyDataProvider.');
  }
  return ctx;
}
