'use client';

import { Eye } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

/** Shown to view-only demo accounts (role `demo`), whose saves the API refuses. */
export function DemoBanner() {
  const { user } = useAuth();
  if (!user?.roles.includes('demo')) return null;
  return (
    <div role="note" className="flex items-center justify-center gap-2 bg-marigold px-4 py-2 text-center text-sm font-semibold text-paper-ink">
      <Eye size={16} className="shrink-0" />
      You&apos;re exploring a view-only demo account. Look around freely; saving, deleting and uploading are turned off.
    </div>
  );
}
