/** The name of an object in an FBX file, with the class it is of, such as `Model`. */
export interface ObjectName {
  readonly kind: string
  readonly name: string
}

/** A value on an FBX node: a bigint is an id or a time, and a number is a double. */
export type FbxValue =
  | string
  | number
  | bigint
  | ObjectName
  | { readonly longs: readonly bigint[] }
  | { readonly floats: readonly number[] }

/** A node of an FBX file. */
export interface FbxNode {
  readonly name: string
  readonly values?: readonly FbxValue[]
  readonly children?: readonly FbxNode[]
}

// The version that Mixamo writes, whose offsets are 64 bits wide
const VERSION = 7700
const HEADER = 27
const RECORD = 25
const FOOTER = 160

const encoder = new TextEncoder()

function joined(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const made = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0))
  let at = 0
  for (const part of parts) {
    made.set(part, at)
    at += part.length
  }
  return made
}

function numbers(
  type: string,
  size: number,
  write: (view: DataView) => void,
): Uint8Array<ArrayBuffer> {
  const made = new Uint8Array(1 + size)
  made.set(encoder.encode(type))
  write(new DataView(made.buffer, 1))
  return made
}

function text(value: string): Uint8Array {
  const bytes = encoder.encode(value)
  const head = numbers('S', 4, (view) => {
    view.setUint32(0, bytes.length, true)
  })
  return joined([head, bytes])
}

function binaryValue(value: FbxValue): Uint8Array {
  if (typeof value === 'string') return text(value)
  if (typeof value === 'number')
    return numbers('D', 8, (view) => {
      view.setFloat64(0, value, true)
    })
  if (typeof value === 'bigint')
    return numbers('L', 8, (view) => {
      view.setBigInt64(0, value, true)
    })
  if ('kind' in value) return text(`${value.name}\0\u0001${value.kind}`)
  // An array starts with its length, whether it is compressed, and its compressed size
  if ('longs' in value)
    return numbers('l', 12 + value.longs.length * 8, (view) => {
      view.setUint32(0, value.longs.length, true)
      for (const [i, each] of value.longs.entries()) view.setBigInt64(12 + i * 8, each, true)
    })
  return numbers('f', 12 + value.floats.length * 4, (view) => {
    view.setUint32(0, value.floats.length, true)
    for (const [i, each] of value.floats.entries()) view.setFloat32(12 + i * 4, each, true)
  })
}

function binaryNode(
  { name, values = [], children = [] }: FbxNode,
  start: number,
): Uint8Array<ArrayBuffer> {
  const properties = joined(values.map((value) => binaryValue(value)))
  const parts = [new Uint8Array(RECORD), encoder.encode(name), properties]
  let end = start + RECORD + name.length + properties.length
  for (const child of children) {
    const made = binaryNode(child, end)
    parts.push(made)
    end += made.length
  }
  if (children.length > 0) parts.push(new Uint8Array(RECORD))
  const made = joined(parts)
  const record = new DataView(made.buffer)
  record.setBigUint64(0, BigInt(start + made.length), true)
  record.setBigUint64(8, BigInt(values.length), true)
  record.setBigUint64(16, BigInt(properties.length), true)
  record.setUint8(24, name.length)
  return made
}

/**
 * Writes a binary FBX file.
 * @param nodes - Its top nodes.
 * @returns The file's bytes.
 */
export function binaryFbx(nodes: readonly FbxNode[]): Uint8Array {
  const header = new Uint8Array(HEADER)
  header.set(encoder.encode('Kaydara FBX Binary  \0\u001A\0'))
  new DataView(header.buffer).setUint32(23, VERSION, true)
  const parts = [header]
  let end = HEADER
  for (const node of nodes) {
    const made = binaryNode(node, end)
    parts.push(made)
    end += made.length
  }
  return joined([...parts, new Uint8Array(RECORD + FOOTER)])
}

function asciiValue(value: FbxValue): string {
  if (typeof value === 'string') return `"${value}"`
  if (typeof value !== 'object') return String(value)
  return 'kind' in value ? `"${value.kind}::${value.name}"` : ''
}

function asciiNode({ name, values = [], children = [] }: FbxNode, indent: string): string {
  const [first] = values
  if (typeof first === 'object' && !('kind' in first)) {
    const items = 'longs' in first ? first.longs : first.floats
    const list = `${indent}\ta: ${items.join(',')}\n`
    return `${indent}${name}: *${items.length} {\n${list}${indent}}\n`
  }
  const line = `${indent}${name}: ${values.map((value) => asciiValue(value)).join(',')}`
  if (children.length === 0) return `${line}\n`
  const inner = children.map((child) => asciiNode(child, `${indent}\t`)).join('')
  return `${line} {\n${inner}${indent}}\n`
}

/**
 * Writes an FBX file as text.
 * @param nodes - Its top nodes.
 * @returns The file's bytes.
 */
export function asciiFbx(nodes: readonly FbxNode[]): Uint8Array {
  const version = { name: 'FBXVersion', values: [BigInt(VERSION)] }
  const all = [{ name: 'FBXHeaderExtension', children: [version] }, ...nodes]
  const body = all.map((node) => asciiNode(node, '')).join('')
  // The loader knows a text file by the comment that every exporter starts one with
  return encoder.encode(`; FBX 7.7.0 project file\n; ${'-'.repeat(52)}\n\n${body}`)
}
