function isJvmStartupNoise(message) {
  const m = String(message || '');
  if (!m) return false;
  const patterns = [
    /sun\.misc\.Unsafe/i,
    /terminally deprecated method.*sun\.misc\.Unsafe/i,
    /org\.apache\.kafka\.shaded\.com\.google\.protobuf\.UnsafeUtil/i,
    /Restricted methods will be blocked/i,
    /enable-native-access=ALL-UNNAMED/i,
    /java\.lang\.System::load/i,
    /com\.github\.luben\.zstd/i,
  ];
  return patterns.some((re) => re.test(m));
}

const tr = $('DD · Time window (9:30→now)').first().json;
const excl = tr.ddJvmQueryExclude || '';
const specs = [
  { stream: 'product_fetch', streamLabel: 'Product Fetch Job', query: 'service:disti-product-fetch-job status:error' + excl },
  { stream: 'dpm', streamLabel: 'DISTI-PRODUCT-MANAGER', query: 'service:disti-product-manager status:error' + excl },
  { stream: 'disti_connector', streamLabel: 'DISTI-CONNECTOR', query: 'service:disti-connector status:error' + excl },
  { stream: 'shipping', streamLabel: 'Shipping-connector', query: 'service:shipping-connector status:error' + excl },
];

const out = [];
let sourcesOk = 0;
let sourcesFailed = 0;
let anyTruncated = false;

for (const spec of specs) {
  let cursor;
  let pages = 0;
  const logs = [];
  try {
    do {
      pages++;
      const body = {
        filter: { from: tr.yesterday_from, to: tr.today_to, query: spec.query },
        sort: 'timestamp',
        page: { limit: 1000, ...(cursor ? { cursor } : {}) },
      };
      const res = await this.helpers.httpRequestWithAuthentication.call(this, 'datadogApi', {
        method: 'POST',
        url: 'https://api.us3.datadoghq.com/api/v2/logs/events/search',
        body,
        json: true,
      });
      const data = res.data || [];
      logs.push(...data);
      cursor = res.meta?.page?.after;
      if (data.length >= 1000) anyTruncated = true;
      if (pages > 20) {
        anyTruncated = true;
        break;
      }
    } while (cursor);
    sourcesOk++;
    for (const log of logs) {
      const msg = log.attributes?.message;
      if (isJvmStartupNoise(msg)) continue;
      const importHit = spec.stream === 'dpm' && /ImportPipelineRequested processing failed/i.test(String(msg || ''));
      const stream = importHit ? 'import_job' : spec.stream;
      const streamLabel = importHit ? 'Import Job' : spec.streamLabel;
      const logTime = new Date(log.attributes.timestamp);
      const from_ts = new Date(logTime.getTime() - 150000).getTime();
      const to_ts = new Date(logTime.getTime() + 150000).getTime();
      const env = log.attributes.tags?.find((t) => t.startsWith('env:'))?.replace('env:', '') || 'unknown';
      const q = 'env:' + env + ' service:' + log.attributes.service;
      const url = 'https://us3.datadoghq.com/logs?query=' + encodeURIComponent(q) + '&from_ts=' + from_ts + '&to_ts=' + to_ts + '&live=false';
      out.push({
        json: {
          logId: log.id,
          timestamp: log.attributes.timestamp,
          status: log.attributes.status,
          environment: env,
          service: log.attributes.service,
          host: log.attributes.host,
          message: msg,
          url,
          stream,
          streamLabel,
          targetSheet: tr.today_label,
        },
      });
    }
  } catch (e) {
    sourcesFailed++;
  }
}

const ddSourcesExpected = 4;
const ddSourcesComplete = sourcesOk === ddSourcesExpected && sourcesFailed === 0;
out.push({
  json: {
    _ddMeta: true,
    ddSourcesExpected,
    ddSourcesOk: sourcesOk,
    ddSourcesFailed: sourcesFailed,
    ddSourcesComplete,
    ddTruncated: anyTruncated,
    targetSheet: tr.today_label,
  },
});

if (out.length === 1) {
  return [{ json: { _empty: true, targetSheet: tr.today_label, _ddMeta: true, ddSourcesExpected, ddSourcesOk: sourcesOk, ddSourcesFailed: sourcesFailed, ddSourcesComplete, ddTruncated: anyTruncated } }];
}
return out;