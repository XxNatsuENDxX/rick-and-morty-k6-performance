# Plan de Pruebas de Performance — Rick and Morty API (Grafana k6)

## 1. Información General

| Elemento | Detalle |
| --- | --- |
| **Práctica** | Práctica 5.3 — Pruebas de Performance |
| **Sistema bajo prueba (SUT)** | [Rick and Morty API](https://rickandmortyapi.com/api) |
| **Herramienta** | [Grafana k6](https://k6.io/) |
| **Tipo de API** | REST pública (JSON sobre HTTPS, solo lectura) |
| **Objetivo** | Medir tiempos de respuesta, throughput (req/s), tasa de error y estabilidad bajo distintos niveles de concurrencia. |

---

## 2. Alcance y Endpoints Evaluados

Cada iteración de un Usuario Virtual (VU) simula la navegación de un usuario consultando cinco recursos representativos de la API, seguidos de un *think time* (`sleep(1)`) de 1 segundo:

| # | Endpoint | Parámetros dinámicos | Validaciones (`check`) | Métrica personalizada (`Trend`) |
| --- | --- | --- | --- | --- |
| 1 | `GET /api/character?page={p}` | `p` aleatorio entre `1` y `42` | Status `200`, `results` no vacío, duración `< 1500 ms` | `endpoint_characters_duration` |
| 2 | `GET /api/character/{id}` | `id` aleatorio entre `1` y `826` | Status `200`, campos `id` y `name` presentes | `endpoint_character_detail_duration` |
| 3 | `GET /api/character/?name={n}&status={s}` | Selección de filtros válidos (`rick`, `morty`, `summer`, `beth`, `jerry` con `status=alive`) | Status `200`, `results.length > 0` | `endpoint_character_filter_duration` |
| 4 | `GET /api/location?page={p}` | `p` aleatorio entre `1` y `7` | Status `200`, `results` no vacío | `endpoint_locations_duration` |
| 5 | `GET /api/episode?page={p}` | `p` aleatorio entre `1` y `3` | Status `200`, `results` no vacío | `endpoint_episodes_duration` |

---

## 3. Escenarios y Perfiles de Carga

El diseño contempla el comportamiento real de la API pública (`Server: cloudflare`), la cual aplica una política de *rate limiting* observada de aproximadamente **78–80 solicitudes por ventana (~40–60 segundos)** por IP (respondiendo `429 Too Many Requests` durante ~10 segundos cuando una ráfaga excede dicho límite y recuperándose automáticamente a `200 OK` cuando desciende la tasa de solicitudes). Por ello, los escenarios evalúan tanto la operación sostenible bajo carga como el comportamiento ante picos súbitos:

### 3.1 Smoke Test (`scripts/smoke-test.js`)
- **Propósito**: Verificar conectividad, formato de respuestas y funcionamiento correcto de todos los *checks* antes de lanzar carga real.
- **Configuración**: `2` VUs fijos, `4` iteraciones totales (`20` solicitudes HTTP, 5 endpoints por iteración).
- **Criterios de aceptación**: `http_req_failed == 0%`, `checks == 100%`.

### 3.2 Prueba de Carga (`scripts/load-test.js`)
- **Propósito**: Evaluar el comportamiento normal y sostenido del sistema dentro de su capacidad operativa (~55–65 solicitudes distribuidas equitativamente entre los 5 endpoints, `think time` de `2.5 s`, tasa < 1.5 req/s).
- **Etapas (50 s totales)**:
  1. `10 s` → escalamiento de `0` a `2` VUs (calentamiento).
  2. `15 s` → escalamiento gradual hasta `4` VUs.
  3. `15 s` → carga sostenida en `4` VUs (meseta).
  4. `10 s` → descenso gradual hasta `0` VUs (*ramp-down*).
- **Criterios de aceptación (`thresholds`)**:
  - `http_req_failed < 5%` (`rate<0.05`)
  - `http_req_duration p(95) < 1500 ms`
  - `http_req_duration p(99) < 3000 ms`
  - `checks > 95%` (`rate>0.95`)

### 3.3 Prueba de Pico (`scripts/spike-test.js`)
- **Propósito**: Observar la reacción, degradación de latencia y activación de protección *rate limiting* (`429 Too Many Requests`) ante un aumento súbito de concurrencia (`think time` de `0.5 s`).
- **Etapas (35 s totales)**:
  1. `5 s` → `3` VUs (línea base).
  2. `10 s` → salto súbito de `3` a `15` VUs (*spike*).
  3. `15 s` → sostenimiento de pico en `15` VUs.
  4. `5 s` → descenso hasta `0` VUs (cierre).
- **Criterios de aceptación (`thresholds`)**:
  - `http_req_duration p(95) < 2500 ms`
  - `http_req_failed < 10%` (`rate<0.10`) — evalúa si la ráfaga activa rechazo `429`
  - `checks > 90%` (`rate>0.90`)

---

## 4. Métricas Recolectadas y Artefactos de Salida

En cada ejecución, `handleSummary(data)` genera automáticamente:
- Resumen en consola (`results/*-console.txt`).
- Datos completos de métricas en JSON (`results/*-summary.json`).
- Exportación de muestras HTTP crudas en CSV (`results/load-test-raw.csv`).
- Reporte visual HTML5 autocontenido (`results/*-report.html`).
- Gráficos vectoriales SVG (`results/charts/*.svg`) para incrustar directamente en la documentación.

---

## 5. Comandos de Ejecución

```powershell
# 1. Smoke Test
k6 run scripts/smoke-test.js

# 2. Load Test (con exportación CSV de métricas crudas)
k6 run --out csv=results/load-test-raw.csv scripts/load-test.js

# 3. Spike Test
k6 run scripts/spike-test.js
```
