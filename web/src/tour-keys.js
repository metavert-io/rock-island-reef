// The dive's plan: where the camera passes (eye) and what it looks at, by the second; the captions; the light's changes.
// (A key repeated holds the eye there, easing to a stop and away again: at the start, in the close-up, at the end.)
// tools/tourpath.mjs makes the path from these (a smooth curve kept clear of the reef, even in speed, its gaze eased) and
// writes it to data/tour.json for the page. close: within this stretch the camera may come within a few tens of centimetres
// of the thing it looks at (the anemone's close-up); 2, tight: down the groove and under the arch, under a metre from the
// rock; 3, near: past the Porites heads close enough for their tube worms to hide; 4, round: in open water, the turn smoothed
// wide rather than the key passed exactly (round the jacks' column); 5, near as close may come but smoothed, not kept (the
// approach's way in).
export const KEYS = [
  // t, eye, look-at, close
  [0, [-4, 7, 46], [-52, 10, -48]],
  [1.2, [-4, 7, 46], [-52, 10, -48]],
  [9, [-14, 3.2, 30], [-40, 2, -20]],
  [14, [-19, 0.6, 26], [-18, -2, 31]],
  [18, [-19.5, -1.6, 27.8], [-17, -3.8, 33]],
  // a slow approach to the magnificent anemone, ending over its near side, 45 cm from its mouth, looking down across its
  // tentacles (above them, so the clownfish are seen against them, not hidden behind the nearest); a long hold; away to the
  // side and up (not back the way it came: a hairpin there drew the hold back off its place)
  [24, [-18.5, -3.0, 31.6], [-16.93, -4.0, 33.76]],
  [30, [-17.61, -3.46, 32.8], [-16.93, -4.05, 33.76], 5],
  [34, [-17.13, -3.7, 33.47], [-16.93, -4.07, 33.76], 1],
  [44, [-17.13, -3.7, 33.47], [-16.92, -4.07, 33.8], 1],
  [48, [-18.0, -3.05, 33.95], [-20.5, -4, 35.8], 3],
  // round the Porites heads with their tube worms, and into a groove
  [53, [-21.2, -2.8, 33.2], [-24.5, -3.9, 36.5], 3],
  [57, [-24.6, -3.6, 37.5], [-24.5, -5.2, 46], 2],
  // down the groove between two spurs, under the arch, out over the lip
  [64, [-24.5, -6.0, 45], [-24.5, -6.6, 56], 2],
  [70, [-24.4, -7.0, 51.5], [-24.2, -8.2, 62], 2],
  [77, [-24.2, -7.1, 62.7], [-24, -16, 80], 2],
  // along the wall three or four metres off its face (nearer, its buttresses and fans would crowd the camera), the water
  // clearer there and the video light on, so its colours carry
  [82, [-19.5, -9.8, 72.5], [-20, -16, 66]],
  [87, [-13.2, -12.4, 71.2], [-26, -15, 62]],
  [95, [9.3, -16.3, 73.6], [-2, -16, 64]],
  [101, [31, -17, 68.5], [42, -17, 64]],
  [107, [51, -16, 71.5], [80, -16, 70]],
  [118, [80, -11.3, 68], [100, -12, 73]],
  // (round the jacks' column, not a hairpin: a quarter turn at a time)
  [123.5, [92, -12, 70], [100, -11, 73]],
  [129, [95, -16, 86], [100, -7, 76], 4],
  [139, [82, -8, 86], [88, -2, 74], 4],
  [146, [64, -1.2, 74], [60, 0, 60]],
  [151, [60, 0.8, 72], [20, 3, 40]],
  [159, [46, 3, 70], [-30, 6, -10]],
  [161, [46, 3, 70], [-30, 6, -10]],
];
export const CAPTIONS = [
  [0, 11, 'Rock Island Reef', 'Limestone islands cut under at the waterline by the tide, jungle on top, a turquoise lagoon. An invented place.'],
  [12, 19, 'Through the surface', 'The water seen from above reflects the sky; from below, the sky squeezes into a bright circle overhead.'],
  [21, 47, 'Clownfish at home', 'A magnificent anemone, every tentacle swaying with the water. Its clownfish weave through them and dart out at you: they defend it, and never go far.'],
  [48, 56, 'Tube worms', 'Christmas-tree worms set into a coral head. Sweep past and they snap back into their tubes, one after another.'],
  [57, 74, 'Down a groove', 'Spurs of coral and sand-floored grooves run out to the edge, cut by the swell. Under an arch of reef rock, then over the lip.'],
  [75, 105, 'The wall', 'Buttresses and ledges dropping into blue. Gorgonian fans grow across the current; reds go first with depth, the water absorbs them.'],
  [105, 137, 'The corner', 'Where the wall turns, the current runs over a plateau. Jacks mill in a column, the grey reef sharks patrol, a manta passes overhead.'],
  [137, 159, 'Back up', 'Ascending toward the light at the end of the day.'],
];
// the light: [t, hour] set at once, or [t, hour, seconds] eased to
export const LIGHT = [[0, 6.4], [10, 10, 10], [40, 12, 30], [132, 17.2, 24]];
// a diver's video light (by day it falls off as 1/distance, not faster, so what passes right by the lens is not blown out):
// soft for the close-up (at 40 cm a stronger one would bleach the tentacles and the fish), and along
// the wall, where the water has taken the reds, bringing back the fans' and soft corals' colours near the lens:
// [t, mode (0 off, 1 white), strength, its cone's half-angle (rad; wide, as a video light's)]
// the water's murk: [t, murk (1 as the reef's water; less, clearer), seconds to ease to it]: clearer along the wall, so
// the fans' and soft corals' colours carry the few metres to the lens
export const MURK = [[78, 0.5, 4], [106, 1, 6]];
export const TORCH = [[22, 1, 0.05], [47, 0, 1], [79, 1, 0.8, 0.9], [107, 0, 1]];
// the lens: [t, vertical field of view in degrees], eased between (narrower for the close-up, so the anemone and its fish fill
// the frame from 40 cm away, as a macro lens would)
export const LENS = [[0, 55], [25, 55], [31, 36], [44.5, 36], [48, 55]];
