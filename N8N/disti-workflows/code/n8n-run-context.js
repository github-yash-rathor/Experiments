const nowDt = $now;
const staticData = $getWorkflowStaticData('global');
const isManual = $execution.mode === 'manual';
const vmDocId = '1JscjMVcuiWyp3fjdvFDIUHWrbNhoEBSXqv_B2tCpsUY';
const ddDocId = '1vbrhi5BzuzSNlf8qypeYoNWLkPkeWwrrwDUI02zNu14';
const slackChannel = 'C090CC2BU2F';

// Single daily tab name for IAAS-VM Tickets and DISTI-Support workbooks
const sheetTab = nowDt.toFormat('yyyy-MM-dd');
const runSlot = nowDt.set({ hour: 9, minute: 30, second: 0, millisecond: 0 });
let windowStart = runSlot.minus({ days: 1 });

if (staticData.lastSuccessAt && !isManual) {
  const { DateTime } = require('luxon');
  const last = DateTime.fromISO(staticData.lastSuccessAt);
  const cap = nowDt.minus({ hours: 72 });
  const candidate = last < cap ? cap : last;
  if (candidate < windowStart) windowStart = candidate;
}

const windowEnd = nowDt;
const runMode = isManual ? 'manual' : 'scheduled';
// Manual runs should still update sheets so Slack vs sheet can be validated in n8n.
const skipSheetWrites = false;

return [{
  json: {
    yesterday_from: windowStart.toISO(),
    today_to: windowEnd.toISO(),
    today_label: sheetTab,
    vm_sheet_tab: sheetTab,
    window_from_label: windowStart.toFormat('yyyy-MM-dd HH:mm') + ' IST',
    window_to_label: windowEnd.toFormat('yyyy-MM-dd HH:mm') + ' IST',
    runMode,
    skipSheetWrites,
    slackChannel,
    vmDocId,
    vmDocUrl: 'https://docs.google.com/spreadsheets/d/' + vmDocId,
    ddDocId,
    ddDocUrl: 'https://docs.google.com/spreadsheets/d/' + ddDocId,
    ddJvmQueryExclude: ' -"sun.misc.Unsafe" -"terminally deprecated method"',
  },
}];