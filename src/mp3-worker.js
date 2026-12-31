/* Makes an MP3 in a worker, so that the page can be used meanwhile, also from another tab. The build puts it after vendor/lamejs, in a block of its own that cut-page.js starts.
   First {from: channels it is given, to: channels of the MP3, rate, kbps}, then {samples: 16 bits, channels in turn, last}. Each part is answered with a list of bytes */
let coder = null, given = 0, made = 0;
/* One channel of the MP3: the same one of the recording, or all of them together when it has more than an MP3 can */
const across = (samples, c) => Int16Array.from({ length: samples.length / given }, (_, i) => made === given ? samples[i * given + c] : samples.subarray(i * given, (i + 1) * given).reduce((a, v) => a + v, 0) / given);
onmessage = ({ data }) => {
  if (data.rate) { given = data.from; made = data.to; coder = new lamejs.Mp3Encoder(made, data.rate, data.kbps); return }
  const bytes = coder.encodeBuffer(...Array.from({ length: made }, (_, c) => across(data.samples, c)));
  postMessage(data.last ? [bytes, coder.flush()] : [bytes]);
};
