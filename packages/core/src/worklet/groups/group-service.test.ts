import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Hyperswarm, { type NoiseKeyPair } from 'hyperswarm'
import b4a from 'b4a'
import crypto from 'hypercore-crypto'
import createTestnet from 'hyperdht/testnet'
import { GroupService } from './group-service'
import { signRecord, type SignedRecord } from './records'
import type { GroupEvent, GroupFileView, GroupView } from './types'

interface FloodTarget {
  authedSessions(): { send(message: { t: 'records'; records: SignedRecord[] }): void }[]
}

const WAIT_MS = 20_000

let testnet: { bootstrap: { host: string; port: number }[]; destroy(): Promise<void> }
let root: string
const running = new Set<Person>()

interface Person {
  name: string
  dir: string
  service: GroupService
  events: GroupEvent[]
  downloads: string
  group(): Promise<GroupView>
  stop(): Promise<void>
}

function createSwarm(keyPair: NoiseKeyPair, announces: boolean): Hyperswarm {
  const swarm = new Hyperswarm({ keyPair, bootstrap: testnet.bootstrap })
  if (announces) return swarm
  const join = swarm.join.bind(swarm)
  swarm.join = (topic) => join(topic, { server: false, client: true })
  void swarm.listen()
  return swarm
}

function person(
  name: string,
  dir = fs.mkdtempSync(path.join(root, `${name}-`)),
  announces = true
): Person {
  const events: GroupEvent[] = []
  const service = new GroupService({
    identityRoot: path.join(dir, 'identity'),
    displayName: name,
    deviceType: 'desktop',
    emit: (event) => events.push(event),
    createSwarm: (keyPair) => createSwarm(keyPair, announces)
  })
  const self: Person = {
    name,
    dir,
    service,
    events,
    downloads: path.join(dir, 'downloads'),
    group: async () => (await service.groupsList()).groups[0],
    stop: async () => {
      running.delete(self)
      await service.destroy()
    }
  }
  running.add(self)
  return self
}

async function until(check: () => Promise<unknown> | unknown, what: string): Promise<void> {
  const deadline = Date.now() + WAIT_MS
  while (Date.now() < deadline) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  throw new Error(`Timed out waiting: ${what}`)
}

const sha = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

function makeFile(owner: Person, name: string, size: number): string {
  const file = path.join(owner.dir, name)
  fs.writeFileSync(file, randomBytes(size))
  return file
}

async function join(owner: Person, ...others: Person[]): Promise<string> {
  const { link } = await owner.service.groupCreate({ name: 'Trip', memberName: owner.name })
  for (const other of others) await other.service.groupJoin({ link, memberName: other.name })
  await everyoneSees(others.length + 1, owner, ...others)
  return link
}

async function everyoneSees(count: number, ...people: Person[]): Promise<void> {
  for (const one of people) {
    await until(
      async () => (await one.group()).members.filter((m) => m.online).length === count,
      `${one.name} to see ${count} online`
    )
  }
}

async function fileOf(one: Person): Promise<GroupFileView> {
  await until(async () => (await one.group()).files.length > 0, `${one.name} to see the file`)
  return (await one.group()).files[0]
}

async function download(one: Person): Promise<GroupFileView> {
  const file = await fileOf(one)
  const { id } = await one.group()
  await one.service.groupDownload({ groupId: id, fileId: file.id, targetDir: one.downloads })
  await until(async () => (await fileOf(one)).state === 'saved', `${one.name} to save the file`)
  return fileOf(one)
}

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'bitdrop-groups-'))
  testnet = await createTestnet(3)
})

afterEach(async () => {
  await Promise.all(Array.from(running).map((one) => one.stop()))
})

afterAll(async () => {
  await testnet.destroy()
  fs.rmSync(root, { recursive: true, force: true })
})

