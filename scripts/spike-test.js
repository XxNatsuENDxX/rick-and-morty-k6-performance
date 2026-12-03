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
    { duration: '5s', target: 3 },
    { duration: '10s', target: 15 },
    { duration: '15s', target: 15 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<2500'],
    http_req_failed: ['rate<0.10'],
    checks: ['rate>0.90'],
  },
};

export default function () {
  executeSingleEndpoint(__VU + __ITER, 0.5);
}

export function handleSummary(data) {
  const meta = {
    title: 'Prueba de Pico (Spike Test)',
    subtitle: 'Salto súbito de 3 a 15 VUs durante 35 segundos (evaluación de ráfaga y rate limiting)',
    targetUrl: 'https://rickandmortyapi.com/api',
  };

  const consoleSummary = generateConsoleSummary(data, meta);

  return {
    stdout: consoleSummary,
    'results/spike-test-console.txt': consoleSummary,
    'results/spike-test-summary.json': JSON.stringify(data, null, 2),
    'results/spike-test-report.html': generateHtmlReport(data, meta),
    'results/charts/spike-percentiles.svg': generatePercentilesSvg(data, meta),
    'results/charts/spike-endpoints.svg': generateEndpointsSvg(data, meta),
  };
}
