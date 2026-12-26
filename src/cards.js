/* What a closed card of the input screen says about what is in it, on a phone, where one is open at a time.
   text: what is in the transcript's box, read: whether that is a transcript, given: a summary with its sources was added, wrong: the kind of note under each box, 'bad', 'warn' or nothing */
export function cardStates({ text, read, summary, given, recording, wrong }) {
  const full = !!text.trim(), missed = 'file not added';
  return {
    recording: recording ? 'added' : '',
    transcript: full && !read ? 'can’t be read' : wrong.transcript === 'bad' ? missed : full ? wrong.transcript === 'warn' ? 'added, with a note' : 'added' : recording ? 'from the recording' : '',
    summary: wrong.summary === 'bad' ? missed : summary.trim() || given ? 'added' : '',
  };
}
