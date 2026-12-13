// The plan of Rock Island Reef: an invented tropical lagoon among limestone rock islands. A mushroom-shaped limestone
// island with a tidal notch cut under it stands on a reef flat in a turquoise lagoon; south of it the flat runs out to the
// reef crest, then a wall drops into blue; the wall runs east to a corner where a plateau juts into the current, and turns
// north. More rock islands stand about the lagoon and on the horizon. Sea level is y = 0.
// Axes: x east, y up, z south. Metres.

// the drawn terrain: a fine patch over the reef and the wall (0.5 m), and a coarse apron round it out to the horizon (2 m)
export const INNER = { x0: -200, x1: 180, z0: -150, z1: 170, dx: 0.5 };
export const OUTER = { size: 1600, center: [-40, -80] as [number, number], dx: 4 };

// the reef's edge, the lip of the wall seen from above: west to east along the south side, round the corner, then north along
// the east side (the sea is on the right going along it: south, then east). Control points of a Catmull-Rom curve.
export const EDGE = [[-420, 66], [-300, 60], [-200, 64], [-120, 58], [-40, 66], [20, 61], [62, 64], [86, 70], [101, 61], [110, 40], [114, 0], [110, -60], [116, -140], [108, -260], [112, -400]] as [number, number][];
// the corner: the plateau juts out round here at 14 to 16 m, the current runs hardest over it
export const CORNER = { x: 96, z: 66, along: [0, 0] as [number, number], reach: 85 };

// depths (y of the bottom)
export const DEPTH = { flat: -2.0, crest: -3.6, plateau: -15, deep: -88, lagoon: -6.5, channel: -1.2 };

// the main island: a mushroom of limestone, its foot on the reef flat, the notch the tide cut round it at the waterline
export const ISLAND = { x: -52, z: -48, r: 22, height: 34, seed: 3 };
// more rock islands about the lagoon and on the horizon: x, z, radius, height, seed
export const ISLANDS = [
  [-150, -120, 18, 30, 11], [-95, -190, 12, 22, 12], [30, -160, 22, 38, 13], [-250, -40, 28, 44, 14], [-205, -260, 24, 36, 15],
  [120, -250, 32, 48, 16], [-360, -170, 38, 52, 17], [-20, -330, 44, 60, 18], [-310, 60, 9, 14, 19], [190, -330, 28, 40, 20],
  [-12, -110, 6, 10, 21], [-118, -62, 5, 9, 22],
  // small islets, some in clusters: beside the main island's west side, off the lagoon's south, a pair by the far islands
  [-86, -24, 3.2, 7, 23], [-93, -31, 2.2, 5, 24], [-81, -33, 1.6, 3.5, 25], [-24, -82, 3.6, 8, 26], [-31, -90, 2.2, 4.5, 27],
  [18, -118, 4, 7, 28], [-142, -78, 2.6, 5, 29], [-62, -128, 3, 6, 30], [-55, -134, 1.8, 3.5, 31],
] as [number, number, number, number, number][];

// rock the height field cannot fold: coral heads undercut into mushrooms (x, z, cap radius, height, seed) and arches across
// the grooves near the dive (x, z near the groove, seed)
export const MUSHROOMS = [[-36, 12, 2.6, 3.4, 1], [-8, 18, 2.2, 3.0, 2], [-46, 26, 3.0, 3.8, 3], [-22, 4, 2.0, 2.8, 4], [84, 46, 3.2, 5.5, 5], [72, 40, 2.6, 4.6, 6], [92, 30, 2.4, 4.2, 7], [-30, 22, 2.0, 2.4, 8]] as number[][];
export const ARCHES = [[-24, 52, 1], [-2, 50, 2], [-44, 54, 3], [18, 52, 4]] as number[][];

// where the waves slap into the main island's notch, simulated in 3D (Daedala's liquid at sea): the side facing the dive's
// start; the box's size (m, across x, up, across z) and cell
export const NOTCH = { theta: 1.18, size: [3.6, 2.8, 3.6] as [number, number, number], dx: 0.1 };

// the hero spots where the dive starts: anemones (x, z, kind, size across the tentacle carpet, look) and massive Porites
// heads with Christmas-tree worms (x, z, radius)
export const ANEMONES = [
  [-17, 34, 'magnifica', 0.85, 0], [-13, 39, 'bubble', 0.6, 1], [-21.5, 40, 'magnifica', 0.95, 2], [-28.5, 36, 'bubble', 0.55, 3],
  [-10, 33, 'magnifica', 0.7, 4], [-33, 44, 'bubble', 0.65, 5], [-6, 41, 'bubble', 0.5, 6], [-24, 31, 'magnifica', 0.75, 7],
] as [number, number, string, number, number][];
// clear water kept along the dive's close approach to the first anemone, and where it drops over the lip (x, y, z,
// radius): nothing grows there
export const CLEARINGS = [[-18.4, -3.0, 31.7, 0.5], [-18.0, -3.3, 32.4, 0.45], [-17.6, -3.55, 32.95, 0.4], [-17.3, -3.7, 33.3, 0.3],
  // (and over the lip where the dive drops past the wall's first fans)
  [-23.2, -7.6, 66.0, 1.0], [-22.2, -8.2, 68.5, 1.1], [-20.8, -8.8, 70.8, 1.1]] as number[][];
// sea stars and urchins set where the dive passes (x, z, kind, size): blue Linckia and a cushion star on the floor beyond the
// close-up's anemone, long-spined Diadema at the foot of the Porites head by the tube worms, a pencil and a collector urchin
export const FEATURED = [[-16.2, 34.7, 'linckia', 0.3], [-15.7, 33.6, 'linckia', 0.25], [-16.9, 35.2, 'cushion', 0.27],
  [-20.0, 35.0, 'diadema', 1.0], [-19.3, 35.05, 'diadema', 0.9], [-20.5, 35.7, 'diadema', 1.1], [-18.5, 35.2, 'pencil', 1.0], [-21.2, 34.6, 'collector', 1.0]] as [number, number, string, number][];
export const PORITES = [[-15, 31, 0.75], [-19.5, 36.5, 0.95], [-11, 36, 0.6], [-24.5, 34.5, 0.85], [-27, 41, 0.7], [-8, 37.5, 0.55], [-30, 33, 0.8], [-16, 43, 0.7]] as number[][];

// the current: along the wall from the west, round the corner to the north-east (m/s at the strength slider's middle)
export const CURRENT = { dir: [1, -0.08] as [number, number], speed: 0.55 };
// where the water flows simulated: a box over the wall and the corner
export const FLOW = { min: [-80, -64, -40] as [number, number, number], max: [184, -0.5, 150] as [number, number, number], dx: 3 };
// the signed-distance volume everything keeps out of (2 m cells, up to the surface)
export const SDFBOX = { min: [-200, -92, -150] as [number, number, number], max: [180, 4, 170] as [number, number, number], dx: 2 };

// the dive skiff, moored on the reef flat south of the island
export const SKIFF = { x: -18, z: 8, heading: 0.5, length: 6.2 };
