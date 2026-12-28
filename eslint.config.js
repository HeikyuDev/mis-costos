const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['dist/*', 'dist-web/*', 'android/*', 'ios/*', '.expo/*'] },
  {
    // The domain stays free of the framework so it can be tested and moved on its own.
    files: ['src/domain/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['react*', 'expo*', '@/data/*', '@/ui/*', '@/state/*', '@/features/*'] }] },
  },
]);
