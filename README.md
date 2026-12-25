# Saidwhere

See where in the meeting each point of a summary was said.

An AI can write meeting minutes in a minute, but finding out whether they are right still means going through the whole meeting again. Saidwhere is for that second part. It links every point to the exact sentences it came from, so you can judge in seconds whether it holds up, and hear it when you have the recording.

![A summary says ten raised beds. Saidwhere puts that point beside the sentence at 1:20, “Let's start with eight”, and the reader corrects it. A point nobody said has no source and is flagged. With only a transcript, AI writes the summary, and with only a recording, AI writes both. All three lead to the same view.](docs/how-it-works.png)

## What it is for

**Checking minutes that already exist** is the main use. Whoever or whatever wrote them, add them together with the transcript, and every point gets its sources. Points without one are flagged.

**Starting without a summary** works too. Give it only a transcript, and an AI writes the summary. Give it only a recording, and the recording becomes a transcript with times first. The new summary opens in the same view, with its sources, and is there to be checked like any other.

So a transcript or a recording is all you need. The summary is always optional.

**New to it?** [See the 20-second introduction](https://saidwhere.vercel.app/intro), or [open the demo](https://saidwhere.vercel.app/demo): the full three-hour Senate hearing with Nvidia CEO Jensen Huang, with its public-domain recording, ready to play and check, no API key needed. The page links to it too, under the gear on its first screen: **What is Saidwhere?**

| You have | You get |
|---|---|
| a transcript and a summary | your summary, every point linked to its sources |
| only a transcript | a new summary, linked in the same way |
| only a recording | a transcript with times, and a new summary, linked in the same way |
| a recording and a summary | a transcript with times, and your summary, every point linked to its sources |

**What it doesn't do** is decide whether a summary is right. The page looks up every quote in the transcript, character by character, and flags the points whose quotes are not there. Whether a quote also supports its point is for you to judge: that is what the page makes quick.

There is no AI in the page itself. It asks an AI service of your choice.

**There are two ways in**, and both end in the same summary screen:

- **With Claude Code**, use the [`saidwhere:saidwhere` skill](skills/saidwhere) in this repository. Claude finds the sources and hands you the finished summary as one HTML file. You need neither this page nor an AI service. To install it:

  ```
  /plugin marketplace add june-in-exile/claude-plugins
  /plugin install saidwhere@june-in-exile
  ```

- **Without it**, use this page with an AI service, a company's or one you run yourself.

## Quick Start

Download `index.html` and open it in a browser. There is nothing to install.

1. **Set up an AI service**, once: press the gear, then **AI Services**, and fill in the address, your API key and the model. Any service that takes the common `/v1/chat/completions` request and allows requests from web pages will do. See [AI services](docs/ai-services.md).
2. **Add the transcript**, with or without times, or, if you don't have one, the recording beside it, which needs a speech-to-text service. If you have both, add the transcript here and load the recording in the summary, to listen along.
3. **Add the summary** you want checked on the left. This is optional: leave it empty and the AI writes one.
4. **Press Find Sources**, then go through the points. Click one to see its sources in the transcript, and tick it when it is right. A flagged point has a quote that isn't in the transcript, or one the AI had doubts about.

![The summary screen for the example meeting. On the left, the point “Ten raised beds will be built at first” is open, with its two sources, at 1:04 and 1:20, and a flag saying the transcript says eight beds. Lines lead from each source to the same sentences, highlighted, in the transcript on the right.](docs/summary-screen.png)

To try it without an AI service, drop `transcript.txt` and `claims.json` from [`examples/`](examples) on the page and press **Open Summary**.

[Using the page](docs/usage.md) has the rest: flagged points, exports, starting from a recording, and opening a summary that already has its sources.

## Privacy

The page sends nothing by itself, and there is no tracking. With your own services there is no server of ours in between, except on the [hosted copy](#hosted-copy) for the addresses it passes on. Only when you press **Find Sources**, or **Start** for a recording, or open the list of models in the settings, does something go out, with your API key: the recording to the speech-to-text address you entered, the prompt with the whole transcript to the AI address, only the key for the list of models (`GET …/v1/models`), and nothing anywhere else. The screen that shows the summary can't send anything: there the browser blocks every request.

**The free option** is the exception, and only on the hosted copy. When you press **Find Sources** or add a recording without a service of your own, the page asks our server whether the free option is open. Nothing about your meeting goes along. A code you type is checked there, to show how many uses it has left. If you then enter a code under **Free Code** and press **Continue**, your transcript, your summary and your recording go to our server, and an AI provider processes the transcript. The recording and the transcript are deleted there when the job is done, and the result as soon as your page has it, or after an hour at most. To count the uses of a day, our server keeps your IP address only as a code it can't be read from, whose key changes every day. To see where the free option gets stuck, it also keeps for 30 days which steps a job went through, how long they took and why something was refused, failed or was cancelled, without your meeting, your code or your address. The free code and the job under way are kept in this browser. For a confidential meeting, use a service you trust with your own key.

Every meeting you open, with its transcript, its summary, your ticks and edits and the details you type, the last transcript and summary you entered, the last five transcripts made from recordings (each with the recording's name, size and date), the AI's answers and the addresses and API keys of the services are kept in this browser's local storage, unencrypted. The keys are never part of an exported file, and neither is any meeting but the one you export. **Meetings**, in the bar on top, lists what is kept and deletes it, one by one or all at once. The addresses and keys stay until you empty them in the settings.

When you open `index.html` from disk, the browser lets every other HTML file opened from your computer read that storage. So the API keys are then kept only in the tab, until you close it, and **Meetings** has a switch that does the same with your meetings.

**Find Sources** sends the whole transcript to whoever runs the service, unless it is a machine of your own.

## Formats

[`docs/format.md`](docs/format.md) describes `claims.json`, the transcript formats, and what happens when a quote isn't found. There are JSON Schemas for [`claims.json`](docs/claims.schema.json) and [`segments.json`](docs/segments.schema.json). The prompts are in [`prompts/`](prompts): [`new-summary.md`](prompts/new-summary.md) and [`add-sources.md`](prompts/add-sources.md).

## Development

There are no dependencies. Node 20 or later is enough.

```bash
npm run build   # -> index.html
npm test
```

[Development](docs/development.md) describes the code, the optional tests, and how the skill in [`skills/saidwhere`](skills/saidwhere) gets the summary screen.

## Hosted copy

Vercel deploys `main` after every push, once the tests pass there. [`vercel.mjs`](vercel.mjs) serves `index.html`, the introduction from [`slides/`](slides) at `/intro` and the demo at `/demo`: the same page, which opens the meeting in [`examples/huang-hearing`](examples/huang-hearing) (see [`examples/demo-meeting.mjs`](examples/demo-meeting.mjs)) and shows a first-visit tour, and passes a few paths on to two services that don't take requests from other sites. Their addresses are not in this repository. They are environment variables of the Vercel project, for Production and Preview, and each ends in `/v1`:

| Variable | Service | Address to fill in under **Settings**, **AI Services** | Paths |
| --- | --- | --- | --- |
| `AI_GATEWAY_URL` | AI Gateway | `https://<project>.vercel.app/v1` | `models`, `chat/completions`, `audio/transcriptions` |
| `GPUSTACK_URL` | GPUStack, for speech to text | `https://<project>.vercel.app/gpu/v1` | `models`, `audio/transcriptions` |

The free option needs a third variable, `FREE_SERVICE_URL`, the address of a service of our own. It ends in `/free/v1` and requests go to it at the same path. It may be missing: the page then offers only your own services.

The key is one of the service itself: a personal token for the gateway, an API key for GPUStack. Neither belongs in the environment variables or in this repository. When one of the two in the table is missing, the build stops and the copy that is online stays as it is. A changed variable takes effect with the next deployment.

On that copy, the key, the transcript and the recording go through Vercel on their way to the service. Vercel ends a request after 120 seconds.

## License

[MIT](LICENSE)
