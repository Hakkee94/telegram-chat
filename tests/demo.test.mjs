import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadModule as load} from './load-module.mjs';
const {buildDemoChats,demoReply,demoSummary,DEMO_CHAT_IDS}=await load('lib/chat/demo.ts');

test('demo chats have unique ids, realistic times and well-formed messages',()=>{
  const now=Date.UTC(2026,11,4,12,0,0);
  const chats=buildDemoChats(now);
  assert.equal(chats.length,DEMO_CHAT_IDS.length);
  assert.deepEqual(chats.map((chat)=>chat.id),DEMO_CHAT_IDS);
  for(const chat of chats){
    assert.ok(chat.name.trim().length>0);
    assert.ok(chat.messages.length>=4,'every demo chat must have enough messages for the summary');
    chat.messages.forEach((message,index)=>{
      assert.equal(message.id,`${chat.id}-${index}`);
      assert.ok(message.text.trim().length>0);
      assert.ok(message.time<=now,'message from the future');
      if(index)assert.ok(message.time>chat.messages[index-1].time,'messages go from older to newer');
      assert.equal(message.status,message.outgoing?'read':undefined);
    });
  }
  assert.ok(now-chats[0].messages.at(-1).time<60*60*1000,'the first chat is the most recent one');
  assert.ok(chats[0].messages.at(-1).time>chats[1].messages.at(-1).time);
});

test('demo times follow the script gaps',()=>{
  const now=Date.UTC(2026,11,4,12,0,0);
  const [first]=buildDemoChats(now);
  const [previous,last]=first.messages.slice(-2);
  assert.equal(now-last.time,4*60*1000);
  assert.equal(last.time-previous.time,1*60*1000);
});

test('demoReply rotates through the canned replies',()=>{
  assert.equal(demoReply(0),demoReply(3));
  assert.notEqual(demoReply(0),demoReply(1));
  assert.equal(demoReply(2.7),demoReply(2));
  assert.equal(demoReply(-1),demoReply(1));
});

test('demoSummary has bullets for every demo chat and nothing for strangers',()=>{
  for(const id of DEMO_CHAT_IDS){
    const items=demoSummary(id);
    assert.ok(items.length>=3);
    assert.ok(items.every((item)=>item.trim().length>0));
  }
  assert.deepEqual(demoSummary('unknown'),[]);
});
