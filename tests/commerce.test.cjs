const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const zod=require('zod');
function load(file,dependencies,globals={}){
 const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const loadedModule={exports:{}};vm.runInNewContext(source,{module:loadedModule,exports:loadedModule.exports,require:name=>name==='server-only'?{}:dependencies[name]??require(name),process:{env:{TOSS_SECRET_KEY:'test-secret'}},Buffer,AbortSignal,Date,URL,Request,Response,TextDecoder,fetch,console,...globals},{filename:file});return loadedModule.exports;
}
function fixture({stock=5,quantity=2,price=12000,active=true}={}){
 const state={stock,cart:[{variantId:'v1',quantity,variant:{id:'v1',price,active,sku:'SKU-1',label:'200g',product:{name:'Original product',active:true}}}],orders:[],payments:[]};
 const tx={order:{findUnique:async({where})=>state.orders.find(o=>where.id?o.id===where.id:o.requestKey===where.requestKey)??null,findUniqueOrThrow:async({where})=>{const o=state.orders.find(o=>o.id===where.id);if(!o)throw Error('Not found');return {...o,payment:state.payments.find(p=>p.orderId===o.id)??null};},create:async({data})=>{const o={...data,id:'o'+(state.orders.length+1),status:'PENDING',items:data.items.create};state.orders.push(o);return o;},update:async({where,data})=>{const o=state.orders.find(o=>o.id===where.id);Object.assign(o,data);return o;},updateMany:async({where,data})=>{const o=state.orders.find(o=>o.id===where.id&&(!where.status||o.status===where.status)&&(!where.expiresAt?.gt||o.expiresAt>where.expiresAt.gt));if(!o)return {count:0};Object.assign(o,data);return {count:1};}},cartItem:{findMany:async()=>state.cart,deleteMany:async()=>{state.cart=[];}},inventory:{updateMany:async({where,data})=>{if(state.stock<where.stock.gte)return {count:0};state.stock-=data.stock.decrement;return {count:1};},update:async({data})=>{state.stock+=data.stock.increment;}},payment:{create:async({data})=>{if(state.payments.some(p=>p.paymentKey===data.paymentKey))throw Error('Unique paymentKey');state.payments.push(data);}},orderItem:{findMany:async()=>state.orders[0].items},accountingShippingPolicy:{findUniqueOrThrow:async()=>({baseFee:3500,freeThreshold:50000,jejuSurcharge:0,remoteSurcharge:0,returnFee:0,exchangeFee:0})}};
 tx.paymentFeeRule={findUnique:async()=>({rateBasisPoints:280,fixedFee:0})};let queue=Promise.resolve();const serial=work=>{const run=queue.then(async()=>{const snapshot=structuredClone(state);try{return await work(tx);}catch(e){Object.assign(state,snapshot);throw e;}});queue=run.catch(()=>{});return run;};
 const db={...tx,$transaction:serial};return {state,db,serial,tx};
}
const address={recipient:'Buyer',phone:'01012345678',postalCode:'12345',address:'Jeju address',deliveryRequest:'문 앞에 놓아주세요',requestKey:'test-key'};
function orderService(f){return load('src/lib/order-service.ts',{'./commerce':{serial:f.serial,shippingFee:n=>n>=50000?0:3500}});}
function paymentService(f,response,options={}){let calls=0;const service=load('src/lib/payment-service.ts',{'./db':{db:f.db},'./commerce':{serial:f.serial},zod},{fetch:async url=>{const confirmation=url.endsWith('/confirm');if(confirmation)calls++;if(options.timeout&&confirmation)throw Error('Network timeout');const result=confirmation?response:options.lookupResponse??(f.state.orders[0]?.status==='PENDING'?{...approved,status:'IN_PROGRESS'}:response);return {ok:true,json:async()=>result};}});return {...service,calls:()=>calls};}
async function pending(f){return orderService(f).createOrder('buyer',address);}
const approved={paymentKey:'pk1',orderId:'o1',totalAmount:27500,status:'DONE',method:'card',approvedAt:'2026-10-05T12:00:00+09:00'};
test('Prisma uses configured URL and replaces the cached client when settings change',()=>{
 const cache={};
 class Client { constructor(options){this.options=options;} }
 const connect=env=>load('src/lib/db.ts',{'@prisma/client':{PrismaClient:Client}},{globalThis:cache,process:{env:{NODE_ENV:'development',...env}}}).db;
 const unconfigured=connect({});
 const configured=connect({DATABASE_URL:'postgresql://localhost/test-one'});
 assert.notEqual(configured,unconfigured);
 assert.equal(configured.options.datasourceUrl,'postgresql://localhost/test-one');
 assert.equal(connect({DATABASE_URL:'postgresql://localhost/test-one'}),configured);
 const changed=connect({DATABASE_URL:'postgresql://localhost/test-two'});
 assert.notEqual(changed,configured);
 assert.equal(changed.options.datasourceUrl,'postgresql://localhost/test-two');
});
test('popular ranking retains historical sales of inactive options',async()=>{
 const db={orderItem:{groupBy:async()=>[{variantId:'retired',_sum:{quantity:12}},{variantId:'current',_sum:{quantity:3}}]},variant:{findMany:async()=>[{id:'retired',productId:'p1'},{id:'current',productId:'p2'}]}};
 const catalog=load('src/lib/catalog.ts',{'./db':{db},'./product-media':load('src/lib/product-media.ts',{}),'./format':{won:n=>`${n}원`}},{process:{env:{DATABASE_URL:'test-db'}}});
 const products=[{id:'p2',variants:[{id:'current'}]},{id:'p1',variants:[{id:'replacement'}]}];
 const ranked=await catalog.popularProducts(products);
 assert.deepEqual(Array.from(ranked,p=>p.id),['p1','p2']);
 assert.deepEqual(products.map(p=>p.id),['p2','p1']);
});
test('order uses DB price and snapshots per-option costs and category at purchase time',async()=>{const f=fixture();f.state.cart[0].variant={...f.state.cart[0].variant,purchaseCost:4000,manufacturingCost:null,packagingCost:null,additionalCost:null,costEffectiveAt:null,product:{...f.state.cart[0].variant.product,purchaseCost:3500,manufacturingCost:500,packagingCost:700,additionalCost:100,category:{name:'잼 · 스프레드'}}};const o=await pending(f);assert.equal(o.amount,27500);assert.equal(o.shippingFee,3500);assert.equal(o.items[0].sku,'SKU-1');assert.equal(o.items[0].price,12000);assert.equal(o.deliveryRequest,'문 앞에 놓아주세요');assert.equal(f.state.stock,3);assert.equal(f.state.cart.length,0);f.state.stock=0;assert.equal(o.items[0].name,'Original product');assert.equal(o.items[0].purchaseCostSnapshot,4000);assert.equal(o.items[0].manufacturingCostSnapshot,500);assert.equal(o.items[0].packagingCostSnapshot,700);assert.equal(o.items[0].additionalCostSnapshot,100);assert.equal(o.items[0].categoryNameSnapshot,'잼 · 스프레드');assert.equal(o.costSnapshotComplete,true);});
test('free shipping applies at 50000',async()=>{const f=fixture({price:25000});const o=await pending(f);assert.equal(o.amount,50000);assert.equal(o.shippingFee,0);});
test('oversized order rolls back all reservations and preserves cart',async()=>{const f=fixture({stock:99,quantity:99,price:10000000});f.state.cart.push({...structuredClone(f.state.cart[0]),variantId:'v2'},{...structuredClone(f.state.cart[0]),variantId:'v3'});f.state.stock=297;await assert.rejects(pending(f),/주문 가능 금액/);assert.equal(f.state.stock,297);assert.equal(f.state.orders.length,0);assert.equal(f.state.cart.length,3);});
test('insufficient stock leaves cart and inventory intact',async()=>{const f=fixture({stock:1});await assert.rejects(pending(f));assert.equal(f.state.stock,1);assert.equal(f.state.orders.length,0);assert.equal(f.state.cart.length,1);});
test('inactive option cannot be ordered',async()=>{const f=fixture({active:false});await assert.rejects(pending(f));assert.equal(f.state.stock,5);});
test('duplicate requests return one order and reserve once',async()=>{const f=fixture();const service=orderService(f);const [a,b]=await Promise.all([service.createOrder('buyer',address),service.createOrder('buyer',address)]);assert.equal(a.id,b.id);assert.equal(f.state.orders.length,1);assert.equal(f.state.stock,3);});
test('request key belonging to another user is rejected',async()=>{const f=fixture();await pending(f);await assert.rejects(orderService(f).createOrder('other',address));});
test('cancel is idempotent and returns stock once',async()=>{const f=fixture();await pending(f);const service=load('src/lib/commerce.ts',{'./db':{db:f.db},'@prisma/client':require('@prisma/client')});await service.cancelOrder('o1','buyer');await service.cancelOrder('o1','buyer');assert.equal(f.state.stock,5);assert.equal(f.state.orders[0].status,'CANCELLED');});
test('other user cannot cancel an order',async()=>{const f=fixture();await pending(f);const service=load('src/lib/commerce.ts',{'./db':{db:f.db},'@prisma/client':require('@prisma/client')});await assert.rejects(service.cancelOrder('o1','other'));assert.equal(f.state.stock,3);});
test('approval verifies owner before contacting PG',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved);await assert.rejects(p.confirmPayment('other',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(p.calls(),0);});
test('client amount mismatch is rejected before PG',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved);await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:1}));assert.equal(p.calls(),0);});
test('valid approval persists payment and marks PAID',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved);await p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500});assert.equal(f.state.orders[0].status,'PAID');assert.equal(f.state.payments.length,1);});
test('repeat approval does not contact PG or persist twice',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved);const input={orderId:'o1',paymentKey:'pk1',amount:27500};await p.confirmPayment('buyer',input);await p.confirmPayment('buyer',input);assert.equal(p.calls(),1);assert.equal(f.state.payments.length,1);});
test('PG amount mismatch never marks PAID',async()=>{const f=fixture();await pending(f);const p=paymentService(f,{...approved,totalAmount:1});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(f.state.orders[0].status,'CONFIRMING');assert.equal(f.state.payments.length,0);});
test('PG paymentKey mismatch never marks PAID',async()=>{const f=fixture();await pending(f);const p=paymentService(f,{...approved,paymentKey:'wrong'});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(f.state.payments.length,0);});
test('unconfirmed PG result never marks PAID',async()=>{const f=fixture();await pending(f);const p=paymentService(f,{...approved,status:'IN_PROGRESS'});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(f.state.orders[0].status,'CONFIRMING');});
test('network timeout preserves reservation and confirmation key',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved,{timeout:true});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(f.state.orders[0].status,'CONFIRMING');assert.equal(f.state.orders[0].confirmationKey,'pk1');assert.equal(f.state.stock,3);});
test('CONFIRMING order rejects different key without PG request',async()=>{const f=fixture();await pending(f);Object.assign(f.state.orders[0],{status:'CONFIRMING',confirmationKey:'locked'});const p=paymentService(f,approved);await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(p.calls(),0);});
test('expired order cannot start approval',async()=>{const f=fixture();await pending(f);f.state.orders[0].expiresAt=new Date(0);const p=paymentService(f,approved);await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(p.calls(),0);});
test('PG lookup recovers approved order after interrupted callback',async()=>{const f=fixture();await pending(f);Object.assign(f.state.orders[0],{status:'CONFIRMING',confirmationKey:'pk1'});await paymentService(f,approved).reconcilePayment('o1');assert.equal(f.state.orders[0].status,'PAID');assert.equal(f.state.stock,3);});
test('terminal PG failure returns reserved inventory',async()=>{const f=fixture();await pending(f);Object.assign(f.state.orders[0],{status:'CONFIRMING',confirmationKey:'pk1'});const p=paymentService(f,{...approved,status:'EXPIRED',method:null,approvedAt:null});await p.reconcilePayment('o1');assert.equal(f.state.stock,5);assert.equal(f.state.orders[0].status,'CANCELLED');});
test('uncertain PG lookup never releases stock',async()=>{const f=fixture();await pending(f);Object.assign(f.state.orders[0],{status:'CONFIRMING',confirmationKey:'pk1'});await assert.rejects(paymentService(f,{...approved,status:'IN_PROGRESS'}).reconcilePayment('o1'));assert.equal(f.state.stock,3);});
const adminRouteDependencies=()=>{
 const activities=[];
 return {
 'next/server':{NextResponse:Response},
 '@/lib/db':{db:{adminActivityLog:{create:async({data})=>{activities.push(data);}}}},
 '@/lib/security':{currentUser:async()=>({id:'manager-1',role:'ADMIN'})},
 '@/lib/payment-service':{},
 '@/lib/commerce':{},
 '@/lib/admin-ip':{clientIp:()=>null,normalizeIp:()=>null},
 '@/lib/admin-product-changes':{requestOrApplyProductChange:async()=>({approved:true}),reviewProductChange:async()=>{}},
 '@/lib/admin-activity':{AdminActivityLogError:class extends Error{},recordAdminActivity:async data=>{activities.push(data);}},
 '@/lib/catalog':{clearCatalogCache:()=>{}},
 'node:net':require('node:net'),
 zod,
 activities,
 };};
