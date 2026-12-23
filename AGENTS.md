# ExifFlow - Agent Rules

Project-level rules for the coding agent.

## Hard rules

- **Do not build.** The user runs all builds: `cargo build` / `cargo check` /
  `cargo test`, `cargo tauri build`, `npm ...`. Only build when the user
  explicitly asks. Static inspection, grep, and small read-only scripts are fine.
- **Do not commit, tag, or push.** The user owns git in every repo. Create and
  edit working-tree files only.
- **No personal info.** Do not introduce real names, personal filesystem paths,
  emails (beyond existing project metadata), tokens, IPs, or machine names.
- **ASCII only in code, comments, and docs.** No em dashes, no en dashes used as
  em dashes, no curly/smart quotes, no ellipsis character. Use plain hyphens
  (`-`) and straight quotes. The only allowed non-ASCII is legitimate content
  (for example the word `Portugues` with its accent in a language selector).
- **Verify before handoff.** Scan every touched file for em dashes, curly quotes,
  and other non-ASCII, and for personal info. Report the result.

## Workflow

- **Align first.** For anything non-trivial, agree on design, names, ports, and
  trade-offs before writing code.
- **Terse output.** Technical detail, no filler. State what changed, what to run
  to verify, and what is left.
- **Targeted edits.** Match the surrounding style. Do not reformat unrelated code.
- If a suggested build or handoff command is wrong, correct the command rather
  than silently changing code.

## Repo layout

Workspace root is `ExifFlow` (umbrella product, Tauri app in `app-gui`).
Components are separate git repos checked out as siblings:

- `exifflow-core` - shared upload plumbing: event bus, durable SQLite record
  store, path/IP utilities. Consumed as a git dependency
  (`tag = "vX.Y.Z"`) and overridden locally with `[patch]` in the root
  `Cargo.toml`.
- `rftps` - FTP/FTPS server (libunftp). Ships a CLI and a library.
- `recv` - HTTP/browser upload server (axum). Ships a CLI and a library.
- `replicator-rs` - durable replication worker (broker or static storage).
- `timekeeper-rs` - EXIF-based media organizer.
- `access-broker` - Python/FastAPI authorization gateway.

The umbrella workspace builds only the app (`members = ["app-gui/src-tauri"]`).
Every component is listed in `exclude` and is its own independent workspace (own
`Cargo.lock`, `target`, and profiles). The app consumes them as path dependencies
(`rftps`, `recv`, `replicator-rs`, `timekeeper-rs`), and `exifflow-core` is
redirected to the local path with `[patch]`.

`[profile.*]` overrides only take effect in the workspace root `Cargo.toml`.
Cargo ignores profiles declared in member manifests (for example the `scrypt`
dev-time workaround for the Stronghold vault).

## Conventions

- Build a component from its own directory (`cd rftps && cargo build`), or with
  `cargo build --manifest-path rftps/Cargo.toml`. At the umbrella root only
  `-p exifflow` (the app) resolves; component `-p` flags no longer work.
- Regenerate a component's lock from inside its directory
  (`cd recv && cargo generate-lockfile`). The umbrella root lock covers only the
  app graph. Do not expect a component's lock to change from the root.
- After regenerating the umbrella root lock, run `npm install` in `app-gui`: the
  Tauri CLI requires the `@tauri-apps/*` NPM packages to match the `tauri` Rust
  crates on major.minor, and a lock bump can move the crates ahead of the NPM
  packages.
- `rftps` and `recv` share the `exifflow-core` event bus and record store. The
  record schema is a contract with `replicator-rs`; change it only in both places
  together.
- Replication is `replicator-rs` only. `rftps` and `recv` just record uploads to
  the store via `--record-store`.
- Servers must bind before reporting success. Surface bind errors (including the
  Windows `WSAEACCES` / os error 10013 case) with the
  `netsh ... show excludedportrange protocol=tcp` hint.
- Default control ports: FTP `41212`, HTTP `41213`. Avoid Windows
  reserved/ephemeral bands (for example `50000-65535`).
- New releases: tag `vX.Y.Z`, release notes at `docs/releases/vX.Y.Z.md` (the
  filename must equal the tag), CI in `.github/workflows/rust.yml`. The recv/rftps
  CI builds plain and embedded-cert binaries across the standard target matrix
  and publishes on tag.
- `exifflow-core`, `recv`, and `rftps` are built standalone too; keep their
  `Cargo.toml` free of workspace-only path dependencies.
