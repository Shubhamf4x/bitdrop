export type ReleasePlatform = 'desktop' | 'mobile'

export interface ReleaseHighlight {
  key: string
  titleKey: string
  descriptionKey: string
  platforms?: ReleasePlatform[]
}

export interface ReleaseNote {
  version: string
  highlights: ReleaseHighlight[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '1.1.0',
    highlights: [
      {
        key: 'groups',
        titleKey: 'common:whatsNew.releases.v1_1_0.groups.title',
        descriptionKey: 'common:whatsNew.releases.v1_1_0.groups.description'
      }
    ]
  }
]
