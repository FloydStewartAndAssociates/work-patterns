import { DurableObject } from 'cloudflare:workers';
import { results } from './results.js';

const token = /^[a-f0-9]{32}$/;
const allowed = new Set(['https://floydstewartandassociates.github.io']);
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);
    const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
    if (url.pathname !== '/rooms' || !(allowed.has(origin) ||
        (local.test(url.origin) && local.test(origin)))) return new Response(null, {status:403});
    const headers = {
      'Access-Control-Allow-Origin':origin, 'Vary':'Origin', 'Cache-Control':'no-store',
      'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'Content-Type',
      'Access-Control-Max-Age':'600'
    };
    if (request.method === 'OPTIONS') return new Response(null, {status:204,headers});
    const reply = (data,status=200) => Response.json(data,{headers,status});
    if (request.method !== 'POST' || request.headers.get('Content-Type') !== 'application/json'
        || !(Number(request.headers.get('Content-Length') ?? Infinity) <= 1024)) return reply({},400);
    const body = await request.json().catch(()=>null);
    if (!body || !Object.hasOwn(results,body.quiz) || !['create','read','publish','remove'].includes(body.action)) return reply({},400);
    const id = body.action === 'create' ? crypto.randomUUID().replaceAll('-','') : body.room;
    if (typeof id !== 'string' || !token.test(id)) return reply({},400);
    const room = env.ROOMS.getByName(body.quiz + ':' + id);
    const {status, ...data} = await room.update(body);
    return reply({...data,room:id},status);
  }
};

export class QuizRoom extends DurableObject {
  async alarm() { await this.ctx.storage.deleteAll(); }
  async update(body) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const db = this.ctx.storage;
      let state = await db.get('room');
      if (body.action === 'create') {
        state = {expires:Date.now()+86400000, entries:[]};
        await db.setAlarm(state.expires);
        await db.put('room',state);
      }
      if (!state || state.expires <= Date.now()) return {status:410};
      if (body.action === 'publish' || body.action === 'remove') {
        const {owner,name,type} = body;
        if (typeof owner !== 'string' || !token.test(owner)) return {status:400};
        const rest = state.entries.filter(row=>row.owner!==owner);
        if (body.action === 'publish') {
          if (typeof name !== 'string' || !name.trim() || name.length>32 ||
              /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name) ||
              !results[body.quiz].includes(type)) return {status:400};
          if (rest.length>=20) return {status:409};
          rest.push({owner,name:name.trim(),type});
        }
        state.entries = rest;
        await db.put('room',state);
      }
      return {status:200,expires:state.expires,entries:state.entries.map(({owner,name,type}) =>
        ({name,type,mine:owner===body.owner}))};
    });
  }
}
