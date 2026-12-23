# ExifFlow

ExifFlow is a **modular media pipeline** composed of multiple applications working together to ingest, transfer, organize, and manage media files based on EXIF metadata.

Rather than being a single binary, ExifFlow is a **workspace of interoperating components**:

* **timekeeper-rs** → EXIF-based media organizer
* **rftps** → FTP/FTPS server for file ingestion
* **recv** → HTTP/browser upload server with QR pairing
* **exifflow-core** → shared upload plumbing (event bus, durable record store, path utils)
* **replicator-rs** → durable replication worker (broker or static storage)
* **app-gui** → Tauri-based desktop interface
* **access-broker** → Optional broker gateway for replication

> **Replication is experimental / WIP:** broker-based upload replication
> (`access-broker`, `replicator-rs`, and the GUI replication features) is still
> under active development. Both the full GUI build and the components needed
> to deploy it (broker plus a compatible S3 storage such as Garage, or an FTP
> server) are advanced functionality; support cannot be provided at this time.
> Release GUI builds hide broker settings unless
> `EXIFFLOW_EXPOSE_BROKER_SETTINGS=1` (or `--expose-broker-settings`) is set.

---

## Architecture Overview

> Note: Backup functionality is currently handled at the ExifFlow system level, not within individual components.

```
[ Client Devices ]        [ Phone browser ]
        │                          │
        ▼                          ▼
   rftps (FTP/FTPS)           recv (HTTP)
        └─────────────┬───────────┘
                      ▼
              exifflow-core
      (event bus + durable record store)
                      │
         ┌────────────┴────────────┐
         ▼                         ▼
   replicator-rs            timekeeper-rs
  (broker / storage)      (EXIF sorting + backup)
         │                         │
         ▼                         ▼
  remote storage          Organized Media Storage
                                    │
                                    ▼
                              app-gui (Tauri)
```

---

## Quick Start

For normal use, install the ExifFlow GUI (see [`app-gui/README.md`](app-gui/README.md)):
start the browser upload or FTP server, upload media, then organize and back it up.

Replication via the broker is **experimental / WIP** and requires deploying the
broker and a compatible storage target yourself:

1. **Start the broker** (authorization gateway + dashboard)
2. **Start rftps** (FTP/FTPS server + optional replication client), or use the GUI
3. **Approve the device** in the broker dashboard
4. **Upload a file**

Each component has a dedicated setup section in its own README:

| Component | README | Setup covers |
| --------- | ------ | ------------ |
| Access Broker (Python/FastAPI) | [`access-broker/README.md`](access-broker/README.md) | venv, `.env`, master key, serve, storage credentials |
| rftps (Rust) | [`rftps/README.md`](rftps/README.md) | build features, FTP/FTPS, config, record store |
| recv (Rust) | [`recv/README.md`](recv/README.md) | build, HTTP upload, QR pairing, record store |
| app-gui (Tauri) | [`app-gui/README.md`](app-gui/README.md) | dev mode, build, FTP + HTTP upload + broker settings |

### End-to-end replication setup (experimental / WIP)

**1. Access Broker - the authorization gateway**

```bash
cd access-broker
cp .env.example .env
uv run access-broker keygen                  # prints a Fernet master key
# paste the key into .env as BROKER_MASTER_KEY, then:
uv run access-broker serve
```

This starts the API on `0.0.0.0:8700` (client devices talk to it) and the
admin dashboard on `127.0.0.1:8701`.

Set the replication target storage (an FTP/FTPS server or S3-compatible storage
such as Garage) at <http://127.0.0.1:8701/dashboard/storage> or via CLI:

```bash
uv run access-broker storage set             # prompts for ftps or s3 backend
```

For `ftps`: host, port, user, password, optional root dir, optional CA cert.
For `s3`: HTTPS endpoint (TLS is mandatory), bucket, access key id, secret
access key, optional region, path-style flag, optional session token, optional
object prefix, optional CA cert.

**2. rftps - FTP/FTPS server + replication client**

```bash
cd rftps
cargo run --release --features broker -- broker init     # interactive; writes bg.json
cargo run --release --features broker -- --config bg.json --directory /path/to/upload-root
```

`broker init` generates a device key and writes `bg.json` with the broker URL,
device name, timeout, optional CA cert, and verbosity. Re-run it (or edit
`bg.json`) to change settings.

**3. Approve the device**

Open <http://127.0.0.1:8701/dashboard>, find the device, and click
**Approve**. Now upload any file to the FTP server - it is replicated to the
storage if configured in step 1.

> **Self-signed FTPS target?** Generate a cert with
> `cargo run --example gen_cert -- outdir 192.168.1.50` and paste the
> `cert.pem` contents into the broker storage **CA cert** field. Verification is
> never skipped - the CA just becomes a trusted root.

> **Only want the GUI?** See [`app-gui/README.md`](app-gui/README.md): set the
> Broker URL + device name in **Settings → Replication (Broker)**, click
> **REGISTER DEVICE**, and approve it in the dashboard.

