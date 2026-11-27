const zlib = require('zlib');
const path = require('path');

/**
 * Decode XML entities including numeric character references.
 */
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Escape XML special characters for writing .xlsx files.
 */
function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Convert Excel column letters (e.g. "A", "Z", "AA") to 0-based index.
 */
function colLettersToIndex(letters) {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Convert 0-based column index to Excel letters (0 -> "A", 26 -> "AA").
 */
function indexToColLetters(index) {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Convert Excel serial date number (1900 date system) to { y, m, d, H, M, S }.
 */
function excelSerialToParts(serial) {
  if (typeof serial !== 'number' || !Number.isFinite(serial)) return null;
  // Excel 1900 leap-year bug adjustment: serial >= 60 is shifted by 1 day
  const days = Math.floor(serial);
  const frac = serial - days;
  const adjustedDays = days > 59 ? days - 1 : days;
  // 1899-12-31 + adjustedDays in UTC
  const utcMs = Date.UTC(1899, 11, 31) + adjustedDays * 86400000;
  const dt = new Date(utcMs);
  const totalSeconds = Math.round(frac * 86400);
  const H = Math.floor(totalSeconds / 3600) % 24;
  const M = Math.floor((totalSeconds % 3600) / 60);
  const S = totalSeconds % 60;
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
    H,
    M,
    S,
  };
}

/**
 * Read entries from a ZIP buffer using the End of Central Directory (EOCD).
 * Supports compression methods 0 (Stored) and 8 (Deflate).
 */
function readZipEntries(buffer) {
  // Locate EOCD signature 0x06054b50 from end of buffer
  const minPos = Math.max(0, buffer.length - 65557);
  let eocdPos = -1;
  for (let i = buffer.length - 22; i >= minPos; i--) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) {
    throw new Error('无效的 .xlsx 文件（找不到 ZIP 目录结构）');
  }

  const totalEntries = buffer.readUInt16LE(eocdPos + 10);
  const cdOffset = buffer.readUInt32LE(eocdPos + 16);

  const entries = new Map();
  let pos = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > buffer.length) break;
    const sig = buffer.readUInt32LE(pos);
    if (sig !== 0x02014b50) break;

    const method = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);

    const name = buffer.slice(pos + 46, pos + 46 + nameLen).toString('utf8').replace(/^\/+/, '');
    pos += 46 + nameLen + extraLen + commentLen;

    // Read local file header to find exact data start
    if (localHeaderOffset + 30 > buffer.length) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compData = buffer.slice(dataStart, dataStart + compressedSize);

    let data;
    if (method === 0) {
      data = compData;
    } else if (method === 8) {
      data = zlib.inflateRawSync(compData);
    } else {
      continue;
    }
    entries.set(name, data);
  }

  return entries;
}

/**
 * Parse xl/sharedStrings.xml into an array of strings.
 */
function parseSharedStrings(xml) {
  const strings = [];
  if (!xml) return strings;
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let match;
  while ((match = siRegex.exec(xml)) !== null) {
    const inner = match[1];
    // Concatenate all <t ...>...</t> elements inside <si> (handles both plain and rich text runs)
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let text = '';
    let tMatch;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      text += decodeXmlEntities(tMatch[1]);
    }
    strings.push(text);
  }
  return strings;
}

/**
 * Parse xl/styles.xml to identify which cellXf indices represent dates.
 */
function parseDateStyleIndices(xml) {
  const dateStyleSet = new Set();
  if (!xml) return dateStyleSet;

  // Built-in Excel date/time numFmtIds
  const builtinDateIds = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
  const customDateIds = new Set();

  const numFmtRegex = /<numFmt\b([^>]*)\/?>/g;
  let m;
  while ((m = numFmtRegex.exec(xml)) !== null) {
    const attrs = m[1];
    const idMatch = attrs.match(/numFmtId="(\d+)"/);
    const codeMatch = attrs.match(/formatCode="([^"]*)"/);
    if (idMatch && codeMatch) {
      const id = Number(idMatch[1]);
      const code = decodeXmlEntities(codeMatch[1]).replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').toLowerCase();
      if (/[ymd]/.test(code) && !/^[#0.,%\s+-]+$/.test(code)) {
        customDateIds.add(id);
      }
    }
  }

  const cellXfsMatch = xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (cellXfsMatch) {
    const xfRegex = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/g;
    let xfIdx = 0;
    let xfMatch;
    while ((xfMatch = xfRegex.exec(cellXfsMatch[1])) !== null) {
      const idMatch = xfMatch[1].match(/numFmtId="(\d+)"/);
      if (idMatch) {
        const numFmtId = Number(idMatch[1]);
        if (builtinDateIds.has(numFmtId) || customDateIds.has(numFmtId)) {
          dateStyleSet.add(xfIdx);
        }
      }
      xfIdx++;
    }
  }

  return dateStyleSet;
}

