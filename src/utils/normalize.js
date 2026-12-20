/**
 * Text normalization for typed answers.
 * Preserves Vietnamese diacritics (NFC, never strips accents).
 * Supports exact, casefold-trim, sentence-basic, number-unit, and japanese-kana.
 */

export function normalizeAnswer(value, mode = 'casefold-trim') {
  let raw = String(value ?? '');
  if (mode === 'japanese-kana') {
    return raw
      .normalize('NFKC')
      .replace(/[\s\u00a0\u3000]+/g, '')
      .replace(/[。．.]+$/g, '');
  }

  let s = raw.normalize('NFC').replace(/\u00a0/g, ' ').trim();
  s = s.replace(/\s+/g, ' ');

  if (mode === 'exact') {
    return s;
  }

  s = s.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"');

  if (mode === 'casefold-trim') {
    return s.toLowerCase();
  }

  if (mode === 'sentence-basic') {
    return s
      .toLowerCase()
      .replace(/[.!?]+$/g, '')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim();
  }

  if (mode === 'number-unit') {
    let nu = s.toLowerCase();
    // Standardize thousand separators like "3.400 km" or "3 400 km" vs decimal comma "2,5 cm"
    nu = nu.replace(/(\d)\.(\d{3})(?=\D|$)/g, '$1$2');
    nu = nu.replace(/(\d),(\d)/g, '$1.$2');
    // Normalize common scientific/geography units
    nu = nu
      .replace(/\bm3\b/g, 'm³')
      .replace(/\bm2\b/g, 'm²')
      .replace(/\bkm2\b/g, 'km²')
      .replace(/\bo\s*c\b/g, '°c')
      .replace(/độ\s*c\b/g, '°c')
      .replace(/º/g, '°')
      .replace(/\bgio\b/g, 'giờ')
      .replace(/\b(\d+(?:\.\d+)?)\s*h\b/g, '$1giờ')
      .replace(/\b(\d+(?:\.\d+)?)\s+([a-zà-ỹ°²³%]+)/gi, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
    return nu;
  }

  return s.toLowerCase();
}

export function countVietnameseWords(text) {
  const cleaned = String(text ?? '').normalize('NFC').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}
