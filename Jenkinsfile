pipeline {
    agent any

    parameters {
        booleanParam(name: 'FORCE_ARTIFACTS', defaultValue: false, description: 'Force artifact build even if not a tag')
        string(name: 'EXIFTOOL_VERSION', defaultValue: '13.59', description: 'Version of exiftool to use')
    }

    environment {
        RUST_BACKTRACE = "1"

        LINUX_TARGET = "x86_64-unknown-linux-gnu"
        WINDOWS_TARGET = "x86_64-pc-windows-msvc"
        MAC_TARGET = "aarch64-apple-darwin"

        LINUX_DIR = "target/linux"
        WINDOWS_DIR = "target/windows"
        MAC_DIR = "target/mac"

        LINUX_PLAIN_DIR = "target/linux-plain"
        WINDOWS_PLAIN_DIR = "target/windows-plain"

        CERT_DIR = "certs"

        EXIFTOOL_DIR = "/opt/code-deps/exiftool/${params.EXIFTOOL_VERSION}"

        DEP1_REPO = "https://github.com/hallowslab/rftps.git"
        DEP1_TAG = "v0.7.0"
        DEP2_REPO = "https://github.com/hallowslab/timekeeper-rs.git"
        DEP2_TAG = "v0.3.2"
        DEP3_REPO = "https://github.com/hallowslab/exifflow-core.git"
        DEP3_TAG = "v0.0.1"
        DEP4_REPO = "https://github.com/hallowslab/recv.git"
        DEP4_TAG = "v0.1.0"
        DEP5_REPO = "https://github.com/hallowslab/replicator-rs.git"
        DEP5_TAG = "v0.1.1"
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Prepare Workspace') {
            steps {
                sh '''
                set -e

                rm -rf dist target rftps timekeeper-rs exifflow-core recv replicator-rs

                # Never bake local broker defaults into release builds. build.toml
                # is gitignored, so a reused Jenkins workspace could retain one.
                rm -f app-gui/src-tauri/build.toml

                # Pin component versions: update these tags deliberately when
                # bumping a component. app-gui path-deps rftps, recv,
                # replicator-rs, and timekeeper-rs, and the workspace [patch]
                # redirects exifflow-core to this local checkout.
                git clone --branch $DEP1_TAG "$DEP1_REPO" rftps
                git clone --branch $DEP2_TAG "$DEP2_REPO" timekeeper-rs
                git clone --branch $DEP3_TAG "$DEP3_REPO" exifflow-core
                git clone --branch $DEP4_TAG "$DEP4_REPO" recv
                git clone --branch $DEP5_TAG "$DEP5_REPO" replicator-rs

                mkdir -p certs
                '''
            }
        }

        stage('Install Toolchains') {
            steps {
                sh '''
                set -e

                . "$HOME/.cargo/env"
                rustup target add x86_64-pc-windows-gnu
                cargo install --locked cargo-xwin
                cargo install --locked tauri-cli --version 2.12.2

                cargo --version
                gcc --version
                '''
            }
        }

        stage('Prepare libsodium (Windows)') {
            steps {
                sh '''
                set -e

                # libsodium-sys-stable tries to build libsodium from source with
                # clang-cl when cross-compiling to windows-msvc and fails. Use the
                # official precompiled MSVC static library instead.
                mkdir -p .cache/libsodium-msvc
                if [ ! -f .cache/libsodium-msvc/libsodium.lib ]; then
                    curl -fsSL -o .cache/libsodium-1.0.22-stable-msvc.zip \
                        https://download.libsodium.org/libsodium/releases/libsodium-1.0.22-stable-msvc.zip
                    if command -v unzip >/dev/null 2>&1; then
                        unzip -j -o .cache/libsodium-1.0.22-stable-msvc.zip \
                            'libsodium/x64/Release/v143/static/libsodium.lib' \
                            -d .cache/libsodium-msvc
                    else
                        python3 -c "import zipfile; z=zipfile.ZipFile('.cache/libsodium-1.0.22-stable-msvc.zip'); open('.cache/libsodium-msvc/libsodium.lib','wb').write(z.read('libsodium/x64/Release/v143/static/libsodium.lib'))"
                    fi
                fi
                # libsodium-sys-stable's build.rs checks cfg!(target_env = "msvc")
                # on the Linux host, so it asks rustc for `sodium.lib` when
                # cross-compiling. Provide both names.
                cp -f .cache/libsodium-msvc/libsodium.lib .cache/libsodium-msvc/sodium.lib
                '''
            }
        }

        stage('Generate Certs (rftps + app-gui)') {
            steps {
                sh '''
                set -e
                . "$HOME/.cargo/env"

                mkdir -p certs

                # SAN-bearing certs for both the rftps FTPS server and the ExifFlow GUI
                cd rftps
                cargo run --example gen_cert -- ../certs 127.0.0.1 localhost
                cd ..

                cp certs/cert.pem rftps/cert.pem
                cp certs/key.pem rftps/key.pem

                cp certs/cert.pem app-gui/certs/cert.pem
                cp certs/key.pem app-gui/certs/key.pem
                '''
            }
        }

        /* -------------------- LINUX BUILD -------------------- */

        stage('Build Linux') {
            steps {
                nodejs('Node-24') {
                    sh '''
                    set -e
                    . "$HOME/.cargo/env"

                    export CARGO_TARGET_DIR="$LINUX_DIR"

                    # Clear stale installers from previous builds (Tauri appends
                    # versioned bundles without cleaning). Tauri resolves
                    # CARGO_TARGET_DIR relative to src-tauri/.
                    rm -rf "app-gui/src-tauri/$CARGO_TARGET_DIR/$LINUX_TARGET/release/bundle"

                    cd app-gui
                    npm ci
                    npm run build
                    cd ..

                    cargo tauri build --target $LINUX_TARGET -- --features replication
                    '''
                }
            }
        }

        stage('Package Linux') {
            steps {
                sh '''
                set -e

                mkdir -p dist/linux/deb dist/linux/rpm dist/final

                BUNDLE_DIR="app-gui/src-tauri/$LINUX_DIR/$LINUX_TARGET/release/bundle"

                if [ ! -d "$BUNDLE_DIR" ]; then
                    echo "Linux bundle not found: $BUNDLE_DIR"
                    exit 1
                fi

                # Ship only the final package files; skip the bundler's
                # intermediate unpacked deb/ and rpm/ directories.
                find "$BUNDLE_DIR/deb" -maxdepth 1 -type f -name '*.deb' -exec cp -t dist/linux/deb/ {} +
                find "$BUNDLE_DIR/rpm" -maxdepth 1 -type f -name '*.rpm' -exec cp -t dist/linux/rpm/ {} +

                tar -czf dist/final/ExifFlow-linux.tar.gz -C dist/linux .
                '''
            }
        }

        stage('Build Linux Plain') {
            steps {
                nodejs('Node-24') {
                    sh '''
                    set -e
                    . "$HOME/.cargo/env"

                    export CARGO_TARGET_DIR="$LINUX_PLAIN_DIR"

                    rm -rf "app-gui/src-tauri/$CARGO_TARGET_DIR/$LINUX_TARGET/release/bundle"

                    cd app-gui
                    npm ci
                    npm run build
                    cd ..

                    cargo tauri build --target $LINUX_TARGET -- --no-default-features --features bundled
                    '''
                }
            }
        }

        stage('Package Linux Plain') {
            steps {
                sh '''
                set -e

                mkdir -p dist/linux-plain/deb dist/linux-plain/rpm dist/final

                BUNDLE_DIR="app-gui/src-tauri/$LINUX_PLAIN_DIR/$LINUX_TARGET/release/bundle"

                if [ ! -d "$BUNDLE_DIR" ]; then
                    echo "Linux plain bundle not found: $BUNDLE_DIR"
                    exit 1
                fi

                # Ship only the final package files; skip the bundler's
                # intermediate unpacked deb/ and rpm/ directories.
                find "$BUNDLE_DIR/deb" -maxdepth 1 -type f -name '*.deb' -exec cp -t dist/linux-plain/deb/ {} +
                find "$BUNDLE_DIR/rpm" -maxdepth 1 -type f -name '*.rpm' -exec cp -t dist/linux-plain/rpm/ {} +

                tar -czf dist/final/ExifFlow-plain-linux.tar.gz -C dist/linux-plain .
                '''
            }
        }

        /* -------------------- WINDOWS BUILD -------------------- */

        stage('Prepare ExifTool (Windows only)') {
            steps {
                sh '''
                set -e

                mkdir -p timekeeper-rs/bin/windows/exiftool

                cp -r "$EXIFTOOL_DIR/"* timekeeper-rs/bin/windows/exiftool/
                '''
            }
        }

        stage('Build Windows') {
            steps {
                nodejs('Node-24') {
                    sh '''
                    set -e
                    . "$HOME/.cargo/env"

                    export CARGO_TARGET_DIR="$WINDOWS_DIR"
                    export SODIUM_LIB_DIR="$WORKSPACE/.cache/libsodium-msvc"

                    rm -rf "app-gui/src-tauri/$CARGO_TARGET_DIR/$WINDOWS_TARGET/release/bundle"

                    cd app-gui
                    npm ci
                    npm run build
                    cd ..

                    cargo tauri build --target $WINDOWS_TARGET --runner cargo-xwin -- --features replication
                    '''
                }
            }
        }

        stage('Package Windows') {
            steps {
                sh '''
                set -e

                mkdir -p dist/windows dist/final

                BUNDLE_DIR="app-gui/src-tauri/$WINDOWS_DIR/$WINDOWS_TARGET/release/bundle"

                if [ ! -d "$BUNDLE_DIR" ]; then
                    echo "Windows bundle not found: $BUNDLE_DIR"
                    exit 1
                fi

                cp -r "$BUNDLE_DIR"/* dist/windows/

                cd dist/windows
                zip -r ../final/ExifFlow-windows.zip .
                cd ../../
                '''
            }
        }

        stage('Build Windows Plain') {
            steps {
                nodejs('Node-24') {
                    sh '''
                    set -e
                    . "$HOME/.cargo/env"

                    export CARGO_TARGET_DIR="$WINDOWS_PLAIN_DIR"
                    export SODIUM_LIB_DIR="$WORKSPACE/.cache/libsodium-msvc"

                    rm -rf "app-gui/src-tauri/$CARGO_TARGET_DIR/$WINDOWS_TARGET/release/bundle"

                    cd app-gui
                    npm ci
                    npm run build
                    cd ..

                    cargo tauri build --target $WINDOWS_TARGET --runner cargo-xwin -- --no-default-features --features bundled
                    '''
                }
            }
        }

        stage('Package Windows Plain') {
            steps {
                sh '''
                set -e

                mkdir -p dist/windows-plain dist/final

                BUNDLE_DIR="app-gui/src-tauri/$WINDOWS_PLAIN_DIR/$WINDOWS_TARGET/release/bundle"

                if [ ! -d "$BUNDLE_DIR" ]; then
                    echo "Windows plain bundle not found: $BUNDLE_DIR"
                    exit 1
                fi

                cp -r "$BUNDLE_DIR"/* dist/windows-plain/

                cd dist/windows-plain
                zip -r ../final/ExifFlow-plain-windows.zip .
                cd ../../
                '''
            }
        }

        stage('Archive Artifacts') {
            when {
                anyOf {
                    buildingTag()
                    expression { return params.FORCE_ARTIFACTS == true }
                }
            }
            steps {
                archiveArtifacts artifacts: 'dist/final/**', fingerprint: true
            }
        }

    }
}