describe('GroupService', { timeout: 60_000 }, () => {
  it('shares a file that members pass on after the sender goes offline', async () => {
    const [ana, ben, cleo] = [person('Ana'), person('Ben'), person('Cleo')]
    await join(ana, ben, cleo)
    const source = makeFile(ana, 'film.mp4', 9 * 1024 * 1024 + 123)
    const { id } = await ana.group()
    const reply = await ana.service.groupShare({ groupId: id, files: [{ path: source }] })
    expect(reply).toEqual({ added: 1, failed: [] })

    const saved = await download(ben)
    expect(sha(saved.openPath!)).toBe(sha(source))
    expect((await ben.group()).name).toBe('Trip')
    expect((await ben.group()).unread).toBe(1)

    await until(async () => (await fileOf(cleo)).sources === 2, 'two sources')
    await ana.stop()
    await until(async () => (await fileOf(cleo)).sources === 1, 'the sender to leave')
    const passedOn = await download(cleo)
    expect(sha(passedOn.openPath!)).toBe(sha(source))
    expect(fs.readdirSync(cleo.downloads)).toEqual(['film.mp4'])
  })

  it('reaches the owner straight from the invite when the group cannot be looked up', async () => {
    const owner = person('owner', undefined, false)
    const ben = person('ben', undefined, false)
    await join(owner, ben)
    expect((await owner.group()).members.map((m) => m.name)).toEqual(['owner', 'ben'])
  })

  it('connects members who could not find each other through someone they both know', async () => {
    const owner = person('owner')
    const ben = person('ben', undefined, false)
    const chen = person('chen', undefined, false)
    await join(owner, ben, chen)
    await owner.stop()
    await everyoneSees(2, ben, chen)
  })

  it('waits for someone who has the file, then downloads by itself', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    await join(ana, ben)
    const source = makeFile(ana, 'notes.txt', 5000)
    await ana.service.groupShare({ groupId: (await ana.group()).id, files: [{ path: source }] })
    const file = await fileOf(ben)
    await ana.stop()
    await until(async () => (await fileOf(ben)).sources === 0, 'nobody to be online')
    await ben.service.groupDownload({
      groupId: (await ben.group()).id,
      fileId: file.id,
      targetDir: ben.downloads
    })
    expect((await fileOf(ben)).state).toBe('waiting')
    person('Ana', ana.dir)
    await until(async () => (await fileOf(ben)).state === 'saved', 'the file to arrive')
  })

  it('handles empty files, equal names and several files at once', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    await join(ana, ben)
    fs.mkdirSync(path.join(ana.dir, 'b'))
    const files = [
      makeFile(ana, 'same.bin', 300_000),
      makeFile(ana, 'b/same.bin', 200_000),
      makeFile(ana, 'empty.txt', 0),
      makeFile(ana, 'c.bin', 1),
      makeFile(ana, 'd.bin', 2_000_000)
    ]
    const groupId = (await ana.group()).id
    const reply = await ana.service.groupShare({
      groupId,
      files: [...files.map((file) => ({ path: file })), { path: path.join(ana.dir, 'missing') }]
    })
    expect(reply).toEqual({ added: 5, failed: ['missing'] })
    await until(async () => (await ben.group()).files.length === 5, 'all files')
    for (const file of (await ben.group()).files) {
      await ben.service.groupDownload({ groupId, fileId: file.id, targetDir: ben.downloads })
    }
    await until(
      async () => (await ben.group()).files.every((file) => file.state === 'saved'),
      'all saved'
    )
    expect(fs.readdirSync(ben.downloads).sort()).toEqual(
      ['same.bin', 'same (1).bin', 'empty.txt', 'c.bin', 'd.bin'].sort()
    )
    const wanted = files.map(sha).sort()
    expect(
      fs
        .readdirSync(ben.downloads)
        .map((name) => sha(path.join(ben.downloads, name)))
        .sort()
    ).toEqual(wanted)
  })

  it('refuses a file that was swapped for something else', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    await join(ana, ben)
    const source = makeFile(ana, 'app.exe', 100_000)
    const madeAt = new Date(2026, 0, 1)
    fs.utimesSync(source, madeAt, madeAt)
    const groupId = (await ana.group()).id
    await ana.service.groupShare({ groupId, files: [{ path: source }] })
    const file = await fileOf(ben)
    fs.writeFileSync(source, randomBytes(100_000))
    fs.utimesSync(source, madeAt, madeAt)

    await ben.service.groupDownload({ groupId, fileId: file.id, targetDir: ben.downloads })
    await until(async () => (await fileOf(ben)).state === 'failed', 'the file to be refused')
    expect((await fileOf(ben)).failure).toBe('mismatch')
    expect(fs.readdirSync(ben.downloads)).toEqual([])
  })

  it('removes a person and replaces the link', async () => {
    const [ana, ben, cleo] = [person('Ana'), person('Ben'), person('Cleo')]
    const oldLink = await join(ana, ben, cleo)
    const groupId = (await ana.group()).id
    const benKey = (await ana.group()).members.find((m) => m.name === 'Ben')!.key

    await expect(cleo.service.groupRemoveMember({ groupId, memberKey: benKey })).rejects.toThrow()
    await ana.service.groupRemoveMember({ groupId, memberKey: benKey })
    await until(async () => (await ben.group()).status === 'removed', 'Ben to be told')
    await everyoneSees(2, ana, cleo)
    expect((await cleo.group()).link).toBe((await ana.group()).link)
    expect((await cleo.group()).link).not.toBe(oldLink)

    await ana.service.groupShare({
      groupId,
      files: [{ path: makeFile(ana, 'secret.txt', 10) }]
    })
    await fileOf(cleo)
    expect((await ben.group()).files).toEqual([])

    const dan = person('Dan')
    await dan.service.groupJoin({ link: oldLink, memberName: 'Dan' })
    await until(async () => (await dan.group()).status === 'expired', 'the old link to be refused')
    expect((await dan.group()).files).toEqual([])
    expect((await ana.group()).members.map((m) => m.name).sort()).toEqual(['Ana', 'Cleo'])

    await dan.service.groupJoin({ link: (await cleo.group()).link, memberName: 'Dan' })
    await everyoneSees(3, ana, cleo, dan)
    await fileOf(dan)
  })

  it('hides everything from a blocked person and remembers it', async () => {
    const [ana, ben, cleo] = [person('Ana'), person('Ben'), person('Cleo')]
    await join(ana, ben, cleo)
    const groupId = (await ana.group()).id
    const benKey = (await ana.group()).members.find((m) => m.name === 'Ben')!.key
    await ben.service.groupShare({ groupId, files: [{ path: makeFile(ben, 'one.bin', 10) }] })
    const { id: fileId } = await download(ana)
    expect((await ana.group()).unread).toBe(1)

    await ana.service.groupBlockMember({ groupId, memberKey: benKey, blocked: true })
    const blocked = await ana.group()
    expect(blocked.files).toEqual([])
    expect(blocked.unread).toBe(0)
    expect(blocked.members.find((m) => m.key === benKey)?.isBlocked).toBe(true)
    await expect(
      ana.service.groupDownload({ groupId, fileId, targetDir: ana.downloads })
    ).rejects.toThrow()
    await until(async () => (await fileOf(cleo)).sources === 1, 'Ana to stop passing the file on')

    await ben.service.groupShare({ groupId, files: [{ path: makeFile(ben, 'two.bin', 10) }] })
    await until(async () => (await cleo.group()).files.length === 2, 'Cleo to see both files')
    await ana.stop()
    const back = person('Ana', ana.dir)
    await everyoneSees(3, back, ben, cleo)
    expect((await back.group()).files).toEqual([])
    expect((await back.group()).unread).toBe(0)

    const me = (await back.group()).members.find((m) => m.isMe)!.key
    await expect(
      back.service.groupBlockMember({ groupId, memberKey: me, blocked: true })
    ).rejects.toThrow()
    await back.service.groupBlockMember({ groupId, memberKey: benKey, blocked: false })
    await until(async () => (await back.group()).files.length === 2, 'the files to come back')
  })

  it('catches up a member who was offline during a link change, without the owner', async () => {
    const [ana, ben, cleo] = [person('Ana'), person('Ben'), person('Cleo')]
    await join(ana, ben, cleo)
    const groupId = (await ana.group()).id
    await cleo.stop()
    await everyoneSees(2, ana, ben)
    await ana.service.groupResetLink(groupId)
    await until(
      async () => (await ben.group()).link === (await ana.group()).link,
      'Ben to get the new link'
    )
    const { link } = await ana.group()
    await ana.stop()

    const back = person('Cleo', cleo.dir)
    await until(async () => (await back.group()).link === link, 'Cleo to catch up')
    await everyoneSees(2, ben, back)
  })

  it('deletes for everyone, keeps downloads, and remembers everything after a restart', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    await join(ana, ben)
    const groupId = (await ana.group()).id
    await ana.service.groupShare({
      groupId,
      files: [{ path: makeFile(ana, 'one.txt', 10) }]
    })
    const saved = await download(ben)
    await expect(ben.service.groupDeleteFile({ groupId, fileId: saved.id })).rejects.toThrow()

    await ben.stop()
    const again = person('Ben', ben.dir)
    expect((await fileOf(again)).state).toBe('saved')
    expect((await again.service.groupsList()).profileName).toBe('Ben')
    await everyoneSees(2, ana, again)

    await ana.service.groupDeleteFile({ groupId, fileId: saved.id })
    await until(async () => (await again.group()).files.length === 0, 'the delete to arrive')
    expect(fs.existsSync(saved.openPath!)).toBe(true)

    await again.service.groupLeave(groupId)
    expect((await again.service.groupsList()).groups).toEqual([])
    await until(async () => (await ana.group()).members.length === 1, 'the goodbye to arrive')
  })

  it('takes over temporary files and clears them when leaving', async () => {
    const ana = person('Ana')
    const { id } = await ana.service.groupCreate({ name: 'Solo', memberName: 'Ana' })
    const temporary = makeFile(ana, 'picked.jpg', 50)
    await ana.service.groupShare({
      groupId: id,
      files: [{ path: temporary, name: 'Holiday.jpg', isTemporary: true }]
    })
    const [file] = (await ana.group()).files
    expect(fs.existsSync(temporary)).toBe(false)
    expect(file).toMatchObject({ name: 'Holiday.jpg', sharing: true, isMine: true })
    expect(fs.existsSync(file.openPath!)).toBe(true)
    await ana.service.groupLeave(id)
    expect(fs.existsSync(file.openPath!)).toBe(false)
  })

  it('resumes after the app was in the background', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    await join(ana, ben)
    await ben.service.suspend()
    await until(async () => (await ana.group()).onlineCount === 0, 'Ben to go offline')
    await ana.service.groupShare({
      groupId: (await ana.group()).id,
      files: [{ path: makeFile(ana, 'later.txt', 10) }]
    })
    await ben.service.resume()
    await fileOf(ben)
  })
  it('survives one member flooding the group with fake people', async () => {
    const [ana, ben, bad] = [person('Ana'), person('Ben'), person('Bad')]
    await join(ana, ben, bad)
    const { id: groupId } = await ana.group()
    const groups = (bad.service as unknown as { groups: Map<string, FloodTarget> }).groups
    const fakes = Array.from({ length: 1_500 }, () => {
      const keyPair = crypto.keyPair()
      const signer = b4a.toString(keyPair.publicKey, 'hex')
      return signRecord(
        groupId,
        { kind: 'member', signer, name: 'Ana', deviceType: 'phone', left: false, at: Date.now() },
        keyPair
      ).signed
    })
    for (const session of groups.get(groupId)!.authedSessions()) {
      for (let i = 0; i < fakes.length; i += 100) {
        session.send({ t: 'records', records: fakes.slice(i, i + 100) })
      }
    }
    await until(async () => (await ana.group()).members.length > 100, 'the flood')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect((await ana.group()).members.length).toBeLessThanOrEqual(500)

    const badKey = (await ana.group()).members.find((m) => m.name === 'Bad')!.key
    await ana.service.groupRemoveMember({ groupId, memberKey: badKey })
    await until(async () => (await bad.group()).status === 'removed', 'Bad to be told')
    await everyoneSees(2, ana, ben)
    for (const one of [ana, ben]) {
      expect((await one.group()).members.map((m) => m.name).sort()).toEqual(['Ana', 'Ben'])
    }
    const cleo = person('Cleo')
    await cleo.service.groupJoin({ link: (await ana.group()).link, memberName: 'Cleo' })
    await everyoneSees(3, ana, ben, cleo)
  })

  it('marks people who use the same name and renames after the clock moved back', async () => {
    const [ana, ben] = [person('Ana'), person('Ben')]
    const { link, id: groupId } = await ana.service.groupCreate({ name: 'Trip', memberName: 'Ana' })
    await ben.service.groupJoin({ link, memberName: 'ana' })
    await everyoneSees(2, ana, ben)
    const names = (await ana.group()).members.map((m) => m.name)
    expect(names[0]).toBe('Ana')
    expect(names[1]).toMatch(/^ana #[0-9a-f]{4}$/)

    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - 86_400_000)
    await ana.service.groupRename({ groupId, name: 'Holiday' })
    now.mockRestore()
    expect((await ana.group()).name).toBe('Holiday')
  })
})
