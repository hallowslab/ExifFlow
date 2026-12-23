# FIXME - known issues, not yet fixed

Actionable items surfaced during the tunnel + replication rollout. Each entry
names the file/line, the symptom, and the intended fix. Work these before the
next feature pass.

## ~~1. FTP server reports "started" before it actually binds; bind errors are swallowed~~ resolved

- **Status:** fixed. `rftps::FtpServer::run` now takes a readiness channel and
  preflights the bind, reporting the error through it. `start_ftp_server` awaits
  that signal and returns the error instead of a false "started".
- **Where:** `rftps/src/lib.rs` `run()`, `app-gui/src-tauri/src/lib.rs`
  `start_ftp_server`.
- **Fix:** (a) only emit "started" after a successful bind (have `rftps` emit a
  `Started`/`ListenError` event), or (b) route the `run()` error back to the
  GUI as an `ftp-event`. The UI must not claim success before the listener is up.

## ~~2. Windows excluded port ranges block the FTP bind (WSAEACCES)~~ resolved

- **Status:** fixed. The bind error is now surfaced with a Windows-specific hint
  pointing at `netsh interface ipv4 show excludedportrange protocol=tcp`, and the
  default control port moved from `21212` to `41212` (clear of the usual excluded
  and ephemeral bands). The passive range default is unchanged.
- **Where:** `rftps/src/lib.rs` `bind_hint()`, `rftps/src/config.rs` default port.

## 3. Replicator dies permanently if broker backend build fails at startup

- **Where:** `replicator-rs/src/consumer.rs` `run()` → `build_backend()` → on
  `Err` emits `error` status and `return`s - the consumer exits.
- **Symptom:** a transient startup failure (e.g. `credentials/fetch` 503 before
  a storage config is assigned, or a 500 from a deleted device) kills the
  replicator for the whole app session; new uploads queue but never process
  until restart.
- **Fix:** retry `build_backend()` with backoff instead of returning, or at
  least retry transient failures; only exit on permanent (deauthorized).

## 4. ~~Broker returns 500 for `/api/devices/status` of a deleted device~~ fixed in source

- **Where:** `access-broker/src/access_broker/main.py` `device_status`.
- **Root cause (confirmed from the deployed traceback):** the long-poll loop
  re-fetches the device every 2s but did not guard `None`, so deleting the
  device *during* the 60s poll made `dblib.effective_status(None, ip)` raise
  `TypeError: 'NoneType' object is not subscriptable` (`db.py:60`) -> 500.
  (The *initial* missing-device check already returned 404; the loop did not.)
- **Status:** fixed in source - the loop now raises 404 when the device
  disappears mid-poll.
- **Deploy:** broker VM must be redeployed (`git pull` + restart) to pick this
  up (the VM currently runs the pre-fix clone).

## 5. Orphaned unfinished multipart uploads accumulate in garage

- **Where:** `replicator-rs/src/storage/s3.rs` - on failure the upload is
  intentionally NOT aborted (needed for resume). Permanently-failed files leave
  in-progress multipart uploads behind.
- **Status:** existing orphans cleaned manually (`garage repair --yes`). The
  automation is still open - future failures will leave orphans again.
- **Fix:** abort the multipart when the record dead-letters (after 72h /
  `mark_failed` terminal), or configure garage bucket lifecycle rules.

## 6. ~~Malformed auth requests are rejected before any audit write~~ implemented in source

- **Where:** `access-broker/src/access_broker/main.py` - validation now goes
  through `_require_public_key` / `_require_signature`, which audit a
  `request_invalid` event (field + reason + truncated value) at `warning`
  before re-raising the `400`. Applies to register, status, challenge, verify,
  and the admin approve/deauthorize/delete endpoints.
- **Flood control:** auditing is capped per IP via the rate limiter
  (`invalid:<ip>`, 30/min), so a malformed-request flood cannot be used to
  flood the audit log/DB.
- **Status:** implemented in source. Needs a broker redeploy (`git pull` +
  restart on the VM). Dashboard auth-failure filters include `request_invalid`.

## 7. Broker role did not restart on code updates (fixed)

- **Where:** `ansible/roles/broker/tasks/main.yml` - the `git` clone task had no
  `notify`, so re-cloning new code left the running `access-broker` on the old
  version (only `.env`/unit changes restarted it).
- **Status:** fixed - the git task now notifies `restart access-broker`. This
  was the reason `request_invalid` auditing appeared "not deployed".

## 8. High-cardinality Loki panels hit max_query_series (open decision)

- **Where:** `ansible/monitoring/dashboards/caddy-dashboard.json` - the
  "Requested paths (timeframe)" instant table groups by `uri`; on a busy range
  it exceeds Loki's `max_query_series` (default 500) and errors. `topk()` does
  not help (Loki enforces the limit on the inner aggregation).
- **Options:** raise `limits_config.max_query_series` on the Loki host (e.g.
  5000), or bound the panel (shorter range / filter). Not yet decided.

## 9. Garage dashboard is metrics-based (open decision)

- **Where:** the user's pre-existing garage dashboard - panels ("S3/API
  Activity", "Errors/Warnings") read metrics that need Prometheus, which isn't
  deployed; only Loki logs are available.
- **Options:** rebuild it Loki-style from garage journald (like caddy/broker),
  or leave it until a metrics stack exists.

## Backlog (resolved during this session, kept for reference)

- Caddy route site block used `http://localhost:80` which matches only
  `Host: localhost` - fixed to `:80` (cloudflared preserves the real Host).
- Caddy `fields` log subdirective was misplaced (needs `format filter {
  wrap json }`) - not a version issue.
- Replicator hung forever on a stuck S3 request - fixed with per-request
  timeouts (15s connect / 30min read) + 6h consumer watchdog.
- Multipart uploads restarted from zero on failure - fixed with resumable
  multipart (persisted `upload_id` + parts, write-only S3 key, per-part
  progress persistence).