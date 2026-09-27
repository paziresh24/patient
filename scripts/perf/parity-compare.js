// Compare two event-parity recordings. usage: node parity-compare.js base.json new.json
const fs = require('fs');
const load = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// Flatten Splunk payloads (single event, array batch, or {event}) into comparable records.
const flatten = e => {
  const body = e.body;
  const items = Array.isArray(body) ? body : body && Array.isArray(body.events) ? body.events : [body];
  return items.map(it => {
    const ev = (it && it.event) || it || {};
    const inner = ev.event || ev;
    const type = ev.type || ev.event_type || inner.type || (e.url.includes('seapi/stat') ? 'stat' : '?');
    const group = ev.group || ev.event_group || inner.event_group || '';
    return {
      phase: e.phase,
      key: `${e.channel}:${group}:${type}`,
      detail: [inner.query_id, inner.result_count, inner.card_data && inner.card_data.position, e.url.includes('seapi/stat') ? (it && it.route) : '']
        .filter(x => x !== undefined && x !== '')
        .join('|'),
    };
  });
};

// Events that are legitimately different per run (perf telemetry, timing).
const IGNORE = /route_transition|web_vital|nightbat|profile_ssr/;

const summarize = recs => {
  const m = {};
  for (const r of recs) {
    if (IGNORE.test(r.key)) continue;
    const k = `${r.phase} ${r.key}`;
    m[k] = (m[k] || 0) + 1;
  }
  return m;
};

const [a, b] = [load(process.argv[2]).flatMap(flatten), load(process.argv[3]).flatMap(flatten)];
const [sa, sb] = [summarize(a), summarize(b)];
const keys = [...new Set([...Object.keys(sa), ...Object.keys(sb)])].sort();
let diffs = 0;
console.log('phase / channel:group:type'.padEnd(78), 'base', ' new');
for (const k of keys) {
  const same = sa[k] === sb[k];
  if (!same) diffs++;
  console.log(`${same ? ' ' : '≠'} ${k.padEnd(76)} ${String(sa[k] || 0).padStart(4)} ${String(sb[k] || 0).padStart(4)}`);
}
// Payload identity for the events the owner cares about
const pick = (recs, re) => recs.filter(r => re.test(r.key) && /^back/.test(r.phase)).map(r => `${r.phase} ${r.key} ${r.detail}`);
const re = /search_view|search_card_view|stat/;
const pa = pick(a, re);
const pb = pick(b, re);
console.log(`\nBack-phase search events: base=${pa.length} new=${pb.length}`);
console.log(`\n${diffs} differing rows`);
