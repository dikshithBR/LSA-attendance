import { useEffect, useState } from 'react';

interface UserAvatarProps {
  name: string;
  email?: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string, email?: string): string {
  const source = name.trim() || email?.split('@')[0]?.trim() || 'L';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function UserAvatar({ name, email, photoURL, size = 'md' }: UserAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [photoURL]);

  const sizeClass = SIZE_CLASSES[size];
  const initials = getInitials(name, email);

  if (photoURL && !imageFailed) {
    return (
      <img
        src={photoURL}
        alt={`${name} profile photo`}
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      className={`${sizeClass} rounded-full bg-court-50 text-court-900 border border-emerald-900/15 font-semibold flex items-center justify-center shrink-0 select-none`}
    >
      {initials}
    </div>
  );
}
