#!/usr/bin/env python3
"""Listening clips for the HSK 1 mock (content/mock/hsk1/h1-mock-1.yaml), same edge-tts voice as lesson words.
Usage: python3 scripts/build-mock-audio.py   → prototype/audio/mock/h1-mock-1/q01.mp3 … q20.mp3; skips existing
Needs the /tmp/etts venv (edge-tts)."""
import importlib.util, json, os, subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('media', os.path.join(ROOT, 'scripts/build-lesson-media.py'))
media = importlib.util.module_from_spec(spec); spec.loader.exec_module(media)

js = "import('yaml').then(Y=>{const m=Y.default.parse(require('fs').readFileSync('content/mock/hsk1/h1-mock-1.yaml','utf8'));console.log(JSON.stringify({id:m.id,items:m.sections[0].parts.flatMap(p=>p.items)}))})"
mock = json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
items = mock['items']
jobs = [(f"{it['say']} {it['q']}" if it.get('q') else it['say'], media.WORD_VOICE, f"{media.P}/audio/mock/{mock['id']}/q{i:02d}.mp3")
        for i, it in enumerate(items, 1)]
with ThreadPoolExecutor(8) as ex:
    res = list(ex.map(lambda j: media.tts(*j), jobs))
print(f"{mock['id']} audio: {res.count('ok')} new, {res.count('skip')} kept", *[r for r in res if r.startswith('FAIL')], sep='\n  ')
