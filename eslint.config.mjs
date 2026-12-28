import js from '@eslint/js';
import importX from 'eslint-plugin-import-x';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const prettierConfig = {
  printWidth: 120,
  singleQuote: true,
  quoteProps: 'as-needed',
  trailingComma: 'all',
  endOfLine: 'lf',
  arrowParens: 'avoid',
};

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'docs/**', 'examples/**', 'src/util/Voice.js'],
  },
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
  },
  {
    files: ['eslint.config.mjs'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['src/**/*.js'],
    ...js.configs.recommended,
    plugins: {
      import: importX,
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        ...globals.es2024,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'index', 'sibling', 'parent'],
          alphabetize: {
            order: 'asc',
          },
        },
      ],
      strict: ['error', 'global'],
      'no-compare-neg-zero': 'error',
      'no-template-curly-in-string': 'error',
      'no-unsafe-negation': 'error',
      'accessor-pairs': 'warn',
      'array-callback-return': 'error',
      'consistent-return': 'error',
      curly: ['error', 'multi-line', 'consistent'],
      'dot-notation': 'error',
      eqeqeq: 'off',
      'no-implied-eval': 'error',
      'no-invalid-this': 'error',
      'no-lone-blocks': 'error',
      'no-new-func': 'error',
      'no-new-wrappers': 'error',
      'no-new': 'error',
      'no-octal-escape': 'error',
      'no-return-assign': 'error',
      'no-self-compare': 'error',
      'no-sequences': 'error',
      'no-throw-literal': 'error',
      'no-unmodified-loop-condition': 'error',
      'no-unused-expressions': 'error',
      'no-useless-call': 'error',
      'no-useless-concat': 'error',
      'no-useless-escape': 'error',
      'no-useless-return': 'error',
      'no-void': 'error',
      'prefer-promise-reject-errors': 'error',
      'require-await': 'off',
      yoda: 'error',
      'no-label-var': 'error',
      'no-undef-init': 'error',
      'getter-return': 'off',
      'capitalized-comments': [
        'error',
        'always',
        {
          ignoreConsecutiveComments: true,
        },
      ],
      'consistent-this': ['error', '$this'],
      'func-names': 'error',
      'func-name-matching': 'error',
      'func-style': [
        'error',
        'declaration',
        {
          allowArrowFunctions: true,
        },
      ],
      'max-depth': 'error',
      'max-nested-callbacks': ['error', { max: 4 }],
      'new-cap': 'off',
      'no-array-constructor': 'error',
      'no-inline-comments': 'off',
      'no-lonely-if': 'error',
      'no-object-constructor': 'error',
      'no-unneeded-ternary': 'error',
      'operator-assignment': 'error',
      'unicode-bom': 'error',
      'arrow-body-style': 'error',
      'no-duplicate-imports': 'error',
      'no-useless-computed-key': 'error',
      'no-useless-constructor': 'error',
      'prefer-arrow-callback': 'error',
      'prefer-numeric-literals': 'error',
      'prefer-rest-params': 'error',
      'prefer-spread': 'error',
      'prefer-template': 'error',
      'no-restricted-globals': [
        'error',
        {
          name: 'Buffer',
          message: 'Import Buffer from `node:buffer` instead',
        },
        {
          name: 'process',
          message: 'Import process from `node:process` instead',
        },
        {
          name: 'setTimeout',
          message: 'Import setTimeout from `node:timers` instead',
        },
        {
          name: 'setInterval',
          message: 'Import setInterval from `node:timers` instead',
        },
        {
          name: 'setImmediate',
          message: 'Import setImmediate from `node:timers` instead',
        },
      ],
    },
  },
  ...tseslint.configs.recommended.map(config => ({
    ...config,
    files: ['typings/**/*.ts'],
  })),
  {
    files: ['typings/**/*.ts'],
    rules: {
      '@typescript-eslint/array-type': ['error', { default: 'array' }],
      '@typescript-eslint/explicit-member-accessibility': [
        'error',
        { accessibility: 'explicit', overrides: { constructors: 'off' } },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unsafe-declaration-merging': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-duplicate-enum-values': 'off',
      '@typescript-eslint/no-namespace': 'off',
      '@typescript-eslint/no-wrapper-object-types': 'off',
      '@typescript-eslint/unified-signatures': 'off',
    },
  },
  {
    ...eslintPluginPrettierRecommended,
    files: ['src/**/*.js', 'typings/**/*.ts', 'eslint.config.mjs'],
    rules: {
      ...eslintPluginPrettierRecommended.rules,
      'prettier/prettier': ['error', prettierConfig],
    },
  },
];
