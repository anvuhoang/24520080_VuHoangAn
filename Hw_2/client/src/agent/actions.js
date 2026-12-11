// What the buttons and the agent tools both do. One implementation, so the agent cannot reach anything a visitor
// cannot, and the checks are the same for both.
import { looksLikeInjection, sanitizeText } from '../security/sanitize.js';
import { AppealInput, parseInput, ReelInput } from './schemas.js';

const MINUTE = 60_000;

export function compareTimes({ recordedAt, flaggedAt, announcedAt }) {
  const recorded = Date.parse(recordedAt);
  return {
    secondsFromRecordingToFlag: Math.round((Date.parse(flaggedAt) - recorded) / 1000),
    hoursFromRecordingToBan: Math.round(((Date.parse(announcedAt) - recorded) / 3_600_000) * 10) / 10,
    recordedBeforeFlag: recorded <= Date.parse(flaggedAt)
  };
}

export async function queryTelemetry({ api }, input, options) {
  const { reelId } = parseInput(ReelInput, input);
  return api.telemetry(reelId, options);
}

export async function compareTimeline({ api }, input, options) {
  const { reelId } = parseInput(ReelInput, input);
  const log = await api.banLog(reelId, options);
  return { ...log, ...compareTimes(log) };
}

// Builds a draft and asks the visitor. Nothing is stored unless the answer is yes.
export async function draftAppeal({ api, requestConsent, stage, now = () => new Date() }, input, { signal, source }) {
  const { reelId, statement, claimed = {} } = parseInput(AppealInput, input);
  const clean = sanitizeText(statement);
  if (clean.length < 10) throw new Error('Invalid arguments. statement: nothing readable is left after cleaning.');

  // the numbers in the appeal are the server's; a caller that claims other numbers is refused
  const telemetry = await api.telemetry(reelId, { signal });
  const wrong = Object.entries(claimed).filter(([key, value]) => telemetry[key] !== value);
  if (wrong.length > 0) {
    throw new Error(`Refused: ${wrong.map(([key]) => key).join(', ')} does not match the recorded telemetry.`);
  }
  const log = await api.banLog(reelId, { signal });

  const draft = {
    reelId,
    statement: clean,
    source,
    flagged: looksLikeInjection(clean),
    telemetry,
    timeline: compareTimes(log),
    createdAt: now().toISOString()
  };
  if (!(await requestConsent(draft, { signal }))) throw new Error('The user declined. No draft was created.');
  signal?.throwIfAborted();
  stage(draft);
  return { staged: true, reelId, note: 'The draft is in the visitor’s page. Nothing was sent or published.' };
}

// at most `limit` calls in any `windowMs`, for the autonomous read tools
export function createCallLimit({ limit = 100, windowMs = MINUTE, now = Date.now } = {}) {
  let calls = [];
  return () => {
    const time = now();
    calls = calls.filter((at) => time - at < windowMs);
    if (calls.length >= limit) throw new Error(`Rate limit reached: ${limit} read calls per minute.`);
    calls.push(time);
  };
}
