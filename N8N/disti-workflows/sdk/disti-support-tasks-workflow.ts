import { workflow, node, trigger, merge, ifElse, sticky } from '@n8n/workflow-sdk';

const scheduleTrigger = trigger({
  name: 'Schedule Trigger',
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.2,
  position: [0, 0],
  config: {
    parameters: { rule: { interval: [{ triggerAtHour: 9, triggerAtMinute: 30 }] } },
  },
});

const manualTrigger = trigger({
  name: 'Manual Trigger',
  type: 'n8n-nodes-base.manualTrigger',
  version: 1,
  position: [0, 160],
});

const getManyIssues = node({
  name: 'Get many issues',
  type: 'n8n-nodes-base.jira',
  version: 1,
  position: [280, 80],
  config: {
    alwaysOutputData: true,
    credentials: { jiraSoftwareCloudOAuth2Api: { id: '4XyNzuYUBaj0XjHU', name: 'Jira SW Cloud account 2' } },
    parameters: {
      jiraVersion: 'cloudOAuth2',
      operation: 'getAll',
      returnAll: true,
      options: {
        jql:
          '(\n"Asset[Short text]" ~ "disti-product-manager"  \nOR "Asset[Short text]" ~ "disti-connector"  \nOR "Asset[Short text]" ~ "disti-microui"  \nOR "Asset[Short text]" ~ "shipping-connector" \n) \nAND status = Open',
      },
    },
  },
});

const classifyResults = node({
  name: 'Classify Results',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [504, 80],
  config: {
    parameters: {
      jsCode:
        "const real = items.filter((item) => item.json && item.json.key);\nif (real.length === 0) {\n  return [{ json: { hasTickets: false, ticketCount: 0 } }];\n}\nreturn real.map((item) => ({\n  json: { ...item.json, hasTickets: true, ticketCount: real.length },\n}));",
    },
  },
});

const hasTickets = ifElse({
  name: 'Has Tickets?',
  type: 'n8n-nodes-base.if',
  version: 2.4,
  position: [728, 80],
  config: {
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 4 },
        conditions: [
          {
            id: 'has-tickets',
            leftValue: '={{ $json.hasTickets }}',
            rightValue: true,
            operator: { type: 'boolean', operation: 'equals' },
          },
        ],
        combinator: 'and',
      },
      looseTypeValidation: true,
    },
  },
});

const createVmSheet = node({
  name: 'Create VM Sheet',
  type: 'n8n-nodes-base.googleSheets',
  version: 4.5,
  position: [952, -32],
  config: {
    executeOnce: true,
    credentials: { googleSheetsOAuth2Api: { id: '8k9tHJqfdnaiEfB7', name: 'Google Sheets account 2' } },
    parameters: {
      operation: 'create',
      documentId: { __rl: true, mode: 'id', value: '1JscjMVcuiWyp3fjdvFDIUHWrbNhoEBSXqv_B2tCpsUY', cachedResultName: 'IAAS- VM Tickets' },
      title: "={{ $now.format('yyyy-LLL-dd') }}",
      options: {},
    },
  },
});

const reuseJiraIssues = node({
  name: 'Reuse Jira Issues',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [1176, -32],
  config: {
    parameters: {
      jsCode: "const issues = $('Get many issues').all();\nif (!issues.length) return [];\nreturn issues;",
    },
  },
});

const cleanFields = node({
  name: 'Clean Fields',
  type: 'n8n-nodes-base.set',
  version: 2,
  position: [1400, -32],
  config: {
    parameters: {
      keepOnlySet: true,
      values: {
        string: [
          { name: 'Key', value: '={{$json["key"]}}' },
          { name: 'URL', value: '=https://appdirect.jira.com/browse/{{$json["key"]}}' },
          { name: 'Status', value: '={{$json["fields"]["status"]["name"]}}' },
          { name: 'Version', value: "={{ $json.fields.customfield_26150 ? $json.fields.customfield_26150.split('/').last().split(':').last() : '' }}" },
          { name: 'Service', value: "={{ $json.fields.customfield_26150 ? $json.fields.customfield_26150.split('/')[1] : '' }}" },
          { name: 'Summary', value: '={{$json["fields"]["summary"]}}' },
          { name: 'Created', value: "={{$json[\"fields\"][\"created\"].split('T').first()}}" },
        ],
      },
      options: {},
    },
  },
});

