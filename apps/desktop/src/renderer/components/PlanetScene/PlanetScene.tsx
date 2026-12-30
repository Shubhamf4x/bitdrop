import { createContext, useContext } from 'react'
import { createPortal } from 'react-dom'
import planet from '../../../../../../assets/art/planet.webp'
import { Mascot, type MascotPose } from './Mascot'

interface PlanetProps {
  pose?: MascotPose
  dome?: number
}

const IMAGE_WIDTH = 820
const IMAGE_HEIGHT = (IMAGE_WIDTH * 760) / 1200
const DOME_TOP = (IMAGE_WIDTH * 200) / 1200
const MASCOT_WIDTH = 158
const MASCOT_FEET = 10

export const SceneContext = createContext<HTMLElement | null>(null)

export function Planet({ pose, dome = 170 }: PlanetProps) {
  return (
    <div
      aria-hidden
      className='pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden'
      style={{ height: dome + 170 }}
    >
      <img
        src={planet}
        alt=''
        draggable={false}
        className='absolute left-1/2 max-w-none -translate-x-1/2'
        style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT, top: 170 - DOME_TOP }}
      />
      {pose ? (
        <div
          className='absolute left-1/2 [@media(max-height:590px)]:hidden'
          style={{ bottom: dome - MASCOT_FEET, marginLeft: -MASCOT_WIDTH / 2 - 26 }}
        >
          <Mascot pose={pose} width={MASCOT_WIDTH} floating />
        </div>
      ) : null}
    </div>
  )
}

export function PlanetScene(props: PlanetProps) {
  const target = useContext(SceneContext)
  return target ? createPortal(<Planet {...props} />, target) : null
}
