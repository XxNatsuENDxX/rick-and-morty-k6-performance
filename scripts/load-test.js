import { executeSingleEndpoint } from './lib/config.js';
import {
  generateConsoleSummary,
  generateEndpointsSvg,
  generateHtmlReport,
  generatePercentilesSvg,
} from './lib/report-generator.js';

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  stages: [
    { duration: '10s', target: 2 },
    { duration: '15s', target: 4 },
    { duration: '15s', target: 4 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    checks: ['rate>0.95'],
  },
};

export default function () {
  executeSingleEndpoint(__VU + __ITER, 2.5);
}

export function handleSummary(data) {
  const meta = {
    title: 'Prueba de Carga (Load Test)',
    subtitle: 'Escalamiento gradual hasta 4 VUs durante 50 segundos (carga sostenible dentro del rate limit)',
    targetUrl: 'https://rickandmortyapi.com/api',
  };

  const consoleSummary = generateConsoleSummary(data, meta);

  return {
    stdout: consoleSummary,
    'results/load-test-console.txt': consoleSummary,
    'results/load-test-summary.json': JSON.stringify(data, null, 2),
    'results/load-test-report.html': generateHtmlReport(data, meta),
    'results/charts/load-percentiles.svg': generatePercentilesSvg(data, meta),
    'results/charts/load-endpoints.svg': generateEndpointsSvg(data, meta),
  };
}
