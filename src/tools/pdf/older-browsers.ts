// pdf.js's compatible ("legacy") build brings along the newer JavaScript it needs, all but this
// method, which it uses to read fonts (missing before Chrome 114, Safari 17.4 and Node 21).
const buffers = ArrayBuffer.prototype as { transferToFixedLength?: (size?: number) => ArrayBuffer };
buffers.transferToFixedLength ??= function (this: ArrayBuffer, size = this.byteLength) {
  const out = new Uint8Array(size);
  out.set(new Uint8Array(this, 0, Math.min(size, this.byteLength)));
  return out.buffer;
};
export {};