const sortVm = node({
  name: 'Sort VM Rows',
  type: 'n8n-nodes-base.sort',
  version: 1,
  position: [1624, -32],
  config: { parameters: { sortFieldsUi: { sortField: [{ fieldName: 'Service' }] }, options: {} } },
});

const saveVmSheet = node({
  name: 'Save VM to Google Sheets',
  type: 'n8n-nodes-base.googleSheets',
  version: 4.2,
  position: [1848, -32],
  config: {
    credentials: { googleSheetsOAuth2Api: { id: '8k9tHJqfdnaiEfB7', name: 'Google Sheets account 2' } },
    parameters: {
      operation: 'append',
      documentId: { __rl: true, value: '1JscjMVcuiWyp3fjdvFDIUHWrbNhoEBSXqv_B2tCpsUY', mode: 'list', cachedResultName: 'IAAS- VM Tickets' },
      sheetName: { __rl: true, value: "={{ $now.format('yyyy-LLL-dd') }}", mode: 'name' },
      columns: { mappingMode: 'autoMapInputData', value: {} },
      options: {},
    },
  },
});

const vmSummary = node({
  name: 'VM Summary',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [2072, 80],
  config: {
    parameters: {
      jsCode:
        "const vmSheetName = $now.format('yyyy-LLL-dd');\nconst vmDocUrl = 'https://docs.google.com/spreadsheets/d/1JscjMVcuiWyp3fjdvFDIUHWrbNhoEBSXqv_B2tCpsUY';\nlet rows = [];\ntry { rows = $('Clean Fields').all().map((i) => i.json).filter((j) => j.Key); } catch (e) {}\nif (!rows.length) {\n  const classified = $('Classify Results').first().json;\n  if (!classified.hasTickets) {\n    return [{ json: { vmCount: 0, vmByService: {}, vmSheetName, vmDocUrl, vmKeys: [], hasTickets: false } }];\n  }\n}\nconst byService = {};\nfor (const t of rows) {\n  const svc = t.Service || 'unknown';\n  (byService[svc] ||= []).push(t.Key);\n}\nreturn [{ json: { vmCount: rows.length, vmByService: byService, vmSheetName, vmDocUrl, vmKeys: rows.map((t) => t.Key), hasTickets: rows.length > 0 } }];",
    },
  },
});

const setTimeRanges = node({
  name: 'Set Time Ranges',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [280, 240],
  config: {
    parameters: {
      jsCode:
        "const now = new Date();\nconst startOfYesterday = new Date(now);\nstartOfYesterday.setDate(now.getDate() - 1);\nstartOfYesterday.setHours(0, 0, 0, 0);\nconst pad = (n) => String(n).padStart(2, '0');\nconst fmt = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());\nreturn [{ json: { yesterday_from: startOfYesterday.toISOString(), today_to: now.toISOString(), yesterday_label: fmt(startOfYesterday), today_label: fmt(now) } }];",
    },
  },
});

const datadogLogs = node({
  name: 'Datadog Logs',
  type: 'n8n-nodes-base.httpRequest',
  version: 4.4,
  position: [504, 240],
  config: {
    credentials: { datadogApi: { id: 'HnHyhLDuuoZzRXus', name: 'Datadog account' } },
    parameters: {
      method: 'POST',
      url: 'https://api.us3.datadoghq.com/api/v2/logs/events/search',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'datadogApi',
      sendBody: true,
      specifyBody: 'json',
      jsonBody:
        '={\n  "filter": {\n    "from": "{{ $json.yesterday_from }}",\n    "to": "{{ $json.today_to }}",\n    "query": "service:(imports-status-job OR disti-product-fetch-job OR disti-product-manager) status:error"\n  },\n  "sort": "timestamp",\n  "page": { "limit": 5000 }\n}',
      options: {},
    },
  },
});

