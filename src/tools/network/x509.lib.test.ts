import { describe, it, expect } from 'vitest';
import { pemToDer, decodeCertificate, fingerprintSha256 } from './x509.lib';

// Generated with: openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -days 90
//   -subj "/C=ID/O=Contoh Toko/CN=contoh.co.id" -addext "subjectAltName=DNS:contoh.co.id,DNS:*.contoh.co.id,IP:203.0.113.7"
const EC = `-----BEGIN CERTIFICATE-----
MIIB+TCCAaCgAwIBAgIUThcuOnEZtF9YAN5NNK6MvmQDuUIwCgYIKoZIzj0EAwIw
OjELMAkGA1UEBhMCSUQxFDASBgNVBAoMC0NvbnRvaCBUb2tvMRUwEwYDVQQDDAxj
b250b2guY28uaWQwHhcNMjYxMjI1MDM1NjI1WhcNMjcwMzI1MDM1NjI1WjA6MQsw
CQYDVQQGEwJJRDEUMBIGA1UECgwLQ29udG9oIFRva28xFTATBgNVBAMMDGNvbnRv
aC5jby5pZDBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABPkqd5h+Cq8sSvi4sxQf
1vRZ43ZAImNRpw/tz+6lb7kt8aKwsm4D3xoa/qshKczWe3R5DET9A7YqornQOS7Z
6HqjgYMwgYAwHQYDVR0OBBYEFDxzjOZ8VsCENzpvmRpQA41zxw45MB8GA1UdIwQY
MBaAFDxzjOZ8VsCENzpvmRpQA41zxw45MA8GA1UdEwEB/wQFMAMBAf8wLQYDVR0R
BCYwJIIMY29udG9oLmNvLmlkgg4qLmNvbnRvaC5jby5pZIcEywBxBzAKBggqhkjO
PQQDAgNHADBEAiBVhTU80tzKj6LhPhiWvqovb08akaVVUi2aZCaKZGzlyQIgJVvz
Q80lE4PrNinooJ8E8SClje2zYqnihBw1M3hOzP0=
-----END CERTIFICATE-----`;
// openssl req -x509 -newkey rsa:2048 -days 10 -subj "/CN=old.example.org"
const RSA = `-----BEGIN CERTIFICATE-----
MIIDFTCCAf2gAwIBAgIUW9g8dl0vRAA+7kja7IEeuz9N7XQwDQYJKoZIhvcNAQEL
BQAwGjEYMBYGA1UEAwwPb2xkLmV4YW1wbGUub3JnMB4XDTI2MTIyNTAzNTYyNVoX
DTI3MDEwNDAzNTYyNVowGjEYMBYGA1UEAwwPb2xkLmV4YW1wbGUub3JnMIIBIjAN
BgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA6Xvxd4YFI5pKW/vOzb84FA+iFzXF
mTZ2pFqRfE1vdba+pSlgYIH7bqjVLz0XGgu6s6cz6QrwqViyrt2fe8m6Gk9QVqAE
TCx0NMDTTO57L3fFCWyG6Wm2o3OADWZjD7T+r7NQ5WTEyiHn+ZVD6jMFauzpCxL2
kE220IxZh/tKsJeTcGz+ALkb0whidPezerEqDgeIYD6U5BR31QihXzTW5h6GMZyE
omCScOcHOwnQpB3KKljSEzOp0rjZaGMXLETVeHGgYKGegtayiizw4L8H49F9iZsv
SVBXnTcxnVOLtBDLX86cA7LnBfvy2+StfATfWOdR9xUpiRciYD7Y0o9F4QIDAQAB
o1MwUTAdBgNVHQ4EFgQUQXV35pSh4oyuzy3ngUIML0v0oTowHwYDVR0jBBgwFoAU
QXV35pSh4oyuzy3ngUIML0v0oTowDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0B
AQsFAAOCAQEAU3XY2PRB2NXxzDF4Z8yiL5pTPhs/RBeJtGquYq4FcqGteEzYQ9dc
6MFUZZL2DXZHMAsPuZfDsyc6lTE42EMlmS5H4DIYHIpnJO06ntqSu17skJC+KGgs
JG3HlnE3wyXzHKmTKeOsOa0mWw9ZEnQ9fgI5eSk2lAZX7rKjmHC619hymZupj653
reKXBMLZugeDhRh64398dFoxyNJYEV1eFtkPs94V1+IGrpZ/f6O0itv/38ZuffZj
6OKYjDio0ecsUn3wPLspV486xj4/2/QEQ+pT19R1SNlnIL0kKmwBK/w0/VNQU8zR
LngFuPI9Nyw0rlffHci0ZL7zeHfQLV8kRA==
-----END CERTIFICATE-----`;

