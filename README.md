# 헤이피피 쇼핑몰

HEY, PP! (헤이피피) 공식 브랜드의 제주 특산품 쇼핑몰입니다. Next.js App Router, React, TypeScript, Tailwind CSS, PostgreSQL, Prisma, Auth.js, Zod, bcryptjs, Toss Payments 기반이며 기존 인증과 Prisma 클라이언트를 유지하고 고객·관리자 기능을 확장했습니다.

## 실행

```bash
npm install
# .env.example을 .env로 복사하고 실제 연결 정보를 입력합니다.
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run dev
```

프로덕션은 `npm run build` 다음 `npm run start`로 실행합니다. 개발 서버는 기본적으로 http://localhost:3000 입니다. DATABASE_URL을 지정하지 않으면 요청한 9개 상품군의 미리보기만 제공하고 구매는 진행하지 않습니다. DB 연결 실패를 정상 상품 데이터로 감추지는 않습니다.

## 로컬 회원가입과 로그인

현재 로컬 실행 설정은 `.env`에 저장되어 있으며 Git에서 제외됩니다. 회원 정보는 Prisma 로컬 PostgreSQL에 저장하고 비밀번호는 bcrypt로 해시합니다. 인증 세션은 별도로 생성한 `AUTH_SECRET`으로 보호합니다.

```bash
# PC 재시작 후 로컬 DB 실행
npm run db:local
# 현재 .env의 AUTH_URL과 동일한 포트로 실행
npm run dev -- --port 3000
# 서버가 실행된 상태에서 가입·로그인·로그아웃 검증
npm run test:auth
```

회원가입 주소는 `http://localhost:3000/signup`입니다. 가입 후 로그인 화면으로 이동합니다. 포트를 바꾸면 `.env`의 `AUTH_URL`, `NEXT_PUBLIC_APP_URL`도 함께 변경하고 서버를 재시작하세요.

새 로컬 환경은 `npm run db:local`, `node scripts/setup-local-auth.mjs`, `npm run prisma:deploy`, `npm run prisma:seed` 순서로 준비합니다. 설정 생성 스크립트는 기존 `.env`를 덮어쓰지 않습니다. 로컬 상품 미리보기는 `node scripts/local-preview-products.mjs`로 표시할 수 있으며 재고는 변경하지 않습니다. 운영 배포에는 운영 PostgreSQL 연결 주소와 서비스 도메인, 별도 인증 비밀키를 설정해야 합니다.

## 연락처 인증과 계정 복구

**OTP는 애플리케이션이 직접 생성하고 서버가 저장·검증·만료·시도 제한을 관리합니다.** Gmail API는 이 앱 생성 코드를 이메일로 전송하는 transport일 뿐, 코드를 생성하거나 확인하지 않습니다. Bburio는 앱 생성 코드를 휴대폰 SMS로 전송합니다. Gmail 전송 OAuth와 Naver·Kakao·Google 소셜 로그인은 서로 별개입니다.

신규 가입은 아이디와 이메일 또는 휴대폰 중 하나를 선택해 6자리 인증번호를 확인해야 합니다. 이용약관·개인정보 처리방침 동의와 만 14세 이상 확인은 필수이며, 일반 마케팅·이메일·SMS·푸시 수신 동의는 선택값으로 각각 저장합니다. 기존 계정은 이메일 로그인과 기존 관리자 권한을 유지하고, 로그인은 아이디·이메일·휴대폰을 받습니다. 계정 찾기는 인증된 연락처로 아이디를 마스킹해 보여주며, 비밀번호 재설정은 연락처 인증번호로 처리합니다. 코드는 해시로만 저장되고 10분 만료·5회 입력 제한·연락처/IP 요청 제한이 적용됩니다.

이메일 인증에는 Google Gmail API OAuth 2.0 refresh-token 구성을 사용합니다. `.env.example`의 `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, `GMAIL_OAUTH_REFRESH_TOKEN`, `GMAIL_FROM_EMAIL`에 서버 전용 비밀값과 발신 주소를 설정하세요. 클라이언트 번들에 넣지 말고, Gmail API 발송 권한을 가진 계정과 OAuth 동의/토큰을 준비해야 합니다.

### 네이버·카카오톡·Google 간편 로그인

로그인과 회원가입 화면에 세 가지 SNS 버튼을 추가했습니다. 버튼을 활성화하려면 `.env.example`의 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` 중 해당 공급자의 키를 서버에 설정하고 재시작하세요. 공급자 개발자 콘솔에는 `https://서비스도메인/api/auth/callback/naver`, `https://서비스도메인/api/auth/callback/kakao`, `https://서비스도메인/api/auth/callback/google`을 각각 callback URL로 등록합니다. 로컬 개발은 `http://localhost:3000/api/auth/callback/{provider}`입니다. OAuth client secret은 브라우저로 보내지 않습니다.

