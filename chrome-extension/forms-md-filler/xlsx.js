/**
 * 엑셀(.xlsx) 질문 양식을 읽어서 구글 폼 입력용 데이터로 바꾼다.
 * 외부 라이브러리 없이 브라우저 내장 기능(DecompressionStream, DOMParser)만 쓴다.
 *
 * 읽는 시트
 *   [질문]     첫 줄이 머리글. 질문 | 유형 | 필수 | 보기1 | 보기2 | ...
 *   [기본정보]  "폼 제목" / "폼 설명" 줄의 오른쪽 칸 (없어도 됨)
 *
 * 결과: { title, description, questions: [{ title, type, options, required }], warnings: [문자열] }
 */
(function (root) {
  'use strict';

  var REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var decoder = new TextDecoder('utf-8');

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  /* ---------- zip 읽기 ---------- */
  function openZip(buffer) {
    var b = new Uint8Array(buffer);
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다. 엑셀에서 "Excel 통합 문서(.xlsx)"로 저장했는지 확인하세요.');
    var count = u16(b, eocd + 10);
    var p = u32(b, eocd + 16);
    var files = {};
    for (var n = 0; n < count; n++) {
      if (u32(b, p) !== 0x02014b50) throw new Error('엑셀 파일 구조를 읽지 못했습니다.');
      var nameLen = u16(b, p + 28), extraLen = u16(b, p + 30), commentLen = u16(b, p + 32);
      var name = decoder.decode(b.subarray(p + 46, p + 46 + nameLen));
      files[name] = { method: u16(b, p + 10), csize: u32(b, p + 20), offset: u32(b, p + 42) };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return { b: b, files: files };
  }

  async function readEntry(zip, name) {
    var f = zip.files[name];
    if (!f) return null;
    var o = f.offset;
    var start = o + 30 + u16(zip.b, o + 26) + u16(zip.b, o + 28);
    var data = zip.b.subarray(start, start + f.csize);
    if (f.method === 0) return decoder.decode(data);
    if (f.method === 8) {
      var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return decoder.decode(await new Response(stream).arrayBuffer());
    }
    throw new Error('지원하지 않는 압축 방식입니다.');
  }

  /* ---------- XML 도우미 ---------- */
  function parseXml(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('엑셀 파일 안의 XML을 읽지 못했습니다.');
    return doc;
  }
  function all(node, local) { return Array.prototype.slice.call(node.getElementsByTagNameNS('*', local)); }
  function textOf(node) {                                  // 한글 읽기용 표기(rPh)는 빼고 글자만 모은다
    return all(node, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; })
      .map(function (t) { return t.textContent; }).join('');
  }
  function colIndex(ref) {
    var letters = /^[A-Za-z]+/.exec(ref || '');
    if (!letters) return -1;
    var n = 0;
    letters[0].toUpperCase().split('').forEach(function (ch) { n = n * 26 + (ch.charCodeAt(0) - 64); });
    return n - 1;
  }

  function parseShared(xml) {
    return all(parseXml(xml), 'si').map(textOf);
  }

  function parseSheet(xml, shared) {
    var rows = [];
    all(parseXml(xml), 'row').forEach(function (row, rowPos) {
      var arr = [];
      all(row, 'c').forEach(function (c, pos) {
        var idx = colIndex(c.getAttribute('r'));
        if (idx < 0) idx = pos;
        var type = c.getAttribute('t');
        var v = Array.prototype.slice.call(c.children).filter(function (e) { return e.localName === 'v'; })[0];
        var val = '';
        if (type === 'inlineStr') val = textOf(c);
        else if (v) {
          val = v.textContent;
          if (type === 's') val = shared[parseInt(val, 10)] || '';
          else if (type === 'b') val = val === '1' ? 'TRUE' : 'FALSE';
        }
        arr[idx] = val;
      });
      var r = parseInt(row.getAttribute('r'), 10);
      rows[(r > 0 ? r : rowPos + 1) - 1] = arr;
    });
    for (var i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    return rows;
  }

  /* ---------- 값 해석 ---------- */
  function clean(s) { return String(s == null ? '' : s).replace(/ /g, ' ').trim(); }

  function mapType(s) {
    s = clean(s).toLowerCase().replace(/\s+/g, '');
    if (!s) return '';
    if (/객관식|단일|하나|라디오|radio|multiplechoice/.test(s)) return 'radio';
    if (/체크|복수|다중|checkbox/.test(s)) return 'checkbox';
    if (/장문|주관식|서술|자유|paragraph|text/.test(s)) return 'paragraph';
    return null;
  }
  function mapRequired(s) {
    s = clean(s).toLowerCase();
    if (!s) return null;
    if (/^(예|네|y|yes|o|true|필수|1|○|v)$/.test(s)) return true;
    if (/^(아니오|아니요|아니|n|no|x|false|선택|0|×)$/.test(s)) return false;
    return null;
  }

  function findSheet(sheets, names) {
    for (var i = 0; i < sheets.length; i++) {
      if (names.indexOf(clean(sheets[i].name)) > -1) return sheets[i];
    }
    return null;
  }

  /* ---------- 메인 ---------- */
  async function read(buffer) {
    var zip = openZip(buffer);
    var wbXml = await readEntry(zip, 'xl/workbook.xml');
    if (!wbXml) throw new Error('엑셀 통합 문서 정보를 찾지 못했습니다.');
    var relXml = await readEntry(zip, 'xl/_rels/workbook.xml.rels');
    var sstXml = await readEntry(zip, 'xl/sharedStrings.xml');
    var shared = sstXml ? parseShared(sstXml) : [];

    var targets = {};
    if (relXml) {
      all(parseXml(relXml), 'Relationship').forEach(function (r) {
        var t = r.getAttribute('Target') || '';
        targets[r.getAttribute('Id')] = t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t;
      });
    }
    var sheets = all(parseXml(wbXml), 'sheet').map(function (s) {
      return { name: s.getAttribute('name'), path: targets[s.getAttributeNS(REL_NS, 'id') || s.getAttribute('r:id')] };
    });
    if (!sheets.length) throw new Error('시트를 찾지 못했습니다.');

    async function load(sheet) { return sheet && sheet.path ? parseSheet(await readEntry(zip, sheet.path), shared) : []; }

    var qSheet = findSheet(sheets, ['질문', '질문목록', 'Questions']);
    var qRows = [];
    if (qSheet) qRows = await load(qSheet);
    else {                                                  // 이름을 바꿨다면 머리글에 "질문"이 있는 시트를 찾는다
      for (var s = 0; s < sheets.length && !qRows.length; s++) {
        var rows = await load(sheets[s]);
        var head = (rows[0] || []).map(clean);
        if (head.indexOf('질문') > -1) qRows = rows;
      }
    }
    if (!qRows.length) throw new Error('[질문] 시트를 찾지 못했습니다. 내려받은 양식을 그대로 쓰고 시트 이름을 바꾸지 마세요.');

    var spec = { title: '', description: '', questions: [], warnings: [] };

    var info = await load(findSheet(sheets, ['기본정보', 'Info']));
    info.forEach(function (r) {
      var key = clean(r[0]).replace(/\s+/g, '');
      if (key === '폼제목' || key === '제목') spec.title = clean(r[1]);
      if (key === '폼설명' || key === '설명') spec.description = clean(r[1]);
    });
    if (/^여기에 폼/.test(spec.title)) spec.title = '';
    if (/^여기에 폼/.test(spec.description)) spec.description = '';

    var head = qRows[0].map(clean);
    var qCol = head.indexOf('질문'), tCol = head.indexOf('유형'), rCol = head.indexOf('필수');
    var optCols = [];
    head.forEach(function (h, i) { if (/^보기/.test(h)) optCols.push(i); });
    if (qCol < 0) { qCol = 0; tCol = 1; rCol = 2; optCols = []; for (var k = 3; k < 40; k++) optCols.push(k); }

    for (var i = 1; i < qRows.length; i++) {
      var row = qRows[i];
      var title = clean(row[qCol]);
      var line = i + 1;
      if (!title) continue;

      var options = optCols.map(function (c) { return clean(row[c]); }).filter(Boolean);
      var type = tCol >= 0 ? mapType(row[tCol]) : '';
      if (type === null) {
        spec.warnings.push(line + '줄: 유형 "' + clean(row[tCol]) + '"을(를) 알 수 없어 보기 유무로 정했습니다.');
        type = '';
      }
      if (!type) type = options.length ? 'radio' : 'paragraph';

      if (type !== 'paragraph' && !options.length) {
        spec.warnings.push(line + '줄: 보기가 없어 장문형으로 바꿨습니다.');
        type = 'paragraph';
      }
      if (type === 'paragraph' && options.length) {
        spec.warnings.push(line + '줄: 장문형에는 보기를 쓸 수 없어 보기를 무시했습니다.');
        options = [];
      }

      var req = rCol >= 0 ? mapRequired(row[rCol]) : null;
      if (req === null) req = type !== 'paragraph';

      spec.questions.push({ title: title, type: type, options: options, required: req });
    }
    return spec;
  }

  root.XlsxSurveyReader = { read: read };
})(typeof window !== 'undefined' ? window : globalThis);
