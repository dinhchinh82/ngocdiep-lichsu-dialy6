/**
 * Hash-based SPA router safe for GitHub Pages subpath hosting (never causes 404 on reload/back).
 */

export function parseHash(hashStr = (typeof window !== 'undefined' ? window.location.hash : '')) {
  const clean = String(hashStr || '').replace(/^#\/?/, '').trim();
  if (!clean) return { name: 'home', param: null, query: {} };

  const [pathPart, queryPart] = clean.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  const query = {};
  if (queryPart) {
    for (const pair of queryPart.split('&')) {
      const [k, v] = pair.split('=');
      if (k) query[decodeURIComponent(k)] = decodeURIComponent(v || '');
    }
  }

  const head = segs[0] || 'home';
  const param = segs[1] ? decodeURIComponent(segs[1]) : null;
  const known = new Set([
    'home', 'units', 'unit', 'timeline', 'atlas', 'flashcards', 'concepts',
    'practice', 'exam', 'session', 'result', 'review', 'progress', 'settings',
  ]);
  return {
    name: known.has(head) ? head : 'home',
    param,
    query,
  };
}

export function navigate(routeHash) {
  const target = routeHash.startsWith('#') ? routeHash : `#/${routeHash.replace(/^\/+/, '')}`;
  if (typeof window === 'undefined') return;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

export function getNavHighlight(routeName) {
  if (['units', 'unit', 'flashcards', 'concepts'].includes(routeName)) return 'units';
  if (['exam', 'session'].includes(routeName)) return 'exam';
  if (['progress', 'result'].includes(routeName)) return 'progress';
  return routeName;
}
