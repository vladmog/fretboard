"""Trim excess clip-edge silence without cutting internal word pauses."""
from pathlib import Path
import subprocess
import tempfile
root=Path(__file__).resolve().parents[1]/'static/audio/faye'
for source in sorted(root.glob('*.m4a')):
    with tempfile.TemporaryDirectory() as directory:
        output=Path(directory)/source.name
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(source),'-af',
            'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.008,areverse,'
            'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.015,areverse',
            '-ar','24000','-ac','1','-c:a','aac','-b:a','64k',str(output)],check=True)
        source.write_bytes(output.read_bytes())
print('Trimmed clip-edge silence in',len(list(root.glob('*.m4a'))),'recordings')