test('cross origin admin mutation is rejected before authorization',async()=>{let calls=0;const dependencies=adminRouteDependencies();dependencies['@/lib/security']={currentUser:async()=>{calls++;}};const route=load('src/app/api/admin/[action]/route.ts',dependencies);const res=await route.POST(new Request('http://localhost:3000/api/admin/product',{method:'POST',headers:{origin:'https://attacker.example'},body:'{}'}),{params:Promise.resolve({action:'product'})});assert.equal(res.status,403);assert.equal(calls,0);});
test('admin endpoint enforces server-side admin authorization',async()=>{let requestedAdmin;const dependencies=adminRouteDependencies();dependencies['@/lib/security']={currentUser:async admin=>{requestedAdmin=admin;throw Error('접근 권한이 없습니다.');}};const route=load('src/app/api/admin/[action]/route.ts',dependencies);const res=await route.POST(new Request('http://localhost:3000/api/admin/product',{method:'POST',headers:{origin:'http://localhost:3000'},body:'{}'}),{params:Promise.resolve({action:'product'})});assert.equal(requestedAdmin,true);assert.equal(res.status,403);});
test('staff cannot invoke admin-only APIs but product changes are queued for approval',async()=>{
 let applyCalls=0;let requestCalls=0;
 const dependencies=adminRouteDependencies();
 dependencies['@/lib/security']={currentUser:async()=>({id:'staff-1',role:'STAFF'})};
 dependencies['@/lib/admin-product-changes']={
  requestOrApplyProductChange:async(role,userId,kind,payload)=>{requestCalls++;assert.equal(role,'STAFF');assert.equal(userId,'staff-1');assert.equal(kind,'PRODUCT');assert.equal(payload.name,'제주 귤잼');return {approved:false,requestId:'change-1'};},
  reviewProductChange:async()=>{applyCalls++;},
 };
 dependencies['@/lib/payment-service']={reconcilePayment:async()=>{applyCalls++;}};
 const route=load('src/app/api/admin/[action]/route.ts',dependencies);
 const submit=action=>route.POST(new Request(`http://localhost:3000/api/admin/${action}`,{method:'POST',headers:{origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify({slug:'jeju-tangerine-jam',name:'제주 귤잼',description:'신선한 제주 귤로 만든 잼입니다.',image:'/images/mandarin-jam.svg',categoryId:'cat-1',active:true})}),{params:Promise.resolve({action})});
 const denied=await submit('reconcile');
 assert.equal(denied.status,403);
 const queued=await submit('product');
 assert.equal(queued.status,200);
 assert.equal(requestCalls,1);
 assert.equal(applyCalls,0);
 assert.equal(dependencies.activities.at(-1).action,'상품 변경 승인 요청');
 assert.equal(dependencies.activities.at(-1).actorId,'staff-1');
});
test('staff can request product changes but only admin approval applies them',async()=>{
 const state={requests:[],categories:[]};
 const tx={
  adminProductChange:{
   create:async({data})=>{const request={id:`change-${state.requests.length+1}`,status:'PENDING',...data};state.requests.push(request);return request;},
   findUniqueOrThrow:async({where})=>state.requests.find(request=>request.id===where.id),
   updateMany:async({where,data})=>{const request=state.requests.find(item=>item.id===where.id&&item.status===where.status);if(!request)return {count:0};Object.assign(request,data);return {count:1};},
  },
  category:{upsert:async({create})=>state.categories.push(create)},
 };
 const db={...tx,$transaction:async work=>work(tx)};
 const prisma={TransactionIsolationLevel:{Serializable:'Serializable'}};
 const changes=load('src/lib/admin-product-changes.ts',{'server-only':{},'@prisma/client':{Prisma:prisma},'./db':{db},zod});
 const request=await changes.requestOrApplyProductChange('STAFF','staff-1','CATEGORY',{slug:'gift-boxes',name:'선물세트'});
 assert.equal(request.approved,false);
 assert.equal(state.categories.length,0);
 await changes.reviewProductChange(request.requestId,true,'admin-1');
 assert.equal(state.categories.length,1);
 assert.equal(state.categories[0].slug,'gift-boxes');
 assert.equal(state.requests[0].status,'APPROVED');
 await assert.rejects(changes.reviewProductChange(request.requestId,true,'admin-1'),/이미 처리된/);
});
test('admin product update preserves SKU-to-product association',async()=>{
 let updated=false;
 const tx={variant:{findUniqueOrThrow:async()=>({id:'v1',productId:'original'}),update:async()=>{updated=true;}}};
 const db={$transaction:async work=>work(tx)};
 const changes=load('src/lib/admin-product-changes.ts',{'server-only':{},'@prisma/client':{Prisma:{TransactionIsolationLevel:{Serializable:'Serializable'}}},'./db':{db},zod});
 await assert.rejects(changes.requestOrApplyProductChange('ADMIN','admin-1','VARIANT',{id:'v1',productId:'different',sku:'SKU-1',label:'200g',price:12000,active:true}),/다른 상품으로 이동할 수 없습니다/);
 assert.equal(updated,false);
});
test('admin login IP extraction normalizes proxy address and ignores untrusted forwarding by default',async()=>{
 const ip=load('src/lib/admin-ip.ts',{'node:net':require('node:net')},{process:{env:{CLIENT_IP_HEADER:'x-real-ip',NODE_ENV:'production'}}});
 assert.equal(ip.normalizeIp('::ffff:192.0.2.10'),'192.0.2.10');
 assert.equal(ip.clientIp(new Headers({'x-real-ip':'198.51.100.5','x-forwarded-for':'192.0.2.10'})),'198.51.100.5');
 assert.equal(ip.clientIp(new Headers({'x-forwarded-for':'192.0.2.10'})),null);
});
test('login reports a wrong password only for an existing password account',async()=>{
 let storedUser={id:'customer-1',accountId:'shopper',email:null,name:'Shopper',role:'CUSTOMER',passwordHash:'hash'};
 let compareResult=false;
 let providers;
 class CredentialsSignin extends Error {}
 function nextAuth(config){providers=config.providers;return {handlers:{},auth:async()=>{},signIn:async()=>{},signOut:async()=>{}};}
 nextAuth.CredentialsSignin=CredentialsSignin;
 load('src/auth.ts',{
  'next-auth':nextAuth,
  'next-auth/providers/credentials':config=>({...config,id:'credentials'}),
  'next-auth/providers/google':config=>config,
  'next-auth/providers/kakao':config=>config,
  'next-auth/providers/naver':config=>config,
  'bcryptjs':{compare:async()=>compareResult},
  'next/headers':{cookies:async()=>({}),headers:async()=>new Headers()},
  'node:net':require('node:net'),
  '@/lib/db':{db:{user:{findFirst:async()=>storedUser,findUnique:async()=>null}}},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
  '@/lib/admin-ip':{clientIp:()=> '192.0.2.10'},
  '@/lib/account-service':{consumeAdminLoginVerification:async()=>({id:'customer-1'})},
  '@/lib/social-auth':{authenticateSocialAccount:async()=>({kind:'ACCOUNT_EXISTS'}),socialConsentCookieName:()=>'',socialProviders:['google','kakao','naver'],verifySocialConsentToken:()=>null},
  zod,
 },{process:{env:{DATABASE_URL:'postgresql://localhost/test'}},Buffer,URL,Request,Headers});
 const credentials=providers.find(provider=>provider.id==='credentials');
 const request=new Request('http://localhost:3000/api/auth/callback/credentials');
 const wrongPassword=await credentials.authorize({accountId:'shopper',password:'wrong-password'},request).catch(error=>error);
 assert.ok(wrongPassword instanceof CredentialsSignin);
 assert.equal(wrongPassword.code,'incorrect_password');
 storedUser=null;
 assert.equal(await credentials.authorize({accountId:'unknown',password:'wrong-password'},request),null);
 storedUser={id:'customer-1',accountId:'shopper',email:null,name:'Shopper',role:'CUSTOMER',passwordHash:'hash'};
 compareResult=true;
 assert.equal((await credentials.authorize({accountId:'shopper',password:'correct-password',adminChallengeId:'undefined',adminCode:'undefined'},request)).id,'customer-1');
});
test('administrator and staff sign-in requires SMS except for explicit test accounts and records success',async()=>{
 let storedUser={id:'operator-1',accountId:'operator',email:null,name:'Operator',role:'STAFF',passwordHash:'hash',phone:'01012345678',phoneVerifiedAt:new Date(),adminLoginOtpSkip:false};
 const logins=[];
 let consumeCalls=0;
 let compareResult=true;
 let providers;
 class CredentialsSignin extends Error {}
 function nextAuth(config){providers=config.providers;return {handlers:{},auth:async()=>{},signIn:async()=>{},signOut:async()=>{}};}
 nextAuth.CredentialsSignin=CredentialsSignin;
 load('src/auth.ts',{
  'next-auth':nextAuth,
  'next-auth/providers/credentials':config=>({...config,id:'credentials'}),
  'next-auth/providers/google':config=>config,
  'next-auth/providers/kakao':config=>config,
  'next-auth/providers/naver':config=>config,
  'bcryptjs':{compare:async()=>compareResult},
  'next/headers':{cookies:async()=>({})},
  'node:net':require('node:net'),
  '@/lib/db':{db:{
   user:{findFirst:async()=>storedUser,findUnique:async()=>null},
   adminLoginHistory:{create:async({data})=>logins.push(data),deleteMany:async()=>{}},
  }},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
  '@/lib/admin-ip':{clientIp:()=> '192.0.2.4'},
  '@/lib/account-service':{consumeAdminLoginVerification:async input=>{consumeCalls++;assert.equal(input.userId,'operator-1');if(input.code!=='123456')throw Error('invalid code');return {id:input.userId};}},
  '@/lib/social-auth':{authenticateSocialAccount:async()=>({kind:'ACCOUNT_EXISTS'}),socialConsentCookieName:()=>'',socialProviders:['google','kakao','naver'],verifySocialConsentToken:()=>null},
  zod,
 },{process:{env:{DATABASE_URL:'postgresql://localhost/test'}},Buffer,URL,Request,Headers});
 const credentials=providers.find(provider=>provider.id==='credentials');
 const request=new Request('http://localhost:3000/api/auth/callback/credentials',{headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}});
 assert.equal(await credentials.authorize({accountId:'operator',password:'correct-password'},request),null);
 assert.equal(consumeCalls,0);
 const invalid=await credentials.authorize({accountId:'operator',password:'correct-password',adminChallengeId:'d9428888-122b-4f0e-a3eb-997b84b0b3f6',adminCode:'000000'},request).catch(error=>error);
 assert.ok(invalid instanceof CredentialsSignin);
 assert.equal(invalid.code,'admin_verification_invalid');
 assert.equal(logins.length,0);
 const authenticated=await credentials.authorize({accountId:'operator',password:'correct-password',adminChallengeId:'d9428888-122b-4f0e-a3eb-997b84b0b3f6',adminCode:'123456'},request);
 assert.equal(authenticated.id,'operator-1');
 assert.equal(logins.length,1);
 assert.equal(logins[0].ip,'192.0.2.4');
 assert.equal(logins[0].environment,'PC');
 storedUser={...storedUser,adminLoginOtpSkip:true,phone:null,phoneVerifiedAt:null};
 assert.equal((await credentials.authorize({accountId:'operator',password:'correct-password',adminChallengeId:'undefined',adminCode:'undefined'},request)).id,'operator-1');
 assert.equal(logins.length,2);
});
test('admin login SMS start sends only after valid credentials and requires a verified phone',async()=>{
 let user={id:'staff-1',passwordHash:'hash',role:'STAFF',adminLoginOtpSkip:false,phone:'01012345678',phoneVerifiedAt:new Date()};
 let verificationCalls=0;
 let compareResult=true;
 class AccountError extends Error{constructor(message,status=400){super(message);this.status=status;}}
 const route=load('src/app/api/admin-auth/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  'bcryptjs':{compare:async()=>compareResult},
  zod,
  '@/lib/db':{db:{user:{findFirst:async()=>user}}},
  '@/lib/admin-ip':{clientIp:()=> '192.0.2.4'},
  '@/lib/account-service':{AccountError,requestAdminLoginVerification:async(id,ip)=>{verificationCalls++;assert.equal(id,'staff-1');assert.equal(ip,'192.0.2.4');if(!user.phoneVerifiedAt)throw new AccountError('휴대폰 인증 필요',403);return {challengeId:'d9428888-122b-4f0e-a3eb-997b84b0b3f6',maskedPhone:'010-****-5678'};}},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
 },{process:{env:{DATABASE_URL:'postgresql://localhost/test'}},Buffer});
 const send=()=>route.POST(new Request('http://localhost:3000/api/admin-auth/start',{method:'POST',headers:{origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify({accountId:'staff',password:'correct-password'})}),{params:Promise.resolve({action:'start'})});
 let response=await send();
 assert.deepEqual(JSON.parse(await response.text()),{requiresSms:true,challengeId:'d9428888-122b-4f0e-a3eb-997b84b0b3f6',maskedPhone:'010-****-5678'});
 user={...user,adminLoginOtpSkip:true};
 response=await send();
 assert.deepEqual(JSON.parse(await response.text()),{requiresSms:false});
 user={...user,adminLoginOtpSkip:false,phoneVerifiedAt:null};
 response=await send();
 assert.equal(response.status,403);
 assert.equal(verificationCalls,2);
});
test('unauthenticated admin page preserves its destination through login',async()=>{
 const pageUser=load('src/lib/page-user.ts',{
  '@/auth':{auth:async()=>null},
  './db':{db:{}},
  'next/navigation':{redirect:url=>{throw Error(`REDIRECT:${url}`);}},
  'next/headers':{headers:async()=>new Headers()},
 },{process:{env:{DATABASE_URL:'postgresql://localhost/test'}}});
 await assert.rejects(pageUser.pageUser(true),/REDIRECT:\/login\?callbackUrl=%2Fadmin/);
});

