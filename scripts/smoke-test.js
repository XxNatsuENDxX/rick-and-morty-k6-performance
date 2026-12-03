import { executeUserFlow } from './lib/config.js';
import { generateConsoleSummary } from './lib/report-generator.js';

export const options = {
  vus: 2,
  iterations: 4,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    http_req_failed: ['rate==0'],
    checks: ['rate==1'],
  },
};

export default function () {
  executeUserFlow();
}

export function handleSummary(data) {
  const meta = {
    title: 'Smoke Test — Verificación Funcional',
    subtitle: '2 VUs · 4 iteraciones totales (20 requests)',
    targetUrl: 'https://rickandmortyapi.com/api',
  };

  return {
    stdout: generateConsoleSummary(data, meta),
    'results/smoke-test-summary.json': JSON.stringify(data, null, 2),
  };
}
