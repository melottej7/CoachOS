import { crc32, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeText, fileKind, htmlText, officeText, rtfText, zipEntries } from './file-text';

/** Petit zip de test (répertoire central compris), compressé ou non. */
function zip(files: Record<string, string>, stored = false): Uint8Array {
  const local: Buffer[] = [], central: Buffer[] = [];
  let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), data = stored ? raw : deflateRawSync(raw), n = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(stored ? 0 : 8, 8); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, n, data); central.push(c, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, dir, end]));
}
const bytes = (t: string) => new TextEncoder().encode(t);

describe('texte des fichiers déposés à l’import (D-232)', () => {
  it('type lu dans les octets', () => {
    expect(fileKind(bytes('%PDF-1.7'))).toBe('pdf');
    expect(fileKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(fileKind(bytes('\0\0\0 ftypheic'))).toBe('image'); // photo d’iPhone
    expect(fileKind(bytes('\0\0\0 ftypisom'))).toBe('media');
    expect(fileKind(zip({ a: 'x' }))).toBe('zip');
    expect(fileKind(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe('old-office');
    expect(fileKind(bytes('{\\rtf1 x}'))).toBe('rtf');
    expect(fileKind(bytes('<!doctype html><p>S1</p>'))).toBe('html');
    expect(fileKind(bytes('S1\nFooting 45 min'))).toBe('text');
    expect(fileKind(new Uint8Array([1, 2, 0, 4, 0]))).toBe('unknown');
    expect(decodeText(new Uint8Array([0x52, 0xe9, 0x63, 0x75, 0x70]))).toBe('Récup');
  });

  it('Word : paragraphes et tableaux', async () => {
    const doc = '<w:document><w:body><w:p><w:r><w:t>S1 · Reprise</w:t></w:r></w:p><w:p><w:r><w:t>Footing </w:t></w:r><w:r><w:t>45&apos; &amp; gammes</w:t></w:r></w:p>'
      + '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Lundi</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc><w:tc><w:p><w:r><w:t>Repos</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
    expect(await officeText(zipEntries(zip({ 'word/document.xml': doc })))).toBe("S1 · Reprise\nFooting 45' & gammes\nLundi\t\tRepos");
    expect(await officeText(zipEntries(zip({ 'word/document.xml': doc }, true)))).toContain('Reprise');
  });

  it('Excel : textes partagés, cases vides, dates, plusieurs feuilles dans l’ordre', async () => {
    const x = await officeText(zipEntries(zip({
      'xl/workbook.xml': '<workbook/>',
      'xl/sharedStrings.xml': '<sst><si><t>Jour</t></si><si><r><t>Foo</t></r><r><t>ting</t></r></si></sst>',
      'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>S2</t></is></c></row></sheetData></worksheet>',
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row><c r="A2" s="1"><v>46357</v></c><c r="C2"><v>45</v></c></row></sheetData></worksheet>',
    })));
    expect(x).toBe('Jour\t\tFooting\n01/12/2026\t\t45\n\nS2');
  });

  it('PowerPoint, OpenDocument, page web et RTF', async () => {
    expect(await officeText(zipEntries(zip({ 'ppt/presentation.xml': '', 'ppt/slides/slide1.xml': '<p><a:p><a:r><a:t>S1</a:t></a:r></a:p><a:p><a:r><a:t>Footing</a:t></a:r></a:p></p>' })))).toBe('S1\nFooting');
    expect(await officeText(zipEntries(zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '<o><text:p>S1</text:p><text:p>Footing<text:tab/>45\'</text:p></o>' })))).toBe("S1\nFooting\t45'");
    expect(htmlText('<html><head><title>x</title></head><body><P>S1&nbsp;</P><script>alert(1)</script><ul><li>Footing 45&#39;<br>facile</li></ul></body></html>')).toBe("S1\nFooting 45'\nfacile");
    expect(rtfText("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 S1\\par R\\'e9cup 2\\par}")).toBe('S1\nRécup 2');
  });

  it('un zip sans document Office n’en est pas un ; un zip abîmé est refusé', async () => {
    expect(await officeText(zipEntries(zip({ 'capture.txt': 'S1' })))).toBeNull();
    expect(() => zipEntries(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toThrow();
  });
});