test('fabricated paymentKey cannot lock inventory indefinitely',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved,{lookupResponse:{...approved,paymentKey:'actual-pg-key',status:'IN_PROGRESS'}});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'fabricated',amount:27500}));assert.equal(f.state.orders[0].status,'PENDING');assert.equal(p.calls(),0);});
test('PG authentication amount mismatch is rejected before locking',async()=>{const f=fixture();await pending(f);const p=paymentService(f,approved,{lookupResponse:{...approved,totalAmount:1,status:'IN_PROGRESS'}});await assert.rejects(p.confirmPayment('buyer',{orderId:'o1',paymentKey:'pk1',amount:27500}));assert.equal(f.state.orders[0].status,'PENDING');});

test('accounting derives transparent net sales, cost, margin and excludes incomplete order profit',()=>{
 const accounting=load('src/lib/accounting.ts',{'./db':{db:{}}},{process:{env:{}}});
 const makeOrder=complete=>({
  id:'order-1',createdAt:new Date('2026-10-08T10:00:00Z'),status:'DELIVERED',amount:33500,shippingFee:3500,
  discountAmount:1000,couponAmount:0,pointUsed:500,costSnapshotComplete:complete,
  items:[{price:15000,quantity:2,purchaseCostSnapshot:complete?4000:null,manufacturingCostSnapshot:complete?500:null,packagingCostSnapshot:complete?700:null,additionalCostSnapshot:complete?100:null}],
  payment:{estimatedFee:800,actualFee:null},
  accounting:{actualShippingCost:4200,jejuShippingCost:1000,remoteShippingCost:0,returnShippingCost:0,exchangeShippingCost:0,platformFee:300,otherVariableCost:200,refundedAmount:2000,refundCostReturned:500},
 });
 const complete=accounting.orderProfitability(makeOrder(true));
 assert.equal(complete.grossSales,30000);
 assert.equal(complete.netSales,30000);
 assert.equal(complete.productCost,9200);
 assert.equal(complete.packagingCost,1400);
 assert.equal(complete.totalCost,16600);
 assert.equal(complete.margin,13400);
 const incomplete=accounting.orderProfitability(makeOrder(false));
 assert.equal(incomplete.totalCost,null);
 assert.equal(incomplete.margin,null);
 assert.equal(incomplete.marginRate,null);
});
test('accounting period ranges handle yesterday and cap custom ranges at one year',()=>{
 const accounting=load('src/lib/accounting.ts',{'./db':{db:{}}},{process:{env:{}}});
 const now=new Date('2026-10-08T12:00:00.000Z');
 const yesterday=accounting.resolveAccountingPeriod('yesterday',undefined,undefined,now);
 assert.equal(yesterday.from.toISOString(),'2026-10-07T00:00:00.000Z');
 assert.equal(yesterday.to.toISOString(),'2026-10-07T23:59:59.999Z');
 const custom=accounting.resolveAccountingPeriod('custom','2020-01-01','2026-10-08',now);
 assert.equal(custom.from.toISOString(),'2025-10-09T00:00:00.000Z');
});
test('bulk prices round safely, target margins, and protect prices upward',()=>{
 const pricing=load('src/lib/bulk-pricing.ts',{});
 assert.equal(pricing.roundPrice(23428,'100'),23400);
 assert.equal(pricing.roundPriceUp(23428,'500'),23500);
 assert.equal(pricing.roundPrice(31242,'ending900'),31900);
 assert.equal(pricing.nextBulkPrice({price:25000,cost:20000,operation:'margin',amount:25,rounding:'none'}),Math.ceil(20000/0.75));
 const raised=pricing.nextBulkPrice({price:25000,cost:20000,operation:'margin-increase',amount:5,rounding:'none'});
 assert.ok(Math.abs(pricing.costMargin(raised,20000)-25)<0.01);
 const protectedPrice=pricing.roundPriceUp(20000/(1-0.15),'100');
 assert.ok(pricing.costMargin(protectedPrice,20000)>=15);
});
test('shipping price calculation follows the persisted checkout policy values',()=>{
 const commerce=load('src/lib/commerce.ts',{'./db':{db:{}},'@prisma/client':require('@prisma/client')});
 assert.equal(commerce.shippingFee(32000,{baseFee:4000,freeThreshold:70000}),4000);
 assert.equal(commerce.shippingFee(70000,{baseFee:4000,freeThreshold:70000}),0);
});