describe('pemToDer', () => {
  it('finds every certificate block in pasted text', () => {
    const ders = pemToDer('some text\n' + EC + '\n\n' + RSA + '\n');
    expect(ders).toHaveLength(2);
    expect(ders[0][0]).toBe(0x30);
  });
  it('accepts bare base64 and rejects junk', () => {
    const b64 = EC.split('\n').slice(1, -1).join('');
    expect(pemToDer(b64)).toHaveLength(1);
    expect(pemToDer('hello world')).toEqual([]);
    expect(pemToDer('-----BEGIN CERTIFICATE-----\n!!!\n-----END CERTIFICATE-----')).toEqual([]);
  });
});

describe('decodeCertificate', () => {
  it('reads an EC certificate with SANs', () => {
    const c = decodeCertificate(pemToDer(EC)[0]);
    expect(c.version).toBe(3);
    expect(c.serial).toBe('4e172e3a7119b45f5800de4d34ae8cbe6403b942');
    expect(c.subject).toBe('C=ID, O=Contoh Toko, CN=contoh.co.id');
    expect(c.subjectCN).toBe('contoh.co.id');
    expect(c.issuer).toBe('C=ID, O=Contoh Toko, CN=contoh.co.id');
    expect(c.notBefore).toBe('2026-12-25T03:56:25.000Z');
    expect(c.notAfter).toBe('2027-03-25T03:56:25.000Z');
    expect(c.dnsNames).toEqual(['contoh.co.id', '*.contoh.co.id']);
    expect(c.ipAddresses).toEqual(['203.0.113.7']);
    expect(c.publicKey).toBe('EC P-256');
    expect(c.signatureAlgorithm).toBe('ECDSA with SHA-256');
    expect(c.selfSigned).toBe(true);
    expect(c.isCA).toBe(true);
  });
  it('reads an RSA certificate without SANs', () => {
    const c = decodeCertificate(pemToDer(RSA)[0]);
    expect(c.serial).toBe('5bd83c765d2f44003eee48daec811ebb3f4ded74');
    expect(c.subjectCN).toBe('old.example.org');
    expect(c.notAfter).toBe('2027-01-04T03:56:25.000Z');
    expect(c.dnsNames).toEqual([]);
    expect(c.publicKey).toBe('RSA 2048');
    expect(c.signatureAlgorithm).toBe('RSA with SHA-256');
  });
  it('throws on bytes that are not a certificate', () => {
    expect(() => decodeCertificate(new Uint8Array([0x30, 0x03, 0x02, 0x01, 0x01]))).toThrow();
    expect(() => decodeCertificate(new Uint8Array([1, 2, 3]))).toThrow();
  });
});

describe('fingerprintSha256', () => {
  it('matches openssl', async () => {
    expect(await fingerprintSha256(pemToDer(EC)[0])).toBe('95:F9:FE:36:1A:D1:EB:7C:0D:BD:19:0A:92:AA:8F:06:7B:55:E2:31:CA:A9:B3:E8:2A:BE:E2:DB:2D:6D:A0:1A');
  });
});