SNS 신규 가입 시 필수 약관·개인정보·만 14세 동의를 먼저 받고, 선택 수신 동의도 각각 저장합니다. 동의 payload는 10분 유효한 HMAC 서명 HttpOnly 쿠키로 callback에 전달합니다. 로그인 계정은 provider와 provider 계정 ID로 연결되며, 동일 이메일만으로 기존 계정에 자동 연결하지 않습니다. 기존 계정 이메일과 충돌하면 기존 로그인 방식으로 로그인하도록 안내합니다. SNS 전용 계정은 비밀번호 없이 생성됩니다. 소셜 계정/nullable 비밀번호 구조는 `202610070003_social_login` additive migration으로 추가됩니다.

**Bburio SMS 어댑터**는 서버 전용으로 구현했습니다. 사용자 제공 Java sample의 계약에 따라 고정 base URL `https://message.ppurio.com`, `POST /v1/token`의 `Basic base64(ACCOUNT:API_KEY)`, `POST /v1/message`의 Bearer 토큰을 사용합니다. 토큰은 메모리에 최대 24시간 캐시하며, 발송 대상은 인증 흐름에서 검증한 단일 수신자이고, SMS `targetCount: 1`, 서버 생성 `refKey`, 등록된 발신번호만 보냅니다. 광고/거부 유형, 샘플 대상 및 MMS 파일은 포함하지 않습니다. 토큰 및 발송 요청은 각각 5초/8초 timeout이며, 응답 JSON 크기와 필수 결과 필드를 검사합니다. 응답 본문이나 인증 정보·전화번호·OTP는 기록하지 않습니다.

