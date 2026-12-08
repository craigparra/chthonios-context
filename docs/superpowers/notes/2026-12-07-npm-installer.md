# npm installer execution outcomes

Claude Code reported the installer finished and reviewed on `feat/npm-installer` against `main` on 7 December 2026. This note records the state at the session’s final message, at 09:19:58 UTC in Claude Code session `6c436a9b-8ece-4337-bcd2-7babb95cae3b`. [Implementation plan](../plans/2026-12-07-npm-installer.md) · [Design spec](../specs/2026-12-07-npm-installer-design.md)

## Verification

| Run | Reported outcome |
| --- | --- |
| Default test run | 88 tests passed. The four real-server tests were skipped in this run. The command was `node --test "test/*.test.js"` because Node 24 required an explicit file pattern for this invocation. |
| Offline validation | `tools/validate.py` passed. |
| Full real-server run | All four tests passed against a fresh `craigparra/chthonios:unstable` container. Install took about 21 minutes and verified every Statement count. A second install exited with code 3. `uninstall --force` took 33 seconds and removed the entire pack. |
| Release dry run | Install took about 57 minutes. The cause of the difference from the 21-minute install remained open. The dry run skipped the 22-minute real-server suite because it had just passed in Task 8. |

The unit tests covered how the wizard chooses which actions to offer. The prompts themselves remained untested.

## Review fixes

Final review found that resuming an interrupted install with an older CLI could silently downgrade the server. The fix makes that attempt exit with code 6. The final pass also extended the size check to the largest pack document, made `status`, `plan` and `verify` read-only on the server, made `npm publish` refuse a missing or mismatched bundle, and bound the release script’s temporary server to loopback.

## Recovery and removal decisions

- The document size check writes a scratch file named `chthonios-context-probe.txt` in `iac-system`.
- `upgrade` finishes an interrupted install. An attempt to change eval wiring on an interrupted or broken installation exits with code 5.
- Uninstall empties every pack namespace before deleting any kind, emptying `context` last. The server returns HTTP 400 when asked to list or delete a namespace that still holds instances of a deleted kind.
- Uninstall deletes the installed manifest last so an interrupted run can resume. It treats HTTP 404 for an already removed namespace as a successful deletion.
- A user namespace can still contain instances of pack kinds after uninstall, such as a corpus’s `rdfs` Classes. Once those kinds are gone, the API cannot list or delete that namespace. The session documented administrator cleanup through the database in the design spec.

| CLI exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Failed or missing |
| 2 | Operation requires `--force`, or any usage error |
| 3 | Already installed |
| 4 | Pack loaded another way |
| 5 | Broken installation, or eval wiring change refused during an interrupted install |
| 6 | Downgrade refused |
| 7 | Nothing installed |
| 130 | Cancelled |

## Open findings

- **Eval Route removal order.** With eval wired, uninstall had already removed Statements from about 21 namespaces by the time it deleted the eval Routes. Thousands of deletes could therefore trigger eval and flood the server. Claude proposed removing the eval entries first. That change was still pending at handoff.
- **Uninstall prerequisite.** The server’s document size limit must be raised before uninstall can run.
- **Release server address.** The release script uses `localhost` in its URL while the temporary server listens only on IPv4 loopback (`127.0.0.1`).

## Release and branch handoff

The session chose `0.1.0` as the first package version. The release script printed the remaining publication commands. Both `npm publish` and `docker push chthonios/context-eval:0.1.0` were still pending.

The session discarded the graph views re-rendered during the release dry run, retained `deploy/apply-eval.sh` for manually loaded servers, and preserved `.http/` and `.bruno/` as history.

Claude ended by asking the maintainer to choose whether to merge locally into `main`, push and open a pull request, or keep the feature branch as it stood. The final message recorded no selection.
