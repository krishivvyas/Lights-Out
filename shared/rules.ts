/** All tuning numbers live here. Times in seconds, distances in tiles (1 tile = 1 m). */
export const RULES = {
  tickHz: 20,
  maxPlayers: 8,
  minPlayers: 4,
  /** online rooms: seats bots fill up to (public rooms always; friends' rooms if the host says yes on Start) */
  botSeats: 6,
  /** fewest players a match can have (one seeker, two hiders): "no bots" still adds bots up to this */
  minMatch: 3,

  // phases
  roleRevealTime: 3,
  hideTimeOptions: [15, 20, 30] as const,
  seekTimeOptions: [120, 150, 180] as const,
  defaultHideTime: 20,
  defaultSeekTime: 150,
  roundEndTime: 6,
  lastCallTime: 30,

  // movement
  hiderSpeed: 3.2,
  seekerSpeedMul: 1.1,
  ghostSpeed: 2.2,
  bodyRadius: 0.3,

  // hider
  transformRange: 2.5,
  poofHearRange: 4,
  hopHearRange: 5,
  hopCooldown: 1.5,
  hopDuration: 0.35,
  undisguiseTime: 0.5,
  transformCooldown: 1.0,
  /** disguised hiders can creep around: slower than walking, noisy, and they settle back onto a tile when they stop */
  propMoveSpeed: 1.6,
  propScrapeEvery: 0.7,
  scrapeHearRange: 4.5,
  /** hiders can sprint (hold Shift / the Sprint button): faster for a few seconds, but the footsteps carry */
  sprintMul: 1.6,
  /** seconds of sprinting on a full bar; it refills in sprintRefill seconds when you're not sprinting */
  sprintTime: 2.5,
  sprintRefill: 5,
  /** need at least this much of the bar to start again (no stutter-sprinting on an empty bar) */
  sprintMinStart: 0.2,
  /** running footsteps: a pitter-patter every patterEvery s that seekers hear within patterHearRange */
  patterEvery: 0.3,
  patterHearRange: 6,

  // noise level (0..1) shown on the hider's noise meter; seekers "hear" you when gain × level ≥ hearLevel
  noiseWalk: 0.12,
  noisePropMove: 0.5,
  noiseSprint: 0.45,
  noiseHop: 0.7,
  noisePoof: 0.8,
  noiseDecay: 0.9,
  hearLevel: 0.12,
  /** seeker noise radar: how much noise is around (not where) */
  radarGain: 1.6,

  // seeker
  flashlightAngleDeg: 55,
  flashlightRange: 7,
  flashlightDeadRange: 3,
  pokeRange: 1.2,
  pokeCooldown: 0.4,
  wrongPokeStun: 1.2,
  batterySeconds: 100,
  batteryPickup: 25,
  listenCooldown: 20,
  listenDuration: 2,
  listenMemory: 3,

  // hider classes (one Teleporter and one Taunter every match, a Saint half the time; the rest are plain hiders)
  saintChance: 0.5,
  teleportUses: 1,
  /** seconds the seekers see a light where the Teleporter landed */
  beaconTime: 6,
  toyUses: 3,
  /** how far a toy is thrown, and when it squeaks after landing */
  toyThrow: 3.5,
  toySqueaks: [0.6, 2.2, 3.8] as readonly number[],
  toyLife: 8,
  toyHearRange: 9,
  reviveUses: 1,
  reviveRange: 2,
  powerCooldown: 2,
  scoreToyFool: 30,
  scoreRevive: 50,
  maxSeekers: 3,
  /** more seekers search a shorter time (index = seekers − 1), so extra seekers stay fair; tuned with `npm run sim` */
  seekTimeScale: [1, 0.42, 0.3] as readonly number[],

  // ghosts
  booPerRound: 1,
  booCreditWindow: 8,

  // voice / mic
  voiceFullRange: 2,
  voiceRange: 8,
  whisperVoiceRange: 4,
  wallVoiceLoss: 0.35,
  micNoiseGate: 0.08,
  micLoudThreshold: 0.25,

  // scoring
  scoreSurvive10s: 10,
  scoreSurviveRound: 100,
  scoreCatch: 100,
  scoreSpeedBonus: 50,
  speedBonusWindow: 30,
  scoreBooFake: 30,
  scoreCleanSweep: 200,

  // house
  batteryMin: 6,
  batteryMax: 10,
} as const;

export type Difficulty = "easy" | "normal" | "hard";

export const BOT_DIFFICULTY: Record<Difficulty, { reaction: number; mistake: number; giggle: number }> = {
  easy: { reaction: 0.8, mistake: 0.35, giggle: 0.45 },
  normal: { reaction: 0.5, mistake: 0.22, giggle: 0.25 },
  hard: { reaction: 0.3, mistake: 0.07, giggle: 0.2 },
};