/**
 * Parse a worksheet XML into a 2D array of values.
 */
function parseWorksheetXml(xml, sharedStrings, dateStyleSet) {
  const rows = [];
  const sheetDataMatch = xml.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/);
  if (!sheetDataMatch) return rows;

  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetDataMatch[1])) !== null) {
    const rowContent = rowMatch[1];
    const rowArr = [];
    let autoColIdx = 0;

    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] || '';

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : autoColIdx;
      autoColIdx = colIdx + 1;

      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';
      const styleMatch = attrs.match(/\bs="(\d+)"/);
      const styleIdx = styleMatch ? Number(styleMatch[1]) : -1;

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRegex.exec(body)) !== null) {
          value += decodeXmlEntities(tm[1]);
        }
      } else {
        const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = Number(rawV);
          value = Number.isInteger(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'str' || cellType === 'e') {
          value = rawV;
        } else if (cellType === 'b') {
          value = rawV === '1' ? 'TRUE' : 'FALSE';
        } else if (rawV !== '') {
          const num = Number(rawV);
          if (!Number.isNaN(num)) {
            if (dateStyleSet.has(styleIdx) && num > 20000 && num < 80000) {
              const p = excelSerialToParts(num);
              if (p) {
                const datePart = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
                value =
                  p.H || p.M || p.S
                    ? `${datePart} ${String(p.H).padStart(2, '0')}:${String(p.M).padStart(2, '0')}:${String(p.S).padStart(2, '0')}`
                    : datePart;
              } else {
                value = num;
              }
            } else {
              value = num;
            }
          } else {
            value = rawV;
          }
        }
      }

      while (rowArr.length < colIdx) rowArr.push('');
      rowArr[colIdx] = value;
    }

    rows.push(rowArr);
  }

  return rows;
}

/**
 * Parse .xlsx Buffer into [{ name, rows: 2D array }]
 */
function readXlsxSheets(buffer) {
  const entries = readZipEntries(buffer);
  const sharedStringsXml = entries.has('xl/sharedStrings.xml')
    ? entries.get('xl/sharedStrings.xml').toString('utf8')
    : '';
  const sharedStrings = parseSharedStrings(sharedStringsXml);

  const stylesXml = entries.has('xl/styles.xml') ? entries.get('xl/styles.xml').toString('utf8') : '';
  const dateStyleSet = parseDateStyleIndices(stylesXml);

  // Resolve sheet names & paths from workbook.xml + workbook.xml.rels
  const sheetTargets = [];
  const wbXml = entries.has('xl/workbook.xml') ? entries.get('xl/workbook.xml').toString('utf8') : '';
  const relsXml = entries.has('xl/_rels/workbook.xml.rels')
    ? entries.get('xl/_rels/workbook.xml.rels').toString('utf8')
    : '';

  const relMap = new Map();
  const relRegex = /<Relationship\b([^>]*)\/?>/g;
  let rm;
  while ((rm = relRegex.exec(relsXml)) !== null) {
    const idM = rm[1].match(/\bId="([^"]+)"/);
    const targetM = rm[1].match(/\bTarget="([^"]+)"/);
    if (idM && targetM) {
      let target = targetM[1].replace(/^\/+/, '');
      if (!target.startsWith('xl/')) target = 'xl/' + target;
      relMap.set(idM[1], target);
    }
  }

  const sheetRegex = /<sheet\b([^>]*)\/?>/g;
  let sm;
  while ((sm = sheetRegex.exec(wbXml)) !== null) {
    const nameM = sm[1].match(/\bname="([^"]+)"/);
    const ridM = sm[1].match(/\br:id="([^"]+)"/);
    if (nameM && ridM && relMap.has(ridM[1])) {
      sheetTargets.push({ name: decodeXmlEntities(nameM[1]), path: relMap.get(ridM[1]) });
    }
  }

  // Fallback: scan xl/worksheets/sheet*.xml if workbook.xml lookup yielded nothing
  if (sheetTargets.length === 0) {
    for (const key of entries.keys()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
        sheetTargets.push({ name: path.basename(key, '.xml'), path: key });
      }
    }
  }

  const sheets = [];
  for (const st of sheetTargets) {
    if (!entries.has(st.path)) continue;
    const xml = entries.get(st.path).toString('utf8');
    const rows = parseWorksheetXml(xml, sharedStrings, dateStyleSet);
    sheets.push({ name: st.name, rows });
  }
  return sheets;
}

