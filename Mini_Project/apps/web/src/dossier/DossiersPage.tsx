// apps/web/src/dossier/DossiersPage.tsx — the verified dossiers, newest first, each with its live petition total.
import { Link } from 'react-router';
import { useHubState } from '../state/HubContext.tsx';
import { useLoader } from '../state/useLoader.ts';
import ui from '../Ui.module.css';

export default function DossiersPage() {
  const { dossiers } = useHubState();
  const { status, error, retry } = useLoader('dossiers');
  return (
    <div className={ui.page}>
      <h1>Verified dossiers</h1>
      <p className={ui.muted}>Each dossier lists the claims that were checked and where the proof is.</p>
      {status === 'loading' && dossiers.length === 0 ? (
        <p role="status" aria-busy="true">
          Loading the dossiers…
        </p>
      ) : null}
      {status === 'error' ? (
        <p className={ui.error} role="alert">
          {error}{' '}
          <button type="button" className={ui.button} onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {status === 'success' && dossiers.length === 0 ? <p className={ui.muted}>There are no dossiers yet.</p> : null}
      <ul className={ui.list}>
        {dossiers.map((dossier) => (
          <li key={dossier._id} className={ui.card}>
            <h2>
              <Link to={`/dossier/${dossier._id}`}>{dossier.title}</Link>
            </h2>
            <p className={ui.muted}>{dossier.summary}</p>
            <p>
              <strong>{dossier.signatures}</strong> {dossier.signatures === 1 ? 'signature' : 'signatures'}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
