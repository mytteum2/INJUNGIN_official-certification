# 제주 특산품 쇼핑몰 MVP 작업 현황

## 2026-10-07 제주 배송 여정

- 완료: 회원 주문 소유권 검증 및 비회원 주문번호/운송장번호 + 가입 연락처 확인 배송 조회 API.
- 완료: 제주-육지 SVG 경로, 주문상품 이미지 이동 마커, 단계 표시, 타임라인, 광역 도착지역 마스킹, 모바일/동작 감소 지원. `/tracking?demo=1`은 실제 주문을 변경하지 않는 명시적 시연 데이터.
- 완료: 서버 전용 택배 조회 adapter 계약, 3분 성공/실패 캐시, 조회 제한, 배송 이벤트 저장, API 장애·미설정 시 이력 fallback, 관리자 8단계 수동 보정/이력 및 실제 배송완료 이벤트의 주문 상태 반영.
- DB: `202610070002_shipment_tracking` 배송 단계/조회시각/이벤트 로그 additive migration. 현재 로컬 개발 DB에 적용 완료.
- 외부 설정 필요: 정규화된 배송 이벤트를 반환하는 배송 조회 게이트웨이 및 서버 환경변수 `CARRIER_TRACKING_API_URL`, `CARRIER_TRACKING_API_TOKEN`. 자격증명이 없으므로 실제 택배사 실시간 응답은 아직 검증하지 않음.
- 검증: `prisma:generate`, `prisma:deploy`, `typecheck`, `lint`, `build`, 40개 테스트, 미리보기 및 임시 PostgreSQL 주문의 비회원 조회 smoke 통과.

## 2026-10-07 계정 연락처 인증 및 복구

