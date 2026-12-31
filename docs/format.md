# Formats

A checked page is made from two files:

- the **transcript**, which the page turns into numbered sentences (`segments.json`, and `numbered.txt` for reading)
- **`claims.json`**, the summary, where each point names the sentences it came from. It is what the page asks the AI for. A file like this can also be added as the summary, beside its transcript

The page looks for every excerpt in the sentence it names, character by character. Only line breaks and repeated spaces make no difference. If it isn't there, the point is marked. Finding it only shows that the words are in the transcript; whether they support the point is for a person to judge.

Schemas: [`claims.schema.json`](claims.schema.json), [`segments.schema.json`](segments.schema.json). They cover the shape only. The rules that need the transcript are listed under [What is marked](#what-is-marked).

## Complete example

`transcript.txt`:

```text
[00:03] Ann: A third of the payment tests still fail.
[00:09] Bob: Then let's push the launch to the fourteenth.
[00:15] Ann: Fine. I'll have the tests done a week before.
```

`numbered.txt`, made from it:

```text
1|0:03 Ann: A third of the payment tests still fail.
2|0:09 Bob: Then let's push the launch to the fourteenth.
3|0:15 Ann: Fine. I'll have the tests done a week before.
```

`claims.json`:

```json
{
  "conclusion": [
    {"text": "The launch moves to the 14th.", "cites": [[2, "push the launch to the fourteenth"], [3, "Fine"]]}
  ],
  "actions": [
    {"topic": "Engineering", "claims": [
      {"text": "Ann", "children": [
        {"text": "Finish the payment tests by the 7th", "cites": [[3, "I'll have the tests done a week before"]]}
      ]}
    ]}
  ],
  "summary": [
    {"topic": "Launch", "claims": [
      {"text": "Reason: a third of the payment tests fail", "cites": [[1, "A third of the payment tests still fail"]],
       "flag": "Nobody said where the number comes from."},
      {"text": "Customers have been told", "cites": [], "flag": "The transcript doesn't mention it."}
    ]}
  ]
}
```

## claims.json

JSON, in one of two shapes. It may stand in a code block with text around it: the page takes out the JSON and never changes anything inside a string. An answer that comes as Markdown source (lines ending in `\`, `&#x20;` for indents, `\[` for `[`) is turned back first. If there are several, the last one of a fair size counts.

**An object** is a new summary with three blocks. Any of them may be left out, and no other key is allowed.

| Key | Value | On the page |
| --- | --- | --- |
| `conclusion` | list of points | one paragraph at the top. The block is shown even when it is empty |
| `actions` | list of topics | what happens next, usually one topic per person or team |
| `summary` | list of topics | the content |

**A list of topics** is an existing summary that is being checked. The page shows only these topics, in this order, without the three blocks:

```json
[{"topic": "Decisions", "claims": [{"text": "…", "cites": [[2, "…"]]}]}]
```

### Topic

| Key | Value |
| --- | --- |
| `topic` | the heading, text. Required when the topic has points |
| `claims` | list of points, required. A topic with an empty list is left out of the page |

### Point

| Key | Value |
| --- | --- |
| `text` | what the point says. Required, and not only spaces |
| `cites` | list of sources, each `[sentence number, excerpt]`. The number is a JSON number, not text. Leaving the key out is the same as `[]` |
| `children` | optional list of points under this one, nested as deep as needed. Each is checked like any other point |
| `flag` | optional text: why a person should look at this point. `null` and `""` count as no flag |
| `id` | optional name for the point: letters, digits, `-` and `_`, starting with a letter or digit, or a whole number above 0 |

Other keys in a topic or a point are ignored, except `b` in a topic, which the page uses itself.

**Excerpt.** It has to be part of that one sentence's text, exactly: same characters, script, case and punctuation. A run of spaces and line breaks counts as one space, on both sides. The speaker's name and the time are not part of the text.

**When a source may be missing.** A point needs at least one source, with two exceptions:

1. It has a `flag`, which should say why there is none.
2. It has `children`. It then only groups them, such as a person's name above that person's tasks. It isn't counted as a point and has no box to tick.

**`id`.** Ticks and edits are stored under the point's id. Without one, it is the first 8 hex digits of the SHA-1 of `text` in UTF-8. So they follow a point that is moved, and are lost when its text changes. Two points may not share an id, so the same text can't appear twice, unless one of the two is given an `id` of its own.

## What is refused

The page opens nothing, and says why, only when there is nothing sensible to show:

- There is no transcript, or no text in it.
- The JSON is broken or incomplete.
- An object has a key other than `conclusion`, `actions` and `summary`.
- The structure differs from the tables above, such as `cites` that isn't a list or `text` that isn't text.
- There is no point at all.

## What is marked

Everything else opens with all its points. The points below are flagged, in the same way as those with a `flag`, and the reason is added to the text of the flag.

| Problem | What the page does |
| --- | --- |
| the excerpt isn't in that sentence, or is blank | The source is taken out, the point's other sources stay, and the point is flagged. If exactly one other sentence contains these words, and they are at least 4 characters, the source is moved there without asking and nothing is flagged. If several do, or the excerpt is shorter, the nearest is offered |
| there is no sentence with that number | the same |
| no `cites`, no `flag` and no `children` | the point is flagged |
| `text` is missing or blank | the point is flagged and shown as "(no text)", and exports leave it out |
| the same `id`, or the same `text` without an `id`, as another point | both are shown, and the second is flagged and gets an id of its own, ending in `-2` |

A tick takes the blue dot away. Of the exports, only **HTML Page** carries it. When more than half of the quotes are nowhere in the transcript, the page also says that the answer was probably made from a different transcript.

A sentence number in quotation marks, `["12", "…"]`, is read as the number 12.

Two things are not marked, although they deserve a look: an excerpt that is far too short to prove anything ("the"), and a flag on a point whose source is fine.

The page's other inputs have rules too. The date must be `2026-01-05` or `2026-01-05 09:30`; when it is left out, the page and its exports have none (`build.py` uses the time of building). When the attendees are left out, they are the transcript's speakers, without labels that aren't names (`?`, `me`, `them`, `unknown`, anything starting with the word "speaker" or "participant", anything ending in a number), and none at all when the transcript has overlapping tracks.

## Transcript formats

UTF-8 text with any kind of line ending. The page tries these in order and takes the first that fits:

1. **JSON lines**: an array of `{"speaker", "start_ms", "end_ms", "text"}`. `text` and `start_ms` are needed, `end_ms` is optional, and a missing `speaker` becomes `?`. Lines with blank text are skipped. Other key names are not accepted, and the message says which were found. The array may be wrapped in an object under `lines`, `content`, `result` or `text`, also several levels deep and as a JSON string, or in `[{"type": "text", "text": "…"}]`, as MCP tools return it.
2. **Yogurt's Markdown export**: `**Name** (mm:ss)` or `**Name** (h:mm:ss)` alone on a line, with the text below. One such line is enough to choose this format, and everything before the first one is left out.
3. **SRT and WebVTT subtitles**. The speaker is taken from `<v Name>`, or from `Name:` at the start of the cue. Other tags are removed.
4. **A time at the start of the line**: `[mm:ss] Name: text`, `mm:ss text`, `(h:mm:ss) Name: text`. At least half of the lines that aren't blank must look like this.
5. **A name and a time on their own line**, with the text below: `Name 12:03`, `Name [12:03]`. At least 15% of the lines must look like this.
6. **No times**: `Name: text`, or a name on its own line with the text below, or plain text. A `Something:` counts as a speaker when it occurs more than once, or when at least 80% of the lines have one. A name on its own line is looked for only when there are no such speakers: it has to occur at least three times, have at most 20 characters, and such lines must make up at least 30% of the text. `#`, `-`, `*` and `>` with a space after them at the start of a line, and all `**`, are removed.

For 4 and 5, the times must also mostly go up (at most 5% may go back), because people mention times when they speak. Lines without a time belong to the entry above; lines before the first time are left out. A speaker's name is at most 30 characters and has no brackets, commas, full-width periods, question marks or exclamation marks in it.

The page also accepts a ready `segments.json` in place of a transcript.

## How sentence numbers come about

The entries are sorted by start time when there are times. Then each entry becomes one sentence and the sentences are numbered from 1, with two exceptions, where an entry is cut into pieces of up to about 55 characters, after `,`, `?`, `!`, their full-width forms, the ideographic full stop or a space:

- an entry of more than 400 characters in a format without end times (2, 4 and 5). Its pieces get estimated times, spread by text length until the next entry starts
- an entry of more than 90 characters in a transcript without times

So a "sentence" is really an entry of the transcript or a piece of one. The numbers depend on the transcript file alone: the same file always gives the same numbers, and an edited one may not. Characters are Unicode code points; an emoji may be more than one.

## segments.json

```json
{"timed": true, "end": 24, "dual": false, "estimated": [], "segments": [
  {"id": 1, "who": "Ann", "t": 3, "play": 3.5, "approx": false, "turn": 0, "text": "A third of the payment tests still fail.", "twin": null}
]}
```

| Field | Meaning |
| --- | --- |
| `timed` | `false` when the transcript has no times. Missing counts as `true` |
| `end` | length of the meeting in whole seconds. Without times, the number of sentences |
| `dual` | `true` when two tracks (microphone and computer audio) recorded the same speech, so the speakers can't be trusted: exactly two speakers, at least 10 sentences with exact times, and at least 40% of these found on the other track too |
| `estimated` | the stretches `[start, end]` in seconds that came from a cut-up long entry |
| `segments` | the sentences, in order |

Each sentence:

| Field | Meaning |
| --- | --- |
| `id` | the sentence number that `cites` uses, a whole number |
| `who` | the speaker as written in the transcript, `?` when unknown |
| `t` | start in whole seconds. Without times, the sentence number |
| `play` | where playback starts, in seconds. When the transcript only has whole seconds this is half a second later than `t`, because those times are rounded down. `0` without times |
| `approx` | `true` when the time is estimated |
| `turn` | which entry of the transcript it came from, counted from 0. The page doesn't use it |
| `text` | the text that excerpts are compared with |
| `twin` | with `dual`, the id of the same sentence on the other track, otherwise `null` |

`numbered.txt` has one line per sentence, `number|time speaker: text`. The time is `m:ss` or `h:mm:ss`, with `~` after it when it is estimated, and is missing when there are no times.

## Compared with the `saidwhere:saidwhere` skill

The page is a port of the skill's `parse.py` and `build.py`, and makes the same data from the same files when every quote is found. Both show the summary in the same viewer, which is made here. They differ in these places:

- `build.py` refuses the whole file for any problem under [What is marked](#what-is-marked). The page opens it. `check()` in `src/core.js` still applies the strict rule, in the same words, and the tests compare it with the scripts.
- Where the scripts would stop with a Python error, there is a message instead.
- An `id` is limited to the characters above, `flag` has to be text, `b` is refused, and every field of a ready `segments.json` is checked. `build.py` accepts other values here, and some of them break the page or end up in its HTML.

In a page with marked points, the reasons are part of the point's `f`, and `c` has only the sources that were found. When a quote that wasn't in its sentence is in another one, the point also has `alt`, a list of `[sentence number, excerpt]` that the reader can take instead.
