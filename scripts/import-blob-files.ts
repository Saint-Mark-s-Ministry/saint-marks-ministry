/**
 * Copies every uploaded file from Vercel Blob into FILE_STORAGE_DIR and points
 * the database in SP_DATABASE_URL at the copies. Only reads from Vercel. Safe to
 * rerun: a row changes only after its file is saved, and moved rows are skipped.
 *
 *   bun scripts/import-blob-files.ts            # count only
 *   bun scripts/import-blob-files.ts --apply
 */
import { Prisma, PrismaClient } from '@prisma/client'
import { importFile } from '../lib/file-storage'

const COLUMNS = [
  ['User', 'profileImageUrl'], ['StudentEnrollment', 'approvalFormUrl'], ['StudentSlip', 'imageUrl'],
  ['SundaySchoolRotationForm', 'fileUrl'], ['SundaySchoolChild', 'photoUrl'],
  ['RegistrationSubmission', 'approvalFormUrl'], ['RegistrationSubmission', 'profileImageUrl'],
] as const

async function main() {
  const apply = process.argv.includes('--apply')
  if (!process.env.FILE_STORAGE_DIR) throw new Error('Set FILE_STORAGE_DIR')
  const prisma = new PrismaClient()
  let failed = 0
  for (const [table, column] of COLUMNS) {
    const [from, field] = [Prisma.raw(`"${table}"`), Prisma.raw(`"${column}"`)]
    const rows = await prisma.$queryRaw<{ url: string }[]>`SELECT DISTINCT ${field} AS url FROM ${from} WHERE ${field} LIKE 'http%'`
    let moved = 0
    for (const { url } of apply ? rows : []) {
      try {
        const local = await importFile(url)
        await prisma.$executeRaw`UPDATE ${from} SET ${field} = ${local} WHERE ${field} = ${url}`
        moved++
      } catch (error) {
        failed++ // Links open private files, so never print them.
        console.error(`${table}.${column}: one file failed:`, error instanceof Error ? error.message : 'unknown error')
      }
    }
    console.log(`${table}.${column}: ${rows.length} on Vercel, ${moved} moved`)
  }
  await prisma.$disconnect()
  if (failed) process.exitCode = 1
}

void main()
