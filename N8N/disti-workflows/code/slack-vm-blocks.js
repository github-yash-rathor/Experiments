const tr = $('DD · Time window (9:30→now)').first().json;
const vm = $input.first().json;

function sheetLink(url, label) {
  return url ? '<' + url + '|' + label + '>' : label;
}

const vmSheetName = tr.vm_sheet_tab || tr.today_label || vm.vmSheetName || $now.toFormat('yyyy-MM-dd');
const vmDocUrl = tr.vmDocUrl || vm.vmDocUrl;
const vmCount = vm.vmCount || 0;
const skipSheetWrites = tr.skipSheetWrites === true;

const blocks = [
  { type: 'header', text: { type: 'plain_text', text: 'DISTI support · VM tickets', emoji: true } },
  {
    type: 'section',
    text: {
      type: 'mrkdwn',
      text:
        '*Open VM tickets:* ' + vmCount + '\n' +
        '*VM sheet tab:* `' + vmSheetName + '` · ' + sheetLink(vmDocUrl, 'IAAS- VM Tickets'),
    },
  },
];

if (skipSheetWrites) {
  blocks.push({ type: 'divider' });
  blocks.push({
    type: 'section',
    text: { type: 'mrkdwn', text: '_Manual test — VM sheet writes skipped._' },
  });
}

if (vmCount > 0) {
  const jiraBase = 'https://appdirect.jira.com/browse/';
  const vmKeyLine = (vm.vmKeys || []).slice(0, 12).map((k) => '<' + jiraBase + k + '|' + k + '>').join(', ');
  const vmServiceLines = Object.keys(vm.vmByService || {})
    .sort((a, b) => (vm.vmByService[b]?.length || 0) - (vm.vmByService[a]?.length || 0))
    .map((s) => '• ' + s + ': ' + (vm.vmByService[s]?.length || 0))
    .join('\n');
  blocks.push({ type: 'divider' });
  blocks.push({
    type: 'section',
    text: { type: 'mrkdwn', text: '*Keys:* ' + vmKeyLine + '\n*By service:*\n' + vmServiceLines },
  });
} else if (!skipSheetWrites) {
  blocks.push({ type: 'divider' });
  blocks.push({
    type: 'section',
    text: { type: 'mrkdwn', text: '_No open VM tickets — logged on VM workbook tab `No VM`._' },
  });
}

const color = vmCount > 0 ? '#E8912D' : '#2EB67D';
const text = '*DISTI VM* · Open tickets: ' + vmCount;
return [{ json: { text, attachments: [{ color, blocks }], slackChannel: tr.slackChannel } }];