test('account contact normalization and masking avoid returning raw account identifiers',()=>{
 const {normalizeContact,maskAccountId}=load('src/lib/account-utils.ts',{});
 assert.equal(normalizeContact('email','  Name@Example.com '),'name@example.com');
 assert.equal(normalizeContact('phone','010-1234-5678'),'01012345678');
 assert.equal(maskAccountId('member_42'),'me*******');
 assert.equal(maskAccountId('member@example.com'),'me****@example.com');
});

test('signup OTP is stored as a secret hash, expires, records consents, and cannot be replayed',async()=>{
 const state={challenge:null,user:null,sentCode:''};
 const db={
  user:{findFirst:async()=>null,create:async({data})=>{state.user=data;return{id:'new-user'};}},
  verificationCode:{
   deleteMany:async()=>({count:0}),
   updateMany:async({data})=>{if(state.challenge&&data.consumedAt)state.challenge.consumedAt=data.consumedAt;if(state.challenge&&data.attempts)state.challenge.attempts+=data.attempts.increment;return{count:state.challenge?1:0};},
   create:async({data})=>{state.challenge={attempts:0,consumedAt:null,...data};},
   findUnique:async()=>state.challenge,
  },
  $transaction:async work=>work(db),
 };
 const service=load('src/lib/account-service.ts',{
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  './email-provider':{sendEmail:async({text})=>{state.sentCode=text.match(/\b\d{6}\b/)[0];}},
  './sms-provider':{sendSms:async()=>{}},
  './account-utils':load('src/lib/account-utils.ts',{}),
  'bcryptjs':{hash:async value=>`hashed:${value}`},
  '@prisma/client':require('@prisma/client'),
  'node:crypto':require('node:crypto'),
  zod,
 },{process:{env:{AUTH_SECRET:'a'.repeat(40)}},Buffer});
 const {challengeId}=await service.requestVerification({type:'email',value:'New@Example.com',purpose:'SIGNUP',ip:'127.0.0.1'});
 assert.notEqual(state.challenge.codeHash,state.sentCode);
 assert.notEqual(state.challenge.contactHash,'new@example.com');
 const wrongCode=state.sentCode==='000000'?'000001':'000000';
 await assert.rejects(service.completeSignup({
  challengeId,code:wrongCode,type:'email',contact:'new@example.com',accountId:'member_1',name:'New Member',
  password:'long enough password',termsAccepted:true,privacyAccepted:true,age14Attested:true,
  marketingConsent:false,emailConsent:false,smsConsent:false,pushConsent:false,ip:'127.0.0.1',
 }),/인증번호가 올바르지 않습니다/);
 assert.equal(state.challenge.attempts,1);
 await service.completeSignup({
  challengeId,code:state.sentCode,type:'email',contact:'new@example.com',accountId:'member_1',name:'New Member',
  password:'long enough password',termsAccepted:true,privacyAccepted:true,age14Attested:true,
  marketingConsent:true,emailConsent:true,smsConsent:false,pushConsent:false,ip:'127.0.0.1',
 });
 assert.equal(state.user.email,'new@example.com');
 assert.equal(state.user.phone,null);
 assert.ok(state.user.emailVerifiedAt instanceof Date);
 assert.ok(state.user.termsAcceptedAt instanceof Date);
 assert.equal(state.user.marketingConsent,true);
 await assert.rejects(service.completeSignup({
  challengeId,code:state.sentCode,type:'email',contact:'new@example.com',accountId:'member_1',name:'New Member',
  password:'long enough password',termsAccepted:true,privacyAccepted:true,age14Attested:true,
  marketingConsent:false,emailConsent:false,smsConsent:false,pushConsent:false,ip:'127.0.0.1',
 }),/만료되었거나 사용할 수 없습니다/);
});

