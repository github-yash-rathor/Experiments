const tr = $('DD · Time window (9:30→now)').first().json;
const dd = $input.first().json;

function sheetLink(url, label) {
  return url ? '<' + url + '|' + label + '>' : label;
}

const total = dd.ddRawToday ?? 0;
const unique = dd.ddUniqueToday ?? 0;
const streams = dd.streams || [];
const skipSheetWrites = dd.skipSheetWrites === true || tr.skipSheetWrites === true;

const blocks = [
  { type: 'header', text: { type: 'plain_text', text: 'DISTI support · Datadog errors', emoji: true } },
];

if (skipSheetWrites) {
  blocks.push({
    type: 'section',
    text: { type: 'mrkdwn', text: '_Manual test — DD sheet writes skipped._' },
  });
  blocks.push({ type: 'divider' });
}
if (dd.ddTruncated) {
  blocks.push({
    type: 'section',
    text: { type: 'mrkdwn', text: ':warning: *Datadog results may be truncated* (page limit). Check DISTI-Support sheet and Datadog directly.' },
  });
  blocks.push({ type: 'divider' });
}
if (!dd.ddSourcesComplete) {
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: ':warning: *Datadog fetch incomplete* (' + (dd.ddSourcesOk || 0) + '/' + (dd.ddSourcesExpected || 4) + ' sources). Summary may be partial.',
    },
  });
  blocks.push({ type: 'divider' });
}

const summaryLead =
  total === 0 && unique === 0 && dd.ddSourcesComplete
    ? '*Datadog:* _All clear — no errors in tracked streams._\n'
    : '*Datadog error count*\n' +
      '• *Total issues:* ' + total + '\n' +
      '• *Unique issues:* ' + unique + '\n';

blocks.push({
  type: 'section',
  text: {
    type: 'mrkdwn',
    text:
      summaryLead +
      '*DD sheet tab:* `' + (dd.ddTodaySheet || tr.today_label || tr.vm_sheet_tab) + '` · ' +
      sheetLink(dd.ddDocUrl || tr.ddDocUrl, 'DISTI-Support'),
  },
});
blocks.push({ type: 'divider' });

function priorityLineCount(line) {
  const m = String(line || '').match(/::\s*(\d+)\s*$/);
  return m ? Number(m[1]) : 0;
}

for (const s of streams) {
  const raw = s.rawToday || 0;
  const uniq = s.uniqueToday || 0;
  let priorityBlock = '';
  if (raw > 0 || uniq > 0) {
    const lines = (s.issueLines || [])
      .filter((line) => priorityLineCount(line) > 0)
      .map((line) => '  ◦ ' + line)
      .join('\n');
    if (lines) priorityBlock = lines + '\n';
  }
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text:
        '*' + s.label + '*\n' +
        '• Total: *' + raw + '* · Unique: *' + uniq + '*\n' +
        priorityBlock,
    },
  });
}

function streamStat(label, field) {
  const s = streams.find((x) => x.label === label);
  return s?.[field] ?? 0;
}

const breakdown =
  '[PF: ' + streamStat('Product Fetch', 'uniqueToday') +
  ', DPM: ' + streamStat('DISTI-PRODUCT-MANAGER', 'uniqueToday') +
  ', DC: ' + streamStat('DISTI-CONNECTOR', 'uniqueToday') +
  ', SC: ' + streamStat('Shipping-connector', 'uniqueToday') + ']';

const color = unique > 0 ? '#E8912D' : '#2EB67D';
const text = '*DISTI Datadog* · *Total:* ' + total + ' · *Unique:* ' + unique + ' ' + breakdown;
return [{ json: { text, attachments: [{ color, blocks }], slackChannel: dd.slackChannel || tr.slackChannel } }];