// Run with the local Worker listening on port 8792.
import assert from 'node:assert/strict';
import { results } from './results.js';
async function post(body, status=200, origin='http://127.0.0.1:8773') {
  const r = await fetch('http://127.0.0.1:8792/rooms', {
    method:'POST', headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  assert.equal(r.status,status);
  if (r.ok) return r.json();
}
await post({action:'create',quiz:'work'},403,'https://example.com');
for (const quiz of ['work','food']) {
  const {room,expires} = await post({quiz,action:'create'});
  assert.ok(Math.abs(expires-Date.now()-86400000)<5000);
  const read = {quiz,room,action:'read'};
  await post({...read,quiz:quiz==='work'?'food':'work'},410);
  const entry = {...read,action:'publish',name:'A',type:results[quiz][0]};
  const owner = i=>i.toString().padStart(32,'0');
  await post({...entry,owner:owner(1),type:'bad'},400);
  await Promise.all(Array.from({length:20},(_,i)=>post({...entry,owner:owner(i)})));
  await post({...entry,owner:owner(20)},409);
  const updated = await post({...entry,owner:owner(0),name:'B'});
  assert.equal(updated.entries.length,20);
  assert.deepEqual(updated.entries.filter(e=>e.mine),[{type:entry.type,name:'B',mine:true}]);
  await post({...read,action:'remove',owner:owner(21)});
  assert.equal((await post(read)).entries.length,20);
  await post({...read,action:'remove',owner:owner(0)});
  assert.equal((await post(read)).entries.length,19);
  console.log(quiz,'passed');
}
