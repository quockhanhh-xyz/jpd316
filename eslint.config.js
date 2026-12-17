import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
import hooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist/**','local/**','node_modules/**'] },
  js.configs.recommended, ...ts.configs.recommended,
  { files: ['**/*.{js,mjs,ts,tsx}'], languageOptions: { globals: {...globals.node,...globals.browser} } },
  { files: ['app/**/*.tsx'], plugins: {'react-hooks':hooks}, rules: hooks.configs.recommended.rules }
]
