# Development

There is nothing to install. Node 20 or later is enough.

```bash
npm run build   # src/, prompts/ and template/ -> index.html and skills/saidwhere/assets/template.html
npm test
```

- `src/core.js` reads the transcript and the answer and does the checking, `src/app.*` is everything around the viewer.
- `src/cards.js` has what the closed cards of the input screen say on a phone.
- `src/recorder.js` records the microphone and the computer's sound, `src/tape-store.js` keeps the recordings in IndexedDB, and `src/record-page.js` is what the page shows of them.
- `src/podcast.js` reads links, feeds and the transcripts of podcasts, and `src/podcast-page.js` is the window that imports an episode.
- `src/split.js` splits a sentence in two for Cut Recording, and finds the place in the recording by the times of the words and how loud it is there
- `src/lane.js` gives the copies of sentences on Cut Recording times of their own: lane 0 is the recording, and lane 1 the same recording 100,000 seconds later. No sound is copied. Whatever reads it turns a time back into one of the recording first (`inRecording`), and everything else, such as splits, edges and places taken out, goes by the times as they are, so it is only for that copy
- `src/copy.js` makes copies of sentences, with everything that was done to them, and reads the kept ones. They are numbered after all sentences of the recording, so making one changes no other number
- `src/edit.js` works out which pieces of a recording are left when sentences are deleted, muted or moved, and where the edges of the cuts are, also those moved by hand, and joins them. It also knows which sentences are one line of the list, and which words were corrected; neither changes the sound. `src/cut-page.js` is the page for it, Cut Recording. It is `index.html` under another address, `/cut`, or `#cut` when opened from disk. An open summary is `/summary#` and its transcript's id, or `#summary/` and the id from disk.
- `src/side-page.js` shows that list twice, beside each other or one above the other. The sentences and the edits are there once; each side has only lines of its own, and keeps its place when the other one changes something.
- `src/strip.js` works out which seconds of the recording the waveform beside a join shows, and how loud they are. `src/strip-page.js` is that waveform, with the handle that moves the cut.
- `src/pick.js` finds the words that were dragged over, and where they are in the recording. `src/pick-page.js` shows that in the waveform and asks before anything is taken out.
- `src/trim.js` takes places out of the middle of sentences, as times in the recording, and finds the pauses by how loud it is. `src/wave-page.js` is the waveform of a whole sentence where that is done.
- `src/mp3-worker.js` makes the MP3 that Cut Recording exports, in a worker. The encoder is [`vendor/lamejs`](../vendor/lamejs), under the LGPL-3.0 and not the MIT license. The build puts it into `index.html` unchanged, in a block of its own, so anyone can replace it.
- `src/tips.js` draws the tooltips, the same ones in both.
- `src/viewer.js` holds the changes the build makes to the viewer.
- `src/brand.js` holds the name and the default colors, `src/logo.svg` the logo.
- `template/template.html` is the base of the viewer. The build stops if something `src/viewer.js` changes is no longer in it.

Three further tests are optional:

```bash
# Compare with the skill's Python scripts instead of their saved results (needs python3; CI runs this)
SAIDWHERE_SKILL=1 npm test

# The whole flow in a real Chrome
PLAYWRIGHT=/path/to/node_modules/playwright-core npm run test:browser
# Only a few parts run at a time, those of browser-cut.mjs one after the other. If they still time out on a busy computer, name the ones to run
PLAYWRIGHT=/path/to/node_modules/playwright-core ONLY=lengths,flow node test/browser.mjs
PLAYWRIGHT=/path/to/node_modules/playwright-core ONLY=later,touched node test/browser-cut.mjs

# Whether the tests notice mistakes: puts one small mistake after another into src/ and lists those that no test noticed.
# All of it takes about nine minutes. A file or some of its lines are faster
npm run test:mutation
npm run test:mutation -- src/core.js:300-420
```

A mistake that nobody noticed is a question, not always a gap: some change nothing that anyone could see. Only files that `npm test` runs are looked at, and `src/edit.js` only when it is named. What the page does, in `src/*-page.js` and `src/app.js`, is tested in Chrome.

## The skill

The `saidwhere:saidwhere` skill lives in [`skills/saidwhere`](../skills/saidwhere), and [`.claude-plugin/plugin.json`](../.claude-plugin/plugin.json) makes this repository a Claude Code plugin. [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json) lists it, so `/plugin marketplace add june-in-exile/saidwhere` and `/plugin install saidwhere@saidwhere` install it from `main` here. The june-in-exile marketplace in [claude-plugins](https://github.com/june-in-exile/claude-plugins) lists it too. Raise the version in `plugin.json` when the skill changes, or Claude Code won't offer the update.

The summary screen is made in `src/` and `template/` only. The skill's pages use the same one: they skip the input screen and open straight on a summary that has its sources. `npm run build` writes it to `skills/saidwhere/assets/template.html` along with `index.html`. Never edit that file by hand. The tests fail when it is not the current one, and so does the check on every pull request.
