export const MAX_BYTES = 64 * 1024 * 1024;
export const hex = (n, width = 2) => n.toString(16).toUpperCase().padStart(width, '0');
export const ascii = b => b >= 32 && b <= 126 ? String.fromCharCode(b) : '·';
export function parseHex(s) {
  const cleaned = s.trim().replace(/0x/gi, '').replace(/[\s,;_-]/g, '');
  if (!cleaned || !/^(?:[\da-fA-F]{2})+$/.test(cleaned)) throw Error('Enter complete hex bytes, e.g. DE AD BE EF.');
  return Uint8Array.from(cleaned.match(/../g), x => parseInt(x, 16));
}
export function parseOffset(s) {
  const str = s.trim();
  if (!/^(?:0x[\da-f]+|[\da-f]+h|\d+)$/i.test(str)) throw Error('Enter a decimal offset or 0x-prefixed hex offset.');
  const n = /h$/i.test(str) ? parseInt(str, 16) : Number(str);
  if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid offset.');
  return n;
}
export class BinaryBuffer {
  constructor(bytes = new Uint8Array()) { this.reset(bytes); }
  reset(bytes) {
    if (bytes.length > MAX_BYTES) throw Error('Maximum file size is 64 MiB.');
    this.bytes = Uint8Array.from(bytes); this.baseline = this.bytes.slice();
    this.undoStack = []; this.redoStack = []; this.revision = 0; this.savedRevision = 0; this.nextRevision = 1;
  }
  get length() { return this.bytes.length; }
  get dirty() { return this.revision !== this.savedRevision; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  changed(i) { return this.baseline[i] !== this.bytes[i]; }
  markSaved() { this.baseline = this.bytes.slice(); this.savedRevision = this.revision; }
  splice(offset, count, input = new Uint8Array()) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(count) || offset < 0 || count < 0 || offset + count > this.length) throw RangeError('Invalid byte range.');
    const added = Uint8Array.from(input), removed = this.bytes.slice(offset, offset + count);
    if (this.length - count + added.length > MAX_BYTES) throw Error('Maximum file size is 64 MiB.');
    if (removed.length === added.length && removed.every((b,i) => b === added[i])) return false;
    const cmd = {offset, removed, added, before: this.revision, after: this.nextRevision++};
    this.apply(offset, count, added);
    this.undoStack.push(cmd); this.redoStack.length = 0; this.revision = cmd.after;
    // Bound history by payload size and number of operations.
    let size = 0;
    for (let i = this.undoStack.length-1; i >= 0; i--) {
      const c = this.undoStack[i]; size += c.removed.length + c.added.length;
      if (i !== this.undoStack.length-1 && (size > 16*1024*1024 || this.undoStack.length-i > 1000)) { this.undoStack.splice(0,i+1); break; }
    }
    return true;
  }
  apply(offset, count, added) {
    if (count === added.length) { this.bytes.set(added, offset); return; }
    const next = new Uint8Array(this.length - count + added.length);
    next.set(this.bytes.subarray(0, offset));
    next.set(added, offset);
    next.set(this.bytes.subarray(offset + count), offset + added.length);
    this.bytes = next;
  }
  undo() {
    const c = this.undoStack.pop(); if (!c) return null;
    this.apply(c.offset, c.added.length, c.removed); this.revision = c.before; this.redoStack.push(c); return c.offset;
  }
  redo() {
    const c = this.redoStack.pop(); if (!c) return null;
    this.apply(c.offset, c.removed.length, c.added); this.revision = c.after; this.undoStack.push(c); return c.offset;
  }
  find(pattern, start = 0) {
    if (!pattern.length) return -1;
    for (let i = Math.max(0,start); i <= this.length-pattern.length; i++) {
      if (this.bytes[i] !== pattern[0]) continue;
      let j = 1; while (j < pattern.length && this.bytes[i+j] === pattern[j]) j++;
      if (j === pattern.length) return i;
    }
    return -1;
  }
}
export function inspect(bytes, offset, little = true) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const value = (size, method) => offset >= 0 && offset+size <= bytes.length ? dv[method](offset,little) : null;
  return {u8:value(1,'getUint8'), i8:value(1,'getInt8'), u16:value(2,'getUint16'), i16:value(2,'getInt16'), u32:value(4,'getUint32'), i32:value(4,'getInt32'), f32:value(4,'getFloat32'), f64:value(8,'getFloat64')};
}
export function sampleBytes() {
  const b = new Uint8Array(512);
  b.set(new TextEncoder().encode('CHRISBOT LABS\0CHRIS HEX v0.1.0\0A little binary playground.\r\n'));
  for (let i=0;i<256;i++) b[128+i] = i;
  new DataView(b.buffer).setFloat32(384, Math.PI, true);
  new DataView(b.buffer).setFloat64(392, Math.PI, true);
  b.set(new TextEncoder().encode('End of sample. Happy hacking!'), 448);
  return b;
}
