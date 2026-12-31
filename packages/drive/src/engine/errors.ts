export const SOURCE_CHANGED_REASON = 'The file was changed on the sending device'

export class IntegrityError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IntegrityError'
  }
}
