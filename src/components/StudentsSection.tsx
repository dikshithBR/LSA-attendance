import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useAcademyData } from '../context/AcademyDataContext';
import { useAuth } from '../context/AuthContext';
import {
  createStudent,
  deleteStudent,
  updateStudent,
  type StudentInput,
} from '../lib/academyService';
import {
  CATEGORY_LABELS,
  formatIsoDateDisplay,
  getTodayIsoDate,
  type BatchCategory,
  type Student,
} from '../lib/academyTypes';
import { parseFirestoreErrorMessage } from '../lib/firestoreError';

type CategoryFilter = 'all' | BatchCategory;
type StatusFilter = 'active' | 'inactive' | 'all';

interface StudentsSectionProps {
  onNavigateToBatches: () => void;
}

interface StudentFormState {
  fullName: string;
  batchId: string;
  guardianName: string;
  phone: string;
  joinDate: string;
  active: boolean;
  notes: string;
}

export function StudentsSection({ onNavigateToBatches }: StudentsSectionProps) {
  const { firebaseUser } = useAuth();
  const { batches, students, studentsLoading } = useAcademyData();

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>({
    fullName: '',
    batchId: '',
    guardianName: '',
    phone: '',
    joinDate: getTodayIsoDate(),
    active: true,
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);
  const activeBatches = useMemo(() => batches.filter((b) => b.active), [batches]);

  const counts = useMemo(() => {
    const active = students.filter((s) => s.active);
    return {
      total: active.length,
      kids: active.filter((s) => s.category === 'kids').length,
      adults: active.filter((s) => s.category === 'adults').length,
      elite: active.filter((s) => s.category === 'elite').length,
    };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((student) => {
      if (statusFilter === 'active' && !student.active) return false;
      if (statusFilter === 'inactive' && student.active) return false;
      if (categoryFilter !== 'all' && student.category !== categoryFilter) return false;
      if (batchFilter !== 'all' && student.batchId !== batchFilter) return false;
      if (!q) return true;
      return (
        student.fullName.toLowerCase().includes(q) ||
        student.guardianName.toLowerCase().includes(q) ||
        student.phone.toLowerCase().includes(q)
      );
    });
  }, [students, statusFilter, categoryFilter, batchFilter, searchQuery]);

  const openAddModal = () => {
    const defaultBatch =
      (batchFilter !== 'all' ? batchMap.get(batchFilter) : null) ||
      (categoryFilter !== 'all'
        ? activeBatches.find((b) => b.category === categoryFilter)
        : null) ||
      activeBatches[0] ||
      batches[0];

    setEditingStudent(null);
    setForm({
      fullName: '',
      batchId: defaultBatch?.id ?? '',
      guardianName: '',
      phone: '',
      joinDate: getTodayIsoDate(),
      active: true,
      notes: '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setForm({
      fullName: student.fullName,
      batchId: student.batchId,
      guardianName: student.guardianName,
      phone: student.phone,
      joinDate: student.joinDate || getTodayIsoDate(),
      active: student.active,
      notes: student.notes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!firebaseUser) {
      return;
    }

    const selectedBatch = batchMap.get(form.batchId);
    if (!selectedBatch) {
      setFormError('Please select a valid batch.');
      return;
    }
    if (!form.fullName.trim()) {
      setFormError('Please enter the student name.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setNotice(null);

    const payload: StudentInput = {
      fullName: form.fullName,
      category: selectedBatch.category,
      batchId: selectedBatch.id,
      guardianName: form.guardianName,
      phone: form.phone,
      joinDate: form.joinDate,
      active: form.active,
      notes: form.notes,
    };

    try {
      if (editingStudent) {
        await updateStudent(editingStudent.id, payload);
        setNotice({ type: 'success', message: `Updated ${payload.fullName.trim()}.` });
      } else {
        await createStudent(payload, firebaseUser.uid);
        setNotice({
          type: 'success',
          message: `Enrolled ${payload.fullName.trim()} in ${selectedBatch.name}.`,
        });
      }
      setModalOpen(false);
    } catch (error) {
      setFormError(parseFirestoreErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (student: Student) => {
    setDeletingId(student.id);
    setNotice(null);
    try {
      await deleteStudent(student.id);
      setNotice({ type: 'success', message: `Removed ${student.fullName} from roster.` });
    } catch (error) {
      setNotice({ type: 'error', message: parseFirestoreErrorMessage(error) });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Students</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 tabular-nums">
            <span>{counts.total} active</span>
            <span aria-hidden="true">·</span>
            <span>Kids: {counts.kids}</span>
            <span aria-hidden="true">·</span>
            <span>Adults: {counts.adults}</span>
            <span aria-hidden="true">·</span>
            <span>Elite: {counts.elite}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={batches.length === 0 ? onNavigateToBatches : openAddModal}
          className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{batches.length === 0 ? 'Create Batch First' : 'Add Student'}</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter students by category"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'kids', label: 'Kids' },
                { key: 'adults', label: 'Adults' },
                { key: 'elite', label: 'Elite' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setCategoryFilter(item.key);
                  setBatchFilter('all');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === item.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="h-10 px-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 focus:border-court-800 focus:outline-none"
          >
            <option value="all">All Batches</option>
            {batches
              .filter((b) => categoryFilter === 'all' || b.category === categoryFilter)
              .map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name} ({CATEGORY_LABELS[batch.category]})
                </option>
              ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-10 px-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 focus:border-court-800 focus:outline-none"
          >
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="all">All Statuses</option>
          </select>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, guardian, phone"
            aria-label="Search students"
            className="w-full sm:w-64 h-10 pl-9 pr-8 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-court-800 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'error' ? (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-court-800 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium opacity-75 hover:opacity-100 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                  Student
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Category
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Assigned Batch
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Contact Phone
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Joined
                </th>
                <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {studentsLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-4">
                      <div className="h-4 w-36 bg-slate-200 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-32 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-28 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-20 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="h-8 w-16 bg-slate-100 rounded ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-6 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      {batches.length === 0
                        ? 'Create a batch before adding students'
                        : students.length === 0
                          ? 'No students enrolled yet'
                          : 'No students match your filter'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {batches.length === 0
                        ? 'Students are assigned to a Kids, Adults, or Elite batch upon enrollment.'
                        : students.length === 0
                          ? 'Add your academy students to track daily attendance and monthly fees.'
                          : 'Try clearing search terms or switching category filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={batches.length === 0 ? onNavigateToBatches : openAddModal}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{batches.length === 0 ? 'Go to Batches' : 'Add First Student'}</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const batch = batchMap.get(student.batchId);
                  const isDeleting = deletingId === student.id;

                  return (
                    <tr
                      key={student.id}
                      className={`hover:bg-slate-50/70 transition-colors ${!student.active ? 'opacity-65' : ''}`}
                    >
                      <td className="py-3.5 pl-6 pr-4">
                        <p className="font-medium text-slate-900">{student.fullName}</p>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 mt-0.5">
                          {student.guardianName && <span>Guardian: {student.guardianName}</span>}
                          {!student.active && <span>Inactive</span>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-sm font-medium ${
                            student.category === 'elite'
                              ? 'text-court-800'
                              : student.category === 'adults'
                                ? 'text-slate-800'
                                : 'text-sky-800'
                          }`}
                        >
                          {CATEGORY_LABELS[student.category]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {batch?.name ?? 'Unknown batch'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {student.phone || '—'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatIsoDateDisplay(student.joinDate)}
                      </td>

                      <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(student)}
                            aria-label={`Edit ${student.fullName}`}
                            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(student)}
                            disabled={isDeleting}
                            aria-label={`Delete ${student.fullName}`}
                            className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="student-modal-title" className="text-base font-semibold text-slate-900">
                {editingStudent ? 'Edit Student' : 'Add Student'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="student-name" className="block text-xs font-medium text-slate-700">
                  Student Full Name
                </label>
                <input
                  id="student-name"
                  type="text"
                  required
                  maxLength={120}
                  value={form.fullName}
                  onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="e.g. Aarav Nair"
                  className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="student-batch" className="block text-xs font-medium text-slate-700">
                  Assigned Batch (Category sets automatically)
                </label>
                <select
                  id="student-batch"
                  required
                  value={form.batchId}
                  onChange={(e) => setForm((prev) => ({ ...prev, batchId: e.target.value }))}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:border-court-800 focus:outline-none"
                >
                  <option value="" disabled>
                    Select a batch
                  </option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {CATEGORY_LABELS[batch.category]} — {batch.name}
                      {!batch.active ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="student-guardian"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Guardian / Parent Name (optional)
                  </label>
                  <input
                    id="student-guardian"
                    type="text"
                    maxLength={120}
                    value={form.guardianName}
                    onChange={(e) => setForm((prev) => ({ ...prev, guardianName: e.target.value }))}
                    placeholder="Useful for Kids batches"
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="student-phone" className="block text-xs font-medium text-slate-700">
                    WhatsApp / Phone Number
                  </label>
                  <input
                    id="student-phone"
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label htmlFor="student-join" className="block text-xs font-medium text-slate-700">
                    Join Date
                  </label>
                  <input
                    id="student-join"
                    type="date"
                    required
                    value={form.joinDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, joinDate: e.target.value }))}
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>

                {editingStudent && (
                  <label className="inline-flex items-center gap-2 h-10 text-sm text-slate-700 select-none cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                      className="rounded border-slate-300 text-court-800 focus:ring-court-800"
                    />
                    <span>Active student</span>
                  </label>
                )}
              </div>

              <div>
                <label htmlFor="student-notes" className="block text-xs font-medium text-slate-700">
                  Notes (optional)
                </label>
                <textarea
                  id="student-notes"
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Skill level, dominant hand, or billing note"
                  className="mt-1.5 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{editingStudent ? 'Save Changes' : 'Add Student'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
