import { normalizeSelectedFiles, type BrowserFileLike, type SelectedFile } from '@bitdrop/domain'
import { bridgeApi } from '../api/bridgeApi'

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    const readBatch = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(all)
        else {
          all.push(...batch)
          readBatch()
        }
      }, reject)
    readBatch()
  })
}

function entryToFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

async function collectDroppedEntries(
  entry: FileSystemEntry,
  getPathForFile: (file: File) => string,
  out: BrowserFileLike[]
): Promise<void> {
  if (entry.isFile) {
    const file = await entryToFile(entry as FileSystemFileEntry)
    const path = getPathForFile(file)
    if (path) {
      out.push({
        name: file.name,
        path,
        size: file.size,
        relativePath: entry.fullPath.replace(/^\/+/, '')
      })
    }
  } else if (entry.isDirectory) {
    const entries = await readAllEntries((entry as FileSystemDirectoryEntry).createReader())
    for (const child of entries) await collectDroppedEntries(child, getPathForFile, out)
  }
}

export function collectDroppedFiles(transfer: DataTransfer): Promise<SelectedFile[]> {
  const entries = Array.from(transfer.items ?? [])
    .map((item) => (item.kind === 'file' ? item.webkitGetAsEntry() : null))
    .filter((entry): entry is FileSystemEntry => entry !== null)
  const dropped: Array<File | BrowserFileLike> =
    entries.length === 0 ? Array.from(transfer.files ?? []) : []
  return readDropped(entries, dropped)
}

async function readDropped(
  entries: FileSystemEntry[],
  dropped: Array<File | BrowserFileLike>
): Promise<SelectedFile[]> {
  for (const entry of entries) {
    await collectDroppedEntries(entry, bridgeApi.getPathForFile, dropped as BrowserFileLike[])
  }
  return normalizeSelectedFiles(dropped, bridgeApi.getPathForFile)
}