운영자가 `.env.example`의 `BBURIO_ACCOUNT`, `BBURIO_API_KEY`, `BBURIO_SENDER_NUMBER`를 서버 환경변수/secret store에 직접 설정해야 합니다. 샘플의 API 계약 자체는 사용자 제공 자료를 기준으로 구현한 것이며, 기존 공개 웹 [가이드](https://www.ppurio.com/send-api/guide)만으로는 계정별 인증, 발신번호 승인, 운영·샌드박스 권한/한도와 실제 계정의 credentials를 검증할 수 없습니다. 해당 계정에 발신번호가 등록·승인되어 있는지, credentials 및 테스트 발송 권한이 있는지 운영자가 Bburio에서 확인하세요. 어떠한 실credential이나 테스트 수신번호도 소스·클라이언트 번들에 저장하지 않습니다.

회사소개·이용안내·FAQ 및 약관·개인정보처리방침 원문은 `src/content/store-pages.json`에 정적으로 보관하고 내부 페이지(`/policies/company`, `/policies`, `/policies/faq`, `/policies/terms`, `/policies/privacy`)에서 제공합니다. 확인된 사업자와 고객센터 정보를 반영했지만, 개인정보 처리방침 시행일 등 운영 확인이 필요한 정보가 남아 있습니다. 실제 판매·개인정보 처리 현황에 맞춰 보완하고 법률 검토하기 전에는 확정 문서로 사용하지 마세요.

공통 푸터에는 운영자가 제공한 회사·사업자·고객센터·무통장 계좌 정보를 표시하며, 사업자정보확인은 공정거래위원회 조회 페이지로, 안내 페이지 링크는 현재 사이트 내부로 연결합니다. 사업자/고객센터 정보가 변경되면 `src/app/layout.tsx`를, 안내 콘텐츠가 변경되면 `src/content/store-pages.json`을 갱신하세요. 관리자와 관리직원 계정의 상단 메뉴에는 배송조회와 장바구니를 표시하지 않습니다.

상단 `잼 · 스프레드` 카테고리 옆 `/story`에는 운영자가 제공한 이미지로 만든 헤이피피 브랜드 스토리를 보여줍니다. 원재료·제품 표시사항은 실제 상품 상세에서 확인하도록 안내합니다.

기존 DB에는 초기 스키마를 다시 적용하지 말고 새 변경분만 백업 후 배포하세요.

```bash
npm run prisma:generate
npm run prisma:deploy
```

마이그레이션은 `User.email`을 nullable로 바꾸고 `phone`, `accountId`, 동의/인증 시각, 해시 인증코드 테이블을 추가합니다. `202610080002_admin_sms_login_history`는 SMS 로그인 우회 기본값(false)과 관리자 로그인 이력 테이블을 추가하고, `202610120001_admin_activity_log`는 관리자/직원 활동 이력 테이블을 추가합니다. 기존 행·비밀번호·역할은 수정하거나 삭제하지 않습니다. 기존 이메일 계정은 이메일로 로그인되며, 새 아이디로 복구하려면 계정에 등록된 연락처로 인증해야 합니다.

최고관리자는 `/admin/activity`에서 최근 90일 범위의 관리자 및 직원 활동을 조회할 수 있습니다. 기록 대상은 관리자 API를 통한 상품/옵션/카테고리 변경 및 삭제 요청, 재고·배송·주문·회원 권한·문의·리뷰 작업과 회계/가격/배송 정책 변경 작업입니다. 비밀번호, 인증번호, 연락처 등 비밀·개인정보 입력값은 활동 요약에 저장하지 않습니다.

## 환경변수

- `DATABASE_URL`: PostgreSQL 접속 URL
- `AUTH_SECRET`: 충분히 긴 무작위 비밀값. `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`로 생성할 수 있습니다.
- `AUTH_URL`: 실제 서비스의 HTTPS 주소 (로컬은 http://localhost:3000)
- `NEXT_PUBLIC_TOSS_CLIENT_KEY`: Toss 클라이언트 키, 빌드 전에 설정
- `TOSS_SECRET_KEY`: 서버 전용 Toss 시크릿 키. 클라이언트 번들에 포함하지 않습니다.
- `SEED_ADMIN_EMAIL`: 최초 최고관리자로 지정할 **휴대폰 본인인증을 완료한 기존 회원의 이메일**. 초기 관리자 설정은 그 회원의 비밀번호·계정을 덮어쓰지 않습니다.

최초 최고관리자는 먼저 일반 회원으로 가입하고 SMS 휴대폰 인증을 완료한 뒤 `.env`에 해당 이메일을 `SEED_ADMIN_EMAIL`로 설정하고 `npm run admin:create`를 실행해 지정합니다. 이 명령은 이미 인증된 회원 한 명만 최초 최고관리자로 승격하고, 인증되지 않은 계정이거나 이미 최고관리자가 있는 DB에서는 중단합니다. 이후 직원·관리자 권한은 최고관리자가 회원 관리 화면에서 부여합니다.

`.env*`는 Git에서 제외하며 `.env.example`만 공유합니다. SNS OAuth 로그인은 구현되어 있지만 공급자 키를 설정해야 활성화됩니다. 로컬 운영자 테스트 계정은 `admin.test`와 `staff.test`이며, SMS 인증 우회가 켜져 있으므로 로컬 개발 전용입니다. 운영 DB에는 만들거나 우회 플래그를 설정하지 마세요.

## 초기 데이터와 마이그레이션

`prisma/migrations/202610050001_initial`은 신규 DB를 위한 초기 스키마입니다. 재고·가격·수량·평점은 PostgreSQL CHECK 제약조건으로도 보호합니다. 기존 DB가 있는 경우 백업 후 현재 스키마와 비교해 별도 변경 마이그레이션을 만들어야 합니다. 데이터가 있는 DB를 reset하지 마세요. 이전 Variant.stock 값은 Inventory.stock으로 이관하고 기존 주문에 requestKey를 채우는 작업이 필요합니다.

Seed는 제주 귤잼·당근잼·딸기잼·단호박잼, 당근주스, 제주산 땅콩버터, 신선 원물, 계절 농산물, 선물세트를 **비활성·재고 0**으로 등록합니다. 한라봉·천혜향·애플버터 등 이전 샘플은 이력이 남도록 비활성화합니다. 기본 이미지와 메인 배너는 직접 만든 SVG 일러스트입니다. 실제 제품 사진과 표시사항을 관리자에서 등록하고 실제 판매 가격과 재고를 확인한 뒤 활성화하세요. 기존 등록 상품과 재고를 seed 재실행으로 덮어쓰지 않습니다.

## 기능과 경로

- 상품: `/`, `/products`, `/products/[slug]`, `/categories/[slug]`, `/search`
- 구매: `/cart`, `/checkout`, `/checkout/[id]`, `/payment/success`, `/payment/fail`
- 회원: `/signup`, `/login`, `/mypage`, `/mypage/orders`, `/mypage/wishlist`, `/mypage/addresses`, `/mypage/inquiries`
- 관리자: `/admin`, `/admin/products`, `/admin/orders`, `/admin/shipping`, `/admin/inventory`, `/admin/customers`, `/admin/support`, `/admin/reviews`, `/admin/security`

상품·카테고리·SKU·옵션 가격·활성 상태, 재고 증감, 주문·배송, 문의 답변, 리뷰 숨김 및 누적 결제 매출을 관리합니다. 주문 이력이 있는 상품은 삭제하지 않고 비활성화합니다. 인기순은 결제 완료·배송 중·배송 완료 주문의 옵션별 구매 수량으로 계산합니다. 마이페이지에서 여러 배송지를 저장하고 우편번호 검색, 배송 요청사항, 기본 배송지 선택·삭제를 할 수 있으며, 기본 배송지는 주문서에 자동 선택되고 배송 요청사항은 주문과 함께 저장됩니다.

일반 회원은 로그인 후 헤더의 로그인 링크 대신 마이페이지와 로그아웃을 볼 수 있습니다. 마이페이지는 쇼핑·혜택·활동·정보 메뉴로 나뉘며 주문/배송, 취소·환불 이력, 관심상품, 결제 영수증 출력, 문의·대량구매, 리뷰, 이름 수정, 배송지 관리 기능을 제공합니다. 쿠폰 발급과 저장 결제수단 관리 기능은 미연동 상태이며, 회원 탈퇴는 주문 보존 및 본인확인 검토를 위해 현재 1:1 문의로 요청받습니다. 영수증 출력은 결제 내역 확인용이며 세금계산서나 현금영수증이 아닙니다.

회원은 상품 상세에서 관심상품을 저장·해제하고 `/mypage/wishlist`에서 저장한 상품을 확인하거나 판매 가능한 옵션을 장바구니에 담을 수 있습니다. 관심상품은 회원과 상품 조합별로 중복 저장되지 않으며, 로그인하지 않은 사용자는 로그인 후 원래 상품 화면으로 돌아옵니다. 판매 종료·품절 상품은 목록에서 상태를 확인할 수 있습니다.

최고관리자(ADMIN)는 관리자 기능 전체와 직원/회원 권한을 관리합니다. `/admin/customers`에서 이름·아이디·이메일·휴대폰으로 회원을 검색하고 일반 소비자·관리 직원·최고관리자 권한별로 필터링할 수 있습니다. 회원 목록은 페이지 단위로 표시됩니다. 관리 직원(STAFF)은 재고·주문·배송·문의 처리와 상품 변경 요청을 할 수 있으며, 상품·옵션·카테고리 변경은 최고관리자가 승인하기 전까지 적용되지 않습니다. 최고관리자와 직원은 비밀번호 확인 후 계정에 등록된 인증 휴대폰으로 발송된 SMS 인증번호를 입력해야 로그인할 수 있습니다. 관리자·직원 권한 부여 전 회원가입 시 휴대폰 인증을 완료해야 합니다. SMS 인증 우회는 명시적으로 만든 로컬 테스트 계정에만 사용하며 운영 계정에는 적용하지 마세요. `/admin/security`는 운영 계정의 휴대폰 인증 상태를 보여 주고, 최고관리자만 `/admin/login-history`에서 로그인 IP·환경과 최근 90일 로그인 기록을 확인할 수 있습니다. IP는 기록 목적으로만 수집하며 IP 허용목록이나 IP 기반 로그인 차단은 사용하지 않습니다. 프록시 배포 시 `CLIENT_IP_HEADER`가 신뢰하는 프록시가 덮어쓴 헤더를 가리키도록 설정하고, 클라이언트가 직접 보낸 `X-Forwarded-For`를 신뢰하지 않도록 구성하세요. `/admin`에서 로그인이 필요하면 로그인 성공 후 관리자 화면으로 돌아옵니다.

### 회계 · 손익관리

최고관리자 전용 회계 화면은 `/admin/accounting`에 있습니다. 하위 화면은 주문별 손익, 상품·카테고리 손익, 월별/분기별/연간 정산표, 회계장부, 월 마감, 상품/옵션 원가, 비용, PG 정산, 변경 이력입니다. 기간 KPI는 직전 동일 길이 기간과 비교하며 상품·옵션 원가는 주문 시점 snapshot을 사용합니다. 상품 원가를 나중에 변경해도 과거 주문의 원가는 바뀌지 않습니다. 비용·원가·정산을 직접 보정할 때는 사유를 필수로 받고 변경자/수정 전후 값/시각을 감사 이력에 남깁니다. 기존 주문 원가는 상품별 손익 화면의 주문별 원가 보정으로 입력할 수 있습니다.

`/admin/accounting/pricing`에서는 전체 활성 상품, 카테고리, 검색 결과, 체크한 상품, 현재 원가 기준 마진 구간/적자 상품을 대상으로 옵션별 가격을 미리 계산할 수 있습니다. 가격 증감률·정액·직접 지정·목표 상품 마진율·마진율 %p 상승, 끝자리 정리, 최소 상품 마진 보호, 최대 인상폭을 지원합니다. Preview는 적용값과 변경 전 snapshot을 최대 20분 보관하며, 미리보기 생성 관리자 재확인 후 트랜잭션으로 일괄 반영하고, 현재값이 Preview와 일치하지 않으면 전체 적용을 중단합니다. 적용된 일괄 변경은 다른 최고관리자도 변경 이후 값이 그대로인 경우에만 전체 복구할 수 있습니다. 대상은 최대 5,000개 옵션, Preview 상세 표시는 최대 300개입니다.

`/admin/accounting/pricing/shipping`에서는 기본 배송비와 무료배송 기준을 Preview/적용/복구할 수 있습니다. 기존 주문의 청구 배송료는 주문 snapshot으로 유지되고 신규 주문의 서버 계산/장바구니/주문서에 저장된 기본 배송 정책을 씁니다. 제주·도서산간·반품·교환 금액은 변경 감사와 함께 정책 값으로 저장되지만, 현재 배송지 지역 판별이나 반품/교환 workflow에는 연결되지 않아 고객에게 실제 합산 청구하지 않습니다. 현재 데이터 모델에 브랜드·공급사·판매채널이나 상품별 배송 정책이 없으므로 해당 기준의 일괄 적용은 지원하지 않습니다.

월/분기/연간 표는 확인된 주문·비용으로 자동 집계되며 회계장부는 매출·할인·환불·원가·배송비·PG 수수료·운영비를 월별 drill-down합니다. 다운로드 CSV에는 집계 합계 행이 포함됩니다. 월 마감은 모든 결제 주문의 원가 snapshot, 실제 택배비, 실제 PG 수수료, 일치 정산 자료가 갖춰진 경우에만 원천 snapshot을 저장합니다. 마감 월의 회계 비용·원가·환불/배송비 보정 및 정산 수정은 API에서 차단되며, 마감 취소 사유는 감사 이력에 남습니다. 현재 역할 모델은 `CUSTOMER`/`STAFF`/`ADMIN`이며 `ADMIN`을 최고관리자로 취급합니다.

손익은 `상품 판매액 + 고객 배송비 - 주문 할인/쿠폰/포인트 - 기록된 환불액`을 순매출로, 상품/포장 원가·기록된 실제 택배비·PG 수수료·주문 변동비를 비용으로 계산합니다. PG 수수료 규칙은 추정치이며, 결제 기록의 실제 수수료가 있으면 실제값을 우선합니다. 원가, 택배 실비 또는 수수료가 없는 주문은 마진을 미산출 처리합니다. 상품별 배송비/수수료/마진은 상품 판매액 비중으로 배부한 추정치입니다. 기간별 조회는 최대 365일, 주문/비용 원천 조회는 각각 10,000건으로 제한되며 화면에서 원가 완전성을 확인하세요.

현재 결제 시스템에는 부분환불/취소, 광고 플랫폼, 택배 실비, 실제 PG 정산 API가 연결되어 있지 않습니다. 환불액·택배비·비용·실제 정산 자료는 외부 처리/자료 확인 후 수동 입력하며, 수동 환불 입력은 PG 결제나 주문 상태를 변경하지 않습니다. 반복 비용은 반복 여부만 기록하며 자동 발생하지 않습니다. 브랜드/공급사/판매채널 단위 선택과 상품별/지역별 배송 적용도 현재 DB에서 지원되지 않습니다. 수요량 유지 기준 가격 Preview는 최근 30일 판매량으로 계산한 참고 추정치이며 수요 탄력성, PG/채널 수수료 변동, 광고비, 환불을 가격 변경 효과로 예측하지 않습니다. 이 대시보드는 관리용 추정 분석으로 회계/세무 확정 자료가 아닙니다.

## 주문·결제·재고

가격은 DB의 활성 상품과 옵션으로 계산하며 클라이언트 가격은 받지 않습니다. 주문 시 상품명·옵션·SKU·단가 snapshot을 저장합니다. 기본 배송 정책은 상품 합계 5만원 이상 무료배송, 미만 3,500원으로 설정되어 있으며 최고관리자가 Preview를 거쳐 변경할 수 있습니다. 도서산간·지역 surcharge 자동 판별은 아직 구현하지 않았습니다.

### 제주 배송 여정

`/tracking`에서 회원은 주문번호 또는 운송장번호로 조회하고, 비회원은 주문번호/운송장번호와 가입 연락처를 함께 입력합니다. 회원 주문은 로그인 사용자 소유권을 서버에서 확인합니다. 마이페이지 주문내역의 **제주 배송 여정 보기** 버튼에서도 바로 열 수 있으며 `/tracking?demo=1`에서 실제 주문을 건드리지 않는 시연용 여정을 볼 수 있습니다. 조회 API는 연락처가 URL/브라우저 기록에 남지 않도록 same-origin POST를 사용합니다. 지도는 주문 상품 대표 이미지를 이동 마커로 사용하는 반응형 SVG이며, 주소는 광역 지역만 보여줍니다. 저장된 배송 이벤트와 단계별 타임라인은 택배사 조회 실패 시에도 사용할 수 있습니다.

실시간 택배사 연동은 브라우저가 아니라 서버에서 설정된 배송 조회 게이트웨이를 호출합니다. `CARRIER_TRACKING_API_URL`과 `CARRIER_TRACKING_API_TOKEN`을 설정하면 게이트웨이에 `{ "carrier": "택배사명", "trackingNumber": "운송장번호" }`를 POST합니다. 게이트웨이는 다음 공통 형식의 JSON을 반환해야 합니다. `events`의 `status`는 `PREPARING`, `PICKED_UP`, `LEFT_JEJU`, `IN_TRANSIT_SEA`, `ARRIVED_MAINLAND`, `HUB_PROCESSING`, `OUT_FOR_DELIVERY`, `DELIVERED` 중 하나이며 `occurredAt`은 timezone이 포함된 ISO 8601 시각입니다. 예: `{ "events": [{ "status": "IN_TRANSIT_SEA", "location": "제주항 출발", "description": "선박 이동 중", "occurredAt": "2026-10-07T18:40:00+09:00" }] }`. 조회 결과는 성공/실패 모두 3분간 캐시하고 배송 이벤트 로그로 저장합니다. 배송완료 이벤트는 주문과 송장 상태에도 반영됩니다. 관리자는 주문·배송 관리에서 8단계 상태를 직접 보정할 수 있으며 각 변경은 관리자 이벤트로 기록됩니다. 게이트웨이 주소가 없거나 호출이 실패하면 기존 주문·운송장 및 저장 이력을 표시하고 지연/미연동 상태를 사용자에게 알립니다. 실제 CJ대한통운·롯데·한진·우체국 API 계약, 게이트웨이 및 인증키는 운영자가 계약한 배송 조회 공급자에 맞게 구성해야 하며, 자격증명 없이는 실시간 택배사 연동을 활성화하지 않습니다.

Variant와 Inventory는 별도 모델입니다. 주문 생성은 Serializable 트랜잭션 안에서 조건부 재고 차감으로 재고를 예약하며 장바구니를 비웁니다. 주문 requestKey는 고유값으로 중복 생성을 방지합니다. 재고 변경 충돌은 최대 3회 시도합니다. 옵션 수정은 기존 재고를 덮어쓰지 않고 재고 관리의 원자적 증감으로 처리합니다.

Toss 결제창은 주문에 저장한 금액을 사용합니다. 승인 전에 소유자·금액·만료 및 PG 인증 결제 정보를 검증하고 paymentKey를 주문에 고정합니다. 임의 키만으로 재고가 승인 중 상태에 잠기지 않도록 PG 주문 조회를 먼저 수행합니다. PG 응답의 주문번호·paymentKey·금액·DONE 상태를 확인한 후 Payment 생성과 PAID 변경을 하나의 트랜잭션으로 반영합니다. 동일 주문의 고정 멱등키를 쓰며 Payment.orderId, Payment.paymentKey와 Order.confirmationKey에 고유 제약이 있습니다.

승인 타임아웃은 CONFIRMING 상태를 유지합니다. 사용자 또는 운영자가 임의 취소해 재고를 반환할 수 없습니다. 관리자 주문 관리에서 **PG 조회 및 승인 결과 동기화**로 DONE을 반영하거나 확정된 ABORTED·EXPIRED·CANCELED를 검증 후 취소·재고 반환합니다. 조회 실패나 진행 중 상태에는 재고를 반환하지 않습니다. 결제 완료 주문의 환불·부분취소 UI는 아직 구현하지 않았습니다.

승인 API 및 SDK는 [Toss API 문서](https://docs.tosspayments.com/reference)와 [JavaScript SDK 문서](https://docs.tosspayments.com/sdk/v2/js/environment)를 참고했습니다. 현재 카드 결제를 제공합니다. 다른 PG를 추가할 서버 인터페이스는 `src/lib/payment-service.ts`에 있습니다.

운영 스케줄러에서 매분 다음 명령을 실행하세요.

```bash
npm run orders:expire
```

만료된 PENDING 주문만 조건부 취소하여 예약 재고를 한 번 반환합니다. CONFIRMING은 제외합니다. 이 작업은 RequestLimit의 만료 데이터도 정리합니다. 실제 스케줄러 등록은 별도 설정이 필요합니다.

## 보안

관리자 페이지 각각과 변경 API에서 DB의 현재 ADMIN 권한을 확인합니다. JWT에 저장된 권한만 신뢰하지 않습니다. 회원 주문·배송지·문의는 회원 ID를 기준으로 조회합니다. 변경 API는 Origin과 서버 주소를 비교하고 입력은 Zod로 검증합니다. bcrypt cost 12와 UTF-8 72바이트 제한을 적용합니다. 로그인·가입·회원 API·결제 승인에는 DB 기반 요청 횟수 제한을 적용했습니다. 운영 리버스 프록시는 외부 Origin과 서버 request URL이 일치하도록 구성해야 합니다.

## 검증

```bash
npm run prisma:generate
npm run typecheck
npm run lint
npm run build
npm test
```

현재 환경에서 위 검증이 통과합니다. Next.js 빌드는 제한된 Windows 환경의 자식 프로세스 실행 문제 때문에 workerThreads 및 프로세스 내 TypeScript 검사를 사용합니다. 타입 검사 생략 설정은 없습니다.

Prisma가 이미 설치된 엔진을 다시 다운로드하려고 할 때는 PowerShell에서 설치된 엔진 경로를 지정할 수 있습니다.

```powershell
$env:PRISMA_SCHEMA_ENGINE_BINARY = Join-Path (Get-Location) 'node_modules/@prisma/engines/schema-engine-windows.exe'
$env:PRISMA_QUERY_ENGINE_LIBRARY = Join-Path (Get-Location) 'node_modules/@prisma/engines/query_engine-windows.dll.node'
npm run prisma:generate
```

`npm test`는 실제 서비스 모듈을 TypeScript로 변환하여 DB·PG 대역과 실행하는 단위 테스트입니다. 실제 PostgreSQL의 잠금·마이그레이션·동시성과 Toss 샌드박스 승인 테스트를 대체하지 않습니다. DB·PG 키 및 브라우저가 없는 환경에서 실거래와 시각적 모바일 검증은 수행하지 못했습니다.

## 판매 시작 전

실제 DB에 마이그레이션 적용, Toss 테스트 및 운영 키 설정, 관리자 생성, 만료 주문 스케줄러, HTTPS 배포와 백업, 실제 상품 사진·원산지·식품 표시사항, 판매자 및 사업자 정보, 약관·개인정보 처리방침·교환환불 정책을 확정해야 합니다. 현재 이전한 약관·개인정보처리방침은 원문 템플릿 상태이므로 실제 운영 기준으로 보완하고 법률 검토해야 합니다. 구현 및 남은 작업은 TASKS.md에 기록합니다.
