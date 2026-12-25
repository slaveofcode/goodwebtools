// A small X.509 certificate reader (DER/ASN.1) for the SSL checker's "paste a PEM" mode.
// It reads only the fields the page shows; it does not verify signatures or chains.

export interface CertInfo {
  version: number;
  serial: string;
  subject: string;
  subjectCN: string | null;
  issuer: string;
  issuerCN: string | null;
  notBefore: string;
  notAfter: string;
  dnsNames: string[];
  ipAddresses: string[];
  publicKey: string;
  signatureAlgorithm: string;
  selfSigned: boolean;
  isCA: boolean;
}

/** Every certificate in pasted text (PEM blocks, or one bare base64 blob), as DER bytes. */
export function pemToDer(text: string): Uint8Array[] {
  const blocks = [...text.matchAll(/-----BEGIN (?:X509 |TRUSTED )?CERTIFICATE-----([\s\S]*?)-----END (?:X509 |TRUSTED )?CERTIFICATE-----/g)].map(m => m[1]);
  if (!blocks.length && /^[A-Za-z0-9+/=\s]{40,}$/.test(text.trim())) blocks.push(text);
  const out: Uint8Array[] = [];
  for (const b of blocks) {
    const clean = b.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) continue;
    try {
      const bin = atob(clean);
      const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      if (bytes[0] === 0x30) out.push(bytes);
    } catch { /* not base64 */ }
  }
  return out;
}

interface Node { tag: number; start: number; end: number; bytes: Uint8Array }

function read(bytes: Uint8Array, at: number): Node {
  if (at + 2 > bytes.length) throw new Error('truncated');
  const tag = bytes[at];
  let len = bytes[at + 1];
  let start = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || start + n > bytes.length) throw new Error('bad length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + bytes[start + i];
    start += n;
  }
  if (start + len > bytes.length) throw new Error('truncated');
  return { tag, start, end: start + len, bytes };
}

function children(n: Node): Node[] {
  const out: Node[] = [];
  for (let at = n.start; at < n.end;) { const c = read(n.bytes, at); out.push(c); at = c.end; }
  return out;
}

const content = (n: Node) => n.bytes.subarray(n.start, n.end);
const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

function oid(n: Node): string {
  const b = content(n);
  const parts = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) { parts.push(v); v = 0; }
  }
  return parts.join('.');
}

function str(n: Node): string {
  const b = content(n);
  if (n.tag === 0x1e) { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]); return s; }
  if (n.tag === 0x14) return Array.from(b, x => String.fromCharCode(x)).join('');
  return new TextDecoder().decode(b);
}

function time(n: Node): string {
  const s = str(n);
  const m = n.tag === 0x17 ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/.exec(s) : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:\.\d+)?Z$/.exec(s);
  if (!m) throw new Error('bad time');
  let y = Number(m[1]);
  if (n.tag === 0x17) y += y < 50 ? 2000 : 1900;
  return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0))).toISOString();
}

const ATTR: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU',
  '2.5.4.5': 'serialNumber', '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC',
};

function name(n: Node): { text: string; cn: string | null } {
  const parts: string[] = [];
  let cn: string | null = null;
  for (const set of children(n)) {
    for (const atv of children(set)) {
      const [o, v] = children(atv);
      const key = ATTR[oid(o)] ?? oid(o);
      const value = str(v);
      if (key === 'CN') cn = value;
      parts.push(`${key}=${value}`);
    }
  }
  return { text: parts.join(', '), cn };
}

const SIG: Record<string, string> = {
  '1.2.840.113549.1.1.5': 'RSA with SHA-1', '1.2.840.113549.1.1.11': 'RSA with SHA-256', '1.2.840.113549.1.1.12': 'RSA with SHA-384',
  '1.2.840.113549.1.1.13': 'RSA with SHA-512', '1.2.840.113549.1.1.10': 'RSA-PSS', '1.2.840.10045.4.3.2': 'ECDSA with SHA-256',
  '1.2.840.10045.4.3.3': 'ECDSA with SHA-384', '1.2.840.10045.4.3.4': 'ECDSA with SHA-512', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448',
};
const CURVES: Record<string, string> = { '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521' };

