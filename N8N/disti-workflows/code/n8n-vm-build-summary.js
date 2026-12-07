const tr = $('DD · Time window (9:30→now)').first().json;
const vmSheetName = tr.vm_sheet_tab || tr.today_label || $now.toFormat('yyyy-MM-dd');
const vmDocUrl = tr.vmDocUrl;
let rows = [];
try {
  rows = $('VM · Map ticket columns').all().map((i) => i.json).filter((j) => j.Key && j.Key !== 'NO VM TICKETS');
} catch (e) {}

if (!rows.length) {
  try {
    const issues = $('VM · Classify tickets').all().map((i) => i.json).filter((j) => j.key);
    for (const j of issues) {
      const asset = j.fields?.customfield_26150 || '';
      rows.push({
        Key: j.key,
        Service: asset ? String(asset).split('/')[1] || 'unknown' : 'unknown',
      });
    }
  } catch (e2) {}
}

if (!rows.length) {
  return [{ json: { vmCount: 0, vmByService: {}, vmSheetName, vmDocUrl, vmKeys: [], hasTickets: false, runMode: tr.runMode } }];
}

const byService = {};
for (const t of rows) {
  const svc = t.Service || 'unknown';
  (byService[svc] ||= []).push(t.Key);
}
return [{
  json: {
    vmCount: rows.length,
    vmByService: byService,
    vmSheetName,
    vmDocUrl,
    vmKeys: rows.map((t) => t.Key),
    hasTickets: true,
    runMode: tr.runMode,
  },
}];