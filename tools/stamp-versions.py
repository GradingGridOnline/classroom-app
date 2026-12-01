#!/usr/bin/env python3
"""Adds a version tag (?v=<content hash>) to every js/ and css/ file a page loads, so browsers fetch a file again as
soon as it changes (GitHub Pages lets browsers keep files ~10 minutes, and a normal reload doesn't refetch them).
Run from the repository root before each commit:  python3 tools/stamp-versions.py"""
import hashlib, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
ref = re.compile(r'((?:src|href)=")((?:js|css)/[^"?#]+)(?:\?v=[0-9a-f]*)?(")')
cache, changed = {}, []

def tag(path):
    if path not in cache:
        f = root / path
        cache[path] = hashlib.sha1(f.read_bytes()).hexdigest()[:8] if f.is_file() else None
    return cache[path]

for page in sorted(root.glob("*.html")):
    text = page.read_text(encoding="utf-8")
    new = ref.sub(lambda m: m.group(1) + m.group(2) + (f"?v={tag(m.group(2))}" if tag(m.group(2)) else "") + m.group(3), text)
    if new != text:
        page.write_text(new, encoding="utf-8"); changed.append(page.name)
print("stamped:", ", ".join(changed) if changed else "nothing changed")
