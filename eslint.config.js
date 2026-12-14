import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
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
);
