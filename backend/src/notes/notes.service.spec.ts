import { NotesService } from './notes.service'

// Minimal mocked prisma client
const mockPrisma: any = {
  note: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
}

describe('NotesService (iv behavior)', () => {
  let service: NotesService

  beforeEach(() => {
    jest.resetAllMocks()
    service = new NotesService(mockPrisma)
  })

  it('stores ivTitle/ivContent from CreateNoteDto when provided', async () => {
    const dto = {
      encryptedContent: 'c1',
      encryptedTitle: 't1',
      iv: 'legacy',
      ivTitle: 'title-iv',
      ivContent: 'content-iv',
    }

    mockPrisma.note.create.mockResolvedValue({ id: '1', ...dto })

    const note = await service.create('user-1', dto as any)

    expect(mockPrisma.note.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ivTitle: 'title-iv', ivContent: 'content-iv' }),
    })

    expect(note.id).toBe('1')
  })

  it('falls back to legacy iv when per-field IVs are not provided', async () => {
    const dto = {
      encryptedContent: 'c2',
      encryptedTitle: 't2',
      iv: 'legacy-iv',
    }

    mockPrisma.note.create.mockResolvedValue({ id: '2', ...dto })

    const note = await service.create('user-1', dto as any)

    expect(mockPrisma.note.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ivTitle: 'legacy-iv', ivContent: 'legacy-iv' }),
    })

    expect(note.id).toBe('2')
  })

  it('updates per-field ivs when provided in update', async () => {
    const dto = {
      encryptedContent: 'c3',
      encryptedTitle: 't3',
      ivTitle: 'new-title-iv',
      ivContent: 'new-content-iv',
    }

    mockPrisma.note.findUnique.mockResolvedValue({ id: '3', ownerId: 'user-1', sharedWith: [] })
    mockPrisma.note.update.mockResolvedValue({ id: '3', ...dto })

    const updated = await service.update('3', 'user-1', dto as any)

    expect(mockPrisma.note.update).toHaveBeenCalledWith({
      where: { id: '3' },
      data: expect.objectContaining({ ivTitle: 'new-title-iv', ivContent: 'new-content-iv' }),
    })

    expect(updated.id).toBe('3')
  })
})