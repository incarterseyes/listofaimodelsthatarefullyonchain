// Decodes a BRAIN025 slot: the 834-byte perceptron that Perception Chamber
// stores onchain. Layout, from the verified Brain025.sol: an 8-byte "BRAIN025"
// marker, a 16-byte header, 800 signed weights (10 output rows of 80 inputs),
// then 10 mood bytes.

export const SLOT_BYTES = 834;
const WEIGHTS_OFFSET = 24;
const INPUTS = 80;
const OUTPUTS = 10;
const OFF_VOCABULARY = 16;
const OFF_EDUCATION = 18;

// The ten actions. Vocabulary 1 expresses left and right relative to the
// player, whom the clone follows; vocabulary 0 keeps them absolute.
const ACTIONS_RELATIVE = [
  "IDLE", "TOWARD", "AWAY", "UP", "DOWN",
  "JUMP", "JUMP TOWARD", "JUMP AWAY", "BUILD TOWARD", "BUILD AWAY",
];
const ACTIONS_ABSOLUTE = [
  "IDLE", "LEFT", "RIGHT", "UP", "DOWN",
  "JUMP", "JUMP LEFT", "JUMP RIGHT", "BUILD LEFT", "BUILD RIGHT",
];

// The 80 binary inputs, in order, from the program's own descriptor.
export const INPUT_NAMES = [
  "bias>=1", "facingRight", "onGround", "inAir", "onLadder", "ducking",
  "floorBelow", "wallAheadFoot", "wallAheadHead", "brickAheadFoot",
  "ladderHere", "ladderBelow", "buildable", "playerAir", "playerDuck",
  "playerOnLadder", "dx>=1", "dx<=-1", "adx>=1", "adx>=2", "adx>=3", "adx>=4",
  "adx>=5", "adx>=6", "adx>=7", "dy>=1", "dy>=2", "dy>=3", "dy>=4", "dy>=5",
  "dy>=6", "dy>=7", "dy<=-1", "dy<=-2", "dy<=-3", "dy<=-4", "dy<=-5",
  "dy<=-6", "dy<=-7", "still", "still>=2", "still>=3", "still>=4",
  "still>=5", "still>=6", "still>=7", "lastAction==0", "lastAction==1",
  "lastAction==2", "lastAction==3", "lastAction==4", "lastAction==5",
  "lastAction==6", "lastAction==7", "lastAction==8", "lastAction==9",
  "facingRef>=1", "stepAhead>=1", "wallAhead>=1", "AND(ladderHere,refAbove)",
  "AND(facingRef,stepAhead)", "buildableAndClear>=1", "lastTowardRef>=1",
  "lastAwayRef>=1", "tSafeRun>=1", "tSafeRun>=3", "tGapW>=3", "tGapW>=4",
  "tGapW>=6", "tFarRun>=1", "tFarRun>=3", "tObstH>=1", "tObstH>=3",
  "tObstH>=5", "tObstTop>=1", "tObstTop>=3", "tHead>=1", "tHead>=4",
  "tBackRoom>=2", "tBackRoom>=4",
];

export interface Brain025 {
  weights: Int8Array; // row-major: weights[action * 80 + input]
  rows: number;
  cols: number;
  actions: string[];
  education: number;
}

export function decodeBrain025(slot: Uint8Array): Brain025 | null {
  if (slot.length !== SLOT_BYTES) return null;
  const marker = new TextDecoder().decode(slot.subarray(0, 8));
  if (marker !== "BRAIN025") return null;
  if (slot[10] !== INPUTS || slot[11] !== 0 || slot[12] !== OUTPUTS) return null;
  const vocabulary = slot[OFF_VOCABULARY];
  if (vocabulary > 1) return null;
  return {
    weights: new Int8Array(
      slot.buffer.slice(
        slot.byteOffset + WEIGHTS_OFFSET,
        slot.byteOffset + WEIGHTS_OFFSET + INPUTS * OUTPUTS,
      ),
    ),
    rows: OUTPUTS,
    cols: INPUTS,
    actions: vocabulary === 1 ? ACTIONS_RELATIVE : ACTIONS_ABSOLUTE,
    education: slot[OFF_EDUCATION] | (slot[OFF_EDUCATION + 1] << 8),
  };
}
