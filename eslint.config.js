// ESLint flat config: TypeScript (via typescript-eslint) + Vue 3 SFCs
// (eslint-plugin-vue with the recommended, strongly-recommended rules).
// Kept intentionally light — `vue-tsc` owns type errors, ESLint owns code
// style / obvious mistakes. Run via `npm run lint` (add --fix to autofix).
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'src/i18n/[a-z][a-z]_*.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.{ts,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.browser },
    },
    rules: {
      // Vue SFCs: allow components in PascalCase (the template usage),
      // and treat unused template refs the way <script setup> actually works.
      'vue/multi-word-component-names': 'off',
      'vue/no-v-html': 'off',
      // main.ts registers the Quasar icon under its template-used kebab name.
      'vue/component-definition-name-casing': 'off',
      // Empty catch blocks are deliberate here (best-effort persistence,
      // clipboard fallback, optional JSON payloads).
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-unused-vars': 'off',
    },
  },
  {
    // Parse <script lang="ts"> blocks inside SFCs with the TS parser.
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
      },
    },
  },
  {
    // Test files: vitest globals are imported explicitly, but keep a relaxed
    // eye on non-null assertions used to reach into mocks.
    files: ['src/__tests__/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
)