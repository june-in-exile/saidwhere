# AI services

The page has no AI of its own. It asks the services you fill in under **Settings**, **AI Services**: one for the summary and its sources, and optionally one for speech to text. Each needs an address, an API key and a model. They can be a company's or run on a machine of your own.

The arrow in **Service Address** lists well-known services that take requests from web pages, so only the key and the model are left. Any other address can be typed.

**Model** opens once there is an address and a key. The service is then asked for its models, and you choose one from that list. Typing on the open list goes to the first name that contains it.

A service is saved only as a whole. When something is missing, **Save** says what. A service that is not complete counts as not set up: the boxes are empty the next time you open the settings, and the page offers its ways to go on as if there were none.

| Service | AI Summary & Insights | Speech to Text |
| --- | --- | --- |
| OpenAI | yes | yes, with `whisper-1` |
| Groq | yes | yes, with `whisper-large-v3` |
| Anthropic | yes | |
| Google Gemini | yes | |
| OpenRouter | yes | |

Picking another service empties its key and model, so that a key is never sent to a service it isn't for. So does an address typed by hand that leads to another service. Any change to the address empties the model.

When the page is opened from disk, the API keys are kept only until its tab is closed, because other HTML files opened from your computer could read them otherwise. In that tab, another file you open from your computer can still read them, so use a new tab for it. The addresses and models stay. Because those files could also change an address, each new tab shows you the services once, and nothing goes there before you press **Save**.

## AI Summary & Insights

**Summarize** and **Check My Summary** on the home page send the whole transcript, and your summary if there is one, to this service. **Summarize**, for words you select in the transcript of an open summary, sends only those words, with their times and speakers. The service has to:

- take the common request `POST …/v1/chat/completions` with `model`, `messages` and `stream`
- list its models at `GET …/v1/models`
- allow requests from web pages (CORS)

An answer that can't be used is asked for once more by itself. If that doesn't help either, or the service can't be reached, the window says why, and you can press **Try Again** or change the service.

## Speech to Text

Only needed to start from a recording. The service has to:

- take the common request `POST …/v1/audio/transcriptions` with `file`, `model` and `response_format=verbose_json`
- answer with `segments` that have `start`, `end` and `text`. When it also sends `words` with `word`, `start` and `end`, they correct a sentence whose time is clearly wrong, so that cutting it out under **Cut Recording** takes no words of the one beside it, and they say where a sentence can be split there
- list its models at `GET …/v1/models`
- allow requests from web pages (CORS)

Many services take only so much audio at once. So the page cuts a recording of more than 10 minutes, or more than 24 MB, into pieces of up to 5 minutes, at the quietest place near the end of each. It sends them one after another and puts the transcript together with the right times. If one fails, **Try Again** goes on from there, until the page is reloaded. A few things to know:

- Where nobody pauses, a cut can fall inside a sentence, and a word there can go missing or be misheard.
- Each piece is transcribed by itself, so a name can be spelled differently from one to the next.
- Speakers are left out, because the service names them anew in each piece.
- The pieces are uncompressed, about 2 MB a minute, and the browser needs memory to open the whole recording. If it can't open it, the recording is sent as it is.

How good the transcript is depends on the model. A model that gives no times can't be used, because every sentence needs one to be a source.

## Example: GPUStack

With [GPUStack](https://gpustack.ai), one address and one API key do both. Fill in the server's address (`https://your-server`, without a path) and the key twice, and choose from the deployed models: a Whisper model for speech to text, a chat model for the AI. The server has to be started with `--enable-cors`, which is off by default. Models such as SenseVoice or Paraformer give no times, so they can't be used for the transcript.
