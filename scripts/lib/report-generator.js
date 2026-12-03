import { ENDPOINT_METRIC_DEFS } from './config.js';

function num(value, fallback = 0) {
  return typeof value === 'number' && !Number.isNaN(value) ? value : fallback;
}

function fmt(value, decimals = 2) {
  return num(value, 0).toFixed(decimals);
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function padRight(str, len) {
  const s = String(str);
  return s.length >= len ? s : s + ' '.repeat(len - s.length);
}

function padLeft(str, len) {
  const s = String(str);
  return s.length >= len ? s : ' '.repeat(len - s.length) + s;
}

function collectThresholds(data) {
  const list = [];
  const metrics = data.metrics || {};
  for (const metricName of Object.keys(metrics)) {
    const metric = metrics[metricName];
    if (metric && metric.thresholds) {
      for (const expr of Object.keys(metric.thresholds)) {
        const result = metric.thresholds[expr];
        list.push({
          metric: metricName,
          expression: expr,
          ok: Boolean(result && result.ok),
        });
      }
    }
  }
  return list;
}

function collectChecks(data) {
  const checks = [];
  function walkGroup(group) {
    if (!group) return;
    if (Array.isArray(group.checks)) {
      for (const c of group.checks) {
        const passes = num(c.passes, 0);
        const fails = num(c.fails, 0);
        const total = passes + fails;
        const rate = total > 0 ? (passes / total) * 100 : 0;
        checks.push({
          name: c.name,
          passes,
          fails,
          total,
          rate,
        });
      }
    }
    if (Array.isArray(group.groups)) {
      for (const child of group.groups) {
        walkGroup(child);
      }
    }
  }
  walkGroup(data.root_group);
  return checks;
}

function extractCoreStats(data) {
  const m = data.metrics || {};
  const httpReqs = m.http_reqs ? m.http_reqs.values || {} : {};
  const httpReqFailed = m.http_req_failed ? m.http_req_failed.values || {} : {};
  const httpDur = m.http_req_duration ? m.http_req_duration.values || {} : {};
  const checksMetric = m.checks ? m.checks.values || {} : {};
  const iters = m.iterations ? m.iterations.values || {} : {};
  const vusMax = m.vus_max ? m.vus_max.values || {} : {};
  const dataRecv = m.data_received ? m.data_received.values || {} : {};
  const dataSent = m.data_sent ? m.data_sent.values || {} : {};
  const status200 = num(m.http_status_200 ? m.http_status_200.values?.count : 0, 0);
  const status429 = num(m.http_status_429 ? m.http_status_429.values?.count : 0, 0);
  const statusOther = num(m.http_status_other ? m.http_status_other.values?.count : 0, 0);

  const durationSec =
    data.state && typeof data.state.testRunDurationMs === 'number'
      ? data.state.testRunDurationMs / 1000
      : 0;

  const totalReqs = num(httpReqs.count, 0);
  const rps = num(httpReqs.rate, 0);
  const failedRatePct = num(httpReqFailed.rate, 0) * 100;
  const failedCount = num(httpReqFailed.passes, 0);
  const successCount = Math.max(0, totalReqs - failedCount);

  const checksPassed = num(checksMetric.passes, 0);
  const checksFailed = num(checksMetric.fails, 0);
  const checksRatePct = num(checksMetric.rate, 0) * 100;

  const endpoints = ENDPOINT_METRIC_DEFS.map((def) => {
    const metric = m[def.key] ? m[def.key].values || {} : {};
    return {
      key: def.key,
      label: def.label,
      description: def.description,
      min: num(metric.min, 0),
      avg: num(metric.avg, 0),
      med: num(metric.med, 0),
      p90: num(metric['p(90)'], 0),
      p95: num(metric['p(95)'], 0),
      p99: num(metric['p(99)'], 0),
      max: num(metric.max, 0),
    };
  });

  return {
    durationSec,
    totalReqs,
    rps,
    failedRatePct,
    failedCount,
    successCount,
    checksPassed,
    checksFailed,
    checksRatePct,
    iterations: num(iters.count, 0),
    vusMax: num(vusMax.max || vusMax.value, 0),
    dataReceivedKB: num(dataRecv.count, 0) / 1024,
    dataSentKB: num(dataSent.count, 0) / 1024,
    status200,
    status429,
    statusOther,
    duration: {
      min: num(httpDur.min, 0),
      med: num(httpDur.med, 0),
      avg: num(httpDur.avg, 0),
      p90: num(httpDur['p(90)'], 0),
      p95: num(httpDur['p(95)'], 0),
      p99: num(httpDur['p(99)'], 0),
      max: num(httpDur.max, 0),
    },
    endpoints,
    thresholds: collectThresholds(data),
    checks: collectChecks(data),
  };
}

export function generateConsoleSummary(data, meta) {
  const s = extractCoreStats(data);
  const lines = [];
  lines.push('================================================================================');
  lines.push(`  REPORTE DE PERFORMANCE k6 — ${meta.title}`);
  lines.push(`  API Evaluada: ${meta.targetUrl || 'https://rickandmortyapi.com/api'}`);
  lines.push(`  Fecha: ${new Date().toISOString()}`);
  lines.push('================================================================================');
  lines.push('');
  lines.push('RESUMEN EJECUTIVO');
  lines.push(`  Duración total         : ${fmt(s.durationSec, 2)} s`);
  lines.push(`  VUs máximos            : ${s.vusMax}`);
  lines.push(`  Iteraciones            : ${s.iterations}`);
  lines.push(`  Solicitudes totales    : ${s.totalReqs} (Exitosas: ${s.successCount} | Fallidas: ${s.failedCount})`);
  lines.push(`  Códigos HTTP           : 200 OK: ${s.status200} | 429 Rate Limit: ${s.status429} | Otros: ${s.statusOther}`);
  lines.push(`  Throughput (req/s)     : ${fmt(s.rps, 2)} req/s`);
  lines.push(`  Tasa de error HTTP     : ${fmt(s.failedRatePct, 2)} %`);
  lines.push(`  Checks aprobados       : ${s.checksPassed}/${s.checksPassed + s.checksFailed} (${fmt(s.checksRatePct, 2)} %)`);
  lines.push(`  Datos recibidos/env.   : ${fmt(s.dataReceivedKB, 1)} KB / ${fmt(s.dataSentKB, 1)} KB`);
  lines.push('');
  lines.push('TIEMPOS DE RESPUESTA HTTP GLOBALES (ms)');
  lines.push(
    `  Min: ${fmt(s.duration.min)} | Med (p50): ${fmt(s.duration.med)} | Avg: ${fmt(s.duration.avg)} | p90: ${fmt(s.duration.p90)} | p95: ${fmt(s.duration.p95)} | p99: ${fmt(s.duration.p99)} | Max: ${fmt(s.duration.max)}`
  );
  lines.push('');
  lines.push('RENDIMIENTO POR ENDPOINT (ms)');
  lines.push(
    `  ${padRight('Endpoint', 30)} ${padLeft('Min', 8)} ${padLeft('Avg', 8)} ${padLeft('Med', 8)} ${padLeft('p90', 8)} ${padLeft('p95', 8)} ${padLeft('Max', 8)}`
  );
  lines.push(`  ${'-'.repeat(80)}`);
  for (const ep of s.endpoints) {
    lines.push(
      `  ${padRight(ep.label, 30)} ${padLeft(fmt(ep.min), 8)} ${padLeft(fmt(ep.avg), 8)} ${padLeft(fmt(ep.med), 8)} ${padLeft(fmt(ep.p90), 8)} ${padLeft(fmt(ep.p95), 8)} ${padLeft(fmt(ep.max), 8)}`
    );
  }
  lines.push('');
  if (s.thresholds.length > 0) {
    lines.push('UMBRALES (THRESHOLDS)');
    for (const th of s.thresholds) {
      const badge = th.ok ? '[PASS]' : '[FAIL]';
      lines.push(`  ${badge} ${th.metric}: ${th.expression}`);
    }
    lines.push('');
  }
  lines.push('================================================================================');
  return lines.join('\n') + '\n';
}

export function generatePercentilesSvg(data, meta) {
  const s = extractCoreStats(data);
  const items = [
    { label: 'Min', value: s.duration.min, color: '#0ea5e9' },
    { label: 'Med (p50)', value: s.duration.med, color: '#0284c7' },
    { label: 'Avg', value: s.duration.avg, color: '#2563eb' },
    { label: 'p90', value: s.duration.p90, color: '#7c3aed' },
    { label: 'p95', value: s.duration.p95, color: '#d97706' },
    { label: 'p99', value: s.duration.p99, color: '#ea580c' },
    { label: 'Max', value: s.duration.max, color: '#dc2626' },
  ];

  const width = 760;
  const height = 380;
  const margin = { top: 68, right: 32, bottom: 56, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const maxVal = Math.max(100, ...items.map((i) => i.value)) * 1.15;
  const ticks = 5;
  const barStep = plotW / items.length;
  const barW = Math.min(54, barStep * 0.58);

  let gridSvg = '';
  for (let i = 0; i <= ticks; i++) {
    const val = (maxVal / ticks) * i;
    const y = margin.top + plotH - (val / maxVal) * plotH;
    gridSvg += `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${width - margin.right}" y2="${y.toFixed(1)}" stroke="#e5e7eb" stroke-width="1"/>`;
    gridSvg += `<text x="${margin.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#4b5563">${Math.round(val)} ms</text>`;
  }

  let barsSvg = '';
  items.forEach((item, idx) => {
    const cx = margin.left + barStep * idx + barStep / 2;
    const x = cx - barW / 2;
    const barH = Math.max(2, (item.value / maxVal) * plotH);
    const y = margin.top + plotH - barH;
    barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${item.color}"/>`;
    barsSvg += `<text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">${fmt(item.value, 1)} ms</text>`;
    barsSvg += `<text x="${cx.toFixed(1)}" y="${margin.top + plotH + 22}" text-anchor="middle" font-size="12" font-weight="600" fill="#374151">${escapeXml(item.label)}</text>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(meta.title)} - Percentiles">
  <rect width="${width}" height="${height}" rx="12" fill="#ffffff" stroke="#d0d7de" stroke-width="1.5"/>
  <text x="${margin.left}" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="700" fill="#111827">${escapeXml(meta.title)} — Distribución de Latencia HTTP</text>
  <text x="${margin.left}" y="50" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#6b7280">Solicitudes: ${s.totalReqs} | Throughput: ${fmt(s.rps, 2)} req/s | Errores: ${fmt(s.failedRatePct, 2)}%</text>
  <g font-family="Segoe UI, Arial, sans-serif">
    ${gridSvg}
    <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.2"/>
    <line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.2"/>
    ${barsSvg}
  </g>
</svg>
`;
}

export function generateEndpointsSvg(data, meta) {
  const s = extractCoreStats(data);
  const eps = s.endpoints;

  const width = 760;
  const height = 400;
  const margin = { top: 76, right: 32, bottom: 72, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const maxVal = Math.max(100, ...eps.map((e) => Math.max(e.avg, e.p95))) * 1.18;
  const ticks = 5;
  const groupW = plotW / eps.length;
  const barW = Math.min(30, groupW * 0.28);
  const gap = 6;

  let gridSvg = '';
  for (let i = 0; i <= ticks; i++) {
    const val = (maxVal / ticks) * i;
    const y = margin.top + plotH - (val / maxVal) * plotH;
    gridSvg += `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${width - margin.right}" y2="${y.toFixed(1)}" stroke="#e5e7eb" stroke-width="1"/>`;
    gridSvg += `<text x="${margin.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#4b5563">${Math.round(val)} ms</text>`;
  }

  let barsSvg = '';
  eps.forEach((ep, idx) => {
    const cx = margin.left + groupW * idx + groupW / 2;
    const xAvg = cx - barW - gap / 2;
    const xP95 = cx + gap / 2;
    const hAvg = Math.max(2, (ep.avg / maxVal) * plotH);
    const hP95 = Math.max(2, (ep.p95 / maxVal) * plotH);
    const yAvg = margin.top + plotH - hAvg;
    const yP95 = margin.top + plotH - hP95;

    barsSvg += `<rect x="${xAvg.toFixed(1)}" y="${yAvg.toFixed(1)}" width="${barW.toFixed(1)}" height="${hAvg.toFixed(1)}" rx="4" fill="#2563eb"/>`;
    barsSvg += `<text x="${(xAvg + barW / 2).toFixed(1)}" y="${(yAvg - 6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#1e40af">${fmt(ep.avg, 0)}</text>`;

    barsSvg += `<rect x="${xP95.toFixed(1)}" y="${yP95.toFixed(1)}" width="${barW.toFixed(1)}" height="${hP95.toFixed(1)}" rx="4" fill="#f59e0b"/>`;
    barsSvg += `<text x="${(xP95 + barW / 2).toFixed(1)}" y="${(yP95 - 6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#b45309">${fmt(ep.p95, 0)}</text>`;

    const shortLabel = ep.label.replace('GET ', '');
    barsSvg += `<text x="${cx.toFixed(1)}" y="${margin.top + plotH + 22}" text-anchor="middle" font-size="11" font-weight="600" fill="#374151">${escapeXml(shortLabel)}</text>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(meta.title)} - Endpoints">
  <rect width="${width}" height="${height}" rx="12" fill="#ffffff" stroke="#d0d7de" stroke-width="1.5"/>
  <text x="${margin.left}" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="700" fill="#111827">${escapeXml(meta.title)} — Latencia por Endpoint (Avg vs p95)</text>
  <g font-family="Segoe UI, Arial, sans-serif" font-size="12">
    <rect x="${margin.left}" y="44" width="12" height="12" rx="3" fill="#2563eb"/>
    <text x="${margin.left + 18}" y="54" fill="#374151">Promedio (Avg ms)</text>
    <rect x="${margin.left + 150}" y="44" width="12" height="12" rx="3" fill="#f59e0b"/>
    <text x="${margin.left + 168}" y="54" fill="#374151">Percentil 95 (p95 ms)</text>
  </g>
  <g font-family="Segoe UI, Arial, sans-serif">
    ${gridSvg}
    <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.2"/>
    <line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.2"/>
    ${barsSvg}
  </g>
</svg>
`;
}

export function generateHtmlReport(data, meta) {
  const s = extractCoreStats(data);
  const percentilesSvg = generatePercentilesSvg(data, meta).replace(/<\?xml[^?]*\?>\s*/i, '');
  const endpointsSvg = generateEndpointsSvg(data, meta).replace(/<\?xml[^?]*\?>\s*/i, '');

  const slowestEp = s.endpoints.reduce((a, b) => (b.avg > a.avg ? b : a), s.endpoints[0]);
  const fastestEp = s.endpoints.reduce((a, b) => (b.avg < a.avg ? b : a), s.endpoints[0]);

  const thresholdsRows =
    s.thresholds.length > 0
      ? s.thresholds
          .map(
            (th) => `
      <tr>
        <td><code>${escapeXml(th.metric)}</code></td>
        <td><code>${escapeXml(th.expression)}</code></td>
        <td><span class="badge ${th.ok ? 'pass' : 'fail'}">${th.ok ? 'PASS' : 'FAIL'}</span></td>
      </tr>`
          )
          .join('')
      : '<tr><td colspan="3">Sin thresholds configurados</td></tr>';

  const checksRows = s.checks
    .map(
      (c) => `
      <tr>
        <td>${escapeXml(c.name)}</td>
        <td>${c.passes}</td>
        <td>${c.fails}</td>
        <td><span class="badge ${c.fails === 0 ? 'pass' : 'warn'}">${fmt(c.rate, 2)}%</span></td>
      </tr>`
    )
    .join('');

  const endpointRows = s.endpoints
    .map(
      (ep) => `
      <tr>
        <td><strong><code>${escapeXml(ep.label)}</code></strong><br><small>${escapeXml(ep.description)}</small></td>
        <td>${fmt(ep.min)}</td>
        <td>${fmt(ep.avg)}</td>
        <td>${fmt(ep.med)}</td>
        <td>${fmt(ep.p90)}</td>
        <td>${fmt(ep.p95)}</td>
        <td>${fmt(ep.p99)}</td>
        <td>${fmt(ep.max)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(meta.title)} — Reporte k6</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --accent: #2563eb;
      --pass-bg: #dcfce7;
      --pass-fg: #166534;
      --fail-bg: #fee2e2;
      --fail-fg: #991b1b;
      --warn-bg: #fef3c7;
      --warn-fg: #92400e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    header {
      background: linear-gradient(135deg, #0f172a, #1e3a8a);
      color: #ffffff;
      padding: 26px 28px;
      border-radius: 14px;
      margin-bottom: 22px;
    }
    header h1 { margin: 0 0 6px; font-size: 1.65rem; }
    header p { margin: 0; color: #cbd5e1; font-size: 0.95rem; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }
    .kpi {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .kpi .label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi .value { font-size: 1.55rem; font-weight: 700; margin-top: 4px; color: var(--text); }
    .kpi .sub { font-size: 0.82rem; color: var(--muted); margin-top: 2px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px 22px;
      margin-bottom: 20px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .card h2 { margin: 0 0 14px; font-size: 1.15rem; color: var(--text); }
    .charts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(460px, 1fr));
      gap: 18px;
      margin-bottom: 20px;
    }
    .chart-wrap svg { width: 100%; height: auto; display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); text-align: left; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    td small { color: var(--muted); }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 5px; font-size: 0.85em; }
    .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 0.78rem; font-weight: 700; }
    .pass { background: var(--pass-bg); color: var(--pass-fg); }
    .fail { background: var(--fail-bg); color: var(--fail-fg); }
    .warn { background: var(--warn-bg); color: var(--warn-fg); }
    ul { margin: 0; padding-left: 20px; }
    li { margin-bottom: 6px; }
    footer { text-align: center; color: var(--muted); font-size: 0.82rem; margin-top: 24px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>${escapeXml(meta.title)}</h1>
      <p>${escapeXml(meta.subtitle || 'Pruebas de Rendimiento con Grafana k6')} · API: <strong>${escapeXml(meta.targetUrl || 'https://rickandmortyapi.com/api')}</strong> · Generado: ${new Date().toISOString()}</p>
    </header>

    <section class="kpis">
      <div class="kpi">
        <div class="label">Solicitudes Totales</div>
        <div class="value">${s.totalReqs}</div>
        <div class="sub">${s.iterations} iteraciones · ${s.vusMax} VUs máx.</div>
      </div>
      <div class="kpi">
        <div class="label">Throughput</div>
        <div class="value">${fmt(s.rps, 2)} req/s</div>
        <div class="sub">Duración: ${fmt(s.durationSec, 1)} s</div>
      </div>
      <div class="kpi">
        <div class="label">Latencia Promedio / p95</div>
        <div class="value">${fmt(s.duration.avg, 1)} ms</div>
        <div class="sub">p95: ${fmt(s.duration.p95, 1)} ms · p99: ${fmt(s.duration.p99, 1)} ms</div>
      </div>
      <div class="kpi">
        <div class="label">Tasa de Error HTTP</div>
        <div class="value">${fmt(s.failedRatePct, 2)}%</div>
        <div class="sub">${s.failedCount} fallidas de ${s.totalReqs}</div>
      </div>
      <div class="kpi">
        <div class="label">Códigos HTTP</div>
        <div class="value">${s.status200} OK</div>
        <div class="sub">429 Rate Limit: ${s.status429} · Otros: ${s.statusOther}</div>
      </div>
      <div class="kpi">
        <div class="label">Checks Aprobados</div>
        <div class="value">${fmt(s.checksRatePct, 2)}%</div>
        <div class="sub">${s.checksPassed} OK · ${s.checksFailed} fallos</div>
      </div>
    </section>

    <section class="charts-grid">
      <div class="card chart-wrap">
        ${percentilesSvg}
      </div>
      <div class="card chart-wrap">
        ${endpointsSvg}
      </div>
    </section>

    <section class="card">
      <h2>Métricas Globales de Tiempo de Respuesta HTTP (ms)</h2>
      <table>
        <thead>
          <tr><th>Mínimo</th><th>Mediana (p50)</th><th>Promedio</th><th>p90</th><th>p95</th><th>p99</th><th>Máximo</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>${fmt(s.duration.min)} ms</td>
            <td>${fmt(s.duration.med)} ms</td>
            <td><strong>${fmt(s.duration.avg)} ms</strong></td>
            <td>${fmt(s.duration.p90)} ms</td>
            <td><strong>${fmt(s.duration.p95)} ms</strong></td>
            <td>${fmt(s.duration.p99)} ms</td>
            <td>${fmt(s.duration.max)} ms</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Desglose de Rendimiento por Endpoint (ms)</h2>
      <table>
        <thead>
          <tr><th>Endpoint</th><th>Min</th><th>Avg</th><th>Med</th><th>p90</th><th>p95</th><th>p99</th><th>Max</th></tr>
        </thead>
        <tbody>
          ${endpointRows}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Evaluación de Umbrales (Thresholds)</h2>
      <table>
        <thead>
          <tr><th>Métrica</th><th>Condición</th><th>Estado</th></tr>
        </thead>
        <tbody>
          ${thresholdsRows}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Validaciones Funcionales (Checks)</h2>
      <table>
        <thead>
          <tr><th>Check</th><th>Aprobados</th><th>Fallidos</th><th>Tasa</th></tr>
        </thead>
        <tbody>
          ${checksRows}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Análisis Automático de Resultados</h2>
      <ul>
        <li>Se ejecutaron <strong>${s.totalReqs} solicitudes HTTP</strong> durante <strong>${fmt(s.durationSec, 1)} segundos</strong> con hasta <strong>${s.vusMax} usuarios virtuales concurrentes</strong>, logrando un rendimiento sostenido de <strong>${fmt(s.rps, 2)} req/s</strong>.</li>
        <li>La latencia global tuvo un promedio de <strong>${fmt(s.duration.avg, 2)} ms</strong> y un percentil 95 de <strong>${fmt(s.duration.p95, 2)} ms</strong> (el 95% de las peticiones respondió por debajo de este umbral).</li>
        <li>El porcentaje de errores HTTP fue de <strong>${fmt(s.failedRatePct, 2)}%</strong> (${s.failedCount} errores; códigos: <code>200 OK</code>=${s.status200}, <code>429 Too Many Requests</code>=${s.status429}, otros=${s.statusOther}) y las aserciones funcionales alcanzaron un <strong>${fmt(s.checksRatePct, 2)}%</strong> de éxito.</li>
        <li>El endpoint más rápido en promedio fue <code>${escapeXml(fastestEp.label)}</code> (${fmt(fastestEp.avg, 2)} ms), mientras que el de mayor latencia media fue <code>${escapeXml(slowestEp.label)}</code> (${fmt(slowestEp.avg, 2)} ms).</li>
      </ul>
    </section>

    <footer>Práctica 5.3 — Pruebas de Performance con Grafana k6 · Rick and Morty API</footer>
  </div>
</body>
</html>
`;
}
