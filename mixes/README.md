# Video Store • The mixing room

Make short films on this Mac where an ordinary place quietly breaks its own rules. Start each shot by asking **what could happen here that only this combination of footage and 3D could do?**

## What the week gave us · December 15–21

- The Store, prompt history, recovery tools and Titles made a reusable collection. The Library sees across the app, archives, renderer folders and selected project outputs. It groups identical files while leaving every copy in place.
- The local lab gave us a way to shoot missing material. LTX is fast enough to iterate here. Wan can wait for a specific shot that justifies a long test.
- The Surreal series found the tone. Play one impossible event straight. Channel 14 gave us a world of broadcasts to put inside that world. After Hours and Still Rolling give us longer shots where we can hold after the strange thing happens.

## [Open Mixing Room](http://127.0.0.1:4317/#mixing)

Click Background or Screen to browse footage, or send a clip from Library. Pick any Library clip for either slot, including a previous mix. Use the same clip twice to distort a piece of the background, or swap in a different world. Play shows a quick approximation. Blender renders the geometry, lighting and motion. The draft stays in this browser.

| Object | What happens to Screen | Try this |
| --- | --- | --- |
| Liquid mirror | Mercury reverses the image on a silver membrane with moving waves. | Push Ripples toward 80% with a rigid grid of windows. |
| Recursive TV | Feedback nests smaller television sets inside a CRT, all playing the same clip. | Set Depth to 3 and Scale to 170%. |
| Floating tower | Atrium spreads one picture across three floors, behind pillars and open stairs. | Use Offset to slide the middle floor away from the others. |
| Video helix | Coil cuts the image into 17 chrome-backed ribbons. | Start with low Twist, then increase it until the image breaks apart. |
| Receiver | A single vintage television plays the picture. | Rise brings the set up from below. |
| Portal | A brass frame surrounds a moving picture. | Choose Still to hold the frame in place. |

Still freezes object motion while footage plays. The effect slider carries its strength between objects. Some Library codecs may require a local render for playback in the browser.

Render locally makes a 3, 5 or 10 second MP4 at 576 × 384 and 24 fps. Both sources start at the beginning, crop to fill and loop. Audio comes from one selected clip when available. The server runs one local job at a time. Leave the server running. You can switch tabs while it works. Cancel stops the current mix and leaves partial work out of the Library.

Each render gets a new `data/mixes/studio/vNNN/` folder. Keep the hidden `scene/.texture.mp4` with the Blender scene. The review MP4 appears in Saved mixes. Assets are built from the bundled Python recipe. Arbitrary Blender files cannot be imported here.

## A session

1. **Find the room.** Open [Library](http://127.0.0.1:4317/#library). Search by project, action or filename. Choose a background with a readable camera move or a locked frame. Listen to the room before cutting.
2. **Pick the intrusion.** Find a second take. Let it play on a screen, wrap around an object or appear in a reflection. Use [local Create](http://127.0.0.1:4317/#create) only for missing footage.
3. **Stage it.** In Blender, match the horizon, light direction and lens. Render transparent frames. Keep a separate foreground layer for anything that should pass in front. Use the original sound as a starting point.
4. **Watch the cut.** Put a named MP4 in review. [Mixes](http://127.0.0.1:4317/#library/mixes) filters the Library to the mix folders. Rescan after rendering. Click Mixes again to return to all footage. Keep the clean cut before adding titles.

## Night Shift · first study

A hole opens in a parking lot. A television floats out, already broadcasting the office disaster. The orange spill on the case comes from a Blender light. The sound belongs to the lot. Both pictures come from the local Surreal series.

Run `python3 mix.py` from VIDEO_STORE for another version. Requires this Mac's Dennis-LTX install, both source picks, Blender (tested with 5.3) and FFmpeg. It checks the shared renderer lock and exits if busy. The recipe is specific to these 73-frame, 24 fps takes. It rebuilds the scene from [night_shift.py](night_shift.py) each time. Hand edits stay in their saved version.

| Where | What lives there |
| --- | --- |
| `../Dennis-LTX/surreal-series/` | Original picks, referenced in place |
| `mixes/` | Source recipes and this guide |
| `data/mixes/night-shift/v001/sources.json` | Paths for background, screen and sound |
| `scene/Receiver.blend` inside the version | Editable animated prop with linked movie. Use camera view and rendered shading |
| `passes/tv-####.png` | Transparent foreground frames |
| `review/Night Shift v001.mp4` | Composite for playback |

Keep a version together. Media under data is local and excluded from Git. For an archive, include the linked movies too.

**Next cut.** Bring a little smoke across the bottom of the set. Try a quiet burst of cabinet audio as the screen turns toward us. Then try the same set with a Channel 14 broadcast.
