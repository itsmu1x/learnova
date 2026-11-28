import { schema, desc, eq, and, sql, inArray } from '@learnova/database';
import { db } from '../../core/database.js';
import { logger } from '../../core/logger.js';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Records an audit entry. Failures are swallowed (logged) so auditing never
 * breaks the primary operation.
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await db()
      .insert(schema.auditLogs)
      .values({
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        previousData: entry.previousData ?? null,
        newData: entry.newData ?? null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent?.slice(0, 500) ?? null,
      });
  } catch (error) {
    logger.error('Failed to write audit log', { action: entry.action, error });
  }
}

export async function listAuditLogs(params: {
  page: number;
  limit: number;
  offset: number;
  entityType?: string;
  actorId?: string;
}) {
  const conditions = [];
  if (params.entityType) conditions.push(eq(schema.auditLogs.entityType, params.entityType));
  if (params.actorId) conditions.push(eq(schema.auditLogs.actorId, params.actorId));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [{ total } = { total: 0 }]] = await Promise.all([
    db()
      .select({
        log: schema.auditLogs,
        actor: { id: schema.users.id, name: schema.users.name, email: schema.users.email },
      })
      .from(schema.auditLogs)
      .leftJoin(schema.users, eq(schema.auditLogs.actorId, schema.users.id))
      .where(where)
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(params.limit)
      .offset(params.offset),
    db()
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.auditLogs)
      .where(where),
  ]);

  const targets = await resolveTargets(rows.map((r) => r.log));
  const items = rows.map(({ log, actor }) => ({
    ...log,
    actor: actor?.id ? actor : null,
    target: (log.entityId && targets.get(`${log.entityType}:${log.entityId}`)) || null,
  }));
  return { items, total };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Human-readable names for the things entries point at (course title, user name, ...),
 * one batched query per entity type on the current page. Deleted rows still resolve.
 */
async function resolveTargets(logs: { entityType: string; entityId: string | null }[]) {
  const ids = (type: string) => [
    ...new Set(logs.filter((l) => l.entityType === type && l.entityId && UUID.test(l.entityId)).map((l) => l.entityId!)),
  ];
  const out = new Map<string, { label: string; slug?: string }>();
  const put = (type: string, rows: { id: string; label: string; slug?: string | null }[]) =>
    rows.forEach((r) => out.set(`${type}:${r.id}`, { label: r.label, ...(r.slug ? { slug: r.slug } : {}) }));

  const jobs: Promise<void>[] = [];
  const course = ids('course');
  if (course.length)
    jobs.push(
      db()
        .select({ id: schema.courses.id, label: schema.courses.title, slug: schema.courses.slug })
        .from(schema.courses)
        .where(inArray(schema.courses.id, course))
        .then((r) => put('course', r)),
    );
  const user = ids('user');
  if (user.length)
    jobs.push(
      db()
        .select({ id: schema.users.id, label: schema.users.name })
        .from(schema.users)
        .where(inArray(schema.users.id, user))
        .then((r) => put('user', r)),
    );
  const category = ids('category');
  if (category.length)
    jobs.push(
      db()
        .select({ id: schema.categories.id, label: schema.categories.name })
        .from(schema.categories)
        .where(inArray(schema.categories.id, category))
        .then((r) => put('category', r)),
    );
  const role = ids('role');
  if (role.length)
    jobs.push(
      db()
        .select({ id: schema.roles.id, label: schema.roles.name })
        .from(schema.roles)
        .where(inArray(schema.roles.id, role))
        .then((r) => put('role', r)),
    );
  const cert = ids('certificate');
  if (cert.length)
    jobs.push(
      db()
        .select({ id: schema.certificates.id, label: schema.certificates.courseTitle, slug: schema.certificates.code })
        .from(schema.certificates)
        .where(inArray(schema.certificates.id, cert))
        .then((r) => put('certificate', r)),
    );
  const application = ids('instructor_application');
  if (application.length)
    jobs.push(
      db()
        .select({ id: schema.instructorApplications.id, label: schema.instructorApplications.fullName })
        .from(schema.instructorApplications)
        .where(inArray(schema.instructorApplications.id, application))
        .then((r) => put('instructor_application', r)),
    );
  const payment = ids('payment');
  if (payment.length)
    jobs.push(
      db()
        .select({ id: schema.payments.id, cents: schema.payments.amountCents, name: schema.users.name })
        .from(schema.payments)
        .innerJoin(schema.users, eq(schema.payments.userId, schema.users.id))
        .where(inArray(schema.payments.id, payment))
        .then((r) =>
          put('payment', r.map((p) => ({ id: p.id, label: `$${(p.cents / 100).toFixed(2)} from ${p.name}` }))),
        ),
    );
  await Promise.all(jobs);
  return out;
}
