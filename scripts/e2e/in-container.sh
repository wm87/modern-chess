#!/bin/sh
# Runs the browser test inside the Playwright container, for computers on which
# Firefox and WebKit cannot be started directly. Needs "npm run build" first.
#   docker run --rm --ipc=host -e E2E_BROWSER=firefox -v "<project folder>:/source:ro" \
#     mcr.microsoft.com/playwright:v1.66.1-noble sh /source/scripts/e2e/in-container.sh
set -e
mkdir /work
# The installed packages belong to another operating system.
tar -C /source --exclude=./node_modules --exclude=./.tools --exclude=./.git -cf - . | tar -C /work -xf -
cd /work
npm ci --no-audit --no-fund --loglevel=error
xvfb-run --auto-servernum node scripts/e2e/run.mjs
