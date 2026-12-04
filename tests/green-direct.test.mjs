import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadModule as load} from './load-module.mjs';

// Здесь проверяется статический режим, поэтому флаг включается до загрузки модулей.
process.env.NEXT_PUBLIC_STATIC_HOSTING='true';
const {callApi,ApiError}=await load('lib/chat/api.ts');
const {buildGreenRequest,GreenRequestError,greenErrorMessage}=await load('lib/chat/green-request.ts');
const {requestSummary}=await load('lib/chat/ai.ts');
const credentials={apiUrl:'https://api.green-api.com',idInstance:'4100000001',apiTokenInstance:'test_token_not_real'};

test('summary explains that it needs the server build instead of calling the model',async()=>{
  const original=globalThis.fetch;let calls=0;
  try{
    globalThis.fetch=async()=>{calls+=1;return Response.json({summary:['Пункт']});};
    await assert.rejects(()=>requestSummary([{text:'a',outgoing:false,time:1}]),/версии с сервером/);
    assert.equal(calls,0);
  }finally{globalThis.fetch=original;}
});

test('buildGreenRequest makes official URLs with the right verb and body for every method',()=>{
  const send=buildGreenRequest(credentials,'sendMessage',{chatId:'123',message:'Привет'});
  assert.deepEqual(send,{url:'https://api.green-api.com/waInstance4100000001/sendMessage/test_token_not_real',method:'POST',body:JSON.stringify({chatId:'123',message:'Привет'})});
  assert.equal(buildGreenRequest(credentials,'getStateInstance').method,'GET');
  assert.match(buildGreenRequest(credentials,'receiveNotification').url,/\?receiveTimeout=25$/);
  const ack=buildGreenRequest(credentials,'deleteNotification',{receiptId:42});
  assert.equal(ack.method,'DELETE');assert.match(ack.url,/\/42$/);assert.equal(ack.body,undefined);
  assert.equal(buildGreenRequest(credentials,'checkAccount',{phoneNumber:79991234567}).body,JSON.stringify({phoneNumber:79991234567}));
});

test('buildGreenRequest rejects foreign hosts, plain http, wrong path and malformed input',()=>{
  const rejected=(c,m,p)=>assert.throws(()=>buildGreenRequest(c,m,p),GreenRequestError);
  rejected({...credentials,apiUrl:'https://attacker.example'},'getSettings');
  rejected({...credentials,apiUrl:'http://api.green-api.com'},'getSettings');
  rejected({...credentials,apiUrl:'https://api.green-api.com/extra'},'getSettings');
  rejected({...credentials,apiUrl:'https://user:pass@api.green-api.com'},'getSettings');
  rejected({...credentials,apiUrl:'not a url'},'getSettings');
  rejected({...credentials,apiTokenInstance:'short'},'getSettings');
  rejected(credentials,'logout');
  rejected(credentials,'sendMessage',{chatId:'123',message:'   '});
  rejected(credentials,'sendMessage',{chatId:'abc',message:'Привет'});
  rejected(credentials,'checkAccount',{phoneNumber:12});
  rejected(credentials,'deleteNotification',{receiptId:-1});
  assert.throws(()=>buildGreenRequest({...credentials,apiUrl:'https://attacker.example'},'getSettings'),/указан неверно/);
  assert.throws(()=>buildGreenRequest(credentials,'logout'),/данные подключения/);
  assert.throws(()=>buildGreenRequest(credentials,'sendMessage',{chatId:'123',message:'x'.repeat(4097)}),/4096/);
});

test('greenErrorMessage explains known statuses and keeps the number for the rest',()=>{
  assert.match(greenErrorMessage(401),/учётные данные/);
  assert.match(greenErrorMessage(429),/много запросов/);
  assert.equal(greenErrorMessage(518),'GREEN-API временно недоступен (HTTP 518).');
});

test('direct mode sends requests to GREEN-API without the proxy',async()=>{
  const original=globalThis.fetch;const calls=[];
  try{
    globalThis.fetch=async(url,init)=>{calls.push({url,init});return new Response('{"idMessage":"server-1"}',{status:200});};
    const result=await callApi(credentials,'sendMessage',{chatId:'123',message:'Привет'});
    assert.deepEqual(result,{idMessage:'server-1'});
    assert.equal(calls.length,1);
    assert.match(calls[0].url,/^https:\/\/api\.green-api\.com\/waInstance4100000001\/sendMessage\//);
    assert.equal(calls[0].init.method,'POST');
    assert.deepEqual(JSON.parse(calls[0].init.body),{chatId:'123',message:'Привет'});
    assert.equal(calls[0].init.headers['Content-Type'],'application/json');
    assert.equal(calls[0].init.redirect,'manual');
    globalThis.fetch=async(url,init)=>{calls.push({url,init});return new Response('null',{status:200});};
    assert.equal(await callApi(credentials,'receiveNotification'),null);
    assert.equal(calls[1].init.method,'GET');
    assert.equal(calls[1].init.headers,undefined);
  }finally{globalThis.fetch=original;}
});

test('direct mode turns service errors, redirects and network failures into readable ApiError',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>new Response('secret token',{status:401});
    await assert.rejects(()=>callApi(credentials,'getSettings'),(error)=>error instanceof ApiError&&error.status===401&&/учётные данные/.test(error.message));
    globalThis.fetch=async()=>({ok:false,type:'opaqueredirect',status:0});
    await assert.rejects(()=>callApi(credentials,'getSettings'),(error)=>error instanceof ApiError&&/перенаправление/.test(error.message));
    globalThis.fetch=async()=>{throw new TypeError('Failed to fetch');};
    await assert.rejects(()=>callApi(credentials,'getSettings'),(error)=>error instanceof ApiError&&error.status===502&&/Нет ответа/.test(error.message));
  }finally{globalThis.fetch=original;}
});

test('direct mode keeps the caller abort intact',async()=>{
  const original=globalThis.fetch;
  try{
    const controller=new AbortController();controller.abort();
    globalThis.fetch=async(url,init)=>{init.signal.throwIfAborted();return new Response('{}');};
    await assert.rejects(()=>callApi(credentials,'getSettings',undefined,controller.signal),(error)=>error.name==='AbortError');
  }finally{globalThis.fetch=original;}
});
