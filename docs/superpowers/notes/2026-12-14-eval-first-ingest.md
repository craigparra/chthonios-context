# First item for the next context update — eval-first ingestion

Requested 14 December 2026. Coordinate this work with the agents repository before the next pack release. The implementation plan is `chthonios-context-agents/docs/superpowers/plans/2026-12-14-eval-first-ingest.md`.

1. Default ingestion to evidence scoring when available. Keep full ontologist review available. Have a second persona check each batch against the source. Only a human supplies human evidence.
2. Verify the deployment contract against `deploy/README.md` and the installer bundle. For standalone and full, check the three Routes in the eval namespace (`evidence-topic`, `evidence-forward`, `statement-verbs`, API `iac.chthonios.org/v1`) and the default Method (`eval.chthonios.org/v1`). A Method alone cannot establish that evidence is being processed.
3. In an isolated deployment, verify a synthetic competing-type case via chthonios and read the resulting assessment. Include a case where the reviewer finds contradictory evidence. Check that an installation with eval disabled still permits manual review. Keep existing corpus and session access restrictions.
4. Confirm the agents release carries the revised ingest skill. A person previews and releases any kit updates separately. Preserve existing custom releases and the corpus discovery map.

The ingest default belongs to the agent skill. Existing installer profiles, site policy, scoring rules and shared heuristics stay unchanged. No change to live deployments is part of this note.
