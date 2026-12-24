/* Hala API paths are relative to /api/v1. An empty base keeps the offline demo. */
const API_BASE = (window.HALA_API || '').replace(/\/$/, '');

const demoTokenKey='halaDemoSession';
let demoSessionToken;
try { demoSessionToken=sessionStorage.getItem(demoTokenKey); } catch {}

function setDemoSessionToken(token){
  demoSessionToken=token;
  try {
    if(token)sessionStorage.setItem(demoTokenKey,token);
    else sessionStorage.removeItem(demoTokenKey);
  } catch {}
}

async function api(path, opts = {}) {
  if (!API_BASE) return null;
  const headers={};
  if(opts.body!==undefined)headers['Content-Type']='application/json';
  if(demoSessionToken&&!opts.skipDemoToken)headers.Authorization='Bearer '+demoSessionToken;
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: opts.method || 'GET',
      credentials: 'include',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.timeout || 12000)
    });
  } catch { return null; }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    if (!response.headers.get('Content-Type')?.includes('application/json')) return null;
    const result = await response.json().catch(()=>null);
    if (response.status !== 503 || result?.code !== 'DEMO_DISABLED') return null;
    throw Object.assign(new Error(result.error), {status:response.status, ...result});
  }
  if (response.status === 204) return {};
  const data = await response.json().catch(()=>null);
  if (!data) return null;
  if (!response.ok) throw Object.assign(new Error(data?.error || 'Request failed'), {status:response.status, ...data});
  return data;
}

window.api = api;
