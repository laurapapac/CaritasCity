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
export const CHRISTMAS_TREES: ChristmasTreeSpot[] = [];

// Dev-server-only sample trees for approving the design, on the open plaza
// at x 293, z 236 — never shown on the live site. Empty this once the real
// trees above are placed.
export const CHRISTMAS_TREE_PREVIEW: ChristmasTreeSpot[] = import.meta.env.DEV
  ? [
      { x: 280, z: 236, height: 8 },
      { x: 293, z: 236, height: 16 },
      { x: 310, z: 236, height: 26 },
      // 50% taller than the big one; wider base (22), top kept as it was at
      // width 18 (7.92).
      { x: 293, z: 262, height: 39, width: 22, topWidth: 7.92 },
    ]
  : [];
