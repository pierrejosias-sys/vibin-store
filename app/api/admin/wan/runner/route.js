import zlib from 'node:zlib'
import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { BUNDLE_FILES } from './bundle-files'

export const dynamic = 'force-dynamic'

// "Run it on your own computer" — downloads the Wan local-runner bundle
// (relay server + website source + README) as a zip. Admin-gated like
// every other /api/admin/wan/* route. The bundle contains no secrets:
// every key/password is an env var the runner invents themselves
// (see README.md inside the zip).

function zip(files) {
  const chunks = []
  const central = []
  let offset = 0
  // Fixed DOS date (2026-11-29) so the zip bytes are stable.
  const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (11 << 5) | 29
  for (const [name, b64] of Object.entries(files)) {
    const data = Buffer.from(b64, 'base64')
    const comp = zlib.deflateRawSync(data, { level: 9 })
    const crc = zlib.crc32(data)
    const nameBuf = Buffer.from(name, 'utf8')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed (deflate)
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(dosTime, 10)
    local.writeUInt16LE(dosDate, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comp.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    chunks.push(local, nameBuf, comp)
    const cen = Buffer.alloc(46)
    cen.writeUInt32LE(0x02014b50, 0)
    cen.writeUInt16LE(20, 4)
    cen.writeUInt16LE(20, 6)
    cen.writeUInt16LE(0x0800, 8)
    cen.writeUInt16LE(8, 10)
    cen.writeUInt16LE(dosTime, 12)
    cen.writeUInt16LE(dosDate, 14)
    cen.writeUInt32LE(crc, 16)
    cen.writeUInt32LE(comp.length, 20)
    cen.writeUInt32LE(data.length, 24)
    cen.writeUInt16LE(nameBuf.length, 28)
    cen.writeUInt32LE(offset, 42)
    central.push(cen, nameBuf)
    offset += local.length + nameBuf.length + comp.length
  }
  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  const count = Object.keys(files).length
  end.writeUInt16LE(count, 8)
  end.writeUInt16LE(count, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...chunks, centralBuf, end])
}

export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const body = zip(BUNDLE_FILES)
  return new Response(body, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': 'attachment; filename="wan-local-runner.zip"',
      'cache-control': 'private, no-store',
    },
  })
}
