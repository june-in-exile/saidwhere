# lamejs

The MP3 encoder of the Cut Recording page. It is the only part of this repository that is not under the MIT license: lamejs is a port of [LAME](https://lame.sourceforge.net) to JavaScript, under the LGPL-3.0.

- `lamejs.iife.js` is `dist/lamejs.iife.js` of [`@breezystack/lamejs`](https://www.npmjs.com/package/@breezystack/lamejs/v/1.2.7) 1.2.7 on npm, unchanged. `LICENSE.txt` comes from there too.
- Its source is at [shijinyu/lamejs](https://github.com/shijinyu/lamejs/tree/1fb0ef5fa1), a fork of [zhuker/lamejs](https://github.com/zhuker/lamejs).
- `LGPL-3.0.txt` and `GPL-3.0.txt` are the license.

To use your own version, replace `lamejs.iife.js` and run `npm run build`. It has to define `lamejs.Mp3Encoder`. In a finished `index.html` it is the text of `<script type="text/plain" id="mp3code">`, up to the line that begins with `/* Makes an MP3`.
