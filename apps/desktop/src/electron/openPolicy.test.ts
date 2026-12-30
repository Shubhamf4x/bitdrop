import { describe, expect, it } from 'vitest'
import { isProgramFile } from './openPolicy.js'

describe('isProgramFile', () => {
  it.each(['C:\\d\\setup.exe', 'a.BAT', 'photo.jpg.lnk', 'x.exe. ', '/tmp/run.sh', 'a.hta'])(
    'treats %s as a program',
    (file) => {
      expect(isProgramFile(file)).toBe(true)
    }
  )

  it.each(['photo.jpg', 'a.pdf', 'exe', 'movie.exe.mp4', 'C:\\d.exe\\notes', 'a.zip', 'a.apk'])(
    'opens %s normally',
    (file) => {
      expect(isProgramFile(file)).toBe(false)
    }
  )
})
