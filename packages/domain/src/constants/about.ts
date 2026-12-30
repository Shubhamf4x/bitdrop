import { licenseUrl, privacyUrl, rulesUrl } from './links'

export type AboutLinkKey = 'privacy' | 'rules' | 'license'

export interface AboutLink {
  key: AboutLinkKey
  labelKey: string
  url: string
}

export const aboutLinkGroups: AboutLink[][] = [
  [
    { key: 'privacy', labelKey: 'settings:rows.privacy', url: privacyUrl },
    { key: 'rules', labelKey: 'groups:rules', url: rulesUrl },
    { key: 'license', labelKey: 'settings:rows.license', url: licenseUrl }
  ]
]
