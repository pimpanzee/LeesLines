import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/ui/**/*.{ts,tsx}', 'src/main.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    // CLAUDE.md rule 2: geometry imports nothing from UI, storage or framework code.
    files: ['src/geometry/**/*.ts'],
    ignores: ['src/geometry/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['../*', '!./*'], message: 'src/geometry must not import from outside its folder.' },
            { group: ['react', 'react-*', 'preact', 'dexie', 'idb', 'vite*'], message: 'src/geometry must stay framework-free.' },
          ],
        },
      ],
    },
  },
  {
    // Rule 2: every displayed number comes from geometry. UI reaches it only through the public API.
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/geometry/*', '!**/geometry/index'], message: 'Import geometry through src/geometry/index only.' }] },
      ],
    },
  },
);
