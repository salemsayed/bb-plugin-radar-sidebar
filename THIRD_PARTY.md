# Third-party code

## Bloub (MIT)

Source: https://github.com/meowsora/bloub at `e712fad5e593ee1718ea0973622210b90e2ebb28`, a fork of https://github.com/jeremy-prt/bloub at `b4bb3c1b5f93c7b87a2e8d620f667c4093d97749`. Read on 20 December 2026. No art, shapes, eyes or measured constants were taken; the bots keep their own characters.

| Ours | Adapted from | What |
| --- | --- | --- |
| `@keyframes radar-think` in `styles/stage.css` | `dotPulse` in `src/core/states.ts` (meowsora) | Three dots pulsing in turn: a raised cosine over the first half of each dot's staggered period, rest for the second half. Our period and stagger. |
| `@keyframes radar-nudge` in `styles/stage.css`, sampled | `popCurve` in `src/core/decor.ts` (meowsora and jeremy-prt) | The badge pop: `1 + (peak - 1) * sin(pπ) * (1 - 0.35p)`. Our peak and duration, plus a small tilt. |

```
MIT License

Copyright (c) 2026 Jérémy Perret
Copyright (c) 2026 MeowSora

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

https://github.com/NorbertBodziony/bloub (no clear license for the code we read) was read for ideas only; no code was taken from it.
