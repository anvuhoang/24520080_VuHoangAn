// Homework/Hw_1/eslint.config.js — lint gate. The forbidden patterns of AGENTS.md are errors here, so CI catches them.
import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const banned = {
  paths: [
    { name: 'gridfs-stream', message: 'Abandoned. Upload with a presigned URL.' },
    { name: 'multer-gridfs-storage', message: 'Do not store media in MongoDB.' },
    { name: 'form-data', message: 'Node only. The browser has FormData.' },
    { name: 'react-dom', importNames: ['render', 'hydrate'], message: 'Removed in React 19. Use createRoot from react-dom/client.' },
  ],
  patterns: [{ group: ['firebase/compat/*', 'firebase/app/dist/*'], message: 'Use the modular Firebase SDK.' }],
};

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'test-results/**', 'playwright-report/**', '**/.vite/**'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-restricted-imports': ['error', banned],
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[object.name='ReactDOM'][property.name='render']", message: 'ReactDOM.render was removed in React 19.' },
        { selector: 'Literal[value=/\\.herokuapp\\.com/]', message: 'Dead host: the Heroku free dynos are gone.' },
      ],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      eqeqeq: ['error', 'smart'],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...jsxA11y.configs.strict.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-console': 'error',
    },
  },
  {
    // the slide code and the planted defects are kept as written
    files: ['**/tests/deckReference.test.{ts,tsx}'],
    rules: { 'react-hooks/exhaustive-deps': 'off', 'jsx-a11y/label-has-associated-control': 'off', '@typescript-eslint/no-unused-vars': 'off' },
  },
  {
    files: ['**/tests/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off', 'no-restricted-syntax': 'off' },
  }
);