/**
 * RFC 4180 compliant CSV parser (handles quotes, embedded commas, embedded newlines).
 */
function parseCsvText(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Decode text buffer as UTF-8, falling back to GB18030 if replacement chars appear.
 */
function decodeTextSmart(buffer) {
  let text = buffer.toString('utf8');
  if (text.includes('\uFFFD')) {
    try {
      text = new TextDecoder('gb18030').decode(buffer);
    } catch (_) {}
  }
  return text;
}

/**
 * Parse HTML-table disguised .xls exports (very common in enterprise systems).
 */
function parseHtmlTableSheets(htmlText) {
  const rows = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch;
  while ((trMatch = trRegex.exec(htmlText)) !== null) {
    const row = [];
    const cellRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let cMatch;
    while ((cMatch = cellRegex.exec(trMatch[1])) !== null) {
      const stripped = decodeXmlEntities(cMatch[1].replace(/<[^>]+>/g, '').trim());
      row.push(stripped);
    }
    if (row.length) rows.push(row);
  }
  return [{ name: 'Sheet1', rows }];
}

/**
 * Parse XML Spreadsheet 2003 (.xls XML) exports.
 */
function parseSpreadsheetMlSheets(xmlText) {
  const sheets = [];
  const wsRegex = /<Worksheet\b[^>]*ss:Name="([^"]*)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
  let wsMatch;
  while ((wsMatch = wsRegex.exec(xmlText)) !== null) {
    const sheetName = decodeXmlEntities(wsMatch[1]) || 'Sheet1';
    const rows = [];
    const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
    let rMatch;
    while ((rMatch = rowRegex.exec(wsMatch[2])) !== null) {
      const row = [];
      let colIdx = 0;
      const cellRegex = /<Cell\b([^>]*)>([\s\S]*?)<\/Cell>/gi;
      let cMatch;
      while ((cMatch = cellRegex.exec(rMatch[1])) !== null) {
        const idxM = cMatch[1].match(/ss:Index="(\d+)"/);
        if (idxM) colIdx = Number(idxM[1]) - 1;
        const dataM = cMatch[2].match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
        const val = dataM ? decodeXmlEntities(dataM[1]) : '';
        while (row.length < colIdx) row.push('');
        row[colIdx] = val;
        colIdx++;
      }
      rows.push(row);
    }
    sheets.push({ name: sheetName, rows });
  }
  return sheets;
}

/**
 * Main entry: read any supported spreadsheet buffer into [{ name, rows: 2D array }].
 */
function readSpreadsheetSheets(buffer, filename) {
  const ext = path.extname(filename || '').toLowerCase();

  // Check ZIP magic bytes ("PK\x03\x04") => .xlsx
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    return readXlsxSheets(buffer);
  }

  // Check OLE2 binary .xls magic bytes (D0 CF 11 E0)
  if (buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) {
    throw new Error(
      `文件「${filename}」是旧版二进制 Excel 97-2003 (.xls) 格式，请用 Excel/WPS 打开后「另存为 .xlsx 或 .csv」再上传！`
    );
  }

  const text = decodeTextSmart(buffer);
  const head = text.slice(0, 1000).toLowerCase();

  if (head.includes('<workbook') && head.includes('schemas-microsoft-com:office:spreadsheet')) {
    return parseSpreadsheetMlSheets(text);
  }
  if (head.includes('<table') || (ext === '.xls' && head.includes('<tr'))) {
    return parseHtmlTableSheets(text);
  }
  if (ext === '.csv' || ext === '.txt' || text.includes(',')) {
    return [{ name: 'CSV', rows: parseCsvText(text) }];
  }

  throw new Error(`无法识别文件「${filename}」的表格格式，请确认它是有效的 .xlsx 或 .csv 文件。`);
}

// =========================================================================
// Minimal Pure-Node .xlsx Writer (used for generating sample .xlsx files)
// =========================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compBuf = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // Deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

/**
 * Create a valid .xlsx Buffer from a 2D array of rows.
 */
function createXlsxBuffer(rows, sheetName = 'Sheet1') {
  const rowXmls = rows.map((r, rIdx) => {
    const cellsXml = r
      .map((val, cIdx) => {
        if (val === null || val === undefined || val === '') return '';
        const ref = `${indexToColLetters(cIdx)}${rIdx + 1}`;
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`;
      })
      .join('');
    return `<row r="${rIdx + 1}">${cellsXml}</row>`;
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXmls.join('')}</sheetData>
</worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRelsXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}

module.exports = {
  readSpreadsheetSheets,
  parseCsvText,
  createXlsxBuffer,
  excelSerialToParts,
};
