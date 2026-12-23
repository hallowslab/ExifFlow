# ExifFlow GUI (Tauri + React + Vite)

Desktop interface for the ExifFlow pipeline: serves browser (HTTP) and FTP/FTPS
uploads, organizes media by EXIF date, and backs it up. Broker-based upload
replication is available as experimental / WIP functionality (see below).

> **Replication is experimental / WIP:** release builds hide Broker Settings
> unless `EXIFFLOW_EXPOSE_BROKER_SETTINGS=1` (or `--expose-broker-settings`) is
> set. It is advanced functionality for users able to deploy the broker plus a
> compatible S3 storage such as Garage or an FTP server; support cannot be
> provided at this time.

## Prerequisites

* Node.js + npm
* Rust toolchain (for Tauri backend)
* Platform Tauri deps - see the
  [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

The backend links the workspace `rftps` and `recv` crates, so the workspace must
be checked out with `rftps/` and `recv/` next to `app-gui/`.

## Setup

```bash
cd app-gui
npm install
```

## Development mode

```bash
npm run tauri dev
```

This runs the Vite dev server and launches the desktop app. Both upload servers
start inside the app (backend commands `start_http_server` and
`start_ftp_server`).

## Build a release

```bash
npm run tauri build
```

## Using the app

### 1. Browser upload (HTTP)

In **Browser Upload**: pick a storage directory and port, then **START SERVER**.
A QR code and URL appear; scan with a phone to pair and upload from the browser.
HTTP uploads use the same storage directory, activity log, and replication
pipeline as FTP. HTTPS is an optional power-user toggle (self-signed cert).

### 2. FTP server

In **FTP** tab: pick a storage directory, port, and user, then **START SERVER**.
A password is auto-generated and shown in the panel; FTPS is enabled by
default (embedded self-signed certs). Uploads land in the storage directory.

### 3. Replication via the Broker (experimental / WIP)

> Experimental: broker settings are hidden in release builds unless
> `EXIFFLOW_EXPOSE_BROKER_SETTINGS=1` (or `--expose-broker-settings`) is set.
> Requires deploying the broker and a compatible S3 storage (e.g. Garage) or FTP
> server; support cannot be provided at this time.

Replication offloads storage credentials (FTP/FTPS or S3-compatible storage such
as Garage) to the broker gateway, so nothing sensitive sits on the client.

1. Make sure a broker is running - see
   [`../access-broker/README.md`](../access-broker/README.md).
2. Open **Settings → Broker**.
3. Set **Broker URL** (e.g. `http://127.0.0.1:8700`) and a **Device Name**.
   **Device Key** is auto-generated if left blank.
4. Click **REGISTER DEVICE** - the device appears on the broker dashboard.
5. Approve it at `http://127.0.0.1:8701/dashboard` (and configure the storage
   target there if you haven't).
6. Start a server (**Browser Upload** or **FTP**) and upload a file. A
   `BROKER: ACTIVE` badge confirms the connection, and the file replicates to the
   configured storage.

Optional toggles in the same section:

* **Print broker messages** - on by default; switch off for less verbose log
  output (the status badge still updates).

### 4. Organizer & backup

* **Organize**: sort files into `YYYY/MM/DD` by EXIF date (optional ExifTool).
* **Backup**: copy with deduplication (`size+time` fast or file-`hash` secure).

## Commands

| Invoke name | Purpose |
| ----------- | ------- |
| `start_http_server` | Start the browser upload server (HTTP) with QR pairing |
| `stop_http_server` | Stop the HTTP server |
| `start_ftp_server` | Start FTP/FTPS server with optional broker replication |
| `stop_ftp_server` | Stop the FTP server |
| `get_server_info` | Resolve the machine's LAN address for display |
| `register_broker_device` | Register the device at the broker and wait for approval |
| `run_organization` / `stop_organization` | Run/stop the EXIF organizer |
| `run_backup` | Run a deduplicated backup |

## Troubleshooting

### Blank white/black window on tab switch (Windows)

RivaTuner Statistics Server (part of MSI Afterburner) injects `RTSSHooks64.dll`
into `msedgewebview2.exe`, which can crash the WebView2 browser process and
leave the ExifFlow window blank. ExifFlow detects RTSS at startup and shows a
native warning dialog. To fix it, close RTSS/MSI Afterburner or add `exifflow.exe`
and/or `msedgewebview2.exe` to RTSS's exclusion list.

As a temporary workaround, `--disable-gpu` avoids the RTSS hook path (launch
with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--disable-gpu` when supported, or
set `app.windows[].additionalBrowserArgs` in `tauri.conf.json`).

## Settings storage

Settings (including broker config) persist in WebView `localStorage` under the
key `exifflow.settings.v1`, scoped to the app identifier `com.exifflow.htl`
(e.g. `%LOCALAPPDATA%\com.exifflow.htl\...` on Windows).

## Tech stack

* Tauri 2
* React 19
* Vite
