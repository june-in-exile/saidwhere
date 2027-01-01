# Using the page

The [README](../README.md#how-to-use-it) covers the usual way through. This page has the rest.

## The input screen

The cassette shows what you have put in, and the keys below it are what you can do next. Each key says what it does, and the red one is the likely next step.

You need a transcript or a recording. The summary is optional. With an empty cassette the keys are:

- **Record** makes [a recording here](#recording-on-the-page).
- **Upload** takes a sound or video file, which makes the transcript ([see below](#starting-from-a-recording)).
- **Import** gets [a podcast](#importing-a-podcast).
- **Paste** opens two boxes below the keys. In **Transcript**, paste it or choose an SRT, VTT, Markdown, JSON or TXT file, with or without times. In **Your Summary**, paste one you already have or choose a Markdown or TXT file. Leave it empty and the AI writes one. Pressing **Paste** again closes the boxes while they are empty.

You can also drop a file anywhere on the page.

Once something is in the cassette, the keys change:

- **Summarize** asks the AI for a summary with its sources and opens it. With only a recording, it makes the transcript first. Once there is a summary the key is called **Open Summary** and opens it without asking the AI again. When the transcript or your summary has changed since, the key makes a new summary in its place, and asks first when you have ticked or changed something in the one you have.
- **Check My Summary** opens the box for a summary of your own. When there is one, it asks the AI where each of its points was said, and opens the result.
- **Transcribe** makes only the transcript of a recording, without a summary.
- **Add Recording** puts a recording beside a transcript with times. It plays along in the summary and can be cut. You can also choose **Use** for one under [Recordings](#recording-on-the-page), below the keys, or add it later in the summary, with **Load Recording** at the bottom right. Either way it isn't sent anywhere.
- **Cut Recording** [cuts it](#cutting-the-recording).

While a recording makes the transcript, the transcript box is greyed out. Beside a transcript without times there is nothing a recording could do. Clear the transcript and add the recording to get one with times.

When a key is grey, hold the pointer over it to see why. On a touch screen, tap it.

**Remove**, on the label of the cassette, takes the recording out. **Start a New One**, beside it, empties the cassette. What you have now stays under [History](#history). When it can't be kept, the page says so and asks once more.

To have another summary and keep the one you have, press **Regenerate** at the top of an open summary, and say yes when it asks. The AI then writes a new summary of the same transcript, with ticks of its own. When the summary open is one you brought, the AI still writes its own, and yours stays as it was. The one you had stays under [History](#history), with its ticks and edits. The title, the date, the people and the sentences you corrected are the meeting's, so the new summary has them too.

The title, the date and the people are filled in for you where they are known: from the name of the transcript's file, the date of a recording made here, the podcast, and the speakers. Click them in the summary to change them. Without a title, a recording made here goes by the name you gave it, or by its date and time. The title can also be changed under **History**: double-click it, or press F2.

The last transcript, with its summary, comes back when you open the page again. Only the recording has to be loaded anew.

## Without an API key

On the [hosted copy](https://saidwhere.xyz), **Summarize** and **Check My Summary** offer two ways when you haven't filled in a service yet:

- **API Key**, recommended, opens the settings.
- **Free Code** is for a code you were given. It works for a limited number of uses a day, and the window shows how many are left with the code you enter. The page remembers the last code you entered. One that is refused stays in the box, so you can correct it, until you close the window.

You can also choose ahead of time: as long as one of the two services is missing, **AI Services** in the settings opens the same window, and **Save** keeps the code for the next time.

The window then shows how many people are ahead of you and what is being done. You can reload the page meanwhile. Closing the window cancels the job and deletes it. The use doesn't count then, unless the transcript of your recording was already done or you cancel many times a day. Once a recording has been sent, a reload goes on without it, so load it again in the summary to listen along. One you [recorded on the page](#recording-on-the-page) comes back by itself. Recordings can be up to 60 minutes long. For longer ones, use your own key.

What is sent, and what is kept for how long, is under [Privacy](privacy.md).

## History

**History**, in the bar on top, lists the transcripts kept in this browser on the left, the last opened first, and the recordings on the right. On a phone they are two tabs. Click one to go to it, from the input screen or from an open summary. Its ticks, edits and details come along, and so does its recording while it is [kept](#starting-from-a-recording). A transcript you haven't made a summary of yet is kept too when you open the list. One from before the list existed may say that its transcript has to be added again, because it wasn't kept then.

Click a recording to choose one of the transcripts that use it. **Open Summary** opens that transcript with its summary, or **Open** when it has no summary yet, and **Cut Recording** opens it to cut the recording. This works the same from every screen. On a phone these are under the three dots of the recording, with **Download** and **Rename**.

To know which recording is which, when several have the same name, press **Play** beside one. A timeline shows under it, as in the list on the input screen. Only one plays at a time, and it stops when History closes. Whatever else was playing, the summary behind or what you cut, stops for it.

An open summary has an address of its own, under /summary, so a reload stays there, your browser's Back and Forward work, and you can bookmark it. The address works only in this browser, because the summary is kept nowhere else. Click the logo to go to the home page, or **Back** at the top left.

Under the name of a transcript stands its recording, and a recording says how many transcripts use it. Point at one to see what belongs together, or press that line to keep it lit. On a phone it takes you to the other tab, with a button to go back. Double-click a name, or press F2, to change it. A transcript and its recording each have a name of their own, because several transcripts can come from one recording.

The clock with a date says when you last opened a transcript, and the hourglass until when a recording is kept.

A transcript with more than one summary lists them under its name, the newest first, each with when it was made. The ticked one opens when you click the transcript. Click another to open that one instead: it then opens with the transcript, until you choose another.

**Download** beside a transcript saves it as **Plain Text** or **Subtitles**, and the one beside a recording saves that. On a phone the three dots open all of this, with **Rename** and **Delete**.

**Delete** beside a transcript deletes it with all its summaries, ticks, edits and what you cut. Its recording stays, unless you tick that it goes too. If another transcript uses the recording, it always stays. **Delete** beside a recording deletes only that: the transcripts made from it stay, and can't be played any more. The bin at the top of each list deletes all of it. Every deletion asks first and can't be undone. Your AI services, the colors and pages you have exported stay.

In its last days a recording is marked in yellow, with when it expires. Download it if you want to keep it. After that, its transcript says when it expired.

A browser gives a page only so much room, about 5 million characters. An hour of talk can take 80,000, most of it the transcript. When it is full, the page says that changes are no longer kept, until you delete a transcript.

When you opened the page from disk, other HTML files you open from your computer could read the transcripts and summaries kept in this browser. Turn off **Keep history after this tab is closed** in the list to have them only in this tab. They survive a reload, and are gone once you close the tab. Turning it on again before that keeps them. Turning it off takes the other open tabs along. Turning it on doesn't: each tab keeps its history to itself until you turn it on there, too.

## Listening

Click a sentence, or a source under a point, to play the recording from there. If none is loaded, the page asks for it. Once you have closed that window, clicking the text doesn't ask again until you reopen the page, but clicking a time still does. While it plays, hold the mouse down anywhere on the page, except on buttons, menus and the timeline, to play at the fastest speed, the same as holding Space. Letting go returns to the normal speed and doesn't count as a click. Dragging while you hold also returns to the normal speed, and selects words or takes along what you pressed, as usual. On a touch screen a long press selects words instead. Shift ← → goes to the previous or next timestamp, and F searches the transcript. Press ? for all the shortcuts.

While the recording plays, the player shows how loud it is at that moment and the sentence being said, with the words that the open point quotes in color. Pausing brings back the small bar. In the settings, under **Player**, **Colors** makes it **Dark** or **Light**. **Opacity** and **Blur** there apply to it at all times: lower the opacity to see the text behind it. On an iPhone or iPad, and when your device is set to reduce motion, there is no picture of the sound.

**Read Aloud**, beside **Load Recording** at the bottom right, starts at the top of what is in view, whenever you like. In the window you can also choose **Read Aloud Instead**: a voice on your device then reads the transcript from that sentence on, and clicking another one goes on from there without asking. It is a voice reading the text, not the recording, so it can't tell you whether the transcript is right. A note points to the button that loads the recording later. Once it is loaded, it plays instead.

A transcript without times can only be read aloud: click a sentence, a source under a point, or **Read Aloud** at the bottom right. There is no **Load Recording** then, as nothing says where in the recording a sentence is. The page only uses voices that are built into the device, so nothing is sent anywhere. Without one, it doesn't offer to read.

## Cutting the recording

**Cut Recording** is a page of its own, at [/cut](https://saidwhere.xyz/cut), that turns a long recording into a shorter one by its transcript. Upload a recording there and Speech to Text makes the transcript. No summary is made. Or open it from the input screen with the key **Cut Recording**. It then goes on with what is there. When you add a recording to an empty cassette, the **Transcribe** window has **Cut Recording** too: it makes the transcript and opens it here, without a summary. It needs a recording: the one in the cassette, or the one kept in this browser that the transcript was made from. A transcript alone has nothing to cut, so the key is not there then. Recordings that are still kept in this browser are listed under **Your Recordings**, those you made and those you added: one that is **Ready to Cut** opens at once, one that **Needs Transcript** is transcribed first. A transcript whose recording is gone is not listed. Without any recording, you can drop one on the page. A transcript you choose under **History** brings its recording along if that is still kept.

Click a sentence to play from there. That never changes anything. Space plays and pauses, wherever you clicked last.

The **Delete** key takes the sentence you clicked last out of the list and out of the sound, which gets shorter: so does the strip in the player at the bottom. Only undo brings it back. The speaker at the end of the line **mutes** the sentence instead: it stays in the list, crossed out, and is silent for as long as it was. Press the speaker again to unmute it. Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac) undo and redo your changes until you leave the page. **Reset Changes**, at the top (**Reset** on a small screen), takes every deletion, mute, move and split away at once, after asking. One undo brings them all back. **New**, beside it, empties the page for the next recording. A phone or tablet has no keys for it, so there are **Undo** and **Redo** buttons above the list. When you come back, the first undo brings back everything that was deleted before. The player floats over the sentences like the one on the summary page, and follows the same **Player Colors**, **Player Opacity** and **Player Blur** settings.

To do this with several sentences, drag over them with the mouse, or click the first and Shift-click the last. On a touch screen, tap the first and hold your finger on the last. Then press Delete, or M to mute; the speaker of any selected line also works for all of them. A touch screen has no Delete key, so there a **Delete** button shows above the list while something is selected. When only some are muted, M mutes the rest first, and pressing it again unmutes them all. Esc deselects.

Click a muted sentence to hear how it sounds around it: it plays from the sentence before the silence to the one after. Under **Pressing a Muted Sentence** in the settings you can start up to ten sentences earlier, and go on for up to ten, or to the end.

To keep only part of a sentence, split it. Press the scissors beside it (or click the sentence and press S; on a touch screen **Split** is above the list), then click the place between two words. It becomes two lines, and each can be deleted, muted or moved like any other. The second one is selected, so Delete removes it right away. To join them again, undo it, or select both: the scissors are **Join** then. Transcripts that the page made with a service that sends the times of words are split where the word begins, or in the pause before it. Others, also those made before the page kept these times, are split at a guess that can be off by half a second or more. Listen, and use **Adjust** after deleting a half.

To change the order, drag what is selected, or drag one sentence by the dots at its start; the sound moves with it. When it goes far, press the dots instead, then the sentence it should go before, or **To the End**. Times stay those of the recording. Only Cut Recording and the export have your changes. The transcript and its summary stay as they are.

A line marks each place where something was deleted, or where sentences that were apart now meet. **Play Join** on it plays only that place, two and a half seconds on each side; **Play End** does the same where the last sentences were deleted. After Delete, J plays it too. The page cuts at the times in the transcript, or in the pause there if there is one, but where people speak without a pause or at the same time, part of a word can be left over or go missing. Transcripts with whole seconds only are less exact than those the page makes from a recording.

When a join sounds wrong, press **Adjust** beside it. **Part before ends** and **Part after begins** each move on their own, by 0.05 or 0.25 seconds: − is earlier in the recording, + is later. If the last word before the cut is clipped, let the part before end later. If something of the deleted sentence is still heard after it, let the part after begin later. Every step plays the join again. **Back to Automatic** takes both back to where the page had put them, and **Undo** takes back one step. An edge stops where it meets the other one, the next cut or the end of the recording. It stays with its sentence when you delete more on the other side of the cut, or move the sentence elsewhere. It goes when its sentence is deleted, or is beside its old neighbour again, until you press Undo. Playing and both exports use the places you chose.

With the keyboard, ↑ ↓ go from line to line and Shift+↑ ↓ select more, Enter plays from the line, J plays the join beside it, and Alt+↑ ↓ (Option on a Mac) move what is selected. Press ? for all the shortcuts, or open **Keyboard Shortcuts** in the settings.

**Export**, at the top, saves the result as a new file: MP3, about 1 MB a minute in stereo, or WAV in full quality, about 11 MB a minute. An hour as MP3 takes a minute or two. While it works you can pause it, go on from there or cancel. Your changes wait until it is done. The recording itself is never changed, cutting and exporting send nothing, and a summary stays as it is. What you cut is kept in this browser, so you can go on later with the same recording, also after correcting words in the transcript. It is deleted with its transcript. **Start a New One**, the plus at the top right, starts over, and the transcript you had is under **History**. The whole sound has to fit in memory: an hour in stereo works in Chrome on a computer, and a longer one is exported with less detail.

**Summarize**, beside the heading, makes a new summary of the result. The cut recording, as an MP3, becomes the next meeting on the input screen with only the sentences that are still heard, at their new times, and the AI writes its summary right away. Muted sentences are left out of that transcript. The meeting you had stays under **History** with its summary, and the title, date and attendees come along. The summary page doesn't follow what you cut: its transcript and its exports stay as they were.

## Flagged points

A point is flagged when one of its quotes isn't in the transcript, or when the AI had doubts about it. Open it to see why. If only the sentence number was wrong, it is corrected without asking. Tick the point when it is right, delete it, or drag the right sentence onto it. The blue dot shows only the flagged points. Changing a point's text clears its tick.

## Adding a point from the transcript

Select words in the transcript, in one sentence or across several, and a small bar opens beside them:

- **Summarize** has your AI service write one point from the selected words and choose which of them are its sources. Only the selected words are sent, with their times and speakers. Without a service of your own the bar says so, and **Set Up** opens the settings; once they are saved, the summary goes on. A free code doesn't cover this.
- **Write My Own** takes your own text. Every sentence you selected becomes a source. Enter adds the point, Shift+Enter starts a new line, and Esc closes the bar.

The point goes under the heading of the summary whose sources are nearest to what you selected. You can drag it elsewhere, edit it, or undo it. A page made by the skill or saved with **HTML Page** has no AI service, so it only has **Write My Own**.

## Correcting the transcript

Double-click a sentence of the transcript in the summary to correct it, or tap it twice on a phone. The word you pressed is selected, so you can type over it. Enter or a click elsewhere finishes, and Esc drops what you typed. A recording that plays stops meanwhile, and goes on after Enter or Esc. Leave the sentence empty to get back what was there first. Ctrl+Z (⌘Z on a Mac) undoes a correction, like any other change.

A correction is kept in this browser as you type, and is there again after a reload. The search, reading aloud, **Summarize** and every export use the new words, and a source that quotes the sentence shows them too. The text on the input screen stays as it was, so **Summarize** and **Cut Recording** still work with that. To use the corrected text there, export the transcript and add it as a new one.

## Arranging the summary

**New Heading**, at the end of the summary, adds a large heading. The + under a run of points adds a point.

Click the six dots beside a point or heading to turn it into something else, duplicate it or delete it.

- **Headings** come in three sizes: large, medium and small. A heading folds, moves and is deleted together with everything under it, smaller headings included.
- **Toggle List** makes a point that folds. Click its triangle to hide or show what is under it. To put a point in it, drag the point onto it, or press Tab on the point below it. Toggles are open again when you come back, and exports include what is folded.
- **Text Style** makes the whole point bold, italic, underlined or struck through, in any combination. No point has a style until you choose one. Exports keep them.

## Exports

The export menu first asks what to export: **HTML Page**, **Summary**, **Transcript** or, when one is loaded, **Recording**.

**Summary** can be copied, or saved as Markdown or PDF. To export only the points you have checked, choose **Checked Only** at the top of **Summary** or **HTML Page**. Copied text, Markdown and PDF don't carry the flags. **HTML Page** does: whoever opens it sees which points are still flagged, and why.

**Transcript** saves the whole transcript, with the speakers and [your corrections](#correcting-the-transcript), whatever is checked: **Plain Text** (.txt) with a time before every sentence, or **Subtitles** (.srt). A transcript without times only has Plain Text. Times inside long blocks are estimated, as on the page. A subtitle stays until the next one starts, or for as long as it takes to say it slowly, because the page doesn't keep when a sentence ended.

**Recording** saves the recording as it is. With several tracks there is a button for each.

**HTML Page** saves a single file that works on its own. It has the summary with your edits and ticks, or only its checked points if you chose **Checked Only**. The whole transcript is in it, so think before you share it. So is the recording, every track of it, when one is loaded: the file is then about a third larger than the recording, and whoever opens it can listen without loading anything. Without a recording, they can still have it read aloud by a voice of their own device. The other transcripts kept in this browser are never in it.

## Listening along

**Load Recording** in the summary takes one file, or several tracks of one recording chosen together, such as the microphone and the computer's sound that some recorders keep apart. They all start at 0:00 and play as one recording. The **tracks** button beside the speed mutes one at a time, and sets when each track starts, in seconds after the longest one (negative if it started before), to line them up by ear. The exported page keeps these starts.

If the times of the transcript and the recording are too far apart, a note in amber on top says that they may not belong together. You can go on all the same, or load another one. Times of day, such as 14:00, can't be compared.

The recording is still there when you press **Back**: it is under Recording, and comes along when you open the summary again or press **Cut Recording**. After a reload, or when you open the transcript under History, it is named there while it is kept in this browser; **Remove** keeps it from coming along.

## Recording on the page

**Record** asks whether you are in one room or in an online meeting. Tell everyone that you are recording. In some places the law requires their consent.

- **In Person** records your microphone, for a talk or a meeting in one room.
- **Online Meeting** records your microphone and what the computer plays, so the others are in it too.

For an online meeting the browser asks what to share, because it gives the sound only together with a picture. The picture isn't recorded, and the file is no larger.

- **A meeting in a browser tab**, such as Google Meet: choose its tab, and turn on the audio in that window.
- **A meeting in an app of its own**, such as Zoom or Teams: choose the whole screen, and turn on the audio. On a Mac this needs a recent macOS and browser, and the system may ask you to allow the browser to record the screen.

If you cancel, or share something without its audio, nothing is recorded. The page says so, and you can choose again or go on with the microphone (**Mic Only**). If the sharing ends during the meeting, the microphone goes on alone and the page says from when. Wear headphones, or the microphone may pick up the others a second time. Phones, Safari and Firefox don't give the computer's sound, so there **Record** starts at once, with only the microphone.

You can pause, and go to another tab meanwhile: the time in the bar on top leads back. On a phone, keep the screen on, because locking it can stop the recording. If the microphone is taken away, for example by a call, the page pauses or stops and keeps what it has.

After **Stop** you can listen to it in the window of the cassette: the timeline, 10 seconds back or forward, and the speed, from 0.75× to 2×. It stays there until the summary opens. Then:

- **Transcribe** goes on as with [a recording you add](#starting-from-a-recording). Its date becomes the date of the summary. If you stop it before there is a transcript, **Transcribe** starts it again.
- **Download**, on the label, saves it as a file.
- **Delete**, beside it, deletes it, after asking. There is no way to get it back.

The recording is written to this browser every second, unencrypted. After a reload or a crash it is listed again, up to the last second or so, and can be used, but not continued. Recordings go after 7 days, and the list shows the date. The gear in the bar on top changes that, from 1 to 30 days. More days count for the recordings you have already, too; fewer count only for new ones. Safari may delete them sooner, when you haven't used the page for 7 days. Double-click the name of a recording, which is its date at first, to give it another, which a download has too. **Play** lets you hear which one it is before you use it, and beside it are **Use**, **Download** and **Delete**. One recording plays at a time, and none while you record. The list stays below the keys whatever is in the cassette. **Use** puts the recording into the cassette, and nothing starts by itself: press **Summarize** or **Cut Recording** next. Beside a transcript with times it plays along with it, for example with a transcript you corrected and pasted. Once a recording has a transcript, made from it or one it was added beside, it is marked **Has a transcript**. With an empty cassette, **Use** then brings its transcript along, instead of making a new one. When it has more than one, for example because you corrected some words, you choose which. If you deleted them all, **Summarize** transcribes it again. You also find it under **History**, **Recordings**, where it can be renamed as well. Leave the name empty to go back to the date.

While one tab works on a recording, other tabs don't show it and can't delete it. If the browser runs out of room, the page asks you to stop and download.

When the page was opened from disk, a recording is only in this tab, and a reload loses it. Download it if you want to keep it. The page warns you before you leave.

Until you have stopped and chosen, only your own summary can be added meanwhile, with **Check My Summary**.

## Importing a podcast

**Import**, then **Podcast**, takes a link from Apple Podcasts or the address of a show's RSS feed. A link to an episode goes straight to it, and a link to a show lists its episodes. Apple gives the latest 200, a feed all that are in it. Links from Spotify and YouTube don't work, because those sites don't let other pages read them.

The page downloads the episode into this tab and then goes on as with [a recording you add](#starting-from-a-recording). The summary gets its title and date. You can change them in the summary. The audio is kept in this browser like [a recording you add](#starting-from-a-recording).

Many shows don't let web pages read their audio. The page then says so: download the episode from the show's site or a podcast app, and choose the file as your recording.

Some shows publish a transcript of their own. **Transcribe the audio** is still what is chosen for you, because its times always match. **Use the show's transcript** costs nothing, but ads are often added to the audio later, and then its times are off. The summary keeps saying so, also after a reload and in an exported page. If that transcript can't be read, or its times can't be right, the audio is transcribed instead.

Importing the same episode again brings its transcript back without paying for it twice. If the audio has another size by then, a note says that the times may be off. To make a new one, clear the transcript and press **Summarize**.

An exported page includes the audio of the episode. Check that you may share it.

A long recording has to be cut into parts, which takes a lot of memory. On a phone or tablet the page asks you to use a computer instead: from about two and a half hours with one channel, or an hour and a quarter with two.

## Starting from a recording

A recording without a transcript goes to the speech-to-text service under **Settings**, **AI Services** ([what it needs](ai-services.md#speech-to-text)), which sends back a transcript with a time for every line. A recording of more than 10 minutes goes in pieces, and the window says which one it is at. If you cancel, or it fails, the recording stays, and **Transcribe** starts it again. Speech to Text takes one track only. You can correct words in the box, and the times stay. If an AI service is filled in too, the summary follows by itself.

The last five transcripts are kept in this browser, so choosing the same recording again brings its transcript back at once. To make a new one, clear the transcript and add the recording again.

A recording you add is treated like one you make here, whenever and wherever you add it: before there is a transcript, on the summary page of a transcript that had none, or under **Cut Recording**. It is kept in this browser, unencrypted, for as many days as [recordings](#recording-on-the-page) are, 7 at first. You find it [on the input screen](#recording-on-the-page), to use it again, and under **History**, **Recordings**. You can rename, download and delete it in both places, and deleting its transcript asks whether it goes too. The same file is kept once, and adding it again starts its days anew. A file of more than 300 MB, or one the browser has no room for, isn't kept and works all the same, but has to be chosen again after a reload. The same goes for a page opened from disk. When you open its transcript again, the recording is loaded by itself.

## A summary that already has its sources

A [`claims.json`](format.md) needs no AI service. Add it with **Paste**, as your summary, or drop it anywhere on the page, add its transcript and press **Open Summary**. The [`saidwhere:saidwhere` skill](../skills/saidwhere) makes such files too.
