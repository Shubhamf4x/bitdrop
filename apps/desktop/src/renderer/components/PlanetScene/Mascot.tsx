import happy from '../../../../../../assets/art/bit-parcel.webp'
import lost from '../../../../../../assets/art/bit-lost.webp'
import seek from '../../../../../../assets/art/bit-seek.webp'
import wave from '../../../../../../assets/art/bit.webp'

export type MascotPose = 'wave' | 'parcel' | 'seek' | 'lost'

const images: Record<MascotPose, string> = { wave, parcel: happy, seek, lost }

interface MascotProps {
  pose: MascotPose
  width: number
  floating?: boolean
}

export function Mascot({ pose, width, floating = false }: MascotProps) {
  return (
    <img
      src={images[pose]}
      alt=''
      draggable={false}
      className={`block max-w-none ${floating ? 'mascot-sway' : ''}`}
      style={{ width, height: (width * 460) / 500 }}
    />
  )
}
