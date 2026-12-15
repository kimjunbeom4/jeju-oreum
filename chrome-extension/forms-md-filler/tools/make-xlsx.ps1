# 엑셀 양식(.xlsx)을 만드는 스크립트. 확장 프로그램에 들어 있는 template/*.xlsx 를 다시 만들 때 쓴다.
#
# Windows PowerShell 5.1 은 BOM 없는 UTF-8 스크립트의 한글을 깨뜨리므로, 아래처럼 파일을 UTF-8 로 읽어서 실행한다.
#   $root = 'C:\...\chrome-extension\forms-md-filler'
#   $md   = 'C:\...\docs\설문지.md'          # 예시 파일(실제 설문)을 만들 때 쓰는 마크다운
#   $shared = $false                         # $true 면 엑셀이 저장한 것처럼 sharedStrings 방식으로 만든다(읽기 시험용)
#   Invoke-Expression ([IO.File]::ReadAllText("$root\tools\make-xlsx.ps1", [Text.Encoding]::UTF8))
#
# 만드는 것: $root\template\question-template.xlsx (빈 양식), $root\template\sample-jeju-survey.xlsx (예시)

Add-Type -AssemblyName System.IO.Compression

$script:useShared = [bool]$shared
$script:sharedList = New-Object System.Collections.Generic.List[string]
$NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
$MAX_OPT = 12

function Esc([string]$s) { [System.Security.SecurityElement]::Escape($s) }

function ColName([int]$i) {
  $s = ''
  while ($i -gt 0) { $m = ($i - 1) % 26; $s = "$([char](65 + $m))$s"; $i = [math]::Floor(($i - 1) / 26) }
  $s
}

