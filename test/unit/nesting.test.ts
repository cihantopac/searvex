import { describe, expect, it } from 'vitest';
import { extractPage } from '../../src/extract/html.js';
import { limitNesting } from '../../src/extract/nesting.js';

const doc = (body: string) => `<!doctype html><html lang="en"><head><title>T</title></head><body>${body}</body></html>`;

describe('deeply nested pages', () => {
  it('leaves ordinary pages exactly as they are', () => {
    const html = doc(`<!-- <div> --><script>if (a<b) x="<div>".repeat(9)</script>${'<ul><li>İstanbul<p>a<p>b'.repeat(40)}<a title='a>b' href=/x>t</a>${'<p>x'.repeat(5000)}${'<div>y</div>'.repeat(5000)}`);
    expect(limitNesting(html)).toBe(html);
  });
  it('keeps the text and the links that lie too deep', () => {
    const p = extractPage(doc(`${'<div>'.repeat(5000)}<h1>İyi günler</h1><a href="/deep">Deep link</a>${'</div>'.repeat(5000)}<a href="/after">After</a>`), 'https://x.example/');
    expect(p.links.map((l) => [l.href, l.text])).toEqual([['/deep', 'Deep link'], ['/after', 'After']]);
    expect(p.wordCount).toBeGreaterThanOrEqual(4);
  });
  it('closes as many as it opened', () => {
    const open = '<section>'.repeat(5);
    expect(limitNesting(`${open}x${'</section>'.repeat(5)}y`, 3)).toBe('<section><section><section>x</section></section></section>y');
  });
  it.each([
    ['div', '<div>'],
    ['table', '<table><tr><td>'],
    ['list', '<ul><li>'],
    ['upper case', '<DIV>'],
    ['inline', '<b><i>'],
    ['link', '<div><a href="/a">t</a>'],
    ['comment', '<!-- '],
    ['script', '<script>'],
    ['quote', '<div a="'],
    ['many links', '<p><a href="/a">t</a></p>'],
    ['many labels', '<a href="/a" aria-labelledby="x" id="x">t</a>'],
  ])('answers in time for 300 KB of %s', (_, unit) => {
    const t = Date.now();
    extractPage(doc(unit.repeat(Math.ceil(300_000 / unit.length))), 'https://x.example/');
    expect(Date.now() - t).toBeLessThan(15_000);
  }, 60_000);
});
