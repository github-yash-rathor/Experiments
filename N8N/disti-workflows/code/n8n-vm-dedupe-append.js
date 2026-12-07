const tr = $('DD · Time window (9:30→now)').first().json;
if (tr.skipSheetWrites) return [];

const existing = new Set();
try {
  const rows = $('VM · Read today tab').all();
  for (const r of rows) {
    const k = r.json.Key || r.json.key;
    if (k) existing.add(String(k));
  }
} catch (e) {}

// Ticket rows live on Sort; Read only supplies existing keys for dedupe.
let tickets = [];
try {
  tickets = $('VM · Sort by service').all();
} catch (e) {
  tickets = $input.all();
}

const out = [];
for (const item of tickets) {
  const k = item.json.Key;
  if (!k || existing.has(String(k))) continue;
  out.push(item);
}
return out;