'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('auth-core-v2.js','utf8');
async function run(){
  let session={user:{id:'owner'},access_token:'one'},status='offline',profileFail=false,reads=0,signouts=0,reloads=0,ready=0,handler;
  const nodes=new Map(),listeners={},classes=new Set(),body={children:[],classList:{add(...x){x.forEach(v=>classes.add(v))},remove(...x){x.forEach(v=>classes.delete(v))}},appendChild(el){nodes.set(el.id,el);this.children.push(el);return el}};
  const protectedNode={tagName:'MAIN',inert:false};body.children.push(protectedNode);
  function el(tag='DIV'){
    return {tagName:tag.toUpperCase(),id:'',textContent:'',inert:false,style:{},classList:{add(){},remove(){}},setAttribute(){},focus(){},querySelector(){return{focus(){}}},insertAdjacentElement(_,e){body.appendChild(e)},remove(){nodes.delete(this.id);body.children=body.children.filter(e=>e!==this)},set innerHTML(html){for(const m of html.matchAll(/id="([^"]+)"/g)){const n=el();n.id=m[1];nodes.set(n.id,n)}},get innerHTML(){return''}};
  }
  const document={hidden:false,body,head:{appendChild(e){nodes.set(e.id,e);queueMicrotask(()=>e.onload?.())}},documentElement:{dataset:{}},getElementById:id=>nodes.get(id)||null,createElement:el,querySelector:()=>el(),querySelectorAll:()=>[],addEventListener(k,f){listeners[k]=f}};
  let failOnce=false;
  const client={rpc(name){if(name==='mark_login')return Promise.resolve({error:{message:'audit failed'}});if(name==='lbg_maintenance_status'){reads++;return Promise.resolve(status==='offline'?{error:{message:'offline'}}:{data:{enabled:status==='blocked',is_owner:status!=='blocked'}})}return Promise.resolve({data:false})},from(){return{select(){return this},eq(){return this},single(){return Promise.resolve(profileFail?{error:{message:'network'}}:{data:{id:'owner',role:'owner',is_active:true,must_change_password:false}})}}},auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){handler=fn},signOut:async()=>{signouts++;return{error:null}}}};
  const window={LBG_SUPABASE_CONFIG:{enabled:true,url:'example',publishableKey:'example'},supabase:{createClient:()=>client},addEventListener(k,f){listeners[k]=f},location:{reload(){reloads++}}};
  const sandbox={window,document,location:window.location,console:{warn(){},error(){}},setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},AbortController,queueMicrotask,alert(){},localStorage:{getItem(){return null}}};
  vm.runInNewContext(source,sandbox);const settle=()=>new Promise(r=>setTimeout(r,15));
  await settle();const auth=window.LBGAuth;auth.onReady(()=>ready++);
  assert.ok(nodes.has('lbgMaintenanceGate'),'offline startup stays behind gate');
  assert.equal(ready,0);assert.equal(signouts,0);assert.equal(reloads,0);
  status='allowed';profileFail=true;await nodes.get('lbgMaintenanceRetry').onclick();await settle();
  assert.equal(signouts,0,'profile network failure is not a logout');assert.equal(ready,0);
  profileFail=false;await nodes.get('lbgMaintenanceRetry').onclick();await settle();
  assert.equal(ready,1);assert.equal(nodes.has('lbgMaintenanceGate'),false);assert.equal(protectedNode.inert,false);assert.equal(reloads,0);
  status='offline';await listeners.visibilitychange();await settle();assert.ok(nodes.has('lbgMaintenanceGate'));
  status='allowed';await listeners.online();await settle();assert.equal(nodes.has('lbgMaintenanceGate'),false);assert.equal(ready,1);assert.equal(reloads,0);
  const before=reads;session={...session,access_token:'two'};handler('TOKEN_REFRESHED',session);await settle();assert.equal(reads,before);assert.equal(ready,1);
  status='blocked';await listeners.online();await settle();assert.ok(nodes.has('lbgMaintenanceGate'));assert.equal(protectedNode.inert,true);
  status='allowed';await nodes.get('lbgMaintenanceRetry').onclick();await settle();assert.equal(protectedNode.inert,false);assert.equal(reloads,0);
  let logouts=0;auth.onLogout(()=>logouts++);handler('SIGNED_OUT',null);await settle();handler('SIGNED_OUT',null);await settle();assert.equal(logouts,1);
  assert.equal(signouts,0);assert.equal(reloads,0);
  console.log('PASS #117: initial offline, profile error, in-place retry, token refresh, real maintenance gate and single logout');
}
run().catch(e=>{console.error(e);process.exitCode=1});
