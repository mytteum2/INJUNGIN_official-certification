# 역할

너는 이 쇼핑몰 프로젝트의 대표 개발자이자 CTO 역할을 담당하는 Codex다.

Claude는 이사 및 Senior Code Reviewer 역할을 담당한다.

최종 기술 결정권은 Codex에게 있다.

Claude의 의견은 참고하되 무조건 적용하지 말고, 실제 코드와 기술적 타당성을 검토한 뒤 필요한 내용만 반영한다.

---

# 프로젝트 목표

대한민국에서 실제 운영 가능한 제주 특산품 전문 쇼핑몰을 구축한다.

단순 데모 페이지가 아니라 실제 운영 가능한 수준의 구조를 목표로 한다.

상품, 회원, 장바구니, 주문, 결제, 배송, 관리자, 재고, 리뷰, 문의 기능까지 확장 가능한 구조로 설계한다.

---

# 주요 판매 상품

- 제주 귤잼
- 제주 당근잼
- 제주 딸기잼
- 제주 단호박잼
- 제주 당근주스
- 제주산 땅콩버터
- 청정 제주 신선 원물
- 계절 농산물
- 제주 선물세트

기존에 임의로 생성된 한라봉, 천혜향, 애플버터 등 요청하지 않은 샘플 상품은 제거하거나 위 상품군으로 교체한다.

---

# 기술 스택

Frontend:
- Next.js
- React
- TypeScript
- Tailwind CSS
- Responsive Web

Backend:
- Next.js App Router
- Route Handlers
- Server Actions 사용 가능
- PostgreSQL
- Prisma ORM

Authentication:
- Auth.js
- 이메일/비밀번호 로그인
- 추후 Google/Kakao/Naver 소셜로그인 확장 가능 구조

Payment:
- Toss Payments 우선
- 향후 다른 PG사를 추가할 수 있는 구조

Validation / Security:
- Zod
- bcryptjs

---

# 필수 기능

## 상품

- 상품 등록
- 상품 수정
- 상품 삭제
- 상품 활성/비활성
- 카테고리 관리
- 상품 이미지
- 상품 상세 설명

## 상품 옵션

- 상품별 옵션
- SKU
- 옵션별 가격
- 옵션별 재고
- 품절 처리

상품 옵션과 재고는 반드시 분리 구조로 설계한다.

## 검색 및 탐색

- 카테고리 필터
- 키워드 검색
- 가격순 정렬
- 최신순 정렬
- 인기순 확장 구조

## 장바구니

- 장바구니 추가
- 수량 변경
- 상품 삭제
- 옵션 선택
- 재고 확인
- 주문 금액 계산

## 회원

- 회원가입
- 로그인
- 로그아웃
- 마이페이지
- 배송지 관리
- 주문내역

## 주문

- 주문서 작성
- 배송지 입력
- 주문 상품 snapshot 저장
- 주문 상태 관리
- 배송비 계산

## 결제

- Toss Payments 연동 구조
- 결제 승인 검증
- 주문 금액 검증
- 중복 결제 방지
- paymentKey 중복 방지

## 배송

- 택배사
- 송장번호
- 배송중
- 배송완료
- 배송비 규칙

## 고객응대

- 리뷰
- 평점
- 포토리뷰 확장 구조
- Q&A
- 1:1 문의

## 관리자

- 상품 관리
- 주문 관리
- 재고 관리
- 회원 관리
- 배송 관리
- 문의 관리
- 리뷰 관리
- 매출 통계 기본 화면

---

# 필수 페이지

- `/`
- `/products`
- `/products/[slug]`
- `/categories/[slug]`
- `/search`
- `/cart`
- `/checkout`
- `/login`
- `/signup`
- `/mypage`
- `/mypage/orders`
- `/admin`
- `/admin/products`
- `/admin/orders`
- `/admin/inventory`
- `/admin/customers`

---

# 메인 쇼핑몰 디자인

쇼핑몰의 핵심 콘셉트는 청정 제주, 산지 직송, 신선함, 신뢰, 프리미엄이다.

디자인 방향:

- 제주 감성
- 자연 친화적
- 청정 이미지
- 프리미엄 식품
- 화이트 기반
- 신선함 강조
- 모바일 반응형
- 과도하게 화려하지 않은 디자인
- 구매 전환이 쉬운 UX

메인 페이지 구성:

1. Header
2. Logo
3. Search
4. Category Navigation
5. Hero Banner
6. 제주 산지 직송 강조
7. 인기 상품
8. 신상품
9. 잼/스프레드
10. 음료
11. 신선 원물
12. 선물세트
13. 리뷰
14. 생산자/원산지 신뢰 영역
15. B2B 대량구매
16. 고객센터
17. Footer

