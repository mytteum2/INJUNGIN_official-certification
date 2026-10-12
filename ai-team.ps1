$ErrorActionPreference = "Stop"

$ProjectRoot = (Get-Location).Path

$CEOFile = Join-Path $ProjectRoot "CEO_PROMPT.md"
$DirectorFile = Join-Path $ProjectRoot "DIRECTOR_PROMPT.md"
$TaskFile = Join-Path $ProjectRoot "TASK.md"
$ReviewFile = Join-Path $ProjectRoot "CLAUDE_REVIEW.md"
$FinalFile = Join-Path $ProjectRoot "FINAL_REPORT.md"

Write-Host ""
Write-Host "========================================="
Write-Host " AI SHOPPING MALL DEVELOPMENT TEAM"
Write-Host " Codex  : CEO / Lead Developer"
Write-Host " Claude : Director / Code Reviewer"
Write-Host "========================================="
Write-Host ""

foreach ($file in @($CEOFile, $DirectorFile, $TaskFile)) {
    if (!(Test-Path $file)) {
        throw "필수 프롬프트 파일을 찾을 수 없습니다: $file"
    }
}

Write-Host ""
Write-Host "[1/4] Codex 대표 개발자 - 프로젝트 개발 시작"
Write-Host ""

$CEO = Get-Content $CEOFile -Raw
$TASK = Get-Content $TaskFile -Raw

$CodexPrompt = @"
$CEO

=========================
현재 작업
=========================

$TASK

현재 프로젝트 디렉터리의 파일을 직접 확인하고 작업하세요.
필요한 코드를 실제로 생성하거나 수정하세요.
작업이 끝나면 lint와 build를 실행하고 오류를 수정하세요.
마지막에 변경 사항을 간략히 보고하세요.
"@

codex exec --sandbox workspace-write $CodexPrompt

if ($LASTEXITCODE -ne 0) {
    throw "Codex 초기 구현이 실패했습니다."
}

Write-Host ""
Write-Host "[2/4] Claude 이사 - 코드 리뷰"
Write-Host ""

$Director = Get-Content $DirectorFile -Raw

$ClaudePrompt = @"
$Director

=========================
리뷰 요청
=========================

현재 디렉터리의 최신 프로젝트 전체를 검토하세요.
Codex가 방금 구현한 내용을 중점적으로 검토하세요.
코드를 수정하지 말고 리뷰만 수행하세요.

특히 결제, 주문, 재고, DB, 로그인, 관리자 권한,
API 보안, 환경 변수, 모바일 UX를 중점적으로 검토하세요.
"@

$ClaudeReview = claude -p $ClaudePrompt --output-format text
$ClaudeReview | Out-File -FilePath $ReviewFile -Encoding utf8

Write-Host ""
Write-Host "[3/4] Codex 대표 개발자 - Claude 리뷰 검증 및 수정"
Write-Host ""

$Review = Get-Content $ReviewFile -Raw

$FixPrompt = @"
$CEO

===============================
Claude 이사 코드 리뷰
===============================

$Review

===============================
작업 지시
===============================

Claude 이사의 리뷰를 기술적으로 검증하세요.
리뷰를 무조건 적용하지 말고 실제 코드와 비교하여 타당한 문제만 수정하세요.
특히 CRITICAL/HIGH 문제를 우선 해결하세요.

수정 후 반드시 다음을 실행하세요.
npm run lint
npm run build

오류가 있으면 해결하고 TASKS.md를 업데이트하세요.
"@

$FinalCodex = codex exec --sandbox workspace-write $FixPrompt
$FinalCodex | Out-File -FilePath $FinalFile -Encoding utf8

if ($LASTEXITCODE -ne 0) {
    throw "Codex 최종 수정이 실패했습니다."
}

Write-Host ""
Write-Host "[4/4] 최종 상태"
Write-Host ""

git status

Write-Host ""
Write-Host "========================================="
Write-Host " AI TEAM 작업 완료"
Write-Host " Claude Review : CLAUDE_REVIEW.md"
Write-Host " Final Report  : FINAL_REPORT.md"
Write-Host "========================================="
