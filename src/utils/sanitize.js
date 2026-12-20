/**
 * HTML escaping, safe allowlist sanitization, and plain-text stripping.
 * Supports scientific/history/geography markup (sup, sub, code, pre, ruby/rt/rp, table).
 * Strips ALL attributes on sanitized HTML tags (except safe class on span) and wraps <table> in .table-scroll.
 */

const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u',
  'sup', 'sub', 'br', 'p', 'ul', 'ol', 'li', 'span',
  'code', 'pre',
  'ruby', 'rt', 'rp',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption',
]);

const VOID_TAGS = new Set(['br']);
const STRIP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math']);

const ESC_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
}

export function stripHtml(value) {
  return String(value ?? '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

export function isSafeUrl(url) {
  const s = String(url ?? '').trim().replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (!s) return false;
  if (s.startsWith('javascript:') || s.startsWith('vbscript:') || s.startsWith('data:text/html')) {
    return false;
  }
  return s.startsWith('./') || s.startsWith('#') || s.startsWith('https://') || s.startsWith('http://');
}

export function sanitizeHtml(input) {
  let raw = String(input ?? '');
  if (!raw) return '';

  for (const tag of STRIP_WITH_CONTENT) {
    const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    raw = raw.replace(re, '');
    const openRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    raw = raw.replace(openRe, '');
  }
  raw = raw.replace(/<!--[\s\S]*?-->/g, '');

  const out = [];
  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let lastIndex = 0;
  let match;

  while ((match = tagRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = raw.slice(lastIndex, match.index);
      out.push(textChunk.replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    }

    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const attrString = match[2] || '';
    const isClosing = fullTag.startsWith('</');

    if (ALLOWED_TAGS.has(tagName)) {
      if (isClosing) {
        if (!VOID_TAGS.has(tagName)) {
          out.push(`</${tagName}>`);
          if (tagName === 'table') {
            out.push('</div>');
          }
        }
      } else if (VOID_TAGS.has(tagName)) {
        out.push(`<${tagName}>`);
      } else if (tagName === 'table') {
        out.push('<div class="table-scroll"><table>');
      } else if (tagName === 'span') {
        const clsMatch = attrString.match(/\bclass\s*=\s*(?:"([a-zA-Z0-9 _-]+)"|'([a-zA-Z0-9 _-]+)'|([a-zA-Z0-9_-]+))/i);
        const cls = clsMatch ? (clsMatch[1] || clsMatch[2] || clsMatch[3] || '').trim() : '';
        if (cls && /^[a-zA-Z0-9 _-]+$/.test(cls)) {
          out.push(`<span class="${escapeHtml(cls)}">`);
        } else {
          out.push('<span>');
        }
      } else {
        out.push(`<${tagName}>`);
      }
    }

    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < raw.length) {
    out.push(raw.slice(lastIndex).replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  }

  return out.join('');
}

export function highlightPromptKeywords(html) {
  const safe = sanitizeHtml(html);
  return safe.replace(/\b(KHÔNG|SAI|ĐÚNG)\b/g, '<span class="kw-alert">$1</span>');
}
