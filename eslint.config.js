import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
    {
        ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
    },

    eslint.configs.recommended,

    ...tseslint.configs.recommended,

    {
        files: ['**/*.ts'],

        languageOptions: {
            globals: {
                ...globals.node,
                ...globals.jest,
            },
        },
    },

    prettier,

    {
        files: ['**/*.ts'],

        rules: {
            'max-len': [
                'error',
                {
                    code: 100,
                    tabWidth: 2,
                    ignoreUrls: true,
                },
            ],

            'max-lines': [
                'error',
                {
                    max: 700,
                    skipBlankLines: false,
                    skipComments: false,
                },
            ],

            '@typescript-eslint/no-explicit-any': 'error',
        },
    },

    {
        files: ['**/*.spec.ts', '**/*.test.ts'],

        ignores: ['**/__test__/**/*.spec.ts', '**/__test__/**/*.test.ts'],

        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'Program',
                    message: 'Unit tests must be placed in a __test__ directory.',
                },
            ],
        },
    },
];