function publicKey(spki: Node): string {
  const [alg, bits] = children(spki);
  const [algOid, params] = children(alg);
  const id = oid(algOid);
  if (id === '1.2.840.113549.1.1.1') {
    try {
      const key = read(bits.bytes, bits.start + 1); // skip the BIT STRING's unused-bits byte
      const mod = content(children(key)[0]);
      let i = 0;
      while (i < mod.length && mod[i] === 0) i++;
      const bitLen = (mod.length - i - 1) * 8 + (32 - Math.clz32(mod[i]));
      return `RSA ${bitLen}`;
    } catch { return 'RSA'; }
  }
  if (id === '1.2.840.10045.2.1') return `EC ${(params && params.tag === 0x06 && CURVES[oid(params)]) || ''}`.trim();
  if (id === '1.3.101.112') return 'Ed25519';
  if (id === '1.3.101.113') return 'Ed448';
  return id;
}

function ipText(b: Uint8Array): string {
  if (b.length === 4) return Array.from(b).join('.');
  if (b.length === 16) {
    const g: string[] = [];
    for (let i = 0; i < 16; i += 2) g.push(((b[i] << 8) | b[i + 1]).toString(16));
    return g.join(':').replace(/(^|:)0(:0)+(:|$)/, '::');
  }
  return hex(b);
}

export function decodeCertificate(der: Uint8Array): CertInfo {
  const cert = read(der, 0);
  if (cert.tag !== 0x30) throw new Error('not a certificate');
  const [tbs, sigAlg] = children(cert);
  if (!tbs || tbs.tag !== 0x30 || !sigAlg) throw new Error('not a certificate');
  const f = children(tbs);
  let i = 0;
  let version = 1;
  if (f[0]?.tag === 0xa0) { version = content(children(f[0])[0])[0] + 1; i++; }
  const serialNode = f[i++];
  i++; // inner signature algorithm
  const issuer = name(f[i++]);
  const validity = children(f[i++]);
  const subject = name(f[i++]);
  const spki = f[i++];
  if (!serialNode || serialNode.tag !== 0x02 || validity.length !== 2 || !spki) throw new Error('not a certificate');

  const dnsNames: string[] = [];
  const ipAddresses: string[] = [];
  let isCA = false;
  const exts = f.slice(i).find(n => n.tag === 0xa3);
  if (exts) {
    for (const ext of children(children(exts)[0])) {
      const parts = children(ext);
      const id = oid(parts[0]);
      const value = parts[parts.length - 1];
      const inner = read(value.bytes, value.start);
      if (id === '2.5.29.17') {
        for (const gn of children(inner)) {
          if (gn.tag === 0x82) dnsNames.push(str(gn));
          else if (gn.tag === 0x87) ipAddresses.push(ipText(content(gn)));
        }
      } else if (id === '2.5.29.19') {
        const bc = children(inner);
        isCA = bc[0]?.tag === 0x01 && content(bc[0])[0] !== 0;
      }
    }
  }

  let serial = hex(content(serialNode));
  while (serial.startsWith('00') && serial.length > 2) serial = serial.slice(2);
  const sigOid = oid(children(sigAlg)[0]);
  return {
    version,
    serial,
    subject: subject.text,
    subjectCN: subject.cn,
    issuer: issuer.text,
    issuerCN: issuer.cn,
    notBefore: time(validity[0]),
    notAfter: time(validity[1]),
    dnsNames,
    ipAddresses,
    publicKey: publicKey(spki),
    signatureAlgorithm: SIG[sigOid] ?? sigOid,
    selfSigned: issuer.text === subject.text,
    isCA,
  };
}

export async function fingerprintSha256(der: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(der)));
  return Array.from(digest, b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
}
