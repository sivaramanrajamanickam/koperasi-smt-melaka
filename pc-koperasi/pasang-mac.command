#!/bin/bash
# macOS: klik dua kali fail ini dalam Finder
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Pasang Node.js LTS dari https://nodejs.org dahulu."; read -r; exit 1; fi
npm install --omit=dev && node scripts/sediakan.js && npm start
