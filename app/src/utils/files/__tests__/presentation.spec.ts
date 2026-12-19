import { describe, expect, it } from 'vitest'
import { getFileExtension, getFileIcon, truncateFileName } from '../presentation'

describe('file attachment presentation', () => {
  it.each([
    ['', ''],
    ['README', ''],
    ['notes.', ''],
    ['snapshot.final.PDF', 'pdf']
  ])('extracts the last extension from "%s"', (name, extension) => {
    expect(getFileExtension(name)).toBe(extension)
  })

  it.each([
    ['sheet.XLSX', 'heroicons:table-cells'],
    ['attachment.unknown', 'heroicons:paper-clip'],
    ['README', 'heroicons:paper-clip']
  ])('selects an icon for "%s"', (name, icon) => {
    expect(getFileIcon(name)).toBe(icon)
  })

  it.each([
    ['', 8, ''],
    ['book.PDF', 8, 'book.PDF'],
    ['abcdefghijk', 8, 'abcde...'],
    ['financial-report.PDF', 12, 'finan...pdf'],
    ['image.jpeg', 7, '...jpeg']
  ])('fits "%s" into the selected display width', (name, width, expected) => {
    expect(truncateFileName(name, width)).toBe(expected)
  })

  it('uses the default display limit when no width is supplied', () => {
    expect(truncateFileName('financial-report.PDF')).toBe('financia...pdf')
  })
})
