const tr = $('DD · Time window (9:30→now)').first().json;
if (tr.skipSheetWrites) return [];

const runAt =
  $now.setZone(tr.timezone || 'Asia/Kolkata').toFormat('yyyy-MM-dd HH:mm:ss') + ' IST';
const message = 'No VM ticket found';

return [{
  json: {
    'Run at': runAt,
    Message: message,
    'Run mode': tr.runMode || 'scheduled',
    Details: 'DISTI_SUPPORT_TASKS: no open VM tickets matched Jira filter.',
  },
}];