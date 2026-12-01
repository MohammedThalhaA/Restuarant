# Chef mascot clips

The Orders screen plays a chibi 3D chef inside the C-curve circle. Each state is a short
seamless video loop. Drop the files into `web/public/mascot/` with these exact names —
the app finds them automatically (no code change). Any clip that is missing falls back
to the drawn SVG chef.

| File | State | When it plays |
| --- | --- | --- |
| `hello.mp4` | Hello / welcome | page opens (plays once) |
| `idle.mp4` | Idle | order is ready and waiting for the waiter; default |
| `waiting.mp4` | Waiting | order placed, kitchen hasn't started |
| `celebrate.mp4` | Celebrate | order placed, bill requested (plays once) |
| `cooking.mp4` | Cooking / working | status Cooking |
| `serving.mp4` | Serving / ready | status changes to Ready (plays once) |
| `tasting.mp4` | Tasting / thinking | status Served |
| `sleep.mp4` | Sleep | no interaction for 60 seconds; any tap wakes him |
| `feedback.mp4` | Asking for feedback | bill paid, rating form open (loops) |
| `vanakkam.mp4` | Vanakkam (thank you) | after the rating is sent (plays once) |

## Clip specs

- Square (1:1), 720×720 or larger, 2–5 seconds, **no audio**, H.264 `.mp4`.
- Plain white background (the circle is white, so edges blend in).
- Character centred with some margin — the circle crops the corners.
- Loops: start and end on the same pose. Easiest way: make one base image of the
  chef, then animate it with that image as **both the first and the last frame**.
- Keep each file small (under ~1.5 MB) so it loads fast on phones.

## Character prompt (same in every clip)

Chibi-style 3D character figurine, cute vinyl-toy look, big head and small body (about
2.5 heads tall), young friendly chef wearing a tall white chef hat (toque) and a white
double-breasted chef jacket, warm copper-orange neckerchief and a copper-brown apron,
holding a wooden spoon in one hand, big round dark eyes, warm confident smile, smooth
matte clay render, soft studio lighting, front view, full body, plain white background.

Then add the action for each state (idle, hello, cooking, tasting, waiting, celebrate,
serving, sleep).
