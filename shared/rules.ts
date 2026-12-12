/** All tuning numbers live here. Times in seconds, distances in tiles (1 tile = 1 m). */
export const RULES = {
  tickHz: 20,
  maxPlayers: 8,
  minPlayers: 4,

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

  // noise level (0..1) shown on the hider's noise meter; seekers "hear" you when gain × level ≥ hearLevel
  noiseWalk: 0.12,
  noisePropMove: 0.5,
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
