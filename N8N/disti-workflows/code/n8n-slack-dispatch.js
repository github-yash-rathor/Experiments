const staticData = $getWorkflowStaticData('global');
const tr = $('DD · Time window (9:30→now)').first().json;
const payload = $input.first().json;
const channel = tr.slackChannel || 'C06F519UBCN';
const today = tr.today_label;
const isManual = tr.runMode === 'manual';
let slackAction = 'post';
let slackOk = false;

try {
  if (!isManual && staticData.slackTs && staticData.slackDate === today) {
    const upd = await this.helpers.httpRequestWithAuthentication.call(this, 'slackApi', {
      method: 'POST',
      url: 'https://slack.com/api/chat.update',
      body: { channel, ts: staticData.slackTs, text: payload.text, attachments: JSON.stringify(payload.attachments) },
      json: true,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
    slackOk = upd.ok === true;
    slackAction = 'update';
  } else {
    const post = await this.helpers.httpRequestWithAuthentication.call(this, 'slackApi', {
      method: 'POST',
      url: 'https://slack.com/api/chat.postMessage',
      body: { channel, text: payload.text, attachments: payload.attachments },
      json: true,
    });
    slackOk = post.ok === true;
  slackAction = isManual ? 'post_manual' : 'post';
    if (!isManual && post.ok && post.ts) {
      staticData.slackTs = post.ts;
      staticData.slackDate = today;
    }
  }
  if (slackOk && !isManual) staticData.lastSuccessAt = new Date().toISOString();
} catch (e) {
  slackOk = false;
}

let sheetNote = '';
if (tr.skipSheetWrites) sheetNote = ' (manual run — sheet writes skipped)';
const text = payload.text + sheetNote;

return [{ json: { ...payload, text, slackOk, slackAction, channel } }];