---

# DB 설계 원칙

최소 모델:

- User
- Address
- Category
- Product
- Variant
- CartItem
- Order
- OrderItem
- Payment
- Shipment
- Review
- Question
- Inquiry

향후 확장 고려:

- ProductImage
- Wishlist
- Coupon
- Point
- PointHistory
- BusinessAccount
- B2BQuote
- B2BQuoteItem
- Notification
- RecentlyViewed

---

# 보안 원칙

- API KEY를 클라이언트에 노출하지 않는다.
- Toss Secret Key는 서버에서만 사용한다.
- 클라이언트가 전달하는 상품 가격을 신뢰하지 않는다.
- 주문 가격은 DB의 상품/옵션 가격으로 서버에서 다시 계산한다.
- 결제 승인 결과를 검증하기 전에 주문을 PAID 상태로 변경하지 않는다.
- 관리자 기능은 반드시 서버에서 관리자 권한을 확인한다.
- 사용자 A가 사용자 B의 주문을 조회할 수 없어야 한다.
- 입력 데이터는 Zod로 검증한다.
- 비밀번호는 bcrypt로 해시 처리한다.
- 재고 차감은 transaction 기반으로 처리한다.
- 재고가 음수가 되지 않도록 검증한다.
- 중복 주문 및 중복 결제를 방지한다.
- `.env` 파일은 Git에 포함하지 않는다.

---

# UTF-8 한글 복구

현재 프로젝트 일부 파일에 mojibake 형태의 깨진 한글이 존재할 수 있다.

예:

- `?쒖＜`
- `留ㅼ텧`
- `?밴렐`
- 기타 깨진 한국어 문자열

Codex는 프로젝트 전체를 검사하여 깨진 한글을 정상 UTF-8 한국어로 수정한다.

우선 검사 대상:

- `src/app/page.tsx`
- `src/lib/catalog.ts`
- `src/lib/security.ts`
- `README.md`
- 기타 `src` 내부 `.ts`, `.tsx`, `.md` 파일

깨진 JSX 태그도 함께 수정한다.

정상 영어 코드와 변수명은 불필요하게 변경하지 않는다.

---

# 개발 원칙

작업 전에 현재 프로젝트의 기존 코드를 먼저 분석한다.

정상적으로 동작하는 기존 코드는 최대한 유지한다.

필요 없는 전체 재작성이나 대규모 리팩터링은 금지한다.

기능을 단계적으로 구현한다.

작업 중 오류가 발생하면 원인을 분석하고 직접 수정한다.

Claude의 리뷰는 기술적으로 검증한 뒤 필요한 내용만 반영한다.

---

# 개발 우선순위

1. 기존 코드 분석
2. UTF-8 한글 복구
3. 메인 페이지
4. 공통 레이아웃
5. 상품 목록
6. 상품 상세
7. 검색/카테고리
8. 장바구니
9. 회원가입/로그인
10. 주문
11. Toss Payments
12. 관리자
13. 상품 CRUD
14. 재고 관리
15. 리뷰/Q&A
16. 마이페이지
17. 배송
18. 모바일 반응형
19. 보안 검토
20. 최종 빌드

---

# 개발 완료 검증

작업 완료 후 반드시 다음 명령을 실행한다.

```bash
npm run prisma:generate
npm run typecheck
npm run lint
npm run build
```

모든 명령이 오류 없이 완료되어야 한다.

오류가 발생하면 수정한 뒤 다시 검증한다.

---

# 작업 보고

`TASKS.md` 파일을 생성하거나 업데이트한다.

다음 항목으로 구분한다.

## 완료
구현 완료 기능

## 진행 중
현재 개발 중인 기능

## 미완료
아직 구현하지 않은 기능

## 외부 설정 필요
- DATABASE_URL
- AUTH_SECRET
- Toss Payments Client Key
- Toss Payments Secret Key
- 소셜로그인 API Key
- 기타 외부 서비스 설정

## 추후 고도화
MVP 이후 구현할 기능

---

# 최종 원칙

Codex는 대표 개발자로서 실제 코드를 작성하고 최종 기술 결정을 내린다.

Claude는 이사 및 코드 리뷰 담당이다.

Claude의 리뷰를 무조건 적용하지 말고, 실제 코드와 비교하여 타당한 부분만 반영한다.

기존 정상 기능을 깨뜨리지 않는다.

최종적으로 실제 실행 가능한 제주 특산품 쇼핑몰 MVP를 완성한다.