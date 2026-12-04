import {
  AlertCircle,
  CalendarCheck2,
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
  createBatch,
  deleteBatch,
  updateBatch,
  type BatchInput,
} from '../lib/academyService';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatTime12h,
  WEEK_DAYS,
  type Batch,
  type BatchCategory,
  type WeekDay,
} from '../lib/academyTypes';
import { parseFirestoreErrorMessage } from '../lib/firestoreError';

type CategoryFilter = 'all' | BatchCategory;

interface BatchesSectionProps {
  onMarkAttendanceForBatch: (batchId: string) => void;
}

interface BatchFormState {
  name: string;
  category: BatchCategory;
  days: WeekDay[];
  startTime: string;
  endTime: string;
  court: string;
  coachName: string;
  capacity: string;
  active: boolean;
}

const INITIAL_FORM: BatchFormState = {
  name: '',
  category: 'kids',
  days: ['Mon', 'Wed', 'Fri'],
  startTime: '16:30',
  endTime: '17:30',
  court: 'Court 1',
  coachName: '',
  capacity: '12',
  active: true,
};

export function BatchesSection({ onMarkAttendanceForBatch }: BatchesSectionProps) {
  const { firebaseUser, userProfile } = useAuth();
  const { batches, students, batchesLoading } = useAcademyData();

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [form, setForm] = useState<BatchFormState>(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const enrolledCountByBatch = useMemo(() => {
    const map = new Map<string, number>();
    for (const student of students) {
      if (student.active) {
        map.set(student.batchId, (map.get(student.batchId) ?? 0) + 1);
      }
    }
    return map;
  }, [students]);

  const totalStudentsByBatch = useMemo(() => {
    const map = new Map<string, number>();
    for (const student of students) {
      map.set(student.batchId, (map.get(student.batchId) ?? 0) + 1);
    }
    return map;
  }, [students]);

  const categoryCounts = useMemo(() => {
    const active = batches.filter((b) => b.active);
    return {
      kids: active.filter((b) => b.category === 'kids').length,
      adults: active.filter((b) => b.category === 'adults').length,
      elite: active.filter((b) => b.category === 'elite').length,
    };
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batches.filter((batch) => {
      if (!showArchived && !batch.active) {
        return false;
      }
      if (categoryFilter !== 'all' && batch.category !== categoryFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        batch.name.toLowerCase().includes(q) ||
        batch.coachName.toLowerCase().includes(q) ||
        batch.court.toLowerCase().includes(q)
      );
    });
  }, [batches, categoryFilter, searchQuery, showArchived]);

  const openCreateModal = (defaultCategory?: BatchCategory) => {
    setEditingBatch(null);
    setForm({
      ...INITIAL_FORM,
      category: defaultCategory ?? (categoryFilter === 'all' ? 'kids' : categoryFilter),
      coachName: userProfile?.displayName ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (batch: Batch) => {
    setEditingBatch(batch);
    setForm({
      name: batch.name,
      category: batch.category,
      days: batch.days.length > 0 ? [...batch.days] : ['Mon', 'Wed', 'Fri'],
      startTime: batch.startTime,
      endTime: batch.endTime,
      court: batch.court,
      coachName: batch.coachName,
      capacity: String(batch.capacity),
      active: batch.active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const toggleDay = (day: WeekDay) => {
    setForm((prev) => {
      const exists = prev.days.includes(day);
      const nextDays = exists ? prev.days.filter((d) => d !== day) : [...prev.days, day];
      return { ...prev, days: nextDays };
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!firebaseUser) {
      return;
    }

    if (!form.name.trim()) {
      setFormError('Please enter a batch name.');
      return;
    }
    if (form.days.length === 0) {
      setFormError('Select at least one training day.');
      return;
    }

    const capacityNum = Number(form.capacity);
    if (!Number.isFinite(capacityNum) || capacityNum < 1 || capacityNum > 200) {
      setFormError('Capacity must be between 1 and 200.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setNotice(null);

    const payload: BatchInput = {
      name: form.name,
      category: form.category,
      days: form.days,
      startTime: form.startTime,
      endTime: form.endTime,
      court: form.court,
      coachName: form.coachName,
      capacity: capacityNum,
      active: form.active,
    };

    try {
      if (editingBatch) {
        await updateBatch(editingBatch.id, payload, students);
        setNotice({ type: 'success', message: `Updated batch "${payload.name.trim()}".` });
      } else {
        await createBatch(payload, firebaseUser.uid);
        setNotice({ type: 'success', message: `Created ${CATEGORY_LABELS[payload.category]} batch "${payload.name.trim()}".` });
      }
      setModalOpen(false);
    } catch (error) {
      setFormError(parseFirestoreErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (batch: Batch) => {
    const totalLinked = totalStudentsByBatch.get(batch.id) ?? 0;
    if (totalLinked > 0) {
      setNotice({
        type: 'error',
        message: `Cannot delete "${batch.name}" while ${totalLinked} student${totalLinked === 1 ? ' is' : 's are'} assigned to it. Reassign students or archive the batch instead.`,
      });
      return;
    }

    setDeletingId(batch.id);
    setNotice(null);
    try {
      await deleteBatch(batch.id);
      setNotice({ type: 'success', message: `Deleted batch "${batch.name}".` });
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
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Batches</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 tabular-nums">
            <span>Kids: {categoryCounts.kids}</span>
            <span aria-hidden="true">·</span>
            <span>Adults: {categoryCounts.adults}</span>
            <span aria-hidden="true">·</span>
            <span>Elite: {categoryCounts.elite}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Create Batch</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter batches by category"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80 self-start"
        >
          {(
            [
              { key: 'all', label: 'All Batches' },
              { key: 'kids', label: 'Kids' },
              { key: 'adults', label: 'Adults' },
              { key: 'elite', label: 'Elite' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setCategoryFilter(item.key)}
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial">
            <Search
              className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search batch, coach, court"
              aria-label="Search batches"
              className="w-full sm:w-60 h-10 pl-9 pr-8 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-court-800 focus:outline-none"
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

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-court-800 focus:ring-court-800"
            />
            <span>Show archived</span>
          </label>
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

      {/* Batches Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                  Batch
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Category
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Schedule
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Coach &amp; Court
                </th>
                <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  Enrolled
                </th>
                <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {batchesLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-4">
                      <div className="h-4 w-40 bg-slate-200 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-36 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-28 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="h-4 w-12 bg-slate-100 rounded ml-auto" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="h-8 w-36 bg-slate-100 rounded ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-6 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      {batches.length === 0 ? 'No batches created yet' : 'No matching batches found'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {batches.length === 0
                        ? 'Create your first Kids, Adults, or Elite batch to start enrolling students.'
                        : 'Adjust your category filter or search terms to see more batches.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateModal()}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Create Batch</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => {
                  const enrolled = enrolledCountByBatch.get(batch.id) ?? 0;
                  const isDeleting = deletingId === batch.id;

                  return (
                    <tr
                      key={batch.id}
                      className={`hover:bg-slate-50/70 transition-colors ${!batch.active ? 'opacity-65' : ''}`}
                    >
                      <td className="py-3.5 pl-6 pr-4">
                        <p className="font-medium text-slate-900">{batch.name}</p>
                        {!batch.active && (
                          <p className="text-xs text-slate-500 mt-0.5">Archived</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-sm font-medium ${
                            batch.category === 'elite'
                              ? 'text-court-800'
                              : batch.category === 'adults'
                                ? 'text-slate-800'
                                : 'text-sky-800'
                          }`}
                        >
                          {CATEGORY_LABELS[batch.category]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs text-slate-700">{batch.days.join(', ')}</p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                          {formatTime12h(batch.startTime)} – {formatTime12h(batch.endTime)}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-sm text-slate-800">{batch.coachName || 'Unassigned'}</p>
                        <p className="text-xs text-slate-500">{batch.court || 'Court TBD'}</p>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {enrolled} / {batch.capacity}
                      </td>

                      <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {batch.active && (
                            <button
                              type="button"
                              onClick={() => onMarkAttendanceForBatch(batch.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-court-800 bg-court-50 hover:bg-emerald-100/70 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Attendance</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(batch)}
                            aria-label={`Edit ${batch.name}`}
                            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(batch)}
                            disabled={isDeleting}
                            aria-label={`Delete ${batch.name}`}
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

      {/* Create / Edit Batch Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="batch-modal-title" className="text-base font-semibold text-slate-900">
                {editingBatch ? 'Edit Batch' : 'Create New Batch'}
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

            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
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
                <label htmlFor="batch-name" className="block text-xs font-medium text-slate-700">
                  Batch Name
                </label>
                <input
                  id="batch-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Kids Foundation — Evening"
                  className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">Category</span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {CATEGORY_ORDER.map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, category }))}
                      className={`h-10 rounded-lg text-sm font-medium border transition-colors ${
                        form.category === category
                          ? 'bg-court-800 text-white border-court-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {CATEGORY_LABELS[category]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">Training Days</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const selected = form.days.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="batch-start" className="block text-xs font-medium text-slate-700">
                    Start Time
                  </label>
                  <input
                    id="batch-start"
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm((prev) => ({ ...prev, startTime: e.target.value }))}
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="batch-end" className="block text-xs font-medium text-slate-700">
                    End Time
                  </label>
                  <input
                    id="batch-end"
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm((prev) => ({ ...prev, endTime: e.target.value }))}
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="batch-coach" className="block text-xs font-medium text-slate-700">
                    Lead Coach
                  </label>
                  <input
                    id="batch-coach"
                    type="text"
                    maxLength={120}
                    value={form.coachName}
                    onChange={(e) => setForm((prev) => ({ ...prev, coachName: e.target.value }))}
                    placeholder="Coach name"
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="batch-court" className="block text-xs font-medium text-slate-700">
                    Court
                  </label>
                  <input
                    id="batch-court"
                    type="text"
                    maxLength={60}
                    value={form.court}
                    onChange={(e) => setForm((prev) => ({ ...prev, court: e.target.value }))}
                    placeholder="e.g. Court 1 & 2"
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label
                    htmlFor="batch-capacity"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Max Capacity
                  </label>
                  <input
                    id="batch-capacity"
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={form.capacity}
                    onChange={(e) => setForm((prev) => ({ ...prev, capacity: e.target.value }))}
                    className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 tabular-nums focus:border-court-800 focus:outline-none"
                  />
                </div>

                {editingBatch && (
                  <label className="inline-flex items-center gap-2 h-10 text-sm text-slate-700 select-none cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                      className="rounded border-slate-300 text-court-800 focus:ring-court-800"
                    />
                    <span>Batch active</span>
                  </label>
                )}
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
                  <span>{editingBatch ? 'Save Changes' : 'Create Batch'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
