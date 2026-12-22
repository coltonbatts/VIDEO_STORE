"""Run a versioned local composite. The server supplies verified Library paths."""
from pathlib import Path
import subprocess, shutil, json, sys, os
from local import lock, external, root


def render():
    studio = '--studio' in sys.argv
    series = root/'surreal-series'
    data = json.load(sys.stdin) if studio else {}
    plate = Path(data.get('plate', series/'2-parking-lot-hole.mp4'))
    picture = Path(data.get('screen', series/'1-cabinet-tips.mp4'))
    settings = data.get('settings', {})
    frames = settings['seconds']*24 if studio else 73
    blender = shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
    for file in (plate, picture, Path(blender)):
        if not file.is_file():
            raise SystemExit(f'Missing {file}')
    folder = Path('data/mixes', 'studio' if studio else 'night-shift').resolve()
    for i in range(1,10000):
        version = folder/f'v{i:03}'
        if not version.exists():
            break
    else:
        raise SystemExit('Version limit reached')
    for sub in ['scene','passes','review']:
        (version/sub).mkdir(parents=True)
    sound = settings.get('sound','Background')
    manifest = dict(plate=str(plate), screen=str(picture), sound=sound, settings=settings)
    (version/'sources.json').write_text(json.dumps(manifest,indent=2))
    ff = ['ffmpeg','-nostdin','-v','error','-protocol_whitelist','file','-stream_loop','-1']
    if studio:
        # Keep a constant-rate texture next to the scene, outside Library scans.
        texture = version/'scene/.texture.mp4'
        subprocess.run(ff+['-i',picture,'-an','-vf','fps=24,scale=576:384:force_original_aspect_ratio=increase,crop=576:384,setsar=1',
                           '-frames:v',str(frames),'-pix_fmt','yuv420p','-c:v','libx264',texture],check=True)
        picture = texture
    subprocess.run([blender,'-b','-t','6','--factory-startup','--python-exit-code','1','-P',
                    'mixes/night_shift.py','--',version,picture],check=True)
    name = settings.get('asset','Night Shift')
    out = version/'review'/f'{name} {version.name}.mp4'
    temp = out.with_name('.render.mp4')
    args = ff+['-i',plate,'-framerate','24','-start_number','1','-i',version/'passes/tv-%04d.png']
    if sound == 'Screen':
        args += ['-protocol_whitelist','file','-stream_loop','-1','-i',data['screen']]
    args += ['-filter_complex','[0:v]fps=24,scale=576:384:force_original_aspect_ratio=increase,crop=576:384,setsar=1[bg];[bg][1:v]overlay=shortest=1[v]','-map','[v]']
    if sound != 'Silent':
        args += ['-map','2:a:0?' if sound=='Screen' else '0:a:0?','-c:a','aac']
    subprocess.run(args+['-t',str(frames/24),'-c:v','libx264','-crf','16','-movflags','+faststart',temp],check=True)
    os.rename(temp,out)
    print('RESULT '+str(out))


if __name__ == '__main__':
    with lock('.lab-worker',False) as lease:
        if lease is None or external():
            raise SystemExit('Local renderer busy. Try again when idle.')
        try:
            render()
        except subprocess.CalledProcessError as e:
            raise SystemExit(f'{Path(e.cmd[0]).name} failed. Check source playback and available disk space.')
