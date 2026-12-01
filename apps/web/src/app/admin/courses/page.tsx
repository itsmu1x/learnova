'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { formatPrice } from '@learnova/shared';
import { Badge, Button, Input } from '@learnova/ui';
import { apiFetchWithMeta } from '@/lib/api';
import { Pager } from '@/components/admin/pager';
import { Protected } from '@/components/protected';
import type { CourseCard } from '@/lib/types';

const LIMIT = 20;

export default function AdminCoursesPage() {
  return (
    <Protected permission="MANAGE_ALL_COURSES">
      <Courses />
    </Protected>
  );
}

function Courses() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CourseCard[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Debounce typing into the search.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const load = useCallback(() => {
    setStatus('loading');
    const q = search ? `&search=${encodeURIComponent(search)}` : '';
    apiFetchWithMeta<CourseCard[]>(`/courses/all?page=${page}&limit=${LIMIT}${q}`)
      .then(({ data, meta }) => {
        setRows(data);
        setTotal(Number(meta?.total ?? data.length));
        setTotalPages(Number(meta?.totalPages ?? 1));
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, [page, search]);

  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 md:text-4xl dark:text-white">
            Courses
          </h1>
          <p className="mt-1 text-slate-500">
            Every course on Learnova, drafts included. Open one to edit it for its instructor.
          </p>
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search courses</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Title, topic or instructor"
            className="pl-9"
          />
        </label>
      </div>

      {status === 'loading' && rows.length === 0 ? (
        <p className="py-12 text-center text-slate-500">Loading courses…</p>
      ) : status === 'error' ? (
        <div className="py-12 text-center">
          <p className="text-slate-500">Couldn&apos;t load courses.</p>
          <Button className="mt-4" variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-slate-500 dark:border-slate-700">
          {search ? `No courses match “${search}”.` : 'No courses yet.'}
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {total} {total === 1 ? 'course' : 'courses'}
          </p>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Instructor</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Learners</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/courses/${c.id}`} className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-white">
                        {c.title}
                      </Link>
                      <span className="block text-xs text-slate-500">{c.category?.name ?? 'No category'}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{c.instructor?.name ?? 'Unknown'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={c.status === 'published' ? 'success' : 'warning'}>{c.status ?? 'draft'}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {c.isPro ? 'Pro' : c.priceCents === 0 ? 'Free' : formatPrice(c.priceCents)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{c.enrollmentCount}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {c.status === 'published' ? (
                          <Link href={`/courses/${c.slug}`} target="_blank">
                            <Button size="sm" variant="ghost">
                              View
                            </Button>
                          </Link>
                        ) : null}
                        <Link href={`/admin/courses/${c.id}`}>
                          <Button size="sm" variant="outline">
                            Edit
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
