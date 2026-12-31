import { describe, expect, it } from 'vitest'
import b4a from 'b4a'
import crypto from 'hypercore-crypto'
import { extractGroupLink, isGroupLink } from '../../groupLink'
import { GroupState, MAX_GROUP_MEMBERS } from './group-state'
import { decodeGroupLink, encodeGroupLink } from './invite-link'
import { cleanFileName, isCleanFileName } from '../transfer/file-names'
import { cleanLabel } from './names'
import { groupIdFor, signRecord, verifyRecord, type FileContent, type KeyPair } from './records'

const hex = (bytes: Uint8Array): string => b4a.toString(bytes, 'hex')

function setup() {
  const owner = crypto.keyPair()
  const member = crypto.keyPair()
  const groupId = groupIdFor(owner.publicKey)
  return { owner, member, groupId, state: new GroupState(groupId, hex(owner.publicKey)) }
}

function fileBy(groupId: string, keyPair: KeyPair, extra: Partial<FileContent> = {}) {
  return signRecord<FileContent>(
    groupId,
    {
      kind: 'file',
      signer: hex(keyPair.publicKey),
      name: 'photo.jpg',
      size: 5,
      hash: hex(crypto.randomBytes(32)),
      nonce: hex(crypto.randomBytes(32)),
      at: 10,
      ...extra
    },
    keyPair
  )
}

describe('group invite links', () => {
  it('round-trips and is found inside a pasted message', () => {
    const invite = {
      secret: b4a.from(crypto.randomBytes(32)),
      ownerKey: b4a.from(crypto.keyPair().publicKey)
    }
    const link = encodeGroupLink(invite)
    expect(isGroupLink(link)).toBe(true)
    expect(extractGroupLink(`Join us:\n${link}\nsee you`)).toBe(link)
    const decoded = decodeGroupLink(`hey ${link}`)
    expect(hex(decoded!.secret)).toBe(hex(invite.secret))
    expect(hex(decoded!.ownerKey)).toBe(hex(invite.ownerKey))
  })

  it('rejects other links and cut off links', () => {
    const link = encodeGroupLink({
      secret: crypto.randomBytes(32),
      ownerKey: crypto.randomBytes(32)
    })
    expect(decodeGroupLink(link.slice(0, -1))).toBeNull()
    expect(decodeGroupLink(`${link}A`)).toBeNull()
    expect(decodeGroupLink(`bitdrop://join/${'a'.repeat(64)}`)).toBeNull()
    expect(decodeGroupLink(undefined)).toBeNull()
  })
})

