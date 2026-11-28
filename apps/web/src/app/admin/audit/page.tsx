'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FolderTree,
  KeyRound,
  MessageSquare,
  ScrollText,
  Shield,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Button, cn } from '@learnova/ui';
import { apiFetchWithMeta } from '@/lib/api';
import { Pager } from '@/components/admin/pager';
import { Protected } from '@/components/protected';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
  target: { label: string; slug?: string } | null;
}

/* ---------- How each kind of entry is described ---------- */

type Kind = { icon: LucideIcon; tone: string; label: string };
const KINDS: Record<string, Kind> = {
  user: { icon: UserRound, tone: 'bg-signal-soft text-signal dark:text-signal-bright', label: 'Users' },
  course: { icon: BookOpen, tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300', label: 'Courses' },
  payment: { icon: CreditCard, tone: 'bg-marigold-soft text-marigold-deep dark:bg-marigold/15 dark:text-marigold', label: 'Payments' },
  subscription: { icon: Sparkles, tone: 'bg-marigold-soft text-marigold-deep dark:bg-marigold/15 dark:text-marigold', label: 'Pro' },
  review: { icon: MessageSquare, tone: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300', label: 'Reviews' },
  role: { icon: Shield, tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', label: 'Roles' },
  category: { icon: FolderTree, tone: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', label: 'Categories' },
  certificate: { icon: Award, tone: 'bg-marigold-soft text-marigold-deep dark:bg-marigold/15 dark:text-marigold', label: 'Certificates' },
  instructor_application: { icon: ClipboardList, tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300', label: 'Applications' },
};
const FALLBACK: Kind = { icon: ScrollText, tone: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', label: 'Other' };

/** What happened, as a verb phrase. `t` is the target's name (course title, user name...). */
const SENTENCES: Record<string, (t: React.ReactNode, self: boolean) => React.ReactNode> = {
  'user.register': () => <>created an account</>,
  'user.update_profile': (t, self) => (self ? <>updated their profile</> : <>updated the profile of {t}</>),
  'user.password_change': () => <>changed their password</>,
  'user.password_reset': () => <>reset their password by email</>,
  'admin.user_update': (t) => <>changed the account status of {t}</>,
  'admin.user_set_roles': (t) => <>changed the roles of {t}</>,
  'admin.user_delete': (t) => <>deleted the account of {t}</>,
  'admin.create_instructor': (t) => <>made {t} an instructor</>,
  'course.create': (t) => <>created the course {t}</>,
  'course.update': (t) => <>edited the course {t}</>,
  'course.delete': (t) => <>deleted the course {t}</>,
  'course.published': (t) => <>published the course {t}</>,
  'course.draft': (t) => <>unpublished the course {t}</>,
  'course.pending_review': (t) => <>sent the course {t} for review</>,
  'course.archived': (t) => <>archived the course {t}</>,
  'course.enroll': (t) => <>enrolled in {t}</>,
  'payment.course_purchase': (t) => <>bought {t}</>,
  'payment.refund': (t) => <>refunded {t}</>,
  'subscription.activate': () => <>started Learnova Pro</>,
  'subscription.cancel': () => <>cancelled Learnova Pro</>,
  'certificate.issue': (t) => <>earned a certificate for {t}</>,
  'review.moderate': () => <>moderated a review</>,
  'role.create': (t) => <>created the role {t}</>,
  'role.update': (t) => <>edited the role {t}</>,
  'role.delete': (t) => <>deleted the role {t}</>,
  'category.create': (t) => <>created the category {t}</>,
  'category.update': (t) => <>edited the category {t}</>,
  'category.delete': (t) => <>deleted the category {t}</>,
  'instructor_application.submit': () => <>applied to become an instructor</>,
  'instructor_application.approve': (t) => <>approved the instructor application from {t}</>,
  'instructor_application.reject': (t) => <>rejected the instructor application from {t}</>,
};

const FILTERS: [string, string][] = [
  ['', 'Everything'],
  ...(['user', 'course', 'payment', 'subscription', 'review', 'certificate', 'role', 'category', 'instructor_application'] as const).map(
    (k): [string, string] => [k, KINDS[k]!.label],
  ),
];

const LIMIT = 30;

export default function AdminAuditPage() {
  return (
    <Protected permission="VIEW_AUDIT_LOGS">
      <AuditLog />
    </Protected>
  );
}

function AuditLog() {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(() => {
    setStatus('loading');
    const type = entityType ? `&entityType=${entityType}` : '';
    apiFetchWithMeta<AuditRow[]>(`/audit?page=${page}&limit=${LIMIT}${type}`)
      .then(({ data, meta }) => {
        setRows(data);
        setTotal(Number(meta?.total ?? data.length));
        setTotalPages(Number(meta?.totalPages ?? 1));
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, [entityType, page]);

  useEffect(load, [load]);

  // Group consecutive entries by calendar day for the timeline headings.
  const groups: { day: string; items: AuditRow[] }[] = [];
  for (const r of rows) {
    const day = dayLabel(r.createdAt);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(r);
    else groups.push({ day, items: [r] });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 md:text-4xl dark:text-white">
          Audit log
        </h1>
        <p className="mt-1 text-slate-500">
          Who did what, and when. Open an entry to see exactly what changed.
          {status === 'ready' ? ` ${total.toLocaleString()} ${total === 1 ? 'entry' : 'entries'}.` : ''}
        </p>
      </div>

      <div role="group" aria-label="Filter by area" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map(([value, label]) => (
          <button
            key={value || 'all'}
            type="button"
            aria-pressed={entityType === value}
            onClick={() => {
              setEntityType(value);
              setPage(1);
            }}
            className={cn(
              'shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
              entityType === value
                ? 'border-paper-ink bg-paper-ink text-white dark:border-white dark:bg-white dark:text-paper-ink'
                : 'border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:hover:text-white',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {status === 'error' ? (
        <div className="rounded-3xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="text-slate-500">Couldn&apos;t load the audit log.</p>
          <Button className="mt-4" variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : status === 'loading' && rows.length === 0 ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-3xl bg-slate-200/60 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-slate-700">
          Nothing recorded here yet.
        </p>
      ) : (
        <div className={cn('space-y-8 transition-opacity', status === 'loading' && 'opacity-60')}>
          {groups.map((g) => (
            <section key={g.day}>
              <h2 className="mb-3 text-sm font-semibold text-slate-500">{g.day}</h2>
              <ol className="space-y-2">
                {g.items.map((r) => (
                  <Entry key={r.id} row={r} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <Pager page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}

function Entry({ row }: { row: AuditRow }) {
  const [open, setOpen] = useState(false);
  const kind = KINDS[row.entityType] ?? FALLBACK;
  const Icon = kind.icon;
  const self = Boolean(row.actor && row.entityType === 'user' && row.entityId === row.actor.id);
  const changes = diff(row.previousData, row.newData);
  // With a before-snapshot, count real changes; otherwise just say how much was recorded.
  const changedCount = changes.filter((c) => c.changed).length;
  const badge = !changes.length
    ? null
    : row.previousData
      ? changedCount
        ? `${changedCount} change${changedCount === 1 ? '' : 's'}`
        : 'no changes'
      : `${changes.length} field${changes.length === 1 ? '' : 's'}`;

  const targetName = row.target?.label ?? (row.entityId ? `${kind.label.toLowerCase()} ${row.entityId.slice(0, 8)}` : 'something');
  const href =
    row.entityType === 'course' && row.target?.slug
      ? `/courses/${row.target.slug}`
      : row.entityType === 'certificate' && row.target?.slug
        ? `/verify/certificate/${row.target.slug}`
        : null;
  const target = href ? (
    <Link href={href} className="font-semibold text-signal hover:underline dark:text-signal-bright">
      {targetName}
    </Link>
  ) : (
    <span className="font-semibold text-slate-900 dark:text-white">{targetName}</span>
  );
  const sentence = SENTENCES[row.action]?.(target, self) ?? (
    <>
      did <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">{row.action}</code> on {target}
    </>
  );

  return (
    <li className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-4 p-4 text-left"
      >
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-2xl', kind.tone)}>
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">{row.actor?.name ?? 'System'}</span> {sentence}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString()}>
              {timeAgo(row.createdAt)}
            </time>
            {badge ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {badge}
              </span>
            ) : null}
          </span>
        </span>
        <ChevronDown size={18} className={cn('mt-2 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-slate-800">
          {changes.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-xs text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-4 font-medium">Field</th>
                    {row.previousData ? <th className="py-1.5 pr-4 font-medium">Before</th> : null}
                    <th className="py-1.5 font-medium">{row.previousData ? 'After' : 'Value'}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((c) => (
                    <tr key={c.field} className={cn(!c.changed && 'text-slate-400')}>
                      <td className="py-1.5 pr-4 font-medium text-slate-700 dark:text-slate-300">{humanize(c.field)}</td>
                      {row.previousData ? (
                        <td className={cn('py-1.5 pr-4', c.changed && 'text-red-600 line-through decoration-red-300 dark:text-red-400')}>
                          {show(c.field, c.before)}
                        </td>
                      ) : null}
                      <td className={cn('py-1.5', c.changed && row.previousData && 'font-semibold text-emerald-700 dark:text-emerald-400')}>
                        {show(c.field, c.after)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {row.previousData && !changes.some((c) => c.changed) ? (
                <p className="mt-2 text-sm text-slate-500">Saved without changing any of these fields.</p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No field-level details were recorded for this event.</p>
          )}

          <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <Meta label="When" value={new Date(row.createdAt).toLocaleString()} />
            {row.actor ? <Meta label="By" value={`${row.actor.name} (${row.actor.email})`} /> : null}
            {row.entityId ? <Meta label="Record ID" value={row.entityId} mono /> : null}
            {row.ipAddress ? <Meta label="IP address" value={row.ipAddress} mono /> : null}
            {row.userAgent ? <Meta label="Device" value={row.userAgent} /> : null}
            <Meta label="Event" value={row.action} mono />
          </dl>
        </div>
      ) : null}
    </li>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-slate-400">{label}</dt>
      <dd className={cn('truncate text-slate-700 dark:text-slate-300', mono && 'font-mono')} title={value}>
        {value}
      </dd>
    </div>
  );
}

/* ---------- Helpers ---------- */

function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return fields.map((field) => {
    const b = before?.[field];
    const a = after?.[field];
    return { field, before: b, after: a, changed: JSON.stringify(b) !== JSON.stringify(a) };
  });
}

function humanize(field: string) {
  const s = field.replace(/Cents$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function show(field: string, v: unknown): string {
  if (v === undefined) return '–';
  if (v === null || v === '') return 'empty';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number' && /cents$/i.test(field)) return `$${(v / 100).toFixed(2)}`;
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString();
  if (typeof v === 'string' && v.length > 160) return `${v.slice(0, 160)}…`;
  return String(v);
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
