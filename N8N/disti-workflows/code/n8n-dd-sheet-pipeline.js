const tr = $('DD · Time window (9:30→now)').first().json;
const today = tr.today_label;
const skip = tr.skipSheetWrites === true;

const NO_OF_OCCURRENCE = 'No of Occurrence';

const parseNode = 'DD · Parse & tag streams';
const parseItems = $(parseNode).all().map((i) => i.json);
const meta = parseItems.find((j) => j._ddMeta) || {};
const sourcesComplete = meta.ddSourcesComplete === true;

function msgKey(j) {
  return (j.streamLabel || '') + '|' + (j.service || '') + '|' + String(j.message || '').slice(0, 200);
}

/** Total matching log lines in the run window (1 → 1, 10 → 10). */
function occurrenceColumn(timesSeen) {
  const n = Number(timesSeen);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function occurrenceFromRow(j) {
  if (j == null) return undefined;
  if (j[NO_OF_OCCURRENCE] != null) return j[NO_OF_OCCURRENCE];
  if (j.duplicateCount != null) return j.duplicateCount;
  return undefined;
}

/** Append order: PROD → Telstra test → Comcast test → Shared test → Azr test. */
function sheetPriority(environment, host) {
  const e = String(environment || '').toLowerCase();
  const h = String(host || '').toLowerCase();
  const blob = `${e} ${h}`;

  const prodEnv = /(^|[.\-])(prod|prd)([.\-]|$)/.test(e) && !/product|prod-fetch|product-fetch/.test(e);
  const prodHost = /\.prod\.|\.prd\.|prod\.use|use.*\.prod\./.test(h);
  if (prodEnv || prodHost) return { Priority: 'PROD', _priorityRank: 0 };
  if (/telstra/.test(blob)) return { Priority: 'Telstra test', _priorityRank: 1 };
  if (/comcast/.test(blob)) return { Priority: 'Comcast test', _priorityRank: 2 };
  if (/shared\.test|shared-test/.test(blob)) return { Priority: 'Shared test', _priorityRank: 3 };
  if (/azr\.test|azr-test/.test(blob)) return { Priority: 'Azr test', _priorityRank: 4 };
  return { Priority: 'Shared test', _priorityRank: 3 };
}

const STREAM_RANK = {
  'DISTI-PRODUCT-MANAGER': 0,
  'Product Fetch Job': 0,
  'Import Job': 0,
  'DISTI-CONNECTOR': 1,
  'Shipping-connector': 2,
};
function streamRank(streamLabel) {
  return STREAM_RANK[streamLabel] ?? 9;
}

const counts = new Map();
for (const item of $('DD · Parse & tag streams').all()) {
  const j = item.json;
  if (j._ddMeta || j._empty) continue;
  const key = msgKey(j);
  counts.set(key, (counts.get(key) || 0) + 1);
}

const seenId = new Set();
const seenMsg = new Set();
const deduped = [];
for (const item of $('DD · Parse & tag streams').all()) {
  const j = item.json;
  if (j._ddMeta || j._empty) continue;
  if (j.logId && seenId.has(j.logId)) continue;
  const key = msgKey(j);
  if (seenMsg.has(key)) continue;
  if (j.logId) seenId.add(j.logId);
  seenMsg.add(key);
  deduped.push({ ...j, [NO_OF_OCCURRENCE]: occurrenceColumn(counts.get(key)) });
}

const parsed = parseItems.filter((j) => !j._empty && !j._ddMeta);

if (skip) {
  return [{
    json: {
      _sheetSkip: true,
      _aggregateSeed: { parsed, deduped, filtered: deduped, meta, sourcesComplete, sheetStatus: 'skipped_manual' },
    },
  }];
}

const existingRows = $('DD · Read today tab').all();
const existingIds = new Set(existingRows.map((r) => r.json.logId).filter(Boolean));
const hasAllClear = existingRows.some((r) => {
  const j = r.json;
  const stream = String(j.Stream || j.streamLabel || '');
  return stream === 'ALL CLEAR' || String(j.message || '').toLowerCase().includes('no errors in tracked');
});

const fp = (j) => String(j.logId || '') || [j.streamLabel, j.timestamp, String(j.message || '').slice(0, 200)].join('|');
const existingFp = new Set(existingRows.map((r) => fp(r.json)).filter((s) => s.length > 2));

let filtered = deduped.filter((j) => !existingIds.has(j.logId) && !existingFp.has(fp(j)));

filtered = filtered
  .map((j) => {
    const pr = sheetPriority(j.environment, j.host);
    return { ...j, ...pr };
  })
  .sort((a, b) => {
    if (a._priorityRank !== b._priorityRank) return a._priorityRank - b._priorityRank;
    const sr = streamRank(a.streamLabel) - streamRank(b.streamLabel);
    if (sr !== 0) return sr;
    return String(a.timestamp || '').localeCompare(String(b.timestamp || ''));
  });

if (filtered.length) {
  const sheetOps = [];
  for (const j of filtered) {
    const { targetSheet, _sheetSkip, stream, streamLabel, url, duplicateCount, _priorityRank, ...rest } = j;
    delete rest[NO_OF_OCCURRENCE];
    const safeUrl = String(url || '').replace(/"/g, '""');
    const row = {
      ...rest,
      Stream: streamLabel || stream || '',
      Priority: j.Priority,
      [NO_OF_OCCURRENCE]: occurrenceColumn(occurrenceFromRow(j) ?? duplicateCount),
    };
    if (safeUrl) row.URL = '=HYPERLINK("' + safeUrl + '", "DD-ISSUE (Click Here)")';
    sheetOps.push({ json: row });
  }
  return sheetOps;
}

if (parsed.length === 0 && !hasAllClear && sourcesComplete) {
  const now = new Date().toISOString();
  return [{
    json: {
      Stream: 'ALL CLEAR',
      timestamp: now,
      status: 'ok',
      environment: '—',
      service: '—',
      host: '—',
      message: 'No errors in tracked Datadog streams for run window ending ' + today + '.',
      Priority: '—',
      [NO_OF_OCCURRENCE]: 0,
    },
  }];
}

return [{ json: { _sheetSkip: true, sheetStatus: 'nothing_new', _aggregateSeed: { parsed, deduped, meta, sourcesComplete } } }];