function Cell([string]$ref, [string]$text, [int]$style) {
  $st = if ($style) { " s=`"$style`"" } else { '' }
  if ([string]::IsNullOrEmpty($text)) { return "<c r=`"$ref`"$st/>" }
  if ($script:useShared) {
    $idx = $script:sharedList.IndexOf($text)
    if ($idx -lt 0) { $script:sharedList.Add($text); $idx = $script:sharedList.Count - 1 }
    return "<c r=`"$ref`"$st t=`"s`"><v>$idx</v></c>"
  }
  "<c r=`"$ref`"$st t=`"inlineStr`"><is><t xml:space=`"preserve`">$(Esc $text)</t></is></c>"
}

function Row([int]$n, [string[]]$values, [int]$style) {
  $cells = ''
  for ($i = 0; $i -lt $values.Count; $i++) { $cells += Cell "$(ColName ($i + 1))$n" $values[$i] $style }
  "<row r=`"$n`">$cells</row>"
}

function Cols($widths) {
  $x = '<cols>'
  for ($i = 0; $i -lt $widths.Count; $i++) { $x += "<col min=`"$($i + 1)`" max=`"$($i + 1)`" width=`"$($widths[$i])`" customWidth=`"1`"/>" }
  $x + '</cols>'
}

function Sheet([string]$rows, $widths, [bool]$selected, [bool]$freeze, [string]$validations) {
  $sel = if ($selected) { ' tabSelected="1"' } else { '' }
  $pane = if ($freeze) { '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' } else { '' }
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  "<worksheet xmlns=`"$NS`"><sheetViews><sheetView workbookViewId=`"0`"$sel>$pane</sheetView></sheetViews>" +
  '<sheetFormatPr defaultRowHeight="18"/>' + (Cols $widths) + "<sheetData>$rows</sheetData>" + $validations +
  '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>'
}

function Validations() {
  '<dataValidations count="2">' +
  '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="유형" error="목록에서 고르세요." promptTitle="유형" prompt="목록에서 고르세요." sqref="B2:B300"><formula1>"객관식,체크박스,장문형"</formula1></dataValidation>' +
  '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="필수" error="예 또는 아니오를 고르세요." sqref="C2:C300"><formula1>"예,아니오"</formula1></dataValidation>' +
  '</dataValidations>'
}

$STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  "<styleSheet xmlns=`"$NS`">" +
  '<fonts count="3"><font><sz val="11"/><name val="Malgun Gothic"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font>' +
  '<font><b/><sz val="14"/><name val="Malgun Gothic"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF673AB7"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

function New-Xlsx([string]$path, [string]$formTitle, [string]$formDesc, $questions) {
  $script:sharedList.Clear()

  # 1) 작성방법
  $guide = @(
    '구글 폼 질문 양식 - 작성 방법',
    '',
    '1. [기본정보] 시트에 폼 제목과 설명을 적습니다.',
    '2. [질문] 시트에 질문을 한 줄에 하나씩 적습니다. 처음 들어 있는 예시 줄은 지우거나 덮어쓰세요.',
    '3. 유형은 칸을 눌러 목록에서 고릅니다. 객관식 = 하나만 고르기, 체크박스 = 여러 개 고르기, 장문형 = 글로 쓰기.',
    '4. 필수는 예 / 아니오 중에서 고릅니다. 비워 두면 객관식·체크박스는 "예", 장문형은 "아니오"로 처리합니다.',
    '5. 보기는 보기1, 보기2, ... 칸에 하나씩 적습니다. 장문형은 보기를 비워 둡니다. 보기는 최대 12개까지입니다.',
    '6. 질문 칸이 빈 줄은 건너뜁니다. 위에서부터 차례대로 폼에 들어갑니다.',
    '7. 다 적었으면 .xlsx 로 저장하고, 확장 프로그램 팝업에서 이 파일을 올립니다.',
    '',
    '※ "최대 2개 선택" 같은 개수 제한은 자동으로 걸리지 않습니다. 질문 문장에 적어 두고, 폼에서 직접 응답 검증을 설정하세요.'
  )
  $r1 = ''
  for ($i = 0; $i -lt $guide.Count; $i++) {
    $stl = if ($i -eq 0) { 3 } else { 2 }
    $r1 += Row ($i + 1) @($guide[$i]) $stl
  }

  # 2) 기본정보
  $r2 = (Row 1 @('항목', '내용') 1) + (Row 2 @('폼 제목', $formTitle) 2) + (Row 3 @('폼 설명', $formDesc) 2)

  # 3) 질문
  $head = @('질문', '유형', '필수') + (1..$MAX_OPT | ForEach-Object { "보기$_" })
  $r3 = Row 1 $head 1
  $n = 2
  foreach ($q in $questions) {
    $vals = @($q.title, $q.type, $q.required) + @($q.options)
    $r3 += Row $n $vals 2
    $n++
  }

  $w3 = @(60, 12, 8) + (1..$MAX_OPT | ForEach-Object { 28 })
  $files = [ordered]@{
    '[Content_Types].xml' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      $(if ($script:useShared) { '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' } else { '' }) + '</Types>'
    '_rels/.rels' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    'xl/workbook.xml' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + "<workbook xmlns=`"$NS`" xmlns:r=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships`"><bookViews><workbookView activeTab=`"2`"/></bookViews><sheets><sheet name=`"작성방법`" sheetId=`"1`" r:id=`"rId1`"/><sheet name=`"기본정보`" sheetId=`"2`" r:id=`"rId2`"/><sheet name=`"질문`" sheetId=`"3`" r:id=`"rId3`"/></sheets></workbook>"
    'xl/_rels/workbook.xml.rels' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      $(if ($script:useShared) { '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' } else { '' }) + '</Relationships>'
    'xl/styles.xml' = $STYLES
    'xl/worksheets/sheet1.xml' = Sheet $r1 @(120) $false $false ''
    'xl/worksheets/sheet2.xml' = Sheet $r2 @(14, 90) $false $false ''
    'xl/worksheets/sheet3.xml' = Sheet $r3 $w3 $true $true (Validations)
  }
  if ($script:useShared) {
    $si = ($script:sharedList | ForEach-Object { "<si><t xml:space=`"preserve`">$(Esc $_)</t></si>" }) -join ''
    $files['xl/sharedStrings.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + "<sst xmlns=`"$NS`" count=`"$($script:sharedList.Count)`" uniqueCount=`"$($script:sharedList.Count)`">$si</sst>"
  }

  if (Test-Path $path) { Remove-Item $path -Force }
  $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::CreateNew)
  $zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  foreach ($name in $files.Keys) {
    $entry = $zip.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
    $w = New-Object System.IO.StreamWriter($entry.Open(), $utf8)
    $w.Write($files[$name]); $w.Dispose()
  }
  $zip.Dispose(); $fs.Dispose()
}

function Read-SurveyMd([string]$mdPath) {
  $lines = [IO.File]::ReadAllText($mdPath, [Text.Encoding]::UTF8) -split "`r?`n"
  $title = ''; $desc = @(); $qs = @(); $cur = $null; $body = $false
  foreach ($raw in $lines) {
    $l = $raw.Trim()
    if (-not $l) { continue }
    if ($l -match '^#\s+(.+)$' -and $l -notmatch '^##') { if (-not $title) { $title = $Matches[1] }; continue }
    if ($l -match '^#{2,}\s' -or $l -match '^-{3,}$') { $body = $true; if ($cur) { $qs += $cur; $cur = $null }; continue }
    if ($l -match '^>') { continue }
    if ($l -match '^\*\*\s*(?:Q\d+\.\s*)?(.+?)\s*\*\*\s*(.*)$') {
      if ($cur) { $qs += $cur }
      $body = $true
      $hint = $Matches[2]
      $t = $Matches[1]
      if ($hint -match '\(최대\s*\d+\s*개[^)]*\)') { $t = "$t $($Matches[0])" }
      $cur = [pscustomobject]@{ title = $t; multi = ($hint -match '최대\s*\d+\s*개'); options = @() }
      continue
    }
    if ($l -match '^-\s*\[[ xX]?\]\s*(.+)$' -and $cur) { $cur.options += $Matches[1]; continue }
    if (-not $body -and -not $cur) { $desc += $l }
  }
  if ($cur) { $qs += $cur }
  $out = @()
  foreach ($q in $qs) {
    if ($q.options.Count -eq 0) { $type = '장문형'; $req = '아니오' }
    elseif ($q.multi) { $type = '체크박스'; $req = '예' }
    else { $type = '객관식'; $req = '예' }
    $out += [pscustomobject]@{ title = $q.title; type = $type; required = $req; options = $q.options }
  }
  [pscustomobject]@{ title = $title; description = ($desc -join ' '); questions = $out }
}

New-Item -ItemType Directory -Force -Path "$root\template" | Out-Null

# 빈 양식 (예시 3줄 포함)
$examples = @(
  [pscustomobject]@{ title = '연령대를 선택해 주세요.'; type = '객관식'; required = '예'; options = @('10대', '20대', '30대', '40대 이상') },
  [pscustomobject]@{ title = '불편했던 점을 모두 골라 주세요.'; type = '체크박스'; required = '예'; options = @('교통', '숙소', '음식') },
  [pscustomobject]@{ title = '하고 싶은 말을 자유롭게 적어 주세요.'; type = '장문형'; required = '아니오'; options = @() }
)
New-Xlsx "$root\template\question-template.xlsx" '여기에 폼 제목을 적으세요' '여기에 폼 설명을 적으세요 (비워 둬도 됩니다)' $examples

# 예시 파일 (docs/설문지.md 내용 그대로)
if ($md -and (Test-Path $md)) {
  $s = Read-SurveyMd $md
  New-Xlsx "$root\template\sample-jeju-survey.xlsx" $s.title $s.description $s.questions
}
