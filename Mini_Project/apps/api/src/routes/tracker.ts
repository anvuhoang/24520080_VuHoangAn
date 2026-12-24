// apps/api/src/routes/tracker.ts — the Man Dan FC tracker: matches (admin), fan reactions (signed in), and the state the page starts from.
import { Router } from 'express';
import { CLUB, MatchInputSchema, ReactionInputSchema } from '@s3t/contracts/football';
import { currentUser, type requireAuth } from '../auth.ts';
import { createOnce, isObjectId, issuesOf, requireAdmin } from '../http.ts';
import { toMatchDto, toReactionDto, type Models } from '../models.ts';
import { BASELINE } from '../seed.ts';

export function trackerRoutes(models: Models, auth: ReturnType<typeof requireAuth>, adminUids: readonly string[]) {
  const router = Router();
  const { Match, Reaction } = models;

  router.get('/api/v2/tracker', async (_req, res) => {
    const [matches, reactions] = await Promise.all([
      Match.find({}).sort({ date: -1, _id: -1 }).limit(200).lean().exec(),
      Reaction.find({}).sort({ createdAt: -1, _id: -1 }).limit(100).lean().exec(),
    ]);
    res.json({ baseline: BASELINE, matches: matches.map(toMatchDto), reactions: reactions.map(toReactionDto) });
  });

  router.post('/api/v2/tracker/matches', auth, requireAdmin(adminUids), async (req, res) => {
    const parsed = MatchInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid match.', issues: issuesOf(parsed.error) });
    // both teams must be in the table, and a team cannot play itself: refused before anything is stored
    if (parsed.data.opponent === CLUB || !BASELINE.some((row) => row.team === parsed.data.opponent)) return res.status(400).json({ error: 'The opponent is not in the league.' });
    const created = await Match.create(parsed.data);
    res.status(201).json(toMatchDto(created.toObject()));
  });

  router.post('/api/v2/tracker/reactions', auth, async (req, res) => {
    const parsed = ReactionInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid reaction.', issues: issuesOf(parsed.error) });
    const { matchId, clientRequestId, author, text, emoji } = parsed.data;
    if (!isObjectId(matchId) || !(await Match.exists({ _id: matchId }))) return res.status(404).json({ error: 'There is no such match.' });
    const uid = currentUser(res).uid;
    const find = async () => {
      const found = await Reaction.findOne({ authorUid: uid, clientRequestId }).lean().exec();
      return found ? toReactionDto(found) : null;
    };
    const { doc, created } = await createOnce(find, async () => toReactionDto((await Reaction.create({ matchId, authorUid: uid, author, text, emoji, clientRequestId })).toObject()));
    res.status(created ? 201 : 200).json(doc);
  });

  return router;
}