---

## Components

### 1. Timekeeper (timekeeper-rs)

Media file organizer powered by EXIF metadata.

**Key capabilities:**

* EXIF-based sorting (date)
* Optional embedded ExifTool

**Repository:** [https://github.com/hallowslab/timekeeper-rs](https://github.com/hallowslab/timekeeper-rs)
**Workspace Path:** `./timekeeper-rs`

---

### 2. RFTPS

High-performance FTP/FTPS server built on `libunftp`.

**Key capabilities:**

* FTP + FTPS support
* Optional embedded TLS certificates

**Repository:** [https://github.com/hallowslab/rftps](https://github.com/hallowslab/rftps)
**Workspace Path:** `./rftps`

---

### 3. recv (HTTP Upload Server)

HTTP/browser upload server for phones and desktops, with QR pairing. A sibling
of rftps: same upload root, same event stream, same durable record store.

**Key capabilities:**

* Browser upload (multi-file, drag & drop, phone camera/gallery)
* QR pairing: a URL-fragment token exchanged for an HttpOnly session cookie
* Optional HTTPS; structured terminal QR on the CLI

**Repository:** [https://github.com/hallowslab/recv](https://github.com/hallowslab/recv)
**Workspace Path:** `./recv`

---

### 4. exifflow-core (Shared Plumbing)

Transport-agnostic upload plumbing shared by rftps and recv: the event bus, the
durable SQLite record store, and path/IP utilities. The record schema is the
contract with replicator-rs.

**Repository:** [https://github.com/hallowslab/exifflow-core](https://github.com/hallowslab/exifflow-core)
**Workspace Path:** `./exifflow-core`

---

### 5. replicator-rs (Replication Worker - experimental)

Durable replication worker. Reads the record store written by rftps and recv and
replays uploads to remote storage, either broker-backed (zero-trust, credentials
issued by the Access Broker) or with a static S3/FTPS config. This component is
still WIP and experimental.

**Repository:** [https://github.com/hallowslab/replicator-rs](https://github.com/hallowslab/replicator-rs)
**Workspace Path:** `./replicator-rs`

---

### 6. ExifFlow GUI (Tauri)

Desktop application providing a user interface over the pipeline, with a builtin backup functionality.

**Tech stack:**

* Tauri
* React
* Vite

**Path:** `./app-gui`

---

### 7. Access Broker (Replication Gateway)

Authorization gateway for zero-trust device replication. Devices register,
get approved on the dashboard, and receive encrypted storage credentials for
FTP/FTPS or S3-compatible storage (such as Garage).

**Tech stack:** Python, FastAPI, SQLite (aiosqlite), Jinja2/HTMX

**Path:** `./access-broker`
**Setup:** [`access-broker/README.md`](access-broker/README.md)

---

## Build Guide (Workspace)

### Prerequisites

* Rust (Edition 2024)
* Node.js + npm (for GUI)

---

### Building the app

```bash
cargo tauri build
```

> All components must be cloned into the workspace directory structure.

---

### Build Individual Components

#### Timekeeper

Standard build (external ExifTool):

```bash
cargo build --release
```

Bundled build (portable):

```bash
cargo build --release --features bundled
```

---

#### RFTPS

Standard build:

```bash
cargo build --release
```

With embedded certificates:

```bash
cargo build --release --features include_pem_files
```

---

#### GUI (Tauri)

```bash
cd app-gui
npm install
npm run tauri build
```

---

## Development Mode

Run the GUI with backend integration:

```bash
cd app-gui
npm run tauri dev
```

---

## Troubleshooting

### Blank white/black window on tab switch (Windows)

RivaTuner Statistics Server (MSI Afterburner) injects `RTSSHooks64.dll` into
WebView2 (`msedgewebview2.exe`), which can crash the UI and leave the window
blank. ExifFlow shows a native warning dialog when RTSS is detected; close RTSS
or add `exifflow.exe` / `msedgewebview2.exe` to its exclusion list.

---

## Build Features Summary

| Component     | Feature             | Effect                   |
| ------------- | ------------------- | ------------------------ |
| timekeeper-rs | `bundled`           | Embeds ExifTool binaries |
| rftps         | `include_pem_files` | Embeds TLS certificates  |

---

## Badges



![Downloads](https://img.shields.io/github/downloads/hallowslab/ExifFlow/total)
![License](https://img.shields.io/github/license/hallowslab/ExifFlow)


---

## Workspace Structure

```
.
├── app-gui/
├── timekeeper-rs/
├── rftps/
├── recv/
├── exifflow-core/
├── replicator-rs/
├── access-broker/
├── docs/
│   └── build.md
├── Cargo.toml
└── README.md
```

---

## Design Principles

* Modular architecture (separation of concerns)
* Deterministic builds
* Manual control over external dependencies
* Portable deployment options

---

## Roadmap

* [ ] Modify components into git submodules
* [ ] Refactor backup functionality into it's own component

---

## Contributing

Open issues or submit PRs per component repository.

---

## License

