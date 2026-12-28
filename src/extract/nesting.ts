/**
 * Browsers stop nesting at 512 levels and put deeper elements side by side. Parsers in JavaScript do not: a page of a few
 * hundred kilobytes of nested tags overflows the call stack of every function that walks the tree, and takes time that
 * grows with the square of the depth. So deeper start tags are dropped before parsing; text and links stay.
 *
 * Lower than 512, because a table cell or list item adds up to three levels that are not counted here.
 */
export const MAX_NESTING = 256;

/** Never have content, or are closed by the next one of their kind, so they do not add a level by themselves. */
const FLAT = new Set(
  'a area base br col embed hr img input link meta param source track wbr p li dt dd option optgroup tr td th tbody thead tfoot colgroup caption html head body'.split(' '),
);
/** Their content is text: a "<" in it is no tag. */
const RAW = new Set(['script', 'style', 'textarea', 'title', 'noembed', 'noframes', 'iframe', 'xmp']);

/** End of the tag that starts at `from`: the first ">" outside quotes, or the end of the document. */
function tagEnd(html: string, from: number): number {
  let quote = '';
  for (let i = from; i < html.length; i++) {
    const c = html[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '>') return i;
    else if ((c === '"' || c === "'") && html[i - 1] === '=') quote = c;
  }
  return html.length;
}

/** Start of the end tag `</name`, in any case, at or after `from`; -1 when the element is never closed. */
function closeOf(html: string, name: string, from: number): number {
  for (let i = html.indexOf('</', from); i >= 0; i = html.indexOf('</', i + 2)) {
    if (html.slice(i + 2, i + 2 + name.length).toLowerCase() === name) return i;
  }
  return -1;
}

/** The document unchanged, or without the start and end tags that lie deeper than the limit. Linear in its length. */
export function limitNesting(html: string, max = MAX_NESTING): string {
  const kept: string[] = [];
  let copied = 0;
  let depth = 0;
  let dropped = 0;
  let i = html.indexOf('<');
  while (i >= 0 && i < html.length) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      if (end < 0) break;
      i = html.indexOf('<', end + 3);
      continue;
    }
    const closing = html[i + 1] === '/';
    const name = /^[a-z][^\s/>]*/.exec(html.slice(i + (closing ? 2 : 1), i + 40).toLowerCase())?.[0];
    if (!name) {
      i = html.indexOf('<', i + 1);
      continue;
    }
    const end = tagEnd(html, i + 1);
    if (!closing && RAW.has(name)) {
      const close = closeOf(html, name, end);
      if (close < 0) break;
      i = html.indexOf('<', tagEnd(html, close) + 1);
      continue;
    }
    if (!FLAT.has(name)) {
      const drop = closing ? dropped > 0 : depth >= max;
      if (drop) {
        kept.push(html.slice(copied, i));
        copied = end + 1;
        dropped += closing ? -1 : 1;
      } else depth = closing ? Math.max(0, depth - 1) : depth + 1;
    }
    i = html.indexOf('<', end + 1);
  }
  return kept.length ? kept.join('') + html.slice(copied) : html;
}
