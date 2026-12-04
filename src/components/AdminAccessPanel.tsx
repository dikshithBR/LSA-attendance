import {
  collection,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../firebase';
import {
  handleFirestoreError,
  OperationType,
  parseFirestoreErrorMessage,
} from '../lib/firestoreError';
import {
  assignUserRole,
  type AssignableRole,
  formatRoleLabel,
  formatShortDate,
  formatTimestamp,
  isPrimaryAdminEmail,
  type UserProfile,
  type UserRole,
} from '../lib/userService';
import { UserAvatar } from './UserAvatar';

type RoleFilter = 'all' | 'admins' | 'coaches' | 'members';

interface AdminAccessPanelProps {
  currentAdminUid: string;
}

interface ActionNotice {
  type: 'success' | 'error';
  message: string;
}

const ROLE_OPTIONS: { value: AssignableRole; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'coach', label: 'Coach' },
  { value: 'member', label: 'Member' },
];

export function AdminAccessPanel({ currentAdminUid }: AdminAccessPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionNotice | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  useEffect(() => {
    const usersQuery = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      usersQuery,
      (snapshot) => {
        const list: UserProfile[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            uid: String(data.uid ?? docSnap.id),
            email: String(data.email ?? ''),
            displayName: String(data.displayName ?? 'LSA Member'),
            photoURL: String(data.photoURL ?? ''),
            role: (data.role as UserRole) ?? 'member',
            createdAt: (data.createdAt as Timestamp | null) ?? null,
            lastLoginAt: (data.lastLoginAt as Timestamp | null) ?? null,
            updatedAt: (data.updatedAt as Timestamp | null) ?? null,
          };
        });

        const roleRank: Record<UserRole, number> = {
          primary_admin: 0,
          admin: 1,
          coach: 2,
          member: 3,
        };
        list.sort((a, b) => {
          const rankDiff = roleRank[a.role] - roleRank[b.role];
          if (rankDiff !== 0) {
            return rankDiff;
          }
          const aTime = a.createdAt?.toMillis() ?? 0;
          const bTime = b.createdAt?.toMillis() ?? 0;
          return bTime - aTime;
        });

        setUsers(list);
        setLoading(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'users');
        } catch (structuredErr) {
          setFatalError(structuredErr as Error);
        }
      },
    );

    return () => unsubscribe();
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  const counts = useMemo(() => {
    let admins = 0;
    let coaches = 0;
    let members = 0;
    for (const user of users) {
      if (user.role === 'primary_admin' || user.role === 'admin') {
        admins += 1;
      } else if (user.role === 'coach') {
        coaches += 1;
      } else {
        members += 1;
      }
    }
    return {
      total: users.length,
      admins,
      coaches,
      members,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter === 'admins' && user.role !== 'primary_admin' && user.role !== 'admin') {
        return false;
      }
      if (roleFilter === 'coaches' && user.role !== 'coach') {
        return false;
      }
      if (roleFilter === 'members' && user.role !== 'member') {
        return false;
      }
      if (!normalized) {
        return true;
      }
      return (
        user.displayName.toLowerCase().includes(normalized) ||
        user.email.toLowerCase().includes(normalized)
      );
    });
  }, [users, searchQuery, roleFilter]);

  const handleAssignRole = async (targetUser: UserProfile, nextRole: AssignableRole) => {
    if (targetUser.role === nextRole) {
      return;
    }
    setNotice(null);
    setPendingUserId(targetUser.uid);

    try {
      await assignUserRole(currentAdminUid, targetUser, nextRole);
      setNotice({
        type: 'success',
        message: `Updated ${targetUser.displayName} (${targetUser.email}) to ${formatRoleLabel(nextRole)}.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        message: parseFirestoreErrorMessage(error),
      });
    } finally {
      setPendingUserId(null);
    }
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || roleFilter !== 'all';

  return (
    <section aria-labelledby="admin-access-heading" className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2
            id="admin-access-heading"
            className="text-xl font-semibold tracking-tight text-slate-900"
          >
            Admin &amp; Coach Access
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Admins have full academy access including fees. Coaches manage batches, students, and
            attendance without fee access.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>{counts.total} registered</span>
            <span aria-hidden="true">·</span>
            <span>{counts.admins} admin{counts.admins === 1 ? '' : 's'}</span>
            <span aria-hidden="true">·</span>
            <span>{counts.coaches} coach{counts.coaches === 1 ? '' : 'es'}</span>
            <span aria-hidden="true">·</span>
            <span>{counts.members} member{counts.members === 1 ? '' : 's'}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name or email"
              aria-label="Search registered accounts"
              className="w-full sm:w-56 h-10 pl-9 pr-8 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-court-800 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter accounts by role"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'admins', label: 'Admins' },
                { key: 'coaches', label: 'Coaches' },
                { key: 'members', label: 'Members' },
              ] as const
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setRoleFilter(option.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roleFilter === option.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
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

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                  Account
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Current Role
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Last Sign-In
                </th>
                <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                  Joined
                </th>
                <th scope="col" className="py-3 pl-4 pr-6 text-right font-medium whitespace-nowrap">
                  Assign Role
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 pl-6 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-slate-200 shrink-0" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-32 bg-slate-200 rounded" />
                          <div className="h-3 w-44 bg-slate-100 rounded" />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-3.5 w-20 bg-slate-200 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-3.5 w-28 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-3.5 w-20 bg-slate-100 rounded" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="h-8 w-44 bg-slate-100 rounded-lg ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-6 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      {hasActiveFilters
                        ? 'No accounts match your current filter'
                        : 'No registered accounts found'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {hasActiveFilters
                        ? 'Try adjusting your search or clearing active role filters.'
                        : 'Accounts appear automatically once members sign in with Google.'}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setRoleFilter('all');
                        }}
                        className="mt-4 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((account) => {
                  const isPrimary =
                    account.role === 'primary_admin' ||
                    account.uid === currentAdminUid ||
                    isPrimaryAdminEmail(account.email);
                  const isUpdating = pendingUserId === account.uid;

                  return (
                    <tr
                      key={account.uid}
                      className="hover:bg-slate-50/70 transition-colors duration-150"
                    >
                      <td className="py-3.5 pl-6 pr-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <UserAvatar
                            name={account.displayName}
                            email={account.email}
                            photoURL={account.photoURL}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[240px]">
                              {account.displayName}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[260px]">
                              {account.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-sm ${
                            isPrimary
                              ? 'font-semibold text-court-800'
                              : account.role === 'admin'
                                ? 'font-medium text-emerald-800'
                                : account.role === 'coach'
                                  ? 'font-medium text-sky-800'
                                  : 'text-slate-600'
                          }`}
                        >
                          {formatRoleLabel(account.role)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                        {formatTimestamp(account.lastLoginAt)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-500 tabular-nums">
                        {formatShortDate(account.createdAt)}
                      </td>

                      <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                        {isPrimary ? (
                          <span className="text-xs text-slate-400">Primary account</span>
                        ) : isUpdating ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>Updating...</span>
                          </span>
                        ) : (
                          <div
                            role="group"
                            aria-label={`Assign role for ${account.displayName}`}
                            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                          >
                            {ROLE_OPTIONS.map((option) => {
                              const active = account.role === option.value;
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  disabled={pendingUserId !== null}
                                  onClick={() => void handleAssignRole(account, option.value)}
                                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                    active
                                      ? option.value === 'admin'
                                        ? 'bg-court-800 text-white'
                                        : option.value === 'coach'
                                          ? 'bg-slate-900 text-white'
                                          : 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && users.length <= 1 && (
          <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 text-xs text-slate-500">
            Other signed-in accounts will appear here automatically so you can assign Admin or Coach
            access.
          </div>
        )}
      </div>
    </section>
  );
}
