import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { generateCertificateCode, slugify } from '@learnova/shared';
import { getDb, closeDb } from './client.js';
import * as schema from './schema/index.js';

/**
 * Fills a database with portfolio demo content: courses, instructors, learners,
 * progress, certificates and reviews. Also makes the public demo admin and
 * instructor accounts view-only (role `demo`, enforced by the API).
 *
 * Run AFTER `npm run db:seed` (it needs the roles and demo users):
 *   DATABASE_URL=... npm run db:seed:demo
 *
 * Safe to re-run: existing courses (by slug), users (by email), enrollments,
 * reviews and certificates are left as they are. It never deletes anything.
 * It does not create videos; upload those yourself.
 */

// Deterministic "random" so re-runs and screenshots look the same.
let state = 42;
const rand = () => ((state = (state * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;

interface CourseSpec {
  title: string;
  subtitle: string;
  description: string;
  category: string;
  instructor: string; // email
  level: 'beginner' | 'intermediate' | 'advanced';
  priceCents: number;
  isPro?: boolean;
  outcomes: string[];
  requirements: string[];
  sections: [string, string[]][];
  quiz: { question: string; options: string[]; answerIndex: number; explanation: string }[];
}

const INSTRUCTORS = [
  {
    email: 'instructor@learnova.dev',
    name: 'Ian Instructor',
    headline: 'Senior full-stack engineer, 12 years shipping TypeScript in production',
    bio: 'I lead a platform team building web apps used by millions of people a month. Before that I spent years at agencies shipping everything from e-commerce sites to internal tools.\n\nMy courses are built around one idea: you learn fastest by building something real, then understanding why it works.',
  },
  {
    email: 'nora.vance@demo.learnova.dev',
    name: 'Nora Vance',
    headline: 'Product designer and design-systems lead',
    bio: 'I build design systems for product teams, from the first color token to the documentation site. I care about interfaces that are calm, consistent and easy to change.\n\nI teach the practical side of design: the decisions you make on a Tuesday afternoon, not just the theory.',
  },
  {
    email: 'omar.haddad@demo.learnova.dev',
    name: 'Omar Haddad',
    headline: 'Data scientist turning messy data into decisions',
    bio: 'I work with analytics and machine learning teams to turn raw data into products and decisions. I started as a self-taught analyst, so I know which parts are actually hard when you are learning.\n\nExpect lots of real datasets and very few slides.',
  },
  {
    email: 'priya.raman@demo.learnova.dev',
    name: 'Priya Raman',
    headline: 'Startup operator and former finance lead',
    bio: 'I have run finance and operations at three early-stage startups. I teach founders and new managers the numbers they actually need, explained without jargon.',
  },
] as const;

const LEARNERS = [
  'Lina Haddad', 'Marco Rossi', 'Aisha Khan', 'Tom Becker', 'Yuki Tanaka', 'Sofia Alvarez',
  'Daniel Okafor', 'Emma Larsen', 'Karim Mansour', 'Chloe Martin', 'Ravi Patel', 'Hannah Schmidt',
];

const COURSES: CourseSpec[] = [
  {
    title: 'React from Zero',
    subtitle: 'Build modern interfaces with components, hooks and state',
    description:
      'Start from a blank file and finish with a complete React app. You will learn how components, props and state fit together, how hooks work under the hood, and how to structure an app that stays easy to change.\n\nEvery section ends with a small project you can put in your portfolio.',
    category: 'Web Development',
    instructor: 'instructor@learnova.dev',
    level: 'beginner',
    priceCents: 0,
    outcomes: ['Build React apps from scratch', 'Use hooks with confidence', 'Manage state without a mess', 'Fetch and display API data'],
    requirements: ['Basic HTML, CSS and JavaScript'],
    sections: [
      ['Getting started', ['Why React?', 'Your first component', 'Props and composition']],
      ['State and effects', ['useState in practice', 'Lists and keys', 'Side effects with useEffect']],
      ['Building a real app', ['Fetching data', 'Forms that feel good', 'Deploying your app']],
    ],
    quiz: [
      { question: 'What does a React component return?', options: ['A description of the UI', 'A database query', 'A CSS file', 'A server response'], answerIndex: 0, explanation: 'Components return JSX, a description of what the UI should look like.' },
      { question: 'When does a component re-render?', options: ['When its state or props change', 'Every second', 'Only on page load', 'Never'], answerIndex: 0, explanation: 'React re-renders a component when its state or the props it receives change.' },
      { question: 'Why do list items need a key?', options: ['So React can track items between renders', 'For styling', 'For SEO', 'To sort the list'], answerIndex: 0, explanation: 'Keys let React match items across renders so it updates the right ones.' },
    ],
  },
  {
    title: 'Node.js APIs in Practice',
    subtitle: 'Design, build and ship a production-ready REST API',
    description:
      'Build a real REST API with Node.js and Express: routing, validation, authentication, database access and error handling, then deploy it.\n\nYou will finish with an API you would be comfortable putting in front of real users.',
    category: 'Web Development',
    instructor: 'instructor@learnova.dev',
    level: 'intermediate',
    priceCents: 3900,
    outcomes: ['Design clean REST endpoints', 'Validate every request', 'Add secure authentication', 'Deploy and monitor an API'],
    requirements: ['Comfortable with JavaScript', 'Basic command-line use'],
    sections: [
      ['API foundations', ['How HTTP really works', 'Routing and controllers', 'Validating input']],
      ['Data and auth', ['Talking to PostgreSQL', 'Passwords and tokens', 'Permissions done right']],
      ['Production', ['Errors and logging', 'Testing your API', 'Shipping to the cloud']],
    ],
    quiz: [
      { question: 'Which HTTP method should create a new resource?', options: ['POST', 'GET', 'DELETE', 'HEAD'], answerIndex: 0, explanation: 'POST is the conventional method for creating resources.' },
      { question: 'Where should input validation happen?', options: ['At the API boundary, on every request', 'Only in the browser', 'Only in the database', 'It is optional'], answerIndex: 0, explanation: 'Never trust the client; validate at the API boundary.' },
      { question: 'How should passwords be stored?', options: ['As a slow, salted hash', 'In plain text', 'Base64 encoded', 'Encrypted with a shared key'], answerIndex: 0, explanation: 'Use a slow, salted hash such as bcrypt or argon2.' },
    ],
  },
  {
    title: 'Design Systems from Scratch',
    subtitle: 'Tokens, components and documentation your team will actually use',
    description:
      'Learn how to build a design system that scales: color and type tokens, a component library, and documentation that keeps designers and engineers in sync.\n\nWe build a small system together, from the first decision to the finished docs site.',
    category: 'Design',
    instructor: 'nora.vance@demo.learnova.dev',
    level: 'intermediate',
    priceCents: 4900,
    outcomes: ['Define design tokens', 'Build consistent components', 'Write useful documentation', 'Roll a system out to a team'],
    requirements: ['Some experience with a design tool like Figma'],
    sections: [
      ['Foundations', ['What a design system is (and is not)', 'Color and contrast', 'Type scales that work']],
      ['Components', ['Buttons, the hardest easy component', 'Forms and inputs', 'Layout and spacing']],
      ['Shipping it', ['Documentation people read', 'Versioning and change', 'Getting teams to adopt it']],
    ],
    quiz: [
      { question: 'What is a design token?', options: ['A named design decision, like a color or spacing value', 'A login credential', 'A Figma plugin', 'A CSS framework'], answerIndex: 0, explanation: 'Tokens give names to design decisions so they can be reused everywhere.' },
      { question: 'Why define a type scale?', options: ['So text sizes stay consistent and intentional', 'To load fonts faster', 'For SEO', 'It is required by browsers'], answerIndex: 0, explanation: 'A scale limits sizes to a deliberate set, which keeps layouts consistent.' },
      { question: 'What makes documentation useful?', options: ['Real examples of when and how to use each component', 'Long history sections', 'As many pages as possible', 'Hiding edge cases'], answerIndex: 0, explanation: 'People need concrete usage guidance, not just a component list.' },
    ],
  },
  {
    title: 'UX Research Fundamentals',
    subtitle: 'Talk to users, find real problems, and design with evidence',
    description:
      'A practical introduction to user research: planning studies, running interviews and usability tests, and turning what you learn into design decisions your team trusts.',
    category: 'Design',
    instructor: 'nora.vance@demo.learnova.dev',
    level: 'beginner',
    priceCents: 2900,
    outcomes: ['Plan a research study', 'Run unbiased interviews', 'Test designs with real users', 'Share findings that change decisions'],
    requirements: ['No experience needed'],
    sections: [
      ['Planning', ['Asking the right question', 'Choosing a method', 'Recruiting participants']],
      ['Running studies', ['Interviews without leading questions', 'Usability testing', 'Taking good notes']],
      ['Using what you learn', ['Synthesis and patterns', 'Writing a findings report', 'From insight to design']],
    ],
    quiz: [
      { question: 'What is a leading question?', options: ['One that suggests the answer you want', 'The first question in an interview', 'A question about leadership', 'A yes/no question'], answerIndex: 0, explanation: 'Leading questions bias answers; ask open, neutral questions instead.' },
      { question: 'How many users find most usability problems?', options: ['Around five', 'At least a hundred', 'Exactly one', 'Everyone who uses the product'], answerIndex: 0, explanation: 'Small rounds of about five users reveal most major issues.' },
      { question: 'What should a findings report lead with?', options: ['The decisions it supports', 'The full transcript', 'The research budget', 'Participant names'], answerIndex: 0, explanation: 'Lead with what the team should do differently.' },
    ],
  },
  {
    title: 'Python for Data Analysis',
    subtitle: 'Clean, explore and visualize real datasets with pandas',
    description:
      'Go from a messy CSV to clear charts and answers. You will learn pandas for cleaning and reshaping data, how to explore a dataset systematically, and how to present what you find.',
    category: 'Data Science',
    instructor: 'omar.haddad@demo.learnova.dev',
    level: 'beginner',
    priceCents: 3900,
    outcomes: ['Load and clean real data', 'Explore datasets with pandas', 'Make clear charts', 'Answer business questions with data'],
    requirements: ['Basic Python (variables, loops, functions)'],
    sections: [
      ['Getting set up', ['Notebooks and your environment', 'Loading data with pandas', 'Your first exploration']],
      ['Cleaning data', ['Missing values', 'Fixing types and formats', 'Joining datasets']],
      ['Telling the story', ['Grouping and aggregating', 'Charts that explain', 'Presenting your findings']],
    ],
    quiz: [
      { question: 'What is a pandas DataFrame?', options: ['A table of rows and labeled columns', 'A chart type', 'A database server', 'A Python loop'], answerIndex: 0, explanation: 'A DataFrame is pandas’ two-dimensional, labeled table.' },
      { question: 'What should you check first in a new dataset?', options: ['Its shape, types and missing values', 'The chart colors', 'The file name', 'Nothing, start modeling'], answerIndex: 0, explanation: 'Understand the structure and gaps before drawing conclusions.' },
      { question: 'Which operation summarizes data per category?', options: ['groupby', 'append', 'print', 'sort_index'], answerIndex: 0, explanation: 'groupby splits data by category so you can aggregate each group.' },
    ],
  },
  {
    title: 'Machine Learning Foundations',
    subtitle: 'Understand and build your first predictive models',
    description:
      'Learn how machine learning actually works: training and test data, the core algorithms, how to measure a model, and how to avoid the mistakes that make models fail in the real world.',
    category: 'Data Science',
    instructor: 'omar.haddad@demo.learnova.dev',
    level: 'advanced',
    priceCents: 0,
    isPro: true,
    outcomes: ['Train and evaluate models', 'Choose the right algorithm', 'Avoid overfitting', 'Explain model results'],
    requirements: ['Python and pandas basics', 'High-school level math'],
    sections: [
      ['Core ideas', ['What a model learns', 'Training and test data', 'Your first model']],
      ['Algorithms', ['Linear and logistic regression', 'Decision trees and forests', 'Clustering']],
      ['Doing it right', ['Measuring performance', 'Overfitting and how to spot it', 'Explaining predictions']],
    ],
    quiz: [
      { question: 'Why keep a separate test set?', options: ['To measure performance on unseen data', 'To train faster', 'To save storage', 'It is not needed'], answerIndex: 0, explanation: 'A held-out test set shows how the model performs on new data.' },
      { question: 'What is overfitting?', options: ['Learning the training data too closely to generalize', 'Training too briefly', 'Using too little data storage', 'A type of chart'], answerIndex: 0, explanation: 'An overfit model memorizes noise and performs poorly on new data.' },
      { question: 'Which algorithm groups similar items without labels?', options: ['Clustering', 'Linear regression', 'Logistic regression', 'Sorting'], answerIndex: 0, explanation: 'Clustering is unsupervised; it finds groups without labeled answers.' },
    ],
  },
  {
    title: 'Startup Finance Basics',
    subtitle: 'The numbers every founder and manager needs to know',
    description:
      'Understand your company’s numbers without an accounting degree: runway, unit economics, financial models and how investors read them.',
    category: 'Business',
    instructor: 'priya.raman@demo.learnova.dev',
    level: 'beginner',
    priceCents: 2900,
    outcomes: ['Calculate runway and burn', 'Understand unit economics', 'Build a simple financial model', 'Talk confidently with investors'],
    requirements: ['No finance background needed'],
    sections: [
      ['The essentials', ['Revenue, costs and profit', 'Cash is not profit', 'Runway and burn rate']],
      ['Unit economics', ['Customer acquisition cost', 'Lifetime value', 'Margins that matter']],
      ['Planning ahead', ['A simple financial model', 'Budgeting for growth', 'What investors look for']],
    ],
    quiz: [
      { question: 'What is runway?', options: ['How many months you can operate with current cash', 'Total revenue to date', 'The product roadmap', 'Your marketing budget'], answerIndex: 0, explanation: 'Runway is cash divided by monthly net burn.' },
      { question: 'Why can a profitable company run out of cash?', options: ['Profit is not the same as cash in the bank', 'It cannot', 'Because of taxes only', 'Because of high prices'], answerIndex: 0, explanation: 'Timing of payments means profit and cash can differ a lot.' },
      { question: 'A healthy LTV to CAC ratio is roughly:', options: ['3 to 1 or better', '1 to 10', 'Exactly 1 to 1', 'It does not matter'], answerIndex: 0, explanation: 'Around 3:1 is a common benchmark for sustainable growth.' },
    ],
  },
];

const REVIEWS: Record<number, [string, string][]> = {
  5: [
    ['Exactly what I needed', 'Clear explanations and the projects made everything click. I used what I learned at work the same week.'],
    ['Best course I have taken here', 'Well paced, no filler, and the instructor explains the why, not just the how.'],
    ['Highly recommend', 'I tried two other courses on this topic before. This is the one that finally made sense.'],
  ],
  4: [
    ['Really solid', 'Great content and examples. A couple of lessons went a bit fast, but rewatching them helped.'],
    ['Very good overall', 'Practical and well organized. Would love a longer final project.'],
  ],
  3: [['Good, but basic for me', 'Well made, but I already knew most of the first half. Beginners will get more out of it.']],
};

function transcriptFor(course: string, lesson: string): string {
  return [
    `Welcome back to ${course}. In this lesson we are looking at ${lesson.toLowerCase()}.`,
    `We start with why it matters, then work through a concrete example step by step, and finish with the most common mistakes people make and how to avoid them.`,
    `By the end you should be able to explain ${lesson.toLowerCase()} in your own words and apply it to the project from this section.`,
  ].join('\n\n');
}

async function seedDemo(): Promise<void> {
  const db = getDb();
  console.log('Seeding demo content...');

  // --- Requirements from the base seed ---
  const roleRows = await db.select().from(schema.roles);
  const roleId = (slug: string) => roleRows.find((r) => r.slug === slug)?.id;
  if (!roleId('admin') || !roleId('instructor') || !roleId('student')) {
    throw new Error('Base roles are missing. Run `npm run db:seed` first.');
  }

  // --- View-only demo role for the public admin/instructor logins ---
  const [demoRole] = await db
    .insert(schema.roles)
    .values({
      slug: 'demo',
      name: 'Demo (view-only)',
      description: 'Public demo login: can open every page its other roles allow, but cannot change anything.',
      isSystem: true,
      power: 0,
      permissions: 0n,
    })
    .onConflictDoUpdate({ target: schema.roles.slug, set: { name: 'Demo (view-only)', permissions: 0n } })
    .returning();

  const publicLogins = await db
    .select({ id: schema.users.id, email: schema.users.email })
    .from(schema.users)
    .where(inArray(schema.users.email, ['admin@learnova.dev', 'instructor@learnova.dev']));
  if (publicLogins.length !== 2) throw new Error('Demo admin/instructor users are missing. Run `npm run db:seed` first.');
  for (const u of publicLogins) {
    await db.insert(schema.userRoles).values({ userId: u.id, roleId: demoRole!.id }).onConflictDoNothing();
  }
  // Sign out existing sessions so the next login picks up the view-only role.
  await db
    .update(schema.authTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        inArray(schema.authTokens.userId, publicLogins.map((u) => u.id)),
        eq(schema.authTokens.type, 'refresh'),
        isNull(schema.authTokens.revokedAt),
      ),
    );
  console.log('  admin@ and instructor@learnova.dev are now view-only.');

  // --- People (no passwords: they exist for content, not for logging in) ---
  async function ensureUser(email: string, name: string, role: string, extra: Partial<typeof schema.users.$inferInsert> = {}) {
    await db
      .insert(schema.users)
      .values({ email, name, emailVerified: true, provider: 'local', ...extra })
      .onConflictDoNothing({ target: schema.users.email });
    const [row] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    await db.insert(schema.userRoles).values({ userId: row!.id, roleId: roleId(role)! }).onConflictDoNothing();
    return row!;
  }

  const instructorIds: Record<string, string> = {};
  for (const i of INSTRUCTORS) {
    const row = await ensureUser(i.email, i.name, 'instructor', { headline: i.headline, bio: i.bio });
    // Fill the profile of the existing demo instructor too, but never overwrite text someone wrote.
    if (!row.headline || !row.bio) {
      await db
        .update(schema.users)
        .set({ headline: row.headline || i.headline, bio: row.bio || i.bio })
        .where(eq(schema.users.id, row.id));
    }
    instructorIds[i.email] = row.id;
  }

  const learners = [];
  for (const name of LEARNERS) {
    learners.push(await ensureUser(`${slugify(name).replace(/-/g, '.')}@demo.learnova.dev`, name, 'student'));
  }
  const [sam] = await db.select().from(schema.users).where(eq(schema.users.email, 'student@learnova.dev')).limit(1);

  // --- Categories ---
  const categoryIds: Record<string, string> = {};
  for (const name of new Set(COURSES.map((c) => c.category))) {
    const [row] = await db
      .insert(schema.categories)
      .values({ slug: slugify(name), name, description: `${name} courses` })
      .onConflictDoUpdate({ target: schema.categories.slug, set: { name } })
      .returning({ id: schema.categories.id });
    categoryIds[name] = row!.id;
  }

  // --- Courses ---
  const created: { id: string; title: string; instructorName: string; lessonIds: string[] }[] = [];
  for (const spec of COURSES) {
    const slug = slugify(spec.title);
    const [existing] = await db.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, slug)).limit(1);
    if (existing) {
      console.log(`  skip "${spec.title}" (already exists)`);
      continue;
    }
    const [course] = await db
      .insert(schema.courses)
      .values({
        slug,
        title: spec.title,
        subtitle: spec.subtitle,
        description: spec.description,
        level: spec.level,
        status: 'published',
        priceCents: spec.priceCents,
        isPro: spec.isPro ?? false,
        instructorId: instructorIds[spec.instructor]!,
        categoryId: categoryIds[spec.category]!,
        outcomes: spec.outcomes,
        requirements: spec.requirements,
        publishedAt: new Date(Date.now() - Math.floor(rand() * 120) * 86_400_000).toISOString(),
      })
      .returning();

    const lessonIds: string[] = [];
    let position = 0;
    for (const [s, [sectionTitle, lessons]] of spec.sections.entries()) {
      const [section] = await db
        .insert(schema.sections)
        .values({ courseId: course!.id, title: sectionTitle, position: s })
        .returning();
      for (const [l, title] of lessons.entries()) {
        const [lesson] = await db
          .insert(schema.lessons)
          .values({
            courseId: course!.id,
            sectionId: section!.id,
            title,
            position: position++,
            durationSeconds: 240 + Math.floor(rand() * 600),
            isPreview: s === 0 && l === 0,
            transcript: transcriptFor(spec.title, title),
            aiSummary:
              l === 0
                ? `• Why ${title.toLowerCase()} matters in ${spec.title}\n• A worked example, step by step\n• The most common mistakes and how to avoid them\n• How it connects to this section’s project`
                : null,
          })
          .returning();
        // Every lesson needs a video row; uploads and status checks look it up by lesson.
        await db.insert(schema.videos).values({ lessonId: lesson!.id, status: 'pending' }).onConflictDoNothing();
        lessonIds.push(lesson!.id);
      }
    }
    // One quiz per course, on the last lesson of the first section.
    await db.insert(schema.quizzes).values({
      lessonId: lessonIds[spec.sections[0]![1].length - 1]!,
      title: `${spec.sections[0]![0]} quiz`,
      questions: spec.quiz.map((q, i) => ({ id: `q${i + 1}`, ...q })),
    });

    const instructorName = INSTRUCTORS.find((i) => i.email === spec.instructor)!.name;
    created.push({ id: course!.id, title: spec.title, instructorName, lessonIds });
    console.log(`  created "${spec.title}" (${lessonIds.length} lessons)`);
  }

  // --- Learners: enrollments, progress, certificates, reviews ---
  async function enroll(user: { id: string; name: string }, course: (typeof created)[number], percent: number) {
    const done = Math.round((course.lessonIds.length * percent) / 100);
    const completed = done === course.lessonIds.length;
    const inserted = await db
      .insert(schema.enrollments)
      .values({
        userId: user.id,
        courseId: course.id,
        progressPercent: Math.round((done / course.lessonIds.length) * 100),
        completedLessonCount: done,
        lastLessonId: course.lessonIds[Math.max(0, done - 1)],
        completedAt: completed ? new Date() : null,
      })
      .onConflictDoNothing()
      .returning();
    if (!inserted.length) return; // already enrolled on a previous run

    for (const lessonId of course.lessonIds.slice(0, done)) {
      await db
        .insert(schema.lessonProgress)
        .values({ userId: user.id, lessonId, courseId: course.id, isCompleted: true, completedAt: new Date() })
        .onConflictDoNothing();
    }
    if (completed) {
      await db.insert(schema.certificates).values({
        code: generateCertificateCode(),
        userId: user.id,
        courseId: course.id,
        recipientName: user.name,
        courseTitle: course.title,
        instructorName: course.instructorName,
      });
    }
    if (percent >= 30 && rand() < 0.8) {
      const rating = pick([5, 5, 5, 4, 4, 3]);
      const [title, body] = pick(REVIEWS[rating]!);
      await db.insert(schema.reviews).values({ userId: user.id, courseId: course.id, rating, title, body }).onConflictDoNothing();
    }
  }

  for (const learner of learners) {
    const courses = [...created].sort(() => rand() - 0.5).slice(0, 2 + Math.floor(rand() * 3));
    for (const course of courses) await enroll(learner, course, pick([10, 35, 60, 80, 100, 100]));
  }
  // Give the public student login something to continue and a certificate to show.
  if (sam) {
    const byTitle = (t: string) => created.find((c) => c.title === t);
    const react = byTitle('React from Zero');
    const python = byTitle('Python for Data Analysis');
    if (react) await enroll(sam, react, 45);
    if (python) await enroll(sam, python, 100);
  }

  // --- Course stats from what was actually inserted ---
  for (const course of created) {
    await db
      .update(schema.courses)
      .set({
        lessonCount: sql`(select count(*) from ${schema.lessons} where ${schema.lessons.courseId} = ${course.id} and ${schema.lessons.deletedAt} is null)`,
        totalDurationSeconds: sql`(select coalesce(sum(${schema.lessons.durationSeconds}), 0) from ${schema.lessons} where ${schema.lessons.courseId} = ${course.id} and ${schema.lessons.deletedAt} is null)`,
        enrollmentCount: sql`(select count(*) from ${schema.enrollments} where ${schema.enrollments.courseId} = ${course.id})`,
        ratingCount: sql`(select count(*) from ${schema.reviews} where ${schema.reviews.courseId} = ${course.id} and not ${schema.reviews.isHidden} and ${schema.reviews.deletedAt} is null)`,
        averageRating: sql`(select coalesce(round(avg(${schema.reviews.rating})::numeric, 1), 0) from ${schema.reviews} where ${schema.reviews.courseId} = ${course.id} and not ${schema.reviews.isHidden} and ${schema.reviews.deletedAt} is null)`,
      })
      .where(eq(schema.courses.id, course.id));
  }

  console.log(`Demo seed complete: ${created.length} new courses, ${learners.length} learners.`);
  console.log('Videos were not created. Upload them from the instructor panel.');
  await closeDb();
}

seedDemo().catch(async (error) => {
  console.error('Demo seed failed:', error);
  await closeDb();
  process.exit(1);
});
