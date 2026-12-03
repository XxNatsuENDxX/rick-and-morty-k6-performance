# Práctica 5.3 — Pruebas de Performance con Grafana k6 (Rick and Morty API)

Proyecto completo de pruebas de rendimiento (*Performance Testing*) ejecutado con **[Grafana k6](https://k6.io/)** sobre la API REST pública **[Rick and Morty API](https://rickandmortyapi.com/api)**, incluyendo pruebas de humo (*Smoke*), carga sostenida (*Load*) y picos repentinos (*Spike*), reportes interactivos en HTML, exportación en JSON/CSV, gráficos vectoriales SVG y análisis técnico de resultados.

---

## 1. Descripción General y Requerimientos Cubiertos

| Requerimiento de la Práctica | Implementación en el Repositorio |
| --- | --- |
| **1. Aplicación / API seleccionada** | [Rick and Morty API](https://rickandmortyapi.com/api) (`5` endpoints REST de personajes, ubicaciones y episodios) |
| **2. Herramienta moderna utilizada** | **Grafana k6 v2.4.0** |
| **3. Plan y scripts de prueba** | [`docs/plan-de-pruebas.md`](docs/plan-de-pruebas.md) y carpeta [`scripts/`](scripts/) |
| **4. Usuarios virtuales e iteraciones** | Escenarios configurados en [`smoke-test.js`](scripts/smoke-test.js), [`load-test.js`](scripts/load-test.js) y [`spike-test.js`](scripts/spike-test.js) |
| **5. Simulación de carga** | Carga progresiva hasta 4 VUs (`Load`) y ráfaga súbita hasta 15 VUs (`Spike`) |
| **6. Medición de tiempos de respuesta** | Métricas globales y por endpoint (`Min`, `Med`, `Avg`, `p90`, `p95`, `p99`, `Max`) |
| **7. Porcentaje de errores** | Tasa `http_req_failed` y contadores exactos `200 OK` vs `429 Too Many Requests` |
| **8. Cantidad de solicitudes ejecutadas** | Conteo exacto (`http_reqs`), iteraciones y *throughput* (`req/s`) |
| **9. Tablas, gráficos y reportes** | Tablas en este README, 5 gráficos SVG en [`results/charts/`](results/charts/) y 2 reportes HTML en [`results/`](results/) |
| **10. Explicación de resultados** | Sección [Análisis e Interpretación de Resultados](#6-análisis-e-interpretación-de-resultados) |
| **11–12. Evidencias y repositorio público** | Versionado completo en GitHub con reportes, scripts y datos crudos |

---

## 2. Estructura del Proyecto

```text
rick-and-morty-k6-performance/
├── .gitignore
├── README.md
├── docs/
│   └── plan-de-pruebas.md                 # Plan formal de pruebas, criterios y diseño de carga
├── scripts/
│   ├── lib/
│   │   ├── config.js                      # Endpoints, validaciones (checks), contadores HTTP y Trends
│   │   └── report-generator.js            # Generador automático de consola, SVG y reportes HTML
│   ├── smoke-test.js                      # Verificación funcional (2 VUs, 4 iteraciones)
│   ├── load-test.js                       # Prueba de carga sostenida (hasta 4 VUs, 50 s)
│   └── spike-test.js                      # Prueba de pico / ráfaga (hasta 15 VUs, 35 s)
└── results/
    ├── charts/
    │   ├── load-percentiles.svg           # Distribución de latencia del Load Test
    │   ├── load-endpoints.svg             # Latencia Avg vs p95 por endpoint (Load Test)
    │   ├── spike-percentiles.svg          # Distribución de latencia del Spike Test
    │   ├── spike-endpoints.svg            # Latencia Avg vs p95 por endpoint (Spike Test)
    │   └── load-vs-spike-comparison.svg   # Comparativa directa Load Test vs Spike Test
    ├── smoke-test-summary.json            # Resumen JSON del Smoke Test
    ├── load-test-summary.json             # Resumen JSON del Load Test
    ├── load-test-raw.csv                  # Muestras HTTP crudas del Load Test
    ├── load-test-console.txt              # Salida tabular de consola del Load Test
    ├── load-test-report.html              # Reporte HTML interactivo del Load Test
    ├── spike-test-summary.json            # Resumen JSON del Spike Test
    ├── spike-test-console.txt             # Salida tabular de consola del Spike Test
    └── spike-test-report.html             # Reporte HTML interactivo del Spike Test
```

---

## 3. Configuración de Escenarios y Endpoints

### Endpoints evaluados (`https://rickandmortyapi.com/api`)
1. `GET /character?page={1..42}` — Listado paginado de personajes.
2. `GET /character/{1..826}` — Detalle individual de personaje.
3. `GET /character/?name={nombre}&status=alive` — Búsqueda filtrada por nombre y estado.
4. `GET /location?page={1..7}` — Listado paginado de ubicaciones.
5. `GET /episode?page={1..3}` — Listado paginado de episodios.

### Perfiles de Ejecución

| Escenario | Script | VUs Máximos | Duración | Perfil / Etapas | Thresholds principales |
| --- | --- | --- | --- | --- | --- |
| **Smoke Test** | [`smoke-test.js`](scripts/smoke-test.js) | `2` | `4.34 s` | `4` iteraciones fijas (5 endpoints/iter, `sleep 1s`) | `http_req_failed == 0`, `checks == 100%` |
| **Load Test** | [`load-test.js`](scripts/load-test.js) | `4` | `50.06 s` | `10s→2 VUs`, `15s→4 VUs`, `15s→4 VUs`, `10s→0 VUs` (`sleep 2.5s`) | `failed < 5%`, `p(95) < 1500ms`, `p(99) < 3000ms`, `checks > 95%` |
| **Spike Test** | [`spike-test.js`](scripts/spike-test.js) | `15` | `35.44 s` | `5s→3 VUs`, `10s→15 VUs`, `15s→15 VUs`, `5s→0 VUs` (`sleep 0.5s`) | `failed < 10%`, `p(95) < 2500ms`, `checks > 90%` |

---

## 4. Resultados Obtenidos

### 4.1 Resumen Comparativo Global

| Métrica | Smoke Test | Load Test (Carga Sostenida) | Spike Test (Pico / Ráfaga) |
| --- | --- | --- | --- |
| **Duración total** | `4.34 s` | `50.06 s` | `35.44 s` |
| **VUs máximos** | `2` | `4` | `15` |
| **Iteraciones completadas** | `4` | `52` | `636` |
| **Solicitudes totales (`http_reqs`)** | `20` | `52` | `636` |
| **Respuestas `200 OK` / `429 Rate Limit`** | `20` / `0` | `52` / `0` | `80` / `556` |
| **Porcentaje de error HTTP** | **`0.00%`** | **`0.00%`** | **`87.42%`** |
| **Throughput (`req/s`)** | `4.61 req/s` | `1.04 req/s` | `17.94 req/s` |
| **Checks aprobados** | `44/44` (`100.00%`) | `114/114` (`100.00%`) | `287/1399` (`20.51%`) |
| **Latencia Mínima (`min`)** | `58.40 ms` | `54.06 ms` | `37.54 ms` |
| **Mediana (`p50`)** | `204.83 ms` | `79.27 ms` | `52.57 ms` |
| **Promedio (`avg`)** | `180.14 ms` | `105.82 ms` | `62.74 ms` |
| **Percentil 90 (`p90`)** | `269.45 ms` | `204.07 ms` | `82.67 ms` |
| **Percentil 95 (`p95`)** | `300.61 ms` | `234.68 ms` | `107.43 ms` |
| **Percentil 99 (`p99`)** | `306.66 ms` | `278.86 ms` | `200.14 ms` |
| **Latencia Máxima (`max`)** | `308.17 ms` | `288.63 ms` | `278.53 ms` |
| **Estado de Thresholds** | **PASS (2/2)** | **PASS (4/4)** | **PARCIAL (1/3 PASS)** |

---

### 4.2 Desglose por Endpoint — Prueba de Carga (`Load Test`, 0% errores)

| Endpoint | Min (ms) | Avg (ms) | Med (ms) | p90 (ms) | p95 (ms) | Max (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| `GET /character?page` | `58.28` | `85.33` | `70.04` | `138.75` | `149.93` | `161.10` |
| `GET /character/{id}` | `176.14` | `218.75` | `207.54` | `271.39` | `280.01` | `288.63` |
| `GET /character/?name&status` | `54.06` | `70.88` | `71.28` | `83.07` | `85.04` | `87.01` |
| `GET /location?page` | `55.31` | `79.11` | `64.68` | `128.46` | `132.63` | `136.80` |
| `GET /episode?page` | `59.62` | `80.27` | `78.97` | `103.25` | `106.45` | `109.64` |

### 4.3 Desglose por Endpoint — Prueba de Pico (`Spike Test`, incluye rechazos `429`)

| Endpoint | Min (ms) | Avg (ms) | Med (ms) | p90 (ms) | p95 (ms) | Max (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| `GET /character?page` | `37.54` | `59.85` | `52.90` | `79.15` | `94.44` | `131.78` |
| `GET /character/{id}` | `44.95` | `77.30` | `52.46` | `184.73` | `199.98` | `251.68` |
| `GET /character/?name&status` | `45.11` | `61.07` | `52.80` | `75.89` | `98.21` | `278.53` |
| `GET /location?page` | `39.21` | `57.27` | `52.64` | `73.04` | `84.59` | `115.65` |
| `GET /episode?page` | `42.00` | `57.76` | `51.98` | `76.83` | `82.79` | `179.21` |

---

## 5. Gráficos y Reportes Visuales

### Distribución de Latencia y Endpoints — Load Test
![Load Test Percentiles](results/charts/load-percentiles.svg)
![Load Test Endpoints](results/charts/load-endpoints.svg)

### Distribución de Latencia y Endpoints — Spike Test
![Spike Test Percentiles](results/charts/spike-percentiles.svg)
![Spike Test Endpoints](results/charts/spike-endpoints.svg)

### Comparativa Directa: Load Test vs. Spike Test
![Comparativa Load vs Spike](results/charts/load-vs-spike-comparison.svg)

### Reportes Interactivos y Datos Crudos
- Reporte HTML del Load Test: [`results/load-test-report.html`](results/load-test-report.html)
- Reporte HTML del Spike Test: [`results/spike-test-report.html`](results/spike-test-report.html)
- Resúmenes JSON: [`smoke-test-summary.json`](results/smoke-test-summary.json) · [`load-test-summary.json`](results/load-test-summary.json) · [`spike-test-summary.json`](results/spike-test-summary.json)
- Muestras HTTP crudas (CSV): [`results/load-test-raw.csv`](results/load-test-raw.csv)

---

## 6. Análisis e Interpretación de Resultados

1. **Estabilidad y baja latencia bajo carga controlada (`Load Test`)**:
   - Con hasta **4 usuarios virtuales concurrentes** (`1.04 req/s`, `52` solicitudes en `50.06 s`), el servicio mantuvo un **0.00% de errores** y un **100.00% de checks aprobados** (`114/114`).
   - El tiempo promedio global fue de **`105.82 ms`** y el **`p95` fue `234.68 ms`**, muy por debajo del umbral definido (`1500 ms`), demostrando excelente capacidad de respuesta para tráfico moderado.

2. **Diferencia entre endpoints y efecto de caché CDN (Cloudflare)**:
   - Los endpoints con menor variabilidad de parámetros (`GET /character/?name&status` con `70.88 ms` promedio, `GET /location?page` con `79.11 ms` y `GET /episode?page` con `80.27 ms`) aprovecharon con mayor frecuencia la caché en el borde de Cloudflare (`cf-cache-status: HIT`).
   - En contraste, `GET /character/{id}` promedió **`218.75 ms`** (`p95: 280.01 ms`), siendo ~2.7x más lento que el resto porque elige aleatoriamente entre **826 IDs distintos**, provocando mayor proporción de *cache miss* hacia el servidor origen.

3. **Comportamiento bajo pico súbito y detección de *Rate Limiting* (`Spike Test`)**:
   - Al escalar bruscamente de `3` a `15` VUs (`636` solicitudes en `35.44 s`, `17.94 req/s`), las primeras **80 solicitudes** respondieron `200 OK`, pero a partir de la solicitud #81 la infraestructura activó protección **`429 Too Many Requests`** sobre **556 peticiones (`87.42%` de error HTTP)**, cruzando los umbrales de error (`<10%`) y checks (`>90%`).
   - Paradójicamente, la latencia promedio del Spike Test bajó a **`62.74 ms`** (`p95: 107.43 ms`) debido a que el *rate limiter* en el borde (Cloudflare) rechaza inmediatamente las peticiones excedentes sin consultar la base de datos de origen.
   - En pruebas previas de calibración (`112` reqs a `6` VUs), también se comprobó que cuando la tasa desciende durante el *ramp-down* la API **se recupera automáticamente** y vuelve a responder `200 OK` en menos de 15 segundos.

4. **Conclusión**:
   - La **Rick and Morty API** ofrece tiempos de respuesta sobresalientes (`~70–220 ms`) para aplicaciones con consumo moderado (`≤ 1.3 req/s` o `≤ 80 req/ventana`), pero no está diseñada para ráfagas sin caché en el cliente. Para integrar esta API en producción se recomienda implementar **caché local de respuestas**, **paginación diferida** y **reintentos con *exponential backoff*** ante códigos `429`.

---

## 7. Cómo Reproducir las Pruebas Localmente

### Prerrequisitos
- [Grafana k6](https://k6.io/) (`winget install --id GrafanaLabs.k6`)

### Ejecución
```powershell
# 1. Verificación funcional (Smoke Test)
k6 run scripts/smoke-test.js

# 2. Prueba de carga sostenible con exportación CSV
k6 run --out csv=results/load-test-raw.csv scripts/load-test.js

# 3. Esperar ~60 s para reiniciar la ventana de rate limit y ejecutar Spike Test
k6 run scripts/spike-test.js
```