describe('names from other people', () => {
  it.each([
    ['../../evil.exe', '.._.._evil.exe'],
    ['C:\\Windows\\a.dll', 'C__Windows_a.dll'],
    ['con.txt', '_con.txt'],
    ['note.txt:hidden', 'note.txt_hidden'],
    ['photo\u202egpj.exe', 'photogpj.exe'],
    ['...', 'file'],
    ['', 'file'],
    ['report. ', 'report']
  ])('cleans %j', (input, output) => {
    expect(cleanFileName(input)).toBe(output)
    expect(isCleanFileName(output)).toBe(true)
  })

  it('stays stable when shortening long names', () => {
    for (const long of ['ä'.repeat(300) + '.pdf', `${'a '.repeat(200)}`, 'x.'.repeat(200)]) {
      const cleaned = cleanFileName(long)
      expect(b4a.byteLength(cleaned)).toBeLessThanOrEqual(200)
      expect(isCleanFileName(cleaned)).toBe(true)
    }
    expect(cleanFileName('ä'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true)
  })

  it('cleans labels without breaking emoji', () => {
    expect(cleanLabel('  My\n group \u202e', 60)).toBe('My group')
    expect(cleanLabel('👨‍👩‍👧 Family', 60)).toBe('👨‍👩‍👧 Family')
  })
})

describe('group records', () => {
  it('rejects edited records and records from another group', () => {
    const { member, groupId } = setup()
    const record = fileBy(groupId, member)
    expect(verifyRecord(groupId, record.signed)?.id).toBe(record.id)
    const edited = { ...record.signed, p: record.signed.p.with(2, 'virus.exe') }
    expect(verifyRecord(groupId, edited)).toBeNull()
    expect(verifyRecord(setup().groupId, record.signed)).toBeNull()
    expect(verifyRecord(groupId, null)).toBeNull()
    expect(verifyRecord(groupId, { p: [], s: '' })).toBeNull()
  })

  it('rejects signed records with unsafe file names', () => {
    const { member, groupId } = setup()
    expect(verifyRecord(groupId, fileBy(groupId, member, { name: '../a' }).signed)).toBeNull()
  })

  it('lets only the owner name the group or change the link', () => {
    const { owner, member, groupId, state } = setup()
    const info = (keyPair: KeyPair, name: string, at: number) =>
      signRecord(groupId, { kind: 'info', signer: hex(keyPair.publicKey), name, at }, keyPair)
    expect(state.apply(info(member, 'Mine now', 5))).toBe('rejected')
    expect(state.apply(info(owner, 'Trip', 5))).toBe('added')
    expect(state.apply(info(owner, 'Older', 4))).toBe('known')
    expect(state.name).toBe('Trip')
    const epoch = signRecord(
      groupId,
      {
        kind: 'epoch',
        signer: hex(member.publicKey),
        epoch: 1,
        secretHash: hex(crypto.randomBytes(32)),
        members: [],
        removed: [hex(owner.publicKey)],
        at: 1
      },
      member
    )
    expect(state.apply(epoch)).toBe('rejected')
  })

  it('honours deletes by the sender or owner only, in any order', () => {
    const { owner, member, groupId } = setup()
    const stranger = crypto.keyPair()
    const file = fileBy(groupId, member)
    const deleteBy = (keyPair: KeyPair) =>
      signRecord(
        groupId,
        { kind: 'delete', signer: hex(keyPair.publicKey), fileId: file.id, at: 20 },
        keyPair
      )
    const visibleAfter = (records: Parameters<GroupState['apply']>[0][]) => {
      const state = new GroupState(groupId, hex(owner.publicKey))
      for (const record of records) state.apply(record)
      return state.files().length
    }
    expect(visibleAfter([file, deleteBy(stranger)])).toBe(1)
    expect(visibleAfter([deleteBy(stranger), file])).toBe(1)
    expect(visibleAfter([file, deleteBy(member)])).toBe(0)
    expect(visibleAfter([deleteBy(member), file])).toBe(0)
    expect(visibleAfter([deleteBy(owner), file])).toBe(0)
  })
  const memberBy = (groupId: string, keyPair: KeyPair, at = 1) =>
    signRecord(
      groupId,
      {
        kind: 'member',
        signer: hex(keyPair.publicKey),
        name: 'Someone',
        deviceType: 'phone',
        left: false,
        at
      },
      keyPair
    )

  it('limits members but always keeps room for the owner', () => {
    const { owner, groupId, state } = setup()
    for (let i = 0; i < MAX_GROUP_MEMBERS; i++) {
      expect(state.apply(memberBy(groupId, crypto.keyPair()))).toBe('added')
    }
    expect(state.apply(memberBy(groupId, crypto.keyPair()))).toBe('rejected')
    expect(state.apply(memberBy(groupId, owner))).toBe('added')
  })

  it('frees the space of deleted files and does not bring them back', () => {
    const { owner, groupId, state } = setup()
    const signer = hex(owner.publicKey)
    let last = fileBy(groupId, owner)
    for (let i = 0; i < 5_200; i++) {
      last = fileBy(groupId, owner)
      expect(state.apply(last)).toBe('added')
      const removal = { kind: 'delete' as const, signer, fileId: last.id, at: i }
      expect(state.apply(signRecord(groupId, removal, owner))).toBe('added')
    }
    expect(state.files()).toEqual([])
    expect(state.size).toBeLessThan(5_100)
    expect(state.apply(last)).toBe('known')
  })

  it('forgets members the owner left out of a new link', () => {
    const { owner, member, groupId, state } = setup()
    const fake = crypto.keyPair()
    for (const keyPair of [owner, member, fake]) state.apply(memberBy(groupId, keyPair))
    state.apply(fileBy(groupId, fake))
    const kept = fileBy(groupId, member)
    state.apply(kept)
    const epoch = {
      kind: 'epoch' as const,
      signer: hex(owner.publicKey),
      epoch: 1,
      secretHash: hex(crypto.randomBytes(32)),
      members: [hex(owner.publicKey), hex(member.publicKey)],
      removed: [],
      at: 50
    }
    state.apply(signRecord(groupId, epoch, owner))
    expect(state.dropOutsiders()).toHaveLength(1)
    expect(state.knows(hex(fake.publicKey))).toBe(false)
    expect(state.files().map(({ id }) => id)).toEqual([kept.id])
    expect(state.belongs(memberBy(groupId, fake))).toBe(false)
    expect(state.belongs(memberBy(groupId, fake, 51))).toBe(true)
  })
})
