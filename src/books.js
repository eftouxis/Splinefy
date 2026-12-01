// 📚 Βιβλία — προσωπική λίστα του καθενός (στον δικό του χώρο): τι διαβάζω/ακούω, τι θέλω, τι τελείωσα, σημειώσεις
import * as store from './store.js';
import { today, norm } from './util.js';

export const me = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
export const ST = [['now', 'Τώρα'], ['want', 'Θέλω'], ['done', 'Τελείωσα'], ['drop', 'Το παράτησα']];
export const STL = Object.fromEntries(ST);
export const WANT = [['read', 'να το διαβάσω'], ['listen', 'να το ακούσω'], ['buy', 'να το αγοράσω']];
export const FMT = [['paper', '📖', 'Χαρτί'], ['ebook', '📱', 'E-book'], ['audio', '🎧', 'Ηχητικό']];
export const FI = Object.fromEntries(FMT.map(([k, i]) => [k, i]));

export const all = () => { const sp = me(); return sp ? store.records('book', [sp]) : []; };
export const get = (id) => all().find((b) => b.id === id) || null;
export async function save(id, f) { return store.put(me(), id || null, { type: 'book', ...f }); }
export async function remove(id) { await store.del(me(), id); }

/** πρόοδος 0..1 (σελίδες ή λεπτά) */
export function progress(b) {
  if (b.st === 'done') return 1;
  const n = (v) => (isAudio(b) ? mins(v) : Number(v)) || 0; const tot = n(b.len), at = n(b.at);
  return tot > 0 ? Math.max(0, Math.min(1, at / tot)) : null;
}
export const isAudio = (b) => b.fmt === 'audio';
/** «2:15:30» ή «135» → λεπτά */
export function mins(v) {
  const s = String(v ?? '').trim(); if (!s) return null;
  const p = s.split(':').map(Number); if (p.some((x) => Number.isNaN(x))) return null;
  return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0];
}
export const hm = (m) => { if (m == null) return ''; const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}ώ ${r}′` : `${r}′`; };

export function search(q) {
  const t = norm(q).trim(); if (!t) return [];
  const out = [];
  for (const b of all()) {
    const hay = [b.title, b.author, (b.tags || []).join(' '), b.summary, (b.points || []).join(' ')].map((x) => norm(x || '')).join(' ');
    const notes = (b.notes || []).filter((n) => norm(n.t || '').includes(t));
    if (hay.includes(t) || notes.length) out.push({ b, notes });
  }
  return out;
}
export const stars = () => all().flatMap((b) => (b.notes || []).filter((n) => n.star).map((n) => ({ b, n }))).sort((a, b) => ((a.n.d || '') < (b.n.d || '') ? 1 : -1));
export const tags = () => [...new Set(all().flatMap((b) => b.tags || []))].sort((a, b) => a.localeCompare(b, 'el'));

export function yearStats(Y = today().slice(0, 4)) {
  const done = all().filter((b) => b.st === 'done' && (b.end || '').startsWith(Y));
  const goal = Number(store.records('pref', [me()]).find((r) => r.id === 'bookgoal')?.[Y]) || 0;
  const audio = done.filter(isAudio).reduce((s, b) => s + (mins(b.len) || 0), 0);
  const pages = done.filter((b) => !isAudio(b)).reduce((s, b) => s + (Number(b.len) || 0), 0);
  const byM = Array(12).fill(0); for (const b of done) byM[Number(b.end.slice(5, 7)) - 1]++;
  const au = {}; for (const b of all().filter((x) => x.st === 'done' && x.author)) au[b.author] = (au[b.author] || 0) + 1;
  return { Y, done, goal, audio, pages, byM, authors: Object.entries(au).sort((a, b) => b[1] - a[1]).slice(0, 5) };
}
export async function setGoal(Y, n) { await store.put(me(), 'bookgoal', { type: 'pref', [Y]: n || null }); }

/** στοιχεία από ISBN (Google Books, μετά Open Library) — χρειάζεται ίντερνετ */
export async function lookup(isbn) {
  const code = String(isbn).replace(/[^\dX]/gi, '');
  try {
    const r = await (await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${code}`)).json();
    const v = r.items?.[0]?.volumeInfo;
    if (v) return { isbn: code, title: [v.title, v.subtitle].filter(Boolean).join(': '), author: (v.authors || []).join(', '), len: v.pageCount || null, cover: (v.imageLinks?.thumbnail || '').replace('http:', 'https:') || null, year: (v.publishedDate || '').slice(0, 4) || null };
  } catch (_) { /* */ }
  try {
    const r = await (await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${code}&format=json&jscmd=data`)).json();
    const v = r[`ISBN:${code}`];
    if (v) return { isbn: code, title: v.title, author: (v.authors || []).map((a) => a.name).join(', '), len: v.number_of_pages || null, cover: v.cover?.medium || null, year: String(v.publish_date || '').match(/\d{4}/)?.[0] || null };
  } catch (_) { /* */ }
  return { isbn: code };
}

/** αναζήτηση με ό,τι γράψεις (τίτλο ή συγγραφέα): εκδόσεις με εξώφυλλο, σελίδες, ISBN — Google Books (και μόνο ελληνικά), Open Library */
export async function find(term) {
  const t = String(term || '').trim(); if (!t) return [];
  const out = [];
  const gb = (v) => {
    const ids = v.industryIdentifiers || []; const isbn = (ids.find((i) => i.type === 'ISBN_13') || ids.find((i) => i.type === 'ISBN_10'))?.identifier || null;
    return { title: [v.title, v.subtitle].filter(Boolean).join(': '), author: (v.authors || []).join(', '), len: v.pageCount || null, isbn, year: (v.publishedDate || '').slice(0, 4) || null,
      pub: v.publisher || '', lang: v.language || '', cover: (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '').replace('http:', 'https:').replace('&edge=curl', '') || null };
  };
  const greek = /[α-ωάέήίόύώ]/i.test(t);
  const plain = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');     // χωρίς τόνους: οι βάσεις συχνά τα γράφουν αλλιώς
  const urls = [
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(t)}&maxResults=20&printType=books&langRestrict=el`,
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(t)}&maxResults=20&printType=books`,
    ...(greek ? [`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(plain)}&maxResults=20&printType=books`, `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(plain)}&maxResults=20`] : []),
  ];
  const ol = `https://openlibrary.org/search.json?q=${encodeURIComponent(t)}&limit=15&fields=title,author_name,number_of_pages_median,isbn,first_publish_year,cover_i,language`;
  const res = await Promise.allSettled([...urls.map((u) => fetch(u).then((r) => r.json())), fetch(ol).then((r) => r.json())]);
  res.slice(0, urls.length).forEach((r) => { if (r.status === 'fulfilled') for (const it of r.value.items || []) out.push(gb(it.volumeInfo || {})); });
  const o = res[urls.length]; if (o.status === 'fulfilled') for (const d of o.value.docs || []) out.push({ title: d.title, author: (d.author_name || []).join(', '), len: d.number_of_pages_median || null, isbn: (d.isbn || []).find((x) => x.startsWith('978960') || x.startsWith('960')) || (d.isbn || [])[0] || null, year: d.first_publish_year ? String(d.first_publish_year) : null, pub: '', lang: (d.language || []).includes('gre') ? 'el' : '', cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null });
  // ελληνικές εκδόσεις πρώτα (γλώσσα el ή ISBN 960…/978960…), μετά όσες έχουν εξώφυλλο, χωρίς διπλά
  const gr = (x) => x.lang === 'el' || /^(978)?960/.test(x.isbn || '') ? 1 : 0;
  const seen = new Set();
  return out.filter((x) => { const k = x.isbn || `${x.title}|${x.cover}`; if (!x.title || seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (greek ? gr(b) - gr(a) : 0) || !!b.cover - !!a.cover || gr(b) - gr(a)).slice(0, 15);
}
/** γεμίζει ό,τι λείπει (εξώφυλλο, σελίδες, ISBN, χρονιά) από την καλύτερη έκδοση */
export async function autofill(id) {
  const b = get(id); if (!b || !b.title) return false;
  const l = await find(`${b.title} ${b.author || ''}`); const x = l.find((c) => c.cover) || l[0]; if (!x) return false;
  const f = {};
  if (!b.cover && x.cover) f.cover = x.cover;
  if (!b.len && x.len && !isAudio(b)) f.len = x.len;
  if (!b.isbn && x.isbn) f.isbn = x.isbn;
  if (!b.year && x.year) f.year = x.year;
  if (!b.author && x.author) f.author = x.author;
  if (Object.keys(f).length) await save(id, f);
  return Object.keys(f).length > 0;
}
