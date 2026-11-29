# Observer — the supervisor for AI agents

The marketing site for [Observer](https://github.com/DusanCar-sudo/Observer), a standalone
supervisory runtime that sits between an AI agent and its model and governs the quality of the
agent's thinking: grounding, attention, context.

**Live:** https://dusancar-sudo.github.io/observer-site/

## What's here

Static site, no build step, no framework, no tracking. 320 KB total including imagery.

```
index.html          the page (assembled from parts/)
styles/             tokens · base · components · instruments
scripts/            loop.js (port of the real detector) · app.js (instruments, ledger, palette)
assets/             generative imagery, drawn in cairo — see _gen/img.py
parts/              page sections, concatenated into index.html
_gen/               image generator + screenshot harness (not shipped)
```

## The two instruments are real

- **Loop detector** — a faithful port of `packages/detectors/src/loop.ts`: same normalisation,
  same `(signature, resultHash)` match key, same sliding-window rate condition. Fires at
  iteration 5 on the 891-call corpus scenario; stays silent on legitimate polling.
- **Decision lattice** — `meet` over a permissiveness order, with a runtime assertion over all
  25 operand pairs. A model verdict is a ceiling and can only lower trust (invariant I5).

## Run locally

```sh
python3 -m http.server 8000
# open http://127.0.0.1:8000
```

## Credits

Design and copy: Dušan Milosavljević · Aura. Part of the Aura ecosystem — leanproiq.com ·
leanroboiq.online.
