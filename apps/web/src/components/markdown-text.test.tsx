import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MarkdownText } from './markdown-text';

const html = (text: string) => renderToStaticMarkup(<MarkdownText text={text} />);

test('inline styles', () => {
  const out = html('Use **bold**, *italic*, `npm i` and [docs](https://react.dev).');
  assert.match(out, /<strong>bold<\/strong>/);
  assert.match(out, /<em>italic<\/em>/);
  assert.match(out, /<code[^>]*>npm i<\/code>/);
  assert.match(out, /<a href="https:\/\/react.dev" target="_blank" rel="noopener noreferrer"[^>]*>docs<\/a>/);
  assert.doesNotMatch(out, /\*|`/);
});

test('lists, headings and code blocks', () => {
  const out = html('## Steps\n1. Install\n2. Run\n\n- a\n- **b**\n\n```js\nconst x = 1 * 2;\n```');
  assert.match(out, /<p[^>]*>Steps<\/p>/);
  assert.match(out, /<ol[^>]*><li>Install<\/li><li>Run<\/li><\/ol>/);
  assert.match(out, /<ul[^>]*><li>a<\/li><li><strong>b<\/strong><\/li><\/ul>/);
  assert.match(out, /<pre[^>]*><code>const x = 1 \* 2;<\/code><\/pre>/); // no emphasis inside code
});

test('model output cannot inject markup or scripts', () => {
  const out = html('<img src=x onerror=alert(1)> [x](javascript:alert(1))');
  assert.doesNotMatch(out, /<img|href="javascript/);
  assert.match(out, /&lt;img/);
});

test('snake_case and plain asterisks stay as text', () => {
  assert.match(html('call my_func_name and 2 * 3 * 4'), /my_func_name and 2 \* 3 \* 4/);
});
