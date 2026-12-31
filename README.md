# SaidWhere

See where each point of a summary was said.

**[Open SaidWhere](https://saidwhere.xyz)** | [20-second introduction](https://saidwhere.xyz/intro) | [Live demo](https://saidwhere.xyz/demo)

## Why

An AI can sum up a meeting, a podcast or a lecture in a minute, but finding out whether the summary is right still means going through the whole recording again. SaidWhere links every point to the exact sentences it came from, so you can judge in seconds whether it holds up, and hear it when you have the recording. Points without a source are flagged.

![A summary says ten raised beds. SaidWhere puts that point beside the sentence at 1:20, “Let's start with eight”, and the reader corrects it. A point nobody said has no source and is flagged. There are three ways to start: with a recording, and AI writes the transcript and the summary; with a transcript, and AI writes the summary; or with a transcript and your own summary. All three lead to the same view.](docs/how-it-works.png)

## What it looks like

A podcast episode becomes a summary, and a click on a quote plays the original recording (20 seconds, with sound):

https://github.com/user-attachments/assets/122f11f5-08e0-41e1-84b3-bd1857ff06c4

![The summary screen for the demo, a Senate hearing with Nvidia CEO Jensen Huang. On the left, a point about when Huang learned of an investigation is open, with its two sources, at 49:04 and 49:28, and a flag saying the two dates disagree. Lines lead from each source to the same sentences, highlighted, in the transcript on the right. The first source is playing: the player at the bottom shows the sound and the sentence being said.](docs/summary-screen.png)

The summary is on the left, the transcript on the right, and lines lead from each point to its sources. This is the [demo](https://saidwhere.xyz/demo), a real three-hour Senate hearing with its recording. It opens without any setup.

## How to use it

1. **Open [saidwhere.xyz](https://saidwhere.xyz)** and add a recording or a transcript, record a meeting there, also an online one with everyone's voice in it, or import a podcast. If you already have a summary, add it too. Otherwise AI writes one.
2. **Press Said Where?**, and choose your own [AI service](docs/ai-services.md) with an API key, or a free code if you have one.
3. **Go through the points.** Click one to see and hear where it was said, correct it if needed, and tick it when it is right. The title, the date and the attendees can be changed there too.

SaidWhere doesn't decide whether a summary is right. It puts the evidence beside each point, and you judge.

[Using the page](docs/usage.md) has the rest, such as exports and earlier transcripts.

## Cut a recording by its transcript

[Cut Audio](https://saidwhere.xyz/cut) makes a long recording shorter without a sound editor. Delete a sentence from the transcript and it is gone from the sound too. You can also mute sentences or drag them into another order, one at a time or a whole section, and listen to each cut and move it a little when it sounds wrong. Then save the result as an MP3 or WAV file. The recording itself is never changed, and cutting sends nothing anywhere. Only making a transcript, when the recording has none yet, needs a speech-to-text service or a free code.

[Cutting the recording](docs/usage.md#cutting-the-recording) has the details and the keyboard shortcuts.

## Claude Code Skill

There is also a [skill](skills/saidwhere). Claude finds the sources and hands you the finished summary as one HTML file, without the page or an API key:

```
/plugin marketplace add june-in-exile/saidwhere
/plugin install saidwhere@saidwhere
```

## Privacy

On the page, your transcripts and summaries are kept in your own browser. When you press **Said Where?** or start a transcription, your transcript, summary or recording goes to the AI service you chose, or to our server if you use a free code. **Summarize** sends only the words you selected in the transcript, to the AI service you chose. Importing a podcast connects your browser to the podcast's servers.

With the skill, Claude reads the transcript, so it goes to the AI provider your Claude Code uses. The finished file stays on your computer.

[Privacy](docs/privacy.md) says what is sent and how long it is kept.

## License

[MIT](LICENSE)
