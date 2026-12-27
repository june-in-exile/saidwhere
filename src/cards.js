/* What a closed card of the input screen says about what is in it, on a phone, where one is open at a time.
   text: what is in the transcript's box, read: whether that is a transcript, own: the recording was made here, pod: it is an episode of a podcast, runs: what a recording that is under way is doing, given: a summary with its sources was added, wrong: the kind of note under each box, 'bad', 'warn' or nothing */
export function cardStates({ text, read, summary, given, recording, pod, own, runs, wrong }) {
  const full = !!text.trim(), missed = 'file not added';
  return {
    record: runs || (own ? 'recorded' : ''),
    podcast: recording && pod ? 'added' : '',
    recording: recording && !own && !pod ? 'added' : '',
    transcript: full && !read ? 'can’t be read' : wrong.transcript === 'bad' ? missed : full ? wrong.transcript === 'warn' ? 'added, with a note' : 'added' : recording ? 'from the recording' : '',
    summary: wrong.summary === 'bad' ? missed : summary.trim() || given ? 'added' : '',
  };
}