const parseLogs = node({
  name: 'Parse Logs',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [728, 240],
  config: {
    parameters: {
      jsCode:
        "const data = $input.first().json.data || [];\nconst timeRanges = $('Set Time Ranges').first().json;\nreturn data.map((log) => {\n  const logTime = new Date(log.attributes.timestamp);\n  const from_ts = new Date(logTime.getTime() - 150000).getTime();\n  const to_ts = new Date(logTime.getTime() + 150000).getTime();\n  const env = log.attributes.tags?.find((t) => t.startsWith('env:'))?.replace('env:', '') || 'unknown';\n  const query = 'env:' + env + ' service:' + log.attributes.service;\n  const url = 'https://us3.datadoghq.com/logs?query=' + encodeURIComponent(query) + '&from_ts=' + from_ts + '&to_ts=' + to_ts + '&live=false';\n  const day = log.attributes.timestamp.split('T')[0];\n  return { json: { logId: log.id, timestamp: log.attributes.timestamp, status: log.attributes.status, environment: env, service: log.attributes.service, host: log.attributes.host, message: log.attributes.message, url, targetSheet: day === timeRanges.yesterday_label ? timeRanges.yesterday_label : timeRanges.today_label } };\n});",
    },
  },
});

const tagTodayLogs = node({
  name: 'Tag Today Logs',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [952, 304],
  config: {
    parameters: {
      jsCode:
        "const today = $('Set Time Ranges').first().json.today_label;\nreturn items.filter((i) => i.json.targetSheet === today && !i.json._empty).map((i) => ({ json: i.json }));",
    },
  },
});

const appendDdToday = node({
  name: 'Append Datadog Today',
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  position: [1176, 304],
  config: {
    credentials: { googleSheetsOAuth2Api: { id: '8k9tHJqfdnaiEfB7', name: 'Google Sheets account 2' } },
    parameters: {
      operation: 'append',
      documentId: { __rl: true, value: '1vbrhi5BzuzSNlf8qypeYoNWLkPkeWwrrwDUI02zNu14', mode: 'list', cachedResultName: 'DISTI-Support' },
      sheetName: { __rl: true, value: "={{ $('Set Time Ranges').first().json.today_label }}", mode: 'name' },
      columns: { mappingMode: 'autoMapInputData', value: {} },
      options: { handlingExtraData: 'insertInNewColumn', useAppend: true },
    },
  },
});

const ddSummary = node({
  name: 'DD Summary',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [2072, 240],
  config: {
    parameters: {
      jsCode:
        "const tr = $('Set Time Ranges').first().json;\nconst logs = $('Parse Logs').all().map((i) => i.json);\nconst today = logs.filter((l) => l.targetSheet === tr.today_label);\nconst yesterday = logs.filter((l) => l.targetSheet === tr.yesterday_label);\nconst ddDocUrl = 'https://docs.google.com/spreadsheets/d/1vbrhi5BzuzSNlf8qypeYoNWLkPkeWwrrwDUI02zNu14';\nconst byService = {};\nfor (const l of today) { const svc = l.service || 'unknown'; byService[svc] = (byService[svc] || 0) + 1; }\nconst samples = today.slice(0, 8).map((l) => ({ service: l.service, env: l.environment, message: String(l.message || '').slice(0, 120) }));\nreturn [{ json: { ddCountToday: today.length, ddCountYesterday: yesterday.length, ddTodaySheet: tr.today_label, ddYesterdaySheet: tr.yesterday_label, ddDocUrl, ddByService: byService, ddSamples: samples } }];",
    },
  },
});

const combineSummaries = merge({
  name: 'Merge VM and DD',
  type: 'n8n-nodes-base.merge',
  version: 3.2,
  position: [2296, 160],
  config: { parameters: { mode: 'combine', combineBy: 'combineByPosition', options: {} } },
});

