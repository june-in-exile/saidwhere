/* Where the copies of sentences are in time (copy.js). A copy has the sound of its sentence and nothing else of it, so that what is done to one of them leaves the other as it is. Everything that is done to the sound goes by times, so a copy has times of its own: they begin again at every LANE seconds, and the recording itself is lane 0. In lane 2, 200007.5 is the sound at 7.5. No recording that can be cut is nearly as long as a lane, and no sound is there twice: whoever reads it asks inRecording first. No DOM here */
export const LANE = 1e5;
export const laneOf = t => Math.max(0, Math.floor(t / LANE));
export const inRecording = t => t - laneOf(t) * LANE;
/* The first and the last time of the lane that t is in. seconds: how long the recording is */
export const laneEnds = (t, seconds) => { const from = laneOf(t) * LANE; return [from, from + seconds] };
/* How many samples a place is further than in the recording, a whole number. at: in samples */
export const laneSamples = (at, rate) => laneOf(at / rate) * LANE * rate;
