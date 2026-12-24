// apps/web/src/dossier/DossierPage.tsx — /dossier/:id. The dossier, its evidence with sources, and the petition.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, fetchDossier } from '../api/client.ts';
import { useHubDispatch, useHubState } from '../state/HubContext.tsx';
import { usePetition } from './usePetition.ts';
import ui from '../Ui.module.css';

type Load = { status: 'loading' } | { status: 'ready' } | { status: 'missing' } | { status: 'error'; message: string };

export default function DossierPage() {
  const { id = '' } = useParams();
  const { dossiers } = useHubState();
  const dispatch = useHubDispatch();
  const dossier = dossiers.find((d) => d._id === id);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const petition = usePetition();

  useEffect(() => {
    const controller = new AbortController();
    fetchDossier(id, controller.signal).then(
      (found) => {
        if (controller.signal.aborted) return;
        dispatch({ type: 'dossier/loaded', dossier: found });
        setLoad({ status: 'ready' });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setLoad(error instanceof ApiError && error.status === 404 ? { status: 'missing' } : { status: 'error', message: (error as Error).message });
      }
    );
    return () => controller.abort();
  }, [id, dispatch]);

  if (!dossier) {
    if (load.status === 'missing') {
      return (
        <div className={ui.page}>
          <h1>Dossier not found</h1>
          <p>
            <Link to="/dossiers">Back to all dossiers</Link>
          </p>
        </div>
      );
    }
    return load.status === 'error' ? (
      <p className={ui.error} role="alert">
        {load.message}
      </p>
    ) : (
      <p role="status" aria-busy="true">
        Loading the dossier…
      </p>
    );
  }

  return (
    <article className={ui.page} aria-labelledby="dossier-title">
      <p>
        <Link to="/dossiers">All dossiers</Link>
      </p>
      <h1 id="dossier-title">{dossier.title}</h1>
      <p>{dossier.summary}</p>

      <section className={ui.card} aria-labelledby="dossier-evidence">
        <h2 id="dossier-evidence">What was checked</h2>
        {dossier.evidence.length === 0 ? (
          <p className={ui.muted}>No claims are listed yet.</p>
        ) : (
          <ul>
            {dossier.evidence.map((item) => (
              <li key={item.source}>
                {item.claim}{' '}
                <a href={item.source} target="_blank" rel="noopener noreferrer">
                  Source<span className={ui.hidden}> for: {item.claim} (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={ui.card} aria-labelledby="petition-title">
        <h2 id="petition-title">Petition</h2>
        <p role="status" aria-live="polite" aria-atomic="true">
          <strong>{dossier.signatures}</strong> {dossier.signatures === 1 ? 'signature' : 'signatures'}
        </p>
        <button type="button" className={ui.primary} aria-disabled={petition.busy} onClick={() => !petition.busy && void petition.sign(dossier._id)}>
          Sign the petition
        </button>
        <p className={ui.muted} role="status">
          {petition.message}
        </p>
      </section>
    </article>
  );
}
