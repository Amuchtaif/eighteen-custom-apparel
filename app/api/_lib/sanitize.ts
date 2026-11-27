/**
 * Allowlist HTML sanitizer for production notes (TipTap output) — BH-16.
 * - Only formatting tags below survive; every attribute is dropped except a safe href on <a>.
 * - script/style/iframe/... are removed together with their content.
 * - Comments, doctype and CDATA are removed; stray '<' / '>' in text are escaped.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'mark', 'sub', 'sup',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'code', 'pre', 'hr', 'a', 'span',
]);
const VOID_TAGS = new Set(['br', 'hr']);
const DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'textarea', 'select', 'title', 'head'];

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function safeHref(rawAttrs: string): string | null {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(rawAttrs);
  if (!m) return null;
  const href = (m[1] ?? m[2] ?? m[3] ?? '').trim();
  // Decode the few entity tricks used to hide "javascript:" and strip control chars/whitespace.
  const normalized = href
    .replace(/&#x?0*(58|3a);?/gi, ':')
    .replace(/[\u0000- ]/g, '')
    .toLowerCase();
  if (/^(https?:|mailto:|tel:)/.test(normalized) || /^[/#]/.test(normalized)) return href;
  return null;
}

export function sanitizeNotesHtml(input: string): string {
  let html = String(input || '');
  // Plain text without anything tag-like is stored untouched (e.g. "Ukuran > XL").
  if (!/<[a-zA-Z!/?]/.test(html)) return html;

  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '').replace(/<![^>]*>/g, '');
  for (const tag of DROP_WITH_CONTENT) {
    html = html.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '');
    html = html.replace(new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi'), '');
  }

  const out: string[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    out.push(html.slice(last, m.index).replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    last = tagRe.lastIndex;

    const name = m[1].toLowerCase();
    const isClose = m[0].startsWith('</');
    if (!ALLOWED_TAGS.has(name)) continue;
    if (isClose) {
      if (!VOID_TAGS.has(name)) out.push(`</${name}>`);
      continue;
    }
    if (name === 'a') {
      const href = safeHref(m[2]);
      out.push(href ? `<a href="${escapeAttr(href)}" rel="noopener noreferrer nofollow" target="_blank">` : '<a>');
      continue;
    }
    out.push(VOID_TAGS.has(name) ? `<${name}>` : `<${name}>`);
  }
  out.push(html.slice(last).replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  return out.join('');
}
