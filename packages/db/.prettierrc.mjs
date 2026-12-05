import sharedConfig from '@nexus/prettier-config'

/** @type {import('prettier').Config & import('@ianvs/prettier-plugin-sort-imports').PluginConfig} */
export default {
  ...sharedConfig,
  importOrder: [
    '<BUILTIN_MODULES>',
    '',
    '<THIRD_PARTY_MODULES>',
    '',
    '^@nexus/(.*)$',
    '',
    '^[.]',
  ],
}
