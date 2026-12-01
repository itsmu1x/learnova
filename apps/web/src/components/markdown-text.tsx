import { Fragment, type ReactNode } from 'react';

/**
 * Renders the small slice of Markdown the AI tutor writes: headings, bullet and
 * numbered lists, code blocks, **bold**, *italic*, `code` and [links](https://…).
 * Builds React elements instead of HTML, so model output can never inject markup.
 */
export function MarkdownText({ text, className }: { text: string; className?: string }) {
  return <div className={className}>{blocks(text)}</div>;
}

const BULLET = /^\s*(?:[-*+•])\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

function blocks(text: string): ReactNode[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    if (line.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) code.push(lines[i++]!);
      i++; // closing fence (or end of text)
      out.push(
        <pre key={out.length} className="my-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      out.push(
        <p key={out.length} className="mt-3 font-semibold first:mt-0">
          {inline(heading[1]!)}
        </p>,
      );
      i++;
      continue;
    }

    const listMatch = BULLET.test(line) ? BULLET : NUMBERED.test(line) ? NUMBERED : null;
    if (listMatch) {
      const items: string[] = [];
      while (i < lines.length && listMatch.test(lines[i]!)) items.push(listMatch.exec(lines[i++]!)![1]!);
      const List = listMatch === BULLET ? 'ul' : 'ol';
      out.push(
        <List key={out.length} className={`my-2 space-y-1 pl-5 ${List === 'ul' ? 'list-disc' : 'list-decimal'}`}>
          {items.map((item, n) => (
            <li key={n}>{inline(item)}</li>
          ))}
        </List>,
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph: consecutive plain lines, kept on separate lines.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !lines[i]!.trim().startsWith('```') &&
      !HEADING.test(lines[i]!) &&
      !BULLET.test(lines[i]!) &&
      !NUMBERED.test(lines[i]!)
    ) {
      para.push(lines[i++]!);
    }
    out.push(
      <p key={out.length} className="my-2 first:mt-0 last:mb-0">
        {para.map((p, n) => (
          <Fragment key={n}>
            {n > 0 ? <br /> : null}
            {inline(p)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return out;
}

// One alternation, tried left to right: `code`, **bold**, __bold__, *italic*, _italic_, [text](http…).
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w])|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const [, code, bold, bold2, em, em2, linkText, href] = m;
    const key = out.length;
    if (code !== undefined)
      out.push(
        <code key={key} className="rounded bg-slate-900/10 px-1 py-0.5 font-mono text-[0.9em] dark:bg-white/10">
          {code}
        </code>,
      );
    else if (bold !== undefined || bold2 !== undefined) out.push(<strong key={key}>{inline(bold ?? bold2!)}</strong>);
    else if (em !== undefined || em2 !== undefined) out.push(<em key={key}>{inline(em ?? em2!)}</em>);
    else
      out.push(
        <a key={key} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          {linkText}
        </a>,
      );
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
