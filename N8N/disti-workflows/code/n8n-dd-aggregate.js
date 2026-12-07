/** Slack sections: four Datadog queries (Product Fetch separate from DPM). */
const STREAM_ORDER = ['Product Fetch', 'DISTI-PRODUCT-MANAGER', 'DISTI-CONNECTOR', 'Shipping-connector'];

function slackStreamGroup(streamLabel) {
  const lb = streamLabel || '';
  if (lb === 'Product Fetch Job') return 'Product Fetch';
  if (lb === 'Import Job' || lb === 'DISTI-PRODUCT-MANAGER') return 'DISTI-PRODUCT-MANAGER';
  if (lb === 'DISTI-CONNECTOR') return 'DISTI-CONNECTOR';
  if (lb === 'Shipping-connector') return 'Shipping-connector';
  return 'Other';
}

/** Same rules as DD · Sheet output (env tag e.g. telstra.test.apse2 → Telstra test). */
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

const PRIORITY_ORDER = ['PROD', 'Telstra test', 'Comcast test', 'Shared test', 'Azr test'];

const PRIORITY_SLACK_LABEL = {
  PROD: 'PROD',
  'Telstra test': 'Telstra Test',
  'Comcast test': 'Comcast Test',
  'Shared test': 'Shared Test',
  'Azr test': 'Azr Test',
};

function slackPriorityTotalLine(sheetPriorityKey, totalLogs) {
  const label = PRIORITY_SLACK_LABEL[sheetPriorityKey] || sheetPriorityKey;
  return `${label} :: ${totalLogs}`;
}

const tr = $('DD · Time window (9:30→now)').first().json;
const parseItems = $('DD · Parse & tag streams').all().map((i) => i.json);
const meta = parseItems.find((j) => j._ddMeta) || {};
const parsed = parseItems.filter((j) => !j._empty && !j._ddMeta);

function msgKey(j) {
  return (j.streamLabel || '') + '|' + (j.service || '') + '|' + String(j.message || '').slice(0, 200);
}

const seenMsg = new Set();
const uniqueToday = [];
for (const j of parsed) {
  const key = msgKey(j);
  if (seenMsg.has(key)) continue;
  seenMsg.add(key);
  uniqueToday.push(j);
}

let newToday = [];
try {
  const sheetRows = $('DD · Sheet output').all().map((i) => i.json).filter((j) => !j._sheetSkip && j.Stream);
  newToday = sheetRows.filter((j) => j.Stream !== 'ALL CLEAR');
} catch (e) {
  newToday = [];
}

const byLabel = {};
for (const label of STREAM_ORDER) {
  byLabel[label] = { label, rawToday: 0, uniqueToday: 0, newToday: 0, issueLines: [] };
}

for (const l of parsed) {
  const lb = slackStreamGroup(l.streamLabel);
  if (byLabel[lb]) byLabel[lb].rawToday++;
}
for (const l of uniqueToday) {
  const lb = slackStreamGroup(l.streamLabel);
  if (byLabel[lb]) byLabel[lb].uniqueToday++;
}
for (const l of newToday) {
  const lb = slackStreamGroup(l.streamLabel || l.Stream);
  if (byLabel[lb]) byLabel[lb].newToday++;
}

for (const label of STREAM_ORDER) {
  const totalsByPriority = {};
  for (const pr of PRIORITY_ORDER) totalsByPriority[pr] = 0;

  for (const j of parsed) {
    if (slackStreamGroup(j.streamLabel) !== label) continue;
    const pr = sheetPriority(j.environment, j.host).Priority;
    totalsByPriority[pr] = (totalsByPriority[pr] || 0) + 1;
  }

  byLabel[label].issueLines = PRIORITY_ORDER.map((pr) =>
    slackPriorityTotalLine(pr, totalsByPriority[pr] || 0),
  );
}

return [{
  json: {
    streams: STREAM_ORDER.map((l) => ({ ...byLabel[l] })),
    ddRawToday: parsed.length,
    ddUniqueToday: uniqueToday.length,
    ddNewToday: newToday.length,
    ddTodaySheet: tr.today_label,
    ddWindowFrom: tr.window_from_label,
    ddWindowTo: tr.window_to_label,
    ddDocUrl: tr.ddDocUrl,
    ddSourcesExpected: meta.ddSourcesExpected ?? 4,
    ddSourcesOk: meta.ddSourcesOk ?? 0,
    ddSourcesFailed: meta.ddSourcesFailed ?? 0,
    ddSourcesComplete: meta.ddSourcesComplete === true,
    ddTruncated: meta.ddTruncated === true,
    runMode: tr.runMode,
    skipSheetWrites: tr.skipSheetWrites === true,
    slackChannel: tr.slackChannel,
  },
}];