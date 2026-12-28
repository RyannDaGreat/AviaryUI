"""
Command. Write <docs root>/noskill/apps.json: the sorted ids of no-style-guidance builds (<docs root>/noskill/<id>/index.html). The hub reads it to link them.

Usage: python3 scripts/noskill_index.py [docs root]     (default docs/; scripts/build.sh all runs it on its output folder)
"""
import json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DOCS = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, "docs")
NOSKILL = os.path.join(DOCS, "noskill")
os.makedirs(NOSKILL, exist_ok=True)
ids = sorted(name for name in os.listdir(NOSKILL) if os.path.exists(os.path.join(NOSKILL, name, "index.html")))
json.dump(ids, open(os.path.join(NOSKILL, "apps.json"), "w"))
print("no-skill builds:", ids)
