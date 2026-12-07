function isJvmStartupNoise(message) {
  const m = String(message || '');
  if (!m) return false;
  const patterns = [/sun\.misc\.Unsafe/i,/terminally deprecated method.*sun\.misc\.Unsafe/i,/org\.apache\.kafka\.shaded\.com\.google\.protobuf\.UnsafeUtil/i,/Restricted methods will be blocked/i,/enable-native-access=ALL-UNNAMED/i,/java\.lang\.System::load/i,/com\.github\.luben\.zstd/i];
  return patterns.some((re) => re.test(m));
}

const tr = $('DD · Time window (9:30→now)').first().json;
const specs = [
  { stream: 'product_fetch', streamLabel: 'Product Fetch Job' },
  { stream: 'dpm', streamLabel: 'DISTI-PRODUCT-MANAGER' },
  { stream: 'disti_connector', streamLabel: 'DISTI-CONNECTOR' },
  { stream: 'shipping', streamLabel: 'Shipping-connector' },
];

function inputIndex(item, fallback) {
  const p = item.pairedItem;
  if (p == null) return fallback;
  if (Array.isArray(p)) {
    const inp = p[0]?.input;
    return inp == null ? fallback : inp;
  }
  return p.input == null ? fallback : p.input;
}

const responses = $input.all();
const out = [];
let sourcesOk = 0;
let sourcesFailed = 0;

responses.forEach((item, i) => {
  const idx = inputIndex(item, i);
  const spec = specs[idx];
  if (!spec) {
    sourcesFailed++;
    return;
  }
  const body = item.json || {};
  if (body.error || body.errors) {
    sourcesFailed++;
    return;
  }
  const data = body.data;
  if (!Array.isArray(data)) {
    sourcesFailed++;
    return;
  }
  sourcesOk++;
  for (const log of data) {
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
});

const ddSourcesExpected = specs.length;
out.push({
  json: {
    _ddMeta: true,
    ddSourcesExpected,
    ddSourcesOk: sourcesOk,
    ddSourcesFailed: sourcesFailed,
    ddSourcesComplete: sourcesOk === ddSourcesExpected && sourcesFailed === 0,
    targetSheet: tr.today_label,
  },
});

if (out.length === 1) {
  return [{ json: { _empty: true, targetSheet: tr.today_label, _ddMeta: true, ddSourcesExpected, ddSourcesOk: sourcesOk, ddSourcesFailed: sourcesFailed, ddSourcesComplete: sourcesOk === ddSourcesExpected } }];
}
return out;