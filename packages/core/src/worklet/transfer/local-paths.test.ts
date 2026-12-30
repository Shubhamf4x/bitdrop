import { describe, expect, it } from 'vitest'
import { createDownloadCompleteMessage, createDownloadFailedMessage } from './download-events'
import { withoutLocalPaths } from './drive'

const event = {
  transferId: 't',
  fileId: 'f',
  fileName: 'a.txt',
  sourcePath: 'a.txt',
  targetPath: 'C:\\Users\\someone\\Downloads\\a.txt',
  totalBytes: 1,
  message: "EACCES: permission denied, open 'C:\\Users\\someone\\a.txt'"
}

describe('messages to the other device', () => {
  it('never say where a file was saved', () => {
    const messages = [
      createDownloadCompleteMessage(event),
      createDownloadFailedMessage(event),
      withoutLocalPaths({ type: 'ack', transferId: 't', savedTo: event.targetPath }),
      withoutLocalPaths({ type: 'cancel', transferId: 't', reason: event.message })
    ]
    expect(JSON.stringify(messages)).not.toContain('someone')
    expect(messages[0]).toMatchObject({ savedTo: 'a.txt' })
  })
})