- 구현: 가입 시 이메일/휴대폰 OTP 확인, 별도 아이디 및 비밀번호 등록, 필수 약관·개인정보 동의와 만 14세 이상 확인, 선택 마케팅/이메일/SMS/푸시 동의 저장.
- 구현: 이메일 Gmail API 인증번호 발송, 해시 저장, 10분 만료, 5회 시도 제한, 발송/검증 rate limit, 마스킹 아이디 찾기 및 인증 연락처 기반 비밀번호 재설정.
- 인증 역할 구분: 앱이 OTP를 생성하고 서버가 저장·검증·만료·시도 제한을 관리합니다. Gmail API는 앱 생성 이메일 OTP의 transport only이며 OAuth/Gmail은 OTP 발급·검증을 하지 않습니다. Bburio는 앱 생성 휴대폰 OTP의 SMS transport only입니다.
- 구현: 기존 이메일 로그인 및 관리자 계정 보존, 신규 가입은 아이디·이메일·휴대폰으로 로그인 가능. `202610070001_account_verification`은 기존 DB를 리셋하지 않는 additive 마이그레이션.
- 운영 준비: DB 백업 후 `npm run prisma:generate` 및 `npm run prisma:deploy` 실행. Google Gmail OAuth 2.0 Client ID/Secret/Refresh Token과 승인된 `GMAIL_FROM_EMAIL`을 서버 환경변수에 설정.
- 구현: 사용자 제공 Java API sample 기준 Bburio `POST /v1/token` Basic account/key auth 및 `POST /v1/message` Bearer-auth SMS 발송, 단일 대상·등록 발신번호·server-generated refKey; no MMS/ad fields. 토큰 캐시 24h, API timeout, bounded/validated JSON response, typed sanitized errors. `BBURIO_ACCOUNT`, `BBURIO_API_KEY`, `BBURIO_SENDER_NUMBER`는 운영 secret store에서 설정.
- 운영 전 확인: 공개 [발송 API 안내](https://www.ppurio.com/send-api/guide)는 계정별 발신번호 승인·실 credentials·운영/샌드박스 권한/한도를 확인해 주지 않음. 라이브 사용 전 Bburio 계정 포털에서 승인된 sender, API key 및 테스트 권한을 확인하고 테스트 수신자를 사용한 실제 통합 확인 필요.
- 미완료: 이용약관·개인정보 처리방침은 판매자/법률 세부사항을 만들지 않은 초안 안내만 게시. 실제 가입 서비스 개시 전 판매자 정보와 법률 검토가 필요.

## 2026-10-07 SNS 로그인 UI 및 연결 구조

- 완료: 로그인 및 회원가입 페이지에 네이버·카카오톡·Google 버튼 추가. provider 환경설정이 없으면 해당 버튼은 비활성 상태로 설정 방법 안내.
- 완료: Auth.js provider ID 기반 소셜 계정 저장/로그인. 기존 계정은 이메일이 일치한다는 이유만으로 자동 연결하지 않음.
- 완료: SNS 신규 가입 전 약관·개인정보·만 14세 필수 동의, 선택 마케팅/이메일/SMS/푸시 동의를 확인하고 서명된 HttpOnly 단기 쿠키로 callback에 전달해 저장.
- DB: `202610070003_social_login` OAuth account 모델과 SNS 전용 비밀번호 없는 계정용 nullable password hash additive migration.
- 외부 설정 필요: 공급자별 client ID/secret 및 개발자 콘솔 callback URL. 실제 외부 OAuth 로그인은 credentials 미설정 상태에서 검증하지 않음.

## 2026-10-07 관심상품

- 완료: 회원 전용 관심상품 저장·해제 API, 상품 상세 토글, `/mypage/wishlist` 목록 및 판매 가능 옵션 장바구니 담기.
- 완료: 회원-상품 중복 방지 unique constraint, 회원/상품 삭제 시 cascade, 판매 종료·품절 표시, 로그인 후 원래 상품으로 복귀.
- DB: `202610070004_wishlist` additive migration.
- 검증: 로컬 DB에 migration 적용 및 최신 상태 확인. 단위 테스트에서 중복 저장·회원별 삭제 격리·비활성 상품 차단·same-origin API를 검사하고 `typecheck`, `lint`, `build`, HTTP smoke 통과.

## 2026-10-07 마이페이지·배송조회 뒤로가기

- 완료: 마이페이지와 하위 페이지 및 배송조회 페이지에 뒤로가기 버튼 추가. 같은 사이트에서 진입했으면 이전 화면으로 이동하고, 직접 진입이면 각 영역의 안전한 기본 경로로 이동. 메인 페이지에는 버튼을 표시하지 않음.
- 검증: `typecheck`, `lint`, `build` 통과. 프로덕션 HTTP smoke에서 배송조회 버튼 렌더링·메인 페이지 미표시 확인, 마이페이지 전체 하위 경로의 비로그인 보호 확인.

## 2026-10-07 시그니처 컬러 변경

- 완료: 첨부 주황색 `#FF9900`을 기본 CTA, 상단 띠, 관리자 헤더, 배송 진행 경로/마커에 적용. 작은 텍스트는 대비를 고려한 짙은 주황 또는 진한 본문색으로 표시하고 SNS 제공자별 브랜드 컬러는 유지.
- 검증: `typecheck`, `lint`, `build`, 전체 HTTP smoke 통과. 모바일 배송 시연 화면에서 상단 띠·검색/조회 CTA·주황색 배송 경로가 보이는 것을 확인.

## 2026-10-07 관리자 권한·운영 메뉴

- 요청: 간편 가입 전체 동의 토글, STAFF 등급과 최고관리자 승인 상품 변경, 관리자 보안, 상품문의 로그인 유도, 마이페이지 직원 메뉴 정리, 주문현황·회원정보·배송현황 관리자 페이지.
- 완료: `STAFF`/`ADMIN` 역할과 직원 상품 변경 승인 요청, 서버 관리자/API 권한 검사, `/admin/shipping`, 회원 등급 관리, 간편 가입 전체 동의 토글, 상품 문의 로그인 유도, 직원 메뉴 분리를 추가.
- DB: `202610070005_staff_admin_security` additive migration을 로컬 DB에 적용하고 `prisma migrate status`에서 최신 상태 확인.
- 당시 운영 설정: 관리/직원 로그인 전 운영 IP를 `ADMIN_ALLOWED_IPS`에 등록하는 방식이었음. 2026-10-08 SMS 2단계 인증으로 대체함.
- 검증: Prisma migration 상태 최신, `typecheck`, `lint`, production `build`, HTTP smoke 통과. 단위 테스트 48개 전체 통과. smoke에서 공개 상품문의 로그인 안내, 배송 현황·보안 페이지를 포함한 보호된 관리자 경로의 비로그인 차단 확인.

## 2026-10-08 관리자 SMS 보안 로그인 및 이력

- 요청: 관리 직원 테스트 계정, 관리자·직원 SMS 보안 로그인, 테스트 계정 인증 생략, 관리자 로그인 내역.
- 구현: 최고관리자와 관리 직원은 비밀번호 이후 등록·인증된 휴대폰 SMS OTP로 로그인. 관리자 전용 시작 API와 Auth.js 인증에서 challenge·계정·휴대폰·시도횟수·만료시간을 확인하고 OTP를 한 번만 소비. 계정 단계 로그인 제한 및 same-origin 검사를 적용.
- 구현: 테스트 SMS 생략은 계정의 명시적 `adminLoginOtpSkip` 플래그로만 가능하며 일반 회원/권한 API에서는 이 플래그를 설정할 수 없음. 로그인 성공 IP·사용자 환경 기록 및 최고관리자 전용 `/admin/login-history`(90일 보관)를 추가. IP 허용목록 기반 로그인을 제거하고 IP는 이력 기록에만 사용.
- 구현: 관리/직원 승격은 본인인증 완료 휴대폰이 등록된 회원에게만 허용. 최초 관리자 설정도 인증된 기존 회원만 승격하도록 전환.
- DB: `202610080002_admin_sms_login_history` migration 추가 및 로컬 개발 DB 적용, Prisma migration 상태 최신 확인.
- 테스트 계정: 로컬 DB에 `admin.test`(ADMIN), `staff.test`(STAFF) 생성. 두 계정은 SMS 인증 우회 플래그가 명시적으로 켜져 있으며 운영 DB에서 사용 금지.
- 검증: 55개 단위 테스트, typecheck, lint, production build, HTTP smoke 통과. 브라우저에서 최고관리자·직원 로그인 및 최고관리자 로그인 이력 조회 확인.

## 2026-10-08 관리자 로그인 흐름 복구

- 원인: 당시 IP 허용목록 설정 부재로 관리자/직원 로그인이 차단될 수 있었음. SMS 2단계 인증으로 대체했으며 `/admin` 진입 시 로그인 callback 보존은 유지.

## 2026-10-08 배송지 여러 건 관리

- 완료: 마이페이지 배송지 관리에 배송지 추가 폼, 카카오 우편번호 검색, 받는 사람·휴대폰·기본/상세 주소·배송 요청사항·기본 배송지 선택 추가. 배송지를 여러 건 보관하고 기본 지정·삭제할 수 있으며 기본 배송지 삭제 시 최신 배송지를 승계.
- 완료: 첫 배송지는 자동 기본값으로 설정, 사용자별 기본 배송지 하나만 허용. 주소와 배송 요청사항을 주문 스냅샷에 저장하고 주문서 기본 배송지 자동 선택 및 관리자/회원 주문내역 배송 요청 표시.
- DB: `202610080001_address_book` additive migration을 로컬 DB에 적용하고 migrate status 최신 확인.
- 검증: `typecheck`, `lint`, production build, migration status, 배송지 API default/다중 저장/삭제 승계 테스트 포함 51개 단위 테스트 및 HTTP smoke 통과. 로그인된 화면에서 폼 필드 확인.

## 2026-10-08 소비자 헤더·마이페이지

- 완료: 로그인한 일반 회원 헤더에서 로그인 링크를 숨기고 마이페이지/로그아웃을 표시. 관리자·직원은 관리자 바로가기를 표시.
- 완료: 마이페이지를 쇼핑·혜택·활동·정보 그룹으로 정리. 주문/배송, 취소·환불 내역, 관심상품/찜 리스트, 결제 영수증 출력, 문의·대량구매, 리뷰 관리, 이름 수정, 결제수단/쿠폰 상태, 배송지 및 탈퇴 안내를 연결.
- 완료: 회원별 주문·결제 소유권을 확인하는 영수증 조회·인쇄 페이지 추가. 개인정보는 이름만 수정 가능하며 이메일/전화 변경은 본인인증 기능이 없어 안내. 쿠폰·저장 결제수단은 미연동 안내, 탈퇴는 주문 보존/확인 절차에 따라 문의 접수.
- 검증: 회원 이름 수정 API 소유자 범위 및 same-origin 테스트 추가, 전체 52개 테스트·typecheck·lint·production build 통과.

## 완료

- 헤이피피(HEY, PP!) 공식 사이트를 기준으로 공통 헤더·푸터·관리자 이름·브라우저 제목/아이콘·메인 문구의 제주담 브랜딩을 헤이피피로 교체. 제공된 공식 사이트의 브랜드 로고 자산을 로컬에 추가.
- 2026-10-06 전체 프로젝트 리뷰 및 작업 지침 반영: `CLAUDE.md`에서 기존 Next.js 지침과 `DIRECTOR_PROMPT.md`를 함께 불러 Claude 리뷰 역할을 구성. 현재 런타임에서 Claude 모델을 직접 선택할 수 없어 코드 리뷰 에이전트로 대체 리뷰했으며, 중대한 추가 문제는 보고되지 않음.
- 2026-10-07 헤이피피 브랜드 적용: 제공된 공식 사이트의 로고를 공통 레이아웃·favicon에 적용하고 메인·관리자·메타데이터·README 상호명을 교체. 모바일 화면에서 로고와 검색 버튼 배치 확인, 이전 제주담 표기는 앱 소스에서 제거. `prisma:generate`, `typecheck`, `lint`, `build`, 29개 단위 테스트 통과.
- UTF-8/한글 점검에서 발견한 `ai-team.ps1`, `FINAL_REPORT.md`의 깨진 한글을 복구. src 및 프로젝트 보고 문서 56개를 엄격 UTF-8로 확인했고 소스 내 알려진 mojibake 표식은 없음. 역할 프롬프트에 예시로 적힌 깨진 문자열은 검사 대상에서 오류로 처리하지 않음.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` 완료; 단위 테스트 29개 통과. 수정된 PowerShell 팀 스크립트 구문 검사도 통과.
- `npm run prisma:generate`는 실행 중인 로컬 Next 개발 서버가 엔진 DLL을 잠가 처음에는 Windows `EPERM`으로 실패했으나, 사용자 승인 후 개발 서버를 잠시 중지해 정상 생성 완료. 서버를 3000 포트로 재시작하고 HTTP 200 응답 확인. 격리 출력 검증 중 사용자 프로필에 자동 설치된 Prisma 파일은 별도 승인 후 해당 파일·폴더만 정리.
- `ai-team.ps1`가 Codex 구현 → Claude 리뷰 → Codex 검증/수정 흐름으로 읽을 수 있도록 손상 문자열 복구. 실제 Claude CLI 리뷰는 현재 세션에서 실행하지 않았으며 이번 리뷰는 코드 리뷰 에이전트 결과임.

- 2026-10-06 Director Review 요청 재검증: Claude 전달 내용은 `Not logged in · Please run /login` 안내뿐으로 적용할 기술 리뷰 없음. 실제 인증·관리자 API·주문 생성·결제 승인/복구·재고 반환 코드를 검토했으며 검토 범위에서 추가 CRITICAL/HIGH 문제를 확인하지 못해 기존 정상 코드를 유지.
- 이번 실행에서 `npm run prisma:generate`(설치된 로컬 엔진 지정), `npm run typecheck`, `npm run lint`, `npm run build` 모두 종료 코드 0. `npm test` 28개 통과.
- src·prisma·public·README·TASKS 61개 파일 엄격 UTF-8 디코딩 및 의심 한글 패턴 검사 통과. 지정한 page.tsx·catalog.ts·security.ts·README에서 복구할 손상 문자열 없음.
- 프로덕션 서버 3105의 `npm run test:smoke` 통과: 공개 페이지·한글·상품 이미지, 미인증 회원/관리자 로그인 이동, 잘못된 상품/카테고리 404, 외부 Origin 변경 요청 403. 실제 DB·PG 통합 및 모바일 시각 검증은 완료로 간주하지 않음.

- 2026-10-06 이번 요청 재검증: 기존 MVP 구조 유지. 인기순을 상품별 과거 판매량으로 계산하도록 수정하여 비활성 옵션의 판매 이력도 순위에 반영. 입력 목록을 변경하지 않는 회귀 테스트 포함 단위 테스트 28개 통과.
- 이번 실행: `npm run prisma:generate`(설치된 로컬 엔진 지정), `npm run typecheck`, `npm run lint`, `npm run build` 모두 종료 코드 0.
- src·prisma·public·README·TASKS 61개 파일 UTF-8 검사 통과. 손상된 한글 및 JSX 없음. Claude 리뷰는 로그인 안내만 있어 적용할 기술적 의견 없음.
- 프로덕션 서버 3104 HTTP smoke 통과: 공개 페이지, 한글 및 상품 이미지, 미인증 회원·관리자 로그인 이동, 잘못된 상품·카테고리 404, 외부 Origin 변경 요청 403. 실제 DB·PG 및 모바일 시각 검증은 아래 미완료 항목 유지.
- 2026-10-06 기존 MVP 재검토: 필수 페이지와 상품·인증·장바구니·주문·결제·배송·관리자 구조 유지. Claude 리뷰 파일은 로그인 안내만 있어 적용할 기술적 지적 없음.
- 주문 합계의 PostgreSQL INTEGER 저장 한도 검증 추가. 한도 초과 시 한국어 안내와 트랜잭션 롤백으로 재고·장바구니 보존; 회귀 테스트 포함 단위 테스트 27개 통과.
- src·prisma·public·README·TASKS 60개 파일의 엄격한 UTF-8 디코딩과 의심 문자열 검사 통과. 이번 검사에서 복구할 손상 문자열 없음.
- 이번 검증: prisma:generate(설치된 로컬 엔진 지정)·typecheck·lint·build 모두 종료 코드 0. 단위 테스트 27개 통과.
- 프로덕션 서버(3103) HTTP smoke 통과: 공개 페이지·한글·상품 이미지, 미인증 회원/관리자 로그인 이동, 잘못된 상품/카테고리 404, 외부 Origin 변경 요청 403. DB 없는 미리보기 환경에서 검증했으며 실제 DB·PG 통합 및 시각적 모바일 QA는 미완료 유지.
- 2026-10-05 Claude Director Review 재검토: 전달 내용은 로그인 안내뿐으로 기술적 지적 없음. 실제 주문·결제·재고·관리자 권한 코드를 검토했으며 이번 검토에서 추가 CRITICAL/HIGH 문제는 확인하지 못함. 정상 구현 유지.
- 이번 검증: src·prisma·public·README·TASKS 61개 파일의 엄격한 UTF-8 디코딩 및 의심 한글 패턴 검사 통과. 복구할 손상 문자열 없음.
- 이번 실행: prisma:generate(설치된 로컬 엔진 지정)·typecheck·lint·build 모두 종료 코드 0, 단위 테스트 26개 통과.
- 이번 프로덕션 서버(3102) HTTP smoke 통과: 공개 페이지와 한글·상품 이미지, 회원/관리자 로그인 이동, 잘못된 상품·카테고리 404, 외부 Origin 변경 요청 403. 실제 DB·PG 통합 검증은 아래 미완료 항목 유지.

- 2026-10-05 추가 보안 검토: 기존 SKU의 상품 변경 차단으로 주문 이력·구매 리뷰 권한·판매 통계의 상품 연결 보호
- 로그인 비밀번호의 UTF-8 72바이트 제한 적용: bcrypt의 잘린 입력으로 인증되는 문제 방지
- UTF-8 검사에서 src·prisma·public·README·TASKS의 깨진 한글 패턴 없음 확인 (PowerShell은 `Get-Content -Encoding UTF8` 사용)
- 추가 회귀 테스트 포함 단위 테스트 26개 통과, 로컬 Prisma 엔진을 사용한 prisma:generate와 typecheck·lint·build 통과
- 프로덕션 서버(3101) HTTP smoke 통과: 공개 페이지 200, 미인증 회원·관리자 경로 로그인 이동, 잘못된 상품·카테고리 404, 외부 Origin 변경 요청 403

- 2026-10-05 재점검: 기존 MVP 코드 유지, 메인 카테고리를 관리자 DB 카테고리와 연동
- src·prisma·public 및 README/TASKS 총 58개 파일 UTF-8 디코딩 검사 통과, 의심 한글 패턴 없음
- 재검증: 로컬 Prisma 엔진으로 generate 성공, typecheck·lint·build 및 단위 테스트 25개 통과
- 프로덕션 서버(3100) HTTP 재검증 통과: 공개 페이지·한국어·상품 이미지, 회원/관리자 로그인 이동, 잘못된 경로 404, 외부 Origin 변경 요청 403
- 기존 인증·DB 코드 분석 및 유지, 한글과 손상된 JSX 복구
- 요청한 9개 상품군으로 샘플 교체, 이전 임의 상품의 seed 비활성화
- 헤이피피 공통 헤더·검색·카테고리·푸터와 반응형 메인 구성
- 자체 SVG 상품 일러스트와 제주 배너, 관리자 이미지 URL 등록
- 상품 목록·상세·카테고리·검색·가격순·최신순·판매 수량 기반 인기순
- Variant와 Inventory 모델 분리, 재고 음수 방지 조건부 갱신·DB CHECK
- 상품·옵션·SKU·가격·활성 상태 CRUD, 주문 이력 상품 삭제 보호
- 서버 DB 가격 기반 회원 장바구니, 수량 변경·삭제·재고 확인
- Auth.js 이메일/비밀번호 가입·로그인·로그아웃, bcrypt 해시
- 마이페이지·배송지 추가/삭제·회원별 주문내역·1:1 및 B2B 문의
- Serializable 주문 생성·재고 예약·snapshot·배송비·멱등 requestKey
- Toss 카드 결제창 및 서버 승인, 소유자·금액·승인 응답 검증
- paymentKey 고정·고유 제약·중복 승인 방지·승인 불확실 상태 보호
- 관리자 PG 조회 기반 승인 복구 및 확정 실패 주문 재고 반환
- 미결제 주문 취소·만료 주문 정리 스크립트, 재고 한 번 반환
- 관리자 상품·주문·재고·회원·배송·문의·리뷰 화면과 기본 매출 통계
- 택배사·송장·배송중·배송완료 처리
- 구매 확인 리뷰·평점·포토리뷰 이미지 배열 확장 모델·리뷰 숨김
- 상품 Q&A·1:1 문의·관리자 답변
- 관리자 페이지 각각과 API의 서버 권한 확인·회원별 조회 제한
- Zod 검증·Origin 검사·DB 요청 횟수 제한·보안 응답 헤더·환경파일 Git 제외
- 신규 PostgreSQL 초기 SQL 마이그레이션·운영 seed·README
- 주문·결제·재고·권한 관련 자동 단위 테스트 25개 통과
- 프로덕션 HTTP 경로 smoke 검사: 공개 페이지 200, 미인증 회원·관리자 페이지 로그인 redirect
- prisma:generate / typecheck / lint / build 검증 통과

## 진행 중

- 현재 코드 수정 및 로컬 검증 작업 없음. 외부 연결 후 DB·PG 통합 검증 필요.

## 미완료

- 실제 PostgreSQL 마이그레이션 적용 및 DB 동시 주문·재고 통합 테스트
- 실제 Toss 샌드박스·운영 승인/실패/복구 검증
- 연결 가능한 브라우저를 통한 데스크톱·모바일 시각적/상호작용 QA
- 실제 상품 촬영 이미지·생산자·원산지·표시사항·최종 판매 가격 등록
- 운영용 약관·개인정보·교환환불 정책과 판매자 정보 확정
- 결제 완료 주문의 자동 환불·부분취소, 환불 운영 화면
- 포토리뷰 업로드 및 다중 상품 이미지 관리 UI

## 외부 설정 필요

- PostgreSQL DATABASE_URL과 운영 DB 백업
- AUTH_SECRET, AUTH_URL, HTTPS 및 리버스 프록시
- Toss Payments Client Key (빌드 전), Secret Key (서버 전용)
- 최초 관리자: 인증 휴대폰이 있는 가입 회원의 SEED_ADMIN_EMAIL 설정 후 `npm run admin:create`
- 매분 orders:expire 운영 스케줄러 등록
- 배송 조회 게이트웨이 CARRIER_TRACKING_API_URL / CARRIER_TRACKING_API_TOKEN 및 계약 택배사 연결
- 실제 이미지 호스팅 (현재 로컬 일러스트 사용 가능)
- 향후 Google/Kakao/Naver API Key 및 계정 연결 정책
- 실제 배송비·도서산간 정책, 배송사 계약·고객센터 연락처

## 추후 고도화

- 소셜로그인·비밀번호 재설정·이메일 인증·고급 로그인 방어
- 사업자 회원·B2B 견적/견적 품목·거래처별 단가
- 쿠폰·포인트/이력·회원등급·첫구매 할인·타임세일
- 최근 본 상품·추천·재입고 알림·알림톡·문자·이메일
- 정기배송·선물하기·GA4·Meta Pixel·SEO Schema
- AI 검색·자동완성·오탈자 보정·DB 검색 및 관리자 목록 페이지네이션
- 웹훅 인증·자동 결제 대사·PG 추가·자동 환불·감사 로그
- 3PL/풀필먼트 연동 및 배송사별 정규화 게이트웨이 운영 품질 고도화

## 검증 범위

단위 테스트의 DB·PG는 대역입니다. 실제 DB의 잠금 동작, 초기 SQL 실행, 외부 결제 결과와 UI 시각 검증은 완료로 간주하지 않았습니다. 현재 실행 가능 코드 MVP이며 외부 설정과 판매 정보 등록 전에는 정식 판매 준비가 끝난 상태가 아닙니다.
