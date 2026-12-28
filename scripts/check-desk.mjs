// Checks data/desk.json before it is published. Run: node scripts/check-desk.mjs
// The app and the iPhone widget both read that file, so nothing is pushed unless this passes.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const path = new URL('../data/desk.json', import.meta.url);
const faults = [];
const need = (ok, msg) => { if (!ok) faults.push(msg); };
const d = JSON.parse(fs.readFileSync(path, 'utf8'));
let old = { catalysts: [], themes: [] };
try { old = JSON.parse(execFileSync('git', ['show', 'HEAD:data/desk.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch {}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
const daysAgo = (day) => (Date.parse(today) - Date.parse(day)) / 864e5;
const text = (v) => typeof v === 'string' && v.trim() !== '';
const realDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

need(!Number.isNaN(Date.parse(d.updatedAt)) && Date.parse(d.updatedAt) < Date.now() + 36e5, 'updatedAt is missing, unreadable or in the future');
need(text(d.headline) && text(d.summary), 'headline or summary is empty');
for (const k of ['macro', 'themes', 'catalysts']) need(Array.isArray(d[k]) && d[k].length, k + ' is empty');
for (const k of ['macro', 'themes', 'catalysts']) { const ids = (d[k] || []).map((x) => x.id); need(ids.every(text) && new Set(ids).size === ids.length, k + ' has a missing or repeated id'); }
for (const m of d.macro || []) need(text(m.label) && text(m.value) && text(m.asOf) && ['up', 'down', 'flat'].includes(m.dir), 'reading ' + m.id + ' lacks a label, value, asOf or dir');
for (const t of d.themes || []) need(text(t.title) && text(t.body) && ['headwind', 'tailwind', 'mixed'].includes(t.stance), 'theme ' + t.id + ' lacks a title, body or stance');
for (const c of d.catalysts || []) {
  need(realDay(c.date), c.id + ': bad date');
  need(text(c.title), c.id + ': no title');
  need(/^([01]\d|2[0-3]):[0-5]\d$|^99$/.test(c.sort), c.id + ': sort must be HH:MM or 99');
  need(['high', 'med', 'low'].includes(c.impact), c.id + ': impact must be high, med or low');
  need(/^https:\/\/\S+$/.test(c.src || '') && text(c.srcName), c.id + ': no https source');
  if (realDay(c.date) && c.date >= today) need(text(c.short) && c.short.length <= 18, c.id + ': needs a short name of up to 18 characters for the widget');
}
const now = new Set((d.catalysts || []).map((c) => c.id));
for (const c of old.catalysts || []) need(now.has(c.id) || daysAgo(c.date) > 90, c.id + ' was dropped: passed catalysts stay for 90 days, since your takes are tied to them');
const open = (d.catalysts || []).filter((c) => c.date < today && !c.outcome).map((c) => c.id);
if (open.length) console.log('note: passed with no outcome yet: ' + open.join(', '));
if (faults.length) { console.log('NOT OK\n- ' + faults.join('\n- ')); process.exit(1); }
console.log('OK: ' + d.catalysts.length + ' catalysts, ' + d.catalysts.filter((c) => c.date >= today).length + ' today or later');
