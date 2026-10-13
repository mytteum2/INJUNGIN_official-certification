import assert from 'node:assert/strict';
const base=process.env.SMOKE_URL??'http://localhost:3000';
for(const route of ['/','/products','/products/mandarin-jam','/categories/spread','/search?q=당근','/login','/signup','/policies','/policies/company','/policies/terms','/policies/privacy','/policies/faq','/story']){
 const response=await fetch(base+encodeURI(route));assert.equal(response.status,200,route);const html=await response.text();assert.ok(html.includes('헤이피피'),route+' current brand');console.log('OK 200',route);
}
const footerHtml=await (await fetch(base+'/')).text();const footerPolicyNav=footerHtml.match(/<nav class="footer-policy-links"[^>]*>[\s\S]*?<\/nav>/)?.[0];assert.ok(footerPolicyNav,'missing footer policy navigation');for(const [label,route] of [['회사소개','/policies/company'],['이용약관','/policies/terms'],['개인정보처리방침','/policies/privacy'],['이용안내','/policies'],['자주묻는질문(FAQ)','/policies/faq']]){assert.ok(footerPolicyNav.includes(label),'missing footer link: '+label);assert.ok(footerPolicyNav.includes(`href="${route}"`),'wrong internal route for: '+label);assert.ok(!footerPolicyNav.includes('hey-pp.store'),'footer policy navigation still points outside the site');}
for(const text of ['차윤미','63003 제주특별자치도 제주시 한경면 일주서로 4533-3 1층','188-48-01072','2025-제주한경-52','cha9344@naver.com','3510781221103'])assert.ok(footerHtml.includes(text),'missing footer business detail: '+text);
console.log('OK internal footer policy links and business information');
const termsHtml=await (await fetch(base+'/policies/terms')).text();assert.ok(!termsHtml.includes('표준약관 샘플'),'terms sample notice should be removed');assert.ok(termsHtml.includes('헤이피피(대표자 차윤미)'),'missing replaced terms company');assert.ok(termsHtml.includes('헤이피피 쇼핑몰'),'missing replaced terms mall');assert.ok(!termsHtml.includes('OO 회사')&&!termsHtml.includes('OO 사이버 몰')&&!termsHtml.includes('00 사이버몰'),'unreplaced terms placeholders');
const privacyHtml=await (await fetch(base+'/policies/privacy')).text();assert.ok(!privacyHtml.includes('샘플 서식'),'privacy sample notice should be removed');assert.ok(privacyHtml.includes('개인정보의 처리 목적'),'missing copied privacy content');assert.ok(privacyHtml.includes('헤이피피 개인정보처리방침'),'missing replaced privacy company');assert.ok(privacyHtml.includes('cha9344@naver.com'),'missing privacy contact email');assert.ok(!privacyHtml.includes('(주)○○○')&&!privacyHtml.includes('OOOO년 OO월 OO일'),'unreplaced privacy template placeholder');
const guideHtml=await (await fetch(base+'/policies')).text();assert.ok(guideHtml.includes('배송'),'missing copied guide content');
const companyHtml=await (await fetch(base+'/policies/company')).text();assert.ok(companyHtml.includes('188-48-01072'),'missing copied company information');for(const text of ['회사소개 정보','회사위치 정보','호스팅제공','카페24(주)'])assert.ok(!companyHtml.includes(text),'company page still includes removed content: '+text);
assert.ok(footerHtml.includes('https://www.ftc.go.kr/bizCommPop.do?wrkr_no=1884801072'),'wrong business verification URL');assert.ok(!footerHtml.includes('내 상품 오는 길'),'tracking link should not appear in footer');
const faqHtml=await (await fetch(base+'/policies/faq')).text();assert.ok(faqHtml.includes('쿠폰을 어떻게 사용하나요?'),'missing copied FAQ questions');assert.ok(faqHtml.includes('비회원 구매 가능한가요?'),'missing final copied FAQ question');
console.log('OK copied policy, company, guide, and FAQ content');
const navigationHtml=footerHtml.slice(footerHtml.indexOf('<nav'),footerHtml.indexOf('</nav>')+6);
const navOrder=['/categories/spread','/categories/juice','/categories/fresh','/categories/gift','/story'];
for(const route of navOrder)assert.ok(navigationHtml.includes(`href="${route}"`),'missing navigation link: '+route);
for(let index=1;index<navOrder.length;index++)assert.ok(navigationHtml.indexOf(`href="${navOrder[index]}"`)>navigationHtml.indexOf(`href="${navOrder[index-1]}"`),'navigation links are out of order');
const storyHtml=await (await fetch(base+'/story')).text();for(const text of ['제주의 작은 섬에서','피피콩','100% 원물','땅콩버터 만나보기'])assert.ok(storyHtml.includes(text),'missing brand story content: '+text);
for(const asset of ['/images/story/launch-banner.webp','/images/story/peanut-butter-points.webp','/images/story/pipikong-story.webp']){const response=await fetch(base+asset);assert.equal(response.status,200,'missing brand story image: '+asset);assert.ok(Number(response.headers.get('content-length'))<1_000_000,'brand story image should be optimized: '+asset);}
console.log('OK brand story navigation, content, and optimized images');
const loginHtml=await (await fetch(base+'/login')).text();for(const label of ['네이버로 로그인','카카오톡으로 로그인','Google로 로그인'])assert.ok(loginHtml.includes(label),'missing social login button: '+label);
const signupHtml=await (await fetch(base+'/signup')).text();for(const label of ['SNS 간편 회원가입','전체 동의','이용약관','만 14세 이상입니다. (필수)'])assert.ok(signupHtml.includes(label),'missing social signup consent: '+label);
console.log('OK social login and signup consent UI');
const productHtml=await (await fetch(base+'/products/mandarin-jam')).text();assert.ok(productHtml.includes('관심상품'),'missing product wishlist control');
assert.ok(productHtml.includes('상품 문의는 로그인 후 작성할 수 있습니다.'),'missing login prompt for product questions');
console.log('OK product wishlist control');
const trackingHtml=await (await fetch(base+'/tracking?demo=1')).text();assert.ok(trackingHtml.includes('뒤로가기'),'missing tracking back button');
const homeHtml=await (await fetch(base+'/')).text();assert.ok(!homeHtml.includes('뒤로가기'),'back button should not appear on the home page');
console.log('OK tracking back button and home page exclusion');
for(const route of ['/cart','/checkout','/mypage','/mypage/orders','/mypage/orders/history','/mypage/orders/receipts','/mypage/orders/test-order/receipt','/mypage/wishlist','/mypage/addresses','/mypage/inquiries','/mypage/reviews','/mypage/profile','/mypage/benefits','/mypage/payment-methods','/mypage/withdrawal','/admin','/admin/products','/admin/orders','/admin/inventory','/admin/customers','/admin/shipping','/admin/security','/admin/login-history','/admin/activity','/admin/account','/admin/accounting','/admin/accounting/orders','/admin/accounting/products','/admin/accounting/monthly','/admin/accounting/quarterly','/admin/accounting/annual','/admin/accounting/ledger','/admin/accounting/pricing','/admin/accounting/pricing/shipping','/admin/accounting/close']){
 const response=await fetch(base+route,{redirect:'manual'});assert.equal(response.status,307,route);assert.equal(response.headers.get('location'),route.startsWith('/admin')?'/login?callbackUrl=%2Fadmin':'/login');console.log('OK protected',route);
}
for(const route of ['/products/not-a-product','/categories/not-a-category']){const response=await fetch(base+route);assert.equal(response.status,404,route);}
for(const route of ['/api/shop/cart','/api/admin/product','/api/payments/confirm']){const response=await fetch(base+route,{method:'POST',headers:{origin:'https://attacker.example','Content-Type':'application/json'},body:'{}'});assert.equal(response.status,403,route);}
const asset=await fetch(base+'/images/mandarin-jam.svg');assert.equal(asset.status,200);assert.ok((await asset.text()).includes('제주 귤잼'));
console.log('HTTP smoke checks passed. Run with no DATABASE_URL and no authenticated cookie.');
