import { config as baseConfig } from '@nexus/eslint-config/base'

/**
 * Tables are reachable only from the query layer (ADR-022). Everything else
 * in the package goes through `src/queries`.
 */
export default [
  ...baseConfig,
  {
    files: ['src/**/*.ts'],
    ignores: [
      'src/schema/**',
      'src/queries/**',
      'src/testing/**',
      'src/client.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)schema(/|$)',
              message:
                'Import tables only inside src/queries (ADR-022). Use scoped(ctx) instead.',
            },
          ],
        },
      ],
    },
  },
]
