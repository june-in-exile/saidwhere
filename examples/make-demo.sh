#!/usr/bin/env bash
# Builds slides/saidwhere-demo.html, served at /demo: the summary screen of examples/huang-hearing, which plays examples/huang-hearing/recording.mp3,
# so a visitor can hear and check it without an AI service. Run it again after "npm run build" changes the viewer.
# examples/huang-hearing/SOURCE.md says where the recording and transcript come from.
# To hear it locally, copy the recording beside the page: cp examples/huang-hearing/recording.mp3 slides/demo-recording.mp3 (it is not committed there).
set -euo pipefail
cd "$(dirname "$0")/.."
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
python3 skills/saidwhere/scripts/parse.py examples/huang-hearing/transcript.txt -o "$W"
cp examples/huang-hearing/claims.json "$W/"
python3 skills/saidwhere/scripts/build.py "$W" --title "Senate Banking hearing: Nvidia CEO Jensen Huang (demo)" --when "2026-12-03" --key saidwhere-demo-huang -o "$W/page.html"
# The recording stays a file of its own beside the page (vercel.mjs copies it to /demo-recording.mp3), so the page opens at once and the recording streams as it plays
# The first-visit tour from examples/demo-tour.html goes in as well
python3 - "$W/page.html" slides/saidwhere-demo.html examples/demo-tour.html <<'EOF'
import sys
page, out, tour = sys.argv[1:]
h = open(page, encoding='utf-8').read()
tag = open(tour, encoding='utf-8').read() + '<script type="application/octet-stream" class="rec" data-name="recording.mp3" data-type="audio/mpeg" data-off="0" data-src="demo-recording.mp3"></script>'
i = h.rfind('</body>')
open(out, 'w', encoding='utf-8').write(h[:i] + tag + h[i:])
print(out)
EOF
