import type { ChristmasTreeSpot } from "../components/city/christmasTrees";

// Christmas decorations (2026-12-17, user request) — temporary, purely
// visual. true = snow on the nature around the city (the city itself stays
// snow-free) plus the Christmas trees below; false = the normal spring look.
// Nothing else in the app reads this, so flipping it never changes how the
// app behaves. Takes effect after a rebuild/redeploy of the frontend (dev
// server: just save).
export const CHRISTMAS_DECORATIONS = true;

// Christmas trees: one entry per tree, positions from the camera logger's
// "Pick point" (x, z, and y if it stands on something). height = total
// blocks including the star (~8 small, ~16 medium, ~26 big, ~39 huge);
// width (optional) = bottom tier width in blocks, default 0.6 × height;
// topWidth (optional) = width where the top tier starts, to widen the base
// without widening the top.
//
// Spots checked 2026-12-17: clear of buildings, roads, lakes, lamps and
// benches, and kept 16+ blocks from every real (QR) building so a tree can
// never get between the block-focus camera and a visitor's block. Park/
// street trees under a Christmas tree are hidden while this is on (#2).
const HUGE = { height: 39, width: 22, topWidth: 7.92 };
const BIG = { height: 26 };
const MEDIUM = { height: 16 };
const SMALL = { height: 8 };

export const CHRISTMAS_TREES: ChristmasTreeSpot[] = [
  { x: 9.28, z: 133.71, ...HUGE }, // #1 church plaza
  { x: -148.86, z: -207.38, ...HUGE }, // #2 park_south (8 park trees hidden)
  { x: 294.5, z: 240.8, ...BIG }, // #3 plaza, moved 5 off a lamp post
  { x: 110.7, z: 59.9, ...BIG }, // #4 moved 4
  { x: -115.5, z: 2.6, ...MEDIUM }, // #5 moved 3
  { x: 10.5, z: -142.3, ...BIG }, // #6 moved 5
  { x: -218.2, z: 270.8, ...MEDIUM }, // #7 moved 2
  { x: -343.1, z: -3.2, ...MEDIUM }, // #8 moved 4
  { x: 281.4, z: -102.4, ...BIG }, // #9 moved 12

  // 20 medium trees spread across the city (2026-12-17, user request):
  // picked by an automated search over every spot that passes the same
  // checks as above, each one as far as possible from all the others — at
  // least 107 blocks between any two Christmas trees.
  { x: 176, z: -358, ...MEDIUM },
  { x: 41, z: 389, ...MEDIUM },
  { x: 332, z: 68, ...MEDIUM },
  { x: -55, z: -352, ...MEDIUM },
  { x: -247, z: 119, ...MEDIUM },
  { x: 188, z: 350, ...MEDIUM },
  { x: -280, z: -283, ...MEDIUM },
  { x: 314, z: -247, ...MEDIUM },
  { x: 152, z: 203, ...MEDIUM },
  { x: 155, z: -178, ...MEDIUM },
  { x: -79, z: 299, ...MEDIUM },
  { x: -373, z: -142, ...MEDIUM },
  { x: -337, z: 215, ...MEDIUM },
  { x: 65, z: -271, ...MEDIUM },
  { x: 38, z: 257, ...MEDIUM },
  { x: -235, z: -118, ...MEDIUM },
  { x: -139, z: 158, ...MEDIUM },
  { x: 203, z: -22, ...MEDIUM },
  { x: 221, z: 116, ...MEDIUM },
  { x: -106, z: -109, ...MEDIUM },

  // 4 more in the centre (2026-12-17, user-picked spots). Big wouldn't fit
  // near #1, #2 and #4 without coming within 16 blocks of a real building,
  // so those are smaller and nudged (user-approved).
  { x: 26.1, z: -32.3, ...SMALL }, // near school_4, moved 8
  { x: 63.7, z: -31.8, ...MEDIUM }, // near house_4, moved 18
  { x: 110.4, z: -49.5, ...BIG }, // near deco_house_41, moved 7
  { x: -52.0, z: -0.8, ...SMALL }, // near deco_house_12, moved 6
];