test('Bburio SMS obtains a Basic token then sends one SMS with Bearer auth and a unique refKey',async()=>{
 const calls=[];
 const providerModule=load('src/lib/sms-provider.ts',{'node:crypto':require('node:crypto'),zod});
 const provider=new providerModule.BburioSmsProvider({account:'demo-account',apiKey:'demo-key',senderNumber:'010-1111-2222'},async(url,init)=>{
  calls.push({url,init});
  return url.endsWith('/v1/token')
   ? new Response(JSON.stringify({token:'access-token-secret'}),{status:200,headers:{'Content-Type':'application/json'}})
   : new Response(JSON.stringify({code:'200',requestId:'provider-id'}),{status:200,headers:{'Content-Type':'application/json'}});
 });
 await provider.send({to:'010-1234-5678',text:'인증번호는 123456 입니다.'});
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://message.ppurio.com/v1/token');
 assert.equal(calls[0].init.headers.Authorization,`Basic ${Buffer.from('demo-account:demo-key').toString('base64')}`);
 assert.deepEqual(JSON.parse(calls[0].init.body),{});
 assert.equal(calls[1].url,'https://message.ppurio.com/v1/message');
 assert.equal(calls[1].init.headers.Authorization,'Bearer access-token-secret');
 const body=JSON.parse(calls[1].init.body);
 assert.equal(body.account,'demo-account');
 assert.equal(body.messageType,'SMS');
 assert.equal(body.content,'인증번호는 123456 입니다.');
 assert.equal(body.from,'01011112222');
 assert.equal(body.targetCount,1);
 assert.deepEqual(body.targets,[{to:'01012345678'}]);
 assert.match(body.refKey,/^[0-9a-f-]{36}$/i);
 assert.equal('files' in body,false);
 assert.equal('rejectType' in body,false);
 assert.equal(calls[0].init.signal.aborted,false);
 assert.ok(calls[0].init.signal instanceof AbortSignal);
 assert.ok(calls[1].init.signal instanceof AbortSignal);
});

test('admin SMS OTP binds to a verified phone and is single-use',async()=>{
 const secret='b'.repeat(40);
 const challengeId='d9428888-122b-4f0e-a3eb-997b84b0b3f6';
 const digest=value=>require('node:crypto').createHmac('sha256',secret).update(value).digest('hex');
 const challenge={id:challengeId,purpose:'ADMIN_LOGIN',contactHash:digest('contact:01012345678'),codeHash:digest(`code:${challengeId}:123456`),attempts:0,consumedAt:null,expiresAt:new Date(Date.now()+60_000)};
 let userQuery;
 const db={
  verificationCode:{
   findUnique:async()=>challenge,
   updateMany:async({data})=>{if(data.attempts)challenge.attempts+=data.attempts.increment;if(data.consumedAt)challenge.consumedAt=data.consumedAt;return{count:1};},
  },
  user:{findFirst:async({where})=>{userQuery=where;return{id:where.id};}},
  $transaction:async work=>work(db),
 };
 const service=load('src/lib/account-service.ts',{
  './db':{db},'./rate-limit':{rateLimit:async()=>{}},'./email-provider':{sendEmail:async()=>{}},'./sms-provider':{sendSms:async()=>{}},
  './account-utils':load('src/lib/account-utils.ts',{}),'bcryptjs':{hash:async value=>`hashed:${value}`},
  '@prisma/client':require('@prisma/client'),'node:crypto':require('node:crypto'),zod,
 },{process:{env:{AUTH_SECRET:secret}},Buffer});
 const input={challengeId,userId:'operator-1',phone:'010-1234-5678',ip:'192.0.2.4'};
 await assert.rejects(service.consumeAdminLoginVerification({...input,code:'000000'}),/인증번호가 올바르지 않습니다/);
 assert.equal(challenge.attempts,1);
 assert.equal((await service.consumeAdminLoginVerification({...input,code:'123456'})).id,'operator-1');
 assert.equal(userQuery.id,'operator-1');
 assert.equal(userQuery.phone,'01012345678');
 assert.equal(userQuery.phoneVerifiedAt.not,null);
 assert.equal(userQuery.role.in.join(','),'ADMIN,STAFF');
 await assert.rejects(service.consumeAdminLoginVerification({...input,code:'123456'}),/만료되었거나 사용할 수 없습니다/);
});

test('Bburio reuses a token and refuses malformed credentials or provider responses safely',async()=>{
 let requests=0;
 const {BburioSmsProvider}=load('src/lib/sms-provider.ts',{'node:crypto':require('node:crypto'),zod});
 const provider=new BburioSmsProvider({account:'acct',apiKey:'api-key',senderNumber:'01011112222'},async()=>{
  requests++;
  return requests===1
   ? new Response(JSON.stringify({token:'bearer-token'}),{status:200})
   : new Response(JSON.stringify({code:'200',requestId:'accepted'}),{status:200});
 });
 await provider.send({to:'01012345678',text:'first'});
 await provider.send({to:'01012345678',text:'second'});
 assert.equal(requests,3);
 const invalidDestination=new BburioSmsProvider({account:'a',apiKey:'b',senderNumber:'01011112222'},async()=>{throw Error('should not send');});
 await assert.rejects(invalidDestination.send({to:'0101234',text:'code'}),error=>error.code==='SMS_PROVIDER_UNAVAILABLE');
 const malformed=new BburioSmsProvider({account:'secret-account',apiKey:'secret-key',senderNumber:'01011112222'},async()=>new Response(JSON.stringify({token:'token'}),{status:200}));
 await assert.rejects(malformed.send({to:'01012345678',text:'code'}),error=>error.code==='SMS_PROVIDER_UNAVAILABLE'&&!error.message.includes('secret'));
 let call=0;
 const rejected=new BburioSmsProvider({account:'secret-account',apiKey:'secret-key',senderNumber:'01011112222'},async()=>{
  call++;
  return call===1
   ? new Response(JSON.stringify({token:'token'}),{status:200})
   : new Response(JSON.stringify({description:'secret-key 01012345678 123456'}),{status:401});
 });
 await assert.rejects(rejected.send({to:'01012345678',text:'OTP 123456'}),error=>
  error.code==='SMS_PROVIDER_UNAVAILABLE'&&!/secret-key|01012345678|123456/.test(error.message));
 let businessCall=0;
 const businessRejected=new BburioSmsProvider({account:'acct',apiKey:'api-key',senderNumber:'01011112222'},async()=>{
  businessCall++;
  return businessCall===1
   ? new Response(JSON.stringify({token:'token'}),{status:200})
   : new Response(JSON.stringify({code:'400',description:'rejected'}),{status:200});
 });
 await assert.rejects(businessRejected.send({to:'01012345678',text:'code'}),error=>
  error.code==='SMS_PROVIDER_UNAVAILABLE'&&error.message.includes('승인되지 않았습니다'));
 const unconfigured=new BburioSmsProvider({account:'',apiKey:'',senderNumber:''},async()=>{throw Error('should not send');});
 await assert.rejects(unconfigured.send({to:'01012345678',text:'code'}),error=>error.code==='SMS_PROVIDER_UNAVAILABLE');
});

