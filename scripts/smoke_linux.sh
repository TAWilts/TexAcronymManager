#!/usr/bin/env bash
# Xvfb has no GPU buffers or desktop session. Only the test process needs
# software rendering and its own session bus.
set -euo pipefail

export GDK_BACKEND=x11
export WEBKIT_DISABLE_DMABUF_RENDERER=1
export LIBGL_ALWAYS_SOFTWARE=1
export NO_AT_BRIDGE=1
timeout 60s xvfb-run -a dbus-run-session -- "$@" --smoke-test
