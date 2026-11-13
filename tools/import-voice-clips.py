#!/usr/bin/env python3
"""Import completed generation jobs into the offline voice pack.
Usage: python3 tools/import-voice-clips.py /path/to/completed-jobs.json
The JSON array contains index, job_id, and result_url; indices match the catalog.
Requires ffmpeg. Existing clips are skipped. This tool is never used by the app.
"""
import json
import array
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
destination = root / 'static/audio/faye'
destination.mkdir(parents=True, exist_ok=True)
catalog = json.loads((root / 'static/data/voice-faye.json').read_text())
allowed = set(catalog['entries'].values())
jobs = json.loads(Path(sys.argv[1]).read_text())
for job in jobs:
    name = f'{job["index"]:03}.m4a'
    if name not in allowed or not job.get('result_url'):
        continue
    output = destination / name
    if output.exists():
        continue
    url = job['result_url']
    if not url.startswith('https://'):
        raise ValueError('Expected an HTTPS generation result')
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / 'source.wav'
        subprocess.run(['curl', '--fail', '--silent', '--show-error', '--location',
                        '--output', str(source), url], check=True)
        subprocess.run([
            'ffmpeg', '-v', 'error', '-y', '-i', str(source), '-af',
            'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.008,'
            'areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.015,'
            'areverse,loudnorm=I=-18:TP=-1:LRA=7',
            '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', str(output)
        ], check=True)
    decoded = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(output),
                              '-ar', '24000', '-ac', '1', '-f', 's16le', '-'],
                             check=True, capture_output=True).stdout
    samples = array.array('h', decoded)
    if not samples or max(abs(x) for x in samples) < 1000 or not 0.12 < len(samples)/24000 < 10:
        output.unlink()
        raise ValueError(f'Invalid or silent voice clip: {name}')
    print(name, flush=True)
print(f'{len(list(destination.glob("*.m4a")))} clips available')
