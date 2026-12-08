# Loader performance on service revision `ddf52453`

The refreshed standalone image completed the full install. At the default batch size of 150, the observed time improved by about 14 seconds (1.1%) over the [previous session](2026-12-07-npm-installer.md). Increasing the batch to 300 took about 45 seconds longer (3.5%) than 150 on the same image. Keep the default at 150 on this evidence.

| Run | Install including built-in verification | Separate CLI verification | Install and checks |
| --- | ---: | ---: | ---: |
| Previous real-server test, batch 150 | — | — | 21m 24.7s |
| Refreshed image, batch 150 | 21m 06.4s | 3.9s | ≈21m 10.3s |
| Refreshed image, batch 300 | 21m 52.7s | 2.5s | 21m 55.3s |

Each new run used a fresh loopback-only Docker container, standalone mode, eval disabled, and a 20,000,000-byte document limit. Timing began after readiness. Both used installer commit `4aedb34`, bundle `10cf7165e510`, and the same arm64 image pulled from `craigparra/chthonios:unstable` (digest `sha256:72c2baf7b59106ac337cdb1f8ae0b445d4510fa68b50e57e830ee1a6fc63d843`). Only the temporary loader copy for the second run used a default batch of 300. The kinds step stayed at 10 in both runs.

Both loaders verified 13,496 entries. Per-namespace API counts also matched all 11,311 expected Statements across 28 namespaces, including the graph-view Statements. For batch 150, an independent count check ran after the view Statements landed. Its 0.13 seconds overlapped the loader, so the table uses install plus separate CLI verification for that row. The benchmark wrapper’s subsequent duplicate count check hit a document manifest entry without an `apiVersion`. The batch-300 wrapper filtered those entries and timed its count check inline.

These were single cold installs. The historical timing comes from a previous integration run. The benchmark did not measure no-op reapplication, event publication, topic thread load, or JSON marshalling in isolation, so it cannot attribute the timing difference to either service change.

## Batch size 1,000

Using the same pinned image and bundle, the loader sent up to 1,000 documents per apply, including the kinds step. Each apply still used documents from a single file. The first run verified all entries after three client timeouts and retries. The host entered idle sleep during that run. The repeat used a fresh container with idle sleep inhibited during loading. It completed in 24m 46.5s with all 190 applies returning HTTP 200 and no reapplications. Both runs verified 13,496 entries and matched 11,311 Statements across 28 namespaces.

| Apply work in the repeat | Requests | Cumulative client time |
| --- | ---: | ---: |
| Vocabulary Statements | 30 | 19m 40.7s |
| Typed resources | 76 | 3m 08.8s |
| Vocabulary kinds | 24 | 1m 06.7s |
| Graph-view Statements | 28 | 30.3s |
| Schemas, Statement kind, namespaces, and status | 32 | 2.4s |
| All applies | 190 | 24m 28.9s |

Three vocabulary requests reached the cap. PROV took 96.5s, OWL-Time 93.7s, and DCAT 103.7s. Together those requests account for 3,000 of the 11,058 vocabulary Statements. The remaining 8,058 took 14m 46.8s across 27 requests. All applies ran sequentially. Per-request timings include client serialization and waiting for the HTTP response.

The expected HTTP count, reconstructed from the bundle and the loader’s normal path, is 2,056 for install, including its built-in verification. That comprises 190 applies, 85 content uploads, 887 per-file verification reads, 885 final verification reads, and nine probe, state, and manifest requests. The benchmark adds 888 requests for a separate verification and 28 namespace counts, bringing its expected total to 2,972 after readiness. Apply counts and durations were logged directly. The other request counts are derived.

The 1,000-cap repeat took 3m 36.2s longer than batch 150. These are single-run comparisons under different host conditions, and the 1,000-cap run also raised the kinds cap. The observed timings favor keeping the existing default of 150.

## PostgreSQL-backed service on port 8080

The same bundle completed at batch 150 (kinds at 10, eval disabled) on an initially empty service. The host Java process served port 8080 and connected to PostgreSQL 17.12 in Docker. Install including its built-in verification took 1h 01m 48.6s. A separate verification and namespace count checks brought the total to 1h 01m 52.7s, compared with 21m 10.3s on standalone. The vocabulary Statement phase took 47m 40.9s. Both verification passes confirmed 13,496 entries, and all 28 namespace counts matched the expected 11,311 Statements. The pack was left installed.

All loader stages reported success. This run logged stage outcomes without per-request retry instrumentation. Its elapsed time describes the full deployment on this laptop and does not isolate PostgreSQL performance.
