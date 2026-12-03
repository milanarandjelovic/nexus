import sharedConfig from '@nexus/prettier-config'

export default {
  ...sharedConfig,
  importOrder: [
    '<THIRD_PARTY_MODULES>',
    '',
    '^(@nexus/.*)$',
    '^(^@/(.*)$|^@/constants/(.*)$|^@/enum/(.*)$|^@/types/(.*)$)',
    '',
    '^[../]',
    '^[./]',
  ],
  importOrderParserPlugins: ['typescript', 'jsx', 'decorators-legacy'],
}