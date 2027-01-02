# Using the page

The [README](../README.md#how-to-use-it) covers the usual way through. This page has the rest.

## The input screen

You need a transcript or a recording. The summary is optional.

- **The summary** goes on the left: paste it, or choose a Markdown or TXT file. Leave it empty and the AI writes one.
- **The transcript** goes in the middle: paste it, or choose an SRT, VTT, Markdown, JSON or TXT file, with or without times. It is drawn as a sound wave, higher where more is said.
- **The recording**, on the right, makes the transcript when you have none ([see below](#starting-from-a-recording)). You can add a file with **Upload**, or by dropping it on the box, [record it here](#recording-on-the-page), or [import a podcast](#importing-a-podcast). While a recording makes the transcript, the transcript box is greyed out. Beside a transcript with times the recording is optional: it plays along in the summary, and **Cut Recording** cuts it. Choose a file then, or **Use** one from [Recordings](#recording-on-the-page), below the buttons. Beside a transcript without times there is nothing a recording could do, so it is greyed out. Clear the transcript, or remove or delete the recording, to switch.

**Start a New One**, the plus to the right of **Start Here** (on a phone, under it), empties the boxes. What you have now stays under [History](#history). When it can't be kept, the page says so and asks once more.

On a phone, each of these is a card that opens when you tap its name, one at a time. A closed card says what is in it, and **Said Where?** and **Cut Recording** stay at the bottom of the screen.

When a button is grey, hold the pointer over it to see why. On a touch screen, tap it.

If you have both, add both here: the transcript, and the recording under Recording. You can also add the recording later in the summary, with **Load Recording** at the bottom right. Either way it is only for playback and cutting, and isn't sent anywhere. It needs a transcript with times. If your transcript doesn't have a time on every line, clear it and add the recording here to get one that does.

- **Said Where?** asks the AI and opens the result. Pressed again, it opens the same summary without asking the AI again. When the transcript or summary box has changed since, it makes a new summary in its place, and asks first when you have ticked or changed something in the one you have.

To have another summary and keep the one you have, press **Regenerate**, the circling arrow at the top of an open summary, and say yes when it asks. The AI then writes a new summary of the same transcript, with ticks of its own. When the summary open is one you brought, the AI still writes its own, and yours stays as it was. The one you had stays under [History](#history), with its ticks and edits. The title, the date, the people and the sentences you corrected are the meeting's, so the new summary has them too.

The title, the date and the people are filled in for you where they are known: from the name of the transcript's file, the date of a recording made here, the podcast, and the speakers. Click them in the summary to change them. Without a title, a recording made here goes by the name you gave it, or by its date and time. The title can also be changed under **History**: double-click it, or press F2.

The last transcript, with its summary, comes back when you open the page again. Only the recording has to be loaded anew.

## Without an API key

On the [hosted copy](https://saidwhere.xyz), **Said Where?** offers two ways when you haven't filled in a service yet:

- **API Key**, recommended, opens the settings.
- **Free Code** is for a code you were given. It works for a limited number of uses a day, and the window shows how many are left with the code you enter. The page remembers the last code you entered. One that is refused stays in the box, so you can correct it, until you close the window.

You can also choose ahead of time: as long as one of the two services is missing, **AI Services** in the settings opens the same window, and **Save** keeps the code for the next time.

The window then shows how many people are ahead of you and what is being done. You can reload the page meanwhile. Closing the window cancels the job and deletes it. The use doesn't count then, unless the transcript of your recording was already done or you cancel many times a day. Once a recording has been sent, a reload goes on without it, so load it again in the summary to listen along. One you [recorded on the page](#recording-on-the-page) comes back by itself. Recordings can be up to 60 minutes long. For longer ones, use your own key.

What is sent, and what is kept for how long, is under [Privacy](privacy.md).

## History

**History**, in the bar on top, lists the transcripts kept in this browser on the left, the last opened first, and the recordings on the right. On a phone they are two tabs. Click one to go to it, from the input screen or from an open summary. Its ticks, edits and details come along, and so does its recording while it is [kept](#starting-from-a-recording). A transcript you haven't made a summary of yet is kept too when you open the list. One from before the list existed may say that its transcript has to be added again, because it wasn't kept then.

Click a recording to choose one of the transcripts that use it. **Open Summary** opens that transcript with its summary, or **Open** when it has no summary yet, and **Cut Recording** opens it to cut the recording. This works the same from every screen. On a phone these are under the three dots of the recording, with **Download** and **Rename**.

To know which recording is which, when several have the same name, press the play button beside one. A timeline shows under it, as in the list on the input screen. Only one plays at a time, and it stops when History closes. Whatever else was playing, the summary behind or what you cut, stops for it.

An open summary has an address of its own, under /summary, so a reload stays there, your browser's Back and Forward work, and you can bookmark it. The address works only in this browser, because the summary is kept nowhere else. Click the logo to go to the home page, or the arrow at the top left to go back.

Under the name of a transcript stands its recording, and a recording says how many transcripts use it. Point at one to see what belongs together, or press that line to keep it lit. On a phone it takes you to the other tab, with a button to go back. Double-click a name, or press F2, to change it. A transcript and its recording each have a name of their own, because several transcripts can come from one recording.

The clock with a date says when you last opened a transcript, and the hourglass until when a recording is kept.

A transcript with more than one summary lists them under its name, the newest first, each with when it was made. The ticked one opens when you click the transcript. Click another to open that one instead: it then opens with the transcript, until you choose another.

The arrow beside a transcript downloads it as **Plain Text** or **Subtitles**, and the one beside a recording downloads that. On a phone the three dots open all of this, with **Rename** and **Delete**.

The bin beside a transcript deletes it with all its summaries, ticks, edits and what you cut. Its recording stays, unless you tick that it goes too. If another transcript uses the recording, it always stays. The bin beside a recording deletes only that: the transcripts made from it stay, and can't be played any more. The bin at the top of each list deletes all of it. Every deletion asks first and can't be undone. Your AI services, the colors and pages you have exported stay.

In its last days a recording is marked in yellow, with when it expires. Download it if you want to keep it. After that, its transcript says when it expired.

A browser gives a page only so much room, about 5 million characters. An hour of talk can take 80,000, most of it the transcript. When it is full, the page says that changes are no longer kept, until you delete a transcript.

When you opened the page from disk, other HTML files you open from your computer could read the transcripts and summaries kept in this browser. Turn off **Keep history after this tab is closed** in the list to have them only in this tab. They survive a reload, and are gone once you close the tab. Turning it on again before that keeps them. Turning it off takes the other open tabs along. Turning it on doesn't: each tab keeps its history to itself until you turn it on there, too.

## Listening

Click a sentence, or a source under a point, to play the recording from there. If none is loaded, the page asks for it. Once you have closed that window, clicking the text doesn't ask again until you reopen the page, but clicking a time still does. While it plays, hold the mouse down anywhere on the page, except on buttons, menus and the timeline, to play at the fastest speed, the same as holding Space. Letting go returns to the normal speed and doesn't count as a click. Dragging while you hold also returns to the normal speed, and selects words or takes along what you pressed, as usual. On a touch screen a long press selects words instead. Shift ← → goes to the previous or next timestamp, and F searches the transcript. Press ? for all the shortcuts.

While the recording plays, the player shows how loud it is at that moment and the sentence being said, with the words that the open point quotes in color. Pausing brings back the small bar. The player has the colors of the page. In the settings, under **Player**, **Colors**: **Contrast** makes it dark on a light page, and light on a dark one. **Opacity** and **Blur** there apply to it at all times; if text behind it gets in the way, raise the opacity. On an iPhone or iPad, and when your device is set to reduce motion, there is no picture of the sound.

**Read Aloud**, beside **Load Recording** at the bottom right, starts at the top of what is in view, whenever you like. In the window you can also choose **Read Aloud Instead**: a voice on your device then reads the transcript from that sentence on, and clicking another one goes on from there without asking. It is a voice reading the text, not the recording, so it can't tell you whether the transcript is right. A note points to the button that loads the recording later. Once it is loaded, it plays instead.

A transcript without times can only be read aloud: click a sentence, a source under a point, or **Read Aloud** at the bottom right. There is no **Load Recording** then, as nothing says where in the recording a sentence is. The page only uses voices that are built into the device, so nothing is sent anywhere. Without one, it doesn't offer to read.

## Cutting the recording

**Cut Recording** is a page of its own, at [/cut](https://saidwhere.xyz/cut), that turns a long recording into a shorter one by its transcript. Upload a recording there and Speech to Text makes the transcript. No summary is made. Or open it from the input screen with **Cut Recording**, beside **Said Where?**. It then goes on with what is there. When you add a recording to empty boxes, the **Transcribe** window has **Cut Recording** too: it makes the transcript and opens it here, without a summary. It needs a recording: one under Recording, or the one kept in this browser that the transcript was made from. A transcript alone has nothing to cut, so the button is grey then. Recordings that are still kept in this browser are listed under **Your Recordings**, those you made and those you added: one that is **Ready to Cut** opens at once, one that **Needs Transcript** is transcribed first. A transcript whose recording is gone is not listed. Without any recording, you can drop one on the page. A transcript you choose under **History** brings its recording along if that is still kept.

Click a sentence to play from there. That never changes anything. Space plays and pauses, wherever you clicked last. Hold it to play at the fastest speed; letting go returns to the speed you chose beside the player. While it plays, holding the mouse down on a sentence or an empty part of the page does the same, and letting go doesn't count as a click. Dragging while you hold also returns to the chosen speed, and selects sentences as usual. Voices keep their pitch at every speed, and the exported file is always at normal speed. The settings have the same **Player** options as the summary: the fastest speed, **Colors**, **Opacity** and **Blur**. What you set on one page holds on the other, in other tabs too.

The list doesn't move while it plays, so you can work on another part meanwhile. When the sentence that plays is out of sight, **Jump to What Plays** shows above the player and takes you there.

The **Delete** key takes the sentence you clicked last out of the list and out of the sound, which gets shorter: so does the strip in the player at the bottom. Only undo brings it back. The speaker at the end of the line **mutes** the sentence instead: it stays in the list, crossed out, and is skipped when you listen and in the exported file, which gets shorter too. Press the speaker again to unmute it. Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac) undo and redo your changes until you leave the page. **Reset All Changes**, the arrow at the top, takes every deletion, mute, move, copy, split and join away at once, and brings back all sound that was taken out of sentences, after asking. Corrected words stay. One undo brings them all back. The plus beside it, **Start a New One**, empties the page for the next recording. A phone or tablet has no keys for it, so there are **Undo** and **Redo** buttons above the list. When you come back, the first undo brings back everything that was deleted before. The player floats over the sentences like the one on the summary page, and follows the same **Player Colors**, **Player Opacity** and **Player Blur** settings.

To do this with several sentences, drag from one to another with the mouse, or click the first and Shift-click the last. On a touch screen, tap the first and hold your finger on the last. Then press Delete, or Ctrl+M (Cmd+M on a Mac) to mute; the speaker of any selected line also works for all of them. A touch screen has no Delete key, so there a **Delete** button shows above the list while something is selected. When only some are muted, that mutes the rest first, and pressing it again unmutes them all. Esc deselects.

Click a muted sentence to hear how it sounds without it: it plays from the sentence before it to the one after. Under **Around Muted Sentences and Joins** in the settings you can start up to ten sentences earlier, and go on for up to ten, or to the end.

To keep only part of a sentence, split it. Press the scissors beside it (on a touch screen **Split** is above the list), then click the place between two words, or go there with ← → and press Enter. It becomes two lines, and each can be deleted, muted or moved like any other. The second one is selected, so Delete removes it right away. To join them again, undo it, or join them like any other two lines (see below). Transcripts that the page made with a service that sends the times of words are split where the word begins, or in the pause before it. Others, also those made before the page kept these times, are split at a guess that can be off by half a second or more. Where you already cut or split the sound near that place on its waveform (see below), the sentence is split there. Listen, and when it is wrong, press the waveform button beside one of the halves and drag the handle between them: what one half gets, the other one loses. After deleting a half you can also use **Adjust**.

To take single words out, drag over them with the mouse, within one sentence. Chinese and Japanese are taken by the character, and other languages by the whole word. When you let go, the sound of the sentence opens with the place marked in red, and plays as it would be without them. Nothing is taken out yet: drag the edges if they aren't right, then press **Take Out**, Enter or Delete. **Cancel**, Esc or a click on another sentence leaves everything as it was. The text stays as it is, and the waveform button beside the sentence shows that something was taken out of it. Press that to bring the words back, or undo it. As with splitting, the place is a guess when the transcript has no times for single words, and the page says so. On a touch screen, drag over the place in the waveform instead (see below).

To make one line out of several, drag a line by its dots onto the middle of the one above or below it. Near its edge the line is moved there instead. When several are selected, drag one of them onto another one, and all of them become one line. Or select them: the scissors and, on a touch screen, **Split** are **Join** then. What counts is the list as it is now, so two lines also go together when something between them was deleted, or when you moved them there. The joined line is moved, muted and deleted as one, and sounds as it did before. A muted line can't be joined with one that isn't. To take it apart, press the scissors and then the place between two sentences. The cuts inside a joined line have no **Adjust**; what you adjusted there stays.

Double-click a sentence to correct its words (tap it twice on a phone), or press Enter on it. Enter or a click elsewhere finishes, Esc drops what you typed, and an empty field brings back the words of the transcript. A joined line has a field for each of its sentences. The sound goes by the times and not by the words, so this changes no cut. The summary has the same corrections, and those made there are here too. Shift Space plays from the line you selected.

To change the order, drag what is selected, or drag one sentence by the dots at its start; the sound moves with it. When it goes far, press the dots instead and choose **Move**, then press the sentence it should go before, or **To the End**. Times stay those of the recording. Only Cut Recording and the export have your changes. The transcript and its summary stay as they are.

To move a sentence far, show the list twice: the two buttons at the right above the list split it **side by side** or **top and bottom**. The keys are Ctrl+\ for side by side, and Ctrl+K and then Ctrl+\ for top and bottom (Cmd on a Mac). The second list opens where the first one is. Scroll one to where the sentence is and the other to where it should go, and drag it over. Both stay at their place while you do that, also when you undo it. It is one recording with one player, so every change shows in both, and everything you can do in one works in the other. Dragging over the text selects only within one list. The line in the color shows which one you used last: the keys are for that one. The same button or key again closes the second list. A window narrower than 1000 pixels, as on a phone, has no room for it. 1Password also uses Cmd+\ on a Mac. When it takes the key, use the buttons, or choose another key in 1Password.

To hear a sentence once more, duplicate it: press the dots at its start and choose **Duplicate**, or select it and press D. The copy goes right after the sentence, with the same words and the same sound, and is selected, so you can move or delete it right away. With several sentences selected, all of them are copied. To put the copy somewhere else, press Ctrl+C, click the sentence it should go after, and press Ctrl+V (Cmd on a Mac). A copy starts out as the sentence is at that moment, and from then on the two have nothing to do with each other: correct the words of one, split it, take sound out of it, adjust its cuts, move, mute or delete it, and the other stays as it is. A copy is in both exports and in the recording for **Summarize**.

A line marks each place where something was deleted, or where sentences that were apart now meet. **Play Join** on it plays only that place: as many sentences on each side as you chose under **Around Muted Sentences and Joins** in the settings, but at most two and a half seconds; **Play End** does the same where the last sentences were deleted. The page cuts at the times in the transcript, or in the pause there if there is one, but where people speak without a pause or at the same time, part of a word can be left over or go missing. Transcripts with whole seconds only are less exact than those the page makes from a recording.

When a join sounds wrong, press **Adjust** beside it. **Part before ends** and **Part after begins** each show three seconds of the recording as a waveform. The colored part is kept, the grey part is cut out, and the dashed line is where the page had put the cut. Drag the handle to move the cut, or press the place where it should be. Hold the handle near the end of the waveform, or beyond it, and the recording goes by, so one drag can take the cut as far as it goes. To look further without moving the cut, drag the waveform itself to the left or right, or swipe over it with two fingers on a trackpad (Shift and the wheel with a mouse). − and + move it by 0.05 seconds, earlier or later in the recording, and so do ← → on the handle; Home and End take it as far as it goes. If the last word before the cut is clipped, let the part before end later. If something of the deleted sentence is still heard after it, let the part after begin later. Every change plays the join again. Press anywhere else, or Esc, to close it. **Back to Automatic** takes both back to where the page had put them, and **Undo** takes back one step. An edge stops where it meets the other one, the next cut or the end of the recording. It stays with its sentence when you delete more on the other side of the cut, or move the sentence elsewhere. It goes when its sentence is deleted, or is beside its old neighbour again, until you press Undo. Playing and both exports use the places you chose.

To change the sound inside a sentence, for example a long pause in its middle, press the waveform button beside it (on a touch screen tap the sentence first). The whole sentence opens as a waveform under the line:

- **Shorten a pause**: pauses are marked. Click one and 0.2 seconds of it stay, so the words around it don't run into each other. **Shorten Pauses** does it for every pause in the sentence. In a noisy recording a pause may not be found; then drag over it.
- **Take out anything else**: drag over it, in as many places as you like. Cutting in the middle of speech is easily heard, so listen to it.
- **Split it into pieces**: double-click a place. The line stays one sentence, and nothing is taken out yet.
- **Make two sentences of it**: click the place in the sound and press **Split Here**. A line shows where the sound is split. Press or drag in the sound to move it, also into a pause, and it plays from there. Then click the place between two words in the sentence above, or go there with ← → and press Enter. The sound is split exactly at the line, also in a transcript without the times of words. **Cancel** or Esc leaves the sentence as it was.
- **Remove a piece**: once the sentence is in several pieces, each has a × that takes it out. On a narrow piece it shows when you point at it, or tap it.
- **Make a piece shorter or longer**: drag the handle at its edge, or press ← → on the handle for 0.05 seconds. Drag it to the next cut and the piece between them is gone. The first and last handle are where the sentence begins and ends. They can go further out where the sentence beside it was deleted. There the handle is the same cut as in **Adjust**, and the line of that join lights up with it. Between the two halves of a split sentence the handle moves the border of both, in either direction. To take sound out there instead, drag over it.

What is grey is not heard. The arrow on it, or Delete on its handle, brings it back, and **Back to Original** brings everything in this sentence back. The border of two halves stays where it is then. Each change plays at once, and undo takes back one step. A click on the waveform plays from there. What was taken out stays out when you split, join or move the sentence, and it is left out of both exports and of the recording for **Summarize**. Press anywhere else, or Esc, to close it.

With the keyboard, ↑ ↓ go from line to line and Shift+↑ ↓ select more, Shift Space plays from the line, Enter corrects its words, D duplicates it, Ctrl+M (Cmd+M on a Mac) mutes it, and Alt+↑ ↓ (Option on a Mac) move what is selected. Press ? for all the shortcuts, or open **Keyboard Shortcuts** in the settings.

**Export**, at the top right, saves the result as a new file: MP3, about 1 MB a minute in stereo, or WAV in full quality, about 11 MB a minute. An hour as MP3 takes a minute or two. While it works you can pause it, go on from there or cancel. Your changes wait until it is done. The recording itself is never changed, cutting and exporting send nothing, and a summary stays as it is. What you cut is kept in this browser, so you can go on later with the same recording, also after correcting words in the transcript. It is deleted with its transcript. **Start a New One**, the plus at the top right, starts over, and the transcript you had is under **History**. The whole sound has to fit in memory: an hour in stereo works in Chrome on a computer, and a longer one is exported with less detail.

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

A correction is kept in this browser as you type, and is there again after a reload. The search, reading aloud, **Summarize** and every export use the new words, and a source that quotes the sentence shows them too. The text on the input screen stays as it was, so **Said Where?** and **Cut Recording** still work with that. To use the corrected text there, export the transcript and add it as a new one.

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

The recording is still there when you go back (the arrow at the top right): it is under Recording, and comes along when you open the summary again or press **Cut Recording**. After a reload, or when you open the transcript under History, it is named there while it is kept in this browser; **Remove** keeps it from coming along.

## Recording on the page

**Record**, in the Recording box, asks whether you are in one room or in an online meeting. Tell everyone that you are recording. In some places the law requires their consent.

- **In Person** records your microphone, for a talk or a meeting in one room.
- **Online Meeting** records your microphone and what the computer plays, so the others are in it too.

For an online meeting the browser asks what to share, because it gives the sound only together with a picture. The picture isn't recorded, and the file is no larger.

- **A meeting in a browser tab**, such as Google Meet: choose its tab, and turn on the audio in that window.
- **A meeting in an app of its own**, such as Zoom or Teams: choose the whole screen, and turn on the audio. On a Mac this needs a recent macOS and browser, and the system may ask you to allow the browser to record the screen.

If you cancel, or share something without its audio, nothing is recorded. The page says so, and you can choose again or go on with the microphone (**Mic Only**). If the sharing ends during the meeting, the microphone goes on alone and the page says from when. Wear headphones, or the microphone may pick up the others a second time. Phones, Safari and Firefox don't give the computer's sound, so there **Record** starts at once, with only the microphone.

You can pause, and go to another tab meanwhile: the time in the bar on top leads back. On a phone, keep the screen on, because locking it can stop the recording. If the microphone is taken away, for example by a call, the page pauses or stops and keeps what it has.

After **Stop** you can listen to it in the box: the timeline, 10 seconds back or forward, and the speed, from 0.75× to 2×. It stays there until the summary opens. Then:

- **Transcribe** goes on as with [a recording you add](#starting-from-a-recording). Its date becomes the date of the summary. If you stop it before there is a transcript, **Transcribe** starts it again.
- **Delete** deletes it, after asking. There is no way to get it back.

**Download** saves it as a file.

The recording is written to this browser every second, unencrypted. After a reload or a crash it is listed again, up to the last second or so, and can be used, but not continued. Recordings go after 7 days, and the list shows the date. The gear in the bar on top changes that, from 1 to 30 days. More days count for the recordings you have already, too; fewer count only for new ones. Safari may delete them sooner, when you haven't used the page for 7 days. Double-click the name of a recording, which is its date at first, to give it another, which a download has too. The icons beside it play, use, download and delete it, so you can hear which one it is before you use it. One recording plays at a time, and none while you record. The list stays below the buttons whatever is in the boxes; on a phone it is under **Record**. **Use** puts the recording under Recording, and nothing starts by itself: press **Said Where?** or **Cut Recording** next. Beside a transcript with times it plays along with it, for example with a transcript you corrected and pasted. Once a recording has a transcript, made from it or one it was added beside, it is marked **Has a transcript**. With empty boxes, **Use** then brings its transcript along, instead of making a new one. When it has more than one, for example because you corrected some words, you choose which. If you deleted them all, **Said Where?** transcribes it again. You also find it under **History**, **Recordings**, where it can be renamed as well. Leave the name empty to go back to the date.

While one tab works on a recording, other tabs don't show it and can't delete it. If the browser runs out of room, the page asks you to stop and download.

When the page was opened from disk, a recording is only in this tab, and a reload loses it. Download it if you want to keep it. The page warns you before you leave.

Until you have stopped and chosen, the other boxes are locked, except the summary.

## Importing a podcast

**Import**, then **Podcast**, takes a link from Apple Podcasts or the address of a show's RSS feed. A link to an episode goes straight to it, and a link to a show lists its episodes. Apple gives the latest 200, a feed all that are in it. Links from Spotify and YouTube don't work, because those sites don't let other pages read them.

The page downloads the episode into this tab and then goes on as with [a recording you add](#starting-from-a-recording). The summary gets its title and date. You can change them in the summary. The audio is kept in this browser like [a recording you add](#starting-from-a-recording).

Many shows don't let web pages read their audio. The page then says so: download the episode from the show's site or a podcast app, and choose the file as your recording.

Some shows publish a transcript of their own. **Transcribe the audio** is still what is chosen for you, because its times always match. **Use the show's transcript** costs nothing, but ads are often added to the audio later, and then its times are off. The summary keeps saying so, also after a reload and in an exported page. If that transcript can't be read, or its times can't be right, the audio is transcribed instead.

Importing the same episode again brings its transcript back without paying for it twice. If the audio has another size by then, a note says that the times may be off. To make a new one, clear the transcript and press **Said Where?**.

An exported page includes the audio of the episode. Check that you may share it.

A long recording has to be cut into parts, which takes a lot of memory. On a phone or tablet the page asks you to use a computer instead: from about two and a half hours with one channel, or an hour and a quarter with two.

## Starting from a recording

A recording without a transcript goes to the speech-to-text service under **Settings**, **AI Services** ([what it needs](ai-services.md#speech-to-text)), which sends back a transcript with a time for every line. A recording of more than 10 minutes goes in pieces, and the window says which one it is at. If you cancel, or it fails, the recording stays, and **Transcribe** starts it again. Speech to Text takes one track only. You can correct words in the box, and the times stay. If an AI service is filled in too, the summary follows by itself.

The last five transcripts are kept in this browser, so choosing the same recording again brings its transcript back at once. To make a new one, clear the transcript and add the recording again.

A recording you add is treated like one you make here, whenever and wherever you add it: before there is a transcript, on the summary page of a transcript that had none, or under **Cut Recording**. It is kept in this browser, unencrypted, for as many days as [recordings](#recording-on-the-page) are, 7 at first. You find it [on the input screen](#recording-on-the-page), to use it again, and under **History**, **Recordings**. You can rename, download and delete it in both places, and deleting its transcript asks whether it goes too. The same file is kept once, and adding it again starts its days anew. A file of more than 300 MB, or one the browser has no room for, isn't kept and works all the same, but has to be chosen again after a reload. The same goes for a page opened from disk. When you open its transcript again, the recording is loaded by itself.

## A summary that already has its sources

A [`claims.json`](format.md) needs no AI service. Add it as the summary, or drop it anywhere on the page, add its transcript and press **Said Where?**. The [`saidwhere:saidwhere` skill](../skills/saidwhere) makes such files too.
