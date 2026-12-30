import type { ImageSourcePropType } from 'react-native'
import type { PaletteName } from '@bitdrop/components'
import ember from '../../../../assets/art/planet-ember.webp'
import forest from '../../../../assets/art/planet-forest.webp'
import ocean from '../../../../assets/art/planet-ocean.webp'
import rose from '../../../../assets/art/planet-rose.webp'
import violet from '../../../../assets/art/planet.webp'

export const planetImages: Record<PaletteName, ImageSourcePropType> = {
  violet,
  ocean,
  forest,
  ember,
  rose
}