test('phone OTP surfaces typed Bburio unavailability without retaining its challenge',async()=>{
 const state={created:0,deleted:0};
 const db={
  user:{findFirst:async()=>null},
  verificationCode:{
   deleteMany:async()=>({count:0}),
   updateMany:async()=>({count:0}),
   create:async()=>{state.created++;},
   delete:async()=>{state.deleted++;},
  },
 };
 const provider=load('src/lib/sms-provider.ts',{});
 const service=load('src/lib/account-service.ts',{
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  './email-provider':{sendEmail:async()=>{}},
  './sms-provider':provider,
  './account-utils':load('src/lib/account-utils.ts',{}),
  'bcryptjs':{hash:async value=>`hashed:${value}`},
  '@prisma/client':require('@prisma/client'),
  'node:crypto':require('node:crypto'),
  zod,
 },{process:{env:{AUTH_SECRET:'a'.repeat(40)}},Buffer});
 await assert.rejects(
  service.requestVerification({type:'phone',value:'01012345678',purpose:'SIGNUP',ip:'127.0.0.1'}),
  error=>error.status===503&&error.message.includes('BBURIO_ACCOUNT, BBURIO_API_KEY, BBURIO_SENDER_NUMBER'),
 );
 assert.equal(state.created,1);
 assert.equal(state.deleted,1);
});

test('account mutation rejects cross-origin requests before invoking verification',async()=>{
 let calls=0;
 const api=load('src/app/api/account/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/account-service':{
   AccountError:class AccountError extends Error{},
   completeSignup:async()=>{calls++;},recoverAccountId:async()=>{calls++;},
   requestVerification:async()=>{calls++;},resetPassword:async()=>{calls++;},
   verificationPurposes:['SIGNUP','ACCOUNT_RECOVERY','PASSWORD_RESET'],
  },
  '@/lib/social-auth':{
   createSocialConsentToken:()=>'',socialConsentSchema:zod.object({}),socialConsentCookieName:()=> 'social-consent',
  },
  zod,
 });
 const response=await api.POST(new Request('http://localhost:3000/api/account/verification',{
  method:'POST',headers:{origin:'https://attacker.example','Content-Type':'application/json'},
  body:JSON.stringify({type:'email',contact:'user@example.com',purpose:'SIGNUP'}),
 }),{params:Promise.resolve({action:'verification'})});
 assert.equal(response.status,403);
 assert.equal(calls,0);
});

test('social signup consent token is signed, validated and tamper resistant',()=>{
 const social=load('src/lib/social-auth.ts',{
  './db':{db:{}},
  'node:crypto':require('node:crypto'),
  zod,
 },{process:{env:{AUTH_SECRET:'s'.repeat(40)}},Buffer,Date});
 const consent={termsAccepted:true,privacyAccepted:true,age14Attested:true,marketingConsent:false,emailConsent:true,smsConsent:false,pushConsent:false};
 const token=social.createSocialConsentToken(consent);
 assert.deepEqual(JSON.parse(JSON.stringify(social.verifySocialConsentToken(token))),consent);
 const [payload,encodedSignature]=token.split('.');
 const tamperedToken=`${payload}.${(encodedSignature[0]==='A'?'B':'A')}${encodedSignature.slice(1)}`;
 assert.equal(social.verifySocialConsentToken(tamperedToken),null);
 assert.equal(social.verifySocialConsentToken(undefined),null);
 assert.equal(social.socialConsentCookieName(),'heypp-social-signup-consent');
});

test('social login uses stable provider identity and never auto-links by matching email',async()=>{
 const state={users:[],accounts:[],userCreates:0};
 const db={
  oAuthAccount:{
   findUnique:async({where})=>state.accounts.find(account=>account.provider===where.provider_providerAccountId.provider&&account.providerAccountId===where.provider_providerAccountId.providerAccountId)??null,
   update:async({where,data})=>{const account=state.accounts.find(item=>item.id===where.id);Object.assign(account,data);},
   create:async({data})=>{if(state.accounts.some(item=>item.provider===data.provider&&item.providerAccountId===data.providerAccountId))throw Error('duplicate provider identity');const account={id:`oauth-${state.accounts.length+1}`,...data};state.accounts.push(account);return account;},
  },
  user:{
   findUnique:async({where})=>state.users.find(user=>user.email===where.email)??null,
   create:async({data})=>{state.userCreates++;const user={id:`user-${state.users.length+1}`,...data};state.users.push(user);return user;},
  },
  $transaction:async(work)=>work(db),
 };
 const social=load('src/lib/social-auth.ts',{
  './db':{db},
  'node:crypto':require('node:crypto'),
  zod,
 },{process:{env:{AUTH_SECRET:'s'.repeat(40)}},Buffer,Date});
 const consent={termsAccepted:true,privacyAccepted:true,age14Attested:true,marketingConsent:false,emailConsent:false,smsConsent:false,pushConsent:false};
 const existing=await social.authenticateSocialAccount({provider:'naver',providerAccountId:'naver-subject',email:'same@example.com',name:'Customer',consent});
 assert.equal(existing.kind,'AUTHENTICATED');
 assert.equal(state.users[0].passwordHash,null);
 assert.equal(state.users[0].termsAcceptedAt instanceof Date,true);
 assert.equal(state.accounts[0].providerAccountId,'naver-subject');
 const login=await social.authenticateSocialAccount({provider:'naver',providerAccountId:'naver-subject',email:'same@example.com',name:'Customer',consent:null});
 assert.equal(login.kind,'AUTHENTICATED');
 assert.equal(state.accounts[0].userId,'user-1');
 const collision=await social.authenticateSocialAccount({provider:'google',providerAccountId:'google-subject',email:'same@example.com',name:'Customer',consent});
 assert.equal(collision.kind,'ACCOUNT_EXISTS');
 assert.equal(state.userCreates,1);
 const needsConsent=await social.authenticateSocialAccount({provider:'kakao',providerAccountId:'kakao-subject',email:'other@example.com',name:'Customer',consent:null});
 assert.equal(needsConsent.kind,'CONSENT_REQUIRED');
 assert.equal(state.userCreates,1);
});

test('wishlist add is idempotent, removal is user-scoped, and inactive products cannot be saved',async()=>{
 const entries=[];
 const db={
  product:{findFirst:async({where})=>where.id==='active-product'&&where.active?{id:where.id}:null},
  wishlistItem:{
   deleteMany:async({where})=>{const before=entries.length;for(let i=entries.length-1;i>=0;i--)if(entries[i].userId===where.userId&&entries[i].productId===where.productId)entries.splice(i,1);return {count:before-entries.length};},
   upsert:async({where,create})=>{if(!entries.some(item=>item.userId===where.userId_productId.userId&&item.productId===where.userId_productId.productId))entries.push(create);},
  },
 };
 const wishlist=load('src/lib/wishlist-service.ts',{'./db':{db}});
 assert.deepEqual(JSON.parse(JSON.stringify(await wishlist.setWishlistItem('user-1','active-product',true))),{saved:true});
 await wishlist.setWishlistItem('user-1','active-product',true);
 await wishlist.setWishlistItem('user-2','active-product',true);
 assert.equal(entries.length,2);
 await wishlist.setWishlistItem('user-1','active-product',false);
 assert.equal(entries[0].userId,'user-2');
 assert.equal(entries[0].productId,'active-product');
 assert.deepEqual(JSON.parse(JSON.stringify(await wishlist.setWishlistItem('user-1','active-product',false))),{saved:false});
 await assert.rejects(wishlist.setWishlistItem('user-1','inactive-product',true),/현재 판매하지 않습니다/);
 assert.equal(entries.length,1);
});

