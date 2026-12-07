const tr = $('DD · Time window (9:30→now)').first().json;
const vm = (() => { try { return $('VM · Build VM summary').first().json; } catch { return {}; } })();
const dd = (() => { try { return $('DD · Aggregate for Slack').first().json; } catch { return {}; } })();
return [{
  json: {
    ...vm,
    ...dd,
    vmSheetName: vm.vmSheetName || tr.vm_sheet_tab || tr.today_label || $now.toFormat('yyyy-MM-dd'),
    vmDocUrl: vm.vmDocUrl || tr.vmDocUrl,
    ddTodaySheet: dd.ddTodaySheet || tr.today_label,
    ddDocUrl: dd.ddDocUrl || tr.ddDocUrl,
    slackChannel: dd.slackChannel || tr.slackChannel,
    runMode: dd.runMode || vm.runMode || tr.runMode,
    skipSheetWrites: dd.skipSheetWrites === true || tr.skipSheetWrites === true,
  },
}];