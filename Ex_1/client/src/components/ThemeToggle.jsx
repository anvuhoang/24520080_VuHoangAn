// client/src/components/ThemeToggle.jsx
import { useState } from 'react';
import { ACTION_TYPES } from '../context/appReducer.js';
import { useAppDispatch } from '../context/AppProvider.jsx';
import styles from './ThemeToggle.module.css';

export default function ThemeToggle({ onRender }) {
  const dispatch = useAppDispatch();
  const [isDark, setIsDark] = useState(true);

  if (typeof onRender === 'function') {
    onRender();
  }

  const handleToggle = () => {
    setIsDark((prev) => !prev);
    dispatch({ type: ACTION_TYPES.TOGGLE_THEME });
  };

  return (
    <button
      type="button"
      className={styles.button}
      onClick={handleToggle}
      aria-pressed={!isDark}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {isDark ? 'Dark Mode' : 'Light Mode'}
    </button>
  );
}