test('wishlist API requires same-origin and scopes saved items to the authenticated user',async()=>{
 const entries=[];
 const db={
  product:{findFirst:async({where})=>where.id==='product-1'&&where.active?{id:where.id}:null},
  wishlistItem:{
   deleteMany:async({where})=>{for(let i=entries.length-1;i>=0;i--)if(entries[i].userId===where.userId&&entries[i].productId===where.productId)entries.splice(i,1);},
   upsert:async({where,create})=>{if(!entries.some(item=>item.userId===where.userId_productId.userId&&item.productId===where.userId_productId.productId))entries.push(create);},
  },
 };
 const api=load('src/app/api/shop/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/db':{db},
  '@/lib/security':{currentUser:async()=>({id:'signed-in-user'})},
  '@/lib/order-service':{createOrder:async()=>{}},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
  '@/lib/commerce':{cancelOrder:async()=>{},serial:async work=>work(db)},
  '@/lib/wishlist-service':load('src/lib/wishlist-service.ts',{'./db':{db}}),
  zod,
 });
 const send=(origin,saved)=>api.POST(new Request('http://localhost:3000/api/shop/wishlist',{
  method:'POST',
  headers:{origin,'Content-Type':'application/json'},
  body:JSON.stringify({productId:'product-1',saved}),
 }),{params:Promise.resolve({action:'wishlist'})});
 const rejected=await send('https://attacker.example',true);
 assert.equal(rejected.status,403);
 const response=await send('http://localhost:3000',true);
 assert.equal(response.status,200);
 assert.deepEqual(JSON.parse(await response.text()),{saved:true});
 assert.equal(entries[0].userId,'signed-in-user');
});

test('profile API only updates the authenticated user display name',async()=>{
 const updates=[];
 const db={user:{update:async({where,data})=>updates.push({where,data})}};
 const api=load('src/app/api/shop/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/db':{db},
  '@/lib/security':{currentUser:async()=>({id:'customer-7'})},
  '@/lib/order-service':{createOrder:async()=>{}},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
  '@/lib/commerce':{cancelOrder:async()=>{},serial:async work=>work(db)},
  '@/lib/wishlist-service':{setWishlistItem:async()=>({})},
  zod,
 });
 const send=(origin,name)=>api.POST(new Request('http://localhost:3000/api/shop/profile',{
  method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({name}),
 }),{params:Promise.resolve({action:'profile'})});
 assert.equal((await send('https://attacker.example','침입')).status,403);
 assert.equal((await send('http://localhost:3000','새 이름')).status,200);
 assert.deepEqual(JSON.parse(JSON.stringify(updates)),[{where:{id:'customer-7'},data:{name:'새 이름'}}]);
 assert.equal((await send('http://localhost:3000','')).status,400);
});

test('address API saves multiple addresses, keeps one default, and promotes the newest address after default deletion',async()=>{
 const rows=[];
 const tx={
  address:{
   count:async({where})=>rows.filter(row=>row.userId===where.userId).length,
   findFirst:async({where,orderBy})=>rows.filter(row=>row.userId===where.userId&&(!where.id||row.id===where.id)).sort((a,b)=>orderBy?.createdAt==='desc'?b.createdAt-a.createdAt:0)[0]??null,
   updateMany:async({where,data})=>{const matches=rows.filter(row=>row.userId===where.userId&&(!where.id||row.id===where.id)&&(!('isDefault'in where)||row.isDefault===where.isDefault));for(const row of matches)Object.assign(row,data);return {count:matches.length};},
   create:async({data})=>{const row={...data,id:`address-${rows.length+1}`,createdAt:new Date(rows.length+1)};rows.push(row);return row;},
   deleteMany:async({where})=>{const i=rows.findIndex(row=>row.id===where.id&&row.userId===where.userId);if(i>=0)rows.splice(i,1);return {count:i>=0?1:0};},
  },
 };
 const db={$transaction:async work=>work(tx)};
 const api=load('src/app/api/shop/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/db':{db},
  '@/lib/security':{currentUser:async()=>({id:'customer-1'})},
  '@/lib/order-service':{createOrder:async()=>{}},
  '@/lib/rate-limit':{rateLimit:async()=>{}},
  '@/lib/commerce':{cancelOrder:async()=>{},serial:async work=>work(db)},
  '@/lib/wishlist-service':{setWishlistItem:async()=>({})},
  zod,
 });
 const send=async(action,data)=>api.POST(new Request(`http://localhost:3000/api/shop/${action}`,{
  method:'POST',headers:{origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify(data),
 }),{params:Promise.resolve({action})});
 const address=(recipient,isDefault=false)=>({recipient,phone:'010-1234-5678',postalCode:'12345',address:'제주특별자치도 제주시 상세 주소',deliveryRequest:'문 앞에 놓아주세요',isDefault});
 assert.equal((await send('address',address('첫 주소'))).status,200);
 assert.equal(rows[0].isDefault,true);
 assert.equal((await send('address',address('두 번째 주소'))).status,200);
 assert.equal(rows.filter(row=>row.isDefault).length,1);
 assert.equal((await send('address-default',{id:'address-2'})).status,200);
 assert.equal(rows[1].isDefault,true);
 assert.equal(rows[0].isDefault,false);
 assert.equal((await send('address-delete',{id:'address-2'})).status,200);
 assert.equal(rows.length,1);
 assert.equal(rows[0].isDefault,true);
});

test('tracking lookup enforces order ownership and only returns a coarse delivery region',async()=>{
 const order={id:'order-123',userId:'buyer-1',status:'SHIPPING',address:'서울특별시 강남구 비공개 상세주소 101호',createdAt:new Date('2026-10-07T01:00:00Z'),user:{id:'buyer-1',email:'buyer@example.com',phone:'01012345678'},items:[{id:'item-1',name:'제주 귤잼',label:'2병 세트',quantity:1,variant:{product:{image:'/images/products/jeju-tangerine-jam.svg'}}}],shipment:{id:'shipment-1',carrier:'택배사',trackingNumber:'1234567890',shippedAt:new Date('2026-10-07T02:00:00Z'),deliveredAt:null,trackingStatus:'PICKED_UP',lastTrackedAt:null,trackingErrorAt:null,events:[]}};
 const limitCalls=[];
 const db={
  order:{findFirst:async()=>order},
  shipment:{update:async({data})=>Object.assign(order.shipment,data)},
  shipmentTrackingEvent:{findMany:async()=>order.shipment.events},
 };
 const service=load('src/lib/tracking-service.ts',{
  '@/auth':{auth:async()=>({user:{id:'buyer-1'}})},
  './db':{db},
  './rate-limit':{rateLimit:async(...args)=>limitCalls.push(args)},
  zod,
  'node:crypto':require('node:crypto'),
 },{process:{env:{}}});
 const result=await service.getTracking({lookup:'order-123',ip:'127.0.0.1'});
 assert.equal(result.currentStatus,'PICKED_UP');
 assert.equal(result.estimatedRegion,'서울');
 assert.equal('address' in result,false);
 assert.equal(result.items[0].image,'/images/products/jeju-tangerine-jam.svg');
 assert.match(result.message,/실시간 택배사 조회가 설정되지 않아/);
 assert.equal(limitCalls.length,1);
});

test('tracking API adapter stores normalized events and caches repeated requests',async()=>{
 const event={status:'IN_TRANSIT_SEA',location:'제주항 출발',description:'선박으로 이동 중입니다.',occurredAt:'2026-10-07T09:40:00.000Z'};
 const order={id:'order-456',userId:'buyer-2',status:'SHIPPING',address:'경기도 고양시 상세주소',createdAt:new Date('2026-10-07T01:00:00Z'),user:{id:'buyer-2',email:'buyer@example.com',phone:'01012345678'},items:[],shipment:{id:'shipment-2',carrier:'택배사',trackingNumber:'9876543210',shippedAt:new Date('2026-10-07T02:00:00Z'),deliveredAt:null,trackingStatus:'PICKED_UP',lastTrackedAt:null,trackingErrorAt:null,events:[]}};
 let fetchCalls=0;
 let transactionCalls=0;
 const db={
  order:{findFirst:async()=>order},
  $transaction:async work=>{transactionCalls++;return work(db);},
  shipment:{update:async({data})=>Object.assign(order.shipment,data)},
  shipmentTrackingEvent:{
   upsert:async({where,create})=>{if(!order.shipment.events.some(entry=>entry.eventKey===where.eventKey))order.shipment.events.push(create);},
   findMany:async()=>order.shipment.events,
  },
 };
 const service=load('src/lib/tracking-service.ts',{
  '@/auth':{auth:async()=>({user:{id:'buyer-2'}})},
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  zod,
  'node:crypto':require('node:crypto'),
 },{process:{env:{CARRIER_TRACKING_API_URL:'https://tracking.example/api',CARRIER_TRACKING_API_TOKEN:'server-token'}},fetch:async(_url,init)=>{
  fetchCalls++;
  assert.equal(init.headers.Authorization,'Bearer server-token');
  assert.deepEqual(JSON.parse(init.body),{carrier:'택배사',trackingNumber:'9876543210'});
  return new Response(JSON.stringify({events:[event]}),{status:200,headers:{'Content-Type':'application/json'}});
 }});
 const first=await service.getTracking({lookup:'9876543210',ip:'127.0.0.1'});
 const second=await service.getTracking({lookup:'order-456',ip:'127.0.0.1'});
 assert.equal(first.currentStatus,'IN_TRANSIT_SEA');
 assert.equal(first.timeline[0].description,event.description);
 assert.equal(first.liveTracking,true);
 assert.equal(second.currentStatus,'IN_TRANSIT_SEA');
 assert.equal(fetchCalls,1);
 assert.equal(transactionCalls,1);
});

