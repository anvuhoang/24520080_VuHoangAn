// apps/api/src/routes/dossiers.ts — verified dossiers and their petition. The counter is changed by $inc inside a transaction
// that also records who signed, so a signature is counted once per person, whatever the network does.
import mongoose from 'mongoose';
import { Router } from 'express';
import { DossierSchema } from '@s3t/contracts/dossier';
import { currentUser, type requireAuth } from '../auth.ts';
import { isDuplicateKey, isObjectId, issuesOf, requireAdmin } from '../http.ts';
import { toDossierDto, type Models } from '../models.ts';

const CreateDossierSchema = DossierSchema.pick({ title: true, summary: true, evidence: true }).strict();

export function dossierRoutes(models: Models, auth: ReturnType<typeof requireAuth>, adminUids: readonly string[]) {
  const router = Router();
  const { Dossier, Signature } = models;

  router.get('/api/v2/dossiers', async (_req, res) => {
    const docs = await Dossier.find({}).sort({ createdAt: -1, _id: -1 }).limit(50).lean().exec();
    res.json(docs.map(toDossierDto));
  });

  router.get('/api/v2/dossiers/:id', async (req, res) => {
    if (!isObjectId(req.params['id'])) return res.status(404).json({ error: 'There is no such dossier.' });
    const doc = await Dossier.findById(req.params['id']).lean().exec();
    if (!doc) return res.status(404).json({ error: 'There is no such dossier.' });
    res.json(toDossierDto(doc));
  });

  router.post('/api/v2/dossiers', auth, requireAdmin(adminUids), async (req, res) => {
    const parsed = CreateDossierSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid dossier.', issues: issuesOf(parsed.error) });
    const created = await Dossier.create(parsed.data);
    res.status(201).json(toDossierDto(created.toObject()));
  });

  router.post('/api/v2/dossiers/:id/sign', auth, async (req, res) => {
    const id = req.params['id'];
    if (!isObjectId(id)) return res.status(404).json({ error: 'There is no such dossier.' });
    const uid = currentUser(res).uid;
    if (!(await Dossier.exists({ _id: id }))) return res.status(404).json({ error: 'There is no such dossier.' });

    // One transaction: the signature row (unique per dossier and person) and the $inc succeed together or not at all.
    let alreadySigned = false;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Signature.create([{ dossierId: id, uid }], { session });
        await Dossier.updateOne({ _id: id }, { $inc: { signatures: 1 } }, { session });
      });
    } catch (error) {
      // the unique index refused a second signature of this person: nothing was counted
      if (!isDuplicateKey(error)) throw error;
      alreadySigned = true;
    } finally {
      await session.endSession();
    }
    const doc = await Dossier.findById(id).lean().exec();
    res.status(alreadySigned ? 200 : 201).json({ signatures: doc?.signatures ?? 0, alreadySigned });
  });

  return router;
}
