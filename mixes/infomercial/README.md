# Infomercials, shot locally

Local LTX-2.5 versions of the two Seedance clips, Astral Line and The Dream Institute. 768 x 576, 97 frames, about 3 minutes a take.

```
python3 mixes/infomercial/shoot.py astral:27 dream:27
../Dennis-LTX/runtime/.venv/bin/python mixes/infomercial/finish.py IN.mp4 OUT.mp4 "ASTRAL LINE"
sh mixes/infomercial/compare.sh SEEDANCE.mp4 LOCAL.mp4 OUT.mp4
```

- `shots.json`: `astral` and `dream` are the prompts behind the kept takes, seed 27. `-verbatim` is Seedance's own prompt. `-v1`, `-v3` and `-v4` are other attempts.
- Give the spoken line and the strange event separate timed segments. Seedance's one-paragraph prompt lost the lightning and misspelled a title.
- Ask for no text. `finish.py` draws the title, softens the picture, holds loud effects to voice level and adds hiss and FM chimes.
- Hair words are touchy. "Smooth blowout" goes sleek, "teased" and "wispy" go huge, "fluffy layers" goes curly.
- Dream seed 28 has the clearest sleeping reflection, but the cassette looks like a phone.

Takes and finished clips are in `data/mixes/infomercial/`, local only.

## From a Seedance still (closest match)

`still.py` pulls the first frame of a Seedance clip and removes the static title. The `astral-still` and `dream-still` shots start from it, so face, hair and set carry over. LTX makes the performance, camera and sound.

- Keeper: `astral-still:27`.
- Keeper: `dream-still:29`, then `sleep.py`, which keeps the reflection asleep to the end. In the raw take it wakes after half a second.
- Clean the title generously. A tight cleanup left a readable ghost on the jacket. A smooth smear is fine because the new title covers most of it.
- Keep music out of the prompt when there is a line to say. One take with a lullaby had no speech at all. `finish.py` adds the chimes.
