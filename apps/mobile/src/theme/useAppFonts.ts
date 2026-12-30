import { useFonts } from 'expo-font'
import { APP_FONT_FAMILY } from '@bitdrop/components'
import regularFont from '../../../../assets/fonts/Montserrat-Regular.ttf'
import boldFont from '../../../../assets/fonts/Montserrat-Bold.ttf'

export function useAppFonts(): [boolean, Error | null] {
  return useFonts({ [APP_FONT_FAMILY]: regularFont, [`${APP_FONT_FAMILY} Bold`]: boldFont })
}
