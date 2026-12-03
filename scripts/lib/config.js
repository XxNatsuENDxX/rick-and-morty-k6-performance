import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

export const BASE_URL = 'https://rickandmortyapi.com/api';

export const MAX_CHARACTER_PAGE = 42;
export const MAX_CHARACTER_ID = 826;
export const MAX_LOCATION_PAGE = 7;
export const MAX_EPISODE_PAGE = 3;

export const FILTER_QUERIES = [
  { name: 'rick', status: 'alive' },
  { name: 'morty', status: 'alive' },
  { name: 'summer', status: 'alive' },
  { name: 'beth', status: 'alive' },
  { name: 'jerry', status: 'alive' },
];

// Métricas Trend personalizadas por endpoint (deben declararse en el contexto init)
export const epCharactersDuration = new Trend('endpoint_characters_duration', true);
export const epCharacterDetailDuration = new Trend('endpoint_character_detail_duration', true);
export const epCharacterFilterDuration = new Trend('endpoint_character_filter_duration', true);
export const epLocationsDuration = new Trend('endpoint_locations_duration', true);
export const epEpisodesDuration = new Trend('endpoint_episodes_duration', true);

// Contadores de distribución de códigos de estado HTTP
export const httpStatus200 = new Counter('http_status_200');
export const httpStatus429 = new Counter('http_status_429');
export const httpStatusOther = new Counter('http_status_other');

export const ENDPOINT_METRIC_DEFS = [
  {
    key: 'endpoint_characters_duration',
    label: 'GET /character?page',
    description: 'Listado paginado de personajes',
  },
  {
    key: 'endpoint_character_detail_duration',
    label: 'GET /character/{id}',
    description: 'Detalle individual de personaje',
  },
  {
    key: 'endpoint_character_filter_duration',
    label: 'GET /character/?name&status',
    description: 'Búsqueda filtrada por nombre y estado',
  },
  {
    key: 'endpoint_locations_duration',
    label: 'GET /location?page',
    description: 'Listado paginado de ubicaciones',
  },
  {
    key: 'endpoint_episodes_duration',
    label: 'GET /episode?page',
    description: 'Listado paginado de episodios',
  },
];

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function safeJson(res) {
  try {
    return res.json();
  } catch (e) {
    return null;
  }
}

export function recordStatus(res) {
  if (res.status === 200) {
    httpStatus200.add(1);
  } else if (res.status === 429) {
    httpStatus429.add(1);
  } else {
    httpStatusOther.add(1);
  }
}

function runCharactersList() {
  const charPage = randomInt(1, MAX_CHARACTER_PAGE);
  const res = http.get(`${BASE_URL}/character?page=${charPage}`, {
    tags: { endpoint: 'characters_list' },
  });
  epCharactersDuration.add(res.timings.duration);
  recordStatus(res);
  check(res, {
    'GET /character?page - status 200': (r) => r.status === 200,
    'GET /character?page - results no vacío': (r) => {
      const body = safeJson(r);
      return Boolean(body && Array.isArray(body.results) && body.results.length > 0);
    },
    'GET /character?page - duración < 1500ms': (r) => r.timings.duration < 1500,
  });
}

function runCharacterDetail() {
  const charId = randomInt(1, MAX_CHARACTER_ID);
  const res = http.get(`${BASE_URL}/character/${charId}`, {
    tags: { endpoint: 'character_detail' },
  });
  epCharacterDetailDuration.add(res.timings.duration);
  recordStatus(res);
  check(res, {
    'GET /character/{id} - status 200': (r) => r.status === 200,
    'GET /character/{id} - tiene id y name': (r) => {
      const body = safeJson(r);
      return Boolean(body && body.id && body.name);
    },
  });
}

function runCharacterFilter() {
  const query = randomItem(FILTER_QUERIES);
  const res = http.get(
    `${BASE_URL}/character/?name=${query.name}&status=${query.status}`,
    { tags: { endpoint: 'character_filter' } }
  );
  epCharacterFilterDuration.add(res.timings.duration);
  recordStatus(res);
  check(res, {
    'GET /character/?name&status - status 200': (r) => r.status === 200,
    'GET /character/?name&status - results > 0': (r) => {
      const body = safeJson(r);
      return Boolean(body && Array.isArray(body.results) && body.results.length > 0);
    },
  });
}

function runLocationsList() {
  const locPage = randomInt(1, MAX_LOCATION_PAGE);
  const res = http.get(`${BASE_URL}/location?page=${locPage}`, {
    tags: { endpoint: 'locations_list' },
  });
  epLocationsDuration.add(res.timings.duration);
  recordStatus(res);
  check(res, {
    'GET /location?page - status 200': (r) => r.status === 200,
    'GET /location?page - results no vacío': (r) => {
      const body = safeJson(r);
      return Boolean(body && Array.isArray(body.results) && body.results.length > 0);
    },
  });
}

function runEpisodesList() {
  const epPage = randomInt(1, MAX_EPISODE_PAGE);
  const res = http.get(`${BASE_URL}/episode?page=${epPage}`, {
    tags: { endpoint: 'episodes_list' },
  });
  epEpisodesDuration.add(res.timings.duration);
  recordStatus(res);
  check(res, {
    'GET /episode?page - status 200': (r) => r.status === 200,
    'GET /episode?page - results no vacío': (r) => {
      const body = safeJson(r);
      return Boolean(body && Array.isArray(body.results) && body.results.length > 0);
    },
  });
}

const ENDPOINT_RUNNERS = [
  runCharactersList,
  runCharacterDetail,
  runCharacterFilter,
  runLocationsList,
  runEpisodesList,
];

export function executeUserFlow() {
  for (const runner of ENDPOINT_RUNNERS) {
    runner();
  }
  sleep(1);
}

export function executeSingleEndpoint(index, thinkTimeSec) {
  const idx = Math.abs(Math.floor(index)) % ENDPOINT_RUNNERS.length;
  ENDPOINT_RUNNERS[idx]();
  if (thinkTimeSec > 0) {
    sleep(thinkTimeSec);
  }
}
