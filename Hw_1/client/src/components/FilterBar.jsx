import { PLAYERS, STAGES } from '../utils/filterReels.js';
import styles from './FilterBar.module.css';

function Group({ label, options, value, onChange }) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{label}</legend>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </fieldset>
  );
}

export default function FilterBar({ filters, onChange }) {
  return (
    <nav className={styles.bar} aria-label="Filter clips">
      <Group label="Player" options={PLAYERS} value={filters.player} onChange={(player) => onChange({ ...filters, player })} />
      <Group label="Stage" options={STAGES} value={filters.stage} onChange={(stage) => onChange({ ...filters, stage })} />
    </nav>
  );
}