test('anonymous tracking requires the order contact and returns the same missing-order response on mismatch',async()=>{
 const db={order:{findFirst:async()=>({id:'order-789',userId:'buyer-3',status:'PAID',address:'부산광역시 상세주소',createdAt:new Date(),user:{id:'buyer-3',email:'buyer@example.com',phone:'01012345678'},items:[],shipment:null})}};
 const service=load('src/lib/tracking-service.ts',{
  '@/auth':{auth:async()=>null},
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  zod,
  'node:crypto':require('node:crypto'),
 },{process:{env:{}}});
 await assert.rejects(service.getTracking({lookup:'order-789',contact:'wrong@example.com',ip:'127.0.0.1'}),error=>
  error.status===404&&error.message==='주문 또는 배송 정보를 찾을 수 없습니다.');
 const result=await service.getTracking({lookup:'order-789',contact:'buyer@example.com',ip:'127.0.0.1'});
 assert.equal(result.currentStatus,'PREPARING');
 assert.equal(result.trackingNumber,null);
 assert.equal(result.timeline.length,1);
});

test('tracking provider failures fall back to saved events and back off for the cache window',async()=>{
 const order={id:'order-timeout',userId:'buyer-4',status:'SHIPPING',address:'서울특별시 강서구',createdAt:new Date('2026-10-07T01:00:00Z'),user:{id:'buyer-4',email:'buyer@example.com',phone:null},items:[],shipment:{id:'shipment-timeout',carrier:'택배사',trackingNumber:'1122334455',shippedAt:new Date('2026-10-07T02:00:00Z'),deliveredAt:null,trackingStatus:'PICKED_UP',lastTrackedAt:null,trackingErrorAt:null,events:[]}};
 let calls=0;
 const db={
  order:{findFirst:async()=>order},
  shipment:{update:async({data})=>Object.assign(order.shipment,data)},
 };
 const service=load('src/lib/tracking-service.ts',{
  '@/auth':{auth:async()=>({user:{id:'buyer-4'}})},
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  zod,
  'node:crypto':require('node:crypto'),
 },{process:{env:{CARRIER_TRACKING_API_URL:'https://tracking.example/api',CARRIER_TRACKING_API_TOKEN:'server-token'}},fetch:async()=>{calls++;return new Response('{}',{status:503});},console:{error:()=>{}}});
 const first=await service.getTracking({lookup:'order-timeout',ip:'127.0.0.1'});
 const second=await service.getTracking({lookup:'order-timeout',ip:'127.0.0.1'});
 assert.equal(first.currentStatus,'PICKED_UP');
 assert.equal(first.delayed,true);
 assert.equal(first.liveTracking,false);
 assert.ok(first.lastCheckedAt);
 assert.equal(second.delayed,true);
 assert.equal(calls,1);
});

test('confirmed carrier delivery marks shipment and a shipping order complete',async()=>{
 const event={status:'DELIVERED',location:'서울 지역 배송지',description:'배송 완료',occurredAt:'2026-10-07T10:00:00.000Z'};
 const order={id:'order-delivered',userId:'buyer-5',status:'SHIPPING',address:'서울특별시 강서구',createdAt:new Date('2026-10-07T01:00:00Z'),user:{id:'buyer-5',email:'buyer@example.com',phone:null},items:[],shipment:{id:'shipment-delivered',carrier:'택배사',trackingNumber:'9988776655',shippedAt:new Date('2026-10-07T02:00:00Z'),deliveredAt:null,trackingStatus:'OUT_FOR_DELIVERY',lastTrackedAt:null,trackingErrorAt:null,events:[]}};
 const db={
  order:{findFirst:async()=>order,updateMany:async({where,data})=>{if(order.id===where.id&&order.status===where.status)Object.assign(order,data);}},
  $transaction:async work=>work(db),
  shipment:{update:async({data})=>Object.assign(order.shipment,data)},
  shipmentTrackingEvent:{upsert:async({create})=>order.shipment.events.push(create),findMany:async()=>order.shipment.events},
 };
 const service=load('src/lib/tracking-service.ts',{
  '@/auth':{auth:async()=>({user:{id:'buyer-5'}})},
  './db':{db},
  './rate-limit':{rateLimit:async()=>{}},
  zod,
  'node:crypto':require('node:crypto'),
 },{process:{env:{CARRIER_TRACKING_API_URL:'https://tracking.example/api',CARRIER_TRACKING_API_TOKEN:'server-token'}},fetch:async()=>new Response(JSON.stringify({events:[event]}),{status:200}),console:{error:()=>{}}});
 const result=await service.getTracking({lookup:'order-delivered',ip:'127.0.0.1'});
 assert.equal(result.currentStatus,'DELIVERED');
 assert.equal(order.status,'DELIVERED');
 assert.equal(order.shipment.trackingStatus,'DELIVERED');
 assert.equal(order.shipment.deliveredAt.toISOString(),event.occurredAt);
});

test('admin can manually correct shipment stages and records an audit event',async()=>{
 const order={id:'order-admin-tracking',status:'PAID'};
 let shipment=null;
 const events=[];
 const tx={
  order:{
   findUniqueOrThrow:async()=>order,
   update:async({data})=>Object.assign(order,data),
  },
  shipment:{
   findUnique:async()=>shipment,
   upsert:async({create,update})=>{shipment=shipment?Object.assign(shipment,update):{id:'shipment-admin',...create};return shipment;},
  },
  shipmentTrackingEvent:{
   deleteMany:async()=>{events.length=0;},
   create:async({data})=>events.push(data),
  },
 };
 const route=load('src/app/api/admin/[action]/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/db':{db:tx},
  '@/lib/security':{currentUser:async admin=>{assert.equal(admin,true);return {role:'ADMIN'};}},
  '@/lib/payment-service':{reconcilePayment:async()=>{}},
  '@/lib/commerce':{cancelOrder:async()=>{},serial:async work=>work(tx)},
  '@/lib/admin-ip':{clientIp:()=>null,normalizeIp:()=>null},
  '@/lib/admin-product-changes':{requestOrApplyProductChange:async()=>({approved:true}),reviewProductChange:async()=>{}},
  '@/lib/admin-activity':{AdminActivityLogError:class extends Error{},recordAdminActivity:async()=>{}},
  '@/lib/catalog':{clearCatalogCache:()=>{}},
  'node:crypto':require('node:crypto'),
  zod,
 });
 const submit=trackingStatus=>route.POST(new Request('http://localhost:3000/api/admin/shipment',{
  method:'POST',
  headers:{origin:'http://localhost:3000','Content-Type':'application/json'},
  body:JSON.stringify({orderId:order.id,carrier:'택배사',trackingNumber:'1234567890',trackingStatus}),
 }),{params:Promise.resolve({action:'shipment'})});
 const response=await submit('IN_TRANSIT_SEA');
 assert.equal(response.status,200);
 assert.equal(shipment.trackingStatus,'IN_TRANSIT_SEA');
 assert.equal(order.status,'SHIPPING');
 assert.equal(events[0].source,'ADMIN');
 assert.equal(events[0].status,'IN_TRANSIT_SEA');
 await submit('DELIVERED');
 assert.equal(shipment.trackingStatus,'DELIVERED');
 assert.ok(shipment.deliveredAt instanceof Date);
 assert.equal(order.status,'DELIVERED');
});