const buildCombinedSlack = node({
  name: 'Build Combined Slack',
  type: 'n8n-nodes-base.code',
  version: 2,
  position: [2520, 160],
  config: {
    parameters: {
      jsCode:
        "const vm = $('VM Summary').first().json;\nconst dd = $('DD Summary').first().json;\nconst jiraBase = 'https://appdirect.jira.com/browse/';\nconst vmServiceLines = Object.keys(vm.vmByService || {}).sort((a, b) => (vm.vmByService[b]?.length || 0) - (vm.vmByService[a]?.length || 0)).map((s) => '• ' + s + ': ' + (vm.vmByService[s]?.length || 0)).join('\\n') || '_none_';\nconst vmKeyLine = (vm.vmKeys || []).slice(0, 8).map((k) => '<' + jiraBase + k + '|' + k + '>').join(', ') || '_none_';\nconst ddServiceLines = Object.keys(dd.ddByService || {}).sort((a, b) => (dd.ddByService[b] || 0) - (dd.ddByService[a] || 0)).map((s) => '• ' + s + ': ' + dd.ddByService[s]).join('\\n') || '_none_';\nconst ddSampleLines = (dd.ddSamples || []).map((s) => '• `' + s.service + '` (' + s.env + '): ' + s.message).join('\\n') || '_none today_';\nconst blocks = [\n  { type: 'header', text: { type: 'plain_text', text: 'DISTI support daily summary', emoji: true } },\n  { type: 'section', text: { type: 'mrkdwn', text: '*Open VM tickets:* ' + (vm.vmCount || 0) + '\\n*VM sheet tab:* `' + (vm.vmSheetName || 'n/a') + '` · <' + vm.vmDocUrl + '|IAAS- VM Tickets>' } },\n  { type: 'section', text: { type: 'mrkdwn', text: '*Sample VM keys*\\n' + vmKeyLine } },\n  { type: 'section', text: { type: 'mrkdwn', text: '*VM by service*\\n' + vmServiceLines } },\n  { type: 'divider' },\n  { type: 'section', text: { type: 'mrkdwn', text: '*Datadog errors (today):* ' + (dd.ddCountToday || 0) + ' · *yesterday window:* ' + (dd.ddCountYesterday || 0) + '\\n*DD sheet tab:* `' + (dd.ddTodaySheet || 'n/a') + '` · <' + dd.ddDocUrl + '|DISTI-Support>' } },\n  { type: 'section', text: { type: 'mrkdwn', text: '*Errors by service (today)*\\n' + ddServiceLines } },\n  { type: 'section', text: { type: 'mrkdwn', text: '*Sample errors*\\n' + ddSampleLines } },\n];\nconst color = (vm.vmCount || 0) > 0 || (dd.ddCountToday || 0) > 0 ? '#E8912D' : '#2EB67D';\nreturn [{ json: { text: '*DISTI support* · VM: ' + (vm.vmCount || 0) + ' · Datadog today: ' + (dd.ddCountToday || 0), attachments: [{ color, blocks }] } }];",
    },
  },
});

const notifySlack = node({
  name: 'Notify Slack',
  type: 'n8n-nodes-base.slack',
  version: 2.7,
  position: [2744, 160],
  config: {
    executeOnce: true,
    credentials: { slackApi: { id: 'YoZTyMrHwwzU9ovt', name: 'Slack account' } },
    parameters: {
      select: 'channel',
      channelId: { __rl: true, mode: 'id', value: 'C090CC2BU2F' },
      messageType: 'block',
      blocksUi: '={{ { channel: "C090CC2BU2F", text: $json.text, attachments: $json.attachments } }}',
      text: '={{ $json.text }}',
      otherOptions: { includeLinkToWorkflow: false, mrkdwn: true },
    },
  },
});

const setupNote = sticky({
  name: 'Setup note',
  position: [320, 400],
  config: {
    parameters: {
      content: '## DISTI_SUPPORT_TASKS\\nVM + Datadog → one Slack · 9:30 IST · C090CC2BU2F',
      height: 120,
      width: 400,
      color: 5,
    },
  },
});

export default workflow('disti-support-tasks', 'DISTI_SUPPORT_TASKS', {
  settings: { timezone: 'Asia/Kolkata', executionOrder: 'v1', availableInMCP: true },
})
  .add(scheduleTrigger)
  .to(getManyIssues)
  .add(scheduleTrigger)
  .to(setTimeRanges)
  .add(manualTrigger)
  .to(getManyIssues)
  .add(manualTrigger)
  .to(setTimeRanges)
  .add(getManyIssues)
  .to(classifyResults)
  .to(
    hasTickets
      .onTrue(createVmSheet.to(reuseJiraIssues).to(cleanFields).to(sortVm).to(saveVmSheet).to(vmSummary))
      .onFalse(vmSummary),
  )
  .add(setTimeRanges)
  .to(datadogLogs)
  .to(parseLogs)
  .to(tagTodayLogs)
  .to(appendDdToday)
  .add(parseLogs)
  .to(ddSummary)
  .add(vmSummary)
  .to(combineSummaries.input(0))
  .add(ddSummary)
  .to(combineSummaries.input(1))
  .add(combineSummaries)
  .to(buildCombinedSlack)
  .to(notifySlack)
  .add(setupNote);