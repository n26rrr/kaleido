export function fmtTime(sec: number | undefined): string {
  if (sec === undefined || !isFinite(sec) || sec < 0) return '–:––';
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

/** YouTube shouts some of its headings ("SIMILAR TO"). Says them normally; short names like SZA stay. */
export function calmCaps(s: string): string {
  if (s !== s.toUpperCase() || s === s.toLowerCase()) return s;
  const words = s.split(' ');
  if (words.length === 1 && s.length <= 4) return s;
  return words
    .map((w, i) => {
      const low = w.toLowerCase();
      if (i && SMALL.has(low)) return low;
      if (/[&0-9]/.test(w)) return w.replace(/(\d)S\b/, '$1s');
      return low.replace(/\p{L}/u, (c) => c.toUpperCase());
    })
    .join(' ');
}
