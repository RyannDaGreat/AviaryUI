var e=Object.create,t=Object.defineProperty,n=Object.getOwnPropertyDescriptor,r=Object.getOwnPropertyNames,i=Object.getPrototypeOf,a=Object.prototype.hasOwnProperty,o=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(e){throw n=[e],e}},s=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t,t.exports),e=null),t.exports),c=(e,n)=>{let r=Object.setPrototypeOf({},null);for(var i in e)t(r,i,{get:e[i],enumerable:!0});return n&1||t(r,Symbol.toStringTag,{value:`Module`}),n&2?r:Object.preventExtensions(r)},l=(e,i,o,s)=>{if(i&&typeof i==`object`||typeof i==`function`)for(let c of r(i))!a.call(e,c)&&c!==o&&(s=n(i,c),t(e,c,{get:s&&s.get&&!s.configurable?s.get:()=>i[c],enumerable:!s||s.enumerable}));return e},u=(n,r,o)=>(o=n==null?{}:e(i(n)),l(r||!n||!n.__esModule||!a.call(n,`default`)?t(o,`default`,{value:n,enumerable:!0}):o,n)),d=e=>a.call(e,`module.exports`)?e[`module.exports`]:l(t({},`__esModule`,{value:!0}),e),f=(()=>{var e=new WeakMap;return t=>{var n=e.get(t);return n||(n=d(t),e.set(t,n),n)}})(),p=(e=>typeof require<`u`?require:typeof Proxy<`u`?new Proxy(e,{get:(e,t)=>(typeof require<`u`?require:e)[t]}):e)(function(e){if(typeof require<`u`)return require.apply(this,arguments);throw Error('Calling `require` for "'+e+"\" in an environment that doesn't expose the `require` function. See https://rolldown.rs/in-depth/bundling-cjs#require-external-modules for more details.")});if((function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n)}})(),globalThis.global=globalThis,globalThis.process===void 0){let e={write(){},fd:0};globalThis.process={env:{},versions:{node:`0`},stdin:e,stdout:e,stderr:e,uptime:()=>performance.now()/1e3,cwd:()=>`/`,exit(){}}}var m=Array.isArray,h=Array.prototype.indexOf,g=Array.prototype.includes,_=Array.from,v=Object.defineProperty,y=Object.getOwnPropertyDescriptor,b=Object.getOwnPropertyDescriptors,x=Object.prototype,S=Array.prototype,C=Object.getPrototypeOf,w=Object.isExtensible,T=Object.prototype.hasOwnProperty,E=()=>{};function D(e){return e()}function O(e){for(var t=0;t<e.length;t++)e[t]()}function k(){var e,t;return{promise:new Promise((n,r)=>{e=n,t=r}),resolve:e,reject:t}}function A(e,t){if(Array.isArray(e))return e;if(t===void 0)return Array.from(e);if(!(Symbol.iterator in Object(e))){let n=Math.min(t,e.length);return Array.from({length:n},(t,n)=>e[n])}let n=[];for(let r of e)if(n.push(r),n.length===t)break;return n}function j(e){"@babel/helpers - typeof";return j=typeof Symbol==`function`&&typeof Symbol.iterator==`symbol`?function(e){return typeof e}:function(e){return e&&typeof Symbol==`function`&&e.constructor===Symbol&&e!==Symbol.prototype?`symbol`:typeof e},j(e)}function M(e,t){if(j(e)!=`object`||!e)return e;var n;if(typeof Symbol<`u`&&(n=e[Symbol.toPrimitive])!==void 0){var r=n.call(e,t||`default`);if(j(r)!=`object`)return r;throw TypeError(`@@toPrimitive must return a primitive value.`)}return(t===`string`?String:Number)(e)}function N(e,t,n){return(t=function(e){var t=M(e,`string`);return j(t)==`symbol`?t:t+``}(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}var ee=1<<24,P=2048,te=4096,F=8192,ne=16384,re=32768,ie=1<<25,I=65536,L=1<<19,R=1<<28,ae=1<<21,z=1<<22,oe=1<<23,se=1<<26,ce=Symbol(`$state`),le=Symbol(`component`),ue=Symbol(`legacy props`),de=Symbol(`attributes`),fe=Symbol(`class`),pe=Symbol(`style`),me=Symbol(`text`),B=Symbol(`form reset`);new class extends Error{constructor(...e){super(...e),N(this,`name`,`StaleReactionError`),N(this,`message`,"The reaction that called `getAbortSignal()` was re-run or destroyed")}};var he=!!globalThis.document?.contentType&&globalThis.document.contentType.includes(`xml`),ge={},_e=Symbol(`uninitialized`),V=`http://www.w3.org/2000/svg`,ve=`http://www.w3.org/1998/Math/MathML`;function ye(e){console.warn(`https://svelte.dev/e/hydration_mismatch`)}var be=!1;function xe(e){be=e}var Se=!1;function Ce(e){Se=e}var we;function Te(e){if(e===null)throw ye(),ge;return we=e}function Ee(){return Te(ha(we))}function H(e){if(be){if(ha(we)!==null)throw ye(),ge;we=e}}function et(e=1){if(be){for(var t=e,n=we;t--;)n=ha(n);we=n}}function tt(e=!0){for(var t=0,n=we;;){if(Ta(n)===8){var r=ao(n)??``;if(r===`]`){if(t===0)return n;--t}else(r===`[`||r===`[!`||r.startsWith(`[?`)||r[0]===`[`&&!isNaN(Number(r.slice(1))))&&(t+=1)}var i=ha(n);e&&io(n),n=i}}function U(e){if(!e||Ta(e)!==8)throw ye(),ge;return ao(e)??``}function nt(e){return e===this.v}function rt(e){return!function(e,t){return e==e?e!==t||typeof e==`object`&&!!e||typeof e==`function`:t==t}(e,this.v)}function it(e){throw Error(`https://svelte.dev/e/effect_update_depth_exceeded`)}function at(e){throw Error(`https://svelte.dev/e/invalid_bundler_config`)}var ot=!1,st=[];function W(){var e=st;st=[],O(e)}function ct(e){if(st.length===0&&!Cn){var t=st;queueMicrotask(()=>{t===st&&W()})}st.push(e)}function lt(){for(;st.length>0;)W()}var ut=~(P|te);function dt(e,t){e.f=e.f&ut|t}function ft(e){e.f&512||e.edges===null?dt(e,0):dt(e,te)}var pt=null;function mt(e){pt=e}function ht(e,t=!1,n){pt={p:pt,i:!1,c:null,e:null,s:e,x:null,r:lc,l:ot&&!t?{s:null,u:null,$:[]}:null}}function gt(e){var t=pt,n=t.e;if(n!==null){t.e=null;for(var r of n)es(r)}return e!==void 0&&(t.x=e),t.i=!0,pt=t.p,_t(e)}function _t(e={}){return v(e,le,{value:!0}),e}function vt(){return!ot||pt!==null&&pt.l===null}var yt=null;function bt(e,t){if(t.has(e))throw TypeError(`Cannot initialize the same private elements twice on an object`)}function xt(e,t){bt(e,t),t.add(e)}function St(e,t,n){bt(e,t),t.set(e,n)}function Ct(e,t,n){if(typeof e==`function`?e===t:e.has(t))return arguments.length<3?t:n;throw TypeError(`Private element is not present on this object`)}function wt(e,t,n){return e.set(Ct(e,t),n),n}function G(e,t){return e.get(Ct(e,t))}function Tt(e,t,n,r){r(t.map(vt()?en:nn))}function Et(e){for(;e.merged!==null;)e=e.merged;return e}function en(e){var t=2|P;return lc!==null&&(lc.f|=L),{ctx:pt,deps:null,dv:null,edges:null,effects:null,equals:nt,f:t,fn:e,reactions:null,mv:0,rv:0,v:_e,wv:0,parent:lc,ac:null}}function tn(e){let t=en(e);return fc(t),t}function nn(e){let t=en(e);return t.equals=rt,t}function rn(e){var t=e.effects;if(t!==null){e.effects=null;for(var n=0;n<t.length;n+=1)ps(t[n])}}function an(e){var t=lc,n=e.parent;if(!tc&&n!==null&&e.v!==_e&&n.f&24576)return console.warn(`https://svelte.dev/e/derived_inert`),ft(e),e.v;uc(n);try{return rn(e),pl(e)}finally{uc(t)}}function on(e){var t=e;if(ul(t)){var n=xn?.records,r=n?.get(t),i=r===void 0?null:cl(t);if(r!==void 0&&al(r.deps,r.dv,i)){if(ll(i))return;n.delete(t),yl(t,r)}else an(t)}}function sn(e){return e}function cn(e){if(e.effects!==null)for(let t of e.effects)t.teardown&&t.fn!==null&&Tl(t)}var ln,un=null,dn=null,fn=null,pn=null,mn=null;function hn(e){mn=e}function gn(e){var t=mn={reverted_values:new Map(mn?.reverted_values),derived_cache:null,parent:mn};for(let[n,r]of e??[])t.reverted_values.set(n,r);return t}function _n(e,t){for(var n=mn;n!==null;n=n.parent){var r=n.reverted_values;if(t!==void 0){var i=r.get(e);if(i===void 0||i.v===yn(e))continue;r.set(t,{v:t.v,wv:rl(),e:!1,assigned:!1})}r.delete(e),n.derived_cache?.clear()}}var vn=null;function yn(e){return(vn?.get(e)??e).v}var bn=null,xn=null,Sn=null,Cn=!1,wn=null,Tn=null,En=0,er=0;function tr(){return++er}var nr=1,rr=null,ir=0,ar=[],or=[],sr=new WeakMap,cr=new WeakMap,lr=new WeakMap,ur=new WeakMap,dr=new WeakMap,fr=new WeakMap,pr=new WeakMap,mr=new WeakMap,hr=new WeakMap,gr=new WeakMap,_r=new WeakMap,vr=new WeakSet,yr=class e{constructor(){xt(this,vr),N(this,`id`,nr++),N(this,`started`,!1),N(this,`linked`,!0),N(this,`prev`,null),N(this,`next`,null),N(this,`async_deriveds`,null),N(this,`current`,new Map),N(this,`previous`,new Map),N(this,`records`,null),N(this,`folded`,[]),St(this,sr,null),St(this,cr,null),St(this,lr,null),St(this,ur,[]),St(this,dr,null),St(this,fr,null),St(this,pr,[]),St(this,mr,null),St(this,hr,null),N(this,`is_fork`,!1),N(this,`merged`,null),N(this,`merge_requests`,null),St(this,gr,!1),St(this,_r,!1),dn===null?un=dn=this:(dn.next=this,this.prev=dn),dn=this}is_skipped(e){for(var t=e;t!==null;t=t.parent)if(Ct(vr,this,xr).call(this,t))return!0;return!1}is_blocked_by(e,t=null){return!1}is_boundary_ready(e){return!0}skip_effect(e){(G(mr,this)??wt(mr,this,new Set)).add(e),G(hr,this)?.delete(e)}unskip_effect(e){(G(mr,this)?.delete(e)||!G(hr,this)?.has(e)&&e.f&268435456)&&this.revalidate_branch(e),(G(hr,this)??wt(hr,this,new Set)).add(e)}get has_skipped_branches(){return G(mr,this)!==null&&G(mr,this).size>0}unskip_new_effect(e){(G(hr,this)??wt(hr,this,new Set)).add(e)}revalidate_branch(e){for(var t=e.first;t!==null;t=t.next){var n=t.f;!(n&24576)&&!Ct(vr,this,xr).call(this,t)&&(!(n&131168)&&t.fn!==null&&this.schedule(t,te),this.revalidate_branch(t))}}capture(e,t,n,r=!1,i=null){var a=this.previous.get(e),o=_i(this,e);a===void 0&&((a=o?.previous.get(e))!==void 0||e.v===_e&&e.f&4194306||(a={v:e.v,wv:e.wv,e:(e.f&oe)!==0,assigned:(e.f&se)!==0}),a!==void 0&&this.previous.set(e,a)),tc?_n(e):a!==void 0&&(mn?.reverted_values.set(e,a),mn?.derived_cache?.clear());var s={v:t,wv:n?e.wv:rl(),e:r,assigned:!!(e.f&2),async:(e.f&z)!==0};this.current.set(e,s),di&&(fi??(fi=new Set)).add(e),vn?.set(e,s),n&&tl(),bn?.delete(e),!this.is_fork&&o!==null&&o.previous.set(e,s),!this.is_fork&&!n&&o===null&&vi(e,s),n||(er++,this.mark(e,P,i))}deactivate(){fn=pn=xn=null}flush(){var e=gn(this.previous);try{Ct(vr,this,Cr).call(this)}finally{En=0,Tn=wn=Sn=null,mn=e.parent,this.deactivate()}}discard(){Ct(vr,this,ii).call(this,G(cr,this)),Ct(vr,this,si).call(this),G(dr,this)?.resolve()}commit_writes(){}increment(e){}decrement(e){}oncommit(e){(G(sr,this)??wt(sr,this,new Map)).set(e,mi?.size?mi:null)}ondiscard(e){(G(cr,this)??wt(cr,this,new Map)).set(e,mi?.size?mi:null)}settled(){return(G(dr,this)??wt(dr,this,k())).promise}static ensure(){if(fn===null){let t=fn=new e;pn===null&&!Cn&&ct(()=>{t.started||t.flush()})}return fn}activate(){fn=this,xn=this,rr!==this.id&&(rr=null)}with_view(e){return xn===this?e():Si(()=>(this.activate(),e()))}get_record(e){return this.records?.get(e)}mark(e,t,n=null){var r=e.reactions;if(r!==null)for(var i=vt(),a=r.length,o=0;o<a;o++){var s=r[o],c=s.f;if(i||s!==lc){var l=(c&P)===0;if(ts&&c&131072){if(!this.is_fork){l&&dt(s,t);var u=s;yi.size===0&&ct(bi),yi.set(u,this)}}else if(c&2){l&&dt(s,t);var d=s;bn?.delete(d),d.mv!==er&&(d.mv=er,this.mark(d,te,n))}else if(l){var f=s;c&16&&pi!==null&&(dt(f,t),pi.add(f)),n===null?this.schedule(f,t):(dt(f,t),n.push(f))}}}}schedule(e,t){Sn=e,pn===this||!this.started&&!this.is_fork&&e===ac||!this.started&&!this.is_fork&&this.prev===null&&this.next===null&&xn===null?Ct(vr,this,ai).call(this,e,t):(e.f&2097152||(t=te),Ct(vr,this,ni).call(this,e,t))}};ln=yr;function br(){return!1}function xr(e){if(G(mr,this)?.has(e))return!0;if(G(hr,this)?.has(e))return!1;if(e.f&268435456)return!0;for(var t=this.folded.length-1;t>=0;t--){var n=this.folded[t];if(G(mr,n)?.has(e))return!0;if(G(hr,n)?.has(e))return!1}return!1}function Sr(e){var t=[];for(let i of G(pr,this))if(!(i.f&24576||!(i.f&6144))){for(var n=i,r=!1;n.parent!==null;)if((n=n.parent).f&96){if(n.wv===e){r=!0;break}n.wv=e}r||t.push(n)}return wt(pr,this,[]),t}function Cr(){for(var e=this;e!==null;)e=Ct(vr,e,wr).call(e)}function wr(){if(fn=pn=this,G(lr,this)!==null&&G(ur,this).length>0){for(let t of G(ur,this)){var e=G(lr,this).get(t)??0;e<=1?G(lr,this).delete(t):G(lr,this).set(t,e-1)}G(ur,this).length=0}if(mn?.derived_cache?.clear(),this.started=!0,rr=this.id,G(fr,this)!==null){for(let[e,t]of G(fr,this))Ct(vr,this,ai).call(this,e,t);G(fr,this).clear()}this.activate();var t=wn=[],n=[],r=Tn=[];for(ir+1;G(pr,this).length>0;){En++>1e3&&(Ct(vr,this,si).call(this),ui());var i=++ir,a=Ct(vr,this,Sr).call(this,i);ar.push(a),or.push(i);try{for(let e=0;e<a.length;e++){var o=a[e];o.f&16384||Ct(vr,this,Tr).call(this,o,t,n,i)}}catch(e){let i=Ct(vr,this,br).call(this);if(i)Ct(vr,this,ri).call(this,n),Ct(vr,this,ri).call(this,t),Ct(vr,this,ri).call(this,G(pr,this)),Ct(vr,this,ri).call(this,r);else{for(let e of G(pr,this))dt(e,0);for(let e of r)dt(e,0)}wt(pr,this,[]);for(let e of a)Ci(e,0);throw i||this.discard(),e}finally{ar.pop(),or.pop()}if(G(pr,this).length>0){for(let e of n)G(pr,this).push(e);for(let e of t)G(pr,this).push(e);n.length=0,t.length=0}}if(fn=null,r.length>0){var s=ln.ensure();for(let e of r)e.f&6144&&s.schedule(e,te)}if(Tn=wn=null,this.merge_requests!==null&&this.merge_requests.size>0){let e=Array.from(this.merge_requests,Et).filter(e=>e!==this&&e.linked&&!e.is_fork).sort((e,t)=>e.id-t.id);if(this.merge_requests.clear(),e.length>0){Ct(vr,this,ri).call(this,n),Ct(vr,this,ri).call(this,t);for(var c=this,l=e.length;l--;){var u=e[l];u!==c&&(Ct(vr,u,ti).call(u,c),c=u)}return c}}let d=Ct(vr,this,Er).call(this);if(d)return Ct(vr,this,ri).call(this,n),Ct(vr,this,ri).call(this,t),Ct(vr,d,ti).call(d,this),d;Ct(vr,this,oi).call(this,!0),Ct(vr,this,ii).call(this,G(sr,this));var f=di,p=fi;try{di=!0,gi(t,gi(n))}finally{di=f,fi=p}G(dr,this)?.resolve();var m=fn;if(G(lr,this)?.size||G(pr,this).length!==0&&m===null||Ct(vr,this,si).call(this),m!==null&&mn!==null)for(let[e,t]of mn.reverted_values)m.previous.get(e)?.wv!==t.wv&&mn.reverted_values.delete(e);return m}function Tr(e,t,n,r){e.wv=r-1;for(var i=e.first;i!==null;){var a=i.f,o=!!(a&96);if(!(o&&i.wv<r||a&139264||Ct(vr,this,xr).call(this,i))&&i.fn!==null){o?a&64&&(i.wv=r-1):a&4?t.push(i):a&1048576?n.push(i):ul(i)&&Tl(i);var s=i.first;if(s!==null){i=s;continue}}for(;i!==null;){var c=i.next;if(c!==null){i=c;break}i=i.parent}}}function Er(){for(var e=this.prev;e!==null;e=e.prev)if(!e.is_fork&&Ct(vr,this,ei).call(this,e))return e;return null}function ei(e){for(let t of this.current.keys())if(e.current.has(t))return!0;return!1}function ti(e){if(e.merge_requests!==null){for(let t of e.merge_requests)(this.merge_requests??(this.merge_requests=new Set)).add(t);e.merge_requests.clear()}for(let[t,n]of e.current){if(!this.previous.has(t)){let n=e.previous.get(t);n&&this.previous.set(t,n)}this.current.set(t,n)}for(let[t,n]of e.records??[])t.f&16||(this.records?.get(t),(this.records??(this.records=new Map)).set(t,n),e.records?.delete(t));if(G(ur,e).length>0){for(let t of G(ur,e))G(ur,this).push(t);G(ur,e).length=0}if(G(fr,e)!==null){for(let[t,n]of G(fr,e))Ct(vr,this,ni).call(this,t,n);G(fr,e).clear()}let t=()=>e.discard();this.oncommit(t),this.ondiscard(t),e.merged=this,Ct(vr,e,si).call(e)}function ni(e,t){(t===2048||G(fr,this)?.get(e)!==2048)&&(G(fr,this)??wt(fr,this,new Map)).set(e,t)}function ri(e){for(var t=0;t<e.length;t+=1){var n=e[t],r=n.f&(P|te);r!==0&&(Ct(vr,this,ni).call(this,n,n.dv===null?te:r),dt(n,0))}}function ii(e){e!==null&&e.size!==0&&(iu(()=>{for(let[n,r]of e)if(r===null)n(this);else{var t=gn();for(let[e,n]of r)t.reverted_values.has(e)&&t.reverted_values.set(e,n);try{n(this)}finally{mn=t.parent}}}),e.clear())}function ai(e,t){e.f&2048||dt(e,t),G(pr,this).push(e)}function oi(e=!1){var t=this.records;if(t!==null){this.records=null;for(let[n,r]of t)n.f&16386||(e&&yl(n,r),xl(n))}}function si(){if(this.linked){var e=this.prev,t=this.next;e===null?un=t:e.next=t,t===null?dn=e:t.prev=e,this.linked=!1,Ct(vr,this,oi).call(this)}}function ci(e){return li(e)}function li(e){var t=Cn,n=xn===fn?null:xn;Cn=!0;try{var r;for(e&&(li(),r=e());;){if(lt(),fn===null)return r;fn.flush()}}finally{Cn=t,xn=n}}function ui(){try{it()}catch(e){So(e,Sn)}}var di=!1,fi=null,pi=null,mi=null;function hi(e){if((e.f&32772)!=4)return!1;for(var t=e.b;t!==null;t=t.parent)if(t.is_pending)return t.defer_effect(e),!0;return!1}function gi(e,t=null){var n=e.length;if(n===0)return t;for(var r=0;r<n;){var i=e[r++];if(!(i.f&24576)&&!fn?.is_skipped(i)&&!hi(i)&&ul(i)){pi=new Set;var a=gc;if(Tl(i),i.edges===null&&i.first===null&&i.nodes===null&&i.teardown===null&&i.ac===null&&hs(i),pi?.size>0){var o=mn;t!==null&&gn(t);var s=mi;mi=new Map(t);try{for(let e of pi){if(e.f&24576||fn?.is_skipped(e))continue;let t=[e],n=e.parent;for(;n!==null;)pi.has(n)&&(pi.delete(n),t.push(n)),n=n.parent;for(let e=t.length-1;e>=0;e--){let n=t[e];n.f&24576||fn?.is_skipped(n)||Tl(n)}}}finally{mi=s,pi?.clear(),mn=o}}if(gc!==a&&fn!==null&&fi!==null)for(let e of fi){var c=fn.current.get(e);c!==void 0&&c.wv>a&&(t??(t=new Map)).set(e,c)}}fi?.clear()}return pi=null,t}function _i(e,t){for(var n=e.next;n!==null&&(n.is_fork||!n.current.has(t));)n=n.next;return n}function vi(e,t){tl(),e.v=t.v,e.wv=t.wv,e.f=t.e?e.f|oe:e.f&~oe,e.f&2&&(e.f|=se,ft(e))}var yi=new Map;function bi(){ci(()=>{let e=yi;yi=new Map;for(let[t,n]of e){let e=xi.get(t);t.f&16384||!(t.f&10240)&&(t.f&4096||dt(t,te),ul(t)===!1)||ra(e)}})}var xi=new WeakMap;function Si(e){var t=xn;xn=null;try{return e()}finally{xn=t}}function Ci(e,t){if(!(t!==0&&e.f&32&&e.wv<t)){dt(e,0);for(var n=e.first;n!==null;)Ci(n,t),n=n.next}}function wi(e,t){return{f:0,v:e,reactions:null,equals:nt,rv:0,wv:0}}function Ti(e,t){let n=wi(e,t);return fc(n),n}function Ei(e,t=!1,n=!0){let r=wi(e);if(t||(r.equals=rt),ot&&n&&pt!==null&&pt.l!==null){var i;((i=pt.l).s??(i.s=[])).push(r)}return r}function ea(e){if(ac!==null){var t=ac.f;(t&131072||!sc&&t&4194322)&&vt()&&(dc===null||!dc.has(e))&&function(e){throw Error(`https://svelte.dev/e/state_unsafe_mutation`)}()}}function K(e,t,n=!1){return ea(e),ta(e,t,n)}function ta(e,t,n=!1){return na(e,n?oa(t):t,Tn)}function na(e,t,n=null){var r=e.equals(t)&&!(e.f&8388608),i=vn?.get(e);if(!r||i!==void 0&&(i.e||!e.equals.call(i,t))){var a=yr.ensure();(e.f&67110914)==2050&&an(e),a.capture(e,t,r,!1,n),vt()&&lc!==null&&!(lc.f&6240)&&function(e){oc!==null&&(hc??(hc=[])).push(e)}(e)}else tc&&_n(e);return t}function ra(e){{let t=e,n=e.v+1;ea(t),na(t,n,Tn)}}function ia(e){ta(e,e.v+1)}function aa(e){return((tc&&e.wv<=nc?mn?.reverted_values.get(e):void 0)??vn?.get(e)??e).v}function oa(e){if(typeof e!=`object`||!e||ce in e||le in e)return e;let t=C(e);if(t!==x&&t!==S)return e;var n=new Map,r=m(e),i=Ti(0),a=null,o=Sc,s=e=>{if(Sc===o)return e();var t=ac,n=Sc;cc(null),Cc(o);var r=e();return cc(t),Cc(n),r},c=e;r&&n.set(`length`,Ti(e.length,a));var l=(e,t)=>s(()=>{var e=t?.writable?t.value:_e,n=Ti(e,a);try{n.v=oa(e)}catch{}return n});return new Proxy(c,{defineProperty(e,t,r){`value`in r&&r.configurable!==!1&&r.enumerable!==!1&&r.writable!==!1||function(e){throw Error(`https://svelte.dev/e/state_descriptors_fixed`)}(),ea(i);var o=n.get(t);return o===void 0?s(()=>{var e=Ti(r.value,a);return n.set(t,e),e}):ta(o,r.value,!0),!0},deleteProperty(e,t){ea(i);var r=n.get(t);if(r===void 0){var a=y(e,t);if(a===void 0)return!0;r=l(t,a),n.set(t,r)}else if(yn(r)===_e)return tc&&_n(r,i),!0;return ta(r,_e),ia(i),!0},get(r,i,o){if(i===ce)return e;var c=n.get(i);if(c===void 0){var l=i in r,u=l?y(r,i):void 0;(!l||u?.writable||!u&&ac!==null)&&(c=s(()=>Ti(u?oa(r[i]):_e,a)),n.set(i,c))}if(c!==void 0){var d=Y(c);return d===_e?Reflect.get(t,i,o):d}return Reflect.get(r,i,o)},getOwnPropertyDescriptor(e,t){this.has?.(e,t);var r=Reflect.getOwnPropertyDescriptor(e,t),i=n.get(t);if(i===void 0&&r===void 0&&ac!==null&&(i=l(t,r),n.set(t,i)),i!==void 0){var a=Y(i);if(a===_e)return;if(r&&`value`in r)r.value=a;else return{enumerable:!0,configurable:!0,value:a,writable:!0}}return r},has(e,r){if(r===ce)return!0;var i=n.get(r),o=i===void 0&&Reflect.has(e,r);return i!==void 0||(lc!==null||ac!==null)&&(!o||y(e,r)?.writable)?(i===void 0&&(i=s(()=>Ti(o?oa(e[r]):_e,a)),n.set(r,i)),Y(i)!==_e||r in t):o},set(e,a,o,c){ea(i);var u=n.get(a),d=y(e,a),f=u===void 0?d!==void 0:yn(u)!==_e;if(!f&&d===void 0&&a in e&&(!(y(t,a)??y(x,a))?.writable||!w(e)))return!0;if(r&&a===`length`)for(var p=o;p<yn(u);p+=1){var m=n.get(p+``);m===void 0&&p in e&&(m=l(p+``,y(e,p)),n.set(p+``,m)),m!==void 0&&ta(m,_e)}if(u===void 0)(!f||d?.writable)&&(u=l(a,d),ta(u,oa(o)),n.set(a,u));else{var h=s(()=>oa(o));ta(u,h)}if(d?.set&&d.set.call(c,o),!f){if(r&&typeof a==`string`){var g=n.get(`length`),_=Number(a);Number.isInteger(_)&&_>=yn(g)&&ta(g,_+1)}ia(i)}return!0},ownKeys(e){Y(i);var t=Reflect.ownKeys(e).filter(e=>{var t=n.get(e);return t===void 0||aa(t)!==_e});for(var[r,a]of n)aa(a)!==_e&&!T.call(e,r)&&t.push(r);return t},setPrototypeOf(){(function(e){throw Error(`https://svelte.dev/e/state_prototype_fixed`)})()}})}function sa(e){try{if(typeof e==`object`&&e&&ce in e)return e[ce]}catch{}return e}function ca(e,t){return Object.is(sa(e),sa(t))}var la,ua=at,da=at;function fa(){return document.createTextNode(``)}function pa(){return document.createTextNode(``)}function ma(e){return ua.call(e)}function ha(e){return da.call(e)}function q(e,t){if(!be)return ma(e);var n=ma(we);if(n===null)n=no(we,fa());else if(t&&Ta(n)!==3){var r=fa();return ro(n,r),Te(r),r}return t&&wa(n),Te(n),n}function ga(e,t=!1){if(!be){var n=ma(e);return n instanceof Comment&&ao(n)===``?ha(n):n}if(t){if(Ta(we)!==3){var r=fa();return we&&ro(we,r),Te(r),r}wa(we)}return we}function _a(e,t=!1){if(!be)return ma(e);var n=q(e,t);return H(e),n}function J(e,t=1,n=!1){let r=be?we:e;for(var i;t--;)i=r,r=ha(r);if(!be)return r;if(n){if(Ta(r)!==3){var a=fa();return r===null?i&&function(e,t){e.after(t)}(i,a):ro(r,a),Te(a),a}wa(r)}return Te(r),r}function va(e){e.textContent=``}function ya(){return mi!==null&&(lc.f&re)!==0}function ba(e,t,n){return t==null||t===`http://www.w3.org/1999/xhtml`?n?document.createElement(e,{is:n}):document.createElement(e):n?document.createElementNS(t,e,{is:n}):document.createElementNS(t,e)}function xa(){return document.createDocumentFragment()}function Sa(e=``){return document.createComment(e)}function Ca(e,t,n=``){if(t.startsWith(`xlink:`))e.setAttributeNS(`http://www.w3.org/1999/xlink`,t,n);else return e.setAttribute(t,n)}function wa(e){if(e.nodeValue.length<65536)return;let t=e.nextSibling;for(;t!==null&&Ta(t)===3;)t.remove(),e.nodeValue+=t.nodeValue,t=e.nextSibling}function Ta(e){if(e!=null)return e.nodeType}function Ea(e){return e.nodeName}function eo(e){return e.lastChild}function to(e){return e.parentNode}function no(e,t){return e.appendChild(t)}function ro(e,t){e.before(t)}function io(e){e.remove()}function ao(e){return e.nodeValue}function oo(e,t){e.value=t??``}function so(e,t){e.checked=t}function co(e,t){let n=e.value;e.defaultValue=t,e.value=n}function lo(e,t){let n=e.checked;e.defaultChecked=t,e.checked=n}function uo(e,t){return e.getAttribute(t)}function fo(e,t){e.removeAttribute(t)}function po(e,t){return e.hasAttribute(t)}function mo(e,t){e.innerHTML=t}function ho(e,t){return document.importNode(e,t)}function go(e,t,n,r){e.addEventListener(t,n,r)}function _o(e,t,n,r){e.removeEventListener(t,n,r)}function vo(e,t,n,r){e.style.setProperty(t,n,r)}function yo(e,t){e.style.removeProperty(t)}function bo(e,t,n){e.classList.toggle(t,n)}function xo(e){var t=lc;if(t===null)return e;if(!(t.f&32768)&&!(t.f&4))throw e;So(e,t)}function So(e,t){if(e===ge)throw e;if(!(t!==null&&t.f&16384)){for(;t!==null;){if(t.f&128&&!(t.f&33570816)){if(!(t.f&32768))throw e;try{t.b.error(e);return}catch(t){e=t}}t=t.parent}throw e}}function Co(e){lc===null&&(ac===null&&function(e){throw Error(`https://svelte.dev/e/effect_orphan`)}({rune:e}),function(e){throw Error(`https://svelte.dev/e/effect_in_unowned_derived`)}()),tc&&function(e){throw Error(`https://svelte.dev/e/effect_in_teardown`)}({rune:e})}function wo(e,t){var n=lc;n!==null&&n.f&8192&&(e|=F);var r={ctx:pt,deps:null,dv:null,edges:null,nodes:null,f:e|P|512,first:null,fn:t,last:null,next:null,parent:n,b:n&&n.b,prev:null,teardown:null,wv:0,ac:null,r:yt},i=r;if(e&4)wn===null?yr.ensure().schedule(r,P):wn.push(r);else if(t!==null){try{Tl(r)}catch(e){throw ps(r),e}i.edges===null&&i.teardown===null&&i.nodes===null&&i.first===i.last&&!(i.f&524288)&&(i=i.first,e&16&&e&65536&&i!==null&&(i.f|=I))}if(i!==null&&(i.parent=n,n!==null&&function(e,t){var n=t.last;n===null?t.last=t.first=e:(n.next=e,e.prev=n,t.last=e)}(i,n),ac!==null&&ac.f&2&&!(e&64))){var a=ac;(a.effects??(a.effects=[])).push(i)}return r}function To(e){let t=wo(0,null);return dt(t,0),t.teardown=e,t}function Eo(e){Co(`$effect`);var t=lc.f;if(!ac&&t&32&&pt!==null&&!pt.i){var n=pt;(n.e??(n.e=[])).push(e)}else return es(e)}function es(e){return wo(4,e)}var ts=!1;function ns(e){yr.ensure();let t=wo(64|L,e);return(e={})=>new Promise(n=>{e.outro?gs(t,()=>{ps(t),n(void 0)}):(ps(t),n(void 0))})}function rs(e){return wo(4,e)}function is(e,t=0){return wo(t,e)}function as(e,t=[],n=[],r=[]){Tt(r,t,n,t=>{wo(0,()=>{e(...t.map(Y))})})}function os(e,t=0){return wo(16|t,e)}function ss(e,t=0){return wo(ee|t,e)}function cs(e){return wo(32|L,e)}function ls(e){var t=e.teardown;if(t!==null){e.teardown=null;let n=tc,r=nc,i=mn,a=ac;rc(!0),cc(null);try{t.call(null)}catch(t){So(t,e.parent)}finally{rc(n,r),hn(i),cc(a)}}}function us(e,t=!1,n=null){var r=n===null?e.first:n.next;for(n===null&&(e.first=e.last=null);r!==null;){var i=r.next;r.f&64?(n!==null&&hs(r),fs(r)):ps(r,t),r=i}}function ds(e){for(var t=e.first;t!==null;){var n=t.next;t.f&64?(hs(t),fs(t)):t.f&32||ps(t),t=n}}function fs(e){e.parent=e.prev=e.next=null,function(e){for(let t=or.length-1;t>=0;t--)e.wv>=or[t]&&ar[t].push(e)}(e)}function ps(e,t=!0){var n=!1;try{t&&e.nodes!==null&&e.nodes.end!==null&&(ms(e.nodes.start,e.nodes.end),n=!0),e.f|=ie,us(e,t&&!n),wl(e);var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)e.stop();ls(e)}finally{}e.f^=ie,e.f|=ne;var i=e.parent;i!==null&&i.first!==null&&hs(e),e.next=e.prev=e.teardown=e.ctx=e.deps=e.dv=e.edges=e.fn=e.nodes=e.ac=e.b=e.r=null}function ms(e,t){for(;e!==null;){var n=e===t?null:ha(e);io(e),e=n}}function hs(e){var t=e.parent,n=e.prev,r=e.next;n!==null&&(n.next=r),r!==null&&(r.prev=n),t!==null&&(t.first===e&&(t.first=r),t.last===e&&(t.last=n))}function gs(e,t,n=!0){var r=[];e.f|=256,_s(e,r,!0);var i=()=>{n&&ps(e),t&&t()},a=r.length;if(a>0){var o=mn,s=()=>{if(!--a){var e=mn;try{o&&(o.derived_cache?.clear(),hn(o)),i()}finally{o&&hn(e)}}};for(var c of r)c.out(s)}else i()}function _s(e,t,n){if(!(e.f&8192)){e.f^=F;var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)(e.is_global||n)&&t.push(e);for(var i=e.first;i!==null;){var a=i.next;if(!(i.f&268435520)){var o=!!(i.f&65536)||!!(i.f&32)&&!!(e.f&16);_s(i,t,o?n:!1)}i=a}}}function vs(e){if(e.f&8448){var t=(e.f&R)===0;t&&(e.f&=-257),ys(e,!0,t)}}function ys(e,t,n){e.f&=~F,e.f&6144&&yr.ensure().schedule(e,te);for(var r=e.first;r!==null;){var i=r.next,a=!!(r.f&65536)||!!(r.f&32);r.f&268435776||ys(r,a?t:!1,n),r=i}var o=e.nodes&&e.nodes.t;if(n&&o!==null)for(let e of o)(e.is_global||t)&&e.in()}function bs(e,t){if(e.nodes)try{for(var n=e.nodes.start,r=e.nodes.end;n!==null;){var i=n===r?null:ha(n);no(t,n),n=i}}finally{}}var xs=null;function Ss(e,t){if(t){let t=document.body;e.autofocus=!0,ct(()=>{document.activeElement===t&&e.focus()})}}var Cs=!1;function ws(){Cs||(Cs=!0,go(document,`reset`,e=>{if(!(e.target instanceof HTMLFormElement))return;let t=e.target;Promise.resolve().then(function n(){if(e.eventPhase!==Event.NONE)setTimeout(n);else if(!e.defaultPrevented){var r=Reflect.get(HTMLFormElement.prototype,`elements`,t);for(let e of r)e[B]?.()}})},{capture:!0}))}function Ts(e){var t=ac,n=lc;cc(null),uc(null);try{return e()}finally{cc(t),uc(n)}}function Es(e,t,n,r=n){e.addEventListener(t,()=>Ts(n));let i=e[B];e[B]=i?()=>{i(),r(!0)}:()=>r(!0),ws()}function ec(e,t){return typeof t==`object`&&t?e.some(e=>e===t||sa(e)===t):e.includes(t)}var tc=!1,nc=0;function rc(e,t=gc){tc=e,nc=t}var ic={v:void 0,wv:0,e:!1,assigned:!1},ac=null,oc=null,sc=!1;function cc(e){ac=e}var lc=null;function uc(e){lc=e}var dc=null;function fc(e){ac!==null&&(ac.f&2097152||ac.f&2)&&(dc??(dc=new Set)).add(e)}var pc=null,mc=null,hc=null,gc=1,_c=[],vc=1,yc=1;function bc(){return yc-vc-(pc===null?0:pc.length)}var xc=0,Sc=0;function Cc(e){Sc=e}var wc=0,Tc=null,Ec=0,el=0;function tl(){(wc!==0||vn!==null)&&(Tc?.clear(),el++,Ec=tr())}function nl(){wc=0,Tc=null}function rl(e=!1){return e||tl(),++gc}function il(e){return vn===null?(on(e),e.wv):e.f&2?sn(e).wv:(vn.get(e)??e).wv}function al(e,t,n=null){if(e!==null){wc!==0&&vn!==null&&(wc+=t.length)>1e5&&(Tc??(Tc=new Map));for(var r=0;r<t.length;r++){var i=il(e[r]);if(ll(n))return!0;if(i!==t[r])return!1}}return!0}function ol(e,t,n=null,r=null){if(e!==null)for(var i=0;i<e.length;i++){if(ll(n))return!1;var a=e[i];if(a.f&2){var o=a;if(vn===null?on(a):o=sn(a),ll(n))return!1;if(o.wv>t){if(o===a?a.f&67108864:!(`dv`in o))return!0;if(r===null)r=new Set;else if(r.has(o))continue;if(ol(o.deps,t,n,r))return!0;r.add(o)}}else if(il(a)>t)return!0}return!1}function sl(e){return!!(e.f&4194320)&&xn?.get_record(e)||e}function cl(e){var t=e.f&2?e.parent:e;return ll(t)?null:t}function ll(e){return e!==null&&!!(e.f&16384)}function ul(e){var t=e.f;if(!(t&6144))return!1;if((t&67110912)==2048)return!0;var n=cl(e);if(t&67108864){if(ol(e.deps,e.wv,n))return!0}else{var r=sl(e),i=r.deps,a=r.dv;if(a===null)return!0;if(wc!==0&&(t&514)==2&&vn===null){var o=e,s=Ec;if(o.mv===s)return!1;if(!al(i,a,n))return!0;s===Ec&&!ll(n)&&(o.mv=s)}else if(!al(i,a,n))return!0}return ll(n)||t&512&&dt(e,0),!1}function dl(e,t,n,r=P){var i=e.reactions;if(i!==null&&!(dc!==null&&dc.has(e)))for(var a=0;a<i.length;a++){var o=i[a];if(o.f&2){var s=o;if(s.mv===n)continue;s.mv=n,dl(s,t,n,te)}else t===o&&yr.ensure().schedule(t,r)}}var fl=null;function pl(e){var t=pc,n=vc,r=mc,i=hc,a=ac,o=oc,s=dc,c=pt,l=sc,u=Sc,d=e.f,f=e.deps;vc=yc,hc=mc=pc=null,ac=d&96?null:e,dc=null,oc=e,mt(e.ctx),sc=!1,Sc=++xc;var p=fl;fl=null;try{e.f|=ae;var m=(0,e.fn)();if(e.f|=re,hl(e,d,m,!1),hc!==null&&vt()&&!sc&&yc>vc&&!(e.f&6146))for(var h=tr(),g=0;g<hc.length;g++)dl(hc[g],e,h);return hc!==null&&a!==null&&a===o&&a!==e&&(i===null?i=hc:i.push(...hc)),m}catch(t){var _=t;try{_=xo(t)}finally{hl(e,d,_,_===t)}return _}finally{fl?.signal,pc!==null&&ml(pc,pc.length),f!==null&&ml(f,bc()),e.f^=ae,yc=vc,vc=n,pc=t,mc=r,hc=i,ac=a,oc=o,dc=s,mt(c),sc=l,Sc=u,fl=p}}function ml(e,t){if(vc===1)for(let n=0;n<t;n++)e[n].rv=0;else for(let n=t-1;n>=0;n--)e[n].rv=_c.pop()}function hl(e,t,n,r){var i=e.deps,a=yc-vc,o=e.dv;if(!(e.f&16384)){if(t&2&&tc)tu(i,a,t,n,r);else if(t&2&&vn===null&&un!==null&&un.next!==null&&vl(e,t),pc===null&&vn===null&&o!==null&&a===i?.length&&e.edges===i&&!(t&4194320)){for(var s=0;s<a;s++)o[s]=i[s].wv;o.length!==a&&(o.length=a),t&2&&gl(e,n,r)}else _l(e,t,a,n,r)}}function gl(e,t,n){var r=e.f&~se;(n||r&8388608||!e.equals(t))&&(e.v=t,e.wv=rl(!0),r=n?r|oe:r&~oe),e.f=r,ft(e)}function _l(e,t,n,r,i){var a=!(t&4194304)&&(t&32784)!=32784?!1:xn!==null&&xn===fn,o=e.deps,s=o,c=bc();(pc!==null||c!==o?.length)&&(s=c===0?pc:o.slice(0,c).concat(pc??[]));var l=(!a&&vn===null?e.dv:mc)??[];if(vn===null)for(var u=0;u<n;u++)l[u]=s[u].wv;else for(u=0;u<n;u++){var d=s[u];if(!(d.f&2))l[u]=(vn.get(d)??d).wv;else{var f;l[f=u]??(l[f]=-1)}}if(vn!==null&&t&2){var p=e,m=vn.get(p);for(a=m!==void 0&&m.wv!==p.wv,u=0;!a&&u<n;u++)d=s[u],a=l[u]!==d.wv||!!(d.f&6144);a||vl(p,t)}l.length!==n&&(l.length=n);var h=a||bl(e),_=ac!==null&&!sc&&!!(e.f&512),v=e.edges;if(a&&v!==null){if(pc!==null){e.edges=v=v.slice();for(d of pc)if(!g.call(v,d)){var y;v.push(d),_&&((y=d).reactions??(y.reactions=[])).push(e)}}}else if(!h&&v===o){if(v!==null)for(u=c;u<v.length;u++)Cl(e,v[u]);if(_&&pc!==null){var b;for(d of pc)((b=d).reactions??(b.reactions=[])).push(e)}e.edges=s}else{var x=new Set(s);if(h)for(var S=un;S!==null;S=S.next)for(d of S.records?.get(e)?.deps??[])x.add(d);var C=h?Array.from(x):s;for(d of v??[])x.delete(d)||Cl(e,d);if(_){var w;for(d of x)((w=d).reactions??(w.reactions=[])).push(e)}e.edges=C}if(a){var T=xn;(T.records??(T.records=new Map)).set(e,t&2?{deps:s,dv:l,v:r,e:i,wv:function(e,t,n,r){return e.wv}(e,T,r,i),ac:fl}:{deps:s,dv:l,ac:fl})}else e.deps=s,e.dv=l,t&2&&(gl(e,r,i),xn?.records?.delete(e))}function vl(e,t){var n=e.dv;if(!(n===null||n.length===0||t&67108864)){for(var r,i=un;i!==null;i=i.next)if(i!==xn&&!i.records?.has(e)){var a;r??(r={deps:e.deps,dv:n.slice(),v:e.v,wv:e.wv,e:!!(t&8388608)}),((a=i).records??(a.records=new Map)).set(e,r)}}}function yl(e,t){if(e.deps=t.deps,e.dv=e.f&2?t.dv.slice():t.dv,e.f&2){var n=e;n.v=t.v,n.wv=t.wv,n.f=(t.e?n.f|oe:n.f&~oe)&~se,ft(n)}e.ac=t.ac??null,t.ac=null}function bl(e){for(var t=un;t!==null;t=t.next)if(t.records?.has(e))return!0;return!1}function xl(e){var t=e.edges,n=e.deps;if(!(t===n||bl(e))){for(var r of t)n!==null&&g.call(n,r)||Cl(e,r);e.edges=n}}function Sl(e,t){var n=e.reactions??(e.reactions=[]);g.call(n,t)||n.push(t)}function Cl(e,t){let n=t.reactions;if(n!==null){var r=h.call(n,e);if(r!==-1){var i=n.length-1;i===0?n=t.reactions=null:(n[r]=n[i],n.pop())}}if(n===null&&t.f&2&&(pc===null||!g.call(pc,t))){var a=t;a.f&512&&(a.f^=512,bn?.delete(a)),a.v!==_e&&ft(a),function(e){if(e.effects!==null)for(let t of e.effects)(t.teardown||t.f&0x8000000)&&(t.teardown?.(),t.fn!==null&&(t.teardown=E),wl(t),us(t))}(a),wl(a)}}function wl(e){var t=e.edges;if(t!==null)for(var n=0;n<t.length;n++)Cl(e,t[n])}function Tl(e){var t=e.f;if(!(t&16384)){dt(e,0);var n=lc;lc=e;try{if(t&16777232?ds(e):us(e),ls(e),e.f&16384)return;var r=pl(e);e.teardown=typeof r==`function`?r:null,t&96||(e.wv=gc)}finally{lc=n}}}async function El(){await Promise.resolve(),ci()}function Y(e){var t=e.f,n=!!(t&2),r=!1;xs?.add(e);var i=null,a=!1;if(ac!==null&&!sc&&!(lc!==null&&lc.f&16384)&&(dc===null||!dc.has(e))){r=n&&!(e.f&512)&&!!(ac.f&512);var o=ac.deps;if(ac.f&2097152)e.rv<vc&&(vc!==1&&_c.push(e.rv),e.rv=yc++,pc===null?(o===null||o[e.rv-vc]!==e)&&(pc=[e]):pc.push(e)),a=!0;else{i=ac;var s=ac.edges;s!==null&&g.call(s,e)||(ac.edges=s===null?[e]:[...s,e]),Sl(e,ac)}}if(tc){var c=nu(e);if(c!==void 0){if(c.e)throw c.v;return c.v}}var l;if(n){var u=e,d=!(t&32768)&&u.edges===null;if(r&&(u.f|=512),!(t&512)&&!d){var f=wc===0;f&&(wc=1,Ec=tr());try{vn===null?on(u):l=sn(u)}finally{f&&nl(),r&&(cn(u),eu(u))}}else vn===null?on(u):l=sn(u);if(l!==void 0&&a){var p=e.rv-vc,m=mc??(mc=Array(p+1)),h=m[p];h===void 0?m[p]=l.wv:h!==l.wv&&(m[p]=-1)}}else vn!==null&&(l=vn.get(e));if(i!==null&&function(e,t,n){var r=sl(e),i=r.deps;r.dv===null||i!==null&&g.call(i,t)||(r.deps=i===null?[t]:[...i,t],r.dv.push(n))}(i,e,l===void 0?e.wv:l.wv),l!==void 0&&l!==e){if(l.e)throw l.v;return l.v}if(e.f&8388608)throw e.v;return e.v}function eu(e){if(e.f|=512,e.edges!==null)for(let t of e.edges)Sl(t,e),t.f&2&&!(t.f&512)&&(cn(t),eu(t))}function tu(e,t,n,r,i){for(var a=0,o=bc(),s=0;s<t;s++){var c=s<o?e[s]:pc[s-o];a=Math.max(a,ru(c))}ic={v:r,wv:a,e:i,assigned:(n&se)!==0}}function nu(e){var t,n=e.wv>nc?void 0:mn?.reverted_values.get(e);if(!(e.f&2))return n;var r=e,i=(t=mn??gn()).derived_cache??(t.derived_cache=new Map),a=i.get(r);if(a!==void 0)return a;var o=n??vn?.get(r),s=o===void 0?(r.f&se)!==0:o.assigned,c=o===void 0&&!s?r.dv:null,l=r.deps??[],u=s||c!==null,d=c?.length??l.length;o??(o={v:r.v,wv:r.wv,e:!!(r.f&8388608),assigned:!!(r.f&67108864)});for(var f=0;u&&f<d;f++){var p=ru(l[f]);u=c===null?p<=o.wv:p===c[f]}return u?a=o:(an(r),a=ic,o.wv<a.wv&&!o.e&&!a.e&&r.equals.call(o,a.v)&&(a.wv=o.wv)),i.set(r,a),a}function ru(e){return(nu(e)??vn?.get(e)??e).wv}function iu(e){var t=sc;try{return sc=!0,e()}finally{sc=t}}function au(e){if(!(typeof e!=`object`||!e||e instanceof EventTarget)){if(ce in e)ou(e);else if(!Array.isArray(e))for(let t in e){let n=e[t];typeof n==`object`&&n&&ce in n&&ou(n)}}}function ou(e,t=new Set){if(typeof e==`object`&&e&&!(e instanceof EventTarget)&&!t.has(e)){t.add(e),e instanceof Date&&e.getTime();for(let n in e)try{ou(e[n],t)}catch{}let n=C(e);if(n!==Object.prototype&&n!==Array.prototype&&n!==Map.prototype&&n!==Set.prototype&&n!==Date.prototype){let t=b(n);for(let n in t){let r=t[n].get;if(r)try{r.call(e)}catch{}}}}}function su(e){return e.endsWith(`capture`)&&e!==`gotpointercapture`&&e!==`lostpointercapture`}var cu=[`beforeinput`,`click`,`change`,`dblclick`,`contextmenu`,`focusin`,`focusout`,`input`,`keydown`,`keyup`,`mousedown`,`mousemove`,`mouseout`,`mouseover`,`mouseup`,`pointerdown`,`pointermove`,`pointerout`,`pointerover`,`pointerup`,`touchend`,`touchmove`,`touchstart`];function lu(e){return cu.includes(e)}var uu=`allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback`.split(`.`),du={formnovalidate:`formNoValidate`,ismap:`isMap`,nomodule:`noModule`,playsinline:`playsInline`,readonly:`readOnly`,defaultvalue:`defaultValue`,defaultchecked:`defaultChecked`,srcobject:`srcObject`,novalidate:`noValidate`,allowfullscreen:`allowFullscreen`,disablepictureinpicture:`disablePictureInPicture`,disableremoteplayback:`disableRemotePlayback`};function fu(e){return e=e.toLowerCase(),du[e]??e}[...uu];var pu=[`touchstart`,`touchmove`];function mu(e){return pu.includes(e)}var hu=Symbol(`events`),gu=Symbol(`propagation stopped at`),_u=new Set,vu=new Set;function yu(e,t,n,r={}){var i=yt!=null;function a(...e){if(i)return Ts(()=>n?.apply(this,e));var a=e[0];if(r.capture||Eu.call(t,a),r.capture||a[gu]!==t)return Ts(()=>n?.call(this,a))}return go(t,e,a,r),a}function bu(e,t,n,r,i){var a={capture:r,passive:i},o=yu(e,t,n,a);yt==null&&(t===document.body||t===window||t===document||t instanceof HTMLMediaElement)&&To(()=>{_o(t,e,o,a)})}function X(e,t,n){(t[hu]??(t[hu]={}))[e]=n}function xu(e){for(var t=0;t<e.length;t++)_u.add(e[t]);for(var n of vu)n(e)}var Su=new Map;function Cu(e){var t=new Set,n=n=>{for(var r=0;r<n.length;r++){var i=n[r];if(!t.has(i)){t.add(i);var a=mu(i);for(let t of[e,document]){var o=Su.get(t);o===void 0&&(o=new Map,Su.set(t,o));var s=o.get(i);s===void 0?(t.addEventListener(i,Eu,{passive:a}),o.set(i,1)):o.set(i,s+1)}}}};return n(_(_u)),vu.add(n),()=>{for(var r of t)for(let t of[e,document]){var i=Su.get(t),a=i.get(r);--a==0?(t.removeEventListener(r,Eu),i.delete(r),i.size===0&&Su.delete(t)):i.set(r,a)}vu.delete(n)}}var wu=null,Tu=!1;function Eu(e){var t=this,n=e.cancelBubble;if(!(n&&e[gu]===t)){n||delete e[gu];var r=t.ownerDocument,i=e.type,a=e.composedPath?.()||[],o=a[0]||e.target;wu=e,Tu||(Tu=!0,setTimeout(()=>{Tu=!1,wu=null}));var s=0,c=wu===e&&e[hu];if(c){var l=a.indexOf(c);if(l!==-1&&(t===document||t===window)){e[hu]=t;return}var u=a.indexOf(t);if(u===-1)return;l<=u&&(s=l)}if((o=a[s]||e.target)!==t){v(e,`currentTarget`,{configurable:!0,get(){return o||r}});var d=ac,f=lc;cc(null),uc(null);try{for(var p,m=[];o!==null&&o!==t;){try{var h=o[hu]?.[i];h==null||o.disabled&&e.target!==o||h.call(o,e)}catch(e){p?m.push(e):p=e}if(e.cancelBubble){n||(e[gu]=t);break}s++,o=s<a.length?a[s]:null}if(p){for(let e of m)queueMicrotask(()=>{throw e});throw p}}finally{o=null,e[hu]=t,delete e.currentTarget,cc(d),uc(f)}}}}var ed=globalThis?.window?.trustedTypes&&globalThis.window.trustedTypes.createPolicy(`svelte-trusted-html`,{createHTML:e=>e});function td(e){var t,n=ba(`template`);return mo(n,(t=e.replaceAll(`<!>`,`<!---->`),ed?.createHTML(t)??t)),n.content}function nd(e,t){var n=lc;n.nodes===null&&(n.nodes={start:e,end:t,a:null,t:null})}function rd(e,t){var n=!!(t&1),r,i=!e.startsWith(`<!>`);return()=>{if(be)return nd(we,null),we;r===void 0&&(r=td(i?e:`<!>`+e),n||(r=ma(r)));var t=ho(r,!0);return n?nd(ma(t),eo(t)):nd(t,t),t}}function id(e,t,n=`svg`){var r=!e.startsWith(`<!>`),i=!!(t&1),a=`<${n}>${r?e:`<!>`+e}</${n}>`,o;return()=>{if(be)return nd(we,null),we;if(!o){var e=ma(td(a));if(i)for(o=xa();ma(e);)no(o,ma(e));else o=ma(e)}var t=ho(o,!0);return i?nd(ma(t),eo(t)):nd(t,t),t}}function ad(e,t){return id(e,t,`svg`)}function od(){if(be)return nd(we,null),we;var e=xa(),t=Sa(``),n=pa();return no(e,t),no(e,n),nd(t,n),e}function Z(e,t){if(be){var n=lc;n.f&32768&&n.nodes.end!==null||(n.nodes.end=we),Ee()}else e!==null&&ro(e,t)}var sd=I|L,cd=new WeakMap,ld=new WeakMap,ud=new WeakMap,dd=new WeakMap,fd=new WeakMap,pd=new WeakMap,md=new WeakMap,hd=new WeakMap,gd=new WeakMap,_d=new WeakMap,vd=new WeakMap,yd=new WeakSet,bd=class{constructor(e,t,n,r){xt(this,yd),N(this,`parent`,void 0),N(this,`is_pending`,!1),N(this,`transform_error`,void 0),St(this,cd,void 0),St(this,ld,be?we:null),St(this,ud,void 0),St(this,dd,void 0),St(this,fd,void 0),St(this,pd,null),St(this,md,null),St(this,hd,null),St(this,gd,null),N(this,`local_pending_count`,0),St(this,_d,!1),St(this,vd,[]),N(this,`effect_pending`,null),N(this,`effect_pending_subscriber`,null),wt(cd,this,e),wt(ud,this,t),wt(dd,this,e=>{var t=lc;t.b=this,t.f|=128,n(e)}),this.parent=lc.b,this.transform_error=r??this.parent?.transform_error??(e=>e),wt(fd,this,os(()=>{if(be){let e=U(G(ld,this));if(Ee(),e.startsWith(`[?`)){let t=JSON.parse(e.slice(2));Ct(yd,this,Sd).call(this,t)}else Ct(yd,this,xd).call(this)}else Ct(yd,this,Td).call(this)},sd)),be&&wt(cd,this,we)}defer_effect(e){G(vd,this).push(e)}is_ready(e){return e.is_boundary_ready(G(pd,this))}reveal(){if(this.is_pending=!1,G(md,this)&&gs(G(md,this),()=>{wt(md,this,null)}),G(gd,this))try{ro(G(cd,this),G(gd,this)),wt(gd,this,null)}finally{}}queue_effects(e){for(let t of G(vd,this))dt(t,P),e.push(t);G(vd,this).length=0}update_effect_pending(e){}error(e){throw e}};function xd(){var e=be;try{wt(pd,this,cs(()=>G(dd,this).call(this,G(cd,this))))}catch(t){e&&xe(!0),this.error(t)}}function Sd(e){let t=G(ud,this).failed,{reset:n,invoke_onerror:r}=Ct(yd,this,Cd).call(this,e);ct(r),t&&wt(hd,this,cs(()=>{t(G(cd,this),()=>e,()=>n)}))}function Cd(e){var t=!1,n=!1;let r=()=>{Ct(yd,this,wd).call(this)||(t?console.warn(`https://svelte.dev/e/svelte_boundary_reset_noop`):(t=!0,n&&function(e){throw Error(`https://svelte.dev/e/svelte_boundary_reset_onerror`)}(),G(hd,this)!==null&&gs(G(hd,this),()=>{wt(hd,this,null)}),Ct(yd,this,Ed).call(this,()=>{Ct(yd,this,Td).call(this)})))};return{reset:r,invoke_onerror:()=>{if(!Ct(yd,this,wd).call(this))try{n=!0,G(ud,this).onerror?.(e,r),n=!1}catch(e){So(e,G(fd,this)&&G(fd,this).parent)}}}}function wd(){return(G(fd,this).f&(ne|ie))!==0}function Td(){try{this.local_pending_count=0,wt(pd,this,cs(()=>{G(dd,this).call(this,G(cd,this))})),yr.ensure()}catch(e){this.error(e)}}function Ed(e){var t=lc,n=ac,r=pt;uc(G(fd,this)),cc(G(fd,this)),mt(G(fd,this).ctx);try{return yr.ensure().with_view(e)}finally{uc(t),cc(n),mt(r)}}function Q(e,t){var n=t==null?``:typeof t==`object`?`${t}`:t;n!==(e[me]??(e[me]=ao(e)))&&(e[me]=n,function(e,t){e.nodeValue=t}(e,`${n}`))}function ef(e,t){var n=Se;Ce(!1);try{return tf(e,t)}finally{Ce(n)}}function tf(e,{target:t,anchor:n,props:r={},events:i,context:a,intro:o=!0,transformError:s,renderer:c}){var l=void 0,u=ns(()=>{var o=n??no(t,pa());new bd(o,{pending:()=>{}},t=>{ht({});var n=pt;if(a&&(n.c=a),i&&(r.$$events=i),be&&nd(t,null),l=e(t,r)||_t(),be&&(lc.nodes.end=we,we===null||Ta(we)!==8||ao(we)!==`]`))throw ye(),ge;gt()},s);var u=c?null:Cu(t);return()=>{if(u?.(),o!==n){var e=to(o);e&&function(e,t){return e.removeChild(t)}(e,o)}}});return nf.set(l,u),l}var nf=new WeakMap,rf=new WeakMap,af=new WeakMap,of=new WeakMap,sf=new WeakMap,cf=new WeakMap,lf=new WeakMap,uf=new WeakMap,df=new WeakSet,ff=new WeakMap,pf=class{constructor(e,t=!0){xt(this,df),N(this,`anchor`,void 0),St(this,rf,new Map),St(this,af,new Map),St(this,of,new Map),St(this,sf,new Set),St(this,cf,!0),St(this,lf,null),St(this,uf,null),St(this,ff,e=>{for(let t of G(rf,this).keys())t!==e&&t.linked||G(rf,this).delete(t);let t=Array.from(G(rf,this).values());for(let[e,n]of G(of,this))t.includes(e)||(ps(n.effect),G(of,this).delete(e))}),this.anchor=e,wt(cf,this,t),wt(lf,this,yt)}ensure(e,t){var n=fn,r=ya();if(t&&!G(af,this).has(e)&&!G(of,this).has(e)){if(r){var i=xa(),a=pa();no(i,a);var o=cs(()=>t(a));o.f|=R,n.unskip_new_effect(o),G(of,this).set(e,{effect:o,fragment:i})}else G(af,this).set(e,cs(()=>t(this.anchor)))}if(G(rf,this).set(n,e),be&&(this.anchor=we),r){for(let[t,r]of G(af,this))t===e?n.unskip_effect(r):n.skip_effect(r);for(let[t,r]of G(of,this))t===e?n.unskip_effect(r.effect):n.skip_effect(r.effect);G(uf,this)??wt(uf,this,Ct(df,this,mf).bind(this,lc)),n.oncommit(G(uf,this)),n.ondiscard(G(ff,this))}else if(Ct(df,this,mf).call(this,null,n),n!==null&&n.has_skipped_branches){var s=G(af,this).get(e);s!==void 0&&n.unskip_effect(s)}}};function mf(e,t){if(G(rf,this).has(t)){if(e&&t.is_skipped(e))dt(e,P),G(ff,this).call(this,t);else try{var n=G(rf,this).get(t),r=G(af,this).get(n);if(r)vs(r),G(sf,this).delete(n);else{var i=G(of,this).get(n);i&&(G(af,this).set(n,i.effect),G(of,this).delete(n),io(eo(i.fragment)),ro(this.anchor,i.fragment),r=i.effect,r.f&=~R,vs(r))}G(ff,this).call(this,t);for(let[e,t]of G(af,this)){if(e===n||G(sf,this).has(e))continue;let i=()=>{if(Array.from(G(rf,this).values()).includes(e)){var n=xa();bs(t,n),t.f|=R,vs(t),no(n,pa()),G(of,this).set(e,{effect:t,fragment:n})}else ps(t);G(sf,this).delete(e),G(af,this).delete(e)};G(cf,this)||!r?(G(sf,this).add(e),gs(t,i,!1)):i()}}finally{}}}function hf(e,t,n=!1){var r;be&&(r=we,Ee());var i=new pf(e);function a(e,t){if(be){var n=U(r);if(e!==parseInt(n.substring(1))){var a=tt();Te(a),i.anchor=a,xe(!1),i.ensure(e,t),xe(!0);return}}i.ensure(e,t)}os(()=>{var e=!1;t((t,n=0)=>{e=!0,a(n,t)}),e||a(-1,null)},n?I:0)}function gf(e){return typeof e==`object`?vf(e):e??``}var _f=/[ \t\n\r\f\v\u00a0\ufeff]+/;function vf(e){var t=[],n=new Map;function r(e){var r=t.length;if(t.push(e),!_f.test(e)){var i=n.get(e);i?i.push(r):n.set(e,[r])}}function i(){for(t.pop();t[t.length-1]===``;)t.pop()}function a(e){if(e){if(typeof e==`string`||typeof e==`number`){t.length&&r(` `);for(var o of(``+e).match(/[^ \t\n\r\f\v\u00a0\ufeff]+|[ \t\n\r\f\v\u00a0\ufeff]/g)||[])r(o)}else if(m(e))for(var s=0;s<e.length;s++)a(e[s]);else if(typeof e==`object`)for(var c in e){var l=e[c];if(l&&c)a(c);else if(l===!1)for(var u of c.split(_f)){var d=n.get(u);if(d){n.delete(u);for(var f of d)f<t.length-2?t[f]=t[f+1]=``:(i(),i())}}}}}return a(e),t.join(``)}function yf(e,t){for(var n=0;(n=e.indexOf(t,n))>=0;){var r=n+t.length;if((n===0||_f.test(e[n-1]))&&(r===e.length||_f.test(e[r]))){if(r===e.length)return e.substring(0,n-1);e=e.substring(0,n)+e.substring(r+1)}else n=r}return e}function bf(e,t,n){var r=e==null?``:``+e;if(t&&(r=r?r+` `+t:t),n)for(var i of Object.keys(n))n[i]?r=r?r+` `+i:i:r.length&&(r=yf(r,i));return r===``?null:r}function xf(e,t=!1){var n=t?` !important;`:`;`,r=``;for(var i of Object.keys(e)){var a=e[i];a!=null&&a!==``&&(r+=` `+i+`: `+a+n)}return r}function Sf(e){return e[0]!==`-`||e[1]!==`-`?e.toLowerCase():e}function Cf(e,t){if(t){var n=``,r,i;if(Array.isArray(t)?(r=t[0],i=t[1]):r=t,e){e=String(e).trim();var a=!1,o=0,s=[];r&&s.push(...Object.keys(r).map(Sf)),i&&s.push(...Object.keys(i).map(Sf));var c=0,l=``,u=null;let t=e.length;for(var d=0;d<=t;d++){var f=e[d];if(a)a===f&&(a=!1);else if(f===`/`&&e[d+1]===`*`){var p=e.indexOf(`*/`,d+2);if(p===-1)break;l+=e.slice(c,d),d=p+1,c=d+1}else f===`"`||f===`'`?a=f:f===`(`?o++:f===`)`?o--:o===0&&(f===`:`&&u===null?u=Sf((l+e.slice(c,d)).trim()):(f===`;`||d===t)&&(u!==null&&!s.includes(u)&&(l+=e.slice(c,d),n+=` `+l.trim()+`;`),c=d+1,l=``,u=null))}}return r&&(n+=xf(r)),i&&(n+=xf(i,!0)),(n=n.trim())===``?null:n}return e==null?null:String(e)}function wf(e,t){return t}function Tf(e,t,n){for(var r=[],i=t.length,a,o=0;o<i;o++){let n=t[o];gs(n,()=>{if(a){if(a.pending.delete(n),a.done.add(n),a.pending.size===0){var t=e.outrogroups;ep(e,_(a.done)),t.delete(a),t.size===0&&(e.outrogroups=null)}}else r.push(n)},!1)}if(r.length===i){var s=n!==null&&e.pending.size===0;if(s){var c=n,l=to(c);va(l),no(l,c),e.items.clear()}ep(e,t,!s)}else{a={pending:new Set(t),done:new Set(r)};for(let e of r)a.pending.delete(e);(e.outrogroups??(e.outrogroups=new Set)).add(a)}}function Ef(e){var t=new Set;for(let n of e.pending.values())for(let r of n)t.add(e.items.get(r).e);return t}function ep(e,t,n=!0){for(var r=e.pending.size>0?Ef(e):void 0,i=0;i<t.length;i++){var a=t[i];r?.has(a)?(a.f|=R,bs(a,xa()),vs(a),a!==e.effect.last&&(up(e,a.prev,a.next),up(e,e.effect.last,a),up(e,a,null))):ps(t[i],n)}}function tp(e,t){if(e.outrogroups!==null){for(let n of e.outrogroups)if(n.pending.has(t)||n.done.has(t))return!0}return!1}var np=new WeakMap,rp={};function ip(){var e=np.get(yt??rp);if(e)return e;var t=pa();return np.set(yt??rp,t),t}function ap(e,t,n,r,i,a=null){var o=e,s=new Map;if(t&4){var c=e;o=be?Te(ma(c)):no(c,pa())}be&&Ee();var l=null,u=nn(()=>{var e=n();return m(e)?e:e==null?[]:_(e)}),d=new Map,f=0;function p(e){if(!(v.effect.f&16384)){try{if(v.pending.delete(e),f===1)return;var n=Y(u);v.fallback=l,sp(v,n,o,t,r),l!==null&&(n.length===0?l.f&268435456?(l.f^=R,lp(l,null,o)):vs(l):gs(l,()=>{l=null}))}finally{}g()}}function h(e){v.pending.delete(e),v.effect.f&16384||g()}function g(){for(var e,t=v.effect.last;t!==null;){var n=t.prev;if(t.f&32&&t!==l){if(!(t.f&268435456))break;e??(e=Ef(v)),!e.has(t)&&!tp(v,t)&&ps(t)}t=n}}var v={effect:os(()=>{var e=++f===1,c=Y(u),m=c.length;let g=!1;be&&U(o)===`[!`!=(m===0)&&(o=tt(),Te(o),xe(!1),g=!0);for(var _=new Set,v=fn,y=ya()||!1,b=0;b<m;b+=1){be&&Ta(we)===8&&ao(we)===`]`&&(o=we,g=!0,xe(!1));var x=c[b],S=r(x,b),C=e?null:s.get(S);C?(C.v&&na(C.v,x),C.i&&na(C.i,b),y&&v.unskip_effect(C.e)):(C=cp(s,e?o:ip(),x,S,b,i,t,n),e||(C.e.f|=R),y&&v.unskip_new_effect(C.e),s.set(S,C)),_.add(S)}if(m===0&&a&&!l&&(e?l=cs(()=>a(o)):(l=cs(()=>a(ip())),l.f|=R,y&&v.unskip_new_effect(l))),y&&l!==null&&(m===0?v.unskip_effect(l):v.skip_effect(l)),m>_.size&&function(e){throw Error(`https://svelte.dev/e/each_key_duplicate`)}({a:``,b:``,value:``}),be&&m>0&&Te(tt()),!e||y){if(d.set(v,_),y){if(s.size!==_.size)for(let[e,t]of s)_.has(e)||v.skip_effect(t.e);v.oncommit(p),v.ondiscard(h)}else if(p(v),v!==null&&v.has_skipped_branches){for(let e of _){var w=s.get(e);w!==void 0&&v.unskip_effect(w.e)}m===0&&l!==null&&v.unskip_effect(l)}}g&&xe(!0),Y(u)}),flags:t,items:s,pending:d,outrogroups:null,fallback:l};be&&(o=we)}function op(e){for(;e!==null&&!(e.f&32);)e=e.next;return e}function sp(e,t,n,r,i){var a=!!(r&8),o=t.length,s=e.items,c=op(e.effect.first),l,u=null,d,f=[],p=[],m,h,g,v;if(a)for(v=0;v<o;v+=1)m=t[v],h=i(m,v),(g=s.get(h).e).f&268435456||(g.nodes?.a?.measure(),(d??(d=new Set)).add(g));for(v=0;v<o;v+=1){if(m=t[v],h=i(m,v),g=s.get(h).e,e.outrogroups!==null)for(let t of e.outrogroups)t.pending.delete(g),t.done.delete(g);if(g.f&8192&&(vs(g),a&&(g.nodes?.a?.unfix(),(d??(d=new Set)).delete(g))),g.f&268435456){if(g.f^=R,a&&g.nodes?.a?.unfix(),g===c)lp(g,null,n),vs(g);else{var y=u?u.next:c;g===e.effect.last&&(e.effect.last=g.prev),g.prev&&(g.prev.next=g.next),g.next&&(g.next.prev=g.prev),up(e,u,g),up(e,g,y),lp(g,y,n),vs(g),u=g,f=[],p=[],c=op(u.next);continue}}if(g!==c){if(l!==void 0&&l.has(g)){if(f.length<p.length){var b=p[0],x;u=b.prev;var S=f[0],C=f[f.length-1];for(x=0;x<f.length;x+=1)lp(f[x],b,n);for(x=0;x<p.length;x+=1)l.delete(p[x]);up(e,S.prev,C.next),up(e,u,S),up(e,C,b),c=b,u=C,--v,f=[],p=[]}else l.delete(g),lp(g,c,n),up(e,g.prev,g.next),up(e,g,u===null?e.effect.first:u.next),up(e,u,g),u=g;continue}for(f=[],p=[];c!==null&&c!==g;)(l??(l=new Set)).add(c),p.push(c),c=op(c.next);if(c===null)continue}g.f&268435456||f.push(g),u=g,c=op(g.next)}if(e.outrogroups!==null){for(let t of e.outrogroups)t.pending.size===0&&(ep(e,_(t.done)),e.outrogroups?.delete(t));e.outrogroups.size===0&&(e.outrogroups=null)}if(c!==null||l!==void 0){var w=[];if(l!==void 0)for(g of l)g.f&8192||w.push(g);for(;c!==null;)!(c.f&268443648)&&c!==e.fallback&&w.push(c),c=op(c.next);var T=w.length;if(T>0){var E=r&4&&o===0?n:null;if(a){for(v=0;v<T;v+=1){var D=w[v].nodes?.a;D?.measure(),D?.capture_size()}for(v=0;v<T;v+=1)w[v].nodes?.a?.set_position();for(v=0;v<T;v+=1)w[v].nodes?.a?.set_transform()}Tf(e,w,E)}}a&&ct(()=>{if(d!==void 0)for(g of d)g.nodes?.a?.apply()})}function cp(e,t,n,r,i,a,o,s){var c=o&1?o&16?wi(n):Ei(n,!1,!1):null,l=o&2?wi(i):null;return{v:c,i:l,e:cs(()=>(a(t,c??n,l??i,s),()=>{e.delete(r)}))}}function lp(e,t,n){if(e.nodes)for(var r=e.nodes.start,i=e.nodes.end,a=t&&!(t.f&268435456)?t.nodes.start:n;r!==null;){var o=ha(r);if(ro(a,r),r===i)return;r=o}}function up(e,t,n){t===null?e.effect.first=n:t.next=n,n===null?e.effect.last=t:n.prev=t}function dp(e,t,n=!1,r=!1,i=!1,a=!1,o){var s=e,c=``;if(n){var l=e;be&&(s=Te(ma(l)))}as(()=>{var e=lc;if(c===(c=t()??``))be&&Ee();else if(n&&!be)e.nodes=null,mo(l,c),c!==``&&nd(ma(l),eo(l));else if(e.nodes!==null&&(ms(e.nodes.start,e.nodes.end),e.nodes=null),c!==``){if(be){ao(we);for(var a=Ee(),o=a;a!==null&&(Ta(a)!==8||ao(a)!==``);)o=a,a=ha(a);if(a===null)throw ye(),ge;nd(we,o),s=Te(a)}else{var u=ba(r?`svg`:i?`math`:`template`,r?V:i?ve:void 0);mo(u,c);var d=r||i?u:u.content;if(nd(ma(d),eo(d)),r||i)for(;ma(d);)ro(s,ma(d));else ro(s,d)}}})}function fp(e,t){var n=void 0,r;ss(()=>{n!==(n=t())&&(r&&(ps(r),r=null),n&&(r=cs(()=>{rs(()=>n(e))})))})}function pp(e,t,n,r,i,a){var o=e[fe];if(be||o!==n||o===void 0){var s=bf(n,r,a);be&&s===uo(e,`class`)||(s==null?fo(e,`class`):t?e.className=s:Ca(e,`class`,s)),e[fe]=n}else if(a&&i!==a)for(var c in a){var l=!!a[c];(i==null||l!==!!i[c])&&bo(e,c,l)}return a}function mp(e,t={},n,r){for(var i in n){var a=n[i];t[i]!==a&&(n[i]==null?yo(e,i):vo(e,i,a,r))}}function hp(e,t,n,r){var i=e[pe];if(be||i!==t){var a=Cf(t,r);be&&a===uo(e,`style`)||(a==null?fo(e,`style`):function(e,t){e.style.cssText=t}(e,a)),e[pe]=t}else r&&(Array.isArray(r)?(mp(e,n?.[0],r[0]),mp(e,n?.[1],r[1],`important`)):mp(e,n,r));return r}function gp(e,t){t?po(e,`selected`)||Ca(e,`selected`,``):fo(e,`selected`)}function _p(e,t){var n=!(`__defaultValue`in e);(n||e.__defaultValue!==t)&&(e.__defaultValue=t,vp(e,!n||`__value`in e))}function vp(e,t){var n=e.__defaultValue,r=e.multiple,i=r?n??[]:null;if(!r||m(i)){var a=e.selectedIndex,o=t&&r?new Set(e.selectedOptions):null;for(var s of e.options){var c=xp(s);gp(s,r?ec(i,c):ca(c,n))}if(t){if(o!==null)for(s of e.options){var l=o.has(s);s.selected!==l&&(s.selected=l)}else e.selectedIndex!==a&&(e.selectedIndex=a)}}}function yp(e,t,n=!1){if(e.multiple){if(t==null)return;if(!m(t))return console.warn(`https://svelte.dev/e/select_multiple_invalid_value`),void 0;for(var r of e.options)r.selected=ec(t,xp(r))}else{for(r of e.options)if(ca(xp(r),t)){e.size>1&&!r.selected?e.selectedIndex=r.index:r.selected=!0;return}n&&t===void 0||(e.selectedIndex=-1)}}function bp(e){var t=new MutationObserver(t=>{t.every(Sp)||(`__defaultValue`in e&&vp(e,!1),`__value`in e&&yp(e,e.__value))});t.observe(e,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[`value`]}),To(()=>{t.disconnect()})}function xp(e){return`__value`in e?e.__value:e.value}function Sp(e){if(e.target.closest(`selectedcontent`)!==null)return!0;if(e.type===`childList`){var t=[...e.addedNodes,...e.removedNodes];return t.length>0&&t.every(e=>e.nodeName===`SELECTEDCONTENT`)}return!1}var Cp=Symbol(`class`),wp=Symbol(`style`),Tp=Symbol(`is custom element`),Ep=Symbol(`is html`),em=he?`link`:`LINK`,tm=he?`input`:`INPUT`,nm=he?`option`:`OPTION`,rm=he?`select`:`SELECT`;function im(e){if(be){var t=!1,n=()=>{if(!t){if(t=!0,po(e,`value`)){var n=e.value;sm(e,`value`,null),e.value=n}if(po(e,`checked`)){var r=e.checked;sm(e,`checked`,null),e.checked=r}}};e[B]=n,ct(n),ws()}}function am(e,t){var n=um(e);n.value===(n.value=t??void 0)||yt==null&&typeof t==`string`&&e.value===t||oo(e,t)}function om(e,t){var n=typeof t==`string`||!!t,r=um(e);if(r.multiple!==n){var i=!be&&r.multiple===void 0;if(r.multiple=n,e.multiple!==n){var a=i&&!n?e.selectedOptions:null,o=a&&a.length>1?a[a.length-1]:null;e.multiple=n,o&&!o.selected&&(o.defaultSelected=!1,o.defaultSelected=!0)}}}function sm(e,t,n,r){var i=um(e);if(!(be&&(i[t]=uo(e,t),t===`src`||t===`srcset`||t===`href`&&Ea(e)===em))){var a=i[t];a!==(i[t]=n)&&(n==null?fo(e,t):typeof n!=`string`&&fm(e).has(t)?e[t]=n:(!be||typeof n!=`number`&&typeof n!=`boolean`||a!==String(n))&&Ca(e,t,n))}}function cm(e,t,n,r,i=!1,a=!1){be&&i&&Ea(e)===tm&&(`defaultValue`in n||`defaultChecked`in n||im(e));var o=um(e),s=o[Tp],c=!o[Ep];let l=be&&s;l&&xe(!1);var u=t||{},d=Ea(e)===nm,f=Ea(e)===rm;try{for(var p in t)!(p in n)&&p[0]+p[1]!==`$$`&&(n[p]=null);n.class?n.class=gf(n.class):(r||n[Cp])&&(n.class=null),n[wp]&&(n.style??(n.style=null));var m=fm(e);if(yt==null&&Ea(e)===tm&&`type`in n&&(`value`in n||`__value`in n)){var h=n.type;(h!==u.type||h===void 0&&e.hasAttribute(`type`))&&(u.type=h,sm(e,`type`,h,a))}var g;for(let i in n){let l=n[i];if(d&&i===`value`&&l==null)e.value=e.__value=``,u[i]=l;else if(f&&yt==null&&i.toLowerCase()===`multiple`)g=l;else if(i===`class`)pp(e,yt==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`,l,r,t?.[Cp],n[Cp]),u[i]=l,u[Cp]=n[Cp];else if(i===`style`)hp(e,l,t?.[wp],n[wp]),u[i]=l,u[wp]=n[wp];else{var _=u[i];if(l!==_||l===void 0&&po(e,i)){u[i]=l;var v=i[0]+i[1];if(v!==`$$`&&!(v!==`on`&&i.length>2&&v.toLowerCase()===`on`)){if(v===`on`){let t={},n=`$$`+i,r=i.slice(2);var y=yt==null&&lu(r);if(su(r)&&(r=r.slice(0,-7),t.capture=!0),!y&&_){if(l!=null)continue;_o(e,r,u[n],t),u[n]=null}y?(X(r,e,l),xu([r])):l!=null&&(u[n]=yu(r,e,function(...e){u[i].apply(this,e)},t))}else if(i===`style`)sm(e,i,l);else if(i===`autofocus`)yt==null?Ss(e,!!l):l?Ca(e,i,l):fo(e,i);else if(!s&&(i===`__value`||i===`value`&&l!=null))e.__value=l,(_==null||yt!=null||typeof l!=`string`||e.value!==l)&&oo(e,l);else if(i===`selected`&&d)gp(e,l);else{var b=i;c||(b=fu(b));var x=b===`defaultValue`||b===`defaultChecked`;if(f&&b===`defaultValue`)continue;if(l==null&&!s&&!x){if(o[i]=null,(b===`value`||b===`checked`)&&yt==null){let n=e,r=t===void 0;if(b===`value`){let e=n.defaultValue;fo(n,b),co(n,e),oo(n,n.__value=r?e:null)}else{let e=n.defaultChecked;fo(n,b),lo(n,e),so(n,r?e:!1)}}else fo(e,i),b===`value`&&(e.__value=null)}else x&&yt!=null?(b===`defaultValue`?co(e,l):lo(e,l),b in o&&(o[b]=_e)):x||(s||typeof l!=`string`)&&m.has(b)?(e[b]=l,b in o&&(o[b]=_e)):(yt!=null||typeof l!=`function`)&&sm(e,b,l,a)}}}}}f&&yt==null&&om(e,g)}finally{l&&xe(!0)}return u}function lm(e,t,n=[],r=[],i=[],a,o=!1,s=!1){Tt(i,n,r,n=>{var r=void 0,i={},c=Ea(e)===rm,l=!1;if(ss(()=>{var u=t(...n.map(Y)),d=cm(e,r,u,a,o,s);if(l&&c){var f=e;`defaultValue`in u&&_p(f,u.defaultValue),`value`in u&&yp(f,u.value)}for(let e of Object.getOwnPropertySymbols(i))u[e]||ps(i[e]);for(let t of Object.getOwnPropertySymbols(u)){var p=u[t];t.description!==`@attach`||r&&p===r[t]||(i[t]&&ps(i[t]),i[t]=cs(()=>fp(e,()=>p))),d[t]=p}r=d}),c){var u=e;rs(()=>{var e=r;`defaultValue`in e&&_p(u,e.defaultValue),yp(u,e.value,!0),bp(u)})}l=!0})}function um(e){return e[de]??(e[de]={[Tp]:Ea(e).includes(`-`),[Ep]:yt==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`})}var dm=new Map;function fm(e){var t=uo(e,`is`),n=t||Ea(e),r=dm.get(n);if(r)return r;r=new Set,customElements&&(t||n.includes(`-`))&&!customElements.get(t||n.toLowerCase())||dm.set(n,r);for(var i,a=e,o=Element.prototype;o!==a;){for(var s in i=b(a))i[s].set&&s!==`innerHTML`&&s!==`textContent`&&s!==`innerText`&&r.add(s);a=C(a)}return r}function pm(e,t,n=t){var r=new WeakSet;Es(e,`input`,async i=>{var a=i?e.defaultValue:e.value;if(a=hm(e)?gm(a):a,n(a),fn!==null&&r.add(fn),await El(),a!==(a=t())){var o=e.selectionStart,s=e.selectionEnd,c=e.value.length;if(e.value=a??``,s!==null){var l=e.value.length;o===s&&s===c&&l>c?(e.selectionStart=l,e.selectionEnd=l):(e.selectionStart=o,e.selectionEnd=Math.min(s,l))}}}),(be&&e.defaultValue!==e.value||iu(t)==null&&e.value)&&(n(hm(e)?gm(e.value):e.value),fn!==null&&r.add(fn)),is(()=>{var n=t();e===document.activeElement&&r.has(xn)||hm(e)&&n===gm(e.value)||(e.type!==`date`||n||e.value)&&n!==e.value&&(e.value=n??``)})}function mm(e,t,n=t){Es(e,`change`,t=>{n(t?e.defaultChecked:e.checked)}),(be&&e.defaultChecked!==e.checked||iu(t)==null)&&n(e.checked),is(()=>{e.checked=!!t()})}function hm(e){var t=e.type;return t===`number`||t===`range`}function gm(e){return e===``?null:+e}var _m,vm=new WeakMap,ym=new WeakMap,bm=new WeakMap,xm=new WeakSet,Sm=class{constructor(e){xt(this,xm),St(this,vm,new WeakMap),St(this,ym,void 0),St(this,bm,void 0),wt(bm,this,e)}observe(e,t){var n=G(vm,this).get(e)||new Set;return n.add(t),G(vm,this).set(e,n),Ct(xm,this,Cm).call(this).observe(e,G(bm,this)),()=>{var n=G(vm,this).get(e);n.delete(t),n.size===0&&(G(vm,this).delete(e),G(ym,this).unobserve(e))}}};_m=Sm;function Cm(){return G(ym,this)??wt(ym,this,new ResizeObserver(e=>{for(var t of e){_m.entries.set(t.target,t);for(var n of G(vm,this).get(t.target)||[])n(t)}}))}N(Sm,`entries`,new WeakMap);function wm(e,t){return e===t||e?.[ce]===t}function Tm(e=_t(),t,n,r){var i=pt.r,a=lc;return rs(()=>{var o,s;return is(()=>{o=s,s=r?.()||[],iu(()=>{wm(n(...s),e)||(t(e,...s),o&&wm(n(...o),e)&&t(null,...o))})}),()=>{let r=a;for(;r!==i&&r.parent!==null&&r.parent.f&33554432;)r=r.parent;let o=()=>{s&&wm(n(...s),e)&&t(null,...s)},c=r.teardown;r.teardown=()=>{o(),c?.()}}}),e}function Em(e=!1){let t=pt,n=t.l.u;if(!n)return;let r=()=>au(t.s);if(e){let e=0,n={},i=en(()=>{let r=!1,i=t.s;for(let e in i)i[e]!==n[e]&&(n[e]=i[e],r=!0);return r&&e++,e});r=()=>Y(i)}n.b.length&&function(e){return Co(`$effect.pre`),wo(0,e)}(()=>{eh(t,r),O(n.b)}),Eo(()=>{let e=iu(()=>n.m.map(D));return()=>{for(let t of e)typeof t==`function`&&t()}}),n.a.length&&Eo(()=>{eh(t,r),O(n.a)})}function eh(e,t){if(e.l.s)for(let t of e.l.s)Y(t);t()}function th(e){var t=wi(0);return function(){return arguments.length===1?(K(t,Y(t)+1),arguments[0]):(Y(t),e())}}var nh=!1;function rh(e){var t=nh;try{return nh=!1,[e(),nh]}finally{nh=t}}function ih(e,t,n,r){var i=!ot||!!(n&2),a=!!(n&8),o=!!(n&16),s=r,c=!0,l=void 0,u=()=>o&&i?(l??(l=en(r)),Y(l)):(c&&(c=!1,s=o?iu(r):r),s);let d;if(a){var f=ce in e||ue in e;d=y(e,t)?.set??(f&&t in e?n=>e[t]=n:void 0)}var p,m=!1;a?[p,m]=rh(()=>e[t]):p=e[t],p===void 0&&r!==void 0&&(p=u(),d&&(i&&function(e){throw Error(`https://svelte.dev/e/props_invalid_value`)}({key:t}),d(p)));var h=i?()=>{var n=e[t];return n===void 0?u():(c=!0,n)}:()=>{var n=e[t];return n!==void 0&&(s=void 0),n===void 0?s:n};if(i&&!(n&4))return h;if(d){var g=e.$$legacy;return(function(e,t){return arguments.length>0?((!i||!t||g||m)&&d(t?h():e),e):h()})}var _=(n&1?en:nn)(h);a&&Y(_);var v=lc;return(function(e,t){if(arguments.length>0){let n=t?Y(_):i&&a?oa(e):e;return K(_,n),s!==void 0&&(s=n),e}return v.f&16384?_.v:Y(_)})}function ah(e){pt===null&&function(e){throw Error(`https://svelte.dev/e/lifecycle_outside_component`)}({name:`onMount`}),ot&&pt.l!==null?function(e){var t=e.l;return t.u??(t.u={a:[],b:[],m:[]})}(pt).m.push(e):Eo(()=>{let t=iu(e);if(typeof t==`function`)return t})}if(function(){if(la===void 0){la=window;var e=Element.prototype,t=Node.prototype,n=Text.prototype;ua=y(t,`firstChild`).get,da=y(t,`nextSibling`).get,w(e)&&(e[fe]=void 0,e[de]=null,e[pe]=void 0,e.__e=void 0),w(n)&&(n[me]=void 0)}}(),typeof window<`u`){var oh,sh;((oh=(sh=globalThis).__svelte??(sh.__svelte={})).v??(oh.v=new Set)).add(`5`)}var ch=Uint8Array,lh=Uint16Array,uh=Int32Array,dh=new ch([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),fh=new ch([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),ph=new ch([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),mh=function(e,t){for(var n=new lh(31),r=0;r<31;++r)n[r]=t+=1<<e[r-1];for(var i=new uh(n[30]),r=1;r<30;++r)for(var a=n[r];a<n[r+1];++a)i[a]=a-n[r]<<5|r;return{b:n,r:i}},hh=mh(dh,2),gh=hh.b,_h=hh.r;gh[28]=258,_h[258]=28;for(var vh=mh(fh,0),yh=vh.b,bh=vh.r,xh=new lh(32768),Sh=0;Sh<32768;++Sh){var Ch=(Sh&43690)>>1|(Sh&21845)<<1;Ch=(Ch&52428)>>2|(Ch&13107)<<2,Ch=(Ch&61680)>>4|(Ch&3855)<<4,xh[Sh]=((Ch&65280)>>8|(Ch&255)<<8)>>1}for(var wh=(function(e,t,n){for(var r=e.length,i=0,a=new lh(t);i<r;++i)e[i]&&++a[e[i]-1];var o=new lh(t);for(i=1;i<t;++i)o[i]=o[i-1]+a[i-1]<<1;var s;if(n){s=new lh(1<<t);var c=15-t;for(i=0;i<r;++i)if(e[i])for(var l=i<<4|e[i],u=t-e[i],d=o[e[i]-1]++<<u,f=d|(1<<u)-1;d<=f;++d)s[xh[d]>>c]=l}else for(s=new lh(r),i=0;i<r;++i)e[i]&&(s[i]=xh[o[e[i]-1]++]>>15-e[i]);return s}),Th=new ch(288),Sh=0;Sh<144;++Sh)Th[Sh]=8;for(var Sh=144;Sh<256;++Sh)Th[Sh]=9;for(var Sh=256;Sh<280;++Sh)Th[Sh]=7;for(var Sh=280;Sh<288;++Sh)Th[Sh]=8;for(var Eh=new ch(32),Sh=0;Sh<32;++Sh)Eh[Sh]=5;var eg=wh(Th,9,0),tg=wh(Th,9,1),ng=wh(Eh,5,0),rg=wh(Eh,5,1),ig=function(e){for(var t=e[0],n=1;n<e.length;++n)e[n]>t&&(t=e[n]);return t},ag=function(e,t,n){var r=t/8|0;return(e[r]|e[r+1]<<8)>>(t&7)&n},og=function(e,t){var n=t/8|0;return(e[n]|e[n+1]<<8|e[n+2]<<16)>>(t&7)},sg=function(e){return(e+7)/8|0},cg=function(e,t,n){return(t==null||t<0)&&(t=0),(n==null||n>e.length)&&(n=e.length),new ch(e.subarray(t,n))},lg=[`unexpected EOF`,`invalid block type`,`invalid length/literal`,`invalid distance`,`stream finished`,`no stream handler`,,`no callback`,`invalid UTF-8 data`,`invalid extra field`,`date not in range 1980-2099`,`filename too long`,`stream finishing`,`invalid zip data`,`comment too long`],ug=function(e,t,n){var r=Error(t||lg[e]);if(r.code=e,Error.captureStackTrace&&Error.captureStackTrace(r,ug),!n)throw r;return r},dg=function(e,t,n,r){var i=e.length,a=r?r.length:0,o=i*8,s=!n,c=t.i,l=s||c!=2,u=t.f||0,d=t.p||0,f=t.b||0,p=t.l,m=t.d,h=t.m,g=t.n;if(!i||u&&!p)return s?new ch(0):n.subarray(0,t.b||0);s&&(n=new ch(i*3));var _=function(e){var t=n.length;if(e>t){var r=new ch(Math.max(t*2,e));r.set(n),n=r}};do{if(!p){u=ag(e,d,1);var v=ag(e,d+1,3);if(d+=3,!v){var y=sg(d)+4,b=e[y-4]|e[y-3]<<8,x=y+b;if(x>i){c&&ug(0);break}l&&_(f+b),n.set(e.subarray(y,Math.min(x,y+n.length-f)),f),t.b=f+=b,t.p=d=x*8,t.f=u;continue}if(v==1)p=tg,m=rg,h=9,g=5;else if(v==2){var S=ag(e,d,31)+257,C=ag(e,d+10,15)+4,w=S+ag(e,d+5,31)+1;d+=14;for(var T=new ch(w),E=new ch(19),D=0;D<C;++D)E[ph[D]]=ag(e,d+D*3,7);d+=C*3;for(var O=ig(E),k=(1<<O)-1,A=wh(E,O,1),D=0;D<w;){var j=A[ag(e,d,k)];d+=j&15;var y=j>>4;if(y<16)T[D++]=y;else{var M=0,N=0;for(y==16?(N=3+ag(e,d,3),d+=2,M=T[D-1]):y==17?(N=3+ag(e,d,7),d+=3):y==18&&(N=11+ag(e,d,127),d+=7);N--;)T[D++]=M}}var ee=T.subarray(0,S),P=T.subarray(S);h=ig(ee),g=ig(P),p=wh(ee,h,1),m=wh(P,g,1)}else ug(1);if(d>o){c&&ug(0);break}}l&&_(f+131072);for(var te=(1<<h)-1,F=(1<<g)-1,ne=d;;ne=d){var M=p[og(e,d)&te],re=M>>4;if((d+=M&15)>o){c&&ug(0);break}if(M||ug(2),re<256)n[f++]=re;else if(re==256){ne=d,p=null;break}else{var ie=re-254;if(re>264){var D=re-257,I=dh[D];ie=ag(e,d,(1<<I)-1)+gh[D],d+=I}var L=m[og(e,d)&F],R=L>>4;L||ug(3),d+=L&15;var P=yh[R];if(R>3){var I=fh[R];P+=og(e,d)&(1<<I)-1,d+=I}if(d>o){c&&ug(0);break}l&&_(f+131072);var ae=f+ie;if(f<P){var z=a-P,oe=Math.min(P,ae);for(z+f<0&&ug(3);f<oe;++f)n[f]=r[z+f]}for(;f<ae;++f)n[f]=n[f-P]}}t.l=p,t.p=ne,t.b=f,t.f=u,p&&(u=1,t.m=h,t.d=m,t.n=g)}while(!u&&(l||f<n.length));return f!=n.length&&s?cg(n,0,f):n.subarray(0,f)},fg=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8},pg=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8,e[r+2]|=n>>16},mg=function(e,t){for(var n=[],r=0;r<e.length;++r)e[r]&&n.push({s:r,f:e[r]});var i=n.length,a=n.slice();if(i<=1){var o=i&&n[0].s,s=new ch(o+1);return s[o]=1,{t:s,l:1}}n.sort(function(e,t){return e.f-t.f}),n.push({s:-1,f:25001});var c=n[0],l=n[1],u=0,d=1,f=2;for(n[0]={s:-1,f:c.f+l.f,l:c,r:l};d!=i-1;)c=n[n[u].f<n[f].f?u++:f++],l=n[u!=d&&n[u].f<n[f].f?u++:f++],n[d++]={s:-1,f:c.f+l.f,l:c,r:l};for(var p=a[0].s,r=1;r<i;++r)a[r].s>p&&(p=a[r].s);var m=new lh(p+1),h=hg(n[d-1],m,0);if(h>t){var r=0,g=0,_=h-t,v=1<<_;for(a.sort(function(e,t){return m[t.s]-m[e.s]||e.f-t.f});r<i;++r){var y=a[r].s;if(m[y]>t)g+=v-(1<<h-m[y]),m[y]=t;else break}for(g>>=_;g>0;){var b=a[r].s;m[b]<t?g-=1<<t-m[b]++-1:++r}for(;r>=0&&g;--r){var x=a[r].s;m[x]==t&&(--m[x],++g)}h=t}return{t:new ch(m),l:h}},hg=function(e,t,n){return e.s==-1?Math.max(hg(e.l,t,n+1),hg(e.r,t,n+1)):t[e.s]=n},gg=function(e){for(var t=e.length;t&&!e[--t];);for(var n=new lh(++t),r=0,i=e[0],a=1,o=function(e){n[r++]=e},s=1;s<=t;++s)if(e[s]==i&&s!=t)++a;else{if(!i&&a>2){for(;a>138;a-=138)o(32754);a>2&&(o(a>10?a-11<<5|28690:a-3<<5|12305),a=0)}else if(a>3){for(o(i),--a;a>6;a-=6)o(8304);a>2&&(o(a-3<<5|8208),a=0)}for(;a--;)o(i);a=1,i=e[s]}return{c:n.subarray(0,r),n:t}},_g=function(e,t){for(var n=0,r=0;r<t.length;++r)n+=e[r]*t[r];return n},vg=function(e,t,n){var r=n.length,i=sg(t+2);e[i]=r,e[i+1]=r>>8,e[i+2]=e[i]^255,e[i+3]=e[i+1]^255;for(var a=0;a<r;++a)e[i+a+4]=n[a];return(i+4+r)*8},yg=function(e,t,n,r,i,a,o,s,c,l,u){fg(t,u++,n),++i[256];for(var d=mg(i,15),f=d.t,p=d.l,m=mg(a,15),h=m.t,g=m.l,_=gg(f),v=_.c,y=_.n,b=gg(h),x=b.c,S=b.n,C=new lh(19),w=0;w<v.length;++w)++C[v[w]&31];for(var w=0;w<x.length;++w)++C[x[w]&31];for(var T=mg(C,7),E=T.t,D=T.l,O=19;O>4&&!E[ph[O-1]];--O);var k=l+5<<3,A=_g(i,Th)+_g(a,Eh)+o,j=_g(i,f)+_g(a,h)+o+14+3*O+_g(C,E)+2*C[16]+3*C[17]+7*C[18];if(c>=0&&k<=A&&k<=j)return vg(t,u,e.subarray(c,c+l));var M,N,ee,P;if(fg(t,u,1+(j<A)),u+=2,j<A){M=wh(f,p,0),N=f,ee=wh(h,g,0),P=h;var te=wh(E,D,0);fg(t,u,y-257),fg(t,u+5,S-1),fg(t,u+10,O-4),u+=14;for(var w=0;w<O;++w)fg(t,u+3*w,E[ph[w]]);u+=3*O;for(var F=[v,x],ne=0;ne<2;++ne)for(var re=F[ne],w=0;w<re.length;++w){var ie=re[w]&31;fg(t,u,te[ie]),u+=E[ie],ie>15&&(fg(t,u,re[w]>>5&127),u+=re[w]>>12)}}else M=eg,N=Th,ee=ng,P=Eh;for(var w=0;w<s;++w){var I=r[w];if(I>255){var ie=I>>18&31;pg(t,u,M[ie+257]),u+=N[ie+257],ie>7&&(fg(t,u,I>>23&31),u+=dh[ie]);var L=I&31;pg(t,u,ee[L]),u+=P[L],L>3&&(pg(t,u,I>>5&8191),u+=fh[L])}else pg(t,u,M[I]),u+=N[I]}return pg(t,u,M[256]),u+N[256]},bg=new uh([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),xg=new ch(0),Sg=function(e,t,n,r,i,a){var o=a.z==null?e.length:a.z,s=new ch(r+o+5*(1+Math.ceil(o/7e3))+i),c=s.subarray(r,s.length-i),l=a.l,u=(a.r||0)&7,d=a.w||0;if(t){u&&(c[0]=a.r>>3);for(var f=bg[t-1],p=f>>13,m=f&8191,h=(1<<n)-1,g=a.p||new lh(32768),_=a.h||new lh(h+1),v=Math.ceil(n/3),y=2*v,b=function(t){return(e[t]^e[t+1]<<v^e[t+2]<<y)&h},x=new uh(25e3),S=new lh(288),C=new lh(32),w=0,T=0,E=a.i||0,D=0,O=d;E+2<o;++E){var k=b(E),A=E&32767,j=_[k];if(g[A]=j,_[k]=A,d<=E){var M=o-E;if((w>7e3||D>24576)&&(M>423||!l)){u=yg(e,c,0,x,S,C,T,D,O,E-O,u),D=w=T=0,O=E;for(var N=0;N<286;++N)S[N]=0;for(var N=0;N<30;++N)C[N]=0}var ee=2,P=0,te=m,F=A-j&32767;if(M>2&&k==b(E-F))for(var ne=Math.min(p,M)-1,re=Math.min(32767,E),ie=Math.min(258,M);F<=re&&--te&&A!=j;){if(e[E+ee]==e[E+ee-F]){for(var I=0;I<ie&&e[E+I]==e[E+I-F];++I);if(I>ee){if(ee=I,P=F,I>ne)break;for(var L=Math.min(F,I-2),R=0,N=0;N<L;++N){var ae=E-F+N&32767,z=ae-g[ae]&32767;z>R&&(R=z,j=ae)}}}A=j,j=g[A],F+=A-j&32767}if(P){x[D++]=268435456|_h[ee]<<18|bh[P];var oe=_h[ee]&31,se=bh[P]&31;T+=dh[oe]+fh[se],++S[257+oe],++C[se],d=E+ee,++w}else x[D++]=e[E],++S[e[E]]}}for(E=Math.max(E,d);E<o;++E)x[D++]=e[E],++S[e[E]];u=yg(e,c,l,x,S,C,T,D,O,E-O,u),l||(a.r=u&7|c[u/8|0]<<3,u-=7,a.h=_,a.p=g,a.i=E)}else{for(var ce=Math.max(o,d+l),E=d;E<ce;E+=65535){var le=E+65535;le>=o&&(c[u/8|0]=l,le=o),u=vg(c,u+1,e.subarray(E,le))}a.i=o}return cg(s,0,r+sg(u)+i)},Cg=function(e,t,n,r,i){if(!i&&(i={l:1},t.dictionary)){var a=t.dictionary.subarray(-32768),o=new ch(a.length+e.length);o.set(a),o.set(e,a.length),e=o,i.w=a.length}return Sg(e,t.level==null?6:t.level,t.mem==null?i.l?Math.ceil(Math.max(8,Math.min(13,Math.log(e.length)))*1.5):20:12+t.mem,n,r,i)};function wg(e,t){return dg(e,{i:2},t&&t.out,t&&t.dictionary)}var Tg=typeof TextDecoder<`u`&&new TextDecoder;try{Tg.decode(xg,{stream:!0})}catch{}var Eg=65536,e_=[`#0a0e1f`,`#262a55`,`#5b3a8c`,`#1c6b73`,`#3fa468`,`#b9d95a`,`#1f45a8`,`#3d9ae8`,`#9be7f2`,`#f5f7ff`,`#f4c34d`,`#ef8a38`,`#d6403f`,`#ec7aa6`,`#8c5a3a`,`#7f8ca8`],t_=[`ink`,`dusk`,`plum`,`teal`,`kelp`,`lime`,`ocean`,`sky`,`ice`,`snow`,`beak`,`ember`,`coral`,`blush`,`wood`,`slate`],n_=e_.map(e=>[parseInt(e.slice(1,3),16),parseInt(e.slice(3,5),16),parseInt(e.slice(5,7),16)]),r_=n_.map(([e,t,n])=>(0xff000000|n<<16|t<<8|e)>>>0),i_=[`sine`,`tri`,`saw`,`square`,`pulse25`,`pulse12`,`noise`,`organ`],a_=[`none`,`slide`,`vibrato`,`drop`,`fade in`,`fade out`,`arp major`,`arp minor`],o_=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`];function s_(e){let t=Math.floor(e/12)+2;return o_[(e%12+12)%12]+t}function c_(e){return 65.406*2**(e/12)}function l_(e){let t=/^([A-Ga-g])([-#b]?)(\d)$/.exec(e.trim());if(!t)return-1;let n={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[t[1].toUpperCase()]+(t[2]===`#`?1:t[2]===`b`?-1:0);return(parseInt(t[3],10)-2)*12+n}var u_={A:`.#./#.#/###/#.#/#.#`,B:`##./#.#/##./#.#/##.`,C:`.##/#../#../#../.##`,D:`##./#.#/#.#/#.#/##.`,E:`###/#../##./#../###`,F:`###/#../##./#../#..`,G:`.##/#../#.#/#.#/.##`,H:`#.#/#.#/###/#.#/#.#`,I:`###/.#./.#./.#./###`,J:`..#/..#/..#/#.#/.#.`,K:`#.#/#.#/##./#.#/#.#`,L:`#../#../#../#../###`,M:`#.#/###/###/#.#/#.#`,N:`##./#.#/#.#/#.#/#.#`,O:`.#./#.#/#.#/#.#/.#.`,P:`##./#.#/##./#../#..`,Q:`.#./#.#/#.#/##./.##`,R:`##./#.#/##./#.#/#.#`,S:`.##/#../.#./..#/##.`,T:`###/.#./.#./.#./.#.`,U:`#.#/#.#/#.#/#.#/###`,V:`#.#/#.#/#.#/#.#/.#.`,W:`#.#/#.#/###/###/#.#`,X:`#.#/#.#/.#./#.#/#.#`,Y:`#.#/#.#/.#./.#./.#.`,Z:`###/..#/.#./#../###`,0:`###/#.#/#.#/#.#/###`,1:`.#./##./.#./.#./###`,2:`##./..#/.#./#../###`,3:`##./..#/.#./..#/##.`,4:`#.#/#.#/###/..#/..#`,5:`###/#../##./..#/##.`,6:`.##/#../###/#.#/###`,7:`###/..#/.#./.#./.#.`,8:`###/#.#/###/#.#/###`,9:`###/#.#/###/..#/##.`,"!":`.#./.#./.#./.../.#.`,'"':`#.#/#.#/.../.../...`,"#":`#.#/###/#.#/###/#.#`,$:`.##/##./.#./.##/##.`,"%":`#.#/..#/.#./#../#.#`,"&":`.#./#.#/.#./#.#/.##`,"'":`.#./.#./.../.../...`,"(":`.#./#../#../#../.#.`,")":`.#./..#/..#/..#/.#.`,"*":`.../#.#/.#./#.#/...`,"+":`.../.#./###/.#./...`,",":`.../.../.../.#./#..`,"-":`.../.../###/.../...`,".":`.../.../.../.../.#.`,"/":`..#/..#/.#./#../#..`,":":`.../.#./.../.#./...`,";":`.../.#./.../.#./#..`,"<":`..#/.#./#../.#./..#`,"=":`.../###/.../###/...`,">":`#../.#./..#/.#./#..`,"?":`##./..#/.#./.../.#.`,"@":`.#./#.#/###/#../.##`,"[":`##./#../#../#../##.`,"\\":`#../#../.#./..#/..#`,"]":`.##/..#/..#/..#/.##`,"^":`.#./#.#/.../.../...`,_:`.../.../.../.../###`,"`":`#../.#./.../.../...`,"{":`.##/.#./##./.#./.##`,"|":`.#./.#./.#./.#./.#.`,"}":`##./.#./.##/.#./##.`,"~":`.../.##/##./.../...`},d_=[`#.#/###/###/.#./...`,`.#./###/.#./#.#/...`,`.#./###/#.#/.#./.#.`,`.#./.#./#.#/###/.#.`,`.#./##./###/##./.#.`,`.#./.##/###/.##/.#.`,`###/###/###/###/###`,`.#./#.#/#.#/#.#/.#.`,`.../#.#/.../#.#/.##`,`.##/.#./.#./##./##.`],f_=new Uint8Array(3840);function p_(e,t){let n=t.split(`/`);for(let t=0;t<5;t++)for(let r=0;r<3;r++)f_[e*15+t*3+r]=+(n[t][r]===`#`)}for(let e in u_)p_(e.charCodeAt(0),u_[e]),/[A-Z]/.test(e)&&p_(e.toLowerCase().charCodeAt(0),u_[e]);d_.forEach((e,t)=>p_(128+t,e));var m_=`-- Penguin Console starter cart
-- Press F5 (or the Run button) to play.  Esc stops.
local px_, py_ = 64, 64
local t = 0

function init()
  print("hello from the ice!")
end

function update()
  t = t + 1
  if btn(LEFT)  then px_ = px_ - 1 end
  if btn(RIGHT) then px_ = px_ + 1 end
  if btn(UP)    then py_ = py_ - 1 end
  if btn(DOWN)  then py_ = py_ + 1 end
  if btnp(BTN_A) then sfx(0) end
end

function draw()
  cls(1)
  for i = 0, 15 do
    rectf(i * 8, 120 + math.sin(t / 20 + i) * 3, 8, 8, 6 + i % 3)
  end
  spr(1, px_ - 4, py_ - 4)
  text("PENGUIN CONSOLE", 25, 8, 9)
  text("ARROWS MOVE  Z = BLIP", 17, 18, 8)
end
`;function h_(){return{speed:8,loopStart:0,loopEnd:0,steps:new Uint8Array(128)}}function g_(e=0){return{name:`inst`+e,wave:3,vol:12,a:0,d:6,s:8,r:5,vib:0}}function __(){let e=new Uint8Array(384);for(let t=0;t<128;t++)e[t*3+2]=15;return{len:32,speed:15,cells:e}}function v_(){return{title:`untitled`,author:``,description:``,code:m_,gfx:new Uint8Array(16384),flags:new Uint8Array(256),map:new Uint8Array(8192),sfx:Array.from({length:64},h_),song:{instruments:Array.from({length:16},(e,t)=>g_(t)),patterns:Array.from({length:64},__),order:[0],loop:0},label:null}}function y_(e){return T_(w_(e))}var b_=class{constructor(){this.b=[]}u8(e){this.b.push(e&255)}u16(e){this.b.push(e&255,e>>8&255)}u32(e){this.b.push(e&255,e>>8&255,e>>16&255,e>>>24&255)}bytes(e){for(let t=0;t<e.length;t++)this.b.push(e[t])}str(e){let t=new TextEncoder().encode(e);this.u32(t.length),this.bytes(t)}},x_=class{constructor(e){this.a=e,this.p=0}u8(){if(this.p>=this.a.length)throw Error(`cart data truncated`);return this.a[this.p++]}u16(){return this.u8()|this.u8()<<8}u32(){return(this.u8()|this.u8()<<8|this.u8()<<16|this.u8()<<24)>>>0}bytes(e){if(this.p+e>this.a.length)throw Error(`cart data truncated`);let t=this.a.subarray(this.p,this.p+e);return this.p+=e,t}str(){let e=this.u32();return new TextDecoder().decode(this.bytes(e))}},S_=e=>{let t=new Uint8Array(e.length>>1);for(let n=0;n<t.length;n++)t[n]=e[2*n]&15|(e[2*n+1]&15)<<4;return t},C_=(e,t)=>{let n=new Uint8Array(t);for(let r=0;r<t;r++)n[r]=e[r>>1]>>(r&1)*4&15;return n};function w_(e){let t=new b_;t.str(JSON.stringify({title:e.title,author:e.author,description:e.description})),t.str(e.code),t.bytes(S_(e.gfx)),t.bytes(e.flags),t.bytes(e.map);for(let n of e.sfx)t.u8(n.speed),t.u8(n.loopStart),t.u8(n.loopEnd),t.bytes(n.steps);for(let n of e.song.instruments){t.u8(n.wave),t.u8(n.vol),t.u8(n.a),t.u8(n.d),t.u8(n.s),t.u8(n.r),t.u8(n.vib);let e=new TextEncoder().encode(n.name.slice(0,12));t.u8(e.length),t.bytes(e)}for(let n of e.song.patterns)t.u8(n.len),t.u8(n.speed),t.bytes(n.cells);t.u8(e.song.order.length),t.bytes(e.song.order),t.u8(e.song.loop<0?255:e.song.loop),t.u8(+!!e.label),e.label&&t.bytes(S_(e.label));let n=Uint8Array.from(t.b),r=function(e,t){return Cg(e,t||{},0,0)}(n,{level:9}),i=new Uint8Array(8+r.length);return i.set([80,71,78,49]),new DataView(i.buffer).setUint32(4,n.length,!0),i.set(r,8),i}function T_(e){if(e.length<8||e[0]!==80||e[1]!==71||e[2]!==78||e[3]!==49)throw Error(`not a Penguin Console cart (bad signature)`);let t=new DataView(e.buffer,e.byteOffset,e.byteLength).getUint32(4,!0),n;try{n=wg(e.subarray(8))}catch(e){throw Error(`cart data is corrupt (`+e.message+`)`)}if(n.length!==t)throw Error(`cart data length mismatch`);let r=new x_(n),i=v_(),a=JSON.parse(r.str());i.title=a.title||`untitled`,i.author=a.author||``,i.description=a.description||``,i.code=r.str(),i.gfx=C_(r.bytes(8192),16384),i.flags=Uint8Array.from(r.bytes(256)),i.map=Uint8Array.from(r.bytes(8192));for(let e of i.sfx)e.speed=r.u8(),e.loopStart=r.u8(),e.loopEnd=r.u8(),e.steps=Uint8Array.from(r.bytes(128));for(let e of i.song.instruments){e.wave=r.u8(),e.vol=r.u8(),e.a=r.u8(),e.d=r.u8(),e.s=r.u8(),e.r=r.u8(),e.vib=r.u8();let t=r.u8();e.name=new TextDecoder().decode(r.bytes(t))}for(let e of i.song.patterns)e.len=r.u8(),e.speed=r.u8(),e.cells=Uint8Array.from(r.bytes(384));let o=r.u8();i.song.order=Array.from(r.bytes(o)).slice(0,64);let s=r.u8();return i.song.loop=s===255?-1:s,i.label=r.u8()?C_(r.bytes(8192),16384):null,i}var E_=12;function e1(e){let t,n=-1;for(let r=0;r<e.length;r++){t=(n^e[r])&255;for(let e=0;e<8;e++)t=t&1?t>>>1^0xedb88320:t>>>1;n=n>>>8^t}return~n>>>0}function t1(e,t,n,r,i,a,o){for(let s=r;s<r+a;s++)for(let r=n;r<n+i;r++){let n=(s*t+r)*4;e[n]=o[0],e[n+1]=o[1],e[n+2]=o[2],e[n+3]=255}}function n1(e,t,n,r,i,a,o){for(let s of n){let n=Math.min(255,s.charCodeAt(0));for(let s=0;s<5;s++)for(let c=0;c<3;c++)f_[n*15+s*3+c]&&t1(e,t,r+c*a,i+s*a,a,a,o);r+=4*a}}function r1(e,t){let n=Math.max(384,Math.ceil(t/240)+8),r=new Uint8ClampedArray(320*n*4);for(let e=0;e<n;e++){let t=Math.min(1,e/384),n=24+14*(1-t),i=30+20*(1-t),a=62+30*(1-t);for(let t=0;t<320;t++){let o=(e*320+t)*4,s=(t+e&1)*2;r[o]=n+s,r[o+1]=i+s,r[o+2]=a+s,r[o+3]=255}}let i=e=>n_[e];t1(r,320,0,0,320,36,i(1)),t1(r,320,0,34,320,2,i(7)),n1(r,320,`PENGUIN CONSOLE`,12,11,3,i(9));let a=[`..0000..`,`.000000.`,`.090900.`,`.00AA00.`,`0099990`,`0099990`,`.09999.`,`..AA.AA.`],o={0:i(0),9:i(9),A:i(10)};a.forEach((e,t)=>[...e].forEach((e,n)=>{o[e]&&t1(r,320,276+n*4,3+t*4,4,4,o[e])})),t1(r,320,20,48,280,280,i(0)),t1(r,320,22,50,276,276,i(15)),t1(r,320,24,52,272,272,i(0));let s=e.label;for(let e=0;e<128;e++)for(let t=0;t<128;t++){let n=i(s?s[e*128+t]&15:1);t1(r,320,32+t*2,60+e*2,2,2,n)}return s||n1(r,320,`NO LABEL`,112,180,3,i(15)),t1(r,320,12,338,296,38,i(0)),n1(r,320,(e.title||`untitled`).toUpperCase().slice(0,24),20,343,4,i(10)),n1(r,320,(e.author?`BY `+e.author:`PENGUIN-16 CARTRIDGE`).toUpperCase().slice(0,60),20,366,1,i(8)),{rgba:r,w:320,h:n}}function i1(e,t){let n=E_+t.length;if(n>Math.floor(e.length/4*6/8))throw Error(`cartridge image too small for data`);let r=new Uint8Array(n);r.set([80,78,71,56]);let i=new DataView(r.buffer);i.setUint32(4,t.length,!0),i.setUint32(8,e1(t),!0),r.set(t,E_);let a=n*8,o=0;for(let t=0;o<a;t++)for(let n=0;n<3;n++){let i=0;for(let e=0;e<2;e++){let t=o<a?r[o>>3]>>(o&7)&1:0;i|=t<<e,o++}let s=t*4+n;e[s]=e[s]&252|i}}function a1(e,t,n){let r=new Uint8Array(t),i=t*8,a=0,o=n;for(;a<i;){let t=Math.floor(o/6),n=Math.floor(o%6/2),s=e[t*4+n]&3;for(let e=0;e<2&&a<i;e++,a++)r[a>>3]|=(s>>e&1)<<(a&7);o+=2}return r}function o1(e){if(e.length<96)throw Error(`image too small`);let t=a1(e,E_,0);if(t[0]!==80||t[1]!==78||t[2]!==71||t[3]!==56)throw Error(`this PNG does not contain a Penguin Console cartridge`);let n=new DataView(t.buffer),r=n.getUint32(4,!0);if(r>e.length/4*.75)throw Error(`cartridge image is damaged (bad length)`);let i=a1(e,E_+r,0).subarray(E_);if(e1(i)!==n.getUint32(8,!0))throw Error(`cartridge image is damaged (checksum mismatch); was it re-saved or resized?`);return i}async function s1(e){let t=w_(e),{rgba:n,w:r,h:i}=r1(e,t.length+E_);i1(n,t);let a=document.createElement(`canvas`);return a.width=r,a.height=i,a.getContext(`2d`).putImageData(new ImageData(n,r,i),0,0),await new Promise((e,t)=>a.toBlob(n=>n?e(n):t(Error(`PNG encoding failed`)),`image/png`))}async function c1(e){let t=new Blob([e],{type:`image/png`}),n=URL.createObjectURL(t);try{let e=new Image;await new Promise((t,r)=>{e.onload=t,e.onerror=()=>r(Error(`could not decode image`)),e.src=n});let t=document.createElement(`canvas`);t.width=e.naturalWidth,t.height=e.naturalHeight;let r=t.getContext(`2d`,{willReadFrequently:!0});return r.drawImage(e,0,0),T_(o1(r.getImageData(0,0,t.width,t.height).data))}finally{URL.revokeObjectURL(n)}}async function l1(e){return e[0]===137&&e[1]===80?c1(e):T_(e)}var u1=c({EOL:()=>`
`,default:()=>y1,execSync:()=>v1,existsSync:()=>g1,homedir:()=>m1,platform:()=>f1,readFileSync:()=>_1,resolve:()=>h1,sep:()=>`/`,setDefaultOptions:()=>d1,tmpdir:()=>p1}),d1,f1,p1,m1,h1,g1,_1,v1,y1,b1=o((()=>{d1=()=>{},f1=()=>`browser`,p1=()=>`/tmp`,m1=()=>`/`,h1=(...e)=>e.join(`/`),g1=()=>!1,_1=()=>``,v1=()=>``,y1={setDefaultOptions:d1,platform:f1,tmpdir:p1,homedir:m1,resolve:h1,existsSync:g1,readFileSync:_1,execSync:v1,sep:`/`,EOL:`
`}})),x1=s(((e,t)=>{var n={}.FENGARICONF?JSON.parse({}.FENGARICONF):{},{LUA_VERSION_MAJOR:r,LUA_VERSION_MINOR:i,to_luastring:a}=S1();t.exports.LUA_PATH_SEP=`;`,t.exports.LUA_PATH_MARK=`?`,t.exports.LUA_EXEC_DIR=`!`;var o=r+`.`+i;if(t.exports.LUA_VDIR=o,typeof process>`u`){t.exports.LUA_DIRSEP=`/`;let e=`./lua/`+o+`/`;t.exports.LUA_LDIR=e;let n=e;t.exports.LUA_JSDIR=n;let r=a(e+`?.lua;`+e+`?/init.lua;./?.lua;./?/init.lua`);t.exports.LUA_PATH_DEFAULT=r;let i=a(n+`?.js;`+n+`loadall.js;./?.js`);t.exports.LUA_JSPATH_DEFAULT=i}else if((b1(),f(u1)).platform()===`win32`){t.exports.LUA_DIRSEP=`\\`,t.exports.LUA_LDIR=`!\\lua\\`,t.exports.LUA_JSDIR=`!\\`;let e=`!\\..\\share\\lua\\`+o+`\\`;t.exports.LUA_SHRDIR=e;let n=a(`!\\lua\\?.lua;!\\lua\\?\\init.lua;!\\?.lua;!\\?\\init.lua;`+e+`?.lua;`+e+`?\\init.lua;.\\?.lua;.\\?\\init.lua`);t.exports.LUA_PATH_DEFAULT=n;let r=a(`!\\?.js;!\\..\\share\\lua\\`+o+`\\?.js;!\\loadall.js;.\\?.js`);t.exports.LUA_JSPATH_DEFAULT=r}else{t.exports.LUA_DIRSEP=`/`;let e=`/usr/local/`;t.exports.LUA_ROOT=e;let n=e+`share/lua/`+o+`/`,r=`/usr/share/lua/`+o+`/`;t.exports.LUA_LDIR=n;let i=n;t.exports.LUA_JSDIR=i;let s=r,c=a(n+`?.lua;`+n+`?/init.lua;`+r+`?.lua;`+r+`?/init.lua;./?.lua;./?/init.lua`);t.exports.LUA_PATH_DEFAULT=c;let l=a(i+`?.js;`+i+`loadall.js;`+s+`?.js;`+s+`loadall.js;./?.js`);t.exports.LUA_JSPATH_DEFAULT=l}var s=n.LUA_COMPAT_FLOATSTRING||!1,c=-0x80000000,l=n.LUAI_MAXSTACK||1e6,u=n.LUA_IDSIZE||59,d=function(e){return String(e)},p=function(e){return String(Number(e.toPrecision(14)))},m=function(e){return e>=c&&e<0x80000000&&e},h=function(){return 46},g=n.LUAL_BUFFERSIZE||8192,_=function(e){if(e===0)return[e,0];var t=new DataView(new ArrayBuffer(8));t.setFloat64(0,e);var n=t.getUint32(0)>>>20&2047;n===0&&(t.setFloat64(0,e*2**64),n=(t.getUint32(0)>>>20&2047)-64);var r=n-1022;return[v(e,-r),r]},v=function(e,t){for(var n=Math.min(3,Math.ceil(Math.abs(t)/1023)),r=e,i=0;i<n;i++)r*=2**Math.floor((t+i)/n);return r};t.exports.LUAI_MAXSTACK=l,t.exports.LUA_COMPAT_FLOATSTRING=s,t.exports.LUA_IDSIZE=u,t.exports.LUA_INTEGER_FMT=`%d`,t.exports.LUA_INTEGER_FRMLEN=``,t.exports.LUA_MAXINTEGER=0x7fffffff,t.exports.LUA_MININTEGER=c,t.exports.LUA_NUMBER_FMT=`%.14g`,t.exports.LUA_NUMBER_FRMLEN=``,t.exports.LUAL_BUFFERSIZE=g,t.exports.frexp=_,t.exports.ldexp=v,t.exports.lua_getlocaledecpoint=h,t.exports.lua_integer2str=d,t.exports.lua_number2str=p,t.exports.lua_numbertointeger=m})),S1=s(((e,t)=>{var n=typeof Uint8Array.from==`function`?Uint8Array.from.bind(Uint8Array):function(e){let t=0,n=e.length,r=new Uint8Array(n);for(;n>t;)r[t]=e[t++];return r},r;if(typeof new Uint8Array().indexOf==`function`)r=function(e,t,n){return e.indexOf(t,n)};else{let e=[].indexOf;if(e.call(new Uint8Array(1),0)!==0)throw Error(`missing .indexOf`);r=function(t,n,r){return e.call(t,n,r)}}var i=typeof Uint8Array.of==`function`?Uint8Array.of.bind(Uint8Array):function(){return n(arguments)},a=function(e){return e instanceof Uint8Array},o=function(e,t){if(e!==t){let n=e.length;if(n!==t.length)return!1;for(let r=0;r<n;r++)if(e[r]!==t[r])return!1}return!0},s=`cannot convert invalid utf8 to javascript string`,c=function(e,t,n,r){if(!a(e))throw TypeError(`to_jsstring expects a Uint8Array`);n=n===void 0?e.length:Math.min(e.length,n);let i=``;for(let a=t===void 0?0:t;a<n;){let t=e[a++];if(t<128)i+=String.fromCharCode(t);else if(t<194||t>244){if(!r)throw RangeError(s);i+=`�`}else if(t<=223){if(a>=n){if(!r)throw RangeError(s);i+=`�`;continue}let o=e[a++];if((o&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}i+=String.fromCharCode(((t&31)<<6)+(o&63))}else if(t<=239){if(a+1>=n){if(!r)throw RangeError(s);i+=`�`;continue}let o=e[a++];if((o&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}let c=e[a++];if((c&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}let l=((t&15)<<12)+((o&63)<<6)+(c&63);if(l<=65535)i+=String.fromCharCode(l);else{l-=65536;let e=(l>>10)+55296,t=l%1024+56320;i+=String.fromCharCode(e,t)}}else{if(a+2>=n){if(!r)throw RangeError(s);i+=`�`;continue}let o=e[a++];if((o&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}let c=e[a++];if((c&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}let l=e[a++];if((l&192)!=128){if(!r)throw RangeError(s);i+=`�`;continue}let u=((t&7)<<18)+((o&63)<<12)+((c&63)<<6)+(l&63);u-=65536;let d=(u>>10)+55296,f=u%1024+56320;i+=String.fromCharCode(d,f)}}return i},l=`;,/?:@&=+$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789,-_.!~*'()#`.split(``).reduce(function(e,t){return e[t.charCodeAt(0)]=!0,e},{}),u=function(e){if(!a(e))throw TypeError(`to_uristring expects a Uint8Array`);let t=``;for(let n=0;n<e.length;n++){let r=e[n];l[r]?t+=String.fromCharCode(r):t+=`%`+(r<16?`0`:``)+r.toString(16)}return t},d={},f=function(e,t){if(typeof e!=`string`)throw TypeError(`to_luastring expects a javascript string`);if(t){let t=d[e];if(a(t))return t}let r=e.length,i=Array(r),o=0;for(let t=0;t<r;++t){let n=e.charCodeAt(t);if(n<=127)i[o++]=n;else if(n<=2047)i[o++]=192|n>>6,i[o++]=128|n&63;else{if(n>=55296&&n<=56319&&t+1<r){let r=e.charCodeAt(t+1);r>=56320&&r<=57343&&(t++,n=(n-55296)*1024+r+9216)}n<=65535?(i[o++]=224|n>>12,i[o++]=128|n>>6&63,i[o++]=128|n&63):(i[o++]=240|n>>18,i[o++]=128|n>>12&63,i[o++]=128|n>>6&63,i[o++]=128|n&63)}}return i=n(i),t&&(d[e]=i),i},p=function(e){if(!a(e)){if(typeof e==`string`)e=f(e);else throw TypeError(`expects an array of bytes or javascript string`)}return e};t.exports.luastring_from=n,t.exports.luastring_indexOf=r,t.exports.luastring_of=i,t.exports.is_luastring=a,t.exports.luastring_eq=o,t.exports.to_jsstring=c,t.exports.to_uristring=u,t.exports.to_luastring=f,t.exports.from_userstring=p;var m=f(`\x1BLua`);t.exports.LUA_SIGNATURE=m,t.exports.LUA_VERSION_MAJOR=`5`,t.exports.LUA_VERSION_MINOR=`3`,t.exports.LUA_VERSION_NUM=503,t.exports.LUA_VERSION_RELEASE=`4`,t.exports.LUA_VERSION=`Lua 5.3`,t.exports.LUA_RELEASE=`Lua 5.3.4`,t.exports.LUA_COPYRIGHT=`Lua 5.3.4  Copyright (C) 1994-2017 Lua.org, PUC-Rio`,t.exports.LUA_AUTHORS=`R. Ierusalimschy, L. H. de Figueiredo, W. Celes`;var h={LUA_OK:0,LUA_YIELD:1,LUA_ERRRUN:2,LUA_ERRSYNTAX:3,LUA_ERRMEM:4,LUA_ERRGCMM:5,LUA_ERRERR:6},g={LUA_TNONE:-1,LUA_TNIL:0,LUA_TBOOLEAN:1,LUA_TLIGHTUSERDATA:2,LUA_TNUMBER:3,LUA_TSTRING:4,LUA_TTABLE:5,LUA_TFUNCTION:6,LUA_TUSERDATA:7,LUA_TTHREAD:8,LUA_NUMTAGS:9};g.LUA_TSHRSTR=g.LUA_TSTRING|0,g.LUA_TLNGSTR=g.LUA_TSTRING|16,g.LUA_TNUMFLT=g.LUA_TNUMBER|0,g.LUA_TNUMINT=g.LUA_TNUMBER|16,g.LUA_TLCL=g.LUA_TFUNCTION|0,g.LUA_TLCF=g.LUA_TFUNCTION|16,g.LUA_TCCL=g.LUA_TFUNCTION|32;var{LUAI_MAXSTACK:_}=x1(),v=-_-1e3,y=function(e){return v-e},b=class{constructor(){this.event=NaN,this.name=null,this.namewhat=null,this.what=null,this.source=null,this.currentline=NaN,this.linedefined=NaN,this.lastlinedefined=NaN,this.nups=NaN,this.nparams=NaN,this.isvararg=NaN,this.istailcall=NaN,this.short_src=null,this.i_ci=null}};t.exports.LUA_HOOKCALL=0,t.exports.LUA_HOOKCOUNT=3,t.exports.LUA_HOOKLINE=2,t.exports.LUA_HOOKRET=1,t.exports.LUA_HOOKTAILCALL=4,t.exports.LUA_MASKCALL=1,t.exports.LUA_MASKCOUNT=8,t.exports.LUA_MASKLINE=4,t.exports.LUA_MASKRET=2,t.exports.LUA_MINSTACK=20,t.exports.LUA_MULTRET=-1,t.exports.LUA_OPADD=0,t.exports.LUA_OPBAND=7,t.exports.LUA_OPBNOT=13,t.exports.LUA_OPBOR=8,t.exports.LUA_OPBXOR=9,t.exports.LUA_OPDIV=5,t.exports.LUA_OPEQ=0,t.exports.LUA_OPIDIV=6,t.exports.LUA_OPLE=2,t.exports.LUA_OPLT=1,t.exports.LUA_OPMOD=3,t.exports.LUA_OPMUL=2,t.exports.LUA_OPPOW=4,t.exports.LUA_OPSHL=10,t.exports.LUA_OPSHR=11,t.exports.LUA_OPSUB=1,t.exports.LUA_OPUNM=12,t.exports.LUA_REGISTRYINDEX=v,t.exports.LUA_RIDX_GLOBALS=2,t.exports.LUA_RIDX_LAST=2,t.exports.LUA_RIDX_MAINTHREAD=1,t.exports.constant_types=g,t.exports.lua_Debug=b,t.exports.lua_upvalueindex=y,t.exports.thread_status=h})),C1=s(((e,t)=>{var n=S1(),r=`B. Giannangeli, Daurnimator`,i=`Fengari 0.1.5  Copyright (C) 2017-2019 `+r+`
Based on: `+n.LUA_COPYRIGHT;t.exports.FENGARI_AUTHORS=r,t.exports.FENGARI_COPYRIGHT=i,t.exports.FENGARI_RELEASE=`Fengari 0.1.5`,t.exports.FENGARI_VERSION=`Fengari 0.1`,t.exports.FENGARI_VERSION_MAJOR=`0`,t.exports.FENGARI_VERSION_MINOR=`1`,t.exports.FENGARI_VERSION_NUM=1,t.exports.FENGARI_VERSION_RELEASE=`5`,t.exports.is_luastring=n.is_luastring,t.exports.luastring_eq=n.luastring_eq,t.exports.luastring_from=n.luastring_from,t.exports.luastring_indexOf=n.luastring_indexOf,t.exports.luastring_of=n.luastring_of,t.exports.to_jsstring=n.to_jsstring,t.exports.to_luastring=n.to_luastring,t.exports.to_uristring=n.to_uristring,t.exports.from_userstring=n.from_userstring})),w1=s(((e,t)=>{var n=function(e){if(!e)throw Error(`assertion failed`)};t.exports.lua_assert=n;var r=function(e,t,n){if(!t)throw Error(n)};t.exports.api_check=r,t.exports.LUAI_MAXCCALLS=200,t.exports.LUA_MINBUFFER=32;var i=function(e,t,n){let r=t%n;return r*n<0&&(r+=n),r};t.exports.luai_nummod=i,t.exports.MAX_INT=0x7fffffff,t.exports.MIN_INT=-0x80000000})),T1=s(((e,t)=>{var{luastring_of:n}=S1(),r=n(0,0,0,0,0,0,0,0,0,0,8,8,8,8,8,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,12,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,22,22,22,22,22,22,22,22,22,22,4,4,4,4,4,4,4,21,21,21,21,21,21,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,4,4,4,4,5,4,21,21,21,21,21,21,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0),i=function(e){return!!(r[e+1]&2)},a=function(e){return!!(r[e+1]&16)},o=function(e){return!!(r[e+1]&4)},s=function(e){return!!(r[e+1]&8)},c=function(e){return!!(r[e+1]&1)},l=function(e){return!!(r[e+1]&3)};t.exports.lisdigit=i,t.exports.lislalnum=l,t.exports.lislalpha=c,t.exports.lisprint=o,t.exports.lisspace=s,t.exports.lisxdigit=a})),E1=s(((e,t)=>{var{is_luastring:n,luastring_eq:r,luastring_from:i,to_luastring:a}=S1(),{lua_assert:o}=w1(),s=class{constructor(e,t){this.hash=null,this.realstring=t}getstr(){return this.realstring}tsslen(){return this.realstring.length}},c=function(e,t){return o(e instanceof s),o(t instanceof s),e==t||r(e.realstring,t.realstring)},l=function(e){o(n(e));let t=e.length,r=`|`;for(let n=0;n<t;n++)r+=e[n].toString(16);return r},u=function(e){return o(e instanceof s),e.hash===null&&(e.hash=l(e.getstr())),e.hash},d=function(e,t){return o(t instanceof Uint8Array),new s(e,t)},f=function(e,t){return d(e,i(t))},p=function(e,t){return d(e,a(t))};t.exports.luaS_eqlngstr=c,t.exports.luaS_hash=l,t.exports.luaS_hashlongstr=u,t.exports.luaS_bless=d,t.exports.luaS_new=f,t.exports.luaS_newliteral=p,t.exports.TString=s})),e0=s(((e,t)=>{var{constant_types:{LUA_TBOOLEAN:n,LUA_TCCL:r,LUA_TLCF:i,LUA_TLCL:a,LUA_TLIGHTUSERDATA:o,LUA_TLNGSTR:s,LUA_TNIL:c,LUA_TNUMFLT:l,LUA_TNUMINT:u,LUA_TSHRSTR:d,LUA_TTABLE:f,LUA_TTHREAD:p,LUA_TUSERDATA:m},to_luastring:h}=S1(),{LUA_MAXINTEGER:g}=x1(),{lua_assert:_}=w1(),v=p0(),y=a0(),{luaS_hashlongstr:b,TString:x}=E1(),S=i0(),C=new WeakMap,w=function(e){let t=C.get(e);return t||(t={},C.set(e,t)),t},T=function(e,t){switch(t.type){case c:return v.luaG_runerror(e,h(`table index is nil`,!0));case l:if(isNaN(t.value))return v.luaG_runerror(e,h(`table index is NaN`,!0));case u:case n:case f:case a:case i:case r:case m:case p:return t.value;case d:case s:return b(t.tsvalue());case o:{let n=t.value;switch(typeof n){case`string`:return`*`+n;case`number`:return`#`+n;case`boolean`:return n?`?true`:`?false`;case`function`:return w(n);case`object`:if(n instanceof S.lua_State&&n.l_G===e.l_G||n instanceof E||n instanceof y.Udata||n instanceof y.LClosure||n instanceof y.CClosure)return w(n);default:return n}}default:throw Error(`unknown key type: `+t.type)}},E=class{constructor(e){this.id=e.l_G.id_counter++,this.strong=new Map,this.dead_strong=new Map,this.dead_weak=void 0,this.f=void 0,this.l=void 0,this.metatable=null,this.flags=-1}},D=function(e){e.flags=0},O=function(e,t,n,r){e.dead_strong.clear(),e.dead_weak=void 0;let i=null,a={key:n,value:r,p:i=e.l,n:void 0};e.f||(e.f=a),i&&(i.n=a),e.strong.set(t,a),e.l=a},k=function(e){return typeof e==`object`?e!==null:typeof e==`function`},A=function(e,t){let n=e.strong.get(t);if(n){n.key.setdeadvalue(),n.value=void 0;let r=n.n,i=n.p;n.p=void 0,i&&(i.n=r),r&&(r.p=i),e.f===n&&(e.f=r),e.l===n&&(e.l=i),e.strong.delete(t),k(t)?(e.dead_weak||(e.dead_weak=new WeakMap),e.dead_weak.set(t,n)):e.dead_strong.set(t,n)}},j=function(e){return new E(e)},M=function(e,t){let n=e.strong.get(t);return n?n.value:y.luaO_nilobject},N=function(e,t){return _(typeof t==`number`&&(t|0)===t),M(e,t)},ee=function(e,t){return _(t instanceof x),M(e,b(t))},P=function(e,t,n){return _(n instanceof y.TValue),n.ttisnil()||n.ttisfloat()&&isNaN(n.value)?y.luaO_nilobject:M(t,T(e,n))},te=function(e,t,n){_(typeof t==`number`&&(t|0)===t&&n instanceof y.TValue);let r=t;if(n.ttisnil()){A(e,r);return}let i=e.strong.get(r);i?i.value.setfrom(n):O(e,r,new y.TValue(u,t),new y.TValue(n.type,n.value))},F=function(e,t,n,r){_(n instanceof y.TValue);let i=T(e,n);if(r.ttisnil()){A(t,i);return}let a=t.strong.get(i);if(a)a.value.setfrom(r);else{let e,a=n.value;e=n.ttisfloat()&&(a|0)===a?new y.TValue(u,a):new y.TValue(n.type,a);let o=new y.TValue(r.type,r.value);O(t,i,e,o)}},ne=function(e){let t=0,n=e.strong.size+1;for(;!N(e,n).ttisnil();){if(t=n,n>g/2){for(t=1;!N(e,t).ttisnil();)t++;return t-1}n*=2}for(;n-t>1;){let r=Math.floor((t+n)/2);N(e,r).ttisnil()?n=r:t=r}return t},re=function(e,t,n){let r=e.stack[n],i;if(r.type===c){if(!(i=t.f))return!1}else{let n=T(e,r);if(i=t.strong.get(n)){if(!(i=i.n))return!1}else{if(!(i=t.dead_weak&&t.dead_weak.get(n)||t.dead_strong.get(n)))return v.luaG_runerror(e,h(`invalid key to 'next'`));do if(!(i=i.n))return!1;while(i.key.ttisdeadkey())}}return y.setobj2s(e,n,i.key),y.setobj2s(e,n+1,i.value),!0};t.exports.invalidateTMcache=D,t.exports.luaH_get=P,t.exports.luaH_getint=N,t.exports.luaH_getn=ne,t.exports.luaH_getstr=ee,t.exports.luaH_setfrom=F,t.exports.luaH_setint=te,t.exports.luaH_new=j,t.exports.luaH_next=re,t.exports.Table=E})),t0=s(((e,t)=>{var n=`MOVE.LOADK.LOADKX.LOADBOOL.LOADNIL.GETUPVAL.GETTABUP.GETTABLE.SETTABUP.SETUPVAL.SETTABLE.NEWTABLE.SELF.ADD.SUB.MUL.MOD.POW.DIV.IDIV.BAND.BOR.BXOR.SHL.SHR.UNM.BNOT.NOT.LEN.CONCAT.JMP.EQ.LT.LE.TEST.TESTSET.CALL.TAILCALL.RETURN.FORLOOP.FORPREP.TFORCALL.TFORLOOP.SETLIST.CLOSURE.VARARG.EXTRAARG`.split(`.`),r={OP_MOVE:0,OP_LOADK:1,OP_LOADKX:2,OP_LOADBOOL:3,OP_LOADNIL:4,OP_GETUPVAL:5,OP_GETTABUP:6,OP_GETTABLE:7,OP_SETTABUP:8,OP_SETUPVAL:9,OP_SETTABLE:10,OP_NEWTABLE:11,OP_SELF:12,OP_ADD:13,OP_SUB:14,OP_MUL:15,OP_MOD:16,OP_POW:17,OP_DIV:18,OP_IDIV:19,OP_BAND:20,OP_BOR:21,OP_BXOR:22,OP_SHL:23,OP_SHR:24,OP_UNM:25,OP_BNOT:26,OP_NOT:27,OP_LEN:28,OP_CONCAT:29,OP_JMP:30,OP_EQ:31,OP_LT:32,OP_LE:33,OP_TEST:34,OP_TESTSET:35,OP_CALL:36,OP_TAILCALL:37,OP_RETURN:38,OP_FORLOOP:39,OP_FORPREP:40,OP_TFORCALL:41,OP_TFORLOOP:42,OP_SETLIST:43,OP_CLOSURE:44,OP_VARARG:45,OP_EXTRAARG:46},i=[96,113,65,84,80,80,92,108,60,16,60,84,108,124,124,124,124,124,124,124,124,124,124,124,124,96,96,96,96,104,34,188,188,188,132,228,84,84,16,98,98,4,98,20,81,80,23],a=function(e){return i[e]&3},o=function(e){return i[e]>>4&3},s=function(e){return i[e]>>2&3},c=function(e){return i[e]&64},l=function(e){return i[e]&128},u=9,d=9,f=18,p=8,m=26,h=6,g=0,_=6,v=14,y=23,b=v,x=_,S=(1<<f)-1,C=131071,w=(1<<m)-1,T=256,E=function(e){return e&T},D=function(e){return e&-257},O=function(e){return e|T},k=function(e,t){return~(-1<<e)<<t},A=function(e,t){return~k(e,t)},j=function(e){return e.opcode},M=function(e,t){return e.code=e.code&A(h,g)|t<<g&k(h,g),oe(e)},N=function(e,t,n,r){return e.code=e.code&A(r,n)|t<<n&k(r,n),oe(e)},ee=function(e){return e.A},P=function(e,t){return N(e,t,_,p)},te=function(e){return e.B},F=function(e,t){return N(e,t,y,d)},ne=function(e){return e.C},re=function(e,t){return N(e,t,v,u)},ie=function(e){return e.Bx},I=function(e,t){return N(e,t,b,f)},L=function(e){return e.Ax},R=function(e,t){return N(e,t,x,m)},ae=function(e){return e.sBx},z=function(e,t){return I(e,t+C)},oe=function(e){if(typeof e==`number`)return{code:e,opcode:e>>g&k(h,0),A:e>>_&k(p,0),B:e>>y&k(d,0),C:e>>v&k(u,0),Bx:e>>b&k(f,0),Ax:e>>x&k(m,0),sBx:(e>>b&k(f,0))-C};{let t=e.code;return e.opcode=t>>g&k(h,0),e.A=t>>_&k(p,0),e.B=t>>y&k(d,0),e.C=t>>v&k(u,0),e.Bx=t>>b&k(f,0),e.Ax=t>>x&k(m,0),e.sBx=(t>>b&k(f,0))-C,e}},se=function(e,t,n,r){return oe(e<<g|t<<_|n<<y|r<<v)},ce=function(e,t,n){return oe(e<<g|t<<_|n<<b)},le=function(e,t){return oe(e<<g|t<<x)};t.exports.BITRK=T,t.exports.CREATE_ABC=se,t.exports.CREATE_ABx=ce,t.exports.CREATE_Ax=le,t.exports.GET_OPCODE=j,t.exports.GETARG_A=ee,t.exports.GETARG_B=te,t.exports.GETARG_C=ne,t.exports.GETARG_Bx=ie,t.exports.GETARG_Ax=L,t.exports.GETARG_sBx=ae,t.exports.INDEXK=D,t.exports.ISK=E,t.exports.LFIELDS_PER_FLUSH=50,t.exports.MAXARG_A=255,t.exports.MAXARG_Ax=w,t.exports.MAXARG_B=511,t.exports.MAXARG_Bx=S,t.exports.MAXARG_C=511,t.exports.MAXARG_sBx=C,t.exports.MAXINDEXRK=255,t.exports.NO_REG=255,t.exports.OpArgK=3,t.exports.OpArgN=0,t.exports.OpArgR=2,t.exports.OpArgU=1,t.exports.OpCodes=n,t.exports.OpCodesI=r,t.exports.POS_A=_,t.exports.POS_Ax=x,t.exports.POS_B=y,t.exports.POS_Bx=b,t.exports.POS_C=v,t.exports.POS_OP=g,t.exports.RKASK=O,t.exports.SETARG_A=P,t.exports.SETARG_Ax=R,t.exports.SETARG_B=F,t.exports.SETARG_Bx=I,t.exports.SETARG_C=re,t.exports.SETARG_sBx=z,t.exports.SET_OPCODE=M,t.exports.SIZE_A=p,t.exports.SIZE_Ax=m,t.exports.SIZE_B=d,t.exports.SIZE_Bx=f,t.exports.SIZE_C=u,t.exports.SIZE_OP=h,t.exports.fullins=oe,t.exports.getBMode=o,t.exports.getCMode=s,t.exports.getOpMode=a,t.exports.iABC=0,t.exports.iABx=1,t.exports.iAsBx=2,t.exports.iAx=3,t.exports.testAMode=c,t.exports.testTMode=l})),n0=s(((e,t)=>{var{LUA_MASKLINE:n,LUA_MASKCOUNT:r,LUA_MULTRET:i,constant_types:{LUA_TBOOLEAN:a,LUA_TLCF:o,LUA_TLIGHTUSERDATA:s,LUA_TLNGSTR:c,LUA_TNIL:l,LUA_TNUMBER:u,LUA_TNUMFLT:d,LUA_TNUMINT:f,LUA_TSHRSTR:p,LUA_TTABLE:m,LUA_TUSERDATA:h},to_luastring:g}=S1(),{INDEXK:_,ISK:v,LFIELDS_PER_FLUSH:y,OpCodesI:{OP_ADD:b,OP_BAND:x,OP_BNOT:S,OP_BOR:C,OP_BXOR:w,OP_CALL:T,OP_CLOSURE:E,OP_CONCAT:D,OP_DIV:O,OP_EQ:k,OP_EXTRAARG:A,OP_FORLOOP:j,OP_FORPREP:M,OP_GETTABLE:N,OP_GETTABUP:ee,OP_GETUPVAL:P,OP_IDIV:te,OP_JMP:F,OP_LE:ne,OP_LEN:re,OP_LOADBOOL:ie,OP_LOADK:I,OP_LOADKX:L,OP_LOADNIL:R,OP_LT:ae,OP_MOD:z,OP_MOVE:oe,OP_MUL:se,OP_NEWTABLE:ce,OP_NOT:le,OP_POW:ue,OP_RETURN:de,OP_SELF:fe,OP_SETLIST:pe,OP_SETTABLE:me,OP_SETTABUP:B,OP_SETUPVAL:he,OP_SHL:ge,OP_SHR:_e,OP_SUB:V,OP_TAILCALL:ve,OP_TEST:ye,OP_TESTSET:be,OP_TFORCALL:xe,OP_TFORLOOP:Se,OP_UNM:Ce,OP_VARARG:we}}=t0(),{LUA_MAXINTEGER:Te,LUA_MININTEGER:Ee,lua_numbertointeger:H}=x1(),{lua_assert:et,luai_nummod:tt}=w1(),U=a0(),nt=o0(),rt=i0(),{luaS_bless:it,luaS_eqlngstr:at,luaS_hashlongstr:ot}=E1(),st=f0(),W=r0(),ct=e0(),lt=p0(),ut=function(e){let t=e.ci,n=t.l_base,r=t.l_code[t.l_savedpc-1],i=r.opcode;switch(i){case b:case V:case se:case O:case te:case x:case C:case w:case ge:case _e:case z:case ue:case Ce:case S:case re:case ee:case N:case fe:U.setobjs2s(e,n+r.A,e.top-1),delete e.stack[--e.top];break;case ne:case ae:case k:{let n=!e.stack[e.top-1].l_isfalse();delete e.stack[--e.top],t.callstatus&rt.CIST_LEQ&&(et(i===ne),t.callstatus^=rt.CIST_LEQ,n=!n),et(t.l_code[t.l_savedpc].opcode===F),n!==!!r.A&&t.l_savedpc++;break}case D:{let i=e.top-1,a=r.B,o=i-1-(n+a);U.setobjs2s(e,i-2,i),o>1&&(e.top=i-1,hn(e,o)),U.setobjs2s(e,t.l_base+r.A,e.top-1),st.adjust_top(e,t.top);break}case xe:et(t.l_code[t.l_savedpc].opcode===Se),st.adjust_top(e,t.top);break;case T:r.C-1>=0&&st.adjust_top(e,t.top)}},dt=function(e,t,n){return t+n.A},ft=function(e,t,n){return t+n.B},pt=function(e,t,n,r){return v(r.B)?n[_(r.B)]:e.stack[t+r.B]},mt=function(e,t,n,r){return v(r.C)?n[_(r.C)]:e.stack[t+r.C]},ht=function(e){let t=e.ci;for(t.callstatus|=rt.CIST_FRESH;;){et(t===e.ci);let a=t.func.value,o=a.p.k,s=t.l_base,c=t.l_code[t.l_savedpc++];e.hookmask&(n|r)&&lt.luaG_traceexec(e);let l=dt(e,s,c);switch(c.opcode){case oe:U.setobjs2s(e,l,ft(e,s,c));break;case I:{let t=o[c.Bx];U.setobj2s(e,l,t);break}case L:{et(t.l_code[t.l_savedpc].opcode===A);let n=o[t.l_code[t.l_savedpc++].Ax];U.setobj2s(e,l,n);break}case ie:e.stack[l].setbvalue(c.B!==0),c.C!==0&&t.l_savedpc++;break;case R:for(let t=0;t<=c.B;t++)e.stack[l+t].setnilvalue();break;case P:{let t=c.B;U.setobj2s(e,l,a.upvals[t]);break}case ee:_n(e,a.upvals[c.B],mt(e,s,o,c),l);break;case N:_n(e,e.stack[ft(e,s,c)],mt(e,s,o,c),l);break;case B:vn(e,a.upvals[c.A],pt(e,s,o,c),mt(e,s,o,c));break;case he:a.upvals[c.B].setfrom(e.stack[l]);break;case me:vn(e,e.stack[l],pt(e,s,o,c),mt(e,s,o,c));break;case ce:e.stack[l].sethvalue(ct.luaH_new(e));break;case fe:{let t=ft(e,s,c),n=mt(e,s,o,c);U.setobjs2s(e,l+1,t),_n(e,e.stack[t],n,l);break}case b:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;t.ttisinteger()&&n.ttisinteger()?e.stack[l].setivalue(t.value+n.value|0):(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(r+i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_ADD);break}case V:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;t.ttisinteger()&&n.ttisinteger()?e.stack[l].setivalue(t.value-n.value|0):(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(r-i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_SUB);break}case se:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;t.ttisinteger()&&n.ttisinteger()?e.stack[l].setivalue(nn(t.value,n.value)):(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(r*i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_MUL);break}case z:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;t.ttisinteger()&&n.ttisinteger()?e.stack[l].setivalue(an(e,t.value,n.value)):(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(tt(e,r,i)):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_MOD);break}case ue:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(r**+i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_POW);break}case O:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(r/i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_DIV);break}case te:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;t.ttisinteger()&&n.ttisinteger()?e.stack[l].setivalue(rn(e,t.value,n.value)):(r=G(t))!==!1&&(i=G(n))!==!1?e.stack[l].setfltvalue(Math.floor(r/i)):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_IDIV);break}case x:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=wt(t))!==!1&&(i=wt(n))!==!1?e.stack[l].setivalue(r&i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_BAND);break}case C:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=wt(t))!==!1&&(i=wt(n))!==!1?e.stack[l].setivalue(r|i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_BOR);break}case w:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=wt(t))!==!1&&(i=wt(n))!==!1?e.stack[l].setivalue(r^i):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_BXOR);break}case ge:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=wt(t))!==!1&&(i=wt(n))!==!1?e.stack[l].setivalue(sn(r,i)):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_SHL);break}case _e:{let t=pt(e,s,o,c),n=mt(e,s,o,c),r,i;(r=wt(t))!==!1&&(i=wt(n))!==!1?e.stack[l].setivalue(sn(r,-i)):W.luaT_trybinTM(e,t,n,e.stack[l],W.TMS.TM_SHR);break}case Ce:{let t=e.stack[ft(e,s,c)],n;t.ttisinteger()?e.stack[l].setivalue(-t.value|0):(n=G(t))===!1?W.luaT_trybinTM(e,t,t,e.stack[l],W.TMS.TM_UNM):e.stack[l].setfltvalue(-n);break}case S:{let t=e.stack[ft(e,s,c)];t.ttisinteger()?e.stack[l].setivalue(~t.value):W.luaT_trybinTM(e,t,t,e.stack[l],W.TMS.TM_BNOT);break}case le:{let t=e.stack[ft(e,s,c)];e.stack[l].setbvalue(t.l_isfalse());break}case re:tn(e,e.stack[l],e.stack[ft(e,s,c)]);break;case D:{let n=c.B,r=c.C;e.top=s+r+1,hn(e,r-n+1);let i=s+n;U.setobjs2s(e,l,i),st.adjust_top(e,t.top);break}case F:gt(e,t,c,0);break;case k:bt(e,pt(e,s,o,c),mt(e,s,o,c))===c.A?_t(e,t):t.l_savedpc++;break;case ae:vt(e,pt(e,s,o,c),mt(e,s,o,c))===c.A?_t(e,t):t.l_savedpc++;break;case ne:yt(e,pt(e,s,o,c),mt(e,s,o,c))===c.A?_t(e,t):t.l_savedpc++;break;case ye:(c.C?e.stack[l].l_isfalse():!e.stack[l].l_isfalse())?t.l_savedpc++:_t(e,t);break;case be:{let n=ft(e,s,c),r=e.stack[n];(c.C?r.l_isfalse():!r.l_isfalse())?t.l_savedpc++:(U.setobjs2s(e,l,n),_t(e,t));break}case T:{let n=c.B,r=c.C-1;if(n!==0&&st.adjust_top(e,l+n),st.luaD_precall(e,l,r))r>=0&&st.adjust_top(e,t.top);else{t=e.ci;continue}break}case ve:{let n=c.B;if(n!==0&&st.adjust_top(e,l+n),!st.luaD_precall(e,l,i)){let n=e.ci,r=n.previous,i=n.func,o=n.funcOff,s=r.funcOff,c=n.l_base+i.value.p.numparams;a.p.p.length>0&&nt.luaF_close(e,r.l_base);for(let t=0;o+t<c;t++)U.setobjs2s(e,s+t,o+t);r.l_base=s+(n.l_base-o),r.top=s+(e.top-o),st.adjust_top(e,r.top),r.l_code=n.l_code,r.l_savedpc=n.l_savedpc,r.callstatus|=rt.CIST_TAIL,r.next=null,t=e.ci=r,et(e.top===r.l_base+e.stack[s].value.p.maxstacksize);continue}break}case de:{a.p.p.length>0&&nt.luaF_close(e,s);let n=st.luaD_poscall(e,t,l,c.B===0?e.top-l:c.B-1);if(t.callstatus&rt.CIST_FRESH)return;t=e.ci,n&&st.adjust_top(e,t.top),et(t.callstatus&rt.CIST_LUA),et(t.l_code[t.l_savedpc-1].opcode===T);continue}case j:if(e.stack[l].ttisinteger()){let n=e.stack[l+2].value,r=e.stack[l].value+n|0,i=e.stack[l+1].value;(0<n?r<=i:i<=r)&&(t.l_savedpc+=c.sBx,e.stack[l].chgivalue(r),e.stack[l+3].setivalue(r))}else{let n=e.stack[l+2].value,r=e.stack[l].value+n,i=e.stack[l+1].value;(0<n?r<=i:i<=r)&&(t.l_savedpc+=c.sBx,e.stack[l].chgfltvalue(r),e.stack[l+3].setfltvalue(r))}break;case M:{let n=e.stack[l],r=e.stack[l+1],i=e.stack[l+2],a;if(n.ttisinteger()&&i.ttisinteger()&&(a=St(r,i.value))){let e=a.stopnow?0:n.value;r.value=a.ilimit,n.value=e-i.value|0}else{let t,a,o;(t=G(r))===!1&&lt.luaG_runerror(e,g(`'for' limit must be a number`,!0)),e.stack[l+1].setfltvalue(t),(a=G(i))===!1&&lt.luaG_runerror(e,g(`'for' step must be a number`,!0)),e.stack[l+2].setfltvalue(a),(o=G(n))===!1&&lt.luaG_runerror(e,g(`'for' initial value must be a number`,!0)),e.stack[l].setfltvalue(o-a)}t.l_savedpc+=c.sBx;break}case xe:{let n=l+3;U.setobjs2s(e,n+2,l+2),U.setobjs2s(e,n+1,l+1),U.setobjs2s(e,n,l),st.adjust_top(e,n+3),st.luaD_call(e,n,c.C),st.adjust_top(e,t.top),c=t.l_code[t.l_savedpc++],l=dt(e,s,c),et(c.opcode===Se)}case Se:e.stack[l+1].ttisnil()||(U.setobjs2s(e,l,l+1),t.l_savedpc+=c.sBx);break;case pe:{let n=c.B,r=c.C;n===0&&(n=e.top-l-1),r===0&&(et(t.l_code[t.l_savedpc].opcode===A),r=t.l_code[t.l_savedpc++].Ax);let i=e.stack[l].value,a=(r-1)*y+n;for(;n>0;n--)ct.luaH_setint(i,a--,e.stack[l+n]);st.adjust_top(e,t.top);break}case E:{let t=a.p.p[c.Bx],n=cn(t,a.upvals,e.stack,s);n===null?ln(e,t,a.upvals,s,l):e.stack[l].setclLvalue(n);break}case we:{let n=c.B-1,r=s-t.funcOff-a.p.numparams-1,i;for(r<0&&(r=0),n<0&&(n=r,st.luaD_checkstack(e,r),st.adjust_top(e,l+r)),i=0;i<n&&i<r;i++)U.setobjs2s(e,l+i,s-r+i);for(;i<n;i++)e.stack[l+i].setnilvalue();break}case A:throw Error(`invalid opcode`)}}},gt=function(e,t,n,r){let i=n.A;i!==0&&nt.luaF_close(e,t.l_base+i-1),t.l_savedpc+=n.sBx+r},_t=function(e,t){gt(e,t,t.l_code[t.l_savedpc],1)},vt=function(e,t,n){if(t.ttisnumber()&&n.ttisnumber())return+!!Tt(t,n);if(t.ttisstring()&&n.ttisstring())return+(en(t.tsvalue(),n.tsvalue())<0);{let r=W.luaT_callorderTM(e,t,n,W.TMS.TM_LT);return r===null&&lt.luaG_ordererror(e,t,n),+!!r}},yt=function(e,t,n){let r;return t.ttisnumber()&&n.ttisnumber()?+!!Et(t,n):t.ttisstring()&&n.ttisstring()?+(en(t.tsvalue(),n.tsvalue())<=0):(r=W.luaT_callorderTM(e,t,n,W.TMS.TM_LE))===null?(e.ci.callstatus|=rt.CIST_LEQ,r=W.luaT_callorderTM(e,n,t,W.TMS.TM_LT),e.ci.callstatus^=rt.CIST_LEQ,r===null&&lt.luaG_ordererror(e,t,n),+!r):+!!r},bt=function(e,t,n){if(t.ttype()!==n.ttype())return t.ttnov()!==n.ttnov()||t.ttnov()!==u?0:+(t.value===n.value);let r;switch(t.ttype()){case l:return 1;case a:return+(t.value==n.value);case s:case f:case d:case o:return+(t.value===n.value);case p:case c:return+!!at(t.tsvalue(),n.tsvalue());case h:case m:if(t.value===n.value)return 1;if(e===null)return 0;(r=W.fasttm(e,t.value.metatable,W.TMS.TM_EQ))===null&&(r=W.fasttm(e,n.value.metatable,W.TMS.TM_EQ));break;default:return+(t.value===n.value)}if(r===null)return 0;let i=new U.TValue;return W.luaT_callTM(e,r,t,n,i,1),+!i.l_isfalse()},xt=function(e,t){return bt(null,e,t)},St=function(e,t){let n=!1,r=Ct(e,t<0?2:1);if(r===!1){let i=G(e);if(i===!1)return!1;0<i?(r=Te,t<0&&(n=!0)):(r=Ee,t>=0&&(n=!0))}return{stopnow:n,ilimit:r}},Ct=function(e,t){if(e.ttisfloat()){let n=e.value,r=Math.floor(n);if(n!==r){if(t===0)return!1;t>1&&(r+=1)}return H(r)}if(e.ttisinteger())return e.value;if(dn(e)){let n=new U.TValue;if(U.luaO_str2num(e.svalue(),n)===e.vslen()+1)return Ct(n,t)}return!1},wt=function(e){return e.ttisinteger()?e.value:Ct(e,0)},G=function(e){if(e.ttnov()===u)return e.value;if(dn(e)){let t=new U.TValue;if(U.luaO_str2num(e.svalue(),t)===e.vslen()+1)return t.value}return!1},Tt=function(e,t){return e.value<t.value},Et=function(e,t){return e.value<=t.value},en=function(e,t){let n=ot(e),r=ot(t);return n===r?0:n<r?-1:1},tn=function(e,t,n){let r;switch(n.ttype()){case m:{let i=n.value;if((r=W.fasttm(e,i.metatable,W.TMS.TM_LEN))!==null)break;t.setivalue(ct.luaH_getn(i));return}case p:case c:t.setivalue(n.vslen());return;default:(r=W.luaT_gettmbyobj(e,n,W.TMS.TM_LEN)).ttisnil()&&lt.luaG_typeerror(e,n,g(`get length of`,!0))}W.luaT_callTM(e,r,n,n,t,1)},nn=Math.imul||function(e,t){let n=e>>>16&65535,r=e&65535,i=t>>>16&65535,a=t&65535;return r*a+(n*a+r*i<<16>>>0)|0},rn=function(e,t,n){return n===0&&lt.luaG_runerror(e,g(`attempt to divide by zero`)),Math.floor(t/n)|0},an=function(e,t,n){return n===0&&lt.luaG_runerror(e,g(`attempt to perform 'n%%0'`)),t-Math.floor(t/n)*n|0},on=32,sn=function(e,t){return t<0?t<=-32?0:e>>>-t:t>=on?0:e<<t},cn=function(e,t,n,r){let i=e.cache;if(i!==null){let a=e.upvalues,o=a.length;for(let e=0;e<o;e++){let o=a[e].instack?n[r+a[e].idx]:t[a[e].idx];if(i.upvals[e]!==o)return null}}return i},ln=function(e,t,n,r,i){let a=t.upvalues.length,o=t.upvalues,s=new U.LClosure(e,a);s.p=t,e.stack[i].setclLvalue(s);for(let t=0;t<a;t++)o[t].instack?s.upvals[t]=nt.luaF_findupval(e,r+o[t].idx):s.upvals[t]=n[o[t].idx];t.cache=s},un=function(e){return e.ttisnumber()},dn=function(e){return e.ttisstring()},fn=function(e,t){let n=e.stack[t];return n.ttisstring()?!0:un(n)?(U.luaO_tostring(e,n),!0):!1},pn=function(e){return e.ttisstring()&&e.vslen()===0},mn=function(e,t,n,r){let i=0;do{let a=e.stack[t-n],o=a.vslen(),s=a.svalue();r.set(s,i),i+=o}while(--n>0)},hn=function(e,t){et(t>=2);do{let n=e.top,r=2;if(!(e.stack[n-2].ttisstring()||un(e.stack[n-2]))||!fn(e,n-1))W.luaT_trybinTM(e,e.stack[n-2],e.stack[n-1],e.stack[n-2],W.TMS.TM_CONCAT);else if(pn(e.stack[n-1]))fn(e,n-2);else if(pn(e.stack[n-2]))U.setobjs2s(e,n-2,n-1);else{let i=e.stack[n-1].vslen();for(r=1;r<t&&fn(e,n-r-1);r++){let t=e.stack[n-r-1].vslen();i+=t}let a=new Uint8Array(i);mn(e,n,r,a);let o=it(e,a);U.setsvalue2s(e,n-r,o)}for(t-=r-1;e.top>n-(r-1);)delete e.stack[--e.top]}while(t>1)},gn=2e3,_n=function(e,t,n,r){for(let i=0;i<gn;i++){let i;if(!t.ttistable())i=W.luaT_gettmbyobj(e,t,W.TMS.TM_INDEX),i.ttisnil()&&lt.luaG_typeerror(e,t,g(`index`,!0));else{let a=ct.luaH_get(e,t.value,n);if(!a.ttisnil()){U.setobj2s(e,r,a);return}if((i=W.fasttm(e,t.value.metatable,W.TMS.TM_INDEX))===null){e.stack[r].setnilvalue();return}}if(i.ttisfunction()){W.luaT_callTM(e,i,t,n,e.stack[r],1);return}t=i}lt.luaG_runerror(e,g(`'__index' chain too long; possible loop`,!0))},vn=function(e,t,n,r){for(let i=0;i<gn;i++){let i;if(t.ttistable()){let a=t.value;if(!ct.luaH_get(e,a,n).ttisnil()||(i=W.fasttm(e,a.metatable,W.TMS.TM_NEWINDEX))===null){ct.luaH_setfrom(e,a,n,r),ct.invalidateTMcache(a);return}}else(i=W.luaT_gettmbyobj(e,t,W.TMS.TM_NEWINDEX)).ttisnil()&&lt.luaG_typeerror(e,t,g(`index`,!0));if(i.ttisfunction()){W.luaT_callTM(e,i,t,n,r,0);return}t=i}lt.luaG_runerror(e,g(`'__newindex' chain too long; possible loop`,!0))};t.exports.cvt2str=un,t.exports.cvt2num=dn,t.exports.luaV_gettable=_n,t.exports.luaV_concat=hn,t.exports.luaV_div=rn,t.exports.luaV_equalobj=bt,t.exports.luaV_execute=ht,t.exports.luaV_finishOp=ut,t.exports.luaV_imul=nn,t.exports.luaV_lessequal=yt,t.exports.luaV_lessthan=vt,t.exports.luaV_mod=an,t.exports.luaV_objlen=tn,t.exports.luaV_rawequalobj=xt,t.exports.luaV_shiftl=sn,t.exports.luaV_tointeger=Ct,t.exports.settable=vn,t.exports.tointeger=wt,t.exports.tonumber=G})),r0=s(((e,t)=>{var{constant_types:{LUA_TTABLE:n,LUA_TUSERDATA:r},to_luastring:i}=S1(),{lua_assert:a}=w1(),o=a0(),s=f0(),c=i0(),{luaS_bless:l,luaS_new:u}=E1(),d=e0(),f=p0(),p=n0(),m=[`no value`,`nil`,`boolean`,`userdata`,`number`,`string`,`table`,`function`,`userdata`,`thread`,`proto`].map(e=>i(e)),h=function(e){return m[e+1]},g={TM_INDEX:0,TM_NEWINDEX:1,TM_GC:2,TM_MODE:3,TM_LEN:4,TM_EQ:5,TM_ADD:6,TM_SUB:7,TM_MUL:8,TM_MOD:9,TM_POW:10,TM_DIV:11,TM_IDIV:12,TM_BAND:13,TM_BOR:14,TM_BXOR:15,TM_SHL:16,TM_SHR:17,TM_UNM:18,TM_BNOT:19,TM_LT:20,TM_LE:21,TM_CONCAT:22,TM_CALL:23,TM_N:24},_=function(e){e.l_G.tmname[g.TM_INDEX]=new u(e,i(`__index`,!0)),e.l_G.tmname[g.TM_NEWINDEX]=new u(e,i(`__newindex`,!0)),e.l_G.tmname[g.TM_GC]=new u(e,i(`__gc`,!0)),e.l_G.tmname[g.TM_MODE]=new u(e,i(`__mode`,!0)),e.l_G.tmname[g.TM_LEN]=new u(e,i(`__len`,!0)),e.l_G.tmname[g.TM_EQ]=new u(e,i(`__eq`,!0)),e.l_G.tmname[g.TM_ADD]=new u(e,i(`__add`,!0)),e.l_G.tmname[g.TM_SUB]=new u(e,i(`__sub`,!0)),e.l_G.tmname[g.TM_MUL]=new u(e,i(`__mul`,!0)),e.l_G.tmname[g.TM_MOD]=new u(e,i(`__mod`,!0)),e.l_G.tmname[g.TM_POW]=new u(e,i(`__pow`,!0)),e.l_G.tmname[g.TM_DIV]=new u(e,i(`__div`,!0)),e.l_G.tmname[g.TM_IDIV]=new u(e,i(`__idiv`,!0)),e.l_G.tmname[g.TM_BAND]=new u(e,i(`__band`,!0)),e.l_G.tmname[g.TM_BOR]=new u(e,i(`__bor`,!0)),e.l_G.tmname[g.TM_BXOR]=new u(e,i(`__bxor`,!0)),e.l_G.tmname[g.TM_SHL]=new u(e,i(`__shl`,!0)),e.l_G.tmname[g.TM_SHR]=new u(e,i(`__shr`,!0)),e.l_G.tmname[g.TM_UNM]=new u(e,i(`__unm`,!0)),e.l_G.tmname[g.TM_BNOT]=new u(e,i(`__bnot`,!0)),e.l_G.tmname[g.TM_LT]=new u(e,i(`__lt`,!0)),e.l_G.tmname[g.TM_LE]=new u(e,i(`__le`,!0)),e.l_G.tmname[g.TM_CONCAT]=new u(e,i(`__concat`,!0)),e.l_G.tmname[g.TM_CALL]=new u(e,i(`__call`,!0))},v=i(`__name`,!0),y=function(e,t){let n;if(t.ttistable()&&(n=t.value.metatable)!==null||t.ttisfulluserdata()&&(n=t.value.metatable)!==null){let t=d.luaH_getstr(n,l(e,v));if(t.ttisstring())return t.svalue()}return h(t.ttnov())},b=function(e,t,n,r,i,a){let l=e.top;if(o.pushobj2s(e,t),o.pushobj2s(e,n),o.pushobj2s(e,r),a||o.pushobj2s(e,i),e.ci.callstatus&c.CIST_LUA?s.luaD_call(e,l,a):s.luaD_callnoyield(e,l,a),a){let t=e.stack[e.top-1];delete e.stack[--e.top],i.setfrom(t)}},x=function(e,t,n,r,i){let a=E(e,t,i);return a.ttisnil()&&(a=E(e,n,i)),!a.ttisnil()&&(b(e,a,t,n,r,1),!0)},S=function(e,t,n,r,a){if(!x(e,t,n,r,a))switch(a){case g.TM_CONCAT:return f.luaG_concaterror(e,t,n);case g.TM_BAND:case g.TM_BOR:case g.TM_BXOR:case g.TM_SHL:case g.TM_SHR:case g.TM_BNOT:{let r=p.tonumber(t),a=p.tonumber(n);return r!==!1&&a!==!1?f.luaG_tointerror(e,t,n):f.luaG_opinterror(e,t,n,i(`perform bitwise operation on`,!0))}default:return f.luaG_opinterror(e,t,n,i(`perform arithmetic on`,!0))}},C=function(e,t,n,r){let i=new o.TValue;return x(e,t,n,i,r)?!i.l_isfalse():null},w=function(e,t,n){return t===null||t.flags&1<<n?null:T(t,n,e.l_G.tmname[n])},T=function(e,t,n){let r=d.luaH_getstr(e,n);return a(t<=g.TM_EQ),r.ttisnil()?(e.flags|=1<<t,null):r},E=function(e,t,i){let a;switch(t.ttnov()){case n:case r:a=t.value.metatable;break;default:a=e.l_G.mt[t.ttnov()]}return a?d.luaH_getstr(a,e.l_G.tmname[i]):o.luaO_nilobject};t.exports.fasttm=w,t.exports.TMS=g,t.exports.luaT_callTM=b,t.exports.luaT_callbinTM=x,t.exports.luaT_trybinTM=S,t.exports.luaT_callorderTM=C,t.exports.luaT_gettm=T,t.exports.luaT_gettmbyobj=E,t.exports.luaT_init=_,t.exports.luaT_objtypename=y,t.exports.ttypename=h})),i0=s(((e,t)=>{var{LUA_MINSTACK:n,LUA_RIDX_GLOBALS:r,LUA_RIDX_MAINTHREAD:i,constant_types:{LUA_NUMTAGS:a,LUA_TNIL:o,LUA_TTABLE:s,LUA_TTHREAD:c},thread_status:{LUA_OK:l}}=S1(),u=a0(),d=f0(),f=h0(),p=e0(),m=r0(),h=5,g=2*n,_=class{constructor(){this.func=null,this.funcOff=NaN,this.top=NaN,this.previous=null,this.next=null,this.l_base=NaN,this.l_code=null,this.l_savedpc=NaN,this.c_k=null,this.c_old_errfunc=null,this.c_ctx=null,this.nresults=NaN,this.callstatus=NaN}},v=class{constructor(e){this.id=e.id_counter++,this.base_ci=new _,this.top=NaN,this.stack_last=NaN,this.oldpc=NaN,this.l_G=e,this.stack=null,this.ci=null,this.errorJmp=null,this.nCcalls=0,this.hook=null,this.hookmask=0,this.basehookcount=0,this.allowhook=1,this.hookcount=this.basehookcount,this.nny=1,this.status=l,this.errfunc=0}},y=class{constructor(){this.id_counter=1,this.ids=new WeakMap,this.mainthread=null,this.l_registry=new u.TValue(o,null),this.panic=null,this.atnativeerror=null,this.version=null,this.tmname=Array(m.TMS.TM_N),this.mt=Array(a)}},b=function(e){let t=new _;return e.ci.next=t,t.previous=e.ci,t.next=null,e.ci=t,t},x=function(e){let t=e.ci;t.next=null},S=function(e,t){e.stack=Array(g),e.top=0,e.stack_last=g-h;let r=e.base_ci;r.next=r.previous=null,r.callstatus=0,r.funcOff=e.top,r.func=e.stack[e.top],e.stack[e.top++]=new u.TValue(o,null),r.top=e.top+n,e.ci=r},C=function(e){e.ci=e.base_ci,x(e),e.stack=null},w=function(e,t){let n=p.luaH_new(e);t.l_registry.sethvalue(n),p.luaH_setint(n,i,new u.TValue(c,e)),p.luaH_setint(n,r,new u.TValue(s,p.luaH_new(e)))},T=function(e){let t=e.l_G;S(e,e),w(e,t),m.luaT_init(e),t.version=f.lua_version(null)},E=function(e){let t=new v(e.l_G);return e.stack[e.top]=new u.TValue(c,t),f.api_incr_top(e),t.hookmask=e.hookmask,t.basehookcount=e.basehookcount,t.hook=e.hook,t.hookcount=t.basehookcount,S(t,e),t},D=function(e,t){C(t)},O=function(){let e=new y,t=new v(e);return e.mainthread=t,d.luaD_rawrunprotected(t,T,null)!==l&&(t=null),t},k=function(e){C(e)},A=function(e){e=e.l_G.mainthread,k(e)};t.exports.lua_State=v,t.exports.CallInfo=_,t.exports.CIST_OAH=1,t.exports.CIST_LUA=2,t.exports.CIST_HOOKED=4,t.exports.CIST_FRESH=8,t.exports.CIST_YPCALL=16,t.exports.CIST_TAIL=32,t.exports.CIST_HOOKYIELD=64,t.exports.CIST_LEQ=128,t.exports.CIST_FIN=256,t.exports.EXTRA_STACK=h,t.exports.lua_close=A,t.exports.lua_newstate=O,t.exports.lua_newthread=E,t.exports.luaE_extendCI=b,t.exports.luaE_freeCI=x,t.exports.luaE_freethread=D})),a0=s(((e,t)=>{var{LUA_OPADD:n,LUA_OPBAND:r,LUA_OPBNOT:i,LUA_OPBOR:a,LUA_OPBXOR:o,LUA_OPDIV:s,LUA_OPIDIV:c,LUA_OPMOD:l,LUA_OPMUL:u,LUA_OPPOW:d,LUA_OPSHL:f,LUA_OPSHR:p,LUA_OPSUB:m,LUA_OPUNM:h,constant_types:{LUA_NUMTAGS:g,LUA_TBOOLEAN:_,LUA_TCCL:v,LUA_TFUNCTION:y,LUA_TLCF:b,LUA_TLCL:x,LUA_TLIGHTUSERDATA:S,LUA_TLNGSTR:C,LUA_TNIL:w,LUA_TNUMBER:T,LUA_TNUMFLT:E,LUA_TNUMINT:D,LUA_TSHRSTR:O,LUA_TSTRING:k,LUA_TTABLE:A,LUA_TTHREAD:j,LUA_TUSERDATA:M},from_userstring:N,luastring_indexOf:ee,luastring_of:P,to_jsstring:te,to_luastring:F}=S1(),{lisdigit:ne,lisprint:re,lisspace:ie,lisxdigit:I}=T1(),L=p0(),R=f0(),ae=i0(),{luaS_bless:z,luaS_new:oe}=E1(),se=e0(),{LUA_COMPAT_FLOATSTRING:ce,ldexp:le,lua_integer2str:ue,lua_number2str:de}=x1(),fe=n0(),{MAX_INT:pe,luai_nummod:me,lua_assert:B}=w1(),he=r0(),ge=g,_e=g+1,V=class{constructor(e,t){this.type=e,this.value=t}ttype(){return this.type&63}ttnov(){return this.type&15}checktag(e){return this.type===e}checktype(e){return this.ttnov()===e}ttisnumber(){return this.checktype(T)}ttisfloat(){return this.checktag(E)}ttisinteger(){return this.checktag(D)}ttisnil(){return this.checktag(w)}ttisboolean(){return this.checktag(_)}ttislightuserdata(){return this.checktag(S)}ttisstring(){return this.checktype(k)}ttisshrstring(){return this.checktag(O)}ttislngstring(){return this.checktag(C)}ttistable(){return this.checktag(A)}ttisfunction(){return this.checktype(y)}ttisclosure(){return(this.type&31)===y}ttisCclosure(){return this.checktag(v)}ttisLclosure(){return this.checktag(x)}ttislcf(){return this.checktag(b)}ttisfulluserdata(){return this.checktag(M)}ttisthread(){return this.checktag(j)}ttisdeadkey(){return this.checktag(_e)}l_isfalse(){return this.ttisnil()||this.ttisboolean()&&this.value===!1}setfltvalue(e){this.type=E,this.value=e}chgfltvalue(e){B(this.type==E),this.value=e}setivalue(e){this.type=D,this.value=e}chgivalue(e){B(this.type==D),this.value=e}setnilvalue(){this.type=w,this.value=null}setfvalue(e){this.type=b,this.value=e}setpvalue(e){this.type=S,this.value=e}setbvalue(e){this.type=_,this.value=e}setsvalue(e){this.type=C,this.value=e}setuvalue(e){this.type=M,this.value=e}setthvalue(e){this.type=j,this.value=e}setclLvalue(e){this.type=x,this.value=e}setclCvalue(e){this.type=v,this.value=e}sethvalue(e){this.type=A,this.value=e}setdeadvalue(){this.type=_e,this.value=null}setfrom(e){this.type=e.type,this.value=e.value}tsvalue(){return B(this.ttisstring()),this.value}svalue(){return this.tsvalue().getstr()}vslen(){return this.tsvalue().tsslen()}jsstring(e,t){return te(this.svalue(),e,t,!0)}},ve=function(e,t){e.stack[e.top++]=new V(t.type,t.value)},ye=function(e,t){e.stack[e.top++]=new V(C,t)},be=function(e,t,n){e.stack[t].setfrom(e.stack[n])},xe=function(e,t,n){e.stack[t].setfrom(n)},Se=function(e,t,n){e.stack[t].setsvalue(n)},Ce=new V(w,null);Object.freeze(Ce),t.exports.luaO_nilobject=Ce;var we=class{constructor(e,t){this.id=e.l_G.id_counter++,this.p=null,this.nupvalues=t,this.upvals=Array(t)}},Te=class{constructor(e,t,n){for(this.id=e.l_G.id_counter++,this.f=t,this.nupvalues=n,this.upvalue=Array(n);n--;)this.upvalue[n]=new V(w,null)}},Ee=class{constructor(e,t){this.id=e.l_G.id_counter++,this.metatable=null,this.uservalue=new V(w,null),this.len=t,this.data=Object.create(null)}},H=class{constructor(){this.varname=null,this.startpc=NaN,this.endpc=NaN}},et=F(`...`),tt=F(`[string "`),U=F(`"]`),nt=function(e,t){let n=e.length,r;if(e[0]===61)n<t?(r=new Uint8Array(n-1)).set(e.subarray(1)):(r=new Uint8Array(t)).set(e.subarray(1,t+1));else if(e[0]===64)n<=t?(r=new Uint8Array(n-1)).set(e.subarray(1)):((r=new Uint8Array(t)).set(et),t-=et.length,r.set(e.subarray(n-t),et.length));else{r=new Uint8Array(t);let i=ee(e,10);r.set(tt);let a=tt.length;t-=tt.length+et.length+U.length,n<t&&i===-1?(r.set(e,a),a+=e.length):(i!==-1&&(n=i),n>t&&(n=t),r.set(e.subarray(0,n),a),a+=n,r.set(et,a),a+=et.length),r.set(U,a),a+=U.length,r=r.subarray(0,a)}return r},rt=function(e){return ne(e)?e-48:(e&223)-55},it=8,at=function(e,t){let n=1;if(B(t<=1114111),t<128)e[7]=t;else{let r=63;do e[it-n++]=128|t&63,t>>=6,r>>=1;while(t>r);e[it-n]=~r<<1|t}return n},ot=30,st=function(e){let t=0,n=0,r=0,i=0,a=0,o,s=!1;for(;ie(e[t]);)t++;if(((o=e[t]===45)||e[t]===43)&&t++,e[t]!==48||e[t+1]!==120&&e[t+1]!==88)return null;for(t+=2;;t++)if(e[t]===46){if(s)break;s=!0}else if(I(e[t]))r===0&&e[t]===48?i++:++r<=ot?n=n*16+rt(e[t]):a++,s&&a--;else break;if(i+r===0)return null;if(a*=4,e[t]===112||e[t]===80){let n=0,r;if(t++,((r=e[t]===45)||e[t]===43)&&t++,!ne(e[t]))return null;for(;ne(e[t]);)n=n*10+e[t++]-48;r&&(n=-n),a+=n}return o&&(n=-n),{n:le(n,a),i:t}},W=function(e){try{e=te(e)}catch{return null}let t=/^[\t\v\f \n\r]*[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]*)(?:[eE][+-]?[0-9]+)?/.exec(e);if(!t)return null;let n=parseFloat(t[0]);return isNaN(n)?null:{n,i:t[0].length}},ct=function(e,t){let n=t===`x`?st(e):W(e);if(n===null)return null;for(;ie(e[n.i]);)n.i++;return n.i===e.length||e[n.i]===0?n:null},lt=[46,120,88,110,78],ut={46:`.`,120:`x`,88:`x`,110:`n`,78:`n`},dt=function(e){let t=e.length,n=0;for(let r=0;r<t;r++){let t=e[r];if(lt.indexOf(t)!==-1){n=t;break}}let r=ut[n];return r===`n`?null:ct(e,r)},ft=Math.floor(pe/10),pt=pe%10,mt=function(e){let t=0,n=0,r=!0,i;for(;ie(e[t]);)t++;if(((i=e[t]===45)||e[t]===43)&&t++,e[t]===48&&(e[t+1]===120||e[t+1]===88))for(t+=2;t<e.length&&I(e[t]);t++)n=n*16+rt(e[t])|0,r=!1;else for(;t<e.length&&ne(e[t]);t++){let a=e[t]-48;if(n>=ft&&(n>ft||a>pt+i))return null;n=n*10+a|0,r=!1}for(;t<e.length&&ie(e[t]);)t++;return r||t!==e.length&&e[t]!==0?null:{n:(i?-n:n)|0,i:t}},ht=function(e,t){let n=mt(e);return n===null?(n=dt(e))===null?0:(t.setfltvalue(n.n),n.i+1):(t.setivalue(n.n),n.i+1)},gt=function(e,t){let n;if(t.ttisinteger())n=F(ue(t.value));else{let e=de(t.value);!ce&&/^[-0123456789]+$/.test(e)&&(e+=`.0`),n=F(e)}t.setsvalue(z(e,n))},_t=function(e,t){R.luaD_inctop(e),Se(e,e.top-1,oe(e,t))},vt=function(e,t,n){let r=0,i=0,a=0,o;for(;(o=ee(t,37,i))!=-1;){switch(_t(e,t.subarray(i,o)),t[o+1]){case 115:{let t=n[a++];if(t===null)t=F(`(null)`,!0);else{t=N(t);let e=ee(t,0);e!==-1&&(t=t.subarray(0,e))}_t(e,t);break}case 99:{let t=n[a++];re(t)?_t(e,P(t)):yt(e,F(`<\\%d>`,!0),t);break}case 100:case 73:R.luaD_inctop(e),e.stack[e.top-1].setivalue(n[a++]),gt(e,e.stack[e.top-1]);break;case 102:R.luaD_inctop(e),e.stack[e.top-1].setfltvalue(n[a++]),gt(e,e.stack[e.top-1]);break;case 112:{let t=n[a++];if(t instanceof ae.lua_State||t instanceof se.Table||t instanceof Ee||t instanceof we||t instanceof Te)_t(e,F(`0x`+t.id.toString(16)));else switch(typeof t){case`undefined`:_t(e,F(`undefined`));break;case`number`:_t(e,F(`Number(`+t+`)`));break;case`string`:_t(e,F(`String(`+JSON.stringify(t)+`)`));break;case`boolean`:_t(e,F(t?`Boolean(true)`:`Boolean(false)`));break;case`object`:if(t===null){_t(e,F(`null`));break}case`function`:{let n=e.l_G.ids.get(t);n||(n=e.l_G.id_counter++,e.l_G.ids.set(t,n)),_t(e,F(`0x`+n.toString(16)));break}default:_t(e,F(`<id NYI>`))}break}case 85:{let t=new Uint8Array(it),r=at(t,n[a++]);_t(e,t.subarray(it-r));break}case 37:_t(e,F(`%`,!0));break;default:L.luaG_runerror(e,F(`invalid option '%%%c' to 'lua_pushfstring'`),t[o+1])}r+=2,i=o+2}return R.luaD_checkstack(e,1),_t(e,t.subarray(i)),r>0&&fe.luaV_concat(e,r+1),e.stack[e.top-1].svalue()},yt=function(e,t,...n){return vt(e,t,n)},bt=function(e){let t=0;if(e<8)return e;for(;e>=128;)e=e+15>>4,t+=4;for(;e>=16;)e=e+1>>1,t++;return t+1<<3|e-8},xt=function(e,t,s,d){switch(t){case n:return s+d|0;case m:return s-d|0;case u:return fe.luaV_imul(s,d);case l:return fe.luaV_mod(e,s,d);case c:return fe.luaV_div(e,s,d);case r:return s&d;case a:return s|d;case o:return s^d;case f:return fe.luaV_shiftl(s,d);case p:return fe.luaV_shiftl(s,-d);case h:return 0-s|0;case i:return-1^s;default:B(0)}},St=function(e,t,r,i){switch(t){case n:return r+i;case m:return r-i;case u:return r*i;case s:return r/i;case d:return r**+i;case c:return Math.floor(r/i);case h:return-r;case l:return me(e,r,i);default:B(0)}},Ct=function(e,t,c,l,u){let m=typeof u==`number`?e.stack[u]:u;switch(t){case r:case a:case o:case f:case p:case i:{let n,r;if((n=fe.tointeger(c))!==!1&&(r=fe.tointeger(l))!==!1){m.setivalue(xt(e,t,n,r));return}break}case s:case d:{let n,r;if((n=fe.tonumber(c))!==!1&&(r=fe.tonumber(l))!==!1){m.setfltvalue(St(e,t,n,r));return}break}default:{let n,r;if(c.ttisinteger()&&l.ttisinteger()){m.setivalue(xt(e,t,c.value,l.value));return}if((n=fe.tonumber(c))!==!1&&(r=fe.tonumber(l))!==!1){m.setfltvalue(St(e,t,n,r));return}}}B(e!==null),he.luaT_trybinTM(e,c,l,u,t-n+he.TMS.TM_ADD)};t.exports.CClosure=Te,t.exports.LClosure=we,t.exports.LUA_TDEADKEY=_e,t.exports.LUA_TPROTO=ge,t.exports.LocVar=H,t.exports.TValue=V,t.exports.Udata=Ee,t.exports.UTF8BUFFSZ=it,t.exports.luaO_arith=Ct,t.exports.luaO_chunkid=nt,t.exports.luaO_hexavalue=rt,t.exports.luaO_int2fb=bt,t.exports.luaO_pushfstring=yt,t.exports.luaO_pushvfstring=vt,t.exports.luaO_str2num=ht,t.exports.luaO_tostring=gt,t.exports.luaO_utf8esc=at,t.exports.numarith=St,t.exports.pushobj2s=ve,t.exports.pushsvalue2s=ye,t.exports.setobjs2s=be,t.exports.setobj2s=xe,t.exports.setsvalue2s=Se})),o0=s(((e,t)=>{var{constant_types:{LUA_TNIL:n}}=S1(),r=a0(),i=class{constructor(e){this.id=e.l_G.id_counter++,this.k=[],this.p=[],this.code=[],this.cache=null,this.lineinfo=[],this.upvalues=[],this.numparams=0,this.is_vararg=!1,this.maxstacksize=0,this.locvars=[],this.linedefined=0,this.lastlinedefined=0,this.source=null}},a=function(e,t){return new r.LClosure(e,t)},o=function(e,t){return e.stack[t]},s=function(e,t){for(let n=t;n<e.top;n++){let t=e.stack[n];e.stack[n]=new r.TValue(t.type,t.value)}},c=function(e,t){for(let e=0;e<t.nupvalues;e++)t.upvals[e]=new r.TValue(n,null)},l=function(e,t,n){for(let r=0;r<e.locvars.length&&e.locvars[r].startpc<=n;r++)if(n<e.locvars[r].endpc&&--t===0)return e.locvars[r].varname.getstr();return null};t.exports.MAXUPVAL=255,t.exports.Proto=i,t.exports.luaF_findupval=o,t.exports.luaF_close=s,t.exports.luaF_getlocalname=l,t.exports.luaF_initupvals=c,t.exports.luaF_newLclosure=a})),s0=s(((e,t)=>{var{lua_assert:n}=w1(),r=class{constructor(){this.buffer=null,this.n=0}},i=function(e){return e.buffer.subarray(0,e.n)},a=function(e,t){e.n-=t},o=function(e){e.n=0},s=function(e,t,n){let r=new Uint8Array(n);t.buffer&&r.set(t.buffer),t.buffer=r},c=class{constructor(e,t,r){this.L=e,n(typeof t==`function`,`ZIO requires a reader`),this.reader=t,this.data=r,this.n=0,this.buffer=null,this.off=0}zgetc(){return this.n-->0?this.buffer[this.off++]:u(this)}},l=-1,u=function(e){let t=e.reader(e.L,e.data);if(t===null)return l;n(t instanceof Uint8Array,`Should only load binary of array of bytes`);let r=t.length;return r===0?l:(e.buffer=t,e.off=0,e.n=r-1,e.buffer[e.off++])},d=function(e,t,n,r){for(;r;){if(e.n===0){if(u(e)===l)return r;e.n++,e.off--}let i=r<=e.n?r:e.n;for(let r=0;r<i;r++)t[n++]=e.buffer[e.off++];e.n-=i,e.n===0&&(e.buffer=null),r-=i}return 0};t.exports.EOZ=l,t.exports.luaZ_buffer=i,t.exports.luaZ_buffremove=a,t.exports.luaZ_fill=u,t.exports.luaZ_read=d,t.exports.luaZ_resetbuffer=o,t.exports.luaZ_resizebuffer=s,t.exports.MBuffer=r,t.exports.ZIO=c})),c0=s(((e,t)=>{var{constant_types:{LUA_TBOOLEAN:n,LUA_TLNGSTR:r},thread_status:{LUA_ERRSYNTAX:i},to_luastring:a}=S1(),{LUA_MINBUFFER:o,MAX_INT:s,lua_assert:c}=w1(),l=p0(),u=f0(),{lisdigit:d,lislalnum:f,lislalpha:p,lisspace:m,lisxdigit:h}=T1(),g=a0(),{luaS_bless:_,luaS_hash:v,luaS_hashlongstr:y,luaS_new:b}=E1(),x=e0(),{EOZ:S,luaZ_buffer:C,luaZ_buffremove:w,luaZ_resetbuffer:T,luaZ_resizebuffer:E}=s0(),D=257,O=a(`_ENV`,!0),k=D,A=279,j=280,M=281,N=282,ee=283,P=284,te=285,F=286,ne=287,re=288,ie=289,I=290,L=291,R=292,ae=293,z={TK_AND:k,TK_BREAK:258,TK_DO:259,TK_ELSE:260,TK_ELSEIF:261,TK_END:262,TK_FALSE:263,TK_FOR:264,TK_FUNCTION:265,TK_GOTO:266,TK_IF:267,TK_IN:268,TK_LOCAL:269,TK_NIL:270,TK_NOT:271,TK_OR:272,TK_REPEAT:273,TK_RETURN:274,TK_THEN:275,TK_TRUE:276,TK_UNTIL:277,TK_WHILE:278,TK_IDIV:A,TK_CONCAT:j,TK_DOTS:M,TK_EQ:N,TK_GE:ee,TK_LE:P,TK_NE:te,TK_SHL:F,TK_SHR:ne,TK_DBCOLON:re,TK_EOS:ie,TK_FLT:I,TK_INT:L,TK_NAME:R,TK_STRING:ae},oe=`and,break,do,else,elseif,end,false,for,function,goto,if,in,local,nil,not,or,repeat,return,then,true,until,while,//,..,...,==,>=,<=,~=,<<,>>,::,<eof>,<number>,<integer>,<name>,<string>`.split(`,`).map((e,t)=>a(e)),se=class{constructor(){this.r=NaN,this.i=NaN,this.ts=null}},ce=class{constructor(){this.token=NaN,this.seminfo=new se}},le=class{constructor(){this.current=NaN,this.linenumber=NaN,this.lastline=NaN,this.t=new ce,this.lookahead=new ce,this.fs=null,this.L=null,this.z=null,this.buff=null,this.h=null,this.dyd=null,this.source=null,this.envn=null}},ue=function(e,t){let n=e.buff;if(n.n+1>n.buffer.length){n.buffer.length>=s/2&&xe(e,a(`lexical element too long`,!0),0);let t=n.buffer.length*2;E(e.L,n,t)}n.buffer[n.n++]=t<0?255+t+1:t},de=function(e,t){if(t<D)return g.luaO_pushfstring(e.L,a(`'%c'`,!0),t);{let n=oe[t-D];return t<ie?g.luaO_pushfstring(e.L,a(`'%s'`,!0),n):n}},fe=function(e){return e.current===10||e.current===13},pe=function(e){e.current=e.z.zgetc()},me=function(e){ue(e,e.current),pe(e)},B=new g.TValue(n,!0),he=function(e,t){let n=e.L,i=b(n,t),a=e.h.strong.get(y(i));if(a)i=a.key.tsvalue();else{let t=new g.TValue(r,i);x.luaH_setfrom(n,e.h,t,B)}return i},ge=function(e){let t=e.current;c(fe(e)),pe(e),fe(e)&&e.current!==t&&pe(e),++e.linenumber>=s&&xe(e,a(`chunk has too many lines`,!0),0)},_e=function(e,t,n,r,i){t.t={token:0,seminfo:new se},t.L=e,t.current=i,t.lookahead={token:ie,seminfo:new se},t.z=n,t.fs=null,t.linenumber=1,t.lastline=1,t.source=r,t.envn=_(e,O),E(e,t.buff,o)},V=function(e,t){return e.current===t&&(pe(e),!0)},ve=function(e,t){return e.current===t[0].charCodeAt(0)||e.current===t[1].charCodeAt(0)?(me(e),!0):!1},ye=function(e,t){let n=`Ee`,r=e.current;for(c(d(e.current)),me(e),r===48&&ve(e,`xX`)&&(n=`Pp`);;)if(ve(e,n)&&ve(e,`-+`),h(e.current))me(e);else if(e.current===46)me(e);else break;let i=new g.TValue;return g.luaO_str2num(C(e.buff),i)===0&&xe(e,a(`malformed number`,!0),I),i.ttisinteger()?(t.i=i.value,L):(c(i.ttisfloat()),t.r=i.value,I)},be=function(e,t){switch(t){case R:case ae:case I:case L:return g.luaO_pushfstring(e.L,a(`'%s'`,!0),C(e.buff));default:return de(e,t)}},xe=function(e,t,n){t=l.luaG_addinfo(e.L,t,e.source,e.linenumber),n&&g.luaO_pushfstring(e.L,a(`%s near %s`),t,be(e,n)),u.luaD_throw(e.L,i)},Se=function(e,t){xe(e,t,e.t.token)},Ce=function(e){let t=0,n=e.current;for(c(n===91||n===93),me(e);e.current===61;)me(e),t++;return e.current===n?t:-t-1},we=function(e,t,n){let r=e.linenumber;me(e),fe(e)&&ge(e);let i=!1;for(;!i;)switch(e.current){case S:xe(e,a(`unfinished long ${t?`string`:`comment`} (starting at line ${r})`),ie);break;case 93:Ce(e)===n&&(me(e),i=!0);break;case 10:case 13:ue(e,10),ge(e),t||T(e.buff);break;default:t?me(e):pe(e)}t&&(t.ts=he(e,e.buff.buffer.subarray(2+n,e.buff.n-(2+n))))},Te=function(e,t,n){t||(e.current!==S&&me(e),xe(e,n,ae))},Ee=function(e){return me(e),Te(e,h(e.current),a(`hexadecimal digit expected`,!0)),g.luaO_hexavalue(e.current)},H=function(e){let t=Ee(e);return t=(t<<4)+Ee(e),w(e.buff,2),t},et=function(e){let t=4;me(e),Te(e,e.current===123,a(`missing '{'`,!0));let n=Ee(e);for(me(e);h(e.current);)t++,n=(n<<4)+g.luaO_hexavalue(e.current),Te(e,n<=1114111,a(`UTF-8 value too large`,!0)),me(e);return Te(e,e.current===125,a(`missing '}'`,!0)),pe(e),w(e.buff,t),n},tt=function(e){let t=new Uint8Array(g.UTF8BUFFSZ),n=g.luaO_utf8esc(t,et(e));for(;n>0;n--)ue(e,t[g.UTF8BUFFSZ-n])},U=function(e){let t=0,n=0;for(;n<3&&d(e.current);n++)t=10*t+e.current-48,me(e);return Te(e,t<=255,a(`decimal escape too large`,!0)),w(e.buff,n),t},nt=function(e,t,n){for(me(e);e.current!==t;)switch(e.current){case S:xe(e,a(`unfinished string`,!0),ie);break;case 10:case 13:xe(e,a(`unfinished string`,!0),ae);break;case 92:{me(e);let t,n;switch(e.current){case 97:n=7,t=`read_save`;break;case 98:n=8,t=`read_save`;break;case 102:n=12,t=`read_save`;break;case 110:n=10,t=`read_save`;break;case 114:n=13,t=`read_save`;break;case 116:n=9,t=`read_save`;break;case 118:n=11,t=`read_save`;break;case 120:n=H(e),t=`read_save`;break;case 117:tt(e),t=`no_save`;break;case 10:case 13:ge(e),n=10,t=`only_save`;break;case 92:case 34:case 39:n=e.current,t=`read_save`;break;case S:t=`no_save`;break;case 122:for(w(e.buff,1),pe(e);m(e.current);)fe(e)?ge(e):pe(e);t=`no_save`;break;default:Te(e,d(e.current),a(`invalid escape sequence`,!0)),n=U(e),t=`only_save`}t===`read_save`&&pe(e),(t===`read_save`||t===`only_save`)&&(w(e.buff,1),ue(e,n));break}default:me(e)}me(e),n.ts=he(e,e.buff.buffer.subarray(1,e.buff.n-1))},rt=Object.create(null);oe.forEach((e,t)=>rt[v(e)]=t);var it=function(e){let t=rt[y(e)];return t!==void 0&&t<=22},at=function(e,t){for(T(e.buff);;)switch(c(typeof e.current==`number`),e.current){case 10:case 13:ge(e);break;case 32:case 12:case 9:case 11:pe(e);break;case 45:if(pe(e),e.current!==45)return 45;if(pe(e),e.current===91){let t=Ce(e);if(T(e.buff),t>=0){we(e,null,t),T(e.buff);break}}for(;!fe(e)&&e.current!==S;)pe(e);break;case 91:{let n=Ce(e);return n>=0?(we(e,t,n),ae):(n!==-1&&xe(e,a(`invalid long string delimiter`,!0),ae),91)}case 61:return pe(e),V(e,61)?N:61;case 60:return pe(e),V(e,61)?P:V(e,60)?F:60;case 62:return pe(e),V(e,61)?ee:V(e,62)?ne:62;case 47:return pe(e),V(e,47)?A:47;case 126:return pe(e),V(e,61)?te:126;case 58:return pe(e),V(e,58)?re:58;case 34:case 39:return nt(e,e.current,t),ae;case 46:return me(e),V(e,46)?V(e,46)?M:j:d(e.current)?ye(e,t):46;case 48:case 49:case 50:case 51:case 52:case 53:case 54:case 55:case 56:case 57:return ye(e,t);case S:return ie;default:if(p(e.current)){do me(e);while(f(e.current));let n=he(e,C(e.buff));t.ts=n;let r=rt[y(n)];return r!==void 0&&r<=22?r+D:R}{let t=e.current;return pe(e),t}}},ot=function(e){e.lastline=e.linenumber,e.lookahead.token===ie?e.t.token=at(e,e.t.seminfo):(e.t.token=e.lookahead.token,e.t.seminfo.i=e.lookahead.seminfo.i,e.t.seminfo.r=e.lookahead.seminfo.r,e.t.seminfo.ts=e.lookahead.seminfo.ts,e.lookahead.token=ie)},st=function(e){return c(e.lookahead.token===ie),e.lookahead.token=at(e,e.lookahead.seminfo),e.lookahead.token};t.exports.FIRST_RESERVED=D,t.exports.LUA_ENV=O,t.exports.LexState=le,t.exports.RESERVED=z,t.exports.isreserved=it,t.exports.luaX_lookahead=st,t.exports.luaX_newstring=he,t.exports.luaX_next=ot,t.exports.luaX_setinput=_e,t.exports.luaX_syntaxerror=Se,t.exports.luaX_token2str=de,t.exports.luaX_tokens=oe})),l0=s(((e,t)=>{var{LUA_MULTRET:n,LUA_OPADD:r,LUA_OPBAND:i,LUA_OPBNOT:a,LUA_OPBOR:o,LUA_OPBXOR:s,LUA_OPDIV:c,LUA_OPIDIV:l,LUA_OPMOD:u,LUA_OPSHL:d,LUA_OPSHR:f,LUA_OPUNM:p,constant_types:{LUA_TBOOLEAN:m,LUA_TLIGHTUSERDATA:h,LUA_TLNGSTR:g,LUA_TNIL:_,LUA_TNUMFLT:v,LUA_TNUMINT:y,LUA_TTABLE:b},to_luastring:x}=S1(),{lua_assert:S}=w1(),C=c0(),w=a0(),T=t0(),E=u0(),D=e0(),O=n0(),k=T.OpCodesI,A=w.TValue,j=255,M=-1,N={OPR_ADD:0,OPR_SUB:1,OPR_MUL:2,OPR_MOD:3,OPR_POW:4,OPR_DIV:5,OPR_IDIV:6,OPR_BAND:7,OPR_BOR:8,OPR_BXOR:9,OPR_SHL:10,OPR_SHR:11,OPR_CONCAT:12,OPR_EQ:13,OPR_LT:14,OPR_LE:15,OPR_NE:16,OPR_GT:17,OPR_GE:18,OPR_AND:19,OPR_OR:20,OPR_NOBINOPR:21},ee={OPR_MINUS:0,OPR_BNOT:1,OPR_NOT:2,OPR_LEN:3,OPR_NOUNOPR:4},P=function(e){return e.t!==e.f},te=function(e,t){let n=E.expkind;if(P(e))return!1;switch(e.k){case n.VKINT:return!t||new A(y,e.u.ival);case n.VKFLT:return!t||new A(v,e.u.nval);default:return!1}},F=function(e,t,n){let r,i=t+n-1;if(e.pc>e.lasttarget&&(r=e.f.code[e.pc-1]).opcode===k.OP_LOADNIL){let e=r.A,n=e+r.B;if(e<=t&&t<=n+1||t<=e&&e<=i+1){e<t&&(t=e),n>i&&(i=n),T.SETARG_A(r,t),T.SETARG_B(r,i-t);return}}ge(e,k.OP_LOADNIL,t,n-1,0)},ne=function(e,t){return e.f.code[t.u.info]},re=function(e,t){let n=e.f.code[t].sBx;return n===M?M:t+1+n},ie=function(e,t,n){let r=e.f.code[t],i=n-(t+1);S(n!==M),Math.abs(i)>T.MAXARG_sBx&&C.luaX_syntaxerror(e.ls,x(`control structure too long`,!0)),T.SETARG_sBx(r,i)},I=function(e,t,n){if(n===M)return t;if(t===M)t=n;else{let r=t,i=re(e,r);for(;i!==M;)r=i,i=re(e,r);ie(e,r,n)}return t},L=function(e){let t=e.jpc;e.jpc=M;let n=V(e,k.OP_JMP,0,M);return n=I(e,n,t)},R=function(e,t){return me(e,L(e),t)},ae=function(e,t,n){ge(e,k.OP_RETURN,t,n+1,0)},z=function(e,t,n,r,i){return ge(e,t,n,r,i),L(e)},oe=function(e){return e.lasttarget=e.pc,e.pc},se=function(e,t){return t>=1&&T.testTMode(e.f.code[t-1].opcode)?t-1:t},ce=function(e,t){return e.f.code[se(e,t)]},le=function(e,t,n){let r=se(e,t),i=e.f.code[r];return i.opcode===k.OP_TESTSET&&(n!==T.NO_REG&&n!==i.B?T.SETARG_A(i,n):e.f.code[r]=T.CREATE_ABC(k.OP_TEST,i.B,0,i.C),!0)},ue=function(e,t){for(;t!==M;t=re(e,t))le(e,t,T.NO_REG)},de=function(e,t,n,r,i){for(;t!==M;){let a=re(e,t);le(e,t,r)?ie(e,t,n):ie(e,t,i),t=a}},fe=function(e){de(e,e.jpc,e.pc,T.NO_REG,e.pc),e.jpc=M},pe=function(e,t){oe(e),e.jpc=I(e,e.jpc,t)},me=function(e,t,n){n===e.pc?pe(e,t):(S(n<e.pc),de(e,t,n,T.NO_REG,n))},B=function(e,t,n){for(n++;t!==M;t=re(e,t)){let r=e.f.code[t];S(r.opcode===k.OP_JMP&&(r.A===0||r.A>=n)),T.SETARG_A(r,n)}},he=function(e,t){let n=e.f;return fe(e),n.code[e.pc]=t,n.lineinfo[e.pc]=e.ls.lastline,e.pc++},ge=function(e,t,n,r,i){return S(T.getOpMode(t)===T.iABC),S(T.getBMode(t)!==T.OpArgN||r===0),S(T.getCMode(t)!==T.OpArgN||i===0),S(n<=T.MAXARG_A&&r<=T.MAXARG_B&&i<=T.MAXARG_C),he(e,T.CREATE_ABC(t,n,r,i))},_e=function(e,t,n,r){return S(T.getOpMode(t)===T.iABx||T.getOpMode(t)===T.iAsBx),S(T.getCMode(t)===T.OpArgN),S(n<=T.MAXARG_A&&r<=T.MAXARG_Bx),he(e,T.CREATE_ABx(t,n,r))},V=function(e,t,n,r){return _e(e,t,n,r+T.MAXARG_sBx)},ve=function(e,t){return S(t<=T.MAXARG_Ax),he(e,T.CREATE_Ax(k.OP_EXTRAARG,t))},ye=function(e,t,n){if(n<=T.MAXARG_Bx)return _e(e,k.OP_LOADK,t,n);{let r=_e(e,k.OP_LOADKX,t,0);return ve(e,n),r}},be=function(e,t){let n=e.freereg+t;n>e.f.maxstacksize&&(n>=j&&C.luaX_syntaxerror(e.ls,x(`function or expression needs too many registers`,!0)),e.f.maxstacksize=n)},xe=function(e,t){be(e,t),e.freereg+=t},Se=function(e,t){!T.ISK(t)&&t>=e.nactvar&&(e.freereg--,S(t===e.freereg))},Ce=function(e,t){t.k===E.expkind.VNONRELOC&&Se(e,t.u.info)},we=function(e,t,n){let r=t.k===E.expkind.VNONRELOC?t.u.info:-1,i=n.k===E.expkind.VNONRELOC?n.u.info:-1;r>i?(Se(e,r),Se(e,i)):(Se(e,i),Se(e,r))},Te=function(e,t,n){let r=e.f,i=D.luaH_get(e.L,e.ls.h,t);if(i.ttisinteger()){let t=i.value;if(t<e.nk&&r.k[t].ttype()===n.ttype()&&r.k[t].value===n.value)return t}let a=e.nk;return D.luaH_setfrom(e.L,e.ls.h,t,new w.TValue(y,a)),r.k[a]=n,e.nk++,a},Ee=function(e,t){let n=new A(g,t);return Te(e,n,n)},H=function(e,t){return Te(e,new A(h,t),new A(y,t))},et=function(e,t){let n=new A(v,t);return Te(e,n,n)},tt=function(e,t){let n=new A(m,t);return Te(e,n,n)},U=function(e){let t=new A(_,null);return Te(e,new A(b,e.ls.h),t)},nt=function(e,t,r){let i=E.expkind;if(t.k===i.VCALL)T.SETARG_C(ne(e,t),r+1);else if(t.k===i.VVARARG){let n=ne(e,t);T.SETARG_B(n,r+1),T.SETARG_A(n,e.freereg),xe(e,1)}else S(r===n)},rt=function(e,t){nt(e,t,n)},it=function(e,t){let n=E.expkind;t.k===n.VCALL?(S(ne(e,t).C===2),t.k=n.VNONRELOC,t.u.info=ne(e,t).A):t.k===n.VVARARG&&(T.SETARG_B(ne(e,t),2),t.k=n.VRELOCABLE)},at=function(e,t){let n=E.expkind;switch(t.k){case n.VLOCAL:t.k=n.VNONRELOC;break;case n.VUPVAL:t.u.info=ge(e,k.OP_GETUPVAL,0,t.u.info,0),t.k=n.VRELOCABLE;break;case n.VINDEXED:{let r;Se(e,t.u.ind.idx),t.u.ind.vt===n.VLOCAL?(Se(e,t.u.ind.t),r=k.OP_GETTABLE):(S(t.u.ind.vt===n.VUPVAL),r=k.OP_GETTABUP),t.u.info=ge(e,r,0,t.u.ind.t,t.u.ind.idx),t.k=n.VRELOCABLE;break}case n.VVARARG:case n.VCALL:it(e,t)}},ot=function(e,t,n,r){return oe(e),ge(e,k.OP_LOADBOOL,t,n,r)},st=function(e,t,n){let r=E.expkind;switch(at(e,t),t.k){case r.VNIL:F(e,n,1);break;case r.VFALSE:case r.VTRUE:ge(e,k.OP_LOADBOOL,n,t.k===r.VTRUE,0);break;case r.VK:ye(e,n,t.u.info);break;case r.VKFLT:ye(e,n,et(e,t.u.nval));break;case r.VKINT:ye(e,n,H(e,t.u.ival));break;case r.VRELOCABLE:{let r=ne(e,t);T.SETARG_A(r,n);break}case r.VNONRELOC:n!==t.u.info&&ge(e,k.OP_MOVE,n,t.u.info,0);break;default:S(t.k===r.VJMP);return}t.u.info=n,t.k=r.VNONRELOC},W=function(e,t){t.k!==E.expkind.VNONRELOC&&(xe(e,1),st(e,t,e.freereg-1))},ct=function(e,t){for(;t!==M;t=re(e,t))if(ce(e,t).opcode!==k.OP_TESTSET)return!0;return!1},lt=function(e,t,n){let r=E.expkind;if(st(e,t,n),t.k===r.VJMP&&(t.t=I(e,t.t,t.u.info)),P(t)){let i,a=M,o=M;if(ct(e,t.t)||ct(e,t.f)){let i=t.k===r.VJMP?M:L(e);a=ot(e,n,0,1),o=ot(e,n,1,0),pe(e,i)}i=oe(e),de(e,t.f,i,n,a),de(e,t.t,i,n,o)}t.f=t.t=M,t.u.info=n,t.k=r.VNONRELOC},ut=function(e,t){at(e,t),Ce(e,t),xe(e,1),lt(e,t,e.freereg-1)},dt=function(e,t){if(at(e,t),t.k===E.expkind.VNONRELOC){if(!P(t))return t.u.info;if(t.u.info>=e.nactvar)return lt(e,t,t.u.info),t.u.info}return ut(e,t),t.u.info},ft=function(e,t){(t.k!==E.expkind.VUPVAL||P(t))&&dt(e,t)},pt=function(e,t){P(t)?dt(e,t):at(e,t)},mt=function(e,t){let n=E.expkind,r=!1;switch(pt(e,t),t.k){case n.VTRUE:t.u.info=tt(e,!0),r=!0;break;case n.VFALSE:t.u.info=tt(e,!1),r=!0;break;case n.VNIL:t.u.info=U(e),r=!0;break;case n.VKINT:t.u.info=H(e,t.u.ival),r=!0;break;case n.VKFLT:t.u.info=et(e,t.u.nval),r=!0;break;case n.VK:r=!0}return r&&(t.k=n.VK,t.u.info<=T.MAXINDEXRK)?T.RKASK(t.u.info):dt(e,t)},ht=function(e,t,n){let r=E.expkind;switch(t.k){case r.VLOCAL:Ce(e,n),lt(e,n,t.u.info);return;case r.VUPVAL:{let r=dt(e,n);ge(e,k.OP_SETUPVAL,r,t.u.info,0);break}case r.VINDEXED:{let i=t.u.ind.vt===r.VLOCAL?k.OP_SETTABLE:k.OP_SETTABUP,a=mt(e,n);ge(e,i,t.u.ind.t,t.u.ind.idx,a)}}Ce(e,n)},gt=function(e,t,n){dt(e,t);let r=t.u.info;Ce(e,t),t.u.info=e.freereg,t.k=E.expkind.VNONRELOC,xe(e,2),ge(e,k.OP_SELF,t.u.info,r,mt(e,n)),Ce(e,n)},_t=function(e,t){let n=ce(e,t.u.info);S(T.testTMode(n.opcode)&&n.opcode!==k.OP_TESTSET&&n.opcode!==k.OP_TEST),T.SETARG_A(n,!n.A)},vt=function(e,t,n){if(t.k===E.expkind.VRELOCABLE){let r=ne(e,t);if(r.opcode===k.OP_NOT)return e.pc--,z(e,k.OP_TEST,r.B,0,!n)}return W(e,t),Ce(e,t),z(e,k.OP_TESTSET,T.NO_REG,t.u.info,n)},yt=function(e,t){let n=E.expkind,r;switch(at(e,t),t.k){case n.VJMP:_t(e,t),r=t.u.info;break;case n.VK:case n.VKFLT:case n.VKINT:case n.VTRUE:r=M;break;default:r=vt(e,t,0)}t.f=I(e,t.f,r),pe(e,t.t),t.t=M},bt=function(e,t){let n=E.expkind,r;switch(at(e,t),t.k){case n.VJMP:r=t.u.info;break;case n.VNIL:case n.VFALSE:r=M;break;default:r=vt(e,t,1)}t.t=I(e,t.t,r),pe(e,t.f),t.f=M},xt=function(e,t){let n=E.expkind;switch(at(e,t),t.k){case n.VNIL:case n.VFALSE:t.k=n.VTRUE;break;case n.VK:case n.VKFLT:case n.VKINT:case n.VTRUE:t.k=n.VFALSE;break;case n.VJMP:_t(e,t);break;case n.VRELOCABLE:case n.VNONRELOC:W(e,t),Ce(e,t),t.u.info=ge(e,k.OP_NOT,0,t.u.info,0),t.k=n.VRELOCABLE}{let e=t.f;t.f=t.t,t.t=e}ue(e,t.f),ue(e,t.t)},St=function(e,t,n){let r=E.expkind;S(!P(t)&&(E.vkisinreg(t.k)||t.k===r.VUPVAL)),t.u.ind.t=t.u.info,t.u.ind.idx=mt(e,n),t.u.ind.vt=t.k===r.VUPVAL?r.VUPVAL:r.VLOCAL,t.k=r.VINDEXED},Ct=function(e,t,n){switch(e){case i:case o:case s:case d:case f:case a:return O.tointeger(t)!==!1&&O.tointeger(n)!==!1;case c:case l:case u:return n.value!==0;default:return 1}},wt=function(e,t,n){let r=E.expkind,i,a;if(!(i=te(t,!0))||!(a=te(n,!0))||!Ct(e,i,a))return 0;let o=new A;if(w.luaO_arith(null,e,i,a,o),o.ttisinteger())t.k=r.VKINT,t.u.ival=o.value;else{let e=o.value;if(isNaN(e)||e===0)return!1;t.k=r.VKFLT,t.u.nval=e}return!0},G=function(e,t,n,r){let i=dt(e,n);Ce(e,n),n.u.info=ge(e,t,0,i,0),n.k=E.expkind.VRELOCABLE,rn(e,r)},Tt=function(e,t,n,r,i){let a=mt(e,r),o=mt(e,n);we(e,n,r),n.u.info=ge(e,t,0,o,a),n.k=E.expkind.VRELOCABLE,rn(e,i)},Et=function(e,t,n,r){let i=E.expkind,a;n.k===i.VK?a=T.RKASK(n.u.info):(S(n.k===i.VNONRELOC),a=n.u.info);let o=mt(e,r);switch(we(e,n,r),t){case N.OPR_NE:n.u.info=z(e,k.OP_EQ,0,a,o);break;case N.OPR_GT:case N.OPR_GE:{let r=t-N.OPR_NE+k.OP_EQ;n.u.info=z(e,r,1,o,a);break}default:{let r=t-N.OPR_EQ+k.OP_EQ;n.u.info=z(e,r,1,a,o)}}n.k=i.VJMP},en=function(e,t,n,r){let i=new E.expdesc;switch(i.k=E.expkind.VKINT,i.u.ival=i.u.nval=i.u.info=0,i.t=M,i.f=M,t){case ee.OPR_MINUS:case ee.OPR_BNOT:if(wt(t+p,n,i))break;case ee.OPR_LEN:G(e,t+k.OP_UNM,n,r);break;case ee.OPR_NOT:xt(e,n)}},tn=function(e,t,n){switch(t){case N.OPR_AND:yt(e,n);break;case N.OPR_OR:bt(e,n);break;case N.OPR_CONCAT:ut(e,n);break;case N.OPR_ADD:case N.OPR_SUB:case N.OPR_MUL:case N.OPR_DIV:case N.OPR_IDIV:case N.OPR_MOD:case N.OPR_POW:case N.OPR_BAND:case N.OPR_BOR:case N.OPR_BXOR:case N.OPR_SHL:case N.OPR_SHR:te(n,!1)||mt(e,n);break;default:mt(e,n)}},nn=function(e,t,n,i,a){let o=E.expkind;switch(t){case N.OPR_AND:S(n.t===M),at(e,i),i.f=I(e,i.f,n.f),n.to(i);break;case N.OPR_OR:S(n.f===M),at(e,i),i.t=I(e,i.t,n.t),n.to(i);break;case N.OPR_CONCAT:{pt(e,i);let t=ne(e,i);i.k===o.VRELOCABLE&&t.opcode===k.OP_CONCAT?(S(n.u.info===t.B-1),Ce(e,n),T.SETARG_B(t,n.u.info),n.k=o.VRELOCABLE,n.u.info=i.u.info):(ut(e,i),Tt(e,k.OP_CONCAT,n,i,a));break}case N.OPR_ADD:case N.OPR_SUB:case N.OPR_MUL:case N.OPR_DIV:case N.OPR_IDIV:case N.OPR_MOD:case N.OPR_POW:case N.OPR_BAND:case N.OPR_BOR:case N.OPR_BXOR:case N.OPR_SHL:case N.OPR_SHR:wt(t+r,n,i)||Tt(e,t+k.OP_ADD,n,i,a);break;case N.OPR_EQ:case N.OPR_LT:case N.OPR_LE:case N.OPR_NE:case N.OPR_GT:case N.OPR_GE:Et(e,t,n,i)}return n},rn=function(e,t){e.f.lineinfo[e.pc-1]=t},an=function(e,t,r,i){let a=(r-1)/T.LFIELDS_PER_FLUSH+1,o=i===n?0:i;S(i!==0&&i<=T.LFIELDS_PER_FLUSH),a<=T.MAXARG_C?ge(e,k.OP_SETLIST,t,o,a):a<=T.MAXARG_Ax?(ge(e,k.OP_SETLIST,t,o,0),ve(e,a)):C.luaX_syntaxerror(e.ls,x(`constructor too long`,!0)),e.freereg=t+1};t.exports.BinOpr=N,t.exports.NO_JUMP=M,t.exports.UnOpr=ee,t.exports.getinstruction=ne,t.exports.luaK_checkstack=be,t.exports.luaK_code=he,t.exports.luaK_codeABC=ge,t.exports.luaK_codeABx=_e,t.exports.luaK_codeAsBx=V,t.exports.luaK_codek=ye,t.exports.luaK_concat=I,t.exports.luaK_dischargevars=at,t.exports.luaK_exp2RK=mt,t.exports.luaK_exp2anyreg=dt,t.exports.luaK_exp2anyregup=ft,t.exports.luaK_exp2nextreg=ut,t.exports.luaK_exp2val=pt,t.exports.luaK_fixline=rn,t.exports.luaK_getlabel=oe,t.exports.luaK_goiffalse=bt,t.exports.luaK_goiftrue=yt,t.exports.luaK_indexed=St,t.exports.luaK_infix=tn,t.exports.luaK_intK=H,t.exports.luaK_jump=L,t.exports.luaK_jumpto=R,t.exports.luaK_nil=F,t.exports.luaK_numberK=et,t.exports.luaK_patchclose=B,t.exports.luaK_patchlist=me,t.exports.luaK_patchtohere=pe,t.exports.luaK_posfix=nn,t.exports.luaK_prefix=en,t.exports.luaK_reserveregs=xe,t.exports.luaK_ret=ae,t.exports.luaK_self=gt,t.exports.luaK_setlist=an,t.exports.luaK_setmultret=rt,t.exports.luaK_setoneret=it,t.exports.luaK_setreturns=nt,t.exports.luaK_storevar=ht,t.exports.luaK_stringK=Ee})),u0=s(((e,t)=>{var{LUA_MULTRET:n,to_luastring:r}=S1(),{BinOpr:{OPR_ADD:i,OPR_AND:a,OPR_BAND:o,OPR_BOR:s,OPR_BXOR:c,OPR_CONCAT:l,OPR_DIV:u,OPR_EQ:d,OPR_GE:f,OPR_GT:p,OPR_IDIV:m,OPR_LE:h,OPR_LT:g,OPR_MOD:_,OPR_MUL:v,OPR_NE:y,OPR_NOBINOPR:b,OPR_OR:x,OPR_POW:S,OPR_SHL:C,OPR_SHR:w,OPR_SUB:T},UnOpr:{OPR_BNOT:E,OPR_LEN:D,OPR_MINUS:O,OPR_NOT:k,OPR_NOUNOPR:A},NO_JUMP:j,getinstruction:M,luaK_checkstack:N,luaK_codeABC:ee,luaK_codeABx:P,luaK_codeAsBx:te,luaK_codek:F,luaK_concat:ne,luaK_dischargevars:re,luaK_exp2RK:ie,luaK_exp2anyreg:I,luaK_exp2anyregup:L,luaK_exp2nextreg:R,luaK_exp2val:ae,luaK_fixline:z,luaK_getlabel:oe,luaK_goiffalse:se,luaK_goiftrue:ce,luaK_indexed:le,luaK_infix:ue,luaK_intK:de,luaK_jump:fe,luaK_jumpto:pe,luaK_nil:me,luaK_patchclose:B,luaK_patchlist:he,luaK_patchtohere:ge,luaK_posfix:_e,luaK_prefix:V,luaK_reserveregs:ve,luaK_ret:ye,luaK_self:be,luaK_setlist:xe,luaK_setmultret:Se,luaK_setoneret:Ce,luaK_setreturns:we,luaK_storevar:Te,luaK_stringK:Ee}=l0(),H=f0(),et=o0(),tt=c0(),{LUAI_MAXCCALLS:U,MAX_INT:nt,lua_assert:rt}=w1(),it=a0(),{OpCodesI:{OP_CALL:at,OP_CLOSURE:ot,OP_FORLOOP:st,OP_FORPREP:W,OP_GETUPVAL:ct,OP_MOVE:lt,OP_NEWTABLE:ut,OP_SETTABLE:dt,OP_TAILCALL:ft,OP_TFORCALL:pt,OP_TFORLOOP:mt,OP_VARARG:ht},LFIELDS_PER_FLUSH:gt,SETARG_B:_t,SETARG_C:vt,SET_OPCODE:yt}=t0(),{luaS_eqlngstr:bt,luaS_new:xt,luaS_newliteral:St}=E1(),Ct=e0(),wt=et.Proto,G=tt.RESERVED,Tt=200,Et=function(e){return e===nn.VCALL||e===nn.VVARARG},en=function(e,t){return bt(e,t)},tn=class{constructor(){this.previous=null,this.firstlabel=NaN,this.firstgoto=NaN,this.nactvar=NaN,this.upval=NaN,this.isloop=NaN}},nn={VVOID:0,VNIL:1,VTRUE:2,VFALSE:3,VK:4,VKFLT:5,VKINT:6,VNONRELOC:7,VLOCAL:8,VUPVAL:9,VINDEXED:10,VJMP:11,VRELOCABLE:12,VCALL:13,VVARARG:14},rn=function(e){return nn.VLOCAL<=e&&e<=nn.VINDEXED},an=function(e){return e===nn.VNONRELOC||e===nn.VLOCAL},on=class{constructor(){this.k=NaN,this.u={ival:NaN,nval:NaN,info:NaN,ind:{idx:NaN,t:NaN,vt:NaN}},this.t=NaN,this.f=NaN}to(e){this.k=e.k,this.u=e.u,this.t=e.t,this.f=e.f}},sn=class{constructor(){this.f=null,this.prev=null,this.ls=null,this.bl=null,this.pc=NaN,this.lasttarget=NaN,this.jpc=NaN,this.nk=NaN,this.np=NaN,this.firstlocal=NaN,this.nlocvars=NaN,this.nactvar=NaN,this.nups=NaN,this.freereg=NaN}},cn=class{constructor(){this.idx=NaN}},ln=class{constructor(){this.name=null,this.pc=NaN,this.line=NaN,this.nactvar=NaN}},un=class{constructor(){this.arr=[],this.n=NaN,this.size=NaN}},dn=class{constructor(){this.actvar={arr:[],n:NaN,size:NaN},this.gt=new un,this.label=new un}},fn=function(e,t){e.t.token=0,tt.luaX_syntaxerror(e,t)},pn=function(e,t){tt.luaX_syntaxerror(e,it.luaO_pushfstring(e.L,r(`%s expected`,!0),tt.luaX_token2str(e,t)))},mn=function(e,t,n){let i=e.ls.L,a=e.f.linedefined,o=a===0?r(`main function`,!0):it.luaO_pushfstring(i,r(`function at line %d`,!0),a),s=it.luaO_pushfstring(i,r(`too many %s (limit is %d) in %s`,!0),n,t,o);tt.luaX_syntaxerror(e.ls,s)},hn=function(e,t,n,r){t>n&&mn(e,n,r)},gn=function(e,t){return e.t.token===t&&(tt.luaX_next(e),!0)},_n=function(e,t){e.t.token!==t&&pn(e,t)},vn=function(e,t){_n(e,t),tt.luaX_next(e)},yn=function(e,t,n){t||tt.luaX_syntaxerror(e,n)},bn=function(e,t,n,i){gn(e,t)||(i===e.linenumber?pn(e,t):tt.luaX_syntaxerror(e,it.luaO_pushfstring(e.L,r(`%s expected (to close %s at line %d)`),tt.luaX_token2str(e,t),tt.luaX_token2str(e,n),i)))},xn=function(e){_n(e,G.TK_NAME);let t=e.t.seminfo.ts;return tt.luaX_next(e),t},Sn=function(e,t,n){e.f=e.t=j,e.k=t,e.u.info=n},Cn=function(e,t,n){Sn(t,nn.VK,Ee(e.fs,n))},wn=function(e,t){Cn(e,t,xn(e))},Tn=function(e,t){let n=e.fs,r=n.f;return r.locvars[n.nlocvars]=new it.LocVar,r.locvars[n.nlocvars].varname=t,n.nlocvars++},En=function(e,t){let n=e.fs,i=e.dyd,a=Tn(e,t);hn(n,i.actvar.n+1-n.firstlocal,Tt,r(`local variables`,!0)),i.actvar.arr[i.actvar.n]=new cn,i.actvar.arr[i.actvar.n].idx=a,i.actvar.n++},er=function(e,t){En(e,tt.luaX_newstring(e,r(t,!0)))},tr=function(e,t){let n=e.ls.dyd.actvar.arr[e.firstlocal+t].idx;return rt(n<e.nlocvars),e.f.locvars[n]},nr=function(e,t){let n=e.fs;for(n.nactvar+=t;t;t--)tr(n,n.nactvar-t).startpc=n.pc},rr=function(e,t){for(e.ls.dyd.actvar.n-=e.nactvar-t;e.nactvar>t;)tr(e,--e.nactvar).endpc=e.pc},ir=function(e,t){let n=e.f.upvalues;for(let r=0;r<e.nups;r++)if(en(n[r].name,t))return r;return-1},ar=function(e,t,n){let i=e.f;return hn(e,e.nups+1,et.MAXUPVAL,r(`upvalues`,!0)),i.upvalues[e.nups]={instack:n.k===nn.VLOCAL,idx:n.u.info,name:t},e.nups++},or=function(e,t){for(let n=e.nactvar-1;n>=0;n--)if(en(t,tr(e,n).varname))return n;return-1},sr=function(e,t){let n=e.bl;for(;n.nactvar>t;)n=n.previous;n.upval=1},cr=function(e,t,n,r){if(e===null)Sn(n,nn.VVOID,0);else{let i=or(e,t);if(i>=0)Sn(n,nn.VLOCAL,i),r||sr(e,i);else{let r=ir(e,t);if(r<0){if(cr(e.prev,t,n,0),n.k===nn.VVOID)return;r=ar(e,t,n)}Sn(n,nn.VUPVAL,r)}}},lr=function(e,t){let n=xn(e),r=e.fs;if(cr(r,n,t,1),t.k===nn.VVOID){let i=new on;cr(r,e.envn,t,1),rt(t.k!==nn.VVOID),Cn(e,i,n),le(r,t,i)}},ur=function(e,t,n,r){let i=e.fs,a=t-n;if(Et(r.k))++a<0&&(a=0),we(i,r,a),a>1&&ve(i,a-1);else if(r.k!==nn.VVOID&&R(i,r),a>0){let e=i.freereg;ve(i,a),me(i,e,a)}n>t&&(e.fs.freereg-=n-t)},dr=function(e){let t=e.L;++t.nCcalls,hn(e.fs,t.nCcalls,U,r(`JS levels`,!0))},fr=function(e){return e.L.nCcalls--},pr=function(e,t,n){let i=e.fs,a=e.dyd.gt,o=a.arr[t];if(rt(en(o.name,n.name)),o.nactvar<n.nactvar){let t=tr(i,o.nactvar).varname;fn(e,it.luaO_pushfstring(e.L,r(`<goto %s> at line %d jumps into the scope of local '%s'`),o.name.getstr(),o.line,t.getstr()))}he(i,o.pc,n.pc);for(let e=t;e<a.n-1;e++)a.arr[e]=a.arr[e+1];a.n--},mr=function(e,t){let n=e.fs.bl,r=e.dyd,i=r.gt.arr[t];for(let a=n.firstlabel;a<r.label.n;a++){let o=r.label.arr[a];if(en(o.name,i.name))return i.nactvar>o.nactvar&&(n.upval||r.label.n>n.firstlabel)&&B(e.fs,i.pc,o.nactvar),pr(e,t,o),!0}return!1},hr=function(e,t,n,r,i){let a=t.n;return t.arr[a]=new ln,t.arr[a].name=n,t.arr[a].line=r,t.arr[a].nactvar=e.fs.nactvar,t.arr[a].pc=i,t.n=a+1,a},gr=function(e,t){let n=e.dyd.gt,r=e.fs.bl.firstgoto;for(;r<n.n;)en(n.arr[r].name,t.name)?pr(e,r,t):r++},_r=function(e,t){let n=t.firstgoto,r=e.ls.dyd.gt;for(;n<r.n;){let i=r.arr[n];i.nactvar>t.nactvar&&(t.upval&&B(e,i.pc,t.nactvar),i.nactvar=t.nactvar),mr(e.ls,n)||n++}},vr=function(e,t,n){t.isloop=n,t.nactvar=e.nactvar,t.firstlabel=e.ls.dyd.label.n,t.firstgoto=e.ls.dyd.gt.n,t.upval=0,t.previous=e.bl,e.bl=t,rt(e.freereg===e.nactvar)},yr=function(e){let t=St(e.L,`break`),n=hr(e,e.dyd.label,t,0,e.fs.pc);gr(e,e.dyd.label.arr[n])},br=function(e,t){let n=tt.isreserved(t.name)?`<%s> at line %d not inside a loop`:`no visible label '%s' for <goto> at line %d`;n=it.luaO_pushfstring(e.L,r(n),t.name.getstr(),t.line),fn(e,n)},xr=function(e){let t=new wt(e.L),n=e.fs,r=n.f;return r.p[n.np++]=t,t},Sr=function(e,t){let n=e.fs.prev;Sn(t,nn.VRELOCABLE,P(n,ot,0,n.np-1)),R(n,t)},Cr=function(e,t,n){t.prev=e.fs,t.ls=e,e.fs=t,t.pc=0,t.lasttarget=0,t.jpc=j,t.freereg=0,t.nk=0,t.np=0,t.nups=0,t.nlocvars=0,t.nactvar=0,t.firstlocal=e.dyd.actvar.n,t.bl=null;let r=t.f;r.source=e.source,r.maxstacksize=2,vr(t,n,!1)},wr=function(e){let t=e.bl,n=e.ls;if(t.previous&&t.upval){let n=fe(e);B(e,n,t.nactvar),ge(e,n)}t.isloop&&yr(n),e.bl=t.previous,rr(e,t.nactvar),rt(t.nactvar===e.nactvar),e.freereg=e.nactvar,n.dyd.label.n=t.firstlabel,t.previous?_r(e,t):t.firstgoto<n.dyd.gt.n&&br(n,n.dyd.gt.arr[t.firstgoto])},Tr=function(e){let t=e.fs;ye(t,0,0),wr(t),rt(t.bl===null),e.fs=t.prev},Er=function(e,t){switch(e.t.token){case G.TK_ELSE:case G.TK_ELSEIF:case G.TK_END:case G.TK_EOS:return!0;case G.TK_UNTIL:return t;default:return!1}},ei=function(e){for(;!Er(e,1);){if(e.t.token===G.TK_RETURN){J(e);return}J(e)}},ti=function(e,t){let n=e.fs,r=new on;L(n,t),tt.luaX_next(e),wn(e,r),le(n,t,r)},ni=function(e,t){tt.luaX_next(e),Si(e,t),ae(e.fs,t),vn(e,93)},ri=class{constructor(){this.v=new on,this.t=new on,this.nh=NaN,this.na=NaN,this.tostore=NaN}},ii=function(e,t){let n=e.fs,i=e.fs.freereg,a=new on,o=new on;e.t.token===G.TK_NAME?(hn(n,t.nh,nt,r(`items in a constructor`,!0)),wn(e,a)):ni(e,a),t.nh++,vn(e,61);let s=ie(n,a);Si(e,o),ee(n,dt,t.t.u.info,s,ie(n,o)),n.freereg=i},ai=function(e,t){t.v.k!==nn.VVOID&&(R(e,t.v),t.v.k=nn.VVOID,t.tostore===gt&&(xe(e,t.t.u.info,t.na,t.tostore),t.tostore=0))},oi=function(e,t){t.tostore!==0&&(Et(t.v.k)?(Se(e,t.v),xe(e,t.t.u.info,t.na,n),t.na--):(t.v.k!==nn.VVOID&&R(e,t.v),xe(e,t.t.u.info,t.na,t.tostore)))},si=function(e,t){Si(e,t.v),hn(e.fs,t.na,nt,r(`items in a constructor`,!0)),t.na++,t.tostore++},ci=function(e,t){switch(e.t.token){case G.TK_NAME:tt.luaX_lookahead(e)===61?ii(e,t):si(e,t);break;case 91:ii(e,t);break;default:si(e,t)}},li=function(e,t){let n=e.fs,r=e.linenumber,i=ee(n,ut,0,0,0),a=new ri;a.na=a.nh=a.tostore=0,a.t=t,Sn(t,nn.VRELOCABLE,i),Sn(a.v,nn.VVOID,0),R(e.fs,t),vn(e,123);do{if(rt(a.v.k===nn.VVOID||a.tostore>0),e.t.token===125)break;ai(n,a),ci(e,a)}while(gn(e,44)||gn(e,59));bn(e,125,123,r),oi(n,a),_t(n.f.code[i],it.luaO_int2fb(a.na)),vt(n.f.code[i],it.luaO_int2fb(a.nh))},ui=function(e){let t=e.fs,n=t.f,i=0;if(n.is_vararg=!1,e.t.token!==41)do switch(e.t.token){case G.TK_NAME:En(e,xn(e)),i++;break;case G.TK_DOTS:tt.luaX_next(e),n.is_vararg=!0;break;default:tt.luaX_syntaxerror(e,r(`<name> or '...' expected`,!0))}while(!n.is_vararg&&gn(e,44));nr(e,i),n.numparams=t.nactvar,ve(t,t.nactvar)},di=function(e,t,n,r){let i=new sn,a=new tn;i.f=xr(e),i.f.linedefined=r,Cr(e,i,a),vn(e,40),n&&(er(e,`self`),nr(e,1)),ui(e),vn(e,41),ei(e),i.f.lastlinedefined=e.linenumber,bn(e,G.TK_END,G.TK_FUNCTION,r),Sr(e,t),Tr(e)},fi=function(e,t){let n=1;for(Si(e,t);gn(e,44);)R(e.fs,t),Si(e,t),n++;return n},pi=function(e,t,i){let a=e.fs,o=new on;switch(e.t.token){case 40:tt.luaX_next(e),e.t.token===41?o.k=nn.VVOID:(fi(e,o),Se(a,o)),bn(e,41,40,i);break;case 123:li(e,o);break;case G.TK_STRING:Cn(e,o,e.t.seminfo.ts),tt.luaX_next(e);break;default:tt.luaX_syntaxerror(e,r(`function arguments expected`,!0))}rt(t.k===nn.VNONRELOC);let s,c=t.u.info;Et(o.k)?s=n:(o.k!==nn.VVOID&&R(a,o),s=a.freereg-(c+1)),Sn(t,nn.VCALL,ee(a,at,c,s+1,2)),z(a,i),a.freereg=c+1},mi=function(e,t){switch(e.t.token){case 40:{let n=e.linenumber;tt.luaX_next(e),Si(e,t),bn(e,41,40,n),re(e.fs,t);return}case G.TK_NAME:lr(e,t);return;default:tt.luaX_syntaxerror(e,r(`unexpected symbol`,!0))}},hi=function(e,t){let n=e.fs,r=e.linenumber;for(mi(e,t);;)switch(e.t.token){case 46:ti(e,t);break;case 91:{let r=new on;L(n,t),ni(e,r),le(n,t,r);break}case 58:{let i=new on;tt.luaX_next(e),wn(e,i),be(n,t,i),pi(e,t,r);break}case 40:case G.TK_STRING:case 123:R(n,t),pi(e,t,r);break;default:return}},gi=function(e,t){switch(e.t.token){case G.TK_FLT:Sn(t,nn.VKFLT,0),t.u.nval=e.t.seminfo.r;break;case G.TK_INT:Sn(t,nn.VKINT,0),t.u.ival=e.t.seminfo.i;break;case G.TK_STRING:Cn(e,t,e.t.seminfo.ts);break;case G.TK_NIL:Sn(t,nn.VNIL,0);break;case G.TK_TRUE:Sn(t,nn.VTRUE,0);break;case G.TK_FALSE:Sn(t,nn.VFALSE,0);break;case G.TK_DOTS:{let n=e.fs;yn(e,n.f.is_vararg,r(`cannot use '...' outside a vararg function`,!0)),Sn(t,nn.VVARARG,ee(n,ht,0,1,0));break}case 123:li(e,t);return;case G.TK_FUNCTION:tt.luaX_next(e),di(e,t,0,e.linenumber);return;default:hi(e,t);return}tt.luaX_next(e)},_i=function(e){switch(e){case G.TK_NOT:return k;case 45:return O;case 126:return E;case 35:return D;default:return A}},vi=function(e){switch(e){case 43:return i;case 45:return T;case 42:return v;case 37:return _;case 94:return S;case 47:return u;case G.TK_IDIV:return m;case 38:return o;case 124:return s;case 126:return c;case G.TK_SHL:return C;case G.TK_SHR:return w;case G.TK_CONCAT:return l;case G.TK_NE:return y;case G.TK_EQ:return d;case 60:return g;case G.TK_LE:return h;case 62:return p;case G.TK_GE:return f;case G.TK_AND:return a;case G.TK_OR:return x;default:return b}},yi=[{left:10,right:10},{left:10,right:10},{left:11,right:11},{left:11,right:11},{left:14,right:13},{left:11,right:11},{left:11,right:11},{left:6,right:6},{left:4,right:4},{left:5,right:5},{left:7,right:7},{left:7,right:7},{left:9,right:8},{left:3,right:3},{left:3,right:3},{left:3,right:3},{left:3,right:3},{left:3,right:3},{left:3,right:3},{left:2,right:2},{left:1,right:1}],bi=12,xi=function(e,t,n){dr(e);let r=_i(e.t.token);if(r!==A){let n=e.linenumber;tt.luaX_next(e),xi(e,t,bi),V(e.fs,r,t,n)}else gi(e,t);let i=vi(e.t.token);for(;i!==b&&yi[i].left>n;){let n=new on,r=e.linenumber;tt.luaX_next(e),ue(e.fs,i,t);let a=xi(e,n,yi[i].right);_e(e.fs,i,t,n,r),i=a}return fr(e),i},Si=function(e,t){xi(e,t,0)},Ci=function(e){let t=e.fs;vr(t,new tn,0),ei(e),wr(t)},wi=class{constructor(){this.prev=null,this.v=new on}},Ti=function(e,t,n){let r=e.fs,i=r.freereg,a=!1;for(;t;t=t.prev)t.v.k===nn.VINDEXED&&(t.v.u.ind.vt===n.k&&t.v.u.ind.t===n.u.info&&(a=!0,t.v.u.ind.vt=nn.VLOCAL,t.v.u.ind.t=i),n.k===nn.VLOCAL&&t.v.u.ind.idx===n.u.info&&(a=!0,t.v.u.ind.idx=i));a&&(ee(r,n.k===nn.VLOCAL?lt:ct,i,n.u.info,0),ve(r,1))},Ei=function(e,t,n){let i=new on;if(yn(e,rn(t.v.k),r(`syntax error`,!0)),gn(e,44)){let i=new wi;i.prev=t,hi(e,i.v),i.v.k!==nn.VINDEXED&&Ti(e,t,i.v),hn(e.fs,n+e.L.nCcalls,U,r(`JS levels`,!0)),Ei(e,i,n+1)}else{vn(e,61);let r=fi(e,i);if(r!==n)ur(e,n,r,i);else{Ce(e.fs,i),Te(e.fs,t.v,i);return}}Sn(i,nn.VNONRELOC,e.fs.freereg-1),Te(e.fs,t.v,i)},ea=function(e){let t=new on;return Si(e,t),t.k===nn.VNIL&&(t.k=nn.VFALSE),ce(e.fs,t),t.f},K=function(e,t){let n=e.linenumber,r;gn(e,G.TK_GOTO)?r=xn(e):(tt.luaX_next(e),r=St(e.L,`break`)),mr(e,hr(e,e.dyd.gt,r,n,t))},ta=function(e,t,n){for(let i=e.bl.firstlabel;i<t.n;i++)if(en(n,t.arr[i].name)){let a=it.luaO_pushfstring(e.ls.L,r(`label '%s' already defined on line %d`,!0),n.getstr(),t.arr[i].line);fn(e.ls,a)}},na=function(e){for(;e.t.token===59||e.t.token===G.TK_DBCOLON;)J(e)},ra=function(e,t,n){let r=e.fs,i=e.dyd.label,a;ta(r,i,t),vn(e,G.TK_DBCOLON),a=hr(e,i,t,n,oe(r)),na(e),Er(e,0)&&(i.arr[a].nactvar=r.bl.nactvar),gr(e,i.arr[a])},ia=function(e,t){let n=e.fs,r=new tn;tt.luaX_next(e);let i=oe(n),a=ea(e);vr(n,r,1),vn(e,G.TK_DO),Ci(e),pe(n,i),bn(e,G.TK_END,G.TK_WHILE,t),wr(n),ge(n,a)},aa=function(e,t){let n=e.fs,r=oe(n),i=new tn,a=new tn;vr(n,i,1),vr(n,a,0),tt.luaX_next(e),ei(e),bn(e,G.TK_UNTIL,G.TK_REPEAT,t);let o=ea(e);a.upval&&B(n,o,a.nactvar),wr(n),he(n,o,r),wr(n)},oa=function(e){let t=new on;return Si(e,t),R(e.fs,t),rt(t.k===nn.VNONRELOC),t.u.info},sa=function(e,t,n,r,i){let a=new tn,o=e.fs,s;nr(e,3),vn(e,G.TK_DO);let c=i?te(o,W,t,j):fe(o);vr(o,a,0),nr(e,r),ve(o,r),Ci(e),wr(o),ge(o,c),i?s=te(o,st,t,j):(ee(o,pt,t,0,r),z(o,n),s=te(o,mt,t+2,j)),he(o,s,c+1),z(o,n)},ca=function(e,t,n){let r=e.fs,i=r.freereg;er(e,`(for index)`),er(e,`(for limit)`),er(e,`(for step)`),En(e,t),vn(e,61),oa(e),vn(e,44),oa(e),gn(e,44)?oa(e):(F(r,r.freereg,de(r,1)),ve(r,1)),sa(e,i,n,1,1)},la=function(e,t){let n=e.fs,r=new on,i=4,a=n.freereg;for(er(e,`(for generator)`),er(e,`(for state)`),er(e,`(for control)`),En(e,t);gn(e,44);)En(e,xn(e)),i++;vn(e,G.TK_IN);let o=e.linenumber;ur(e,3,fi(e,r),r),N(n,3),sa(e,a,o,i-3,0)},ua=function(e,t){let n=e.fs;vr(n,new tn,1),tt.luaX_next(e);let i=xn(e);switch(e.t.token){case 61:ca(e,i,t);break;case 44:case G.TK_IN:la(e,i);break;default:tt.luaX_syntaxerror(e,r(`'=' or 'in' expected`,!0))}bn(e,G.TK_END,G.TK_FOR,t),wr(n)},da=function(e,t){let n=new tn,r=e.fs,i=new on,a;if(tt.luaX_next(e),Si(e,i),vn(e,G.TK_THEN),e.t.token===G.TK_GOTO||e.t.token===G.TK_BREAK){for(se(e.fs,i),vr(r,n,!1),K(e,i.t);gn(e,59););if(Er(e,0))return wr(r),t;a=fe(r)}else ce(e.fs,i),vr(r,n,!1),a=i.f;return ei(e),wr(r),(e.t.token===G.TK_ELSE||e.t.token===G.TK_ELSEIF)&&(t=ne(r,t,fe(r))),ge(r,a),t},fa=function(e,t){let n=e.fs,r=j;for(r=da(e,r);e.t.token===G.TK_ELSEIF;)r=da(e,r);gn(e,G.TK_ELSE)&&Ci(e),bn(e,G.TK_END,G.TK_IF,t),ge(n,r)},pa=function(e){let t=new on,n=e.fs;En(e,xn(e)),nr(e,1),di(e,t,0,e.linenumber),tr(n,t.u.info).startpc=n.pc},ma=function(e){let t=0,n,r=new on;do En(e,xn(e)),t++;while(gn(e,44));gn(e,61)?n=fi(e,r):(r.k=nn.VVOID,n=0),ur(e,t,n,r),nr(e,t)},ha=function(e,t){let n=0;for(lr(e,t);e.t.token===46;)ti(e,t);return e.t.token===58&&(n=1,ti(e,t)),n},q=function(e,t){let n=new on,r=new on;tt.luaX_next(e),di(e,r,ha(e,n),t),Te(e.fs,n,r),z(e.fs,t)},ga=function(e){let t=e.fs,n=new wi;hi(e,n.v),e.t.token===61||e.t.token===44?(n.prev=null,Ei(e,n,1)):(yn(e,n.v.k===nn.VCALL,r(`syntax error`,!0)),vt(M(t,n.v),1))},_a=function(e){let t=e.fs,r=new on,i,a;Er(e,1)||e.t.token===59?i=a=0:(a=fi(e,r),Et(r.k)?(Se(t,r),r.k===nn.VCALL&&a===1&&(yt(M(t,r),ft),rt(M(t,r).A===t.nactvar)),i=t.nactvar,a=n):a===1?i=I(t,r):(R(t,r),i=t.nactvar,rt(a===t.freereg-i))),ye(t,i,a),gn(e,59)},J=function(e){let t=e.linenumber;switch(dr(e),e.t.token){case 59:tt.luaX_next(e);break;case G.TK_IF:fa(e,t);break;case G.TK_WHILE:ia(e,t);break;case G.TK_DO:tt.luaX_next(e),Ci(e),bn(e,G.TK_END,G.TK_DO,t);break;case G.TK_FOR:ua(e,t);break;case G.TK_REPEAT:aa(e,t);break;case G.TK_FUNCTION:q(e,t);break;case G.TK_LOCAL:tt.luaX_next(e),gn(e,G.TK_FUNCTION)?pa(e):ma(e);break;case G.TK_DBCOLON:tt.luaX_next(e),ra(e,xn(e),t);break;case G.TK_RETURN:tt.luaX_next(e),_a(e);break;case G.TK_BREAK:case G.TK_GOTO:K(e,fe(e.fs));break;default:ga(e)}rt(e.fs.f.maxstacksize>=e.fs.freereg&&e.fs.freereg>=e.fs.nactvar),e.fs.freereg=e.fs.nactvar,fr(e)},va=function(e,t){let n=new tn,r=new on;Cr(e,t,n),t.f.is_vararg=!0,Sn(r,nn.VLOCAL,0),ar(t,e.envn,r),tt.luaX_next(e),ei(e),_n(e,G.TK_EOS),Tr(e)},ya=function(e,t,n,r,i,a){let o=new tt.LexState,s=new sn,c=et.luaF_newLclosure(e,1);return H.luaD_inctop(e),e.stack[e.top-1].setclLvalue(c),o.h=Ct.luaH_new(e),H.luaD_inctop(e),e.stack[e.top-1].sethvalue(o.h),s.f=c.p=new wt(e),s.f.source=xt(e,i),o.buff=n,o.dyd=r,r.actvar.n=r.gt.n=r.label.n=0,tt.luaX_setinput(e,o,t,s.f.source,a),va(o,s),rt(!s.prev&&s.nups===1&&!o.fs),rt(r.actvar.n===0&&r.gt.n===0&&r.label.n===0),delete e.stack[--e.top],c};t.exports.Dyndata=dn,t.exports.expkind=nn,t.exports.expdesc=on,t.exports.luaY_parser=ya,t.exports.vkisinreg=an})),d0=s(((e,t)=>{var{LUA_SIGNATURE:n,constant_types:{LUA_TBOOLEAN:r,LUA_TLNGSTR:i,LUA_TNIL:a,LUA_TNUMFLT:o,LUA_TNUMINT:s,LUA_TSHRSTR:c},thread_status:{LUA_ERRSYNTAX:l},is_luastring:u,luastring_eq:d,to_luastring:f}=S1(),p=f0(),m=o0(),h=a0(),{MAXARG_sBx:g,POS_A:_,POS_Ax:v,POS_B:y,POS_Bx:b,POS_C:x,POS_OP:S,SIZE_A:C,SIZE_Ax:w,SIZE_B:T,SIZE_Bx:E,SIZE_C:D,SIZE_OP:O}=t0(),{lua_assert:k}=w1(),{luaS_bless:A}=E1(),{luaZ_read:j,ZIO:M}=s0(),N=[25,147,13,10,26,10],ee=class e{constructor(e,t,r){this.intSize=4,this.size_tSize=4,this.instructionSize=4,this.integerSize=4,this.numberSize=8,k(t instanceof M,`BytecodeParser only operates on a ZIO`),k(u(r)),this.name=r[0]===64||r[0]===61?r.subarray(1):r[0]==n[0]?f(`binary string`,!0):r,this.L=e,this.Z=t,this.arraybuffer=new ArrayBuffer(Math.max(this.intSize,this.size_tSize,this.instructionSize,this.integerSize,this.numberSize)),this.dv=new DataView(this.arraybuffer),this.u8=new Uint8Array(this.arraybuffer)}read(e){let t=new Uint8Array(e);return j(this.Z,t,0,e)!==0&&this.error(`truncated`),t}LoadByte(){return j(this.Z,this.u8,0,1)!==0&&this.error(`truncated`),this.u8[0]}LoadInt(){return j(this.Z,this.u8,0,this.intSize)!==0&&this.error(`truncated`),this.dv.getInt32(0,!0)}LoadNumber(){return j(this.Z,this.u8,0,this.numberSize)!==0&&this.error(`truncated`),this.dv.getFloat64(0,!0)}LoadInteger(){return j(this.Z,this.u8,0,this.integerSize)!==0&&this.error(`truncated`),this.dv.getInt32(0,!0)}LoadSize_t(){return this.LoadInteger()}LoadString(){let e=this.LoadByte();return e===255&&(e=this.LoadSize_t()),e===0?null:A(this.L,this.read(e-1))}static MASK1(e,t){return~(-1<<e)<<t}LoadCode(t){let n=this.LoadInt(),r=e;for(let e=0;e<n;e++){j(this.Z,this.u8,0,this.instructionSize)!==0&&this.error(`truncated`);let n=this.dv.getUint32(0,!0);t.code[e]={code:n,opcode:n>>S&r.MASK1(O,0),A:n>>_&r.MASK1(C,0),B:n>>y&r.MASK1(T,0),C:n>>x&r.MASK1(D,0),Bx:n>>b&r.MASK1(E,0),Ax:n>>v&r.MASK1(w,0),sBx:(n>>b&r.MASK1(E,0))-g}}}LoadConstants(e){let t=this.LoadInt();for(let n=0;n<t;n++){let t=this.LoadByte();switch(t){case a:e.k.push(new h.TValue(a,null));break;case r:e.k.push(new h.TValue(r,this.LoadByte()!==0));break;case o:e.k.push(new h.TValue(o,this.LoadNumber()));break;case s:e.k.push(new h.TValue(s,this.LoadInteger()));break;case c:case i:e.k.push(new h.TValue(i,this.LoadString()));break;default:this.error(`unrecognized constant '${t}'`)}}}LoadProtos(e){let t=this.LoadInt();for(let n=0;n<t;n++)e.p[n]=new m.Proto(this.L),this.LoadFunction(e.p[n],e.source)}LoadUpvalues(e){let t=this.LoadInt();for(let n=0;n<t;n++)e.upvalues[n]={name:null,instack:this.LoadByte(),idx:this.LoadByte()}}LoadDebug(e){let t=this.LoadInt();for(let n=0;n<t;n++)e.lineinfo[n]=this.LoadInt();t=this.LoadInt();for(let n=0;n<t;n++)e.locvars[n]={varname:this.LoadString(),startpc:this.LoadInt(),endpc:this.LoadInt()};t=this.LoadInt();for(let n=0;n<t;n++)e.upvalues[n].name=this.LoadString()}LoadFunction(e,t){e.source=this.LoadString(),e.source===null&&(e.source=t),e.linedefined=this.LoadInt(),e.lastlinedefined=this.LoadInt(),e.numparams=this.LoadByte(),e.is_vararg=this.LoadByte()!==0,e.maxstacksize=this.LoadByte(),this.LoadCode(e),this.LoadConstants(e),this.LoadUpvalues(e),this.LoadProtos(e),this.LoadDebug(e)}checkliteral(e,t){d(this.read(e.length),e)||this.error(t)}checkHeader(){this.checkliteral(n.subarray(1),`not a`),this.LoadByte()!==83&&this.error(`version mismatch in`),this.LoadByte()!==0&&this.error(`format mismatch in`),this.checkliteral(N,`corrupted`),this.intSize=this.LoadByte(),this.size_tSize=this.LoadByte(),this.instructionSize=this.LoadByte(),this.integerSize=this.LoadByte(),this.numberSize=this.LoadByte(),this.checksize(this.intSize,4,`int`),this.checksize(this.size_tSize,4,`size_t`),this.checksize(this.instructionSize,4,`instruction`),this.checksize(this.integerSize,4,`integer`),this.checksize(this.numberSize,8,`number`),this.LoadInteger()!==22136&&this.error(`endianness mismatch in`),this.LoadNumber()!==370.5&&this.error(`float format mismatch in`)}error(e){h.luaO_pushfstring(this.L,f(`%s: %s precompiled chunk`),this.name,f(e)),p.luaD_throw(this.L,l)}checksize(e,t,n){e!==t&&this.error(`${n} size mismatch in`)}},P=function(e,t,n){let r=new ee(e,t,n);r.checkHeader();let i=m.luaF_newLclosure(e,r.LoadByte());return p.luaD_inctop(e),e.stack[e.top-1].setclLvalue(i),i.p=new m.Proto(e),r.LoadFunction(i.p,null),k(i.nupvalues===i.p.upvalues.length),i};t.exports.luaU_undump=P})),f0=s(((e,t)=>{var{LUA_HOOKCALL:n,LUA_HOOKRET:r,LUA_HOOKTAILCALL:i,LUA_MASKCALL:a,LUA_MASKLINE:o,LUA_MASKRET:s,LUA_MINSTACK:c,LUA_MULTRET:l,LUA_SIGNATURE:u,constant_types:{LUA_TCCL:d,LUA_TLCF:f,LUA_TLCL:p,LUA_TNIL:m},thread_status:{LUA_ERRMEM:h,LUA_ERRERR:g,LUA_ERRRUN:_,LUA_ERRSYNTAX:v,LUA_OK:y,LUA_YIELD:b},lua_Debug:x,luastring_indexOf:S,to_luastring:C}=S1(),w=h0(),T=p0(),E=o0(),{api_check:D,lua_assert:O,LUAI_MAXCCALLS:k}=w1(),A=a0(),j=t0(),M=u0(),N=i0(),{luaS_newliteral:ee}=E1(),P=r0(),{LUAI_MAXSTACK:te}=x1(),F=d0(),ne=n0(),{MBuffer:re}=s0(),ie=function(e,t){if(e.top<t)for(;e.top<t;)e.stack[e.top++]=new A.TValue(m,null);else for(;e.top>t;)delete e.stack[--e.top]},I=function(e,t,n){let r=e.top;for(;e.top<n+1;)e.stack[e.top++]=new A.TValue(m,null);switch(t){case h:A.setsvalue2s(e,n,ee(e,`not enough memory`));break;case g:A.setsvalue2s(e,n,ee(e,`error in error handling`));break;default:A.setobjs2s(e,n,r-1)}for(;e.top>n+1;)delete e.stack[--e.top]},L=te+200,R=function(e,t){O(t<=te||t==L),O(e.stack_last==e.stack.length-N.EXTRA_STACK),e.stack.length=t,e.stack_last=t-N.EXTRA_STACK},ae=function(e,t){let n=e.stack.length;if(n>te)_e(e,g);else{let r=e.top+t+N.EXTRA_STACK,i=2*n;i>te&&(i=te),i<r&&(i=r),i>te?(R(e,L),T.luaG_runerror(e,C(`stack overflow`,!0))):R(e,i)}},z=function(e,t){e.stack_last-e.top<=t&&ae(e,t)},oe=function(e){let t=e.top;for(let n=e.ci;n!==null;n=n.previous)t<n.top&&(t=n.top);return O(t<=e.stack_last),t+1},se=function(e){let t=oe(e),n=t+Math.floor(t/8)+2*N.EXTRA_STACK;n>te&&(n=te),e.stack.length>te&&N.luaE_freeCI(e),t<=te-N.EXTRA_STACK&&n<e.stack.length&&R(e,n)},ce=function(e){z(e,1),e.stack[e.top++]=new A.TValue(m,null)},le=function(e,t,r){let i=e.stack[t];switch(i.type){case d:case f:{let o=i.type===d?i.value.f:i.value;z(e,c);let s=N.luaE_extendCI(e);s.funcOff=t,s.nresults=r,s.func=i,s.top=e.top+c,O(s.top<=e.stack_last),s.callstatus=0,e.hookmask&a&&fe(e,n,-1);let l=o(e);if(typeof l!=`number`||l<0||(l|0)!==l)throw Error(`invalid return value from JS function (expected integer)`);return w.api_checknelems(e,l),ue(e,s,e.top-l,l),!0}case p:{let n,o=i.value.p,s=e.top-t-1,c=o.maxstacksize;if(z(e,c),o.is_vararg)n=me(e,o,s);else{for(;s<o.numparams;s++)e.stack[e.top++]=new A.TValue(m,null);n=t+1}let l=N.luaE_extendCI(e);return l.funcOff=t,l.nresults=r,l.func=i,l.l_base=n,l.top=n+c,ie(e,l.top),l.l_code=o.code,l.l_savedpc=0,l.callstatus=N.CIST_LUA,e.hookmask&a&&pe(e,l),!1}default:return z(e,1),B(e,t,i),le(e,t,r)}},ue=function(e,t,n,i){let a=t.nresults;e.hookmask&(s|o)&&(e.hookmask&s&&fe(e,r,-1),e.oldpc=t.previous.l_savedpc);let c=t.funcOff;return e.ci=t.previous,e.ci.next=null,de(e,n,c,i,a)},de=function(e,t,n,r,i){switch(i){case 0:break;case 1:r===0?e.stack[n].setnilvalue():A.setobjs2s(e,n,t);break;case l:for(let i=0;i<r;i++)A.setobjs2s(e,n+i,t+i);for(let t=e.top;t>=n+r;t--)delete e.stack[t];return e.top=n+r,!1;default:{let a;if(i<=r)for(a=0;a<i;a++)A.setobjs2s(e,n+a,t+a);else{for(a=0;a<r;a++)A.setobjs2s(e,n+a,t+a);for(;a<i;a++)n+a>=e.top?e.stack[n+a]=new A.TValue(m,null):e.stack[n+a].setnilvalue()}}}let a=n+i;for(let t=e.top;t>=a;t--)delete e.stack[t];return e.top=a,!0},fe=function(e,t,n){let r=e.hook;if(r&&e.allowhook){let i=e.ci,a=e.top,o=i.top,s=new x;s.event=t,s.currentline=n,s.i_ci=i,z(e,c),i.top=e.top+c,O(i.top<=e.stack_last),e.allowhook=0,i.callstatus|=N.CIST_HOOKED,r(e,s),O(!e.allowhook),e.allowhook=1,i.top=o,ie(e,a),i.callstatus&=~N.CIST_HOOKED}},pe=function(e,t){let r=n;t.l_savedpc++,t.previous.callstatus&N.CIST_LUA&&t.previous.l_code[t.previous.l_savedpc-1].opcode==j.OpCodesI.OP_TAILCALL&&(t.callstatus|=N.CIST_TAIL,r=i),fe(e,r,-1),t.l_savedpc--},me=function(e,t,n){let r=t.numparams,i=e.top-n,a=e.top,o=0;for(;o<r&&o<n;o++)A.pushobj2s(e,e.stack[i+o]),e.stack[i+o].setnilvalue();for(;o<r;o++)e.stack[e.top++]=new A.TValue(m,null);return a},B=function(e,t,n){let r=P.luaT_gettmbyobj(e,n,P.TMS.TM_CALL);r.ttisfunction(r)||T.luaG_typeerror(e,n,C(`call`,!0)),A.pushobj2s(e,e.stack[e.top-1]);for(let n=e.top-2;n>t;n--)A.setobjs2s(e,n,n-1);A.setobj2s(e,t,r)},he=function(e){e.nCcalls===k?T.luaG_runerror(e,C(`JS stack overflow`,!0)):e.nCcalls>=k+(k>>3)&&_e(e,g)},ge=function(e,t,n){++e.nCcalls>=k&&he(e),le(e,t,n)||ne.luaV_execute(e),e.nCcalls--},_e=function(e,t){if(e.errorJmp)throw e.errorJmp.status=t,e.errorJmp;{let n=e.l_G;if(e.status=t,n.mainthread.errorJmp)n.mainthread.stack[n.mainthread.top++]=e.stack[e.top-1],_e(n.mainthread,t);else{let r=n.panic;throw r&&(I(e,t,e.top),e.ci.top<e.top&&(e.ci.top=e.top),r(e)),Error(`Aborted ${t}`)}}},V=function(e,t,n){let r=e.nCcalls,i={status:y,previous:e.errorJmp};e.errorJmp=i;try{t(e,n)}catch(t){if(i.status===y){let n=e.l_G.atnativeerror;if(n)try{if(i.status=y,w.lua_pushcfunction(e,n),w.lua_pushlightuserdata(e,t),tt(e,e.top-2,1),e.errfunc!==0){let t=e.errfunc;A.pushobj2s(e,e.stack[e.top-1]),A.setobjs2s(e,e.top-2,t),tt(e,e.top-2,1)}i.status=_}catch{i.status===y&&(i.status=-1)}else i.status=-1}}return e.errorJmp=i.previous,e.nCcalls=r,i.status},ve=function(e,t){let n=e.ci;O(n.c_k!==null&&e.nny===0),O(n.callstatus&N.CIST_YPCALL||t===b),n.callstatus&N.CIST_YPCALL&&(n.callstatus&=~N.CIST_YPCALL,e.errfunc=n.c_old_errfunc),n.nresults===l&&e.ci.top<e.top&&(e.ci.top=e.top);let r=(0,n.c_k)(e,t,n.c_ctx);w.api_checknelems(e,r),ue(e,n,e.top-r,r)},ye=function(e,t){for(t!==null&&ve(e,t);e.ci!==e.base_ci;)e.ci.callstatus&N.CIST_LUA?(ne.luaV_finishOp(e),ne.luaV_execute(e)):ve(e,b)},be=function(e){for(let t=e.ci;t!==null;t=t.previous)if(t.callstatus&N.CIST_YPCALL)return t;return null},xe=function(e,t){let n=be(e);if(n===null)return 0;let r=n.extra;return E.luaF_close(e,r),I(e,t,r),e.ci=n,e.allowhook=n.callstatus&N.CIST_OAH,e.nny=0,se(e),e.errfunc=n.c_old_errfunc,1},Se=function(e,t,n){let r=ee(e,t);if(n===0)A.pushsvalue2s(e,r),D(e,e.top<=e.ci.top,`stack overflow`);else{for(let t=1;t<n;t++)delete e.stack[--e.top];A.setsvalue2s(e,e.top-1,r)}return _},Ce=function(e,t){let n=e.top-t,r=e.ci;e.status===y?le(e,n-1,l)||ne.luaV_execute(e):(O(e.status===b),e.status=y,r.funcOff=r.extra,r.func=e.stack[r.funcOff],r.callstatus&N.CIST_LUA?ne.luaV_execute(e):(r.c_k!==null&&(t=r.c_k(e,b,r.c_ctx),w.api_checknelems(e,t),n=e.top-t),ue(e,r,n,t)),ye(e,null))},we=function(e,t,n){let r=e.nny;if(e.status===y){if(e.ci!==e.base_ci)return Se(e,`cannot resume non-suspended coroutine`,n)}else if(e.status!==b)return Se(e,`cannot resume dead coroutine`,n);if(e.nCcalls=t?t.nCcalls+1:1,e.nCcalls>=k)return Se(e,`JS stack overflow`,n);e.nny=0,w.api_checknelems(e,e.status===y?n+1:n);let i=V(e,Ce,n);if(i===-1)i=_;else{for(;i>b&&xe(e,i);)i=V(e,ye,i);i>b?(e.status=i,I(e,i,e.top),e.ci.top=e.top):O(i===e.status)}return e.nny=r,e.nCcalls--,O(e.nCcalls===(t?t.nCcalls:0)),i},Te=function(e){return e.nny===0},Ee=function(e,t,n,r){let i=e.ci;return w.api_checknelems(e,t),e.nny>0&&(e===e.l_G.mainthread?T.luaG_runerror(e,C(`attempt to yield from outside a coroutine`,!0)):T.luaG_runerror(e,C(`attempt to yield across a JS-call boundary`,!0))),e.status=b,i.extra=i.funcOff,i.callstatus&N.CIST_LUA?D(e,r===null,`hooks cannot continue after yielding`):(i.c_k=r,r!==null&&(i.c_ctx=n),i.funcOff=e.top-t-1,i.func=e.stack[i.funcOff],_e(e,b)),O(i.callstatus&N.CIST_HOOKED),0},H=function(e,t){Ee(e,t,0,null)},et=function(e,t,n,r,i){let a=e.ci,o=e.allowhook,s=e.nny,c=e.errfunc;e.errfunc=i;let l=V(e,t,n);return l!==y&&(E.luaF_close(e,r),I(e,l,r),e.ci=a,e.allowhook=o,e.nny=s,se(e)),e.errfunc=c,l},tt=function(e,t,n){e.nny++,ge(e,t,n),e.nny--},U=class{constructor(e,t,n){this.z=e,this.buff=new re,this.dyd=new M.Dyndata,this.mode=n,this.name=t}},nt=function(e,t,n){t&&S(t,n[0])===-1&&(A.luaO_pushfstring(e,C(`attempt to load a %s chunk (mode is '%s')`),n,t),_e(e,v))},rt=function(e,t){let n,r=t.z.zgetc();r===u[0]?(nt(e,t.mode,C(`binary`,!0)),n=F.luaU_undump(e,t.z,t.name)):(nt(e,t.mode,C(`text`,!0)),n=M.luaY_parser(e,t.z,t.buff,t.dyd,t.name,r)),O(n.nupvalues===n.p.upvalues.length),E.luaF_initupvals(e,n)},it=function(e,t,n,r){let i=new U(t,n,r);e.nny++;let a=et(e,rt,i,e.top,e.errfunc);return e.nny--,a};t.exports.adjust_top=ie,t.exports.luaD_call=ge,t.exports.luaD_callnoyield=tt,t.exports.luaD_checkstack=z,t.exports.luaD_growstack=ae,t.exports.luaD_hook=fe,t.exports.luaD_inctop=ce,t.exports.luaD_pcall=et,t.exports.luaD_poscall=ue,t.exports.luaD_precall=le,t.exports.luaD_protectedparser=it,t.exports.luaD_rawrunprotected=V,t.exports.luaD_reallocstack=R,t.exports.luaD_throw=_e,t.exports.lua_isyieldable=Te,t.exports.lua_resume=we,t.exports.lua_yield=H,t.exports.lua_yieldk=Ee})),p0=s(((e,t)=>{var{LUA_HOOKCOUNT:n,LUA_HOOKLINE:r,LUA_MASKCOUNT:i,LUA_MASKLINE:a,constant_types:{LUA_TBOOLEAN:o,LUA_TNIL:s,LUA_TTABLE:c},thread_status:{LUA_ERRRUN:l,LUA_YIELD:u},from_userstring:d,luastring_eq:f,luastring_indexOf:p,to_luastring:m}=S1(),{api_check:h,lua_assert:g}=w1(),{LUA_IDSIZE:_}=x1(),v=h0(),y=f0(),b=o0(),x=c0(),S=a0(),C=t0(),w=i0(),T=e0(),E=r0(),D=n0(),O=function(e){return g(e.callstatus&w.CIST_LUA),e.l_savedpc-1},k=function(e){return e.func.value.p.lineinfo.length===0?-1:e.func.value.p.lineinfo[O(e)]},A=function(e){if(e.status===u){let t=e.ci,n=t.funcOff;t.func=e.stack[t.extra],t.funcOff=t.extra,t.extra=n}},j=function(e,t,n,r){(t===null||n===0)&&(n=0,t=null),e.ci.callstatus&w.CIST_LUA&&(e.oldpc=e.ci.l_savedpc),e.hook=t,e.basehookcount=r,e.hookcount=e.basehookcount,e.hookmask=n},M=function(e){return e.hook},N=function(e){return e.hookmask},ee=function(e){return e.basehookcount},P=function(e,t,n){let r,i;if(t<0)return 0;for(r=e.ci;t>0&&r!==e.base_ci;r=r.previous)t--;return t===0&&r!==e.base_ci?(i=1,n.i_ci=r):i=0,i},te=function(e,t){g(t<e.upvalues.length);let n=e.upvalues[t].name;return n===null?m(`?`,!0):n.getstr()},F=function(e,t){let n=e.func.value.p.numparams;return t>=e.l_base-e.funcOff-n?null:{pos:e.funcOff+n+t,name:m(`(*vararg)`,!0)}},ne=function(e,t,n){let r,i=null;if(t.callstatus&w.CIST_LUA){if(n<0)return F(t,-n);r=t.l_base,i=b.luaF_getlocalname(t.func.value.p,n,O(t))}else r=t.funcOff+1;if(i===null){if((t===e.ci?e.top:t.next.funcOff)-r>=n&&n>0)i=m(`(*temporary)`,!0);else return null}return{pos:r+(n-1),name:i}},re=function(e,t,n){let r;if(A(e),t===null)r=e.stack[e.top-1].ttisLclosure()?b.luaF_getlocalname(e.stack[e.top-1].value.p,n,0):null;else{let i=ne(e,t.i_ci,n);i?(r=i.name,S.pushobj2s(e,e.stack[i.pos]),h(e,e.top<=e.ci.top,`stack overflow`)):r=null}return A(e),r},ie=function(e,t,n){let r;A(e);let i=ne(e,t.i_ci,n);return i?(r=i.name,S.setobjs2s(e,i.pos,e.top-1),delete e.stack[--e.top]):r=null,A(e),r},I=function(e,t){if(t===null||t instanceof S.CClosure)e.source=m(`=[JS]`,!0),e.linedefined=-1,e.lastlinedefined=-1,e.what=m(`J`,!0);else{let n=t.p;e.source=n.source?n.source.getstr():m(`=?`,!0),e.linedefined=n.linedefined,e.lastlinedefined=n.lastlinedefined,e.what=e.linedefined===0?m(`main`,!0):m(`Lua`,!0)}e.short_src=S.luaO_chunkid(e.source,_)},L=function(e,t){if(t===null||t instanceof S.CClosure)e.stack[e.top]=new S.TValue(s,null),v.api_incr_top(e);else{let n=t.p.lineinfo,r=T.luaH_new(e);e.stack[e.top]=new S.TValue(c,r),v.api_incr_top(e);let i=new S.TValue(o,!0);for(let e=0;e<n.length;e++)T.luaH_setint(r,n[e],i)}},R=function(e,t){let n={name:null,funcname:null};return t===null?null:t.callstatus&w.CIST_FIN?(n.name=m(`__gc`,!0),n.funcname=m(`metamethod`,!0),n):!(t.callstatus&w.CIST_TAIL)&&t.previous.callstatus&w.CIST_LUA?ue(e,t.previous):null},ae=function(e,t,n,r,i){let a=1;for(;t.length>0;t=t.subarray(1))switch(t[0]){case 83:I(n,r);break;case 108:n.currentline=i&&i.callstatus&w.CIST_LUA?k(i):-1;break;case 117:n.nups=r===null?0:r.nupvalues,r===null||r instanceof S.CClosure?(n.isvararg=!0,n.nparams=0):(n.isvararg=r.p.is_vararg,n.nparams=r.p.numparams);break;case 116:n.istailcall=i?i.callstatus&w.CIST_TAIL:0;break;case 110:{let t=R(e,i);t===null?(n.namewhat=m(``,!0),n.name=null):(n.namewhat=t.funcname,n.name=t.name);break}case 76:case 102:break;default:a=0}return a},z=function(e,t,n){t=d(t);let r,i,a,o;return A(e),t[0]===62?(a=null,o=e.stack[e.top-1],h(e,o.ttisfunction(),`function expected`),t=t.subarray(1),e.top--):(a=n.i_ci,o=a.func,g(a.func.ttisfunction())),i=o.ttisclosure()?o.value:null,r=ae(e,t,n,i,a),p(t,102)>=0&&(S.pushobj2s(e,o),h(e,e.top<=e.ci.top,`stack overflow`)),A(e),p(t,76)>=0&&L(e,i),r},oe=function(e,t,n){let r={name:null,funcname:null};if(C.ISK(n)){let t=e.k[C.INDEXK(n)];if(t.ttisstring())return r.name=t.svalue(),r}else{let r=le(e,t,n);if(r&&r.funcname[0]===99)return r}return r.name=m(`?`,!0),r},se=function(e,t){return e<t?-1:e},ce=function(e,t,n){let r=-1,i=0,a=C.OpCodesI;for(let o=0;o<t;o++){let s=e.code[o],c=s.A;switch(s.opcode){case a.OP_LOADNIL:{let e=s.B;c<=n&&n<=c+e&&(r=se(o,i));break}case a.OP_TFORCALL:n>=c+2&&(r=se(o,i));break;case a.OP_CALL:case a.OP_TAILCALL:n>=c&&(r=se(o,i));break;case a.OP_JMP:{let e=s.sBx,n=o+1+e;o<n&&n<=t&&n>i&&(i=n);break}default:C.testAMode(s.opcode)&&n===c&&(r=se(o,i))}}return r},le=function(e,t,n){let r={name:b.luaF_getlocalname(e,n+1,t),funcname:null};if(r.name)return r.funcname=m(`local`,!0),r;let i=ce(e,t,n),a=C.OpCodesI;if(i!==-1){let t=e.code[i];switch(t.opcode){case a.OP_MOVE:{let n=t.B;if(n<t.A)return le(e,i,n);break}case a.OP_GETTABUP:case a.OP_GETTABLE:{let n=t.C,o=t.B,s=t.opcode===a.OP_GETTABLE?b.luaF_getlocalname(e,o+1,i):te(e,o);return r.name=oe(e,i,n).name,r.funcname=s&&f(s,x.LUA_ENV)?m(`global`,!0):m(`field`,!0),r}case a.OP_GETUPVAL:return r.name=te(e,t.B),r.funcname=m(`upvalue`,!0),r;case a.OP_LOADK:case a.OP_LOADKX:{let n=t.opcode===a.OP_LOADK?t.Bx:e.code[i+1].Ax;if(e.k[n].ttisstring())return r.name=e.k[n].svalue(),r.funcname=m(`constant`,!0),r;break}case a.OP_SELF:return r.name=oe(e,i,t.C).name,r.funcname=m(`method`,!0),r}}return null},ue=function(e,t){let n={name:null,funcname:null},r=0,i=t.func.value.p,a=O(t),o=i.code[a],s=C.OpCodesI;if(t.callstatus&w.CIST_HOOKED)return n.name=m(`?`,!0),n.funcname=m(`hook`,!0),n;switch(o.opcode){case s.OP_CALL:case s.OP_TAILCALL:return le(i,a,o.A);case s.OP_TFORCALL:return n.name=m(`for iterator`,!0),n.funcname=m(`for iterator`,!0),n;case s.OP_SELF:case s.OP_GETTABUP:case s.OP_GETTABLE:r=E.TMS.TM_INDEX;break;case s.OP_SETTABUP:case s.OP_SETTABLE:r=E.TMS.TM_NEWINDEX;break;case s.OP_ADD:r=E.TMS.TM_ADD;break;case s.OP_SUB:r=E.TMS.TM_SUB;break;case s.OP_MUL:r=E.TMS.TM_MUL;break;case s.OP_MOD:r=E.TMS.TM_MOD;break;case s.OP_POW:r=E.TMS.TM_POW;break;case s.OP_DIV:r=E.TMS.TM_DIV;break;case s.OP_IDIV:r=E.TMS.TM_IDIV;break;case s.OP_BAND:r=E.TMS.TM_BAND;break;case s.OP_BOR:r=E.TMS.TM_BOR;break;case s.OP_BXOR:r=E.TMS.TM_BXOR;break;case s.OP_SHL:r=E.TMS.TM_SHL;break;case s.OP_SHR:r=E.TMS.TM_SHR;break;case s.OP_UNM:r=E.TMS.TM_UNM;break;case s.OP_BNOT:r=E.TMS.TM_BNOT;break;case s.OP_LEN:r=E.TMS.TM_LEN;break;case s.OP_CONCAT:r=E.TMS.TM_CONCAT;break;case s.OP_EQ:r=E.TMS.TM_EQ;break;case s.OP_LT:r=E.TMS.TM_LT;break;case s.OP_LE:r=E.TMS.TM_LE;break;default:return null}return n.name=e.l_G.tmname[r].getstr(),n.funcname=m(`metamethod`,!0),n},de=function(e,t,n){for(let r=t.l_base;r<t.top;r++)if(e.stack[r]===n)return r;return!1},fe=function(e,t,n){let r=t.func.value;for(let e=0;e<r.nupvalues;e++)if(r.upvals[e]===n)return{name:te(r.p,e),funcname:m(`upvalue`,!0)};return null},pe=function(e,t){let n=e.ci,r=null;if(n.callstatus&w.CIST_LUA){r=fe(e,n,t);let i=de(e,n,t);!r&&i&&(r=le(n.func.value.p,O(n),i-n.l_base))}return r?S.luaO_pushfstring(e,m(` (%s '%s')`,!0),r.funcname,r.name):m(``,!0)},me=function(e,t,n){let r=E.luaT_objtypename(e,t);V(e,m(`attempt to %s a %s value%s`,!0),n,r,pe(e,t))},B=function(e,t,n){(t.ttisstring()||D.cvt2str(t))&&(t=n),me(e,t,m(`concatenate`,!0))},he=function(e,t,n,r){D.tonumber(t)===!1&&(n=t),me(e,n,r)},ge=function(e,t,n){let r=E.luaT_objtypename(e,t),i=E.luaT_objtypename(e,n);f(r,i)?V(e,m(`attempt to compare two %s values`,!0),r):V(e,m(`attempt to compare %s with %s`,!0),r,i)},_e=function(e,t,n,r){let i;return i=n?S.luaO_chunkid(n.getstr(),_):m(`?`,!0),S.luaO_pushfstring(e,m(`%s:%d: %s`,!0),i,r,t)},V=function(e,t,...n){let r=e.ci,i=S.luaO_pushvfstring(e,t,n);r.callstatus&w.CIST_LUA&&_e(e,i,r.func.value.p.source,k(r)),ve(e)},ve=function(e){if(e.errfunc!==0){let t=e.errfunc;S.pushobj2s(e,e.stack[e.top-1]),S.setobjs2s(e,e.top-2,t),y.luaD_callnoyield(e,e.top-2,1)}y.luaD_throw(e,l)},ye=function(e,t,n){D.tointeger(t)===!1&&(n=t),V(e,m(`number%s has no integer representation`,!0),pe(e,n))},be=function(e){let t=e.ci,o=e.hookmask,s=--e.hookcount===0&&o&i;if(s)e.hookcount=e.basehookcount;else if(!(o&a))return;if(t.callstatus&w.CIST_HOOKYIELD)t.callstatus&=~w.CIST_HOOKYIELD;else{if(s&&y.luaD_hook(e,n,-1),o&a){let n=t.func.value.p,i=t.l_savedpc-1,a=n.lineinfo.length===0?-1:n.lineinfo[i];(i===0||t.l_savedpc<=e.oldpc||a!==(n.lineinfo.length===0?-1:n.lineinfo[e.oldpc-1]))&&y.luaD_hook(e,r,a)}e.oldpc=t.l_savedpc,e.status===u&&(s&&(e.hookcount=1),t.l_savedpc--,t.callstatus|=w.CIST_HOOKYIELD,t.funcOff=e.top-1,t.func=e.stack[t.funcOff],y.luaD_throw(e,u))}};t.exports.luaG_addinfo=_e,t.exports.luaG_concaterror=B,t.exports.luaG_errormsg=ve,t.exports.luaG_opinterror=he,t.exports.luaG_ordererror=ge,t.exports.luaG_runerror=V,t.exports.luaG_tointerror=ye,t.exports.luaG_traceexec=be,t.exports.luaG_typeerror=me,t.exports.lua_gethook=M,t.exports.lua_gethookcount=ee,t.exports.lua_gethookmask=N,t.exports.lua_getinfo=z,t.exports.lua_getlocal=re,t.exports.lua_getstack=P,t.exports.lua_sethook=j,t.exports.lua_setlocal=ie})),m0=s(((e,t)=>{var{LUA_SIGNATURE:n,LUA_VERSION_MAJOR:r,LUA_VERSION_MINOR:i,constant_types:{LUA_TBOOLEAN:a,LUA_TLNGSTR:o,LUA_TNIL:s,LUA_TNUMFLT:c,LUA_TNUMINT:l,LUA_TSHRSTR:u},luastring_of:d}=S1(),f=d(25,147,13,10,26,10),p=22136,m=370.5,h=Number(r)*16+Number(i),g=0,_=class{constructor(){this.L=null,this.writer=null,this.data=null,this.strip=NaN,this.status=NaN}},v=function(e,t,n){n.status===0&&t>0&&(n.status=n.writer(n.L,e,t,n.data))},y=function(e,t){v(d(e),1,t)},b=function(e,t){let n=new ArrayBuffer(4);new DataView(n).setInt32(0,e,!0),v(new Uint8Array(n),4,t)},x=function(e,t){let n=new ArrayBuffer(4);new DataView(n).setInt32(0,e,!0),v(new Uint8Array(n),4,t)},S=function(e,t){let n=new ArrayBuffer(8);new DataView(n).setFloat64(0,e,!0),v(new Uint8Array(n),8,t)},C=function(e,t){if(e===null)y(0,t);else{let n=e.tsslen()+1,r=e.getstr();n<255?y(n,t):(y(255,t),x(n,t)),v(r,n-1,t)}},w=function(e,t){let n=e.code.map(e=>e.code);b(n.length,t);for(let e=0;e<n.length;e++)b(n[e],t)},T=function(e,t){let n=e.k.length;b(n,t);for(let r=0;r<n;r++){let n=e.k[r];switch(y(n.ttype(),t),n.ttype()){case s:break;case a:y(+!!n.value,t);break;case c:S(n.value,t);break;case l:x(n.value,t);break;case u:case o:C(n.tsvalue(),t)}}},E=function(e,t){let n=e.p.length;b(n,t);for(let r=0;r<n;r++)k(e.p[r],e.source,t)},D=function(e,t){let n=e.upvalues.length;b(n,t);for(let r=0;r<n;r++)y(+!!e.upvalues[r].instack,t),y(e.upvalues[r].idx,t)},O=function(e,t){let n=t.strip?0:e.lineinfo.length;b(n,t);for(let r=0;r<n;r++)b(e.lineinfo[r],t);n=t.strip?0:e.locvars.length,b(n,t);for(let r=0;r<n;r++)C(e.locvars[r].varname,t),b(e.locvars[r].startpc,t),b(e.locvars[r].endpc,t);n=t.strip?0:e.upvalues.length,b(n,t);for(let r=0;r<n;r++)C(e.upvalues[r].name,t)},k=function(e,t,n){n.strip||e.source===t?C(null,n):C(e.source,n),b(e.linedefined,n),b(e.lastlinedefined,n),y(e.numparams,n),y(+!!e.is_vararg,n),y(e.maxstacksize,n),w(e,n),T(e,n),D(e,n),E(e,n),O(e,n)},A=function(e){v(n,n.length,e),y(h,e),y(g,e),v(f,f.length,e),y(4,e),y(4,e),y(4,e),y(4,e),y(8,e),x(p,e),S(m,e)},j=function(e,t,n,r,i){let a=new _;return a.L=e,a.writer=n,a.data=r,a.strip=i,a.status=0,A(a),y(t.upvalues.length,a),k(t,null,a),a.status};t.exports.luaU_dump=j})),h0=s(((e,t)=>{var{LUA_MULTRET:n,LUA_OPBNOT:r,LUA_OPEQ:i,LUA_OPLE:a,LUA_OPLT:o,LUA_OPUNM:s,LUA_REGISTRYINDEX:c,LUA_RIDX_GLOBALS:l,LUA_VERSION_NUM:u,constant_types:{LUA_NUMTAGS:d,LUA_TBOOLEAN:f,LUA_TCCL:p,LUA_TFUNCTION:m,LUA_TLCF:h,LUA_TLCL:g,LUA_TLIGHTUSERDATA:_,LUA_TLNGSTR:v,LUA_TNIL:y,LUA_TNONE:b,LUA_TNUMFLT:x,LUA_TNUMINT:S,LUA_TSHRSTR:C,LUA_TTABLE:w,LUA_TTHREAD:T,LUA_TUSERDATA:E},thread_status:{LUA_OK:D},from_userstring:O,to_luastring:k}=S1(),{api_check:A}=w1(),j=p0(),M=f0(),{luaU_dump:N}=m0(),ee=o0(),P=a0(),te=i0(),{luaS_bless:F,luaS_new:ne,luaS_newliteral:re}=E1(),ie=r0(),{LUAI_MAXSTACK:I}=x1(),L=n0(),R=e0(),{ZIO:ae}=s0(),z=P.TValue,oe=P.CClosure,se=function(e){e.top++,A(e,e.top<=e.ci.top,`stack overflow`)},ce=function(e,t){A(e,t<e.top-e.ci.funcOff,`not enough elements in the stack`)},le=function(e){if(!e)throw TypeError(`invalid argument`)},ue=function(e){le(typeof e==`number`&&(e|0)===e)},de=function(e){return e!==P.luaO_nilobject},fe=function(e){return e===null?u:e.l_G.version},pe=function(e,t){let n=e.l_G.panic;return e.l_G.panic=t,n},me=function(e,t){let n=e.l_G.atnativeerror;return e.l_G.atnativeerror=t,n},B=function(e,t){let n=e.ci;if(t>0){let r=n.funcOff+t;return A(e,t<=n.top-(n.funcOff+1),`unacceptable index`),r>=e.top?P.luaO_nilobject:e.stack[r]}return t>c?(A(e,t!==0&&-t<=e.top,`invalid index`),e.stack[e.top+t]):t===c?e.l_G.l_registry:(t=c-t,A(e,t<=ee.MAXUPVAL+1,`upvalue index too large`),n.func.ttislcf()?P.luaO_nilobject:t<=n.func.value.nupvalues?n.func.value.upvalue[t-1]:P.luaO_nilobject)},he=function(e,t){let n=e.ci;if(t>0){let r=n.funcOff+t;return A(e,t<=n.top-(n.funcOff+1),`unacceptable index`),r>=e.top?null:r}if(t>c)return A(e,t!==0&&-t<=e.top,`invalid index`),e.top+t;throw Error(`attempt to use pseudo-index`)},ge=function(e,t){let n,r=e.ci;return A(e,t>=0,`negative 'n'`),e.stack_last-e.top>t?n=!0:e.top+te.EXTRA_STACK>I-t?n=!1:(M.luaD_growstack(e,t),n=!0),n&&r.top<e.top+t&&(r.top=e.top+t),n},_e=function(e,t,n){if(e!==t){ce(e,n),A(e,e.l_G===t.l_G,`moving among independent states`),A(e,t.ci.top-t.top>=n,`stack overflow`),e.top-=n;for(let r=0;r<n;r++)t.stack[t.top]=new P.TValue,P.setobj2s(t,t.top,e.stack[e.top+r]),delete e.stack[e.top+r],t.top++}},V=function(e,t){return t>0||t<=c?t:e.top-e.ci.funcOff+t},ve=function(e){return e.top-(e.ci.funcOff+1)},ye=function(e,t){P.pushobj2s(e,B(e,t)),A(e,e.top<=e.ci.top,`stack overflow`)},be=function(e,t){let n=e.ci.funcOff,r;t>=0?(A(e,t<=e.stack_last-(n+1),`new top too large`),r=n+1+t):(A(e,-(t+1)<=e.top-(n+1),`invalid new top`),r=e.top+t+1),M.adjust_top(e,r)},xe=function(e,t){be(e,-t-1)},Se=function(e,t,n){for(;t<n;t++,n--){let r=e.stack[t],i=new z(r.type,r.value);P.setobjs2s(e,t,n),P.setobj2s(e,n,i)}},Ce=function(e,t,n){let r=e.top-1,i=he(e,t);A(e,de(e.stack[i])&&t>c,`index not in the stack`),A(e,(n>=0?n:-n)<=r-i+1,`invalid 'n'`);let a=n>=0?r-n:i-n-1;Se(e,i,a),Se(e,a+1,e.top-1),Se(e,i,e.top-1)},we=function(e,t,n){let r=B(e,t);B(e,n).setfrom(r)},Te=function(e,t){Ce(e,t,-1),xe(e,1)},Ee=function(e,t){Ce(e,t,1)},H=function(e,t){we(e,-1,t),xe(e,1)},et=function(e){e.stack[e.top]=new z(y,null),se(e)},tt=function(e,t){le(typeof t==`number`),e.stack[e.top]=new z(x,t),se(e)},U=function(e,t){ue(t),e.stack[e.top]=new z(S,t),se(e)},nt=function(e,t,n){ue(n);let r;return n===0?(t=k(``,!0),r=F(e,t)):(t=O(t),A(e,t.length>=n,`invalid length to lua_pushlstring`),r=ne(e,t.subarray(0,n))),P.pushsvalue2s(e,r),A(e,e.top<=e.ci.top,`stack overflow`),r.value},rt=function(e,t){if(t==null)e.stack[e.top]=new z(y,null),e.top++;else{let n=ne(e,O(t));P.pushsvalue2s(e,n),t=n.getstr()}return A(e,e.top<=e.ci.top,`stack overflow`),t},it=function(e,t,n){return t=O(t),P.luaO_pushvfstring(e,t,n)},at=function(e,t,...n){return t=O(t),P.luaO_pushvfstring(e,t,n)},ot=function(e,t){if(t==null)e.stack[e.top]=new z(y,null),e.top++;else{le(typeof t==`string`);let n=re(e,t);P.pushsvalue2s(e,n),t=n.getstr()}return A(e,e.top<=e.ci.top,`stack overflow`),t},st=function(e,t,n){if(le(typeof t==`function`),ue(n),n===0)e.stack[e.top]=new z(h,t);else{ce(e,n),A(e,n<=ee.MAXUPVAL,`upvalue index too large`);let r=new oe(e,t,n);for(let t=0;t<n;t++)r.upvalue[t].setfrom(e.stack[e.top-n+t]);for(let t=1;t<n;t++)delete e.stack[--e.top];n>0&&--e.top,e.stack[e.top].setclCvalue(r)}se(e)},W=st,ct=function(e,t){st(e,t,0)},lt=ct,ut=function(e,t){e.stack[e.top]=new z(f,!!t),se(e)},dt=function(e,t){e.stack[e.top]=new z(_,t),se(e)},ft=function(e){return e.stack[e.top]=new z(T,e),se(e),e.l_G.mainthread===e},pt=function(e){wt(e,c,l)},mt=function(e,t,n){let r=ne(e,O(n));ce(e,1),P.pushsvalue2s(e,r),A(e,e.top<=e.ci.top,`stack overflow`),L.settable(e,t,e.stack[e.top-1],e.stack[e.top-2]),delete e.stack[--e.top],delete e.stack[--e.top]},ht=function(e,t){mt(e,R.luaH_getint(e.l_G.l_registry.value,l),t)},gt=function(e,t){ce(e,1);let n,r=B(e,t);switch(e.stack[e.top-1].ttisnil()?n=null:(A(e,e.stack[e.top-1].ttistable(),`table expected`),n=e.stack[e.top-1].value),r.ttnov()){case E:case w:r.value.metatable=n;break;default:e.l_G.mt[r.ttnov()]=n}return delete e.stack[--e.top],!0},_t=function(e,t){ce(e,2);let n=B(e,t);L.settable(e,n,e.stack[e.top-2],e.stack[e.top-1]),delete e.stack[--e.top],delete e.stack[--e.top]},vt=function(e,t,n){mt(e,B(e,t),n)},yt=function(e,t,n){ue(n),ce(e,1);let r=B(e,t);e.stack[e.top]=new z(S,n),se(e),L.settable(e,r,e.stack[e.top-1],e.stack[e.top-2]),delete e.stack[--e.top],delete e.stack[--e.top]},bt=function(e,t){ce(e,2);let n=B(e,t);A(e,n.ttistable(),`table expected`);let r=e.stack[e.top-2],i=e.stack[e.top-1];R.luaH_setfrom(e,n.value,r,i),R.invalidateTMcache(n.value),delete e.stack[--e.top],delete e.stack[--e.top]},xt=function(e,t,n){ue(n),ce(e,1);let r=B(e,t);A(e,r.ttistable(),`table expected`),R.luaH_setint(r.value,n,e.stack[e.top-1]),delete e.stack[--e.top]},St=function(e,t,n){ce(e,1);let r=B(e,t);A(e,r.ttistable(),`table expected`);let i=new z(_,n),a=e.stack[e.top-1];R.luaH_setfrom(e,r.value,i,a),delete e.stack[--e.top]},Ct=function(e,t,n){let r=ne(e,O(n));return P.pushsvalue2s(e,r),A(e,e.top<=e.ci.top,`stack overflow`),L.luaV_gettable(e,t,e.stack[e.top-1],e.top-1),e.stack[e.top-1].ttnov()},wt=function(e,t,n){let r=B(e,t);return ue(n),A(e,r.ttistable(),`table expected`),P.pushobj2s(e,R.luaH_getint(r.value,n)),A(e,e.top<=e.ci.top,`stack overflow`),e.stack[e.top-1].ttnov()},G=function(e,t,n){let r=B(e,t);A(e,r.ttistable(),`table expected`);let i=new z(_,n);return P.pushobj2s(e,R.luaH_get(e,r.value,i)),A(e,e.top<=e.ci.top,`stack overflow`),e.stack[e.top-1].ttnov()},Tt=function(e,t){let n=B(e,t);return A(e,n.ttistable(n),`table expected`),P.setobj2s(e,e.top-1,R.luaH_get(e,n.value,e.stack[e.top-1])),e.stack[e.top-1].ttnov()},Et=function(e,t,n){let r=new P.TValue(w,R.luaH_new(e));e.stack[e.top]=r,se(e)},en=function(e,t){return new P.Udata(e,t)},tn=function(e,t){let n=en(e,t);return e.stack[e.top]=new P.TValue(E,n),se(e),n.data},nn=function(e,t,n){switch(ue(n),t.ttype()){case p:{let e=t.value;return 1<=n&&n<=e.nupvalues?{name:k(``,!0),val:e.upvalue[n-1]}:null}case g:{let e=t.value,r=e.p;if(!(1<=n&&n<=r.upvalues.length))return null;let i=r.upvalues[n-1].name;return{name:i?i.getstr():k(`(*no name)`,!0),val:e.upvals[n-1]}}default:return null}},rn=function(e,t,n){let r=nn(e,B(e,t),n);if(r){let t=r.name,n=r.val;return P.pushobj2s(e,n),A(e,e.top<=e.ci.top,`stack overflow`),t}return null},an=function(e,t,n){let r=B(e,t);ce(e,1);let i=nn(e,r,n);if(i){let t=i.name;return i.val.setfrom(e.stack[e.top-1]),delete e.stack[--e.top],t}return null},on=function(e){Et(e,0,0)},sn=function(e,t,n){ct(e,n),ht(e,t)},cn=function(e,t){let n=B(e,t),r,i=!1;switch(n.ttnov()){case w:case E:r=n.value.metatable;break;default:r=e.l_G.mt[n.ttnov()]}return r!=null&&(e.stack[e.top]=new z(w,r),se(e),i=!0),i},ln=function(e,t){let n=B(e,t);A(e,n.ttisfulluserdata(),`full userdata expected`);let r=n.value.uservalue;return e.stack[e.top]=new z(r.type,r.value),se(e),e.stack[e.top-1].ttnov()},un=function(e,t){let n=B(e,t);return L.luaV_gettable(e,n,e.stack[e.top-1],e.top-1),e.stack[e.top-1].ttnov()},dn=function(e,t,n){return Ct(e,B(e,t),n)},fn=function(e,t,n){let r=B(e,t);return ue(n),e.stack[e.top]=new z(S,n),se(e),L.luaV_gettable(e,r,e.stack[e.top-1],e.top-1),e.stack[e.top-1].ttnov()},pn=function(e,t){return Ct(e,R.luaH_getint(e.l_G.l_registry.value,l),t)},mn=function(e,t){return!B(e,t).l_isfalse()},hn=function(e,t){let n=B(e,t);if(!n.ttisstring()){if(!L.cvt2str(n))return null;P.luaO_tostring(e,n)}return n.svalue()},gn=hn,_n=function(e,t){let n=B(e,t);if(!n.ttisstring()){if(!L.cvt2str(n))return null;P.luaO_tostring(e,n)}return n.jsstring()},vn=function(e,t){let n=hn(e,t);return new DataView(n.buffer,n.byteOffset,n.byteLength)},yn=function(e,t){let n=B(e,t);switch(n.ttype()){case C:case v:return n.vslen();case E:return n.value.len;case w:return R.luaH_getn(n.value);default:return 0}},bn=function(e,t){let n=B(e,t);return n.ttislcf()||n.ttisCclosure()?n.value:null},xn=function(e,t){let n=Sn(e,t);return n===!1?0:n},Sn=function(e,t){return L.tointeger(B(e,t))},Cn=function(e,t){let n=wn(e,t);return n===!1?0:n},wn=function(e,t){return L.tonumber(B(e,t))},Tn=function(e,t){let n=B(e,t);switch(n.ttnov()){case E:return n.value.data;case _:return n.value;default:return null}},En=function(e,t){let n=B(e,t);return n.ttisthread()?n.value:null},er=function(e,t){let n=B(e,t);switch(n.ttype()){case w:case g:case p:case h:case T:case E:case _:return n.value;default:return null}},tr=new WeakMap,nr=function(e,t){let n=tr.get(e);return n?t===null||t.l_G===n:!1},rr=function(e,t,n){let r=function(r){A(r,r instanceof te.lua_State&&e===r.l_G,`must be from same global state`),r.stack[r.top]=new z(t,n),se(r)};return tr.set(r,e),r},ir=function(e,t){let n=B(e,t);return rr(e.l_G,n.type,n.value)},ar=function(e,t,n,r){let s=B(e,t),c=B(e,n),l=0;if(de(s)&&de(c))switch(r){case i:l=L.luaV_equalobj(e,s,c);break;case o:l=L.luaV_lessthan(e,s,c);break;case a:l=L.luaV_lessequal(e,s,c);break;default:A(e,!1,`invalid option`)}return l},or=function(e,t){let n=new z,r=P.luaO_str2num(t,n);return r!==0&&(e.stack[e.top]=n,se(e)),r},sr=function(e,t){M.luaD_callnoyield(e,t.funcOff,t.nresults)},cr=function(e,t){let n=B(e,t);return de(n)?n.ttnov():b},lr=function(e,t){return A(e,b<=t&&t<d,`invalid tag`),ie.ttypename(t)},ur=function(e,t){let n=B(e,t);return n.ttislcf(n)||n.ttisCclosure()},dr=function(e,t){return cr(e,t)===y},fr=function(e,t){return cr(e,t)===f},pr=function(e,t){return cr(e,t)===b},mr=function(e,t){return cr(e,t)<=0},hr=function(e,t){return B(e,t).ttistable()},gr=function(e,t){return B(e,t).ttisinteger()},_r=function(e,t){return L.tonumber(B(e,t))!==!1},vr=function(e,t){let n=B(e,t);return n.ttisstring()||L.cvt2str(n)},yr=function(e,t){let n=B(e,t);return n.ttisfulluserdata(n)||n.ttislightuserdata()},br=function(e,t){return cr(e,t)===T},xr=function(e,t){return cr(e,t)===m},Sr=function(e,t){return cr(e,t)===_},Cr=function(e,t,n){let r=B(e,t),i=B(e,n);return de(r)&&de(i)?L.luaV_equalobj(null,r,i):0},wr=function(e,t){t!==s&&t!==r?ce(e,2):(ce(e,1),P.pushobj2s(e,e.stack[e.top-1]),A(e,e.top<=e.ci.top,`stack overflow`)),P.luaO_arith(e,t,e.stack[e.top-2],e.stack[e.top-1],e.stack[e.top-2]),delete e.stack[--e.top]},Tr=k(`?`),Er=function(e,t,n,r,i){r=r?O(r):Tr,i!==null&&(i=O(i));let a=new ae(e,t,n),o=M.luaD_protectedparser(e,a,r,i);if(o===D){let t=e.stack[e.top-1].value;if(t.nupvalues>=1){let n=R.luaH_getint(e.l_G.l_registry.value,l);t.upvals[0].setfrom(n)}}return o},ei=function(e,t,n,r){ce(e,1);let i=e.stack[e.top-1];return i.ttisLclosure()?N(e,i.value.p,t,n,r):1},ti=function(e){return e.status},ni=function(e,t){ce(e,1);let n=B(e,t);A(e,n.ttisfulluserdata(),`full userdata expected`),n.value.uservalue.setfrom(e.stack[e.top-1]),delete e.stack[--e.top]},ri=function(e,t,r){A(e,r===n||e.ci.top-e.top>=r-t,`results from function overflow current stack size`)},ii=function(e,t,r,i,a){A(e,a===null||!(e.ci.callstatus&te.CIST_LUA),`cannot use continuations inside hooks`),ce(e,t+1),A(e,e.status===D,`cannot do calls on non-normal thread`),ri(e,t,r);let o=e.top-(t+1);a!==null&&e.nny===0?(e.ci.c_k=a,e.ci.c_ctx=i,M.luaD_call(e,o,r)):M.luaD_callnoyield(e,o,r),r===n&&e.ci.top<e.top&&(e.ci.top=e.top)},ai=function(e,t,n){ii(e,t,n,0,null)},oi=function(e,t,r,i,a,o){A(e,o===null||!(e.ci.callstatus&te.CIST_LUA),`cannot use continuations inside hooks`),ce(e,t+1),A(e,e.status===D,`cannot do calls on non-normal thread`),ri(e,t,r);let s,c;c=i===0?0:he(e,i);let l=e.top-(t+1);if(o===null||e.nny>0){let t={funcOff:l,nresults:r};s=M.luaD_pcall(e,sr,t,l,c)}else{let t=e.ci;t.c_k=o,t.c_ctx=a,t.extra=l,t.c_old_errfunc=e.errfunc,e.errfunc=c,t.callstatus&=~te.CIST_OAH|e.allowhook,t.callstatus|=te.CIST_YPCALL,M.luaD_call(e,l,r),t.callstatus&=~te.CIST_YPCALL,e.errfunc=t.c_old_errfunc,s=D}return r===n&&e.ci.top<e.top&&(e.ci.top=e.top),s},si=function(e,t,n,r){return oi(e,t,n,r,0,null)},ci=function(e){ce(e,1),j.luaG_errormsg(e)},li=function(e,t){let n=B(e,t);return A(e,n.ttistable(),`table expected`),e.stack[e.top]=new z,R.luaH_next(e,n.value,e.top-1)?(se(e),1):(delete e.stack[e.top],delete e.stack[--e.top],0)},ui=function(e,t){ce(e,t),t>=2?L.luaV_concat(e,t):t===0&&(P.pushsvalue2s(e,F(e,k(``,!0))),A(e,e.top<=e.ci.top,`stack overflow`))},di=function(e,t){let n=B(e,t),r=new z;L.luaV_objlen(e,r,n),e.stack[e.top]=r,se(e)},fi=function(e,t,n){let r=B(e,t);A(e,r.ttisLclosure(),`Lua function expected`);let i=r.value;return ue(n),A(e,1<=n&&n<=i.p.upvalues.length,`invalid upvalue index`),{f:i,i:n-1}},pi=function(e,t,n){let r=B(e,t);switch(r.ttype()){case g:{let r=fi(e,t,n);return r.f.upvals[r.i]}case p:{let t=r.value;return A(e,(n|0)===n&&n>0&&n<=t.nupvalues,`invalid upvalue index`),t.upvalue[n-1]}default:return A(e,!1,`closure expected`),null}},mi=function(e,t,n,r,i){let a=fi(e,t,n),o=fi(e,r,i),s=o.f.upvals[o.i];a.f.upvals[a.i]=s},hi=function(){},gi=function(){return console.warn(`lua_getallocf is not available`),0},_i=function(){return console.warn(`lua_setallocf is not available`),0},vi=function(){return console.warn(`lua_getextraspace is not available`),0};t.exports.api_incr_top=se,t.exports.api_checknelems=ce,t.exports.lua_absindex=V,t.exports.lua_arith=wr,t.exports.lua_atpanic=pe,t.exports.lua_atnativeerror=me,t.exports.lua_call=ai,t.exports.lua_callk=ii,t.exports.lua_checkstack=ge,t.exports.lua_compare=ar,t.exports.lua_concat=ui,t.exports.lua_copy=we,t.exports.lua_createtable=Et,t.exports.lua_dump=ei,t.exports.lua_error=ci,t.exports.lua_gc=hi,t.exports.lua_getallocf=gi,t.exports.lua_getextraspace=vi,t.exports.lua_getfield=dn,t.exports.lua_getglobal=pn,t.exports.lua_geti=fn,t.exports.lua_getmetatable=cn,t.exports.lua_gettable=un,t.exports.lua_gettop=ve,t.exports.lua_getupvalue=rn,t.exports.lua_getuservalue=ln,t.exports.lua_insert=Ee,t.exports.lua_isboolean=fr,t.exports.lua_iscfunction=ur,t.exports.lua_isfunction=xr,t.exports.lua_isinteger=gr,t.exports.lua_islightuserdata=Sr,t.exports.lua_isnil=dr,t.exports.lua_isnone=pr,t.exports.lua_isnoneornil=mr,t.exports.lua_isnumber=_r,t.exports.lua_isproxy=nr,t.exports.lua_isstring=vr,t.exports.lua_istable=hr,t.exports.lua_isthread=br,t.exports.lua_isuserdata=yr,t.exports.lua_len=di,t.exports.lua_load=Er,t.exports.lua_newtable=on,t.exports.lua_newuserdata=tn,t.exports.lua_next=li,t.exports.lua_pcall=si,t.exports.lua_pcallk=oi,t.exports.lua_pop=xe,t.exports.lua_pushboolean=ut,t.exports.lua_pushcclosure=st,t.exports.lua_pushcfunction=ct,t.exports.lua_pushfstring=at,t.exports.lua_pushglobaltable=pt,t.exports.lua_pushinteger=U,t.exports.lua_pushjsclosure=W,t.exports.lua_pushjsfunction=lt,t.exports.lua_pushlightuserdata=dt,t.exports.lua_pushliteral=ot,t.exports.lua_pushlstring=nt,t.exports.lua_pushnil=et,t.exports.lua_pushnumber=tt,t.exports.lua_pushstring=rt,t.exports.lua_pushthread=ft,t.exports.lua_pushvalue=ye,t.exports.lua_pushvfstring=it,t.exports.lua_rawequal=Cr,t.exports.lua_rawget=Tt,t.exports.lua_rawgeti=wt,t.exports.lua_rawgetp=G,t.exports.lua_rawlen=yn,t.exports.lua_rawset=bt,t.exports.lua_rawseti=xt,t.exports.lua_rawsetp=St,t.exports.lua_register=sn,t.exports.lua_remove=Te,t.exports.lua_replace=H,t.exports.lua_rotate=Ce,t.exports.lua_setallocf=_i,t.exports.lua_setfield=vt,t.exports.lua_setglobal=ht,t.exports.lua_seti=yt,t.exports.lua_setmetatable=gt,t.exports.lua_settable=_t,t.exports.lua_settop=be,t.exports.lua_setupvalue=an,t.exports.lua_setuservalue=ni,t.exports.lua_status=ti,t.exports.lua_stringtonumber=or,t.exports.lua_toboolean=mn,t.exports.lua_tocfunction=bn,t.exports.lua_todataview=vn,t.exports.lua_tointeger=xn,t.exports.lua_tointegerx=Sn,t.exports.lua_tojsstring=_n,t.exports.lua_tolstring=hn,t.exports.lua_tonumber=Cn,t.exports.lua_tonumberx=wn,t.exports.lua_topointer=er,t.exports.lua_toproxy=ir,t.exports.lua_tostring=gn,t.exports.lua_tothread=En,t.exports.lua_touserdata=Tn,t.exports.lua_type=cr,t.exports.lua_typename=lr,t.exports.lua_upvalueid=pi,t.exports.lua_upvaluejoin=mi,t.exports.lua_version=fe,t.exports.lua_xmove=_e})),g0=s(((e,t)=>{var n=S1(),r=h0(),i=p0(),a=f0(),o=i0();t.exports.LUA_AUTHORS=n.LUA_AUTHORS,t.exports.LUA_COPYRIGHT=n.LUA_COPYRIGHT,t.exports.LUA_ERRERR=n.thread_status.LUA_ERRERR,t.exports.LUA_ERRGCMM=n.thread_status.LUA_ERRGCMM,t.exports.LUA_ERRMEM=n.thread_status.LUA_ERRMEM,t.exports.LUA_ERRRUN=n.thread_status.LUA_ERRRUN,t.exports.LUA_ERRSYNTAX=n.thread_status.LUA_ERRSYNTAX,t.exports.LUA_HOOKCALL=n.LUA_HOOKCALL,t.exports.LUA_HOOKCOUNT=n.LUA_HOOKCOUNT,t.exports.LUA_HOOKLINE=n.LUA_HOOKLINE,t.exports.LUA_HOOKRET=n.LUA_HOOKRET,t.exports.LUA_HOOKTAILCALL=n.LUA_HOOKTAILCALL,t.exports.LUA_MASKCALL=n.LUA_MASKCALL,t.exports.LUA_MASKCOUNT=n.LUA_MASKCOUNT,t.exports.LUA_MASKLINE=n.LUA_MASKLINE,t.exports.LUA_MASKRET=n.LUA_MASKRET,t.exports.LUA_MINSTACK=n.LUA_MINSTACK,t.exports.LUA_MULTRET=n.LUA_MULTRET,t.exports.LUA_NUMTAGS=n.constant_types.LUA_NUMTAGS,t.exports.LUA_OK=n.thread_status.LUA_OK,t.exports.LUA_OPADD=n.LUA_OPADD,t.exports.LUA_OPBAND=n.LUA_OPBAND,t.exports.LUA_OPBNOT=n.LUA_OPBNOT,t.exports.LUA_OPBOR=n.LUA_OPBOR,t.exports.LUA_OPBXOR=n.LUA_OPBXOR,t.exports.LUA_OPDIV=n.LUA_OPDIV,t.exports.LUA_OPEQ=n.LUA_OPEQ,t.exports.LUA_OPIDIV=n.LUA_OPIDIV,t.exports.LUA_OPLE=n.LUA_OPLE,t.exports.LUA_OPLT=n.LUA_OPLT,t.exports.LUA_OPMOD=n.LUA_OPMOD,t.exports.LUA_OPMUL=n.LUA_OPMUL,t.exports.LUA_OPPOW=n.LUA_OPPOW,t.exports.LUA_OPSHL=n.LUA_OPSHL,t.exports.LUA_OPSHR=n.LUA_OPSHR,t.exports.LUA_OPSUB=n.LUA_OPSUB,t.exports.LUA_OPUNM=n.LUA_OPUNM,t.exports.LUA_REGISTRYINDEX=n.LUA_REGISTRYINDEX,t.exports.LUA_RELEASE=n.LUA_RELEASE,t.exports.LUA_RIDX_GLOBALS=n.LUA_RIDX_GLOBALS,t.exports.LUA_RIDX_LAST=n.LUA_RIDX_LAST,t.exports.LUA_RIDX_MAINTHREAD=n.LUA_RIDX_MAINTHREAD,t.exports.LUA_SIGNATURE=n.LUA_SIGNATURE,t.exports.LUA_TNONE=n.constant_types.LUA_TNONE,t.exports.LUA_TNIL=n.constant_types.LUA_TNIL,t.exports.LUA_TBOOLEAN=n.constant_types.LUA_TBOOLEAN,t.exports.LUA_TLIGHTUSERDATA=n.constant_types.LUA_TLIGHTUSERDATA,t.exports.LUA_TNUMBER=n.constant_types.LUA_TNUMBER,t.exports.LUA_TSTRING=n.constant_types.LUA_TSTRING,t.exports.LUA_TTABLE=n.constant_types.LUA_TTABLE,t.exports.LUA_TFUNCTION=n.constant_types.LUA_TFUNCTION,t.exports.LUA_TUSERDATA=n.constant_types.LUA_TUSERDATA,t.exports.LUA_TTHREAD=n.constant_types.LUA_TTHREAD,t.exports.LUA_VERSION=n.LUA_VERSION,t.exports.LUA_VERSION_MAJOR=n.LUA_VERSION_MAJOR,t.exports.LUA_VERSION_MINOR=n.LUA_VERSION_MINOR,t.exports.LUA_VERSION_NUM=n.LUA_VERSION_NUM,t.exports.LUA_VERSION_RELEASE=n.LUA_VERSION_RELEASE,t.exports.LUA_YIELD=n.thread_status.LUA_YIELD,t.exports.lua_Debug=n.lua_Debug,t.exports.lua_upvalueindex=n.lua_upvalueindex,t.exports.lua_absindex=r.lua_absindex,t.exports.lua_arith=r.lua_arith,t.exports.lua_atpanic=r.lua_atpanic,t.exports.lua_atnativeerror=r.lua_atnativeerror,t.exports.lua_call=r.lua_call,t.exports.lua_callk=r.lua_callk,t.exports.lua_checkstack=r.lua_checkstack,t.exports.lua_close=o.lua_close,t.exports.lua_compare=r.lua_compare,t.exports.lua_concat=r.lua_concat,t.exports.lua_copy=r.lua_copy,t.exports.lua_createtable=r.lua_createtable,t.exports.lua_dump=r.lua_dump,t.exports.lua_error=r.lua_error,t.exports.lua_gc=r.lua_gc,t.exports.lua_getallocf=r.lua_getallocf,t.exports.lua_getextraspace=r.lua_getextraspace,t.exports.lua_getfield=r.lua_getfield,t.exports.lua_getglobal=r.lua_getglobal,t.exports.lua_gethook=i.lua_gethook,t.exports.lua_gethookcount=i.lua_gethookcount,t.exports.lua_gethookmask=i.lua_gethookmask,t.exports.lua_geti=r.lua_geti,t.exports.lua_getinfo=i.lua_getinfo,t.exports.lua_getlocal=i.lua_getlocal,t.exports.lua_getmetatable=r.lua_getmetatable,t.exports.lua_getstack=i.lua_getstack,t.exports.lua_gettable=r.lua_gettable,t.exports.lua_gettop=r.lua_gettop,t.exports.lua_getupvalue=r.lua_getupvalue,t.exports.lua_getuservalue=r.lua_getuservalue,t.exports.lua_insert=r.lua_insert,t.exports.lua_isboolean=r.lua_isboolean,t.exports.lua_iscfunction=r.lua_iscfunction,t.exports.lua_isfunction=r.lua_isfunction,t.exports.lua_isinteger=r.lua_isinteger,t.exports.lua_islightuserdata=r.lua_islightuserdata,t.exports.lua_isnil=r.lua_isnil,t.exports.lua_isnone=r.lua_isnone,t.exports.lua_isnoneornil=r.lua_isnoneornil,t.exports.lua_isnumber=r.lua_isnumber,t.exports.lua_isproxy=r.lua_isproxy,t.exports.lua_isstring=r.lua_isstring,t.exports.lua_istable=r.lua_istable,t.exports.lua_isthread=r.lua_isthread,t.exports.lua_isuserdata=r.lua_isuserdata,t.exports.lua_isyieldable=a.lua_isyieldable,t.exports.lua_len=r.lua_len,t.exports.lua_load=r.lua_load,t.exports.lua_newstate=o.lua_newstate,t.exports.lua_newtable=r.lua_newtable,t.exports.lua_newthread=o.lua_newthread,t.exports.lua_newuserdata=r.lua_newuserdata,t.exports.lua_next=r.lua_next,t.exports.lua_pcall=r.lua_pcall,t.exports.lua_pcallk=r.lua_pcallk,t.exports.lua_pop=r.lua_pop,t.exports.lua_pushboolean=r.lua_pushboolean,t.exports.lua_pushcclosure=r.lua_pushcclosure,t.exports.lua_pushcfunction=r.lua_pushcfunction,t.exports.lua_pushfstring=r.lua_pushfstring,t.exports.lua_pushglobaltable=r.lua_pushglobaltable,t.exports.lua_pushinteger=r.lua_pushinteger,t.exports.lua_pushjsclosure=r.lua_pushjsclosure,t.exports.lua_pushjsfunction=r.lua_pushjsfunction,t.exports.lua_pushlightuserdata=r.lua_pushlightuserdata,t.exports.lua_pushliteral=r.lua_pushliteral,t.exports.lua_pushlstring=r.lua_pushlstring,t.exports.lua_pushnil=r.lua_pushnil,t.exports.lua_pushnumber=r.lua_pushnumber,t.exports.lua_pushstring=r.lua_pushstring,t.exports.lua_pushthread=r.lua_pushthread,t.exports.lua_pushvalue=r.lua_pushvalue,t.exports.lua_pushvfstring=r.lua_pushvfstring,t.exports.lua_rawequal=r.lua_rawequal,t.exports.lua_rawget=r.lua_rawget,t.exports.lua_rawgeti=r.lua_rawgeti,t.exports.lua_rawgetp=r.lua_rawgetp,t.exports.lua_rawlen=r.lua_rawlen,t.exports.lua_rawset=r.lua_rawset,t.exports.lua_rawseti=r.lua_rawseti,t.exports.lua_rawsetp=r.lua_rawsetp,t.exports.lua_register=r.lua_register,t.exports.lua_remove=r.lua_remove,t.exports.lua_replace=r.lua_replace,t.exports.lua_resume=a.lua_resume,t.exports.lua_rotate=r.lua_rotate,t.exports.lua_setallocf=r.lua_setallocf,t.exports.lua_setfield=r.lua_setfield,t.exports.lua_setglobal=r.lua_setglobal,t.exports.lua_sethook=i.lua_sethook,t.exports.lua_seti=r.lua_seti,t.exports.lua_setlocal=i.lua_setlocal,t.exports.lua_setmetatable=r.lua_setmetatable,t.exports.lua_settable=r.lua_settable,t.exports.lua_settop=r.lua_settop,t.exports.lua_setupvalue=r.lua_setupvalue,t.exports.lua_setuservalue=r.lua_setuservalue,t.exports.lua_status=r.lua_status,t.exports.lua_stringtonumber=r.lua_stringtonumber,t.exports.lua_toboolean=r.lua_toboolean,t.exports.lua_todataview=r.lua_todataview,t.exports.lua_tointeger=r.lua_tointeger,t.exports.lua_tointegerx=r.lua_tointegerx,t.exports.lua_tojsstring=r.lua_tojsstring,t.exports.lua_tolstring=r.lua_tolstring,t.exports.lua_tonumber=r.lua_tonumber,t.exports.lua_tonumberx=r.lua_tonumberx,t.exports.lua_topointer=r.lua_topointer,t.exports.lua_toproxy=r.lua_toproxy,t.exports.lua_tostring=r.lua_tostring,t.exports.lua_tothread=r.lua_tothread,t.exports.lua_touserdata=r.lua_touserdata,t.exports.lua_type=r.lua_type,t.exports.lua_typename=r.lua_typename,t.exports.lua_upvalueid=r.lua_upvalueid,t.exports.lua_upvaluejoin=r.lua_upvaluejoin,t.exports.lua_version=r.lua_version,t.exports.lua_xmove=r.lua_xmove,t.exports.lua_yield=a.lua_yield,t.exports.lua_yieldk=a.lua_yieldk,t.exports.lua_tocfunction=r.lua_tocfunction})),_0=s(((e,t)=>{var{LUAL_BUFFERSIZE:n}=x1(),{LUA_ERRERR:r,LUA_MULTRET:i,LUA_REGISTRYINDEX:a,LUA_SIGNATURE:o,LUA_TBOOLEAN:s,LUA_TLIGHTUSERDATA:c,LUA_TNIL:l,LUA_TNONE:u,LUA_TNUMBER:d,LUA_TSTRING:p,LUA_TTABLE:m,LUA_VERSION_NUM:h,lua_Debug:g,lua_absindex:_,lua_atpanic:v,lua_call:y,lua_checkstack:b,lua_concat:x,lua_copy:S,lua_createtable:C,lua_error:w,lua_getfield:T,lua_getinfo:E,lua_getmetatable:D,lua_getstack:O,lua_gettop:k,lua_insert:A,lua_isinteger:j,lua_isnil:M,lua_isnumber:N,lua_isstring:ee,lua_istable:P,lua_len:te,lua_load:F,lua_newstate:ne,lua_newtable:re,lua_next:ie,lua_pcall:I,lua_pop:L,lua_pushboolean:R,lua_pushcclosure:ae,lua_pushcfunction:z,lua_pushfstring:oe,lua_pushinteger:se,lua_pushliteral:ce,lua_pushlstring:le,lua_pushnil:ue,lua_pushstring:de,lua_pushvalue:fe,lua_pushvfstring:pe,lua_rawequal:me,lua_rawget:B,lua_rawgeti:he,lua_rawlen:ge,lua_rawseti:_e,lua_remove:V,lua_setfield:ve,lua_setglobal:ye,lua_setmetatable:be,lua_settop:xe,lua_toboolean:Se,lua_tointeger:Ce,lua_tointegerx:we,lua_tojsstring:Te,lua_tolstring:Ee,lua_tonumber:H,lua_tonumberx:et,lua_topointer:tt,lua_tostring:U,lua_touserdata:nt,lua_type:rt,lua_typename:it,lua_version:at}=g0(),{from_userstring:ot,luastring_eq:st,to_luastring:W,to_uristring:ct}=C1(),lt=r+1,ut=W(`_LOADED`),dt=W(`_PRELOAD`),ft=W(`FILE*`),pt=72,mt=W(`__name`),ht=W(`__tostring`),gt=new Uint8Array,_t=class{constructor(){this.L=null,this.b=gt,this.n=0}},vt=10,yt=11,bt=function(e,t,n){if(n===0||!P(e,-1))return 0;for(ue(e);ie(e,-2);){if(rt(e,-2)===p){if(me(e,t,-1))return L(e,1),1;if(bt(e,t,n-1))return V(e,-2),ce(e,`.`),A(e,-2),x(e,3),1}L(e,1)}return 0},xt=function(e,t){let n=k(e);if(E(e,W(`f`),t),T(e,a,ut),bt(e,n+1,2)){let t=U(e,-1);return t[0]===95&&t[1]===71&&t[2]===46&&(de(e,t.subarray(3)),V(e,-2)),S(e,-1,n+1),L(e,2),1}return xe(e,n),0},St=function(e,t){xt(e,t)?(oe(e,W(`function '%s'`),U(e,-1)),V(e,-2)):t.namewhat.length===0?t.what&&t.what[0]===109?ce(e,`main chunk`):t.what&&t.what[0]===76?oe(e,W(`function <%s:%d>`),t.short_src,t.linedefined):ce(e,`?`):oe(e,W(`%s '%s'`),t.namewhat,t.name)},Ct=function(e){let t=new g,n=1,r=1;for(;O(e,r,t);)n=r,r*=2;for(;n<r;){let i=Math.floor((n+r)/2);O(e,i,t)?n=i+1:r=i}return r-1},wt=function(e,t,n,r){let i=new g,a=k(e),o=Ct(t),s=o-r>21?vt:-1;for(n&&oe(e,W(`%s
`),n),ei(e,10,null),ce(e,`stack traceback:`);O(t,r++,i);)s--===0?(ce(e,`
	...`),r=o-yt+1):(E(t,W(`Slnt`,!0),i),oe(e,W(`
	%s:`),i.short_src),i.currentline>0&&ce(e,`${i.currentline}:`),ce(e,` in `),St(e,i),i.istailcall&&ce(e,`
	(...tail calls..)`),x(e,k(e)-a));x(e,k(e)-a)},G=function(e){let t=`PANIC: unprotected error in call to Lua API (`+Te(e,-1)+`)`;throw Error(t)},Tt=function(e,t,n){let r=new g;return O(e,0,r)?(E(e,W(`n`),r),st(r.namewhat,W(`method`))&&--t===0?tn(e,W(`calling '%s' on bad self (%s)`),r.name,n):(r.name===null&&(r.name=xt(e,r)?U(e,-1):W(`?`)),tn(e,W(`bad argument #%d to '%s' (%s)`),t,r.name,n))):tn(e,W(`bad argument #%d (%s)`),t,n)},Et=function(e,t,n){let r;return r=gr(e,t,mt)===p?U(e,-1):rt(e,t)===c?W(`light userdata`,!0):pn(e,t),Tt(e,t,oe(e,W(`%s expected, got %s`),n,r))},en=function(e,t){let n=new g;O(e,t,n)&&(E(e,W(`Sl`,!0),n),n.currentline>0)?oe(e,W(`%s:%d: `),n.short_src,n.currentline):de(e,W(``))},tn=function(e,t,...n){return en(e,1),pe(e,t,n),x(e,2),w(e)},nn=function(e,t,n,r){if(t)return R(e,1),1;{ue(e);let t,i;return r?(t=r.message,i=-r.errno):(t=`Success`,i=0),n?oe(e,W(`%s: %s`),n,W(t)):de(e,W(t)),se(e,i),3}},rn=function(e,t){let n,r;if(t===null)return R(e,1),ce(e,`exit`),se(e,0),3;if(t.status)n=`exit`,r=t.status;else if(t.signal)n=`signal`,r=t.signal;else return nn(e,0,null,t);return ue(e),ce(e,n),se(e,r),3},an=function(e,t){return T(e,a,t)},on=function(e,t){return an(e,t)===l?(L(e,1),C(e,0,2),de(e,t),ve(e,-2,mt),fe(e,-1),ve(e,a,t),1):0},sn=function(e,t){an(e,t),be(e,-2)},cn=function(e,t,n){let r=nt(e,t);return r!==null&&D(e,t)?(an(e,n),me(e,-1,-2)||(r=null),L(e,2),r):null},ln=function(e,t,n){let r=cn(e,t,n);return r===null&&Et(e,t,n),r},un=function(e,t,n,r){let i=n===null?vn(e,t):bn(e,t,n);for(let e=0;r[e];e++)if(st(r[e],i))return e;return Tt(e,t,oe(e,W(`invalid option '%s'`),i))},dn=function(e,t,n){Et(e,t,it(e,n))},fn=function(){let e=ne();return e&&v(e,G),e},pn=function(e,t){return it(e,rt(e,t))},mn=function(e,t,n,r){t||Tt(e,n,r)},hn=function(e,t){rt(e,t)===u&&Tt(e,t,W(`value expected`,!0))},gn=function(e,t,n){rt(e,t)!==n&&dn(e,t,n)},_n=function(e,t){let n=Ee(e,t);return n??dn(e,t,p),n},vn=_n,yn=function(e,t,n){return rt(e,t)<=0?n===null?null:ot(n):_n(e,t)},bn=yn,xn=function(e,t){N(e,t)?Tt(e,t,W(`number has no integer representation`,!0)):dn(e,t,d)},Sn=function(e,t){let n=et(e,t);return n===!1&&dn(e,t,d),n},Cn=function(e,t,n){return ur(e,Sn,t,n)},wn=function(e,t){let n=we(e,t);return n===!1&&xn(e,t),n},Tn=function(e,t,n){return ur(e,wn,t,n)},En=function(e,t){let n=e.n+t;if(e.b.length<n){let t=Math.max(e.b.length*2,n),r=new Uint8Array(t);r.set(e.b),e.b=r}return e.b.subarray(e.n,n)},er=function(e,t){t.L=e,t.b=gt},tr=function(e,t,n){return er(e,t),En(t,n)},nr=function(e){return En(e,n)},rr=function(e,t,n){n>0&&(t=ot(t),En(e,n).set(t.subarray(0,n)),sr(e,n))},ir=function(e,t){t=ot(t),rr(e,t,t.length)},ar=function(e){le(e.L,e.b,e.n),e.n=0,e.b=gt},or=function(e,t){En(e,1),e.b[e.n++]=t},sr=function(e,t){e.n+=t},cr=function(e,t){sr(e,t),ar(e)},lr=function(e){let t=e.L,n=U(t,-1);rr(e,n,n.length),L(t,1)},ur=function(e,t,n,r){return rt(e,n)<=0?r:t(e,n)},dr=function(e,t){let n=t.string;return t.string=null,n},fr=function(e,t,n,r,i){return F(e,dr,{string:t},r,i)},pr=function(e,t,n,r){return fr(e,t,n,r,null)},mr=function(e,t){return pr(e,t,t.length,t)},hr=function(e,t){return mr(e,t)||I(e,0,i,0)},gr=function(e,t,n){if(D(e,t)){de(e,n);let t=B(e,-2);return t===l?L(e,2):V(e,-2),t}return l},_r=function(e,t,n){return t=_(e,t),gr(e,t,n)!==l&&(fe(e,t),y(e,1,1),!0)},vr=function(e,t){te(e,t);let n=we(e,-1);return n===!1&&tn(e,W(`object length is not an integer`,!0)),L(e,1),n},yr=W(`%I`),br=W(`%f`),xr=function(e,t){if(_r(e,t,ht))ee(e,-1)||tn(e,W(`'__tostring' must return a string`));else switch(rt(e,t)){case d:j(e,t)?oe(e,yr,Ce(e,t)):oe(e,br,H(e,t));break;case p:fe(e,t);break;case s:ce(e,Se(e,t)?`true`:`false`);break;case l:ce(e,`nil`);break;default:{let n=gr(e,t,mt),r=n===p?U(e,-1):pn(e,t);oe(e,W(`%s: %p`),r,tt(e,t)),n!==l&&V(e,-2)}}return Ee(e,-1)},Sr=function(e,t,n,r){Tr(e,a,ut),T(e,-1,t),Se(e,-1)||(L(e,1),z(e,n),de(e,t),y(e,1,1),fe(e,-1),ve(e,-3,t)),V(e,-2),r&&(fe(e,-1),ye(e,t))},Cr=function(e,t,n){var r=n>>>0,i=t.length,a=e.length+1-i;e:for(;r<a;r++){for(let n=0;n<i;n++)if(e[r+n]!==t[n])continue e;return r}return-1},wr=function(e,t,n,r){let i,a=new _t;for(er(e,a);(i=Cr(t,n))>=0;)rr(a,t,i),ir(a,r),t=t.subarray(i+n.length);return ir(a,t),ar(a),U(e,-1)},Tr=function(e,t,n){return T(e,t,n)===m||(L(e,1),t=_(e,t),re(e),fe(e,-1),ve(e,t,n),!1)},Er=function(e,t,n){ei(e,n,W(`too many upvalues`,!0));for(let r in t){for(let t=0;t<n;t++)fe(e,-n);ae(e,t[r],n),ve(e,-(n+2),W(r))}L(e,n)},ei=function(e,t,n){b(e,t)||(n?tn(e,W(`stack overflow (%s)`),n):tn(e,W(`stack overflow`,!0)))},ti=function(e){C(e)},ni=function(e,t){C(e),Er(e,t,0)},ri=-1,ii=function(e,t){let n;return M(e,-1)?(L(e,1),ri):(t=_(e,t),he(e,t,0),n=Ce(e,-1),L(e,1),n===0?n=ge(e,t)+1:(he(e,t,n),_e(e,t,0)),_e(e,t,n),n)},ai=function(e,t,n){n>=0&&(t=_(e,t),he(e,t,0),_e(e,t,n),se(e,n),_e(e,t,0))},oi=function(e,t,n,r){let i=r.message,a=U(e,n).subarray(1);return oe(e,W(`cannot %s %s: %s`),W(t),a,W(i)),V(e,n),lt},si,ci=[239,187,191],li=function(e){e.n=0;let t,n=0;do{if((t=si(e))===null||t!==ci[n])return t;n++,e.buff[e.n++]=t}while(n<ci.length);return e.n=0,si(e)},ui=function(e){let t=li(e);if(t===35){do t=si(e);while(t&&t!==10);return{skipped:!0,c:si(e)}}return{skipped:!1,c:t}},di;if(typeof process>`u`){class e{constructor(){this.n=NaN,this.f=null,this.buff=new Uint8Array(1024),this.pos=0,this.err=void 0}}let t=function(e,t){let n=t;if(n.f!==null&&n.n>0){let e=n.n;return n.n=0,n.f=n.f.subarray(n.pos),n.buff.subarray(0,e)}let r=n.f;return n.f=null,r};si=function(e){return e.pos<e.f.length?e.f[e.pos++]:null},di=function(n,r,i){let a=new e,s=k(n)+1;if(r===null)throw Error(`Can't read stdin in the browser`);{oe(n,W(`@%s`),r);let e=ct(r),t=new XMLHttpRequest;if(t.open(`GET`,e,!1),typeof window>`u`&&(t.responseType=`arraybuffer`),t.send(),t.status>=200&&t.status<=299)a.f=typeof t.response==`string`?W(t.response):new Uint8Array(t.response);else return a.err=t.status,oi(n,`open`,s,{message:`${t.status}: ${t.statusText}`})}let c=ui(a);c.c===o[0]&&r||c.skipped&&(a.buff[a.n++]=10),c.c!==null&&(a.buff[a.n++]=c.c);let l=F(n,t,a,U(n,-1),i),u=a.err;return u?(xe(n,s),oi(n,`read`,s,u)):(V(n,s),l)}}else{let e=(b1(),f(u1));class t{constructor(){this.n=NaN,this.f=null,this.buff=Buffer.alloc(1024),this.pos=0,this.err=void 0}}let n=function(t,n){let r=n,i=0;if(r.n>0)i=r.n,r.n=0;else{try{i=e.readSync(r.f,r.buff,0,r.buff.length,r.pos)}catch(e){r.err=e,i=0}r.pos+=i}return i>0?r.buff.subarray(0,i):null};si=function(t){let n=Buffer.alloc(1),r;try{r=e.readSync(t.f,n,0,1,t.pos)}catch(e){return t.err=e,null}return t.pos+=r,r>0?n.readUInt8():null},di=function(r,i,a){let s=new t,c=k(r)+1;if(i===null)ce(r,`=stdin`),s.f=process.stdin.fd;else{oe(r,W(`@%s`),i);try{s.f=e.openSync(i,`r`)}catch(e){return oi(r,`open`,c,e)}}let l=ui(s);l.c===o[0]&&i||l.skipped&&(s.buff[s.n++]=10),l.c!==null&&(s.buff[s.n++]=l.c);let u=F(r,n,s,U(r,-1),a),d=s.err;if(i)try{e.closeSync(s.f)}catch{}return d?(xe(r,c),oi(r,`read`,c,d)):(V(r,c),u)}}var fi=function(e,t){return di(e,t,null)},pi=function(e,t){return fi(e,t)||I(e,0,i,0)},mi=function(){for(let e=0;e<arguments.length;e++){let t=arguments[e];if(typeof process>`u`)do{let e=/([^\n]*)\n?([\d\D]*)/.exec(t);console.error(e[1]),t=e[2]}while(t!==``);else process.stderr.write(t)}},hi=function(e,t,n){let r=at(e);n!=pt&&tn(e,W(`core and library have incompatible numeric types`)),r==at(null)?r!==t&&tn(e,W(`version mismatch: app. needs %f, Lua core provides %f`),t,r):tn(e,W(`multiple Lua VMs detected`))},gi=function(e){hi(e,h,pt)};t.exports.LUA_ERRFILE=lt,t.exports.LUA_FILEHANDLE=ft,t.exports.LUA_LOADED_TABLE=ut,t.exports.LUA_NOREF=-2,t.exports.LUA_PRELOAD_TABLE=dt,t.exports.LUA_REFNIL=ri,t.exports.luaL_Buffer=_t,t.exports.luaL_addchar=or,t.exports.luaL_addlstring=rr,t.exports.luaL_addsize=sr,t.exports.luaL_addstring=ir,t.exports.luaL_addvalue=lr,t.exports.luaL_argcheck=mn,t.exports.luaL_argerror=Tt,t.exports.luaL_buffinit=er,t.exports.luaL_buffinitsize=tr,t.exports.luaL_callmeta=_r,t.exports.luaL_checkany=hn,t.exports.luaL_checkinteger=wn,t.exports.luaL_checklstring=_n,t.exports.luaL_checknumber=Sn,t.exports.luaL_checkoption=un,t.exports.luaL_checkstack=ei,t.exports.luaL_checkstring=vn,t.exports.luaL_checktype=gn,t.exports.luaL_checkudata=ln,t.exports.luaL_checkversion=gi,t.exports.luaL_checkversion_=hi,t.exports.luaL_dofile=pi,t.exports.luaL_dostring=hr,t.exports.luaL_error=tn,t.exports.luaL_execresult=rn,t.exports.luaL_fileresult=nn,t.exports.luaL_getmetafield=gr,t.exports.luaL_getmetatable=an,t.exports.luaL_getsubtable=Tr,t.exports.luaL_gsub=wr,t.exports.luaL_len=vr,t.exports.luaL_loadbuffer=pr,t.exports.luaL_loadbufferx=fr,t.exports.luaL_loadfile=fi,t.exports.luaL_loadfilex=di,t.exports.luaL_loadstring=mr,t.exports.luaL_newlib=ni,t.exports.luaL_newlibtable=ti,t.exports.luaL_newmetatable=on,t.exports.luaL_newstate=fn,t.exports.luaL_opt=ur,t.exports.luaL_optinteger=Tn,t.exports.luaL_optlstring=yn,t.exports.luaL_optnumber=Cn,t.exports.luaL_optstring=bn,t.exports.luaL_prepbuffer=nr,t.exports.luaL_prepbuffsize=En,t.exports.luaL_pushresult=ar,t.exports.luaL_pushresultsize=cr,t.exports.luaL_ref=ii,t.exports.luaL_requiref=Sr,t.exports.luaL_setfuncs=Er,t.exports.luaL_setmetatable=sn,t.exports.luaL_testudata=cn,t.exports.luaL_tolstring=xr,t.exports.luaL_traceback=wt,t.exports.luaL_typename=pn,t.exports.luaL_unref=ai,t.exports.luaL_where=en,t.exports.lua_writestringerror=mi})),v0=s(((e,t)=>{var{LUA_MULTRET:n,LUA_OK:r,LUA_TFUNCTION:i,LUA_TNIL:a,LUA_TNONE:o,LUA_TNUMBER:s,LUA_TSTRING:c,LUA_TTABLE:l,LUA_VERSION:u,LUA_YIELD:d,lua_call:f,lua_callk:p,lua_concat:m,lua_error:h,lua_getglobal:g,lua_geti:_,lua_getmetatable:v,lua_gettop:y,lua_insert:b,lua_isnil:x,lua_isnone:S,lua_isstring:C,lua_load:w,lua_next:T,lua_pcallk:E,lua_pop:D,lua_pushboolean:O,lua_pushcfunction:k,lua_pushglobaltable:A,lua_pushinteger:j,lua_pushliteral:M,lua_pushnil:N,lua_pushstring:ee,lua_pushvalue:P,lua_rawequal:te,lua_rawget:F,lua_rawlen:ne,lua_rawset:re,lua_remove:ie,lua_replace:I,lua_rotate:L,lua_setfield:R,lua_setmetatable:ae,lua_settop:z,lua_setupvalue:oe,lua_stringtonumber:se,lua_toboolean:ce,lua_tolstring:le,lua_tostring:ue,lua_type:de,lua_typename:fe}=g0(),{luaL_argcheck:pe,luaL_checkany:me,luaL_checkinteger:B,luaL_checkoption:he,luaL_checkstack:ge,luaL_checktype:_e,luaL_error:V,luaL_getmetafield:ve,luaL_loadbufferx:ye,luaL_loadfile:be,luaL_loadfilex:xe,luaL_optinteger:Se,luaL_optstring:Ce,luaL_setfuncs:we,luaL_tolstring:Te,luaL_where:Ee}=_0(),{to_jsstring:H,to_luastring:et}=C1(),tt,U;if(typeof process>`u`){if(typeof TextDecoder==`function`){let e=``,t=new TextDecoder(`utf-8`);tt=function(n){e+=t.decode(n,{stream:!0})};let n=new Uint8Array;U=function(){e+=t.decode(n),console.log(e),e=``}}else{let e=[];tt=function(t){try{t=H(t)}catch{let e=new Uint8Array(t.length);e.set(t),t=e}e.push(t)},U=function(){console.log.apply(console.log,e),e=[]}}}else tt=function(e){process.stdout.write(Buffer.from(e))},U=function(){process.stdout.write(`
`)};var nt=function(e){let t=y(e);g(e,et(`tostring`,!0));for(let n=1;n<=t;n++){P(e,-1),P(e,n),f(e,1,1);let t=le(e,-1);if(t===null)return V(e,et(`'tostring' must return a string to 'print'`));n>1&&tt(et(`	`)),tt(t),D(e,1)}return U(),0},rt=function(e){return me(e,1),Te(e,1),1},it=function(e){return me(e,1),v(e,1)?(ve(e,1,et(`__metatable`,!0)),1):(N(e),1)},at=function(e){let t=de(e,2);return _e(e,1,l),pe(e,t===a||t===l,2,`nil or table expected`),ve(e,1,et(`__metatable`,!0))===a?(z(e,2),ae(e,1),1):V(e,et(`cannot change a protected metatable`))},ot=function(e){return me(e,1),me(e,2),O(e,te(e,1,2)),1},st=function(e){let t=de(e,1);return pe(e,t===l||t===c,1,`table or string expected`),j(e,ne(e,1)),1},W=function(e){return _e(e,1,l),me(e,2),z(e,2),F(e,1),1},ct=function(e){return _e(e,1,l),me(e,2),me(e,3),z(e,3),re(e,1),1},lt=[`stop`,`restart`,`collect`,`count`,`step`,`setpause`,`setstepmul`,`isrunning`].map(e=>et(e)),ut=function(e){he(e,1,`collect`,lt),Se(e,2,0),V(e,et(`lua_gc not implemented`))},dt=function(e){let t=de(e,1);return pe(e,t!==o,1,`value expected`),ee(e,fe(e,t)),1},ft=function(e,t,n,r){return me(e,1),ve(e,1,t)===a?(k(e,r),P(e,1),n?j(e,0):N(e)):(P(e,1),f(e,1,3)),3},pt=function(e){return _e(e,1,l),z(e,2),T(e,1)?2:(N(e),1)},mt=function(e){return ft(e,et(`__pairs`,!0),0,pt)},ht=function(e){let t=B(e,2)+1;return j(e,t),_(e,1,t)===a?1:2},gt=function(e){return me(e,1),k(e,ht),P(e,1),j(e,0),3},_t=function(e,t){try{e=H(e)}catch{return null}let n=/^[\t\v\f \n\r]*([+-]?)0*([0-9A-Za-z]+)[\t\v\f \n\r]*$/.exec(e);if(!n)return null;let r=parseInt(n[1]+n[2],t);return isNaN(r)?null:r|0},vt=function(e){if(de(e,2)<=0){if(me(e,1),de(e,1)===s)return z(e,1),1;{let t=ue(e,1);if(t!==null&&se(e,t)===t.length+1)return 1}}else{let t=B(e,2);_e(e,1,c);let n=ue(e,1);pe(e,2<=t&&t<=36,2,`base out of range`);let r=_t(n,t);if(r!==null)return j(e,r),1}return N(e),1},yt=function(e){let t=Se(e,2,1);return z(e,1),de(e,1)===c&&t>0&&(Ee(e,t),P(e,1),m(e,2)),h(e)},bt=function(e){return ce(e,1)?y(e):(me(e,1),ie(e,1),M(e,`assertion failed!`),z(e,1),yt(e))},xt=function(e){let t=y(e);if(de(e,1)===c&&ue(e,1)[0]===35)return j(e,t-1),1;{let n=B(e,1);return n<0?n=t+n:n>t&&(n=t),pe(e,1<=n,1,`index out of range`),t-n}},St=function(e,t,n){return t!==r&&t!==d?(O(e,0),P(e,-2),2):y(e)-n},Ct=function(e){return me(e,1),O(e,1),b(e,1),St(e,E(e,y(e)-2,n,0,0,St),0)},wt=function(e){let t=y(e);return _e(e,2,i),O(e,1),P(e,1),L(e,3,2),St(e,E(e,t-2,n,2,2,St),2)},G=function(e,t,n){return t===r?(n!==0&&(P(e,n),oe(e,-2,1)||D(e,1)),1):(N(e),b(e,-2),2)},Tt=5,Et=function(e,t){return ge(e,2,`too many nested functions`),P(e,1),f(e,0,1),x(e,-1)?(D(e,1),null):(C(e,-1)||V(e,et(`reader function must return a string`)),I(e,Tt),ue(e,Tt))},en=function(e){let t=ue(e,1),n=Ce(e,3,`bt`),r=S(e,4)?0:4,a;if(t!==null){let r=Ce(e,2,t);a=ye(e,t,t.length,r,n)}else{let t=Ce(e,2,`=(load)`);_e(e,1,i),z(e,Tt),a=w(e,Et,null,t,n)}return G(e,a,r)},tn=function(e){let t=Ce(e,1,null),n=Ce(e,2,null),r=S(e,3)?0:3;return G(e,xe(e,t,n),r)},nn=function(e,t,n){return y(e)-1},rn={assert:bt,collectgarbage:ut,dofile:function(e){let t=Ce(e,1,null);return z(e,1),be(e,t)===r?(p(e,0,n,0,nn),nn(e,0,0)):h(e)},error:yt,getmetatable:it,ipairs:gt,load:en,loadfile:tn,next:pt,pairs:mt,pcall:Ct,print:nt,rawequal:ot,rawget:W,rawlen:st,rawset:ct,select:xt,setmetatable:at,tonumber:vt,tostring:rt,type:dt,xpcall:wt},an=function(e){return A(e),we(e,rn,0),P(e,-1),R(e,-2,et(`_G`)),M(e,u),R(e,-2,et(`_VERSION`)),1};t.exports.luaopen_base=an})),y0=s(((e,t)=>{var{LUA_OK:n,LUA_TFUNCTION:r,LUA_TSTRING:i,LUA_YIELD:a,lua_Debug:o,lua_checkstack:s,lua_concat:c,lua_error:l,lua_getstack:u,lua_gettop:d,lua_insert:f,lua_isyieldable:p,lua_newthread:m,lua_pop:h,lua_pushboolean:g,lua_pushcclosure:_,lua_pushliteral:v,lua_pushthread:y,lua_pushvalue:b,lua_resume:x,lua_status:S,lua_tothread:C,lua_type:w,lua_upvalueindex:T,lua_xmove:E,lua_yield:D}=g0(),{luaL_argcheck:O,luaL_checktype:k,luaL_newlib:A,luaL_where:j}=_0(),M=function(e){let t=C(e,1);return O(e,t,1,`thread expected`),t},N=function(e,t,r){if(!s(t,r))return v(e,`too many arguments to resume`),-1;if(S(t)===n&&d(t)===0)return v(e,`cannot resume dead coroutine`),-1;E(e,t,r);let i=x(t,e,r);if(i===n||i===a){let n=d(t);return s(e,n+1)?(E(t,e,n),n):(h(t,n),v(e,`too many results to resume`),-1)}return E(t,e,1),-1},ee=function(e){let t=N(e,M(e),d(e)-1);return t<0?(g(e,0),f(e,-2),2):(g(e,1),f(e,-(t+1)),t+1)},P=function(e){let t=N(e,C(e,T(1)),d(e));return t<0?(w(e,-1)===i&&(j(e,1),f(e,-2),c(e,2)),l(e)):t},te=function(e){k(e,1,r);let t=m(e);return b(e,1),E(e,t,1),1},F={create:te,isyieldable:function(e){return g(e,p(e)),1},resume:ee,running:function(e){return g(e,y(e)),2},status:function(e){let t=M(e);if(e===t)v(e,`running`);else switch(S(t)){case a:v(e,`suspended`);break;case n:u(t,0,new o)>0?v(e,`normal`):d(t)===0?v(e,`dead`):v(e,`suspended`);break;default:v(e,`dead`)}return 1},wrap:function(e){return te(e),_(e,P,1),1},yield:function(e){return D(e,d(e))}},ne=function(e){return A(e,F),1};t.exports.luaopen_coroutine=ne})),b0=s(((e,t)=>{var{LUA_MAXINTEGER:n}=x1(),{LUA_OPEQ:r,LUA_OPLT:i,LUA_TFUNCTION:a,LUA_TNIL:o,LUA_TTABLE:s,lua_call:c,lua_checkstack:l,lua_compare:u,lua_createtable:d,lua_geti:f,lua_getmetatable:p,lua_gettop:m,lua_insert:h,lua_isnil:g,lua_isnoneornil:_,lua_isstring:v,lua_pop:y,lua_pushinteger:b,lua_pushnil:x,lua_pushstring:S,lua_pushvalue:C,lua_rawget:w,lua_setfield:T,lua_seti:E,lua_settop:D,lua_toboolean:O,lua_type:k}=g0(),{luaL_Buffer:A,luaL_addlstring:j,luaL_addvalue:M,luaL_argcheck:N,luaL_buffinit:ee,luaL_checkinteger:P,luaL_checktype:te,luaL_error:F,luaL_len:ne,luaL_newlib:re,luaL_opt:ie,luaL_optinteger:I,luaL_optlstring:L,luaL_pushresult:R,luaL_typename:ae}=_0(),z=iv(),{to_luastring:oe}=C1(),se=1,ce=2,le=4,ue=3,de=function(e,t,n){return S(e,t),w(e,-n)!==o},fe=function(e,t,n){if(k(e,t)!==s){let r=1;p(e,t)&&(!(n&se)||de(e,oe(`__index`,!0),++r))&&(!(n&ce)||de(e,oe(`__newindex`,!0),++r))&&(!(n&le)||de(e,oe(`__len`,!0),++r))?y(e,r):te(e,t,s)}},pe=function(e,t,n){return fe(e,t,n|le),ne(e,t)},me=function(e,t,n){f(e,1,n),v(e,-1)||F(e,oe(`invalid value (%s) at index %d in table for 'concat'`),ae(e,-1),n),M(t)},B=function(e){let t=pe(e,1,ue)+1,n;switch(m(e)){case 2:n=t;break;case 3:n=P(e,2),N(e,1<=n&&n<=t,2,`position out of bounds`);for(let r=t;r>n;r--)f(e,1,r-1),E(e,1,r);break;default:return F(e,`wrong number of arguments to 'insert'`)}return E(e,1,n),0},he=function(e){let t=pe(e,1,ue),n=I(e,2,t);for(n!==t&&N(e,1<=n&&n<=t+1,1,`position out of bounds`),f(e,1,n);n<t;n++)f(e,1,n+1),E(e,1,n);return x(e),E(e,1,n),1},ge=function(e){let t=P(e,2),i=P(e,3),a=P(e,4),o=_(e,5)?1:5;if(fe(e,1,se),fe(e,o,ce),i>=t){N(e,t>0||i<n+t,3,`too many elements to move`);let s=i-t+1;if(N(e,a<=n-s+1,4,`destination wrap around`),a>i||a<=t||o!==1&&u(e,1,o,r)!==1)for(let n=0;n<s;n++)f(e,1,t+n),E(e,o,a+n);else for(let n=s-1;n>=0;n--)f(e,1,t+n),E(e,o,a+n)}return C(e,o),1},_e=function(e){let t=pe(e,1,se),n=L(e,2,``),r=n.length,i=I(e,3,1);t=I(e,4,t);let a=new A;for(ee(e,a);i<t;i++)me(e,a,i),j(a,n,r);return i===t&&me(e,a,i),R(a),1},V=function(e){let t=m(e);d(e,t,1),h(e,1);for(let n=t;n>=1;n--)E(e,1,n);return b(e,t),T(e,1,oe(`n`)),1},ve=function(e){let t=I(e,2,1),n=ie(e,P,3,ne(e,1));if(t>n)return 0;let r=n-t;if(r>=2**53-1||!l(e,++r))return F(e,oe(`too many results to unpack`));for(;t<n;t++)f(e,1,t);return f(e,1,n),r},ye=function(){return Math.floor(Math.random()*4294967296)},be=100,xe=function(e,t,n){E(e,1,t),E(e,1,n)},Se=function(e,t,n){if(g(e,2))return u(e,t,n,i);{C(e,2),C(e,t-1),C(e,n-2),c(e,2,1);let r=O(e,-1);return y(e,1),r}},Ce=function(e,t,n){let r=t,i=n-1;for(;;){for(;f(e,1,++r),Se(e,-1,-2);)r==n-1&&F(e,oe(`invalid order function for sorting`)),y(e,1);for(;f(e,1,--i),Se(e,-3,-1);)i<r&&F(e,oe(`invalid order function for sorting`)),y(e,1);if(i<r)return y(e,1),xe(e,n-1,r),r;xe(e,r,i)}},we=function(e,t,n){let r=Math.floor((t-e)/4),i=n%(r*2)+(e+r);return z.lua_assert(e+r<=i&&i<=t-r),i},Te=function(e,t,n,r){for(;t<n;){if(f(e,1,t),f(e,1,n),Se(e,-1,-2)?xe(e,t,n):y(e,2),n-t==1)return;let i,a;if(i=n-t<be||r===0?Math.floor((t+n)/2):we(t,n,r),f(e,1,i),f(e,1,t),Se(e,-2,-1)?xe(e,i,t):(y(e,1),f(e,1,n),Se(e,-1,-2)?xe(e,i,n):y(e,2)),n-t==2)return;f(e,1,i),C(e,-1),f(e,1,n-1),xe(e,i,n-1),(i=Ce(e,t,n))-t<n-i?(Te(e,t,i-1,r),a=i-t,t=i+1):(Te(e,i+1,n,r),a=n-i,n=i-1),(n-t)/128>a&&(r=ye())}},Ee={concat:_e,insert:B,move:ge,pack:V,remove:he,sort:function(e){let t=pe(e,1,ue);return t>1&&(N(e,t<n,1,`array too big`),_(e,2)||te(e,2,a),D(e,2),Te(e,1,t,0)),0},unpack:ve},H=function(e){return re(e,Ee),1};t.exports.luaopen_table=H})),x0=s(((e,t)=>{var n=(b1(),f(u1)),{LUA_REGISTRYINDEX:r,lua_getfield:i,lua_gettop:a,lua_isnone:o,lua_isnoneornil:s,lua_newuserdata:c,lua_pop:l,lua_pushliteral:u,lua_pushnil:d,lua_pushstring:p,lua_pushvalue:m,lua_setfield:h,lua_tostring:g,lua_touserdata:_}=g0(),{LUA_FILEHANDLE:v,luaL_checkany:y,luaL_checklstring:b,luaL_checkudata:x,luaL_error:S,luaL_fileresult:C,luaL_newlib:w,luaL_newmetatable:T,luaL_setfuncs:E,luaL_setmetatable:D,luaL_testudata:O}=_0(),k=iv(),{to_luastring:A}=C1(),j=4,M=A(`_IO_input`),N=A(`_IO_output`),ee=function(e){return x(e,1,v)},P=function(e){return e.closef===null},te=function(e){y(e,1);let t=O(e,1,v);return t===null?d(e):P(t)?u(e,`closed file`):u(e,`file`),1},F=function(e){let t=ee(e);return P(t)?u(e,`file (closed)`):p(e,A(`file (${t.f.toString()})`)),1},ne=function(e){let t=ee(e);return P(t)&&S(e,A(`attempt to use a closed file`)),k.lua_assert(t.f),t.f},re=function(e){let t=c(e);return t.f=null,t.closef=null,D(e,v),t},ie=function(e){let t=ee(e),n=t.closef;return t.closef=null,n(e)},I=function(e){return o(e,1)&&i(e,r,N),ne(e),ie(e)},L=function(e,t){i(e,r,t);let n=_(e,-1);return P(n)&&S(e,A(`standard %s file is closed`),t.subarray(j)),n.f},R=function(e,t,n){return s(e,1)||(g(e,1)?S(e,A(`opening files not yet implemented`)):(ne(e),m(e,1)),h(e,r,t)),i(e,r,t),1},ae=function(e){return R(e,M,`r`)},z=function(e){return R(e,N,`w`)},oe=process.versions.node>6?e=>e:e=>Buffer.from(e.buffer,e.byteOffset,e.byteLength),se=function(e,t,r){let i=a(e)-r,o=!0,s;for(;i--;r++){let i=b(e,r);try{o=o&&n.writeSync(t.fd,oe(i),0,i.length)===i.length}catch(e){o=!1,s=e}}return o?1:C(e,o,null,s)},ce=function(e){return se(e,L(e,N),1)},le=function(e){let t=ne(e);return m(e,1),se(e,t,2)},ue=function(e){return L(e,N),C(e,!0,null,null)},de=function(e){return ne(e),C(e,!0,null,null)},fe={close:I,flush:ue,input:ae,output:z,type:te,write:ce},pe={close:I,flush:de,write:le,__tostring:F},me=function(e){T(e,v),m(e,-1),h(e,-2,A(`__index`,!0)),E(e,pe,0),l(e,1)},B=function(e){let t=ee(e);return t.closef=B,d(e),u(e,`cannot close standard file`),2},he=function(e,t,n,i){let a=re(e);a.f=t,a.closef=B,n!==null&&(m(e,-1),h(e,r,n)),h(e,-2,i)},ge=function(e){return w(e,fe),me(e),he(e,process.stdin,M,A(`stdin`)),he(e,process.stdout,N,A(`stdout`)),he(e,process.stderr,null,A(`stderr`)),1};t.exports.luaopen_io=ge})),S0=s(((e,t)=>{var{LUA_TNIL:n,LUA_TTABLE:r,lua_close:i,lua_createtable:a,lua_getfield:o,lua_isboolean:s,lua_isnoneornil:c,lua_pop:l,lua_pushboolean:u,lua_pushfstring:d,lua_pushinteger:p,lua_pushliteral:m,lua_pushnil:h,lua_pushnumber:g,lua_pushstring:_,lua_setfield:v,lua_settop:y,lua_toboolean:b,lua_tointegerx:x}=g0(),{luaL_Buffer:S,luaL_addchar:C,luaL_addstring:w,luaL_argerror:T,luaL_buffinit:E,luaL_checkinteger:D,luaL_checkoption:O,luaL_checkstring:k,luaL_checktype:A,luaL_error:j,luaL_execresult:M,luaL_fileresult:N,luaL_newlib:ee,luaL_optinteger:P,luaL_optlstring:te,luaL_optstring:F,luaL_pushresult:ne}=_0(),{luastring_eq:re,to_jsstring:ie,to_luastring:I}=C1(),L=I(`aAbBcCdDeFhHIjklmMnpPrRStTuUwWxXyYzZ%`),R=function(e,t,n){p(e,n),v(e,-2,I(t,!0))},ae=function(e,t,n){R(e,`sec`,n?t.getUTCSeconds():t.getSeconds()),R(e,`min`,n?t.getUTCMinutes():t.getMinutes()),R(e,`hour`,n?t.getUTCHours():t.getHours()),R(e,`day`,n?t.getUTCDate():t.getDate()),R(e,`month`,(n?t.getUTCMonth():t.getMonth())+1),R(e,`year`,n?t.getUTCFullYear():t.getFullYear()),R(e,`wday`,(n?t.getUTCDay():t.getDay())+1),R(e,`yday`,Math.floor((t-new Date(t.getFullYear(),0,0))/864e5))},z=(2**53-1)/2,oe=function(e,t,r,i){let a=o(e,-1,I(t,!0)),s=x(e,-1);if(s===!1){if(a!==n)return j(e,I(`field '%s' is not an integer`),t);if(r<0)return j(e,I(`field '%s' missing in date table`),t);s=r}else{if(!(-z<=s&&s<=z))return j(e,I(`field '%s' is out-of-bound`),t);s-=i}return l(e,1),s},se={days:[`Sunday`,`Monday`,`Tuesday`,`Wednesday`,`Thursday`,`Friday`,`Saturday`].map(e=>I(e)),shortDays:[`Sun`,`Mon`,`Tue`,`Wed`,`Thu`,`Fri`,`Sat`].map(e=>I(e)),months:[`January`,`February`,`March`,`April`,`May`,`June`,`July`,`August`,`September`,`October`,`November`,`December`].map(e=>I(e)),shortMonths:[`Jan`,`Feb`,`Mar`,`Apr`,`May`,`Jun`,`Jul`,`Aug`,`Sep`,`Oct`,`Nov`,`Dec`].map(e=>I(e)),AM:I(`AM`),PM:I(`PM`),am:I(`am`),pm:I(`pm`),formats:{c:I(`%a %b %e %H:%M:%S %Y`),D:I(`%m/%d/%y`),F:I(`%Y-%m-%d`),R:I(`%H:%M`),r:I(`%I:%M:%S %p`),T:I(`%H:%M:%S`),X:I(`%T`),x:I(`%D`)}},ce=function(e,t){let n=e.getDay();t===`monday`&&(n===0?n=6:n--);let r=(e-new Date(e.getFullYear(),0,1))/864e5;return Math.floor((r+7-n)/7)},le=function(e,t,n){t<10&&C(e,n),w(e,I(String(t)))},ue=function(e,t,n,r){let i=0;for(;i<n.length;)if(n[i]!==37)C(t,n[i++]);else{i++;let a=de(e,n,i);switch(n[i]){case 37:C(t,37);break;case 65:w(t,se.days[r.getDay()]);break;case 66:w(t,se.months[r.getMonth()]);break;case 67:le(t,Math.floor(r.getFullYear()/100),48);break;case 68:ue(e,t,se.formats.D,r);break;case 70:ue(e,t,se.formats.F,r);break;case 72:le(t,r.getHours(),48);break;case 73:le(t,(r.getHours()+11)%12+1,48);break;case 77:le(t,r.getMinutes(),48);break;case 80:w(t,r.getHours()<12?se.am:se.pm);break;case 82:ue(e,t,se.formats.R,r);break;case 83:le(t,r.getSeconds(),48);break;case 84:ue(e,t,se.formats.T,r);break;case 85:le(t,ce(r,`sunday`),48);break;case 87:le(t,ce(r,`monday`),48);break;case 88:ue(e,t,se.formats.X,r);break;case 89:w(t,I(String(r.getFullYear())));break;case 90:{let e=r.toString().match(/\(([\w\s]+)\)/);e&&w(t,I(e[1]));break}case 97:w(t,se.shortDays[r.getDay()]);break;case 98:case 104:w(t,se.shortMonths[r.getMonth()]);break;case 99:ue(e,t,se.formats.c,r);break;case 100:le(t,r.getDate(),48);break;case 101:le(t,r.getDate(),32);break;case 106:{let e=Math.floor((r-new Date(r.getFullYear(),0,1))/864e5);e<100&&(e<10&&C(t,48),C(t,48)),w(t,I(String(e)));break}case 107:le(t,r.getHours(),32);break;case 108:le(t,(r.getHours()+11)%12+1,32);break;case 109:le(t,r.getMonth()+1,48);break;case 110:C(t,10);break;case 112:w(t,r.getHours()<12?se.AM:se.PM);break;case 114:ue(e,t,se.formats.r,r);break;case 115:w(t,I(String(Math.floor(r/1e3))));break;case 116:C(t,8);break;case 117:{let e=r.getDay();w(t,I(String(e===0?7:e)));break}case 119:w(t,I(String(r.getDay())));break;case 120:ue(e,t,se.formats.x,r);break;case 121:le(t,r.getFullYear()%100,48);break;case 122:{let e=r.getTimezoneOffset();e>0?C(t,45):(e=-e,C(t,43)),le(t,Math.floor(e/60),48),le(t,e%60,48)}}i+=a}},de=function(e,t,n){let r=L,i=0,a=1;for(;i<r.length&&a<=t.length-n;i+=a)if(r[i]===124)a++;else if(re(t.subarray(n,n+a),r.subarray(i,i+a)))return a;T(e,1,d(e,I(`invalid conversion specifier '%%%s'`),t))},fe=function(e){let t=te(e,1,`%c`),n=c(e,2)?new Date:new Date(me(e,2)*1e3),r=!1,i=0;if(t[i]===33&&(r=!0,i++),t[i]===42&&t[i+1]===116)a(e,0,9),ae(e,n,r);else{let r=new Uint8Array(4);r[0]=37;let i=new S;E(e,i),ue(e,i,t,n),ne(i)}return 1},pe=function(e){let t;return c(e,1)?t=new Date:(A(e,1,r),y(e,1),t=new Date(oe(e,`year`,-1,0),oe(e,`month`,-1,1),oe(e,`day`,-1,0),oe(e,`hour`,12,0),oe(e,`min`,0,0),oe(e,`sec`,0,0)),ae(e,t)),p(e,Math.floor(t/1e3)),1},me=function(e,t){return D(e,t)},B=function(e){return g(e,me(e,1)-me(e,2)),1},he=[`all`,`collate`,`ctype`,`monetary`,`numeric`,`time`].map(e=>I(e)),ge=I(`C`),_e=I(`POSIX`),V={date:fe,difftime:B,setlocale:function(e){let t=F(e,1,null);return O(e,2,`all`,he),_(e,t===null||t.length==0||re(t,ge)||re(t,_e)?ge:null),1},time:pe};if(typeof process>`u`)V.clock=function(e){return g(e,performance.now()/1e3),1};else{let e=(b1(),f(u1)),t=(b1(),f(u1)),n=(b1(),f(u1));V.exit=function(e){let t;return t=s(e,1)?+!b(e,1):P(e,1,0),b(e,2)&&i(e),e&&process.exit(t),0},V.getenv=function(e){let t=k(e,1);return t=ie(t),Object.prototype.hasOwnProperty.call({},t)?m(e,{}[t]):h(e),1},V.clock=function(e){return g(e,process.uptime()),1};let r=function(){return t.tmpNameSync()};V.remove=function(t){let n=k(t,1);try{e.unlinkSync(n)}catch(r){if(r.code===`EISDIR`)try{e.rmdirSync(n)}catch(e){return N(t,!1,n,e)}else return N(t,!1,n,r)}return N(t,!0)},V.rename=function(t){let n=k(t,1),r=k(t,2);try{e.renameSync(n,r)}catch(e){return N(t,!1,!1,e)}return N(t,!0)},V.tmpname=function(e){let t=r();return t?(_(e,I(t)),1):j(e,I(`unable to generate a unique filename`))},V.execute=function(e){let t=F(e,1,null);if(t!==null){t=ie(t);try{n.execSync(t,{stdio:[process.stdin,process.stdout,process.stderr]})}catch(t){return M(e,t)}return M(e,null)}return u(e,1),1}}var ve=function(e){return ee(e,V),1};t.exports.luaopen_os=ve})),C0=s((e=>{var t;(function(){var n={not_string:/[^s]/,not_bool:/[^t]/,not_type:/[^T]/,not_primitive:/[^v]/,number:/[diefg]/,numeric_arg:/[bcdiefguxX]/,json:/[j]/,not_json:/[^j]/,text:/^[^\x25]+/,modulo:/^\x25{2}/,placeholder:/^\x25(?:([1-9]\d*)\$|\(([^)]+)\))?(\+)?(0|'[^$])?(-)?(\d+)?(?:\.(\d+))?([b-gijostTuvxX])/,key:/^([a-z_][a-z_\d]*)/i,key_access:/^\.([a-z_][a-z_\d]*)/i,index_access:/^\[(\d+)\]/,sign:/^[+-]/};function r(e){return a(s(e),arguments)}function i(e,t){return r.apply(null,[e].concat(t||[]))}function a(e,t){for(var i=1,a=e.length,o,s=``,c=0,l,u,d,f,p,m,h;c<a;c++)if(typeof e[c]==`string`)s+=e[c];else if(typeof e[c]==`object`){if((u=e[c]).keys)for(o=t[i],l=0;l<u.keys.length;l++){if(o==null)throw Error(r(`[sprintf] Cannot access property "%s" of undefined value "%s"`,u.keys[l],u.keys[l-1]));o=o[u.keys[l]]}else o=u.param_no?t[u.param_no]:t[i++];if(n.not_type.test(u.type)&&n.not_primitive.test(u.type)&&o instanceof Function&&(o=o()),n.numeric_arg.test(u.type)&&typeof o!=`number`&&isNaN(o))throw TypeError(r(`[sprintf] expecting number but found %T`,o));switch(n.number.test(u.type)&&(m=o>=0),u.type){case`b`:o=parseInt(o,10).toString(2);break;case`c`:o=String.fromCharCode(parseInt(o,10));break;case`d`:case`i`:o=parseInt(o,10);break;case`j`:o=JSON.stringify(o,null,u.width?parseInt(u.width):0);break;case`e`:o=u.precision?parseFloat(o).toExponential(u.precision):parseFloat(o).toExponential();break;case`f`:o=u.precision?parseFloat(o).toFixed(u.precision):parseFloat(o);break;case`g`:o=u.precision?String(Number(o.toPrecision(u.precision))):parseFloat(o);break;case`o`:o=(parseInt(o,10)>>>0).toString(8);break;case`s`:o=String(o),o=u.precision?o.substring(0,u.precision):o;break;case`t`:o=String(!!o),o=u.precision?o.substring(0,u.precision):o;break;case`T`:o=Object.prototype.toString.call(o).slice(8,-1).toLowerCase(),o=u.precision?o.substring(0,u.precision):o;break;case`u`:o=parseInt(o,10)>>>0;break;case`v`:o=o.valueOf(),o=u.precision?o.substring(0,u.precision):o;break;case`x`:o=(parseInt(o,10)>>>0).toString(16);break;case`X`:o=(parseInt(o,10)>>>0).toString(16).toUpperCase()}n.json.test(u.type)?s+=o:(n.number.test(u.type)&&(!m||u.sign)?(h=m?`+`:`-`,o=o.toString().replace(n.sign,``)):h=``,f=u.pad_char?u.pad_char===`0`?`0`:u.pad_char.charAt(1):` `,p=u.width-(h+o).length,d=u.width&&p>0?f.repeat(p):``,s+=u.align?h+o+d:f===`0`?h+d+o:d+h+o)}return s}var o=Object.create(null);function s(e){if(o[e])return o[e];for(var t=e,r,i=[],a=0;t;){if((r=n.text.exec(t))!==null)i.push(r[0]);else if((r=n.modulo.exec(t))!==null)i.push(`%`);else if((r=n.placeholder.exec(t))!==null){if(r[2]){a|=1;var s=[],c=r[2],l=[];if((l=n.key.exec(c))!==null)for(s.push(l[1]);(c=c.substring(l[0].length))!==``;)if((l=n.key_access.exec(c))!==null)s.push(l[1]);else if((l=n.index_access.exec(c))!==null)s.push(l[1]);else throw SyntaxError(`[sprintf] failed to parse named argument key`);else throw SyntaxError(`[sprintf] failed to parse named argument key`);r[2]=s}else a|=2;if(a===3)throw Error(`[sprintf] mixing positional and named placeholders is not (yet) supported`);i.push({placeholder:r[0],param_no:r[1],keys:r[2],sign:r[3],pad_char:r[4],align:r[5],width:r[6],precision:r[7],type:r[8]})}else throw SyntaxError(`[sprintf] unexpected placeholder`);t=t.substring(r[0].length)}return o[e]=i}e!==void 0&&(e.sprintf=r,e.vsprintf=i),typeof window<`u`&&(window.sprintf=r,window.vsprintf=i,typeof t==`function`&&t.amd&&t(function(){return{sprintf:r,vsprintf:i}}))})()})),w0=s(((e,t)=>{var{sprintf:n}=C0(),{LUA_INTEGER_FMT:r,LUA_INTEGER_FRMLEN:i,LUA_MININTEGER:a,LUA_NUMBER_FMT:o,LUA_NUMBER_FRMLEN:s,frexp:c,lua_getlocaledecpoint:l}=x1(),{LUA_TBOOLEAN:u,LUA_TFUNCTION:d,LUA_TNIL:f,LUA_TNUMBER:p,LUA_TSTRING:m,LUA_TTABLE:h,lua_call:g,lua_createtable:_,lua_dump:v,lua_gettable:y,lua_gettop:b,lua_isinteger:x,lua_isstring:S,lua_pop:C,lua_pushcclosure:w,lua_pushinteger:T,lua_pushlightuserdata:E,lua_pushliteral:D,lua_pushlstring:O,lua_pushnil:k,lua_pushnumber:A,lua_pushstring:j,lua_pushvalue:M,lua_remove:N,lua_setfield:ee,lua_setmetatable:P,lua_settop:te,lua_toboolean:F,lua_tointeger:ne,lua_tonumber:re,lua_tostring:ie,lua_touserdata:I,lua_type:L,lua_upvalueindex:R}=g0(),{luaL_Buffer:ae,luaL_addchar:z,luaL_addlstring:oe,luaL_addsize:se,luaL_addstring:ce,luaL_addvalue:le,luaL_argcheck:ue,luaL_argerror:de,luaL_buffinit:fe,luaL_buffinitsize:pe,luaL_checkinteger:me,luaL_checknumber:B,luaL_checkstack:he,luaL_checkstring:ge,luaL_checktype:_e,luaL_error:V,luaL_newlib:ve,luaL_optinteger:ye,luaL_optstring:be,luaL_prepbuffsize:xe,luaL_pushresult:Se,luaL_pushresultsize:Ce,luaL_tolstring:we,luaL_typename:Te}=_0(),Ee=iv(),{luastring_eq:H,luastring_indexOf:et,to_jsstring:tt,to_luastring:U}=C1(),nt=37,rt=32,it=0x7fffffff,at=function(e){let t=et(e,0);return t>-1?t:e.length},ot=function(e,t){return e>=0?e:0-e>t?0:t+e+1},st=function(e){let t=ge(e,1),n=t.length,r=ot(me(e,2),n),i=ot(ye(e,3,-1),n);return r<1&&(r=1),i>n&&(i=n),r<=i?j(e,t.subarray(r-1,r-1+(i-r+1))):D(e,``),1},W=function(e){return T(e,ge(e,1).length),1},ct=function(e){let t=b(e),n=new ae,r=pe(e,n,t);for(let n=1;n<=t;n++){let t=me(e,n);ue(e,t>=0&&t<=255,`value out of range`),r[n-1]=t}return Ce(n,t),1},lt=function(e,t,n,r){return oe(r,t,n),0},ut=function(e){let t=new ae,n=F(e,2);return _e(e,1,d),te(e,1),fe(e,t),v(e,lt,t,n)===0?(Se(t),1):V(e,U(`unable to dump given function`))},dt=s.length+1,ft=1,pt=function(e){if(Object.is(e,1/0))return U(`inf`);if(Object.is(e,-1/0))return U(`-inf`);if(Number.isNaN(e))return U(`nan`);if(e===0){let t=n(o+`x0p+0`,e);return Object.is(e,-0)&&(t=`-`+t),U(t)}{let t=``,r=c(e),i=r[0],a=r[1];return i<0&&(t+=`-`,i=-i),t+=`0x`,t+=(i*2).toString(16),a-=ft,t+=n(`p%+d`,a),U(t)}},mt=function(e,t,n){let r=pt(n);if(t[dt]===65)for(let e=0;e<r.length;e++){let t=r[e];t>=97&&(r[e]=t&223)}else t[dt]!==97&&V(e,U(`modifiers for format '%%a'/'%%A' not implemented`));return r},ht=U(`-+ #0`),gt=e=>97<=e&&e<=122||65<=e&&e<=90,_t=e=>48<=e&&e<=57,vt=e=>0<=e&&e<=31||e===127,yt=e=>33<=e&&e<=126,bt=e=>97<=e&&e<=122,xt=e=>65<=e&&e<=90,St=e=>97<=e&&e<=122||65<=e&&e<=90||48<=e&&e<=57,Ct=e=>yt(e)&&!St(e),wt=e=>e===32||e>=9&&e<=13,G=e=>48<=e&&e<=57||65<=e&&e<=70||97<=e&&e<=102,Tt=function(e,t,n){z(e,34);let r=0;for(;n--;){if(t[r]===34||t[r]===92||t[r]===10)z(e,92),z(e,t[r]);else if(vt(t[r])){let n=``+t[r];_t(t[r+1])&&(n=(`000`+n).slice(-3)),ce(e,U(`\\`+n))}else z(e,t[r]);r++}z(e,34)},Et=function(e){if(et(e,46)<0){let t=et(e,l());t&&(e[t]=46)}},en=function(e,t,o){switch(L(e,o)){case m:{let n=ie(e,o);Tt(t,n,n.length);break}case p:{let s;if(x(e,o)){let t=ne(e,o);s=U(n(t===a?`0x%`+i+`x`:r,t))}else{let t=re(e,o);s=mt(e,U(`%${i}a`),t),Et(s)}ce(t,s);break}case f:case u:we(e,o),le(t);break;default:de(e,o,U(`value has no literal form`))}},tn=function(e,t,n,r){let i=n;for(;t[i]!==0&&et(ht,t[i])>=0;)i++;i-n>=ht.length&&V(e,U(`invalid format (repeated flags)`)),_t(t[i])&&i++,_t(t[i])&&i++,t[i]===46&&(i++,_t(t[i])&&i++,_t(t[i])&&i++),_t(t[i])&&V(e,U(`invalid format (width or precision too long)`)),r[0]=37;for(let e=0;e<i-n+1;e++)r[e+1]=t[n+e];return i},nn=function(e,t){let n=e.length,r=t.length,i=e[n-1];for(let i=0;i<r;i++)e[i+n-1]=t[i];e[n+r-1]=i},rn=function(e){let t=b(e),r=1,a=ge(e,r),o=0,s=new ae;for(fe(e,s);o<a.length;)if(a[o]!==nt)z(s,a[o++]);else if(a[++o]===nt)z(s,a[o++]);else{let c=[];switch(++r>t&&de(e,r,U(`no value`)),o=tn(e,a,o,c),String.fromCharCode(a[o++])){case`c`:z(s,me(e,r));break;case`d`:case`i`:case`o`:case`u`:case`x`:case`X`:{let t=me(e,r);nn(c,U(i,!0)),ce(s,U(n(String.fromCharCode(...c),t)));break}case`a`:case`A`:nn(c,U(i,!0)),ce(s,mt(e,c,B(e,r)));break;case`e`:case`E`:case`f`:case`g`:case`G`:{let t=B(e,r);nn(c,U(i,!0)),ce(s,U(n(String.fromCharCode(...c),t)));break}case`q`:en(e,s,r);break;case`s`:{let t=we(e,r);c.length<=2||c[2]===0?le(s):(ue(e,t.length===at(t),r,`string contains zeros`),et(c,46)<0&&t.length>=100?le(s):(ce(s,U(n(String.fromCharCode(...c),tt(t)))),C(e,1)));break}default:return V(e,U(`invalid option '%%%c' to 'format'`),a[o-1])}}return Se(s),1},an=0,on=16,sn=4,cn=8,ln=255,un=8,dn=class{constructor(e){this.L=e,this.islittle=!0,this.maxalign=1}},fn=0,pn=1,mn=2,hn=3,gn=4,_n=5,vn=6,yn=7,bn=8,xn=_t,Sn=function(e,t){if(e.off>=e.s.length||!xn(e.s[e.off]))return t;{let t=0;do t=t*10+(e.s[e.off++]-48);while(e.off<e.s.length&&xn(e.s[e.off])&&t<=214748363.8);return t}},Cn=function(e,t,n){let r=Sn(t,n);return(r>on||r<=0)&&V(e.L,U(`integral size (%d) out of limits [1,%d]`),r,on),r},wn=function(e,t){let n={opt:t.s[t.off++],size:0};switch(n.opt){case 98:return n.size=1,n.opt=fn,n;case 66:return n.size=1,n.opt=pn,n;case 104:return n.size=2,n.opt=fn,n;case 72:return n.size=2,n.opt=pn,n;case 108:return n.size=4,n.opt=fn,n;case 76:return n.size=4,n.opt=pn,n;case 106:return n.size=4,n.opt=fn,n;case 74:case 84:return n.size=4,n.opt=pn,n;case 102:return n.size=4,n.opt=mn,n;case 100:case 110:return n.size=8,n.opt=mn,n;case 105:return n.size=Cn(e,t,4),n.opt=fn,n;case 73:return n.size=Cn(e,t,4),n.opt=pn,n;case 115:return n.size=Cn(e,t,4),n.opt=gn,n;case 99:return n.size=Sn(t,-1),n.size===-1&&V(e.L,U(`missing size for format option 'c'`)),n.opt=hn,n;case 122:return n.opt=_n,n;case 120:return n.size=1,n.opt=vn,n;case 88:return n.opt=yn,n;case 32:break;case 60:e.islittle=!0;break;case 62:e.islittle=!1;break;case 61:e.islittle=!0;break;case 33:e.maxalign=Cn(e,t,un);break;default:V(e.L,U(`invalid format option '%c'`),n.opt)}return n.opt=bn,n},Tn=function(e,t,n){let r={opt:NaN,size:NaN,ntoalign:NaN},i=wn(e,n);r.size=i.size,r.opt=i.opt;let a=r.size;if(r.opt===yn){if(n.off>=n.s.length||n.s[n.off]===0)de(e.L,1,U(`invalid next option for option 'X'`));else{let t=wn(e,n);a=t.size,((t=t.opt)===hn||a===0)&&de(e.L,1,U(`invalid next option for option 'X'`))}}return a<=1||r.opt===hn?r.ntoalign=0:(a>e.maxalign&&(a=e.maxalign),a&a-1&&de(e.L,1,U(`format asks for alignment not power of 2`)),r.ntoalign=a-(t&a-1)&a-1),r},En=function(e,t,n,r,i){let a=xe(e,r);a[n?0:r-1]=t&ln;for(let e=1;e<r;e++)t>>=cn,a[n?e:r-1-e]=t&ln;if(i&&r>sn)for(let e=sn;e<r;e++)a[n?e:r-1-e]=ln;se(e,r)},er=function(e){let t=new ae,n=new dn(e),r={s:ge(e,1),off:0},i=1,a=0;for(k(e),fe(e,t);r.off<r.s.length;){let o=Tn(n,a,r),s=o.opt,c=o.size,l=o.ntoalign;for(a+=l+c;l-->0;)z(t,an);switch(i++,s){case fn:{let r=me(e,i);if(c<sn){let t=1<<c*8-1;ue(e,-t<=r&&r<t,i,`integer overflow`)}En(t,r,n.islittle,c,r<0);break}case pn:{let r=me(e,i);c<sn&&ue(e,r>>>0<1<<c*cn,i,`unsigned overflow`),En(t,r>>>0,n.islittle,c,!1);break}case mn:{let r=xe(t,c),a=B(e,i),o=new DataView(r.buffer,r.byteOffset,r.byteLength);c===4?o.setFloat32(0,a,n.islittle):o.setFloat64(0,a,n.islittle),se(t,c);break}case hn:{let n=ge(e,i),r=n.length;for(ue(e,r<=c,i,`string longer than given size`),oe(t,n,r);r++<c;)z(t,an);break}case gn:{let r=ge(e,i),o=r.length;ue(e,c>=4||o<1<<c*cn,i,`string length does not fit in given size`),En(t,o,n.islittle,c,0),oe(t,r,o),a+=o;break}case _n:{let n=ge(e,i),r=n.length;ue(e,et(n,0)<0,i,`strings contains zeros`),oe(t,n,r),z(t,0),a+=r+1;break}case vn:z(t,an);case yn:case bn:i--}}return Se(t),1},tr=function(e){let t=ge(e,1),n=t.length,r=new Uint8Array(n);for(let e=0;e<n;e++)r[e]=t[n-1-e];return j(e,r),1},nr=function(e){let t=ge(e,1),n=t.length,r=new Uint8Array(n);for(let e=0;e<n;e++){let n=t[e];xt(n)&&(n|=32),r[e]=n}return j(e,r),1},rr=function(e){let t=ge(e,1),n=t.length,r=new Uint8Array(n);for(let e=0;e<n;e++){let n=t[e];bt(n)&&(n&=223),r[e]=n}return j(e,r),1},ir=function(e){let t=ge(e,1),n=t.length,r=me(e,2),i=be(e,3,``),a=i.length;if(r<=0)D(e,``);else if(n+a<n||n+a>it/r)return V(e,U(`resulting string too large`));else{let o=r*n+(r-1)*a,s=new ae,c=pe(e,s,o),l=0;for(;r-->1;)c.set(t,l),l+=n,a>0&&(c.set(i,l),l+=a);c.set(t,l),Ce(s,o)}return 1},ar=function(e){let t=ge(e,1),n=t.length,r=ot(ye(e,2,1),n),i=ot(ye(e,3,r),n);if(r<1&&(r=1),i>n&&(i=n),r>i)return 0;if(i-r>=2**53-1)return V(e,`string slice too long`);let a=i-r+1;he(e,a,`string slice too long`);for(let n=0;n<a;n++)T(e,t[r+n-1]);return a},or=function(e){let t=new dn(e),n={s:ge(e,1),off:0},r=0;for(;n.off<n.s.length;){let i=Tn(t,r,n),a=i.opt,o=i.size,s=i.ntoalign;switch(o+=s,ue(e,r<=it-o,1,`format result too large`),r+=o,a){case gn:case _n:de(e,1,`variable-length format`)}}return T(e,r),1},sr=function(e,t,n,r,i){let a=0,o=r<=sn?r:sn;for(let e=o-1;e>=0;e--)a<<=cn,a|=t[n?e:r-1-e];if(r<sn){if(i){let e=1<<r*cn-1;a=(a^e)-e}}else if(r>sn){let s=!i||a>=0?0:ln;for(let i=o;i<r;i++)t[n?i:r-1-i]!==s&&V(e,U(`%d-byte integer does not fit into Lua Integer`),r)}return a},cr=function(e,t,n,r){Ee.lua_assert(t.length>=r);let i=new DataView(new ArrayBuffer(r));for(let e=0;e<r;e++)i.setUint8(e,t[e]);return r==4?i.getFloat32(0,n):i.getFloat64(0,n)},lr=function(e){let t=new dn(e),n={s:ge(e,1),off:0},r=ge(e,2),i=r.length,a=ot(ye(e,3,1),i)-1,o=0;for(ue(e,a<=i&&a>=0,3,`initial position out of string`);n.off<n.s.length;){let s=Tn(t,a,n),c=s.opt,l=s.size,u=s.ntoalign;switch(a+u+l>i&&de(e,2,U(`data string too short`)),a+=u,he(e,2,`too many results`),o++,c){case fn:case pn:T(e,sr(e,r.subarray(a),t.islittle,l,c===fn));break;case mn:A(e,cr(e,r.subarray(a),t.islittle,l));break;case hn:j(e,r.subarray(a,a+l));break;case gn:{let n=sr(e,r.subarray(a),t.islittle,l,0);ue(e,a+n+l<=i,2,`data string too short`),j(e,r.subarray(a+l,a+l+n)),a+=n;break}case _n:{let t=et(r,0,a);t===-1&&(t=r.length-a),j(e,r.subarray(a,t)),a=t+1;break}case yn:case vn:case bn:o--}a+=l}return T(e,a+1),o+1},ur=-1,dr=-2,fr=200,pr=U(`^$*+?.([%-`),mr=class{constructor(e){this.src=null,this.src_init=null,this.src_end=null,this.p=null,this.p_end=null,this.L=e,this.matchdepth=NaN,this.level=NaN,this.capture=[]}},hr=function(e,t){return(t-=49)<0||t>=e.level||e.capture[t].len===ur?V(e.L,U(`invalid capture index %%%d`),t+1):t},gr=function(e){let t=e.level;for(t--;t>=0;t--)if(e.capture[t].len===ur)return t;return V(e.L,U(`invalid pattern capture`))},_r=function(e,t){switch(e.p[t++]){case nt:return t===e.p_end&&V(e.L,U(`malformed pattern (ends with '%%')`)),t+1;case 91:e.p[t]===94&&t++;do t===e.p_end&&V(e.L,U(`malformed pattern (missing ']')`)),e.p[t++]===nt&&t<e.p_end&&t++;while(e.p[t]!==93);return t+1;default:return t}},vr=function(e,t){switch(t){case 97:return gt(e);case 65:return!gt(e);case 99:return vt(e);case 67:return!vt(e);case 100:return _t(e);case 68:return!_t(e);case 103:return yt(e);case 71:return!yt(e);case 108:return bt(e);case 76:return!bt(e);case 112:return Ct(e);case 80:return!Ct(e);case 115:return wt(e);case 83:return!wt(e);case 117:return xt(e);case 85:return!xt(e);case 119:return St(e);case 87:return!St(e);case 120:return G(e);case 88:return!G(e);case 122:return e===0;case 90:return e!==0;default:return t===e}},yr=function(e,t,n,r){let i=!0;for(e.p[n+1]===94&&(i=!1,n++);++n<r;)if(e.p[n]===nt){if(n++,vr(t,e.p[n]))return i}else if(e.p[n+1]===45&&n+2<r){if(n+=2,e.p[n-2]<=t&&t<=e.p[n])return i}else if(e.p[n]===t)return i;return!i},br=function(e,t,n,r){if(t>=e.src_end)return!1;{let i=e.src[t];switch(e.p[n]){case 46:return!0;case nt:return vr(i,e.p[n+1]);case 91:return yr(e,i,n,r-1);default:return e.p[n]===i}}},xr=function(e,t,n){if(n>=e.p_end-1&&V(e.L,U(`malformed pattern (missing arguments to '%%b'`)),e.src[t]!==e.p[n])return null;{let r=e.p[n],i=e.p[n+1],a=1;for(;++t<e.src_end;)if(e.src[t]===i){if(--a===0)return t+1}else e.src[t]===r&&a++}return null},Sr=function(e,t,n,r){let i=0;for(;br(e,t+i,n,r);)i++;for(;i>=0;){let n=ti(e,t+i,r+1);if(n)return n;i--}return null},Cr=function(e,t,n,r){for(;;){let i=ti(e,t,r+1);if(i!==null)return i;if(br(e,t,n,r))t++;else return null}},wr=function(e,t,n,r){let i=e.level,a;return i>=rt&&V(e.L,U(`too many captures`)),e.capture[i]=e.capture[i]?e.capture[i]:{},e.capture[i].init=t,e.capture[i].len=r,e.level=i+1,(a=ti(e,t,n))===null&&e.level--,a},Tr=function(e,t,n){let r=gr(e),i;return e.capture[r].len=t-e.capture[r].init,(i=ti(e,t,n))===null&&(e.capture[r].len=ur),i},Er=function(e,t,n,r,i){return H(e.subarray(t,t+i),n.subarray(r,r+i))},ei=function(e,t,n){n=hr(e,n);let r=e.capture[n].len;return e.src_end-t>=r&&Er(e.src,e.capture[n].init,e.src,t,r)?t+r:null},ti=function(e,t,n){let r=!1,i=!0;for(e.matchdepth--===0&&V(e.L,U(`pattern too complex`));i||r;)if(i=!1,n!==e.p_end)switch(r?void 0:e.p[n]){case 40:t=e.p[n+1]===41?wr(e,t,n+2,dr):wr(e,t,n+1,ur);break;case 41:t=Tr(e,t,n+1);break;case 36:if(n+1!==e.p_end){r=!0;break}t=e.src.length-t===0?t:null;break;case nt:switch(e.p[n+1]){case 98:(t=xr(e,t,n+2))!==null&&(n+=4,i=!0);break;case 102:{n+=2,e.p[n]!==91&&V(e.L,U(`missing '[' after '%%f' in pattern`));let r=_r(e,n);if(!yr(e,t===e.src_init?0:e.src[t-1],n,r-1)&&yr(e,t===e.src_end?0:e.src[t],n,r-1)){n=r,i=!0;break}t=null;break}case 48:case 49:case 50:case 51:case 52:case 53:case 54:case 55:case 56:case 57:(t=ei(e,t,e.p[n+1]))!==null&&(n+=2,i=!0);break;default:r=!0}break;default:{r=!1;let a=_r(e,n);if(br(e,t,n,a))switch(e.p[a]){case 63:{let r;(r=ti(e,t+1,a+1))===null?(n=a+1,i=!0):t=r;break}case 43:t++;case 42:t=Sr(e,t,n,a);break;case 45:t=Cr(e,t,n,a);break;default:t++,n=a,i=!0}else{if(e.p[a]===42||e.p[a]===63||e.p[a]===45){n=a+1,i=!0;break}t=null}}}return e.matchdepth++,t},ni=function(e,t,n,r){if(t>=e.level)t===0?O(e.L,e.src.subarray(n,r),r-n):V(e.L,U(`invalid capture index %%%d`),t+1);else{let n=e.capture[t].len;n===ur&&V(e.L,U(`unfinished capture`)),n===dr?T(e.L,e.capture[t].init-e.src_init+1):O(e.L,e.src.subarray(e.capture[t].init),n)}},ri=function(e,t,n){let r=e.level===0&&t!=null?1:e.level;he(e.L,r,`too many captures`);for(let i=0;i<r;i++)ni(e,i,t,n);return r},ii=function(e,t){for(let n=0;n<t;n++)if(et(pr,e[n])!==-1)return!1;return!0},ai=function(e,t,n,r,i,a){e.L=t,e.matchdepth=fr,e.src=n,e.src_init=0,e.src_end=r,e.p=i,e.p_end=a},oi=function(e){e.level=0,Ee.lua_assert(e.matchdepth===fr)},si=function(e,t,n){var r=n>>>0,i=t.length;if(i===0)return r;for(;(r=e.indexOf(t[0],r))!==-1;r++)if(H(e.subarray(r,r+i),t))return r;return-1},ci=function(e,t){let n=ge(e,1),r=ge(e,2),i=n.length,a=r.length,o=ot(ye(e,3,1),i);if(o<1)o=1;else if(o>i+1)return k(e),1;if(t&&(F(e,4)||ii(r,a))){let t=si(n.subarray(o-1),r,0);if(t>-1)return T(e,o+t),T(e,o+t+a-1),2}else{let s=new mr(e),c=o-1,l=r[0]===94;l&&(r=r.subarray(1),a--),ai(s,e,n,i,r,a);do{let n;if(oi(s),(n=ti(s,c,0))!==null)return t?(T(e,c+1),T(e,n),ri(s,null,0)+2):ri(s,c,n)}while(c++<s.src_end&&!l)}return k(e),1},li=function(e){return ci(e,1)},ui=function(e){return ci(e,0)},di=class{constructor(){this.src=NaN,this.p=NaN,this.lastmatch=NaN,this.ms=new mr}},fi=function(e){let t=I(e,R(3));t.ms.L=e;for(let e=t.src;e<=t.ms.src_end;e++){oi(t.ms);let n;if((n=ti(t.ms,e,t.p))!==null&&n!==t.lastmatch)return t.src=t.lastmatch=n,ri(t.ms,e,n)}return 0},pi=function(e){let t=ge(e,1),n=ge(e,2),r=t.length,i=n.length;te(e,2);let a=new di;return E(e,a),ai(a.ms,e,t,r,n,i),a.src=0,a.p=0,a.lastmatch=null,w(e,fi,3),1},mi=function(e,t,n,r){let i=e.L,a=ie(i,3),o=a.length;for(let s=0;s<o;s++)a[s]===nt?(s++,_t(a[s])?a[s]===48?oe(t,e.src.subarray(n,r),r-n):(ni(e,a[s]-49,n,r),we(i,-1),N(i,-2),le(t)):(a[s]!==nt&&V(i,U(`invalid use of '%c' in replacement string`),nt),z(t,a[s]))):z(t,a[s])},hi=function(e,t,n,r,i){let a=e.L;switch(i){case d:M(a,3),g(a,ri(e,n,r),1);break;case h:ni(e,0,n,r),y(a,3);break;default:mi(e,t,n,r);return}F(a,-1)?S(a,-1)||V(a,U(`invalid replacement value (a %s)`),Te(a,-1)):(C(a,1),O(a,e.src.subarray(n,r),r-n)),le(t)},gi={byte:ar,char:ct,dump:ut,find:li,format:rn,gmatch:pi,gsub:function(e){let t=ge(e,1),n=t.length,r=ge(e,2),i=r.length,a=null,o=L(e,3),s=ye(e,4,n+1),c=r[0]===94,l=0,u=new mr(e),f=new ae;for(ue(e,o===p||o===m||o===d||o===h,3,`string/function/table expected`),fe(e,f),c&&(r=r.subarray(1),i--),ai(u,e,t,n,r,i),r=t=0;l<s;){let e;if(oi(u),(e=ti(u,t,r))!==null&&e!==a)l++,hi(u,f,t,e,o),t=a=e;else if(t<u.src_end)z(f,u.src[t++]);else break;if(c)break}return oe(f,u.src.subarray(t,u.src_end),u.src_end-t),Se(f),T(e,l),2},len:W,lower:nr,match:ui,pack:er,packsize:or,rep:ir,reverse:tr,sub:st,unpack:lr,upper:rr},_i=function(e){_(e,0,1),D(e,``),M(e,-2),P(e,-2),C(e,1),M(e,-2),ee(e,-2,U(`__index`,!0)),C(e,1)},vi=function(e){return ve(e,gi),_i(e),1};t.exports.luaopen_string=vi})),T0=s(((e,t)=>{var{lua_gettop:n,lua_pushcfunction:r,lua_pushfstring:i,lua_pushinteger:a,lua_pushnil:o,lua_pushstring:s,lua_pushvalue:c,lua_setfield:l,lua_tointeger:u}=g0(),{luaL_Buffer:d,luaL_addvalue:f,luaL_argcheck:p,luaL_buffinit:m,luaL_checkinteger:h,luaL_checkstack:g,luaL_checkstring:_,luaL_error:v,luaL_newlib:y,luaL_optinteger:b,luaL_pushresult:x}=_0(),{luastring_of:S,to_luastring:C}=C1(),w=1114111,T=function(e){return(e&192)==128},E=function(e,t){return e>=0?e:0-e>t?0:t+e+1},D=[255,127,2047,65535],O=function(e,t){let n=e[t],r=0;if(n<128)r=n;else{let i=0;for(;n&64;){let a=e[t+ ++i];if((a&192)!=128)return null;r=r<<6|a&63,n<<=1}if(r|=(n&127)<<i*5,i>3||r>w||r<=D[i])return null;t+=i}return{code:r,pos:t+1}},k=function(e){let t=0,n=_(e,1),r=n.length,i=E(b(e,2,1),r),s=E(b(e,3,-1),r);for(p(e,1<=i&&--i<=r,2,`initial position out of string`),p(e,--s<r,3,`final position out of string`);i<=s;){let r=O(n,i);if(r===null)return o(e),a(e,i+1),2;i=r.pos,t++}return a(e,t),1},A=C(`%U`),j=function(e,t){let n=h(e,t);p(e,0<=n&&n<=w,t,`value out of range`),i(e,A,n)},M=function(e){let t=n(e);if(t===1)j(e,1);else{let n=new d;m(e,n);for(let r=1;r<=t;r++)j(e,r),f(n);x(n)}return 1},N=function(e){let t=_(e,1),n=h(e,2),r=n>=0?1:t.length+1;if(r=E(b(e,3,r),t.length),p(e,1<=r&&--r<=t.length,3,`position out of range`),n===0)for(;r>0&&T(t[r]);)r--;else if(T(t[r])&&v(e,`initial position is a continuation byte`),n<0)for(;n<0&&r>0;){do r--;while(r>0&&T(t[r]));n++}else for(n--;n>0&&r<t.length;){do r++;while(T(t[r]));n--}return n===0?a(e,r+1):o(e),1},ee=function(e){let t=_(e,1),n=E(b(e,2,1),t.length),r=E(b(e,3,n),t.length);if(p(e,n>=1,2,`out of range`),p(e,r<=t.length,3,`out of range`),n>r)return 0;if(r-n>=2**53-1)return v(e,`string slice too long`);let i=r-n+1;for(g(e,i,`string slice too long`),i=0,--n;n<r;){let r=O(t,n);if(r===null)return v(e,`invalid UTF-8 code`);a(e,r.code),n=r.pos,i++}return i},P=function(e){let t=_(e,1),n=t.length,r=u(e,2)-1;if(r<0)r=0;else if(r<n)for(r++;T(t[r]);)r++;if(r>=n)return 0;{let n=O(t,r);return n===null||T(t[n.pos])?v(e,C(`invalid UTF-8 code`)):(a(e,r+1),a(e,n.code),2)}},te={char:M,codepoint:ee,codes:function(e){return _(e,1),r(e,P),c(e,1),a(e,0),3},len:k,offset:N},F=S(91,0,45,127,194,45,244,93,91,128,45,191,93,42),ne=function(e){return y(e,te),s(e,F),l(e,-2,C(`charpattern`,!0)),1};t.exports.luaopen_utf8=ne})),E0=s(((e,t)=>{var{LUA_OPLT:n,LUA_TNUMBER:r,lua_compare:i,lua_gettop:a,lua_isinteger:o,lua_isnoneornil:s,lua_pushboolean:c,lua_pushinteger:l,lua_pushliteral:u,lua_pushnil:d,lua_pushnumber:f,lua_pushvalue:p,lua_setfield:m,lua_settop:h,lua_tointeger:g,lua_tointegerx:_,lua_type:v}=g0(),{luaL_argcheck:y,luaL_argerror:b,luaL_checkany:x,luaL_checkinteger:S,luaL_checknumber:C,luaL_error:w,luaL_newlib:T,luaL_optnumber:E}=_0(),{LUA_MAXINTEGER:D,LUA_MININTEGER:O,lua_numbertointeger:k}=x1(),{to_luastring:A}=C1(),j,M=function(){return j=0x41c64e6d*j+12345&0x7fffffff},N=function(e){(j=e|0)==0&&(j=1)},ee=function(e){let t,n,r=j===void 0?Math.random():M()/0x80000000;switch(a(e)){case 0:return f(e,r),1;case 1:t=1,n=S(e,1);break;case 2:t=S(e,1),n=S(e,2);break;default:return w(e,`wrong number of arguments`)}return y(e,t<=n,1,`interval is empty`),y(e,t>=0||n<=D+t,1,`interval too large`),r*=n-t+1,l(e,Math.floor(r)+t),1},P=function(e){return N(C(e,1)),M(),0},te=function(e){if(o(e,1)){let t=g(e,1);t<0&&(t=-t|0),l(e,t)}else f(e,Math.abs(C(e,1)));return 1},F=function(e){return f(e,Math.sin(C(e,1))),1},ne=function(e){return f(e,Math.cos(C(e,1))),1},re=function(e){return f(e,Math.tan(C(e,1))),1},ie=function(e){return f(e,Math.asin(C(e,1))),1},I=function(e){return f(e,Math.acos(C(e,1))),1},L=function(e){let t=C(e,1),n=E(e,2,1);return f(e,Math.atan2(t,n)),1},R=function(e){let t=_(e,1);return t===!1?(x(e,1),d(e)):l(e,t),1},ae=function(e,t){let n=k(t);n===!1?f(e,t):l(e,n)},z={abs:te,acos:I,asin:ie,atan:L,ceil:function(e){return o(e,1)?h(e,1):ae(e,Math.ceil(C(e,1))),1},cos:ne,deg:function(e){return f(e,C(e,1)*(180/Math.PI)),1},exp:function(e){return f(e,Math.exp(C(e,1))),1},floor:function(e){return o(e,1)?h(e,1):ae(e,Math.floor(C(e,1))),1},fmod:function(e){if(o(e,1)&&o(e,2)){let t=g(e,2);t===0?b(e,2,`zero`):l(e,g(e,1)%t|0)}else f(e,C(e,1)%C(e,2));return 1},log:function(e){let t=C(e,1),n;if(s(e,2))n=Math.log(t);else{let r=C(e,2);n=r===2?Math.log2(t):r===10?Math.log10(t):Math.log(t)/Math.log(r)}return f(e,n),1},max:function(e){let t=a(e),r=1;y(e,t>=1,1,`value expected`);for(let a=2;a<=t;a++)i(e,r,a,n)&&(r=a);return p(e,r),1},min:function(e){let t=a(e),r=1;y(e,t>=1,1,`value expected`);for(let a=2;a<=t;a++)i(e,a,r,n)&&(r=a);return p(e,r),1},modf:function(e){if(o(e,1))h(e,1),f(e,0);else{let t=C(e,1),n=t<0?Math.ceil(t):Math.floor(t);ae(e,n),f(e,t===n?0:t-n)}return 2},rad:function(e){return f(e,C(e,1)*(Math.PI/180)),1},random:ee,randomseed:P,sin:F,sqrt:function(e){return f(e,Math.sqrt(C(e,1))),1},tan:re,tointeger:R,type:function(e){return v(e,1)===r?o(e,1)?u(e,`integer`):u(e,`float`):(x(e,1),d(e)),1},ult:function(e){let t=S(e,1),n=S(e,2);return c(e,t>=0?n<0||t<n:n<0&&t<n),1}},oe=function(e){return T(e,z),f(e,Math.PI),m(e,-2,A(`pi`,!0)),f(e,1/0),m(e,-2,A(`huge`,!0)),l(e,D),m(e,-2,A(`maxinteger`,!0)),l(e,O),m(e,-2,A(`mininteger`,!0)),1};t.exports.luaopen_math=oe})),ev=s(((e,t)=>{var{LUA_MASKCALL:n,LUA_MASKCOUNT:r,LUA_MASKLINE:i,LUA_MASKRET:a,LUA_REGISTRYINDEX:o,LUA_TFUNCTION:s,LUA_TNIL:c,LUA_TTABLE:l,LUA_TUSERDATA:u,lua_Debug:d,lua_call:p,lua_checkstack:m,lua_gethook:h,lua_gethookcount:g,lua_gethookmask:_,lua_getinfo:v,lua_getlocal:y,lua_getmetatable:b,lua_getstack:x,lua_getupvalue:S,lua_getuservalue:C,lua_insert:w,lua_iscfunction:T,lua_isfunction:E,lua_isnoneornil:D,lua_isthread:O,lua_newtable:k,lua_pcall:A,lua_pop:j,lua_pushboolean:M,lua_pushfstring:N,lua_pushinteger:ee,lua_pushlightuserdata:P,lua_pushliteral:te,lua_pushnil:F,lua_pushstring:ne,lua_pushvalue:re,lua_rawgetp:ie,lua_rawsetp:I,lua_rotate:L,lua_setfield:R,lua_sethook:ae,lua_setlocal:z,lua_setmetatable:oe,lua_settop:se,lua_setupvalue:ce,lua_setuservalue:le,lua_tojsstring:ue,lua_toproxy:de,lua_tostring:fe,lua_tothread:pe,lua_touserdata:me,lua_type:B,lua_upvalueid:he,lua_upvaluejoin:ge,lua_xmove:_e}=g0(),{luaL_argcheck:V,luaL_argerror:ve,luaL_checkany:ye,luaL_checkinteger:be,luaL_checkstring:xe,luaL_checktype:Se,luaL_error:Ce,luaL_loadbuffer:we,luaL_newlib:Te,luaL_optinteger:Ee,luaL_optstring:H,luaL_traceback:et,lua_writestringerror:tt}=_0(),U=iv(),{luastring_indexOf:nt,to_luastring:rt}=C1(),it=function(e,t,n){e!==t&&!m(t,n)&&Ce(e,rt(`stack overflow`,!0))},at=function(e){return re(e,o),1},ot=function(e){return ye(e,1),b(e,1)||F(e),1},st=function(e){let t=B(e,2);return V(e,t==c||t==l,2,`nil or table expected`),se(e,2),oe(e,1),1},W=function(e){return B(e,1)===u?C(e,1):F(e),1},ct=function(e){return Se(e,1,u),ye(e,2),se(e,2),le(e,1),1},lt=function(e){return O(e,1)?{arg:1,thread:pe(e,1)}:{arg:0,thread:e}},ut=function(e,t,n){ne(e,n),R(e,-2,t)},dt=function(e,t,n){ee(e,n),R(e,-2,t)},ft=function(e,t,n){M(e,n),R(e,-2,t)},pt=function(e,t,n){e==t?L(e,-2,1):_e(t,e,1),R(e,-2,n)},mt=function(e){let t=new d,n=lt(e),r=n.arg,i=n.thread,a=H(e,r+2,`flnStu`);if(it(e,i,3),E(e,r+1))a=N(e,rt(`>%s`),a),re(e,r+1),_e(e,i,1);else if(!x(i,be(e,r+1),t))return F(e),1;return v(i,a,t)||ve(e,r+2,`invalid option`),k(e),nt(a,83)>-1&&(ut(e,rt(`source`,!0),t.source),ut(e,rt(`short_src`,!0),t.short_src),dt(e,rt(`linedefined`,!0),t.linedefined),dt(e,rt(`lastlinedefined`,!0),t.lastlinedefined),ut(e,rt(`what`,!0),t.what)),nt(a,108)>-1&&dt(e,rt(`currentline`,!0),t.currentline),nt(a,117)>-1&&(dt(e,rt(`nups`,!0),t.nups),dt(e,rt(`nparams`,!0),t.nparams),ft(e,rt(`isvararg`,!0),t.isvararg)),nt(a,110)>-1&&(ut(e,rt(`name`,!0),t.name),ut(e,rt(`namewhat`,!0),t.namewhat)),nt(a,116)>-1&&ft(e,rt(`istailcall`,!0),t.istailcall),nt(a,76)>-1&&pt(e,i,rt(`activelines`,!0)),nt(a,102)>-1&&pt(e,i,rt(`func`,!0)),1},ht=function(e){let t=lt(e),n=t.thread,r=t.arg,i=new d,a=be(e,r+2);if(E(e,r+1))return re(e,r+1),ne(e,y(e,null,a)),1;{if(!x(n,be(e,r+1),i))return ve(e,r+1,`level out of range`);it(e,n,1);let t=y(n,i,a);return t?(_e(n,e,1),ne(e,t),L(e,-2,1),2):(F(e),1)}},gt=function(e){let t=lt(e),n=t.thread,r=t.arg,i=new d,a=be(e,r+1),o=be(e,r+2);if(!x(n,a,i))return ve(e,r+1,`level out of range`);ye(e,r+3),se(e,r+3),it(e,n,1),_e(e,n,1);let s=z(n,i,o);return s===null&&j(n,1),ne(e,s),1},_t=function(e,t){let n=be(e,2);Se(e,1,s);let r=t?S(e,1,n):ce(e,1,n);return r===null?0:(ne(e,r),w(e,-(t+1)),t+1)},vt=function(e){return _t(e,1)},yt=function(e){return ye(e,3),_t(e,0)},bt=function(e,t,n){let r=be(e,n);return Se(e,t,s),V(e,S(e,t,r)!==null,n,`invalid upvalue index`),r},xt=function(e){return P(e,he(e,1,bt(e,1,2))),1},St=function(e){let t=bt(e,1,2),n=bt(e,3,4);return V(e,!T(e,1),1,`Lua function expected`),V(e,!T(e,3),3,`Lua function expected`),ge(e,1,t,3,n),0},Ct=rt(`__hooks__`,!0),wt=[`call`,`return`,`line`,`count`,`tail call`].map(e=>rt(e)),G=function(e,t){ie(e,o,Ct);let n=me(e,-1).get(e);n&&(n(e),ne(e,wt[t.event]),t.currentline>=0?ee(e,t.currentline):F(e),U.lua_assert(v(e,rt(`lS`),t)),p(e,2,0))},Tt=function(e,t){let o=0;return nt(e,99)>-1&&(o|=n),nt(e,114)>-1&&(o|=a),nt(e,108)>-1&&(o|=i),t>0&&(o|=r),o},Et=function(e,t){let r=0;return e&n&&(t[r++]=99),e&a&&(t[r++]=114),e&i&&(t[r++]=108),t.subarray(0,r)},en={gethook:function(e){let t=lt(e).thread,n=new Uint8Array(5),r=_(t),i=h(t);return i===null?F(e):i===G?(ie(e,o,Ct),me(e,-1).get(t)(e)):te(e,`external hook`),ne(e,Et(r,n)),ee(e,g(t)),3},getinfo:mt,getlocal:ht,getmetatable:ot,getregistry:at,getupvalue:vt,getuservalue:W,sethook:function(e){let t,n,r,i=lt(e),a=i.thread,l=i.arg,u;if(D(e,l+1))se(e,l+1),r=null,n=t=0;else{let i=xe(e,l+2);Se(e,l+1,s),n=Ee(e,l+3,0),r=G,t=Tt(i,n)}ie(e,o,Ct)===c?(u=new WeakMap,P(e,u),I(e,o,Ct)):u=me(e,-1);let d=de(e,l+1);return u.set(a,d),ae(a,r,t,n),0},setlocal:gt,setmetatable:st,setupvalue:yt,setuservalue:ct,traceback:function(e){let t=lt(e),n=t.thread,r=t.arg,i=fe(e,r+1);return i===null&&!D(e,r+1)?re(e,r+1):et(e,n,i,Ee(e,r+2,+(e===n))),1},upvalueid:xt,upvaluejoin:St},tn;if(typeof process<`u`){let e=(b1(),f(u1));e.setDefaultOptions({prompt:`lua_debug> `}),tn=function(){return e.prompt()}}else typeof window<`u`&&(tn=function(){let e=prompt(`lua_debug>`,``);return e===null?``:e});tn&&(en.debug=function(e){for(;;){let t=tn();if(t===`cont`)return 0;if(t.length===0)continue;let n=rt(t);(we(e,n,n.length,rt(`=(debug command)`,!0))||A(e,0,0,0))&&tt(ue(e,-1),`
`),se(e,0)}});var nn=function(e){return Te(e,en),1};t.exports.luaopen_debug=nn})),tv=s(((e,t)=>{var{LUA_DIRSEP:n,LUA_EXEC_DIR:r,LUA_JSPATH_DEFAULT:i,LUA_PATH_DEFAULT:a,LUA_PATH_MARK:o,LUA_PATH_SEP:s}=x1(),{LUA_OK:c,LUA_REGISTRYINDEX:l,LUA_TNIL:u,LUA_TTABLE:d,lua_callk:m,lua_createtable:h,lua_getfield:g,lua_insert:_,lua_isfunction:v,lua_isnil:y,lua_isstring:b,lua_newtable:x,lua_pop:S,lua_pushboolean:C,lua_pushcclosure:w,lua_pushcfunction:T,lua_pushfstring:E,lua_pushglobaltable:D,lua_pushlightuserdata:O,lua_pushliteral:k,lua_pushlstring:A,lua_pushnil:j,lua_pushstring:M,lua_pushvalue:N,lua_rawgeti:ee,lua_rawgetp:P,lua_rawseti:te,lua_rawsetp:F,lua_remove:ne,lua_setfield:re,lua_setmetatable:ie,lua_settop:I,lua_toboolean:L,lua_tostring:R,lua_touserdata:ae,lua_upvalueindex:z}=g0(),{LUA_LOADED_TABLE:oe,LUA_PRELOAD_TABLE:se,luaL_Buffer:ce,luaL_addvalue:le,luaL_buffinit:ue,luaL_checkstring:de,luaL_error:fe,luaL_getsubtable:pe,luaL_gsub:me,luaL_len:B,luaL_loadfile:he,luaL_newlib:ge,luaL_optstring:_e,luaL_pushresult:V,luaL_setfuncs:ve}=_0(),ye=iv(),{luastring_indexOf:be,to_jsstring:xe,to_luastring:Se,to_uristring:Ce}=C1(),we=av(),Te=typeof process<`u`?globalThis:typeof window<`u`?window:typeof WorkerGlobalScope<`u`&&self instanceof WorkerGlobalScope?self:(0,eval)(`this`),Ee=Se(`__JSLIBS__`),H=`LUA_PATH`,et=`LUA_JSPATH`,tt=`-`,U=n,nt=n,rt=Se(`luaopen_`),it=Se(`_`),at=`open`,ot=Se(``),st;if(typeof process>`u`)st=function(e,t,n){t=Ce(t);let r=new XMLHttpRequest;if(r.open(`GET`,t,!1),r.send(),r.status<200||r.status>=300)return M(e,Se(`${r.status}: ${r.statusText}`)),null;let i=r.response,a;/\/\/[#@] sourceURL=/.test(i)||(i+=` //# sourceURL=`+t);try{a=Function(`fengari`,i)}catch(t){return M(e,Se(`${t.name}: ${t.message}`)),null}let o=a(we);return typeof o==`function`||typeof o==`object`&&o?o:o===void 0?Te:(M(e,Se(`library returned unexpected type (${typeof o})`)),null)};else{let e=(b1(),f(u1));st=function(t,n,r){n=xe(n),n=e.resolve(process.cwd(),n);try{return p(n)}catch(e){return M(t,Se(e.message)),null}}}var W=function(e,t,n){let r=t[xe(n)];return r&&typeof r==`function`?r:(E(e,Se(`undefined symbol: %s`),n),null)},ct=function(e){g(e,l,Se(`LUA_NOENV`));let t=L(e,-1);return S(e,1),t},lt;if(typeof process<`u`){let e=(b1(),f(u1));lt=function(t){try{let n=e.openSync(t,`r`);e.closeSync(n)}catch{return!1}return!0}}else lt=function(e){e=Ce(e);let t=new XMLHttpRequest;return t.open(`GET`,e,!1),t.send(),t.status>=200&&t.status<=299};var ut=1,dt=2,ft=function(e,t,n){let r=gt(e,t);if(r===null){if((r=st(e,t,n[0]===42))===null)return ut;_t(e,t,r)}if(n[0]===42)return C(e,1),0;{let t=W(e,r,n);return t===null?dt:(T(e,t),0)}},pt=function(e){let t=ft(e,de(e,1),de(e,2));return t===0?1:(j(e),_(e,-2),k(e,t===ut?at:`init`),3)},mt=typeof process<`u`?{}:Te,ht=function(e,t,n,r){let i=`${n}${ye.LUA_VERSUFFIX}`;M(e,Se(i));let a=mt[i];a===void 0&&(a=mt[n]),a===void 0||ct(e)?M(e,r):(a=me(e,Se(a),Se(s+s,!0),Se(s+xe(ot)+s,!0)),me(e,a,ot,r),ne(e,-2)),re(e,-3,t),S(e,1)},gt=function(e,t){P(e,l,Ee),g(e,-1,t);let n=ae(e,-1);return S(e,2),n},_t=function(e,t,n){P(e,l,Ee),O(e,n),N(e,-1),re(e,-3,t),te(e,-2,B(e,-2)+1),S(e,1)},vt=function(e,t){for(;t[0]===s.charCodeAt(0);)t=t.subarray(1);if(t.length===0)return null;let n=be(t,s.charCodeAt(0));return n<0&&(n=t.length),A(e,t,n),t.subarray(n)},yt=function(e,t,n,r,i){let a=new ce;for(ue(e,a),r[0]!==0&&(t=me(e,t,r,i));(n=vt(e,n))!==null;){let n=me(e,R(e,-1),Se(o,!0),t);if(ne(e,-2),lt(n))return n;E(e,Se(`
	no file '%s'`),n),ne(e,-2),le(a)}return V(a),null},bt=function(e){return yt(e,de(e,1),de(e,2),_e(e,3,`.`),_e(e,4,n))===null?(j(e),_(e,-2),2):1},xt=function(e,t,n,r){g(e,z(1),n);let i=R(e,-1);return i===null&&fe(e,Se(`'package.%s' must be a string`),n),yt(e,t,i,Se(`.`),r)},St=function(e,t,n){return t?(M(e,n),2):fe(e,Se(`error loading module '%s' from file '%s':
	%s`),R(e,1),n,R(e,-1))},Ct=function(e){let t=xt(e,de(e,1),Se(`path`,!0),Se(nt,!0));return t===null?1:St(e,he(e,t)===c,t)},wt=function(e,t,n){let r;n=me(e,n,Se(`.`),it);let i=be(n,tt.charCodeAt(0));if(i>=0){r=A(e,n,i),r=E(e,Se(`%s%s`),rt,r);let a=ft(e,t,r);if(a!==dt)return a;n=i+1}return r=E(e,Se(`%s%s`),rt,n),ft(e,t,r)},G=function(e){let t=de(e,1),n=xt(e,t,Se(`jspath`,!0),Se(U,!0));return n===null?1:St(e,wt(e,n,t)===0,n)},Tt=function(e){let t=de(e,1),n=be(t,46),r;if(n<0)return 0;A(e,t,n);let i=xt(e,R(e,-1),Se(`jspath`,!0),Se(U,!0));return i===null?1:(r=wt(e,i,t))===0?(M(e,i),2):r==dt?(E(e,Se(`
	no module '%s' in file '%s'`),t,i),1):St(e,0,i)},Et=function(e){let t=de(e,1);return g(e,l,se),g(e,-1,t)===u&&E(e,Se(`
	no field package.preload['%s']`),t),1},en=function(e,t,n,r){let i=new ce;return ue(e,i),g(e,z(1),Se(`searchers`,!0))!==d&&fe(e,Se(`'package.searchers' must be a table`)),tn(e,c,{name:t,i:1,msg:i,ctx:n,k:r})},tn=function(e,t,n){for(;t===c?(ee(e,3,n.i)===u&&(S(e,1),V(n.msg),fe(e,Se(`module '%s' not found:%s`),n.name,R(e,-1))),M(e,n.name),m(e,1,2,n,tn)):t=c,!v(e,-2);n.i++)b(e,-2)?(S(e,1),le(n.msg)):S(e,2);return n.k(e,c,n.ctx)},nn=function(e){let t=de(e,1);return I(e,1),g(e,l,oe),g(e,2,t),L(e,-1)?1:(S(e,1),en(e,t,t,rn))},rn=function(e,t,n){return M(e,n),_(e,-2),m(e,2,1,n,an),an(e,c,n)},an=function(e,t,n){let r=n;return y(e,-1)||re(e,2,r),g(e,2,r)==u&&(C(e,1),N(e,-1),re(e,2,r)),1},on={loadlib:pt,searchpath:bt},sn={require:nn},cn=function(e){let t=[Et,Ct,G,Tt,null];h(e);for(let n=0;t[n];n++)N(e,-2),w(e,t[n],1),te(e,-2,n+1);re(e,-2,Se(`searchers`,!0))},ln=function(e){x(e),h(e,0,1),ie(e,-2),F(e,l,Ee)},un=function(e){return ln(e),ge(e,on),cn(e),ht(e,Se(`path`,!0),H,a),ht(e,Se(`jspath`,!0),et,i),k(e,n+`
`+s+`
`+o+`
`+r+`
-
`),re(e,-2,Se(`config`,!0)),pe(e,l,oe),re(e,-2,Se(`loaded`,!0)),pe(e,l,se),re(e,-2,Se(`preload`,!0)),D(e),N(e,-2),ve(e,sn,1),S(e,1),1};t.exports.luaopen_package=un})),nv=s(((e,t)=>{var{lua_pushinteger:n,lua_pushliteral:r,lua_setfield:i}=g0(),{luaL_newlib:a}=_0(),{FENGARI_AUTHORS:o,FENGARI_COPYRIGHT:s,FENGARI_RELEASE:c,FENGARI_VERSION:l,FENGARI_VERSION_MAJOR:u,FENGARI_VERSION_MINOR:d,FENGARI_VERSION_NUM:f,FENGARI_VERSION_RELEASE:p,to_luastring:m}=C1(),h=function(e){return a(e,{}),r(e,o),i(e,-2,m(`AUTHORS`)),r(e,s),i(e,-2,m(`COPYRIGHT`)),r(e,c),i(e,-2,m(`RELEASE`)),r(e,l),i(e,-2,m(`VERSION`)),r(e,u),i(e,-2,m(`VERSION_MAJOR`)),r(e,d),i(e,-2,m(`VERSION_MINOR`)),n(e,f),i(e,-2,m(`VERSION_NUM`)),r(e,p),i(e,-2,m(`VERSION_RELEASE`)),1};t.exports.luaopen_fengari=h})),rv=s(((e,t)=>{var{lua_pop:n}=g0(),{luaL_requiref:r}=_0(),{to_luastring:i}=C1(),a={},o=function(e){for(let t in a)r(e,i(t),a[t],1),n(e,1)};t.exports.luaL_openlibs=o;var s=iv(),{luaopen_base:c}=v0(),{luaopen_coroutine:l}=y0(),{luaopen_debug:u}=ev(),{luaopen_math:d}=E0(),{luaopen_package:f}=tv(),{luaopen_os:p}=S0(),{luaopen_string:m}=w0(),{luaopen_table:h}=b0(),{luaopen_utf8:g}=T0();a._G=c,a[s.LUA_LOADLIBNAME]=f,a[s.LUA_COLIBNAME]=l,a[s.LUA_TABLIBNAME]=h,a[s.LUA_OSLIBNAME]=p,a[s.LUA_STRLIBNAME]=m,a[s.LUA_MATHLIBNAME]=d,a[s.LUA_UTF8LIBNAME]=g,a[s.LUA_DBLIBNAME]=u,typeof process<`u`&&(a[s.LUA_IOLIBNAME]=x0().luaopen_io);var{luaopen_fengari:_}=nv();a[s.LUA_FENGARILIBNAME]=_})),iv=s(((e,t)=>{var{LUA_VERSION_MAJOR:n,LUA_VERSION_MINOR:r}=g0(),i=`_`+n+`_`+r;t.exports.LUA_VERSUFFIX=i,t.exports.lua_assert=function(e){},t.exports.luaopen_base=v0().luaopen_base,t.exports.LUA_COLIBNAME=`coroutine`,t.exports.luaopen_coroutine=y0().luaopen_coroutine,t.exports.LUA_TABLIBNAME=`table`,t.exports.luaopen_table=b0().luaopen_table,typeof process<`u`&&(t.exports.LUA_IOLIBNAME=`io`,t.exports.luaopen_io=x0().luaopen_io),t.exports.LUA_OSLIBNAME=`os`,t.exports.luaopen_os=S0().luaopen_os,t.exports.LUA_STRLIBNAME=`string`,t.exports.luaopen_string=w0().luaopen_string,t.exports.LUA_UTF8LIBNAME=`utf8`,t.exports.luaopen_utf8=T0().luaopen_utf8,t.exports.LUA_BITLIBNAME=`bit32`,t.exports.LUA_MATHLIBNAME=`math`,t.exports.luaopen_math=E0().luaopen_math,t.exports.LUA_DBLIBNAME=`debug`,t.exports.luaopen_debug=ev().luaopen_debug,t.exports.LUA_LOADLIBNAME=`package`,t.exports.luaopen_package=tv().luaopen_package,t.exports.LUA_FENGARILIBNAME=`fengari`,t.exports.luaopen_fengari=nv().luaopen_fengari;var a=rv();t.exports.luaL_openlibs=a.luaL_openlibs})),av=s(((e,t)=>{var n=C1();t.exports.FENGARI_AUTHORS=n.FENGARI_AUTHORS,t.exports.FENGARI_COPYRIGHT=n.FENGARI_COPYRIGHT,t.exports.FENGARI_RELEASE=n.FENGARI_RELEASE,t.exports.FENGARI_VERSION=n.FENGARI_VERSION,t.exports.FENGARI_VERSION_MAJOR=n.FENGARI_VERSION_MAJOR,t.exports.FENGARI_VERSION_MINOR=n.FENGARI_VERSION_MINOR,t.exports.FENGARI_VERSION_NUM=n.FENGARI_VERSION_NUM,t.exports.FENGARI_VERSION_RELEASE=n.FENGARI_VERSION_RELEASE,t.exports.luastring_eq=n.luastring_eq,t.exports.luastring_indexOf=n.luastring_indexOf,t.exports.luastring_of=n.luastring_of,t.exports.to_jsstring=n.to_jsstring,t.exports.to_luastring=n.to_luastring,t.exports.to_uristring=n.to_uristring;var r=x1(),i=g0(),a=_0(),o=iv();t.exports.luaconf=r,t.exports.lua=i,t.exports.lauxlib=a,t.exports.lualib=o})),{lua:ov,lauxlib:sv,lualib:cv,to_luastring:lv,to_jsstring:uv}=u(av(),1).default,dv=`
flr=math.floor ceil=math.ceil abs=math.abs min=math.min max=math.max sqrt=math.sqrt
sin=math.sin cos=math.cos pi=math.pi
function atan2(y,x) return math.atan(y,x) end
function rnd(n) return math.random()*(n or 1) end
function rndi(a,b) if b==nil then a,b=1,a end return math.random(flr(a),flr(b)) end
function srand(s) math.randomseed(s) end
function mid(a,b,c) if a>b then a,b=b,a end if b>c then b=c end if a>b then return a end return b end
function clamp(x,a,b) if x<a then return a elseif x>b then return b end return x end
function sgn(x) if x<0 then return -1 end return 1 end
function lerp(a,b,t) return a+(b-a)*t end
function dist(x1,y1,x2,y2) local dx,dy=x2-x1,y2-y1 return math.sqrt(dx*dx+dy*dy) end
function add(t,v) t[#t+1]=v return v end
function del(t,v) for i=1,#t do if t[i]==v then table.remove(t,i) return v end end end
function chance(p) return math.random()<p end
math.randomseed(os.time())
`,fv={LEFT:0,RIGHT:1,UP:2,DOWN:3,BTN_A:4,BTN_B:5,START:6},pv=class{constructor(e,t={}){this.cart=e,this.synth=t.synth||null,this.onLog=t.onLog||(()=>{}),this.store=t.store||null,this.timeLimit=t.timeLimit||1500,this.fb=new Uint8Array(16384),this.gfx=Uint8Array.from(e.gfx),this.flags=Uint8Array.from(e.flags),this.mapData=Uint8Array.from(e.map),this.dpal=new Uint8Array(16),this.spal=new Uint8Array(16),this.trans=new Uint8Array(16),this.resetPal(),this.camx=0,this.camy=0,this.clipx0=0,this.clipy0=0,this.clipx1=128,this.clipy1=128,this.pen=9,this.btnNow=[new Uint8Array(8),new Uint8Array(8)],this.btnPrev=[new Uint8Array(8),new Uint8Array(8)],this.btnDown=[new Uint8Array(8),new Uint8Array(8)],this.btnUp=[new Uint8Array(8),new Uint8Array(8)],this.mouseState={x:0,y:0,b:0},this.frames=0,this.t0=0,this.ok=!1,this.error=null,this.quitRequested=!1,this.deadline=1/0,this.data=Array(64).fill(0),this.version=0}resetPal(){for(let e=0;e<16;e++)this.dpal[e]=e,this.spal[e]=e,this.trans[e]=+(e===0)}start(){if(this.error=null,this.quitRequested=!1,this.store)try{let e=this.store.load();Array.isArray(e)&&(this.data=e.slice(0,64).concat(Array(Math.max(0,64-e.length)).fill(0)))}catch{}let e=this.L=sv.luaL_newstate();return cv.luaL_openlibs(e),this.sandbox(),this.bindAll(),ov.lua_sethook(e,()=>{performance.now()>this.deadline&&(this.deadline=1/0,sv.luaL_error(e,lv(`script ran too long (infinite loop?) - stopped`)))},ov.LUA_MASKCOUNT,4e3),this.t0=performance.now(),this.deadline=performance.now()+this.timeLimit*2,this.runChunk(dv,`prelude`)!==0||(this.deadline=performance.now()+this.timeLimit*2,this.runChunk(this.cart.code,`main`)!==0)?!1:(this.ok=!0,this.callGlobal(`init`,3),this.ok)}stop(){if(this.ok=!1,this.L){try{ov.lua_close(this.L)}catch{}this.L=null}}sandbox(){let e=this.L;for(let t of[`dofile`,`loadfile`,`require`,`io`,`package`,`debug`])ov.lua_pushnil(e),ov.lua_setglobal(e,lv(t));sv.luaL_dostring(e,lv(`local o=os os={time=o.time,clock=o.clock,date=o.date}`))}msgh(e){let t=ov.lua_tostring(e,1),n=t?uv(t):`(non-string error)`;return sv.luaL_traceback(e,e,lv(n),1),1}runChunk(e,t){let n=this.L;ov.lua_pushjsfunction(n,e=>this.msgh(e));let r=lv(e),i=sv.luaL_loadbuffer(n,r,r.length,lv(`=`+t));if(i!==0)return this.fail(uv(ov.lua_tostring(n,-1)),!1),ov.lua_pop(n,2),i;let a=ov.lua_pcall(n,0,0,-2);return a===0?(ov.lua_pop(n,1),0):(this.fail(uv(ov.lua_tostring(n,-1)),!0),ov.lua_pop(n,2),a)}fail(e,t){let n=String(e).split(`
`),r=n[0],i=/^main:(\d+):\s*(.*)$/.exec(r);this.error={message:i?i[2]:r,line:i?parseInt(i[1],10):0,trace:n.slice(1).filter(e=>/main:\d+/.test(e)).map(e=>e.trim()).slice(0,6),text:r},this.ok=!1}callGlobal(e,t=1){let n=this.L;if(!n)return;if(ov.lua_pushjsfunction(n,e=>this.msgh(e)),ov.lua_getglobal(n,lv(e))!==ov.LUA_TFUNCTION){ov.lua_pop(n,2);return}this.deadline=performance.now()+this.timeLimit*t;let r=ov.lua_pcall(n,0,0,-2);this.deadline=1/0,r===0?ov.lua_pop(n,1):(this.fail(uv(ov.lua_tostring(n,-1)),!0),ov.lua_pop(n,2))}setButtons(e,t){let n=this.btnNow[e];for(let e=0;e<8;e++)n[e]=t>>e&1}runFrame(){if(!this.ok||!this.L)return!1;for(let e=0;e<2;e++)for(let t=0;t<8;t++){let n=this.btnNow[e][t],r=this.btnPrev[e][t];this.btnDown[e][t]=n&&!r?1:0,this.btnUp[e][t]=!n&&r?1:0,this.btnPrev[e][t]=n}return this.callGlobal(`update`),this.ok&&this.callGlobal(`draw`),this.frames++,this.version++,this.quitRequested&&(this.ok=!1),this.ok}toRGBA(e){let t=this.fb,n=this.spal;for(let r=0;r<16384;r++)e[r]=r_[n[t[r]]]}snapshot(){let e=new Uint8Array(16384);for(let t=0;t<e.length;t++)e[t]=this.spal[this.fb[t]];return e}pset(e,t,n){e=Math.floor(e-this.camx),t=Math.floor(t-this.camy),e<this.clipx0||e>=this.clipx1||t<this.clipy0||t>=this.clipy1||(this.fb[t*128+e]=this.dpal[n&15])}rawset(e,t,n){e<this.clipx0||e>=this.clipx1||t<this.clipy0||t>=this.clipy1||(this.fb[t*128+e]=n)}cls(e){this.fb.fill(this.dpal[e&15]),this.clipx0=0,this.clipy0=0,this.clipx1=128,this.clipy1=128}hspan(e,t,n,r){if(n<this.clipy0||n>=this.clipy1)return;if(e>t){let n=e;e=t,t=n}e<this.clipx0&&(e=this.clipx0),t>=this.clipx1&&(t=this.clipx1-1);let i=n*128;for(let n=e;n<=t;n++)this.fb[i+n]=r}rectf(e,t,n,r,i){let a=Math.floor(e-this.camx),o=Math.floor(t-this.camy),s=Math.floor(e-this.camx+n)-1,c=Math.floor(t-this.camy+r)-1,l=this.dpal[i&15];for(let e=Math.max(o,this.clipy0);e<=Math.min(c,this.clipy1-1);e++)this.hspan(a,s,e,l)}rect(e,t,n,r,i){let a=Math.floor(e-this.camx),o=Math.floor(t-this.camy),s=Math.floor(e-this.camx+n)-1,c=Math.floor(t-this.camy+r)-1,l=this.dpal[i&15];this.hspan(a,s,o,l),this.hspan(a,s,c,l);for(let e=o+1;e<c;e++)this.rawset(a,e,l),this.rawset(s,e,l)}line(e,t,n,r,i){e=Math.floor(e-this.camx),t=Math.floor(t-this.camy),n=Math.floor(n-this.camx),r=Math.floor(r-this.camy);let a=this.dpal[i&15],o=Math.abs(n-e),s=-Math.abs(r-t),c=e<n?1:-1,l=t<r?1:-1,u=o+s,d=0;for(;this.rawset(e,t,a),!(e===n&&t===r||d++>1e3);){let n=2*u;n>=s&&(u+=s,e+=c),n<=o&&(u+=o,t+=l)}}circf(e,t,n,r){e=Math.floor(e-this.camx),t=Math.floor(t-this.camy);let i=this.dpal[r&15];n=Math.max(0,n);let a=Math.floor(n);for(let r=-a;r<=a;r++){let a=Math.floor(Math.sqrt((n+.4)*(n+.4)-r*r));this.hspan(e-a,e+a,t+r,i)}}circ(e,t,n,r){e=Math.floor(e-this.camx),t=Math.floor(t-this.camy);let i=this.dpal[r&15];n=Math.floor(n);let a=n,o=0,s=1-n;if(!(n<0))for(;a>=o;)this.rawset(e+a,t+o,i),this.rawset(e-a,t+o,i),this.rawset(e+a,t-o,i),this.rawset(e-a,t-o,i),this.rawset(e+o,t+a,i),this.rawset(e-o,t+a,i),this.rawset(e+o,t-a,i),this.rawset(e-o,t-a,i),o++,s<0?s+=2*o+1:(a--,s+=2*(o-a)+1)}spr(e,t,n,r,i,a,o){let s=(e&15)*8,c=(e>>4)*8;this.blit(s,c,r*8,i*8,t,n,r*8,i*8,a,o)}blit(e,t,n,r,i,a,o,s,c,l){if(i=Math.floor(i-this.camx),a=Math.floor(a-this.camy),o<=0||s<=0||n<=0||r<=0)return;let u=this.gfx,d=this.trans,f=this.dpal,p=n===o&&r===s;for(let m=0;m<s;m++){let h=a+m;if(h<this.clipy0||h>=this.clipy1)continue;let g=p?m:Math.floor(m*r/s);l&&(g=r-1-g);let _=(t+g)*128;if(!(t+g<0||t+g>=128))for(let t=0;t<o;t++){let r=i+t;if(r<this.clipx0||r>=this.clipx1)continue;let a=p?t:Math.floor(t*n/o);if(c&&(a=n-1-a),e+a<0||e+a>=128)continue;let s=u[_+e+a];d[s]||(this.fb[h*128+r]=f[s])}}}drawMap(e,t,n,r,i,a,o){for(let s=0;s<a;s++)for(let a=0;a<i;a++){let i=e+a,c=t+s;if(i<0||i>=128||c<0||c>=64)continue;let l=this.mapData[c*128+i];l!==0&&(o&&(this.flags[l]&o)!==o||this.spr(l,n+a*8,r+s*8,1,1,!1,!1))}}text(e,t,n,r){let i=this.dpal[r&15],a=Math.floor(t-this.camx);Math.floor(n-this.camy);let o=a;for(let t=0;t<e.length;t++){let r=e.charCodeAt(t)&255;if(r===10){o=a,n+=6;continue}let s=Math.floor(n-this.camy),c=r*15;for(let e=0;e<5;e++)for(let t=0;t<3;t++)f_[c+e*3+t]&&this.rawset(o+t,s+e,i);o+=4}return o+this.camx}bindAll(){let e=this.L,t=this,n=(t,n)=>{ov.lua_pushjsfunction(e,n),ov.lua_setglobal(e,lv(t))},r=t=>sv.luaL_checknumber(e,t),i=(t,n)=>sv.luaL_optnumber(e,t,n),a=t=>ov.lua_toboolean(e,t),o=n=>{let r=ov.lua_isnoneornil(e,n)?t.pen:ov.lua_tonumber(e,n);return Math.floor(r)&15},s=t=>{let n=sv.luaL_tolstring(e,t),r=``;for(let e=0;e<n.length;e++)r+=String.fromCharCode(n[e]);return ov.lua_pop(e,1),r};for(let t in fv)ov.lua_pushinteger(e,fv[t]),ov.lua_setglobal(e,lv(t));t_.forEach((t,n)=>{ov.lua_pushinteger(e,n),ov.lua_setglobal(e,lv(t.toUpperCase()))}),ov.lua_pushinteger(e,128),ov.lua_setglobal(e,lv(`SCREEN_W`)),ov.lua_pushinteger(e,128),ov.lua_setglobal(e,lv(`SCREEN_H`)),n(`cls`,()=>(t.cls(i(1,0)),0)),n(`color`,()=>(t.pen=Math.floor(r(1))&15,0)),n(`px`,()=>{let n=r(1),i=r(2);if(ov.lua_isnoneornil(e,3)){let r=Math.floor(n-t.camx),a=Math.floor(i-t.camy);return ov.lua_pushinteger(e,r<0||a<0||r>=128||a>=128?0:t.fb[a*128+r]),1}return t.pset(n,i,o(3)),0}),n(`line`,()=>(t.line(r(1),r(2),r(3),r(4),o(5)),0)),n(`rect`,()=>(t.rect(r(1),r(2),r(3),r(4),o(5)),0)),n(`rectf`,()=>(t.rectf(r(1),r(2),r(3),r(4),o(5)),0)),n(`circ`,()=>(t.circ(r(1),r(2),r(3),o(4)),0)),n(`circf`,()=>(t.circf(r(1),r(2),r(3),o(4)),0)),n(`spr`,()=>(t.spr(Math.floor(r(1))&255,r(2),r(3),i(4,1),i(5,1),a(6),a(7)),0)),n(`sspr`,()=>{let e=r(3),n=r(4);return t.blit(Math.floor(r(1)),Math.floor(r(2)),Math.floor(e),Math.floor(n),r(5),r(6),Math.floor(i(7,e)),Math.floor(i(8,n)),a(9),a(10)),0}),n(`map`,()=>(t.drawMap(Math.floor(r(1)),Math.floor(r(2)),r(3),r(4),Math.floor(r(5)),Math.floor(r(6)),Math.floor(i(7,0))),0)),n(`mget`,()=>{let n=Math.floor(r(1)),i=Math.floor(r(2));return ov.lua_pushinteger(e,n<0||i<0||n>=128||i>=64?0:t.mapData[i*128+n]),1}),n(`mset`,()=>{let e=Math.floor(r(1)),n=Math.floor(r(2));return e>=0&&n>=0&&e<128&&n<64&&(t.mapData[n*128+e]=Math.floor(r(3))&255),0}),n(`fget`,()=>{let n=Math.floor(r(1))&255;return ov.lua_isnoneornil(e,2)?ov.lua_pushinteger(e,t.flags[n]):ov.lua_pushboolean(e,t.flags[n]>>(Math.floor(r(2))&7)&1),1}),n(`fset`,()=>{let n=Math.floor(r(1))&255;if(ov.lua_isnoneornil(e,3))t.flags[n]=Math.floor(r(2))&255;else{let e=1<<(Math.floor(r(2))&7);a(3)?t.flags[n]|=e:t.flags[n]&=~e}return 0}),n(`sget`,()=>{let n=Math.floor(r(1)),i=Math.floor(r(2));return ov.lua_pushinteger(e,n<0||i<0||n>=128||i>=128?0:t.gfx[i*128+n]),1}),n(`sset`,()=>{let e=Math.floor(r(1)),n=Math.floor(r(2));return e>=0&&n>=0&&e<128&&n<128&&(t.gfx[n*128+e]=o(3)),0}),n(`text`,()=>{let n=s(1);return ov.lua_pushnumber(e,t.text(n,r(2),r(3),o(4))),1}),n(`textw`,()=>{let t=s(1),n=0,r=0;for(let e=0;e<t.length;e++)t.charCodeAt(e)===10?r=0:(r+=4,n=Math.max(n,r));return ov.lua_pushinteger(e,Math.max(0,n-1)),1}),n(`camera`,()=>(t.camx=Math.floor(i(1,0)),t.camy=Math.floor(i(2,0)),0)),n(`clip`,()=>{if(ov.lua_isnoneornil(e,1))return t.clipx0=0,t.clipy0=0,t.clipx1=128,t.clipy1=128,0;let n=Math.floor(r(1)),i=Math.floor(r(2)),a=Math.floor(r(3)),o=Math.floor(r(4));return t.clipx0=Math.max(0,n),t.clipy0=Math.max(0,i),t.clipx1=Math.min(128,n+a),t.clipy1=Math.min(128,i+o),0}),n(`pal`,()=>{if(ov.lua_isnoneornil(e,1))return t.resetPal(),0;let n=Math.floor(r(1))&15,i=Math.floor(r(2))&15;return a(3)?t.spal[n]=i:t.dpal[n]=i,0}),n(`palt`,()=>{if(ov.lua_isnoneornil(e,1)){for(let e=0;e<16;e++)t.trans[e]=+(e===0);return 0}return t.trans[Math.floor(r(1))&15]=+!!a(2),0});let c=e=>+(Math.floor(i(e,0))===1);n(`btn`,()=>(ov.lua_pushboolean(e,t.btnNow[c(2)][Math.floor(r(1))&7]),1)),n(`btnp`,()=>(ov.lua_pushboolean(e,t.btnDown[c(2)][Math.floor(r(1))&7]),1)),n(`btnr`,()=>(ov.lua_pushboolean(e,t.btnUp[c(2)][Math.floor(r(1))&7]),1)),n(`mouse`,()=>(ov.lua_pushinteger(e,t.mouseState.x),ov.lua_pushinteger(e,t.mouseState.y),ov.lua_pushinteger(e,t.mouseState.b),3)),n(`sfx`,()=>{if(t.synth){let e=Math.floor(r(1));e<0?t.synth.stopChannel(Math.floor(i(2,-1))):t.synth.playSfx(e,Math.floor(i(2,-1)),Math.floor(i(3,0)))}return 0}),n(`music`,()=>{if(t.synth){let e=Math.floor(r(1));e<0?t.synth.stopMusic():t.synth.playMusic(e,i(2,0))}return 0}),n(`stopsound`,()=>(t.synth&&t.synth.stopAll(),0)),n(`musicpos`,()=>(ov.lua_pushinteger(e,t.synth?t.synth.musicPos:-1),1)),n(`time`,()=>(ov.lua_pushnumber(e,t.frames/60),1)),n(`frames`,()=>(ov.lua_pushinteger(e,t.frames),1)),n(`quit`,()=>(t.quitRequested=!0,0)),n(`dget`,()=>(ov.lua_pushnumber(e,t.data[Math.floor(r(1))&63]||0),1)),n(`dset`,()=>{if(t.data[Math.floor(r(1))&63]=r(2),t.store)try{t.store.save(t.data)}catch{}return 0});let l=n=>()=>{let r=ov.lua_gettop(e),i=[];for(let t=1;t<=r;t++){let n=sv.luaL_tolstring(e,t);i.push(uv(n)),ov.lua_pop(e,1)}return t.onLog(n,i.join(`	`)),0};n(`print`,l(`log`)),n(`log`,l(`log`)),n(`warn`,l(`warn`))}};function mv(e){let t=sv.luaL_newstate();try{let n=lv(e);if(sv.luaL_loadbuffer(t,n,n.length,lv(`=main`))===0)return null;let r=uv(ov.lua_tostring(t,-1)),i=/^main:(\d+):\s*(.*)$/.exec(r);return{line:i?parseInt(i[1],10):0,message:i?i[2]:r}}finally{ov.lua_close(t)}}var hv=Math.PI*2,gv=[[.85,.45],[.45,.85],[.7,.55],[.55,.7]],_v=e=>.003*1.6**e;function vv(e,t,n){switch(e){case 0:return Math.sin(t*hv);case 1:return 1-4*Math.abs(t-.5);case 2:return 2*t-1;case 3:return t<.5?1:-1;case 4:return t<.25?1:-1;case 5:return t<.125?1:-1;case 7:return(Math.sin(t*hv)+.5*Math.sin(t*2*hv)+.3*Math.sin(t*4*hv)+.15*Math.sin(t*6*hv))*.62;default:return n.noise}}var yv=class{constructor(){this.reset()}reset(){this.active=!1,this.phase=0,this.freq=0,this.vol=0,this.target=0,this.noise=0,this.rng=12345,this.w=0}osc(e){return this.vol+=(this.target-this.vol)*.01,this.phase,this.phase+=this.freq/e,this.phase>=1&&(this.phase-=Math.floor(this.phase),this.rng^=this.rng<<13,this.rng^=this.rng>>>17,this.rng^=this.rng<<5,this.noise=(this.rng&65535)/32768-1),vv(this.w,this.phase,this)*this.vol}},bv=class{constructor(e=44100){this.sr=e,this.cart=null,this.master=.8,this.samplesPerTick=e/120,this.tickAcc=0,this.sfxv=Array.from({length:4},()=>({idx:-1,t:0,start:0,v:new yv,prevPitch:0,age:0})),this.musv=Array.from({length:4},()=>({v:new yv,inst:0,state:`off`,env:0,t:0,pitch:0,vol:1,relFrom:0,held:0})),this.music={playing:!1,pos:0,row:0,tick:0,pat:0,fade:0},this.counter=0,this.lp=[0,0],this.listeners=new Set,this.mutedCh=[!1,!1,!1,!1]}setCart(e){this.cart=e}setSampleRate(e){this.sr=e,this.samplesPerTick=e/120}playSfx(e,t=-1,n=0){if(!this.cart||e<0||e>this.cart.sfx.length)return-1;if((t<0||t>3)&&(t=this.sfxv.findIndex(e=>e.idx<0))<0){let e=0;for(let t=1;t<4;t++)this.sfxv[t].age>this.sfxv[e].age&&(e=t);t=e}let r=this.sfxv[t];return r.idx=e,r.t=n*((e>=this.cart.sfx.length?this.tmpDef:this.cart.sfx[e]).speed||1),r.age=0,r.prevPitch=0,r.lastStep=-1,r.curPitch=void 0,r.v.reset(),r.v.active=!0,r.v.rng=12345+e*977+this.counter,t}stopChannel(e){if(e===-1)for(let e=0;e<4;e++)this.sfxv[e].idx=-1;else e>=0&&e<4&&(this.sfxv[e].idx=-1)}sfxPlaying(e){return this.sfxv.some(t=>t.idx===e)}stopAll(){this.stopChannel(-1),this.stopMusic();for(let e of this.musv)e.state=`off`,e.v.target=0}previewStep(e,t,n,r=0){this.tmpDef={speed:14,loopStart:0,loopEnd:0,len:1,steps:new Uint8Array(128)},this.tmpDef.steps.set([e,t,Math.max(1,n),r],0),this.playSfx(this.cart.sfx.length,3)}playMusic(e=0,t=0){let n=this.cart&&this.cart.song;if(!n||n.order.length===0)return;let r=this.music;r.playing=!0,r.loops=0,r.solo=void 0,r.pos=Math.max(0,Math.min(e,n.order.length-1)),r.row=0,r.tick=0,r.firstRow=!0,r.pat=n.order[r.pos],r.fade=t>0?0:1,r.fadeStep=t>0?1/(t/1e3*120):0,this.emit()}playPattern(e,t=!0){this.playMusic(0);let n=this.music;n.solo=e,n.pat=e,n.soloLoop=t}stopMusic(){this.music.playing=!1,this.music.solo=void 0;for(let e of this.musv)e.state!==`off`&&(e.state=`rel`,e.relFrom=e.env,e.t=0);this.emit()}get musicPos(){return this.music.playing?this.music.pos:-1}emit(){for(let e of this.listeners)e()}preview(e,t,n=3,r=40){this.cart.song,this.triggerNote(n,t,e,15),this.musv[n].autoOff=r}triggerNote(e,t,n,r){let i=this.musv[e];i.pitch=t,i.inst=n,i.vol=r/15,i.state=`atk`,i.t=0,i.env=0,i.autoOff=0,i.vibT=0;let a=this.cart.song.instruments[n];i.v.w=a?a.wave:3,i.v.rng||(i.v.rng=999)}releaseNote(e){let t=this.musv[e];t.state!==`off`&&(t.state=`rel`,t.relFrom=t.env,t.t=0)}musicRow(){let e=this.cart.song,t=this.music,n=e.patterns[t.pat];if(!n){t.playing=!1;return}let r=t.row;for(let e=0;e<4;e++){let t=(r*4+e)*3,i=n.cells[t],a=n.cells[t+1],o=n.cells[t+2];i===127?this.releaseNote(e):i>0?this.triggerNote(e,i-1,a,o):o!==15&&this.musv[e].state!==`off`&&(this.musv[e].vol=o/15)}this.lastRow={pos:t.pos,row:r}}advanceMusic(){let e=this.cart.song,t=this.music;if(t.fade<1&&(t.fade=Math.min(1,t.fade+t.fadeStep)),!t.playing)return;let n=e.patterns[t.pat],r=n?Math.max(1,n.speed):8;if(t.firstRow&&(t.firstRow=!1,this.musicRow()),t.tick++,t.tick>=r){t.tick=0,t.row++;let r=n?n.len:32;if(t.row>=r){if(t.row=0,t.solo!==void 0){if(!t.soloLoop){this.stopMusic();return}}else{if(t.pos++,t.pos>=e.order.length){if(e.loop>=0&&e.loop<e.order.length)t.pos=e.loop,t.loops=(t.loops||0)+1;else{this.stopMusic();return}}t.pat=e.order[t.pos]}}this.musicRow()}}tick(){this.counter++;let e=this.cart;if(e){this.advanceMusic();for(let t=0;t<4;t++){let n=this.sfxv[t];if(n.idx>=0){let t=n.idx>=e.sfx.length?this.tmpDef:e.sfx[n.idx],r=Math.max(1,t.speed),i=n.t/r,a=Math.floor(i);if(t.loopEnd>t.loopStart&&a>=t.loopEnd&&(n.t=t.loopStart*r+(n.t-t.loopEnd*r),a=Math.floor(n.t/r)),a>=(t.len||32))n.idx=-1,n.v.target=0;else{let e=i-a,r=a*4,o=t.steps[r],s=t.steps[r+1],c=t.steps[r+2],l=t.steps[r+3],u=o,d=c/7,f=n.age/120;n.lastStep!==a&&(n.prevPitch=n.curPitch===void 0?o:n.curPitch,n.lastStep=a),n.curPitch=o,l===1?u=o+(n.prevPitch-o)*Math.max(0,1-e*1.5):l===2?u=o+Math.sin(f*hv*7)*.5:l===3?u=o-e*24:l===4?d*=e:l===5?d*=1-e:l===6?u=o+[0,4,7,12][Math.floor(n.age/4)%4]:l===7&&(u=o+[0,3,7,12][Math.floor(n.age/4)%4]),n.v.w=s,n.v.freq=c_(u),n.v.target=d*.26,n.t+=1,n.age+=1}}else n.v.target=0;let r=this.musv[t];if(r.state!==`off`){let n=e.song.instruments[r.inst]||e.song.instruments[0];r.t+=.008333333333333333;let i=n.s/15;if(r.state===`atk`){let e=_v(n.a);r.env=Math.min(1,r.t/e),r.t>=e&&(r.state=`dec`,r.t=0)}else if(r.state===`dec`){let e=_v(n.d);r.env=1+(i-1)*Math.min(1,r.t/e),r.t>=e&&(r.state=`sus`)}else if(r.state===`sus`)r.env=i;else if(r.state===`rel`){let e=_v(n.r);r.env=r.relFrom*Math.max(0,1-r.t/e),r.t>=e&&(r.state=`off`,r.env=0)}r.autoOff>0&&(r.autoOff--,r.autoOff===0&&this.releaseNote(t));let a=n.vib/15,o=a>0?Math.sin(Math.max(0,r.t-.1)*hv*6)*.7*a*(r.state===`atk`?0:1):0;r.v.freq=c_(r.pitch+o),r.v.w=n.wave,r.v.target=r.env*(n.vol/15)*r.vol*.26*this.music.fade}else r.v.target=0}}}render(e,t,n,r=0){let i=this.sr;for(let a=0;a<n;a++){this.tickAcc<=0&&(this.tickAcc+=this.samplesPerTick,this.tick()),--this.tickAcc;let n=0,o=0;for(let e=0;e<4;e++){let t=this.sfxv[e],r=this.musv[e],a=0;(t.idx>=0||t.v.vol>5e-4)&&(a+=t.v.osc(i)),t.idx<0&&!this.mutedCh[e]&&(r.state!==`off`||r.v.vol>5e-4)?a+=r.v.osc(i):t.idx>=0&&(r.v.vol*=.999),n+=a*gv[e][0],o+=a*gv[e][1]}n*=this.master,o*=this.master,this.lp[0]+=(n-this.lp[0])*.55,this.lp[1]+=(o-this.lp[1])*.55,e[r+a]=Math.tanh(this.lp[0]),t[r+a]=Math.tanh(this.lp[1])}}renderSeconds(e){let t=Math.floor(e*this.sr),n=new Float32Array(t),r=new Float32Array(t);return this.render(n,r,t),{L:n,R:r}}},xv=class{constructor(){this.synth=new bv(44100),this.ctx=null,this.node=null,this.status=`idle`,this.error=``,this.muted=!1,this.volume=.8,this.onStatus=null,this.userSuspended=!1}setCart(e){this.synth.setCart(e)}ensure(){if(this.ctx)return this.ctx.state===`suspended`&&this.ctx.resume().then(()=>this.set(`running`)).catch(()=>this.set(`blocked`)),this.status===`running`||this.status===`blocked`||this.status===`idle`;let e=window.AudioContext||window.webkitAudioContext;if(!e)return this.error=`Web Audio is not supported by this browser`,this.set(`unavailable`),!1;try{this.ctx=new e({latencyHint:`interactive`}),this.synth.setSampleRate(this.ctx.sampleRate);let t=this.ctx.createScriptProcessor(2048,0,2);return t.onaudioprocess=e=>{let t=e.outputBuffer.getChannelData(0),n=e.outputBuffer.getChannelData(1);this.synth.master=this.muted?0:this.volume,this.synth.render(t,n,t.length)},t.connect(this.ctx.destination),this.node=t,this.ctx.state===`suspended`?this.ctx.resume().then(()=>this.set(`running`)).catch(()=>this.set(`blocked`)):this.set(`running`),this.ctx.onstatechange=()=>this.userSuspended||this.set(this.ctx.state===`running`?`running`:`blocked`),!0}catch(e){return this.error=`Audio failed to start: `+e.message,this.set(`unavailable`),!1}}set(e){this.status=e,this.onStatus&&this.onStatus(e,this.error)}},Sv=()=>typeof window<`u`&&window.isSecureContext&&!navigator.webdriver&&typeof window.showSaveFilePicker==`function`&&typeof window.showOpenFilePicker==`function`;function Cv(){return Sv()?``:navigator.webdriver?`Automated browser detected: native file dialogs are skipped, saving uses a normal download and opening uses a file chooser.`:window.isSecureContext?`Your browser has no File System Access API: saving uses a normal download.`:`This page is not served over https, so the browser disables the File System Access API: saving uses a normal download and opening uses a file chooser.`}async function wv(e,t,n){if(Sv())try{let r=await window.showSaveFilePicker({suggestedName:t,types:n}),i=await r.createWritable();return await i.write(e),await i.close(),{name:r.name,how:`picker`}}catch(e){if(e&&e.name===`AbortError`)return null;console.warn(`picker save failed, falling back to download`,e)}return function(e,t){let n=URL.createObjectURL(e),r=document.createElement(`a`);r.href=n,r.download=t,r.style.display=`none`,document.body.appendChild(r),r.click(),setTimeout(()=>{r.remove(),URL.revokeObjectURL(n)},2e3)}(e,t),{name:t,how:`download`}}async function Tv(e=`.png,.pgn,.lua,.txt`,t){if(Sv())try{let[e]=await window.showOpenFilePicker({types:t,multiple:!1}),n=await e.getFile();return{name:n.name,bytes:new Uint8Array(await n.arrayBuffer())}}catch(e){if(e&&e.name===`AbortError`)return null;console.warn(`picker open failed, falling back to file input`,e)}return new Promise((t,n)=>{let r=document.createElement(`input`);r.type=`file`,r.accept=e,r.style.display=`none`,document.body.appendChild(r),r.addEventListener(`change`,async()=>{let e=r.files&&r.files[0];if(r.remove(),!e)return t(null);try{t({name:e.name,bytes:new Uint8Array(await e.arrayBuffer())})}catch(e){n(e)}}),r.addEventListener(`cancel`,()=>{r.remove(),t(null)}),r.click()})}var Ev=e=>e===`.`||e===` `?0:parseInt(e,16),ey=class{constructor(e={}){this.cart=v_(),this.cart.title=e.title||`untitled`,this.cart.author=e.author||``,this.cart.description=e.description||``,this.cart.code=``,this.meta=e,this.lastInst=[0,0,0,0]}code(e){return this.cart.code=e,this}sprite(e,t){let n=(e&15)*8,r=(e>>4)*8;return t.forEach((e,t)=>{for(let i=0;i<e.length;i++){let a=n+i,o=r+t;a<128&&o<128&&(this.cart.gfx[o*128+a]=Ev(e[i]))}}),this}flag(e,t){return this.cart.flags[e]=t,this}flags(e){for(let t in e)this.cart.flags[+t]=e[t];return this}map(e,t,n,r={}){return n.forEach((n,i)=>{for(let a=0;a<n.length;a++){let o=n[a],s=r[o];s===void 0&&(s=o===` `||o===`.`?0:parseInt(o,16)||0),e+a<128&&t+i<64&&(this.cart.map[(t+i)*128+e+a]=s)}}),this}mapSet(e,t,n){return this.cart.map[t*128+e]=n,this}mapFill(e,t,n,r,i){for(let a=0;a<r;a++)for(let r=0;r<n;r++)this.mapSet(e+r,t+a,i);return this}sfx(e,t){let n=this.cart.sfx[e];n.speed=t.speed||6,t.loop&&(n.loopStart=t.loop[0],n.loopEnd=t.loop[1]);let r=t.wave??3,i=t.vol??5,a=t.fx??0;return n.steps.fill(0),(t.steps||t.notes||[]).slice(0,32).forEach((e,t)=>{let o,s=r,c=i,l=a;if(Array.isArray(e))[o,s=r,c=i,l=a]=e;else if(typeof e==`number`)o=e;else{let t=String(e).split(`,`);o=t[0],t[1]!==void 0&&t[1]!==``&&(s=+t[1]),t[2]!==void 0&&t[2]!==``&&(c=+t[2]),t[3]!==void 0&&t[3]!==``&&(l=+t[3])}typeof o==`string`&&(o=o===`--`||o===`..`?c=0:l_(o)),o<0&&(o=0),n.steps.set([Math.min(63,o),s,c,l],t*4)}),this}instrument(e,t){return Object.assign(this.cart.song.instruments[e],{name:t.name||`inst`+e},t),this}pattern(e,t){let n=this.cart.song.patterns[e];n.len=t.len||32,n.speed=t.speed||15,n.cells.fill(0);for(let e=0;e<128;e++)n.cells[e*3+2]=15;return(t.ch||[]).forEach((t,r)=>{let i=0;t.slice(0,32).forEach((t,a)=>{let o=String(t).trim().split(/\s+/),s=o[0].toUpperCase(),c=(a*4+r)*3;if(s===`...`||s===`---`||s===``){o[2]!==void 0&&(n.cells[c+2]=parseInt(o[2],16));return}if(s===`OFF`||s===`===`){n.cells[c]=127;return}let l=l_(s);if(l<0)throw Error(`bad note "`+t+`" in pattern `+e);o[1]!==void 0&&(i=parseInt(o[1],10)),n.cells[c]=l+1,n.cells[c+1]=i,n.cells[c+2]=o[2]===void 0?15:parseInt(o[2],16)})}),this}order(e,t=0){return this.cart.song.order=e.slice(),this.cart.song.loop=t,this}build(){return this.cart}},ty=e=>e.map(e=>e+[...e].reverse().join(``)),ny=[{par:3,rows:[`#######`,`#P...f#`,`#.###.#`,`#E....#`,`#######`]},{par:4,rows:[`~#~~#~~#`,`#..f#..#`,`#P...#.~`,`~.#....#`,`#E..#..~`,`#..#...~`,`~#~#~~#~`]},{par:6,rows:[`##~~###~#`,`#..#....~`,`~...#...#`,`~..#....~`,`~.##...##`,`#f..P.#f#`,`~....E..#`,`######~~~`]},{par:7,rows:[`~~~#~###~`,`#...P.f.#`,`~o#.....~`,`~#....f.#`,`##..#...#`,`~......##`,`#.#.....#`,`#..#E...~`,`#~#~~####`]},{par:8,rows:[`~~~~~~~~~~`,`~#......#~`,`~.f..#..f~`,`~..#...#.~`,`~.#...E..~`,`~...#..#.~`,`~P.....f.~`,`~#......#~`,`~~~~~~~~~~`]},{par:10,rows:[`#~~~#####~`,`~.o##.##.#`,`##.....f.#`,`#..o...f.#`,`~.E#.....~`,`~......#.#`,`~.....#.P~`,`#........~`,`~#~###~~#~`]},{par:12,rows:[`~~~~~~###~`,`~#..P.#.f#`,`###....E.#`,`#...#...#~`,`#.#......#`,`~...f.o#.~`,`~..#.....~`,`~....f.o.~`,`#~~###~#~#`]},{par:14,rows:[`~~~#~~~#~~~`,`#o..###.o.~`,`~...#.....~`,`#....f#...~`,`##....#E##~`,`~ff.......~`,`#....#....#`,`#...#P....#`,`###~~~#~~~#`]},{par:8,rows:[`####~#~~~~`,`~.P..f...#`,`~......#.~`,`#.....#x.#`,`#.E...##.~`,`~x##f....#`,`#.......##`,`~.......##`,`~#~####~~#`]},{par:9,rows:[`~#~~#~~~~~`,`~..x..#.f~`,`~.x#x.#..#`,`#.......##`,`#.....P.E~`,`~f.....o.#`,`~..#..##.~`,`#.....#..#`,`#....##..~`,`#####~~###`]},{par:14,rows:[`~###~~~~~##`,`##........~`,`#.x.#..#..#`,`#.o#.#.##.~`,`~.#...x...~`,`~..o....f.~`,`~.f.f.....~`,`~...#..PE#~`,`#...#x...##`,`#~~#####~#~`]},{par:13,rows:[`~##~##~##~~`,`#..#..x.#.~`,`~.o#......#`,`~..#.#....#`,`~E.x...#.##`,`~..P.f#...~`,`#......#.##`,`#.f...#..f~`,`#x.o....#.#`,`~~~##~#~#~~`]},{par:17,rows:[`#~#~#~~~#~##`,`~..f#.#x.xf~`,`~.....#f...~`,`#..#....#..#`,`#.o..##....~`,`#....#.#.#.~`,`###.fo.....~`,`~..#x.P....#`,`~##E..#..o.~`,`~####~~####~`]},{par:18,rows:[`###~~#~#~~#~`,`~.f#E##....#`,`~......#.#.~`,`#..#f##o.P.~`,`~.##.##....~`,`#...f......~`,`#..x..#....#`,`#.x#.o....##`,`~x...#....f~`,`~....o.x#.#~`,`~###~~######`]},{par:22,rows:[`~#~##~~#~#~~#`,`~......#.#..~`,`~.....#.#.P.#`,`~...#..#....~`,`#.##.#..f#x.#`,`~....f..#.##~`,`~.#..f.oE#..~`,`~.##...#....~`,`~of..#o..x.f~`,`#......xx...#`,`~#~#~###~~###`]}],ry=(e,t,n,r=8)=>e.sprite(t,n.map(e=>(e+`.`.repeat(r)).slice(0,r)));function iy(e,t,n,r,i){let a=n.map(e=>(e+`.`.repeat(r)).slice(0,r));for(;a.length&&/^\.*$/.test(a[a.length-1]);)a.pop();for(;a.length<i;)a.unshift(`.`.repeat(r));e.sprite(t,a.slice(a.length-i))}function ay(e){let t=[`........`,`........`,`..1111..`,`.611111.`,`.111991.`,`.11191AA`,`..1111A.`,`.111111.`],n=[`11199911`,`11999991`,`11999991`,`11999991`,`.119991.`,`.111111.`],r=[`..BB.BB.`,`.BBB.BBB`];return e===`walk1`&&(r=[`..BB....`,`.BBB.BB.`]),e===`walk2`&&(r=[`....BB..`,`.BB..BBB`]),e===`jump`&&(n=[`61199916`,`11999991`,`11999991`,`11999991`,`.119991.`,`.111111.`],r=[`..1111..`,`..BBBB..`]),e===`fall`&&(n=[`61199916`,`61999916`,`11999991`,`11999991`,`.119991.`,`.111111.`],r=[`..1..1..`,`.BB..BB.`]),e===`hurt`&&(t[4]=`.111CC1.`,t[5]=`.1111CAA`,n=[`61199916`,`61999916`,`11999991`,`11999991`,`.119991.`,`.111111.`],r=[`..1..1..`,`.BB..BB.`]),e===`blink`&&(t[4]=`.111111.`,t[5]=`.11111AA`),t.concat(n,r)}function oy(e){ry(e,1,[`99999999`,`99999999`,`98999989`,`88988898`,`f8ffff8f`,`ffffffff`,`ffff1fff`,`ffffffff`]),ry(e,2,[`ffffffff`,`fff1ffff`,`ffffffff`,`ffffff8f`,`f8ffffff`,`ffffff1f`,`ffffffff`,`ff1fffff`]),ry(e,3,[`99999999`,`89988899`,`88878888`,`78787887`,`77767777`,`67676766`,`76667676`,`66666666`]),ry(e,4,[`67676767`,`76768676`,`67687676`,`76786767`,`67876676`,`78766767`,`67676767`,`76767676`]),ry(e,5,[`11111111`,`2f222221`,`22222221`,`22222221`,`11111111`,`2221f222`,`22212222`,`22212222`]),ry(e,6,[`99898989`,`88888888`,`12222221`,`22222221`,`11111111`,`2221f222`,`22212222`,`22212222`]),ry(e,7,[`ffffffff`,`ff1fffff`,`fffffff8`,`f1111fff`,`ffffffff`,`ffff1fff`,`8fffffff`,`fff11fff`]),ry(e,8,[`99999999`,`98999899`,`8f8f98f8`,`fffffff1`,`fff1ffff`,`f1fffff1`,`ffff1fff`,`1fff6fff`]),ry(e,9,[`........`,`...1....`,`.1.191.1`,`.191881.`,`19881881`,`18881881`,`18881881`,`11111111`]),ry(e,10,[`88888889`,`87777778`,`87666678`,`87667678`,`87666678`,`87777778`,`88888888`,`11111111`]),ry(e,11,[`88188889`,`87717771`,`87617678`,`81667178`,`87616678`,`87717778`,`88188818`,`11111111`]),ry(e,12,[`........`,`........`,`..BBBB..`,`.B1111B.`,`..1AA1..`,`.1AAAA1.`,`..1AA1..`,`.BBBBBB.`]),ry(e,13,[`........`,`........`,`........`,`........`,`..BBBB..`,`.B1AA1B.`,`.1AAAA1.`,`.BBBBBB.`]),ry(e,14,[`EAEEAEEA`,`E1E1E1E1`,`.1.1.1.1`,`........`,`........`,`........`,`........`,`........`]),ry(e,15,[`11111111`,`18888881`,`.188881.`,`.18881..`,`..181...`,`..11....`,`........`,`........`]),e.flags({1:1,2:1,3:5,4:5,5:1,6:1,7:1,8:1,9:2,10:17,11:17,12:33,13:33,14:8,15:2}),ry(e,16,[`11111111`,`12111112`,`11111111`,`11112111`,`11111111`,`11211111`,`11111211`,`11111111`]),ry(e,17,[`11111111`,`11111111`,`11181111`,`11888111`,`11181111`,`11111111`,`12111112`,`11111111`]),ry(e,18,[`........`,`........`,`..99....`,`.9998.9.`,`99999899`,`98989998`,`88888888`,`........`]),ry(e,19,[`........`,`........`,`........`,`..ff....`,`.fff1.ff`,`ff1ffff1`,`f1ffff1f`,`........`]),ry(e,20,[`........`,`.EEEEEE.`,`.E99E9E.`,`.EEEEEE.`,`...E....`,`...E....`,`...E....`,`..EEE...`]),ry(e,21,[`........`,`...8....`,`..878...`,`.8778.8.`,`.8678878`,`.8678878`,`.8668868`,`.1111111`]),ry(e,22,[`........`,`....D...`,`...D9D..`,`..DD9D.D`,`..D2DDDD`,`.DD2DDD.`,`.D22DD2.`,`.1111111`]),ry(e,23,[`........`,`........`,`...1....`,`...21...`,`..2221..`,`..2221..`,`.22221.1`,`.2222211`]),ry(e,24,[`........`,`..11....`,`.1BB1.1.`,`1AB1BB11`,`1BBBBBB1`,`.1BBB11.`,`..11.1..`,`........`]),ry(e,25,[`........`,`..11....`,`.1AB1.1.`,`1AB1BB11`,`1BBABBB1`,`.1BBB11.`,`..11.1..`,`........`]),ry(e,26,[`...88...`,`..8998..`,`.879978.`,`87999978`,`.879978.`,`..8778..`,`...66...`,`........`]),ry(e,27,[`...99...`,`..9889..`,`.898898.`,`98899889`,`.898898.`,`..9889..`,`...99...`,`........`]),ry(e,28,[`........`,`.CC..CC.`,`CDCCCCCC`,`CCCCCCCC`,`.CCCCCC.`,`..CCCC..`,`...CC...`,`........`]),ry(e,29,[`........`,`..9999..`,`.988998.`,`98899889`,`98998888`,`99888869`,`.998869.`,`..9999..`]),ry(e,30,[`........`,`..9999..`,`.998898.`,`98889989`,`98889889`,`99968889`,`.988889.`,`..9999..`]),ry(e,31,[`.1111111`,`.188888.`,`..1881..`,`..1881..`,`...18...`,`...18...`,`....1...`,`........`]),[`idle`,`walk1`,`walk2`,`jump`,`fall`,`hurt`,`blink`].forEach((t,n)=>{let r=ay(t);e.sprite(32+n,r.slice(0,8)),e.sprite(48+n,r.slice(8))}),e.sprite(40,[`................`,`................`,`.....6666611....`,`..661111111111..`,`.6111111111911AA`,`.111999999111AA`,`..B1111111111BB.`,`..BB........BB..`].map(e=>(e+`.`.repeat(16)).slice(0,16))),ry(e,42,[`........`,`........`,`CC.99.CC`,`C1C11C1C`,`.CCCCCC.`,`CCCCCCCC`,`.C1CC1C.`,`C.C..C.C`]),ry(e,43,[`........`,`........`,`CC.99.CC`,`C1C11C1C`,`.CCCCCC.`,`CCCCCCCC`,`.C1CC1C.`,`.C.CC.C.`]),ry(e,44,[`........`,`........`,`........`,`..8.....`,`.89.....`,`..8.8...`,`...8....`,`........`]),ry(e,45,[`........`,`...9....`,`..999...`,`.99999..`,`..999...`,`...9....`,`........`,`........`]),e.sprite(56,[`................`,`..........ff....`,`....ffffffffff..`,`..ffffffffff1ff.`,`.ffff8888fffff1f`,`ffff88888888ff..`,`.ffff888888ff...`,`..f1ffffff1f....`].map(e=>(e+`.`.repeat(16)).slice(0,16))),e.sprite(58,[`................`,`.........ff.....`,`...ffffffffff...`,`.ffffffffff1ff1.`,`ffff888888ffff1f`,`fff8888888888ff.`,`.ff1ffffffff1f..`,`................`].map(e=>(e+`.`.repeat(16)).slice(0,16))),ry(e,60,[`........`,`........`,`99...99.`,`.999999A`,`..9999AA`,`...99...`,`........`,`........`]),ry(e,61,[`........`,`........`,`........`,`.999999A`,`99999AA.`,`9..99...`,`........`,`........`]),e.sprite(70,[`....1...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`..1FF1..`,`.1FFFF1.`,`.111111.`,`........`].map(e=>(e+`.`.repeat(8)).slice(0,8))),e.sprite(71,[`...BB...`,`..BAAB..`,`..BAAB..`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`...1F...`,`..1FF1..`,`.1FFFF1.`,`.111111.`,`........`].map(e=>(e+`.`.repeat(8)).slice(0,8))),iy(e,64,[`.......11.......`,`......1441......`,`.....144441.....`,`....14444441....`,`.....144441.....`,`....14449441....`,`...1444994441...`,`..144444444441..`,`....14444441....`,`...1444499441...`,`..144499994441..`,`.14444499444441.`,`1444444444444441`,`.11111444411111.`,`......1EE1......`,`......1EE1......`,`......1EE1......`,`................`],16,24),iy(e,66,[`.....111111.....`,`...1119999111...`,`..199999999991..`,`.19999889999991.`,`.19998899999991.`,`1999988999999991`,`1999999999999981`,`1999911111999981`,`1999914444199981`,`1999914444199981`,`1999914444199981`,`1111114444111111`,`.188881444418888`,`.111111111111111`,`................`],16,16),iy(e,68,[`................`,`.....111111.....`,`....19999991....`,`...1991991991...`,`...1999BB9991...`,`....19999991....`,`...111999911....`,`..19999999991...`,`.1999919919991..`,`.1999999999991..`,`.1999919919991..`,`..19999999991...`,`...111111111....`,`................`,`................`,`................`].map(e=>(e+`.`.repeat(16)).slice(0,16))),ry(e,112,[`........`,`.CC..CC.`,`CDCCCCCC`,`CCCCCCCC`,`.CCCCCC.`,`..CCCC..`,`...CC...`,`........`]),ry(e,113,[`........`,`.11..11.`,`1F1111F1`,`11111111`,`.111111.`,`..1111..`,`...11...`,`........`]),ry(e,114,[`........`,`..1111..`,`.111111.`,`.119911.`,`.11191AA`,`..1111..`,`.119911.`,`........`]),ry(e,115,[`........`,`........`,`..BBB.B.`,`.BAABBBB`,`BBBBBBB.`,`.BBBB.BB`,`........`,`........`]),e.sprite(116,[`.9999999999999..`,`9888888888888889`,`1778777877787771`,`.166666666666661`,`..11111111111...`].map(e=>(e+`.`.repeat(16)).slice(0,16)))}function sy(e){let t=new Uint8Array(8192),n=(e,n,r)=>{e>=0&&e<128&&n>=0&&n<32&&(t[n*128+e]=r)},r=(e,n)=>t[n*128+e],i=(e,t,r,i,a)=>{for(let o=0;o<i;o++)for(let i=0;i<r;i++)n(e+i,t+o,a)},a={snow:[1,2],ice:[3,4],cave:[6,5],rock:[8,7]},o=(e,t,r,i)=>{for(let o=e;o<=t;o++){n(o,r,a[i][0]);for(let e=r+1;e<32;e++)n(o,e,a[i][1])}},s=(e,t,r,i)=>{for(let o=e;o<=t;o++)n(o,r,a[i][0]),n(o,r+1,a[i][1])},c=(e,t,r)=>{for(let i=e;i<=t;i++)n(i,r,14)},l=(e,t,r)=>n(e,t,r),u=(e,t,r,i,a,o=224)=>{for(let s=0;s<a;s++){let c=a===1?.5:s/(a-1);n(Math.round(e+(t-e)*c),Math.round(r-i*4*c*(1-c)),o)}},d=(e,t,r,i=224)=>{for(let a=e;a<=t;a++)n(a,r,i)},f=(e,t)=>{r(e,t-3)||(n(e,t-3,64),n(e+1,t-3,65),n(e,t-2,80),n(e+1,t-2,81),n(e,t-1,96),n(e+1,t-1,97))},p=(e,t,r)=>n(e,t-1,r);o(0,25,24,`snow`),o(14,17,23,`snow`),o(18,21,22,`snow`),d(26,29,24,10),o(30,40,24,`snow`),l(3,23,239),d(6,9,22),l(11,23,227),u(14,21,20,2,7),u(25,30,22,3,6),l(33,23,237),l(35,23,227),n(37,23,12),c(35,39,16),l(37,15,225),u(34,36,20,1,3),f(1,24),f(12,24),f(23,24),f(31,24),f(40,24),p(7,24,18),p(16,23,18),((e,t)=>{n(e,20,68),n(19,20,69),n(e,21,84),n(19,21,85)})(18,22),p(20,22,19),p(5,24,20),p(34,24,19),p(38,24,18),p(9,24,19),o(41,52,25,`ice`),l(43,24,228),d(44,48,23),n(50,24,9),n(51,24,9),u(47,52,22,3,5),l(54,25,233),l(58,25,234),o(60,69,25,`ice`),c(50,52,22),c(55,57,19),l(56,18,225),u(53,59,21,2,7),l(62,24,228),n(66,24,9),n(67,24,9),d(60,64,23),d(63,64,25,0),i(63,25,2,7,0),n(63,25,10),n(64,25,10),l(61,24,237),p(44,25,21),p(58,25,0),p(68,25,21),c(45,49,20),d(45,49,19),i(70,8,31,24,7);for(let e=70;e<=100;e++)n(e,8,8);i(70,18,15,7,16);for(let e=70;e<=84;e++)e%5==2&&n(e,21,17);o(70,78,25,`cave`),i(79,25,4,7,0),i(79,25,4,4,16),o(83,92,25,`cave`),i(85,18,8,6,5),i(85,24,8,1,16);for(let e=85;e<=92;e++)n(e,25,3);i(93,9,7,16,16),i(93,8,7,1,0);for(let e=10;e<25;e+=3)n(96,e,17);o(93,99,25,`cave`),i(72,18,5,2,5),n(73,20,15),n(74,20,15),n(75,20,15),l(77,18,232),l(82,18,232),l(88,23,224),d(72,76,23),l(71,24,224),s(75,78,22,`cave`),l(76,21,225),l(79,21,231),l(84,20,231),u(78,83,22,3,6),l(73,24,237),d(86,91,24),p(72,25,21),p(77,25,22),p(81,25,0),p(83,25,23),p(90,25,0),n(96,24,9),n(97,24,9),l(94,23,226),c(94,96,22),c(97,99,19),c(94,96,16),c(97,99,13),c(94,96,10),d(94,96,21),d(97,99,18),d(94,96,15),l(98,12,224),l(95,9,224),l(98,24,231),l(94,13,231),n(95,24,237),p(93,25,21),p(99,25,22),o(100,102,8,`rock`),o(103,105,9,`rock`),o(106,108,10,`rock`),l(101,7,237),l(100,6,229),u(104,111,7,3,6),l(110,6,231),l(111,9,224),o(113,120,11,`rock`),l(116,10,227),l(119,10,227),c(104,106,6),l(105,5,225),n(104,4,224),n(106,4,224),u(110,117,9,3,6),l(121,11,235),l(121,6,236),n(121,11,235),n(121,6,236),o(124,127,6,`snow`),l(125,5,238),d(113,118,9,0),u(111,117,8,2,6),f(100,8),p(127,6,18),l(122,4,224),l(123,3,225);for(let n=0;n<32;n++)for(let r=0;r<128;r++)t[n*128+r]&&e.mapSet(r,n,t[n*128+r])}var cy=(e,t,n)=>{let r=e.trim().split(/\s+/),i=[];for(let e=0;e<32;e++){let a=r[e]||`.`;if(a===`.`)i.push(`...`);else if(a===`-`)i.push(`OFF`);else if(a===`k`)i.push(`E2 4 F`);else if(a===`s`)i.push(`C4 3 C`);else if(a===`h`)i.push(`C5 2 8`);else if(a===`H`)i.push(`C5 2 4`);else{let[e,r]=a.split(`:`);i.push(e+` `+t+(r||n?` `+(r||n):``))}}return i},ly=(e,t,n)=>[e,`.`,t,`.`,e,`.`,t,`.`,e,`.`,t,`.`,e,`.`,n,`.`].join(` `),uy=(e,t,n,r)=>[e,`.`,t,`.`,n,`.`,t,`.`,r,`.`,n,`.`,t,`.`,n,`.`].join(` `),dy=(e,t,n)=>[e,t,n,t,e,t,n,t,e,t,n,t,e,t,n,t].join(` `),fy=`k . h . s . h . k . h k s . h .`,py=`k . h . s . h . k . s s s s s s`,my=e=>e+` . . . . . . . . . . . . . . .`;function hy(e){e.sfx(0,{speed:2,wave:4,vol:7,notes:[28,32,36,40,43,45]}),e.sfx(1,{speed:2,wave:6,vol:7,notes:[14,10,6,`4,6,3,5`]}),e.sfx(2,{speed:3,wave:6,vol:7,fx:5,notes:[34,36,38,40,38,36,34,32,30,28]}),[[36,43],[38,45],[40,47],[43,50],[45,52]].forEach(([t,n],r)=>e.sfx(3+r,{speed:2,wave:4,vol:5,notes:[t,t,n,n,n,n]})),e.sfx(8,{speed:3,wave:7,vol:7,notes:[36,40,43,48,52,55,60,64,`64,7,4,5`]}),e.sfx(9,{speed:2,wave:3,vol:7,notes:[`26,3,5,3`,`20,3,5,3`,`16,6,6,3`,`8,6,5,5`]}),e.sfx(10,{speed:3,wave:2,vol:7,fx:3,notes:[30,26,22,18]}),e.sfx(11,{speed:4,wave:2,vol:7,fx:1,notes:[30,28,25,22,19,16,12,9,6,3,`0,2,3,5`]}),e.sfx(12,{speed:2,wave:1,vol:7,fx:1,notes:[16,24,32,40,48,52,56,56,`56,1,4,5`]}),e.sfx(13,{speed:4,wave:7,vol:7,notes:[36,40,43,48,43,48,52,55,60,`60,7,3,5`]}),e.sfx(14,{speed:3,wave:3,vol:7,notes:[36,43,48,52,55,60,55,60,64,64,`64,3,3,5`]}),e.sfx(15,{speed:3,wave:6,vol:7,fx:2,notes:[8,10,6,9,5,8,4]}),e.sfx(16,{speed:2,wave:6,vol:7,fx:5,notes:[36,30,26,20,16,12,8]}),e.sfx(17,{speed:2,wave:1,vol:7,fx:1,notes:[10,14,18,22,14]}),e.sfx(18,{speed:3,wave:3,vol:7,notes:[36,43,48,55]}),e.sfx(19,{speed:3,wave:6,vol:7,fx:5,notes:[26,22,20,16,12,8]}),e.sfx(20,{speed:3,wave:0,vol:7,notes:[36,40,43,48,52,55]}),e.sfx(21,{speed:2,wave:6,vol:7,notes:[16,10,6]}),e.sfx(23,{speed:3,wave:3,vol:7,notes:[43,36]})}function gy(e){e.instrument(0,{name:`lead`,wave:4,vol:15,a:0,d:6,s:11,r:4,vib:0}),e.instrument(1,{name:`bass`,wave:1,vol:15,a:0,d:5,s:13,r:3,vib:0}),e.instrument(2,{name:`hat`,wave:6,vol:9,a:0,d:2,s:0,r:1,vib:0}),e.instrument(3,{name:`snare`,wave:6,vol:14,a:0,d:5,s:0,r:3,vib:0}),e.instrument(4,{name:`kick`,wave:0,vol:14,a:0,d:5,s:0,r:3,vib:0}),e.instrument(5,{name:`arp`,wave:5,vol:12,a:0,d:5,s:5,r:3,vib:0}),e.instrument(6,{name:`pad`,wave:7,vol:11,a:5,d:8,s:9,r:8,vib:0}),e.instrument(7,{name:`bell`,wave:0,vol:15,a:0,d:9,s:4,r:8,vib:0}),e.instrument(8,{name:`deep pad`,wave:1,vol:13,a:6,d:8,s:9,r:9,vib:0}),e.instrument(9,{name:`lead2`,wave:3,vol:12,a:0,d:6,s:10,r:4,vib:3}),e.instrument(10,{name:`fanfare`,wave:4,vol:15,a:0,d:7,s:11,r:5,vib:1});let t=(t,n,r,i,a,o,s,c)=>e.pattern(t,{speed:n,ch:[cy(r,i),cy(a,1),cy(o,s),cy(c,0)]});t(0,16,`E5 . . . G5 . . . C6 . . . G5 . . .  A5 . . . E5 . . . C6 . . . E5 . . .`,7,`C3 . . . . . . . C3 . . . . . . . A2 . . . . . . . A2 . . . . . . .`,my(`C4`)+` `+my(`A3`),6,`h . . . h . . . h . . . h . . . h . . . h . . . h . . . h . . H`),t(1,16,`F5 . . . A5 . . . C6 . . . A5 . . .  G5 . . . B5 . . . D6 . . . B5 . . .`,7,`F2 . . . . . . . F2 . . . . . . . G2 . . . . . . . G2 . . . . . . .`,my(`F3`)+` `+my(`G3`),6,`h . . . h . . . h . . . h . . . h . . . h . . . h . . . h . H H`),e.pattern(2,{len:1,speed:1,ch:[]}),t(3,13,`E5 . G5 . C6 . . G5 . E5 . G5 . . . .  A5 . . E5 . . C6 . A5 . C6 . E6 . . .`,0,ly(`C3`,`C4`,`G3`)+` `+ly(`A2`,`A3`,`E3`),uy(`C4`,`E4`,`G4`,`C5`)+` `+uy(`A3`,`C4`,`E4`,`A4`),5,fy+` `+fy),t(4,13,`F5 . A5 . C6 . A5 . F5 . A5 . . . . .  G5 . B5 . D6 . B5 . G5 . D6 . B5 . G5 .`,0,ly(`F2`,`F3`,`C3`)+` `+ly(`G2`,`G3`,`D3`),uy(`F3`,`A3`,`C4`,`F4`)+` `+uy(`G3`,`B3`,`D4`,`G4`),5,fy+` `+fy),t(5,13,`C6 . . B5 . . A5 . G5 . . E5 . G5 . .  A5 . C6 . E6 . D6 . C6 . A5 . . . . .`,0,ly(`C3`,`C4`,`G3`)+` `+ly(`A2`,`A3`,`E3`),uy(`C4`,`E4`,`G4`,`C5`)+` `+uy(`A3`,`C4`,`E4`,`A4`),5,fy+` `+fy),t(14,13,`F5 . . A5 . . C6 . A5 . . F5 . A5 . .  G5 . F5 . E5 . D5 . C5 . . . . . . .`,0,ly(`F2`,`F3`,`C3`)+` `+ly(`G2`,`G3`,`D3`),uy(`F3`,`A3`,`C4`,`F4`)+` `+uy(`G3`,`B3`,`D4`,`G4`),5,fy+` `+py),t(6,17,`A5 . . . . . E5 . . . C6 . . . . .  . . . . C6 . . . A5 . . . F5 . . .`,7,my(`A2`)+` `+my(`F2`),uy(`A3`,`C4`,`E4`,`A4`)+` `+uy(`F3`,`A3`,`C4`,`F4`),8,`k . . . . . . . k . . . . . h . . k . . . . . . . k . . . . . h .`),t(7,17,`D5 . . . F5 . . . A5 . . . . . . .  E5 . . . G#5 . . . B5 . . . . . . .`,7,my(`D3`)+` `+my(`E3`),uy(`D4`,`F4`,`A4`,`D5`)+` `+uy(`E4`,`G#4`,`B4`,`E5`),8,`k . . . . . . . k . . . . . h . . k . . . . . . . k . . . h . h h`);let n=(e,t)=>[e,`.`,e,`.`,e,`.`,t,`.`,e,`.`,e,`.`,t,`.`,e,`.`].join(` `);t(8,12,`D5 . F5 . A5 . F5 . D6 . . C6 . A5 . .  A#5 . . A5 . F5 . . G5 . A5 . A#5 . . .`,9,n(`D3`,`D4`)+` `+n(`A#2`,`A#3`),dy(`D4`,`F4`,`A4`)+` `+dy(`A#3`,`D4`,`F4`),5,fy+` `+fy),t(9,12,`C6 . . A5 . F5 . . A5 . C6 . F6 . . .  E6 . D6 . C6 . G5 . E5 . G5 . C6 . . .`,9,n(`F2`,`F3`)+` `+n(`C3`,`C4`),dy(`F4`,`A4`,`C5`)+` `+dy(`E4`,`G4`,`C5`),5,fy+` `+fy),t(10,12,`A5 . D6 . F6 . D6 . A5 . . G5 . A5 . .  E6 . . C#6 . A5 . . E5 . A5 . C#6 . . .`,9,n(`D3`,`D4`)+` `+n(`A2`,`A3`),dy(`D4`,`F4`,`A4`)+` `+dy(`E4`,`A4`,`C#5`),5,fy+` `+py),t(11,10,`C5 . E5 . G5 . C6 . . . C6 . D6 . E6 .  G6 . . . . . E6 . C6 . . . . . . .`,10,`C3 . C4 . C3 . C4 . G2 . G3 . G2 . G3 .  C3 . . . . . . . C3 . . . . . . .`,uy(`C4`,`E4`,`G4`,`C5`)+` `+uy(`E4`,`G4`,`C5`,`E5`),5,`k . h . s . h . k . h . s . s s  k . . . . . . . k . . . . . . .`),t(12,18,`E5 . . . D5 . . . C5 . . . A4 . . .  B4 . . . . . . . A4 . . . . . . .`,9,`A2 . . . . . . . F2 . . . . . . .  E2 . . . . . . . A2 . . . . . . .`,my(`A3`)+` `+my(`E3`),8,`. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .`),e.pattern(13,{len:1,speed:1,ch:[]});let r=[[`TITLE`,[0,1]],[`OVER`,[3,4,3,5,14]],[`CAVE`,[6,7]],[`NIGHT`,[8,9,8,10]],[`WIN`,[11]],[`GAMEOVER`,[12]]],i=[],a=``;for(let[e,t]of r)a+=`M_${e}=${i.length} `,i.push(...t),a+=`M_${e}_END=${i.length} `,i.push(2);return e.order(i,0),a+`
`}var _y=String.raw`
-- FLOE HOPPER ------------------------------------------------------------------------------
FL={} ORIG={} SP={}
SOLID,HAZ,ICE,ONE,CRUM,SPRG=1,2,4,8,16,32
WW,WH,WATER=1024,256,232
state="title" st=0
cam={x=0,y=0,ty=0}
shake=0
E={} PT={} TT={} armed={}
score,fish,gems,lives,hi=0,0,0,3,0
tfish,tgems=0,0
combo,combot=0,0
ptime=0
sch=2
startx,starty=24,200
cp=nil
zone=1
SIGNS={
 {x=32,y=184,t="Z = JUMP"},
 {x=104,y=184,t="HOLD JUMP = HIGHER"},
 {x=176,y=184,t="X = BELLY SLIDE"},
 {x=200,y=184,t="ICE CRACKS - RUN!"},
 {x=272,y=184,t="SPRING UP!"},
 {x=336,y=192,t="ICE IS SLIPPERY"},
 {x=656,y=192,t="TUNNEL AHEAD: SLIDE"},
}

-- ===== helpers =====
function snd(n) sch=(sch==2) and 3 or 2 sfx(n,sch) end
function tx_(s,x,y,c) text(s,x+1,y+1,1) text(s,x,y,c) end
function ctext(s,y,c) tx_(s,64-textw(s)//2,y,c) end
function part(x,y,vx,vy,life,col,g)
  if #PT>160 then return end
  PT[#PT+1]={x=x,y=y,vx=vx,vy=vy,l=life,c=col,g=g or 0.08}
end
function burst(x,y,n,col,spd,life,g)
  for i=1,n do
    local a=rnd(6.283) local s=rnd(spd or 1.5)+0.3
    local c=col if type(col)=="table" then c=col[rndi(#col)] end
    part(x,y,cos(a)*s,sin(a)*s-0.5,(life or 20)+rnd(12),c,g)
  end
end
function tf(tx,ty)
  if tx<0 or tx>=128 then return 1 end
  if ty<0 or ty>=32 then return 0 end
  return FL[mget(tx,ty)] or 0
end
function aabb(ax,ay,aw,ah,bx,by,bw,bh) return ax<bx+bw and bx<ax+aw and ay<by+bh and by<ay+ah end

function movex(e,dx)
  e.x=e.x+dx
  local ty0,ty1=flr(e.y/8),flr((e.y+e.h-0.01)/8)
  if dx>0 then
    local tx=flr((e.x+e.w-0.01)/8)
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then e.x=tx*8-e.w return true end end
  elseif dx<0 then
    local tx=flr(e.x/8)
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then e.x=(tx+1)*8 return true end end
  end
  return false
end
function movey(e,dy)
  local oy=e.y+e.h
  e.y=e.y+dy
  local tx0,tx1=flr(e.x/8),flr((e.x+e.w-0.01)/8)
  if dy>=0 then
    local ty=flr((e.y+e.h)/8)
    for tx=tx0,tx1 do
      local f=tf(tx,ty)
      if (f&1)~=0 or ((f&8)~=0 and oy<=ty*8+0.01) then e.y=ty*8-e.h e.vy=0 return 1,tx0,tx1,ty end
    end
  else
    local ty=flr(e.y/8)
    for tx=tx0,tx1 do if (tf(tx,ty)&1)~=0 then e.y=(ty+1)*8 e.vy=0 return -1 end end
  end
  return 0
end
function headroom(p)
  -- is there room for the standing hitbox (12 high)?
  local bot=p.y+p.h
  local ty0,ty1=flr((bot-12)/8),flr((p.y-0.01)/8)
  for tx=flr(p.x/8),flr((p.x+p.w-0.01)/8) do
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then return false end end
  end
  return true
end
function under(p,mask)
  local ty=flr((p.y+p.h+0.5)/8)
  local a=tf(flr((p.x+1)/8),ty) local b=tf(flr((p.x+p.w-1)/8),ty)
  return ((a|b)&mask)~=0
end

-- ===== big title logo (custom 5x7 letters) =====
GL={
 F={"#####","#....","#....","####.","#....","#....","#...."},
 L={"#....","#....","#....","#....","#....","#....","#####"},
 O={".###.","#...#","#...#","#...#","#...#","#...#",".###."},
 E={"#####","#....","#....","####.","#....","#....","#####"},
 H={"#...#","#...#","#...#","#####","#...#","#...#","#...#"},
 P={"####.","#...#","#...#","####.","#....","#....","#...."},
 R={"####.","#...#","#...#","####.","#.#..","#..#.","#...#"},
}
-- bake a logo word into the sprite sheet (x3 scale, outline + drop shadow) so drawing it is one sspr
function bake(s,sy,sc)
  local W=#s*6*sc-sc+8 local H=7*sc+8
  local function on(x,y)
    x=x-4 y=y-4
    if x<0 or y<0 then return false end
    local gx,gy=x//sc,y//sc
    if gy>6 then return false end
    local g=GL[s:sub(gx//6+1,gx//6+1)]
    local cx=gx%6
    return g~=nil and cx<5 and g[gy+1]:sub(cx+1,cx+1)=="#"
  end
  for y=0,H-1 do for x=0,W-1 do
    local c=0
    if on(x,y) then c=((y-4)//sc>=4) and 8 or 9
    elseif on(x-1,y) or on(x+1,y) or on(x,y-1) or on(x,y+1) then c=6
    elseif on(x-2,y-2) or on(x-1,y-1) or on(x-2,y-1) or on(x-1,y-2) then c=1 end
    if c~=0 then sset(x,sy+y,c) end
  end end
  return W,H
end

-- ===== world loading =====
function init()
  for t=0,255 do FL[t]=fget(t) end
  hi=dget(0)
  for ty=0,31 do for tx=0,127 do
    local t=mget(tx,ty)
    if t>=224 then SP[#SP+1]={t,tx,ty} mset(tx,ty,0)
    elseif t>0 then ORIG[ty*128+tx]=t end
  end end
  tfish,tgems=0,0
  for _,s in ipairs(SP) do if s[1]==224 then tfish=tfish+1 elseif s[1]==225 then tgems=tgems+1 end end
  spawn_player(startx,starty)
  LW1,LH1=bake("FLOE",64,3) LW2,LH2=bake("HOPPER",93,3)
  cam.x=0 cam.y=96
  music(M_TITLE)
  mus_loop,mus_start,mus_stop=true,M_TITLE,M_TITLE_END
end

function load_world()
  for ty=0,31 do for tx=0,127 do
    local o=ORIG[ty*128+tx] or 0
    if mget(tx,ty)~=o then mset(tx,ty,o) end
  end end
  E,PT,TT,armed={},{},{},{}
  local hs,he,vs,ve={},{},{},{}
  for _,s in ipairs(SP) do
    local t,tx,ty=s[1],s[2],s[3]
    local x,y=tx*8,ty*8
    if t==224 then E[#E+1]={k="fish",x=x,y=y,ph=rnd(6)}
    elseif t==225 then E[#E+1]={k="gem",x=x,y=y,ph=rnd(6)}
    elseif t==226 then E[#E+1]={k="heart",x=x,y=y,ph=rnd(6)}
    elseif t==227 then E[#E+1]={k="crab",x=x+0.5,y=y+2,w=7,h=6,vx=(chance(0.5) and 0.35 or -0.35),vy=0,f=0}
    elseif t==228 then E[#E+1]={k="seal",x=x-3,y=y+1,w=14,h=7,vx=0,vy=0,dir=-1,cd=rndi(30,90),air=false}
    elseif t==229 then E[#E+1]={k="spawner",x=x,y=y,cd=0}
    elseif t==231 then E[#E+1]={k="gull",x=x,y=y,bx=x,by=y,w=7,h=5,ph=rnd(6),dir=1}
    elseif t==232 then E[#E+1]={k="icicle",x=x+2,y=y,w=4,h=7,s=0,t=0,vy=0,y0=y}
    elseif t==233 then hs[#hs+1]={tx,ty}
    elseif t==234 then he[#he+1]={tx,ty}
    elseif t==235 then vs[#vs+1]={tx,ty}
    elseif t==236 then ve[#ve+1]={tx,ty}
    elseif t==237 then E[#E+1]={k="cp",x=x,y=y,on=false}
    elseif t==238 then E[#E+1]={k="goal",x=x,y=y}
    elseif t==239 then startx,starty=x+4,y+8 end
  end
  for i,a in ipairs(hs) do local b=he[i]
    E[#E+1]={k="plat",x=a[1]*8,y=a[2]*8,w=16,h=5,ax=0,lo=a[1]*8,hi=b[1]*8,dir=1,sp=0.45,dx=0,dy=0}
  end
  for i,a in ipairs(vs) do local b=ve[i]
    E[#E+1]={k="plat",x=a[1]*8,y=a[2]*8+2,w=16,h=5,ax=1,lo=b[2]*8,hi=a[2]*8+2,dir=1,sp=0.4,dx=0,dy=0}
  end
end

function new_game()
  score,fish,gems,lives=0,0,0,3
  ptime=0 combo=0 combot=0 cp=nil
  load_world()
  spawn_player(startx,starty)
  cam_update(true)
  state="play" st=0
  play_zone_music(true)
end

function spawn_player(x,y)
  P={x=x-3,y=y-12,w=6,h=12,vx=0,vy=0,face=1,ground=false,coyote=0,jbuf=0,slide=false,scd=0,inv=0,hp=3,
     anim=0,dead=false,dt=0,jumping=false,riding=nil,pb=y,sq=0,water=false}
end
function respawn()
  local x,y=startx,starty
  if cp then x,y=cp.x+4,cp.y+8 end
  spawn_player(x,y) P.inv=90
  cam_update(true)
end

-- ===== music zones =====
function zone_of(p)
  local tx=flr((p.x+3)/8)
  if tx>=101 or (tx>=93 and p.y<70) then return 4 end
  if tx>=70 and tx<=100 then return 3 end
  return 1
end
function play_zone_music(force)
  local z=zone_of(P)
  if z==zone and not force then return end
  zone=z
  if z==1 then mus_start,mus_stop=M_OVER,M_OVER_END
  elseif z==3 then mus_start,mus_stop=M_CAVE,M_CAVE_END
  else mus_start,mus_stop=M_NIGHT,M_NIGHT_END end
  mus_loop=true
  music(mus_start,400)
end
function music_poll()
  if mus_stop and musicpos()==mus_stop then
    if mus_loop then music(mus_start) else music(-1) mus_stop=nil end
  end
end
function jingle(a,b) mus_start,mus_stop,mus_loop=a,b,false music(a) end

-- ===== player =====
function start_slide(p,dir)
  p.slide=true p.y=p.y+7 p.h=5
  local s=max(abs(p.vx)+0.7,1.9)
  p.vx=s*(dir~=0 and dir or p.face)
  p.face=sgn(p.vx)
  snd(2) burst(p.x+3,p.y+p.h,5,{9,8},0.8,14,0.02)
end
function end_slide(p) p.slide=false p.y=p.y-7 p.h=12 p.scd=12 end

function hurt(srcx)
  local p=P
  if p.inv>0 or p.dead then return end
  p.hp=p.hp-1
  if p.hp<=0 then kill_player() return end
  if p.slide and headroom(p) then end_slide(p) end
  p.inv=100 p.vy=-2.6 p.vx=((p.x+3)<srcx) and -1.6 or 1.6
  p.ground=false shake=6 snd(10)
  burst(p.x+3,p.y+6,8,{12,13,9},1.6,18)
end
function kill_player(water)
  local p=P
  if p.dead then return end
  p.dead=true p.dt=0 lives=lives-1 p.vx=0 p.vy=-3.2 p.slide=false p.h=12
  if water then p.water=true p.vy=0 snd(19)
    burst(p.x+3,WATER,14,{8,9,7},1.8,24,0.12)
  else snd(11) shake=8 burst(p.x+3,p.y+6,14,{12,13,9,10},2,26) end
  music(-1)
end
function game_over()
  state="over" st=0
  if score>hi then hi=score dset(0,hi) end
  jingle(M_GAMEOVER,M_GAMEOVER_END)
end
function win_level()
  state="win" st=0
  local secs=flr(ptime/60)
  bonus=max(0,240-secs)*5+lives*200
  score=score+500+bonus
  newbest=false
  if score>hi then hi=score dset(0,hi) newbest=true end
  jingle(M_WIN,M_WIN_END) snd(14)
  P.vx=0
  for i=1,50 do part(cam.x+rnd(128),cam.y-rnd(40),rnd(1)-0.5,rnd(1)+0.3,200,({12,10,7,9,13,5})[rndi(6)],0.01) end
end
function add_fish()
  fish=fish+1 score=score+10
  combot=45 combo=combo+1
  snd(3+min(combo-1,4))
  if fish%40==0 then lives=lives+1 snd(14) msg={"1UP!",90} end
end

function player_update()
  local p=P
  if p.dead then
    p.dt=p.dt+1 p.vy=min(p.vy+0.2,4)
    if not p.water then p.y=p.y+p.vy p.x=p.x+p.vx end
    if p.dt==80 then if lives<0 then game_over() else respawn() play_zone_music(true) end end
    return
  end
  local rp=p.riding
  if rp then movex(p,rp.dx) p.y=rp.y-p.h end
  p.riding=nil
  if p.inv>0 then p.inv=p.inv-1 end
  p.pb=p.y+p.h
  local dir=0
  if btn(LEFT) then dir=dir-1 end
  if btn(RIGHT) then dir=dir+1 end
  local dn=btn(DOWN) or btn(BTN_B)
  local ice=p.ground and under(p,ICE)
  if btnp(BTN_A) then p.jbuf=6 elseif p.jbuf>0 then p.jbuf=p.jbuf-1 end
  if p.ground then p.coyote=6 elseif p.coyote>0 then p.coyote=p.coyote-1 end
  if p.scd>0 then p.scd=p.scd-1 end
  -- slide state
  if p.slide then
    if (not dn) or abs(p.vx)<0.25 then
      if headroom(p) then end_slide(p) elseif abs(p.vx)<0.5 and dir~=0 then p.vx=dir*0.6 end
    end
    if not p.ground then if headroom(p) then end_slide(p) end end
  elseif dn and p.ground and p.scd<=0 and (abs(p.vx)>0.4 or dir~=0) then
    start_slide(p,dir)
  end
  -- horizontal
  if p.slide then
    local fr=ice and 0.004 or 0.014
    p.vx=p.vx-sgn(p.vx)*min(abs(p.vx),fr)
    if p.ground and chance(0.5) then part(p.x+3-p.face*3,p.y+p.h-1,-p.face*0.3,-0.2,12,ice and 8 or 9,0.01) end
  else
    local acc,fr,top=0.14,0.16,1.35
    if ice then acc,fr=0.035,0.012 end
    if not p.ground then acc,fr=0.10,0.015 end
    if dir~=0 then
      p.face=dir
      local a=acc
      if p.vx*dir<0 and p.ground and not ice then a=acc*2.2 end
      if p.vx*dir<top then p.vx=min(top,p.vx*dir+a)*dir
      elseif p.ground and not ice then p.vx=p.vx*0.96 end
    else
      p.vx=p.vx-sgn(p.vx)*min(abs(p.vx),fr)
    end
  end
  -- jump
  if p.jbuf>0 and p.coyote>0 and ((not p.slide) or headroom(p)) then
    if p.slide then end_slide(p) end
    p.vy=-4.3 p.ground=false p.coyote=0 p.jbuf=0 p.jumping=true
    snd(0) burst(p.x+3,p.y+p.h,4,{9,8},0.7,12,0.02)
  end
  local g=0.28
  if btn(BTN_A) and abs(p.vy)<1 then g=0.2 end
  p.vy=min(p.vy+g,4.2)
  if p.vy<-1.2 and p.jumping and not btn(BTN_A) then p.vy=p.vy*0.5 end
  local vyb=p.vy
  if movex(p,p.vx) then
    if p.slide and abs(p.vx)>1.2 then shake=4 snd(21) burst(p.x+3+p.face*3,p.y+3,6,{9,8,15},1.2,14) end
    p.vx=0
  end
  local r,tx0,tx1,ty=movey(p,p.vy)
  local landed=(r==1)
  -- moving platforms
  if not landed and p.vy>=0 then
    for i=1,#E do local e=E[i]
      if e.k=="plat" and p.x+p.w>e.x+1 and p.x<e.x+e.w-1 and p.pb<=e.y-e.dy+5 and p.y+p.h>=e.y and p.y+p.h<=e.y+9 then
        p.y=e.y-p.h p.vy=0 landed=true p.riding=e
        break
      end
    end
  end
  if landed then
    if not p.ground and vyb>1.5 then burst(p.x+3,p.y+p.h,4,{9,8},0.8,10,0.02) snd(1) p.sq=6 end
    p.jumping=false
    if ty then
      for tx=tx0,tx1 do
        local f=tf(tx,ty)
        if (f&SPRG)~=0 then
          p.vy=btn(BTN_A) and -7 or -6.2 landed=false p.jumping=btn(BTN_A)
          mset(tx,ty,13) TT[#TT+1]={x=tx,y=ty,t=9,id=12}
          snd(12) burst(tx*8+4,ty*8+2,6,{10,11,9},1.2,14)
        elseif (f&CRUM)~=0 and not armed[ty*128+tx] then
          armed[ty*128+tx]=true
          TT[#TT+1]={x=tx,y=ty,t=24,id=11,fx=1,k=15}
        end
      end
    end
  end
  p.ground=landed
  if p.slide==false and p.ground then p.anim=p.anim+abs(p.vx)*0.18 end
  -- hazards
  local x0,x1=flr((p.x+1)/8),flr((p.x+p.w-1)/8)
  local y0,y1=flr((p.y+1)/8),flr((p.y+p.h-1)/8)
  for ty2=y0,y1 do for tx2=x0,x1 do
    local t=mget(tx2,ty2)
    if t==9 or t==15 then
      local hy=(t==9) and ty2*8+3 or ty2*8
      if p.y+p.h-1>hy and p.y+1<hy+5 then hurt(tx2*8+4) end
    end
  end end
  if p.y+p.h>WATER+5 then kill_player(true) end
  if combot>0 then combot=combot-1 else combo=0 end
end

-- ===== tile timers (crumble / spring / respawn) =====
function tiles_update()
  for i=#TT,1,-1 do
    local t=TT[i]
    t.t=t.t-1
    if t.t<=0 then
      if t.fx==1 then
        -- cracked -> gone
        mset(t.x,t.y,0) snd(15) burst(t.x*8+4,t.y*8+4,10,{8,7,9},1.3,22,0.12)
        t.id=10 t.t=260 t.fx=2 t.k=nil
      elseif t.fx==2 then
        local p=P
        if aabb(p.x,p.y,p.w,p.h,t.x*8,t.y*8,8,8) then t.t=20
        else mset(t.x,t.y,10) armed[t.y*128+t.x]=nil table.remove(TT,i) burst(t.x*8+4,t.y*8+4,4,{9,8},0.6,12,0) end
      else
        mset(t.x,t.y,t.id) table.remove(TT,i)
      end
    elseif t.k and t.t==12 and t.fx==1 then
      -- visual: cracked sprite shortly before breaking
      mset(t.x,t.y,11)
    end
  end
end

-- ===== entities =====
function kill_enemy(e,stomp)
  e.dead=true score=score+50 snd(9)
  local cx,cy=e.x+e.w/2,e.y+e.h/2
  burst(cx,cy,10,(e.k=="crab") and {12,13,9} or {15,8,9},1.6,18)
  part(cx,cy-4,0,-0.6,22,10,0)
end
function ents_update()
  local cl,cr=cam.x-56,cam.x+184
  local p=P
  for i=#E,1,-1 do
    local e=E[i]
    if e.dead then table.remove(E,i) else
      local act=e.x>cl and e.x<cr
      e.act=act
      local k=e.k
      if k=="plat" then
        if act or p.riding==e then
          local ox,oy=e.x,e.y
          if e.ax==0 then e.x=e.x+e.dir*e.sp if e.x>=e.hi then e.x=e.hi e.dir=-1 elseif e.x<=e.lo then e.x=e.lo e.dir=1 end
          else e.y=e.y+e.dir*e.sp if e.y>=e.hi then e.y=e.hi e.dir=-1 elseif e.y<=e.lo then e.y=e.lo e.dir=1 end end
          e.dx,e.dy=e.x-ox,e.y-oy
        else e.dx,e.dy=0,0 end
      elseif act then
        if k=="crab" then
          e.vy=min(e.vy+0.2,3)
          if movex(e,e.vx) then e.vx=-e.vx end
          local r=movey(e,e.vy)
          if r==1 then
            local ahead=(e.vx>0) and (e.x+e.w+1) or (e.x-1)
            if (tf(flr(ahead/8),flr((e.y+e.h+1)/8))&9)==0 then e.vx=-e.vx end
          end
          e.f=e.f+abs(e.vx)*0.25
        elseif k=="seal" then
          e.vy=min(e.vy+0.2,3)
          if e.air then
            movex(e,e.vx)
            local r=movey(e,e.vy)
            if r==1 then e.air=false e.vx=0 e.cd=rndi(50,90) burst(e.x+7,e.y+7,3,{9,8},0.6,10,0.02) end
          else
            movey(e,0.3)
            e.cd=e.cd-1
            local dx=(p.x+3)-(e.x+7)
            if abs(dx)<90 then e.dir=sgn(dx) end
            if e.cd<=0 and abs(dx)<80 and abs(p.y-e.y)<50 then
              e.vx=e.dir*1.15 e.vy=-3.0 e.air=true snd(17)
            end
          end
        elseif k=="gull" then
          e.ph=e.ph+0.03
          local ox=e.x
          e.x=e.bx+sin(e.ph)*30
          e.y=e.by+sin(e.ph*2.3)*5
          e.dir=(e.x>ox) and 1 or -1
        elseif k=="spawner" then
          e.cd=e.cd-1
          if e.cd<=0 and (not e.ball or e.ball.dead) then
            e.ball={k="ball",x=e.x,y=e.y,w=7,h=7,vx=0.7,vy=0,rot=0}
            E[#E+1]=e.ball e.cd=150
          end
        elseif k=="ball" then
          e.vy=min(e.vy+0.22,3.5)
          if movex(e,e.vx) then e.dead=true burst(e.x+4,e.y+4,8,{9,8,15},1.5,16) snd(16) end
          movey(e,e.vy)
          e.rot=e.rot+0.25
          if e.y>WATER then e.dead=true burst(e.x+4,WATER,6,{8,9},1.4,16) end
        elseif k=="icicle" then
          if e.s==0 then
            if abs(p.x+3-(e.x+2))<14 and p.y>e.y and p.y-e.y<130 then e.s=1 e.t=22 end
          elseif e.s==1 then
            e.t=e.t-1
            if e.t<=0 then e.s=2 end
          else
            e.vy=min(e.vy+0.25,4)
            e.y=e.y+e.vy
            if (tf(flr((e.x+2)/8),flr((e.y+e.h)/8))&1)~=0 then
              e.dead=true snd(16) burst(e.x+2,e.y+e.h,10,{8,9,7},1.5,20,0.1)
            end
          end
        end
      end
    end
  end
end

function ents_vs_player()
  local p=P
  if p.dead then return end
  local pcx,pcy=p.x+p.w/2,p.y+p.h/2
  for i=1,#E do
    local e=E[i]
    if not e.dead and e.act then
      local k=e.k
      if k=="fish" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then e.dead=true add_fish() burst(e.x+4,e.y+4,5,{10,9,7},1,14,0.02) end
      elseif k=="gem" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then
          e.dead=true gems=gems+1 score=score+100 snd(8)
          burst(e.x+4,e.y+4,16,{8,9,7,13},2,26,0.03)
        end
      elseif k=="heart" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then
          e.dead=true snd(20) p.hp=min(3,p.hp+1) burst(e.x+4,e.y+4,10,{12,13,9},1.2,20,0.02)
        end
      elseif k=="cp" then
        if not e.on and abs(e.x+4-pcx)<12 and abs(e.y-pcy)<20 then
          e.on=true cp={x=e.x,y=e.y} snd(13) burst(e.x+4,e.y-4,14,{10,11,9},1.6,26,0.03)
        end
      elseif k=="goal" then
        if abs(e.x+8-pcx)<14 and abs(e.y-pcy)<18 and state=="play" then win_level() end
      elseif k=="crab" or k=="seal" or k=="gull" then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then
          if p.slide then kill_enemy(e)
          elseif p.vy>0.3 and p.pb<=e.y+4 then
            kill_enemy(e) p.vy=btn(BTN_A) and -4.6 or -3.2 p.jumping=btn(BTN_A) p.coyote=0
          else hurt(e.x+e.w/2) end
        end
      elseif k=="ball" then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then hurt(e.x+3) end
      elseif k=="icicle" and e.s==2 then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then hurt(e.x+2) e.dead=true burst(e.x+2,e.y+6,8,{8,9},1.3,18) snd(16) end
      end
    end
  end
end

function particles_update()
  for i=#PT,1,-1 do
    local q=PT[i]
    q.x=q.x+q.vx q.y=q.y+q.vy q.vy=q.vy+q.g q.l=q.l-1
    if q.l<=0 then PT[i]=PT[#PT] PT[#PT]=nil end
  end
end

function cam_update(snap)
  local p=P
  local tx=p.x+3-64+p.face*16+p.vx*6
  if snap or p.ground or p.y+p.h>cam.y+108 or p.y+p.h<cam.y+30 then cam.ty=p.y+p.h-78 end
  if snap then cam.x,cam.y=tx,cam.ty
  else cam.x=cam.x+(tx-cam.x)*0.1 cam.y=cam.y+(cam.ty-cam.y)*0.1 end
  cam.x=clamp(cam.x,0,WW-128) cam.y=clamp(cam.y,0,WH-128)
end

-- ===== update =====
function update()
  music_poll()
  st=st+1
  if state=="title" then
    cam.x=(st*0.5)%240 cam.y=96
    if btnp(BTN_A) or btnp(START) then snd(18) new_game() end
  elseif state=="play" then
    if btnp(START) then state="pause" snd(23) music(-1) return end
    ptime=ptime+1
    tiles_update()
    ents_update()
    player_update()
    ents_vs_player()
    particles_update()
    cam_update(false)
    if shake>0 then shake=shake-1 end
    if st%30==0 and not P.dead then play_zone_music(false) end
    if msg then msg[2]=msg[2]-1 if msg[2]<=0 then msg=nil end end
  elseif state=="pause" then
    if btnp(START) then state="play" snd(23) play_zone_music(true) end
  elseif state=="over" then
    particles_update()
    if st>60 and (btnp(BTN_A) or btnp(START)) then snd(18) state="title" st=0 cam.y=96 jingle(M_TITLE,M_TITLE_END) mus_loop=true end
  elseif state=="win" then
    particles_update()
    if st%4==0 and st<300 then part(cam.x+rnd(128),cam.y-4,rnd(1)-0.5,rnd(1)+0.3,160,({12,10,7,9,13,5})[rndi(6)],0.01) end
    if st>150 and (btnp(BTN_A) or btnp(START)) then snd(18) state="title" st=0 cam.y=96 jingle(M_TITLE,M_TITLE_END) mus_loop=true end
  end
end

-- ===== drawing: backgrounds =====
SETS={ {6,7,7,7,8,8,8,9}, {1,1,2,2,13,13,11,10}, {0,0,1,1,1,2,2,3} }
MTN_FAR={15,2,1} CAP_FAR={9,13,3}
MTN_NEAR={7,15,2} CAP_NEAR={9,10,15}
function skyu(cx)
  local t=(cx+64)/8
  if t<24 then return 0 elseif t<60 then return (t-24)/36 elseif t<88 then return 1 end
  return min(2,1+(t-88)/20)
end
function ridge(wx,s) return 8+22*(1-abs(sin(wx*0.02*s+1)))^1.6+5*sin(wx*0.09*s) end
function draw_sky(cx,cy)
  local u=skyu(cx)
  local oy=(114-cy)*0.3
  for k=0,7 do
    local uu=u+(k-3.5)*0.05
    local i=min(3,flr(clamp(uu,0,2))+1)
    local y0=oy+k*13
    local y1=y0+13
    if k==0 then y0=-4 end
    if k==7 then y1=128 end
    rectf(0,y0,128,y1-y0,SETS[i][k+1])
  end
  local ui=flr(clamp(u+0.5,0,2.999))+1
  local t=time()
  -- stars + aurora at night
  if u>1.2 then
    for i=1,26 do
      local sx,sy=(i*53)%128,(i*37)%60+oy*0.5
      if (flr(t*2+i)%5)~=0 then px(sx,sy,(i%3==0) and 8 or 9) end
    end
  end
  if u>1.35 then
    for x=0,127,3 do
      local wx=x+cx*0.1
      local y1=14+sin(wx*0.045+t*0.7)*8+sin(wx*0.11+t*0.4)*4+oy*0.3
      local h=18+sin(wx*0.07+t*0.5)*7
      rectf(x,y1-5,3,5,2)
      rectf(x,y1,3,h*0.5,3)
      rectf(x,y1+h*0.5,3,h*0.35,4)
      rectf(x,y1+h*0.85,3,3,5)
    end
  end
  if u<1.1 then
    -- sun / moon glow
    local sx,sy=112-cx*0.02,22+oy+u*50
    circf(sx,sy,7,(u<0.5) and 10 or 11) circf(sx-1,sy-1,4,(u<0.5) and 9 or 10)
    for i=0,3 do
      local cxx=(i*61-cx*0.12)%190-30
      local cyy=14+(i*17)%30+oy
      circf(cxx,cyy,5,(u<0.6) and 9 or 13) circf(cxx+6,cyy+1,4,(u<0.6) and 9 or 13) circf(cxx-6,cyy+2,3,(u<0.6) and 9 or 13)
      rectf(cxx-7,cyy+3,16,2,(u<0.6) and 8 or 11)
    end
  else
    local mx,my=24-cx*0.02,18+oy*0.6
    if u>1.3 then circf(mx+80,my,6,9) circf(mx+82,my-1,5,1) end
  end
  -- far mountains
  local base=84+(114-cy)*0.25
  local cf,cp_=MTN_FAR[ui],CAP_FAR[ui]
  for x=0,127,2 do
    local h=ridge(x+cx*0.12,1)+6
    rectf(x,base-h,2,h+60,cf)
    if h>24 then rectf(x,base-h,2,min(5,(h-24)*0.8+2),cp_) end
  end
  -- near hills
  base=96+(114-cy)*0.45
  cf,cp_=MTN_NEAR[ui],CAP_NEAR[ui]
  for x=0,127,2 do
    local h=ridge(x+cx*0.3+300,0.7)*0.8-2
    rectf(x,base-h,2,h+60,cf)
    rectf(x,base-h,2,2,cp_)
  end
end
function draw_snow(cx,cy)
  local t=time()
  for i=1,34 do
    local x=(i*37+t*(6+i%5)*0.7-cx*(0.4+(i%4)*0.12))%132-2
    local y=(i*71+t*(14+i%7*3)-cy*0.3)%132-2
    px(x,y,(i%3==0) and 8 or 9)
  end
end
function draw_water(cx,u)
  local c1,c2=6,7
  if u>0.6 then c1,c2=2,13 end
  if u>1.4 then c1,c2=1,3 end
  rectf(cx,WATER,128,WH-WATER,c1)
  local t=time()
  for x=cx-(cx%4),cx+128,4 do
    local y=WATER+flr(sin(x*0.2+t*2)*1.2)
    rectf(x,y,4,1,c2)
    rectf(x+2,y+5,3,1,c2)
  end
end

-- ===== drawing: entities =====
function draw_hero(p)
  local cx=flr(p.x+p.w/2)
  local bot=flr(p.y+p.h)
  local fx=p.face<0
  if p.inv>0 and (p.inv//4)%2==0 and not p.dead then return end
  local function body(ox,oy)
    if p.slide then spr(40,cx-8+ox,bot-8+oy,2,1,fx)
    else
      local n=32
      if p.dead then n=37
      elseif p.inv>85 then n=37
      elseif not p.ground then n=(p.vy<0) and 35 or 36
      elseif abs(p.vx)>0.15 then n=33+flr(p.anim)%2
      elseif (st//90)%6==5 and st%90<8 then n=38 end
      local sq=0
      spr(n,cx-4+ox,bot-16+oy+sq,1,2,fx)
    end
  end
  for c=1,15 do pal(c,0) end
  body(1,0) body(-1,0) body(0,1) body(0,-1)
  pal()
  body(0,0)
end
function draw_ents()
  local t=time()
  for i=1,#E do
    local e=E[i]
    local k=e.k
    if e.x>cam.x-24 and e.x<cam.x+150 then
      if k=="plat" then spr(116,e.x,e.y,2,1)
      elseif k=="fish" then spr(24+flr(t*5+e.ph)%2,e.x,e.y+sin(t*3+e.ph)*1.5)
      elseif k=="gem" then
        spr(26+flr(t*4)%2,e.x,e.y+sin(t*2+e.ph)*1.2)
        if flr(t*10+e.ph)%9==0 then px(e.x+rndi(0,7),e.y+rndi(0,7),9) end
      elseif k=="heart" then spr(28,e.x,e.y+sin(t*3+e.ph)*1.5)
      elseif k=="crab" then spr(42+flr(e.f)%2,e.x-0.5,e.y-2,1,1,e.vx<0)
      elseif k=="seal" then spr(e.air and 58 or 56,e.x-1,e.y-1,2,1,e.dir<0)
      elseif k=="gull" then
        if e.x>560 and e.x<800 then for _,c in ipairs({9,8,10}) do pal(c,(c==10) and 12 or 2) end end
        spr(60+flr(t*7+e.ph)%2,e.x-1,e.y-1,1,1,e.dir<0)
        pal()
      elseif k=="ball" then spr(29+flr(e.rot)%2,e.x-0.5,e.y-1)
      elseif k=="icicle" then
        local ox=(e.s==1) and rndi(-1,1) or 0
        spr(31,e.x-2+ox,e.y)
      elseif k=="cp" then spr(e.on and 71 or 70,e.x,e.y-8,1,2)
      elseif k=="goal" then
        spr(66,e.x-4,e.y-8,2,2)
        local fx=e.x+3
        line(fx,e.y-8,fx,e.y-22,14)
        for j=0,5 do rectf(fx+1+j,e.y-22+j*0.5+sin(t*5+j*0.6)*1,1,5-j*0.7,12) end
      end
    end
  end
end
function draw_signs()
  for _,s in ipairs(SIGNS) do
    if s.x>cam.x-60 and s.x<cam.x+128 then
      spr(20,s.x,s.y)
      local px_=abs((P.x+3)-(s.x+4))
      if px_<30 and state=="play" then
        local w=textw(s.t)
        rectf(s.x+4-w/2-2,s.y-26,w+4,8,1)
        text(s.t,s.x+4-w/2,s.y-24,9)
      end
    end
  end
end

function draw_world()
  local sx,sy=0,0
  if shake>0 then sx=rndi(-shake,shake)//2 sy=rndi(-shake,shake)//2 end
  local cx,cy=flr(cam.x)+sx,flr(cam.y)+sy
  draw_sky(cx,cy)
  draw_snow(cx,cy)
  camera(cx,cy)
  draw_water(cx,skyu(cx))
  map(cx//8,cy//8,(cx//8)*8,(cy//8)*8,17,17)
  draw_signs()
  draw_ents()
  if P and state~="title" then draw_hero(P) end
  for i=1,#PT do local q=PT[i] rectf(q.x,q.y,(q.l>6) and 2 or 1,(q.l>6) and 2 or 1,q.c) end
  camera()
end

function draw_hud()
  for i=1,3 do spr((P.hp>=i) and 112 or 113,2+(i-1)*9,1) end
  spr(115,48,1) tx_(fish,58,2,10)
  spr(26,76,1) tx_(gems.."/"..tgems,86,2,8)
  spr(114,108,1) tx_("x"..max(lives,0),117,2,9)
  tx_(score,2,10,9)
  if msg then ctext(msg[1],40,10) end
end

function panel(x,y,w,h)
  rectf(x,y,w,h,1) rect(x,y,w,h,8) rect(x+1,y+1,w-2,h-2,6)
end

function draw()
  if state=="title" then
    draw_world()
    local t=time()
    -- runner
    local rx=(st*1.2)%180-24
    local ground=192-cam.y
    spr(33+flr(st/6)%2,rx,ground-16,1,2)
    -- logo
    local bob=sin(t*2)*1.5
    rectf(6,4,116,63,1) rect(6,4,116,63,6) rect(7,5,114,61,2)
    sspr(0,64,LW1,LH1,64-LW1//2,6+bob)
    sspr(0,93,LW2,LH2,64-LW2//2,30+bob)
    ctext("AN ARCTIC ADVENTURE",57,8)
    if hi>0 then ctext("BEST "..hi,70,10) end
    rectf(0,97,128,31,1) rect(0,97,128,1,6)
    if (st//30)%2==0 then ctext("PRESS Z OR ENTER",100,10) end
    ctext("ARROWS MOVE  Z JUMP",110,9)
    ctext("X OR DOWN: BELLY SLIDE",117,8)
    return
  end
  draw_world()
  if state=="play" or state=="pause" then draw_hud() end
  if state=="pause" then
    panel(32,50,64,28) ctext("PAUSED",56,10) ctext("START TO RESUME",67,9)
  elseif state=="over" then
    panel(22,34,84,60)
    ctext("GAME OVER",42,12)
    ctext("SCORE "..score,56,9)
    ctext("BEST "..hi,66,10)
    ctext("FISH "..fish.."/"..tfish,76,8)
    if st>60 and (st//30)%2==0 then ctext("PRESS Z",86,9) end
  elseif state=="win" then
    if st>40 then
      panel(14,20,100,86)
      ctext("COURSE CLEAR!",29,10)
      spr(33+flr(st/8)%2,60,40-abs(sin(st*0.12))*6,1,2)
      ctext("FISH  "..fish.."/"..tfish,53,9)
      ctext("GEMS  "..gems.."/"..tgems,60,8)
      local s=flr(ptime/60)
      ctext("TIME  "..(s//60)..":"..string.format("%02d",s%60),67,9)
      ctext("BONUS "..bonus,74,9)
      ctext("SCORE "..score,83,10)
      if newbest then ctext("NEW BEST!",92,12) else ctext("BEST "..hi,92,7) end
      if st>150 and (st//30)%2==0 then ctext("PRESS Z",96,9) end
    end
  end
end
`,vy=(e,t)=>(e+`.`.repeat(t)).slice(0,t),yy=(e,t)=>{let n=Math.floor((t-e.length)/2);return vy(`.`.repeat(Math.max(0,n))+e,t)},by=(e,t,n)=>{let r=e.map(e=>vy(e,t));for(;r.length<n;)r.unshift(`.`.repeat(t));return r.slice(r.length-n)};function xy(e){let t=by([`.......11.......`,`......1441......`,`.....144441.....`,`....14449441....`,`.....144441.....`,`....14444441....`,`...1444499441...`,`..144444444441..`,`....14444441....`,`...1444444441...`,`..144449944441..`,`.14444444444441.`,`1444494444494441`,`.11111444411111.`,`......1EE1......`,`......1EE1......`,`......1EE1......`],16,24);e.sprite(0,t),e.sprite(2,by([`.......11.......`,`......1991......`,`.....199991.....`,`....19999991....`,`.....199991.....`,`....14999941....`,`...1499999941...`,`..149999999941..`,`....19999991....`,`...1499999941...`,`..149999999941..`,`.14999999999941.`,`1449999999999441`,`.11111444411111.`,`......1EE1......`,`......1EE1......`,`......1EE1......`],16,24)),e.sprite(4,by([`..111111111111..`,`.1AAAAAAAAAAAA1.`,`.1AAA1AAA1AAAA1.`,`.1AAAA1AAA1AAA1.`,`.1AAAAA1AAA1AA1.`,`.1AAAA1AAA1AAA1.`,`.1AAA1AAA1AAAA1.`,`.1AAAAAAAAAAAA1.`,`..111111111111..`,`.......f1.......`,`.......f1.......`,`.......f1.......`,`.......f1.......`],16,16)),e.sprite(6,by([`.....111111.....`,`....19999991....`,`...1991991991...`,`...1999BB9991...`,`....19999991....`,`...111999911....`,`..19999999991...`,`.1999919919991..`,`.1999999999991..`,`.1999919919991..`,`..19999999991...`,`...111111111....`],16,16)),e.sprite(8,by([`......11111.....`,`....1199999111..`,`...19988889991..`,`..1988ffff8881..`,`.188ffffff1f881.`,`.18ffff1fffff81.`,`1ff1fffffff1ff11`,`1ffffff1ffffff1.`,`.11111111111111.`],16,12),16),e.sprite(10,by([`.........99999..........`,`......999999999999......`,`....99999999999999999...`,`..99999999889999999999..`,`.9999998899999999889999.`,`99999999999999999999999.`,`88888888888888888888888.`,`.88888888888888888888...`],24,10)),e.sprite(13,by([`..1111..`,`.1AAAA1.`,`.1A99A1.`,`.1AAAA1.`,`..1111..`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`...ff...`,`..1ff1..`,`.1ffff1.`],8,24)),e.sprite(14,by([`.......11.......`,`......1991......`,`......1881......`,`.....18981.11...`,`.....18881.191..`,`....1887781.181.`,`....1887781.181.`,`.11.1887681.1771`,`1981.18768111761`,`1881.1876881.176`,`18781.1876681.17`,`1878118876681.11`,`1778118876681...`,`1767118766681...`,`.1111187666811..`,`.....18666681...`,`.....11111111...`],16,24));let n=[yy(`111111`,24),yy(`166666661`,24),yy(`16677666661`,24),yy(`16666666661`,24),yy(`11AAAAAAAA11`,24),yy(`1AAAA11AAAAA1`,24),yy(`1A1111111111A1`,24),yy(`1611111111111161`,24),yy(`16111111111111161`,24),yy(`1661BB1111BB1661`,24),yy(`.1661BB11BB1661.`,24)],r=[yy(`87777777777777777778`,24),yy(`86666666666666666668`,24),yy(`1551111111111111111551`,24),yy(`1551..............1551`,24),yy(`111................111`,24)],i=(e,t)=>(`.`.repeat(t)+e).slice(0,24);e.sprite(48,n.concat(r)),e.sprite(51,n.map(e=>i(e,2)).concat(r.map((e,t)=>t<2?i(e,0):e))),e.sprite(54,[yy(`1111`,16),yy(`1CCCCCC1`,16),yy(`1CCCCCCCC1`,16),yy(`11CCCCCC11`,16),yy(`1AAAAAAAA1`,16),yy(`161111111161`,16),yy(`16111111111161`,16),yy(`88888888888888`,16),yy(`87777777777778`,16),yy(`1551111111551`,16),yy(`1551........1551`,16),yy(`111........111`,16),`................`,`................`].map(e=>vy(e,16)).concat([`................`,`................`]))}var Sy=(e,t,n)=>{let r=e.replace(/\|/g,` `).trim().split(/\s+/),i=[];for(let e=0;e<32;e++){let a=r[e]||`.`;if(a===`.`)i.push(`...`);else if(a===`-`)i.push(`OFF`);else if(a===`k`)i.push(`E2 4 F`);else if(a===`s`)i.push(`C4 3 D`);else if(a===`h`)i.push(`C5 2 8`);else{let[e,r]=a.split(`:`);i.push(e+` `+t+(r||n?` `+(r||n):``))}}return i},Cy=(e,t,n)=>{let r=[];return[e,t].forEach((e,t)=>{for(let i=0;i<16;i++){let a;a=i%2==0?i===0||i===8?`k`:i===4||i===12?`s`:`h`:e[[0,1,2,1,0,2,1,2][(i>>1)%8]],n&&t===1&&i>=12&&(a=`s`),i===11&&!n&&(a=`k`),r.push(a)}}),r.join(` `)},wy=(e,t,n)=>[e,`.`,e,t,`.`,e,e,`.`,e,`.`,e,t,`.`,e,n,`.`].join(` `);function Ty(e){e.sfx(3,{speed:2,wave:2,vol:6,fx:1,notes:[24,28,32,36,40,44,48,52,52]}),e.sfx(4,{speed:2,wave:3,vol:6,notes:[36,43,48,55,60,63,63]}),e.sfx(5,{speed:3,wave:7,vol:6,notes:[40,44,47,52,56,59,63,`63,7,4,5`]}),e.sfx(6,{speed:2,wave:6,vol:7,fx:5,notes:[22,16,12,8]}),e.sfx(7,{speed:3,wave:6,vol:7,fx:3,notes:[30,26,22,18,14,12,10,8,6]}),e.sfx(8,{speed:2,wave:3,vol:5,notes:[40,47]}),e.sfx(9,{speed:3,wave:3,vol:6,notes:[36,43,48,55]}),e.sfx(10,{speed:6,wave:3,vol:6,fx:5,notes:[36,36]}),e.sfx(11,{speed:12,wave:3,vol:7,fx:5,notes:[48,48]}),e.sfx(12,{speed:5,wave:2,vol:6,fx:1,notes:[36,32,28,24,20,16,12]});for(let t=0;t<8;t++){let n=6+t*3;e.sfx(40+t,{speed:1,loop:[0,2],notes:[`${n},2,${3+ +(t>3)},0`,`${n+1},4,3,0`]})}}function Ey(e){e.instrument(0,{name:`lead`,wave:4,vol:15,a:0,d:6,s:11,r:4,vib:0}),e.instrument(1,{name:`bass`,wave:2,vol:11,a:0,d:5,s:12,r:3,vib:0}),e.instrument(2,{name:`hat`,wave:6,vol:9,a:0,d:2,s:0,r:1,vib:0}),e.instrument(3,{name:`snare`,wave:6,vol:14,a:0,d:5,s:0,r:3,vib:0}),e.instrument(4,{name:`kick`,wave:0,vol:15,a:0,d:5,s:0,r:3,vib:0}),e.instrument(5,{name:`arp`,wave:5,vol:10,a:0,d:4,s:2,r:2,vib:0}),e.instrument(6,{name:`lead2`,wave:3,vol:11,a:0,d:6,s:10,r:4,vib:3}),e.instrument(7,{name:`bell`,wave:0,vol:15,a:0,d:9,s:4,r:8,vib:0}),e.instrument(8,{name:`fanfare`,wave:4,vol:15,a:0,d:7,s:11,r:5,vib:1});let t=(t,n,r,i,a,o)=>e.pattern(t,{speed:n,ch:[Sy(r,i),Sy(a,1),Sy(o,5)]}),n=[`E4`,`G4`,`C5`],r=[`D4`,`G4`,`B4`],i=[`E4`,`A4`,`C5`],a=[`F4`,`A4`,`C5`],o=[`D4`,`F4`,`A4`],s=[`D4`,`F4`,`A#4`],c=[`C4`,`F4`,`A4`],l=[`E4`,`G4`,`C5`],u=[`E4`,`A4`,`C#5`],d=[`E4`,`G4`,`B4`];t(0,11,`A5 . C6 . E6 . C6 . A5 . . E5 . A5 . .  F5 . A5 . C6 . A5 . F5 . . C5 . F5 . .`,0,wy(`A2`,`A3`,`E3`)+` `+wy(`F2`,`F3`,`C3`),Cy(i,a)),t(1,11,`E5 . G5 . C6 . G5 . E6 . D6 C6 . G5 . .  D5 . G5 . B5 . G5 . D6 . . B5 . G5 . .`,0,wy(`C3`,`C4`,`G3`)+` `+wy(`G2`,`G3`,`D3`),Cy(n,r,!0)),e.pattern(2,{len:1,speed:1,ch:[]}),t(3,11,`E5 . G5 . A5 G5 . E5 . G5 . C6 . A5 . .  D5 . G5 . B5 . G5 . D6 . B5 G5 . . . .`,0,wy(`C3`,`C4`,`G3`)+` `+wy(`G2`,`G3`,`D3`),Cy(n,r)),t(4,11,`C6 . A5 . E5 . A5 . C6 . E6 . D6 C6 . .  A5 . F5 . C6 . A5 . F5 . A5 . C6 . . .`,0,wy(`A2`,`A3`,`E3`)+` `+wy(`F2`,`F3`,`C3`),Cy(i,a)),t(5,11,`G5 . E5 . C5 . E5 . G5 . A5 . G5 E5 . .  D5 . E5 . G5 . A5 . B5 . . . C6 . . .`,0,wy(`C3`,`C4`,`G3`)+` `+wy(`G2`,`G3`,`D3`),Cy(n,r,!0)),t(6,10,`D5 . F5 . A5 . F5 . D6 . . C6 . A5 . .  A#5 . . A5 . F5 . . G5 . A5 . A#5 . . .`,6,wy(`D3`,`D4`,`A3`)+` `+wy(`A#2`,`A#3`,`F3`),Cy(o,s)),t(7,10,`C6 . . A5 . F5 . . A5 . C6 . F6 . . .  E6 . D6 . C6 . G5 . E5 . G5 . C6 . . .`,6,wy(`F2`,`F3`,`C3`)+` `+wy(`C3`,`C4`,`G3`),Cy(c,l)),t(8,10,`A5 . D6 . F6 . D6 . A5 . . G5 . A5 . .  E6 . . C#6 . A5 . . E5 . A5 . C#6 . . .`,6,wy(`D3`,`D4`,`A3`)+` `+wy(`A2`,`A3`,`E3`),Cy(o,u,!0)),t(9,12,`E5 . . B5 . . E6 . D6 . B5 . . G5 . .  C6 . . G5 . . E5 . G5 . C6 . . . . .`,7,wy(`E2`,`E3`,`B2`)+` `+wy(`C3`,`C4`,`G3`),Cy(d,[`E4`,`G4`,`C5`])),t(10,12,`D6 . . A5 . . F#5 . A5 . D6 . . . . .  B5 . D6 . F#6 . D6 . B5 . . F#5 . . . .`,7,wy(`D3`,`D4`,`A3`)+` `+wy(`B2`,`B3`,`F#3`),Cy([`D4`,`F#4`,`A4`],[`D4`,`F#4`,`B4`])),t(11,12,`G5 . B5 . E6 . B5 . G5 . E5 . . . . .  F#5 . B5 . D#6 . B5 . F#5 . . . . . . .`,7,wy(`E2`,`E3`,`B2`)+` `+wy(`B2`,`B3`,`F#3`),Cy(d,[`D#4`,`F#4`,`B4`],!0)),t(12,9,`C5 . E5 . G5 . C6 . . . C6 . D6 . E6 .  G6 . . . . . E6 . C6 . . . . . . .`,8,`C3 . C4 . C3 . C4 . G2 . G3 . G2 . G3 .  C3 . . . . . . . C3 . . . . . . .`,Cy(n,r,!0)),t(13,18,`E5 . . . D5 . . . C5 . . . A4 . . .  B4 . . . . . . . A4 . . . . . . .`,6,`A2 . . . . . . . F2 . . . . . . .  E2 . . . . . . . A2 . . . . . . .`,`. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .`);let f=[[`TITLE`,[0,1]],[`T1`,[3,4,3,5]],[`T2`,[6,7,6,8]],[`T3`,[9,10,9,11]],[`WIN`,[12]],[`LOSE`,[13]]],p=[],m=``;for(let[e,t]of f)m+=`M_${e}=${p.length} `,p.push(...t),m+=`M_${e}_END=${p.length} `,p.push(2);return e.order(p,0),m+`
`}var e2=String.raw`
-- SNOWDRIFT GP ------------------------------------------------------------------------------
W=128
HZ=50                    -- horizon row
SEGL=200 ROADW=860 RUMB=3 CURVK=0.43
CAMH=1000 CAMD=0.84 DRAWN=62
PZ=CAMH*CAMD             -- player distance from camera
MAXV=SEGL*60
ACCEL=MAXV/4.5 BRAKEA=-MAXV/1.6 DECEL=-MAXV/6 OFFDEC=-MAXV/2.4 OFFLIM=MAXV/4
LAPS=3
state="title" st=0
sel=1
S={} N=0 TL=0
tk=nil
pos=0 spd=0 px_=0 lv=0 dist=0 lap=1
timeleft=0 lapt=0 racet=0 bestlap=999999 boostT=0 drift=0 draft=0 crashT=0 spin=0
bgx=0 shk=0 iframes=0
cars={} PART={} 
rank=1 finrank=0 finishers=0
cdown=0
msgs=nil msgT=0
sch=2
steer=0
cpdone={}
SNDON=true

-- ===== themes =====
-- sky bands (top->horizon), ground[2], road[2], rumble[2], lane, mountain pal (body,shade,cap), hills pal
TH={
 { name="DAY", sky={6,7,7,7,8,8,9}, ground={9,8}, road={15,15}, road2={8,15}, rumble={12,9}, lane=9, far={15,13,9}, near={8,7,9}, treepal=4, fog=8 },
 { name="NIGHT", sky={0,0,1,1,1,2,2}, ground={1,6}, road={1,0}, road2={15,1}, rumble={10,1}, lane=8, far={1,2,3}, near={6,1,8}, treepal=3, fog=2 },
 { name="ICE", sky={0,0,0,1,1,1,1}, ground={1,0}, road={8,8}, road2={7,8}, rumble={3,9}, lane=9, far={1,6,8}, near={3,6,8}, treepal=3, fog=3 },
}

-- ===== helpers =====
function snd(n) sch=(sch==2) and 1 or 2 sfx(n,sch) end
function tx_(s,x,y,c) text(s,x+1,y+1,1) text(s,x,y,c) end
function ctext(s,y,c) tx_(s,64-textw(s)//2,y,c) end
function easeIn(a,b,p) return a+(b-a)*p*p end
function easeInOut(a,b,p) return a+(b-a)*((1-cos(p*pi))/2) end
function fmt(t) -- seconds -> m:ss.cc
  if t<=0 or t>=99999 then return "-:--.--" end
  local m=flr(t/60) local s=t-m*60
  return string.format("%d:%05.2f",m,s)
end

-- ===== track builder =====
function addseg(curve,y)
  local n=#S+1
  local y1=0 if n>1 then y1=S[n-1].y2 end
  S[n]={i=n,curve=curve,y1=y1,y2=y,cars={},spr={},alt=((n-1)//RUMB)%2,boost=false}
end
function lasty() if #S==0 then return 0 end return S[#S].y2 end
function road(en,ho,le,curve,h)
  local sy=lasty() local ey=sy+h
  local tot=en+ho+le local n=0
  for i=1,en do n=n+1 addseg(easeIn(0,curve,i/en),easeInOut(sy,ey,n/tot)) end
  for i=1,ho do n=n+1 addseg(curve,easeInOut(sy,ey,n/tot)) end
  for i=1,le do n=n+1 addseg(easeInOut(curve,0,i/le),easeInOut(sy,ey,n/tot)) end
end
function addspr(i,kind,off)
  i=(i-1)%N+1
  local s=S[i]
  s.spr[#s.spr+1]={k=kind,off=off}
end

TRACKS={
 { name="FROSTY MEADOW", sub="EASY", th=1, time0=17, cp1=12, cp2=11, rivals=0.89, grip=0.13,
   build=function()
     road(20,30,20,0,0)
     road(25,30,25,2.2,0)
     road(15,20,15,0,2600)
     road(15,25,15,-3,1000)
     road(20,25,20,0,-3600)
     road(20,35,20,3.2,0)
     road(15,10,15,0,0)
     road(18,25,18,-2.4,1500)
     road(18,25,18,2.6,-1500)
     road(20,20,20,0,2000)
     road(20,25,20,-3.6,0)
     road(25,10,25,0,-2000)
     road(15,25,15,2.8,0)
     road(20,20,20,0,0)
   end },
 { name="AURORA RUN", sub="MEDIUM", th=2, time0=15, cp1=11, cp2=10, rivals=0.91, grip=0.11,
   build=function()
     road(15,25,15,0,0)
     road(20,25,20,3.5,1500)
     road(15,15,15,-3.5,0)
     road(20,20,20,4,-1500)
     road(25,30,25,0,3500)
     road(15,25,15,-4.5,1500)
     road(20,10,20,0,-5000)
     road(15,30,15,5,0)
     road(15,10,15,-3,2200)
     road(15,10,15,3,-2200)
     road(20,25,20,-4.2,0)
     road(25,25,25,0,1800)
     road(15,30,15,4.5,-1800)
     road(20,15,20,0,0)
   end },
 { name="GLACIER TUNNEL", sub="HARD", th=3, time0=22, cp1=16, cp2=14, rivals=0.93, grip=0.055,
   build=function()
     road(20,20,20,0,0)
     road(30,45,30,3,0)
     road(25,40,25,-3.4,2000)
     road(20,20,20,0,-2000)
     road(25,35,25,4,0)
     road(15,20,15,-4,0)
     road(25,40,25,3.6,2800)
     road(25,30,25,-4.4,-2800)
     road(20,30,20,0,0)
     road(25,35,25,4.6,0)
     road(20,25,20,-3.2,0)
     road(25,25,25,0,0)
   end },
}

function build_track(ti)
  tk=TRACKS[ti]
  S={} srand(ti*77+3)
  tk.build()
  road(25,25,25,0,-lasty())          -- close the height loop
  N=#S TL=N*SEGL
  for _,s in ipairs(S) do s.alt=((s.i-1)//RUMB)%2 end
  decorate(ti)
end

function decorate(ti)
  local th=tk.th
  -- finish line / start gantry
  S[1].finish=true S[2].finish=true
  S[1].gantry=1
  -- checkpoint banners at 1/2 lap
  local mid=N//2
  S[mid].gantry=2
  -- scenery
  for i=3,N do
    local s=S[i]
    local c=s.curve
    local r=rnd()
    if th==1 then
      if i%3==0 then addspr(i,(r<0.5) and "pine" or "pine2",(chance(0.5) and 1 or -1)*(1.3+rnd(2.2))) end
      if i%9==4 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.05+rnd(0.15))) end
      if i%47==5 then addspr(i,"snowman",(chance(0.5) and 1 or -1)*(1.5+rnd(1))) end
    elseif th==2 then
      if i%4==0 then addspr(i,"pine2",(chance(0.5) and 1 or -1)*(1.4+rnd(2.4))) end
      if i%8==2 then addspr(i,"lamp",(i%16==2) and -1.25 or 1.25) end
      if i%29==7 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.1+rnd(0.2))) end
    else
      if i%5==0 then addspr(i,"crystal",(chance(0.5) and 1 or -1)*(1.35+rnd(1.2))) end
      if i%11==3 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.1+rnd(0.15))) end
      if i%7==3 then s.arch=true end
    end
  end
  -- warning signs before strong curves
  local prev=0
  for i=1,N do
    local c=S[i].curve
    if abs(c)>=2.6 and abs(prev)<2.6 then
      local d=sgn(c)
      addspr(i-9,"sign",1.35*d) addspr(i-9,"sign",-1.35*d*0+1.35*d)
    end
    prev=c
  end
  -- boost pads and rocks
  local nb=(ti==1) and 5 or ((ti==2) and 6 or 8)
  for k=1,nb do
    local i=flr(N*(k/(nb+1)))+rndi(-6,6)
    for j=0,3 do if S[i+j] then S[i+j].boost=true end end
  end
  local nr=(ti==1) and 4 or ((ti==2) and 7 or 9)
  for k=1,nr do
    local i=rndi(30,N-30)
    if not S[i].boost then addspr(i,"rock",rnd(1.4)-0.7) end
  end
  -- clear scenery from start line area
  for i=1,6 do S[i].spr={} end
end

function segat(z) return S[flr(z/SEGL)%N+1] end

-- ===== races =====
RCOL={12,7,5,10,13}
function new_race()
  build_track(sel)
  pos=0 spd=0 px_=0 lv=0 dist=0 lap=1 racet=0 lapt=0 bestlap=999999
  boostT=0 drift=0 draft=0 crashT=0 spin=0 shk=0
  timeleft=tk.time0
  cpdone={} finishers=0 finrank=0
  PART={} msgs=nil
  cars={}
  for i=1,5 do
    local c={z=(2+((i-1)//2)*2+((i%2)*0.5))*SEGL*1.6,x=((i%2==0) and 0.5 or -0.5)*(0.5+((i-1)%3)*0.35),spd=0,
      top=MAXV*(tk.rivals-0.07+i*0.025+rnd(0.02)),col=RCOL[i],lane=0,dist=0,seg=nil,done=false,bump=0}
    c.dist=c.z c.lane=c.x
    cars[i]=c
    local s=segat(c.z) s.cars[#s.cars+1]=c c.seg=s
  end
  state="countdown" st=0 cdown=0
  music(-1) 
end
function addmsg(t,f) msgs=t msgT=f or 90 end

function racer_progress(c) return c.dist end

function update_cars()
  for i=1,#cars do
    local c=cars[i]
    if not c.done then
      local s=segat(c.z)
      -- target speed: slower in curves
      local tgt=c.top*(1-min(0.3,abs(s.curve)*0.022))
      -- rubber band vs player
      local d=c.dist-dist
      if d>TL*0.25 then tgt=tgt*0.93 elseif d<-TL*0.12 then tgt=tgt*1.05 end
      if tgt>c.spd then c.spd=min(tgt,c.spd+ACCEL*0.85/60) else c.spd=max(tgt,c.spd+DECEL*2/60) end
      if c.bump>0 then c.bump=c.bump-1 c.spd=c.spd*0.99 end
      -- steering: avoid cars ahead & the player
      local want=c.lane
      for j=1,#cars do local o=cars[j]
        if o~=c then
          local dz=(o.z-c.z)%TL
          if dz>0 and dz<SEGL*5 and abs(o.x-c.x)<0.4 then want=c.x+((c.x>o.x) and 0.5 or -0.5) end
        end
      end
      local dzp=(((pos+PZ)-c.z)+TL*1.5)%TL-TL*0.5
      if dzp<0 and dzp>-SEGL*4 and abs(px_-c.x)<0.45 then want=c.x+((c.x>px_) and 0.55 or -0.55) end
      want=clamp(want,-0.85,0.85)
      c.x=c.x+clamp(want-c.x,-0.012,0.012)
      -- curve push (they drift to outside a little)
      c.x=clamp(c.x-s.curve*0.0008*(c.spd/MAXV),-0.95,0.95)
      c.z=c.z+c.spd/60 c.dist=c.dist+c.spd/60
      if c.z>=TL then c.z=c.z-TL end
      if c.dist>=TL*LAPS and not c.done then c.done=true finishers=finishers+1 c.rank=finishers end
      local ns=segat(c.z)
      if ns~=c.seg then
        del(c.seg.cars,c) ns.cars[#ns.cars+1]=c c.seg=ns
      end
    else
      c.z=c.z+c.spd/60 if c.z>=TL then c.z=c.z-TL end
      c.spd=max(MAXV*0.3,c.spd-ACCEL*0.2/60)
      local ns=segat(c.z)
      if ns~=c.seg then del(c.seg.cars,c) ns.cars[#ns.cars+1]=c c.seg=ns end
    end
  end
end

function calc_rank()
  local r=1
  for i=1,#cars do if cars[i].dist>dist then r=r+1 end end
  rank=r
end

function spawn_spray(n,vx,col)
  for i=1,n do
    if #PART<120 then
      PART[#PART+1]={x=64+rnd(10)-5+vx*4,y=112+rnd(4),vx=vx*(0.3+rnd(1))+rnd(1)-0.5,vy=-rnd(1.5)-0.3,l=14+rndi(0,10),c=col or 9}
    end
  end
end

function player_update(auto)
  local dt=1/60
  local sp=spd/MAXV
  local s=segat(pos+PZ)
  local lt,rt,acc,brk
  if auto then lt,rt,acc,brk=false,false,true,false
  else lt,rt=btn(LEFT),btn(RIGHT) acc=btn(BTN_A) or btn(UP) brk=btn(BTN_B) or btn(DOWN) end
  steer=(rt and 1 or 0)-(lt and 1 or 0)
  local cap=MAXV
  if boostT>0 then boostT=boostT-1 cap=MAXV*1.28 end
  if draft>0 then cap=cap*1.05 end
  -- speed
  if crashT>0 then crashT=crashT-1 spin=spin+0.4
    spd=max(0,spd+DECEL*3*dt)
  else
    if acc then spd=spd+ACCEL*dt*((boostT>0) and 2.2 or 1)
    elseif brk and steer==0 then spd=spd+BRAKEA*dt
    else spd=spd+DECEL*dt end
    if brk and steer~=0 and sp>0.35 then spd=spd+BRAKEA*0.12*dt end
  end
  if abs(px_)>1.02 and spd>OFFLIM then spd=spd+OFFDEC*dt end
  spd=clamp(spd,0,cap)
  sp=spd/MAXV
  -- steering with slip
  local isdrift=(brk and steer~=0 and sp>0.4 and crashT<=0)
  local grip=tk.grip
  local rate=2.5*(0.4+0.6*sp)
  if isdrift then grip=grip*0.55 rate=rate*1.4 end
  lv=lv+((steer*rate)-lv)*grip
  if crashT>0 then lv=lv*0.9 end
  px_=px_+lv*dt
  px_=px_-s.curve*sp*sp*0.6*dt
  px_=clamp(px_,-2.4,2.4)
  -- drift charge / mini turbo
  if isdrift then drift=drift+1
    if drift%3==0 then spawn_spray(2,-sgn(lv)*1.2,8) end
  else
    if drift>45 and crashT<=0 then boostT=40+min(drift,150)//3 snd(4) addmsg("TURBO!",40) shk=3 end
    drift=0
  end
  -- advance
  local old=pos
  pos=pos+spd*dt
  dist=dist+spd*dt
  if pos>=TL then pos=pos-TL end
  -- off-road spray
  if abs(px_)>1.02 and spd>OFFLIM*0.5 and frames()%3==0 then spawn_spray(2,sgn(px_)*-1,9) end
  -- boost pad
  if s.boost and spd>MAXV*0.15 and boostT<20 then boostT=50 snd(3) shk=2 end
  -- obstacles / scenery collisions
  if iframes>0 then iframes=iframes-1 end
  if crashT<=0 and iframes<=0 then
    for _,e in ipairs(s.spr) do
      local k=e.k
      local hw,hit=0,false
      if k=="rock" then hw=0.22 hit=true
      elseif k=="pine" or k=="pine2" or k=="crystal" or k=="lamp" or k=="snowman" then hw=0.28 hit=(abs(e.off)>=1.1) and abs(px_)>0.9
      elseif k=="sign" then hw=0.15 hit=abs(px_)>1.1 end
      if hit and abs(px_-e.off)<hw+0.12 then
        crash(e.off)
        break
      end
    end
  end
  -- slipstream
  draft=max(0,draft-1)
  for i=1,#cars do local c=cars[i]
    local dz=(c.z-(pos+PZ)+TL*1.5)%TL-TL*0.5
    if dz>SEGL*0.8 and dz<SEGL*6 and abs(c.x-px_)<0.3 and spd>MAXV*0.6 then
      if draft<20 then draft=draft+3 end
    end
    -- car collision
    if dz>-SEGL*0.7 and dz<SEGL*0.7 and abs(c.x-px_)<0.25 and crashT<=0 and c.bump<=0 then
      bump_car(c,dz)
    end
  end
end

function crash(off)
  iframes=75 crashT=30 spd=spd*0.35 lv=-sgn(off-px_)*1.5 spin=0 shk=8 boostT=0 drift=0
  snd(7)
  for i=1,16 do if #PART<120 then PART[#PART+1]={x=64+rnd(20)-10,y=100+rnd(12),vx=rnd(4)-2,vy=-rnd(3),l=20+rndi(0,12),c=({9,8,15,10})[rndi(4)]} end end
end
function bump_car(c,dz)
  c.bump=30
  local rel=spd-c.spd
  if rel>0 then spd=max(c.spd*0.9,spd*0.78) c.spd=c.spd+rel*0.12 end
  local push=(px_>=c.x) and 1 or -1
  lv=lv+push*1.2 c.x=clamp(c.x-push*0.1,-0.95,0.95)
  shk=4 snd(6)
  for i=1,8 do if #PART<120 then PART[#PART+1]={x=64+push*10,y=106+rnd(6),vx=push*rnd(2),vy=-rnd(2),l=12,c=({10,11,9})[rndi(3)]} end end
end

function race_events()
  -- lap & checkpoint logic using total distance
  local L=flr(dist/TL)+1
  if L>lap and L<=LAPS then
    local lt=racet-lapstart
    if lt<bestlap then bestlap=lt end
    lapstart=racet lap=L
    timeleft=timeleft+tk.cp1 snd(5) addmsg("LAP "..lap.."!  +"..tk.cp1.."s",100)
  end
  local frac=(dist%TL)/TL
  if frac>0.5 and not cpdone[lap] and lap<=LAPS then
    cpdone[lap]=true timeleft=timeleft+tk.cp2 snd(5) addmsg("CHECKPOINT +"..tk.cp2.."s",80)
  end
  if dist>=TL*LAPS then finish_race() end
end

function finish_race()
  state="finish" st=0
  local lt=racet-lapstart
  if lt<bestlap then bestlap=lt end
  finrank=finishers+1
  calc_rank()
  -- count unfinished cars that are ahead: none (they have not crossed) -> rank = finishers+1
  fin_time=racet
  local ti=sel
  local bt=dget(ti-1) local bl=dget(3+ti-1)
  newrec=false newlap=false
  if finrank<=6 then
    if bt==0 or fin_time<bt then dset(ti-1,fin_time) newrec=true end
    if bl==0 or bestlap<bl then dset(3+ti-1,bestlap) newlap=true end
  end
  music(M_WIN)  mus_start,mus_stop,mus_loop=M_WIN,M_WIN_END,false
  snd(5)
end

lapstart=0

-- ===== update =====
function sec2frames() return 60 end

function init()
  bake_all()
  build_track(sel)
  mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END
  music(M_TITLE)
end

function music_poll()
  if mus_stop and musicpos()==mus_stop then
    if mus_loop then music(mus_start) else music(-1) mus_stop=nil end
  end
end
function play_track_music()
  local m={{M_T1,M_T1_END},{M_T2,M_T2_END},{M_T3,M_T3_END}}
  mus_start,mus_stop=m[sel][1],m[sel][2] mus_loop=true music(mus_start)
end

eng=-1
function engine_update(on)
  if not on then if eng>=0 then sfx(-1,3) eng=-1 end return end
  local lv_=flr(clamp(spd/MAXV,0,1.2)*7.99)
  if boostT>0 then lv_=min(7,lv_+1) end
  if lv_~=eng then eng=lv_ sfx(40+lv_,3) end
end

function update()
  st=st+1
  music_poll()
  if shk>0 then shk=shk-1 end
  if msgT>0 then msgT=msgT-1 end
  for i=#PART,1,-1 do local q=PART[i] q.x=q.x+q.vx q.y=q.y+q.vy q.vy=q.vy+0.15 q.l=q.l-1 if q.l<=0 then PART[i]=PART[#PART] PART[#PART]=nil end end
  if state=="title" then
    -- attract: auto driving
    spd=MAXV*0.7 pos=(pos+spd/60)%TL
    local s=segat(pos+PZ)
    px_=sin(st*0.02)*0.5
    bgx=bgx-s.curve*0.7*(spd/MAXV)
    if btnp(LEFT) then sel=(sel+1)%3+1 sel=((sel-2)%3)+1 snd(8) build_track(sel) end
    if btnp(RIGHT) then sel=sel%3+1 snd(8) build_track(sel) end
    if btnp(BTN_A) or btnp(START) then snd(9) new_race() end
  elseif state=="countdown" then
    engine_update(false)
    if st==1 then play_track_music() end
    if st==60 or st==120 then snd(10) elseif st==180 then snd(11) addmsg("GO!",50) state="race" st=0 lapstart=0 end
    bgx=bgx
    update_cars_idle()
  elseif state=="race" then
    if btnp(START) then state="pause" music(-1) engine_update(false) return end
    racet=racet+1/60
    timeleft=timeleft-1/60
    player_update(false)
    update_cars()
    calc_rank()
    local s=segat(pos+PZ)
    bgx=bgx-s.curve*0.9*(spd/MAXV)
    race_events()
    engine_update(true)
    if timeleft<=0 then timeleft=0 state="timeup" st=0 engine_update(false) music(-1) mus_start,mus_stop,mus_loop=M_LOSE,M_LOSE_END,false music(M_LOSE) snd(12) end
  elseif state=="pause" then
    if btnp(START) then state="race" play_track_music() end
    if btnp(BTN_B) then state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
  elseif state=="finish" then
    player_update(true) spd=max(spd*0.995,MAXV*0.35)
    update_cars()
    local s=segat(pos+PZ) bgx=bgx-s.curve*0.9*(spd/MAXV)
    engine_update(st<30)
    if st>150 and (btnp(BTN_A) or btnp(START)) then snd(9) state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
    if st>150 and btnp(BTN_B) then new_race() end
  elseif state=="timeup" then
    update_cars()
    spd=max(0,spd-ACCEL*0.5/60) pos=(pos+spd/60)%TL
    if st>90 and (btnp(BTN_A) or btnp(START)) then new_race() end
    if st>90 and btnp(BTN_B) then state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
  end
end
function update_cars_idle() end

-- ===== baking: mountain strips + logo words =====
GL={
 F={"#####","#....","#....","####.","#....","#....","#...."},
 L={"#....","#....","#....","#....","#....","#....","#####"},
 O={".###.","#...#","#...#","#...#","#...#","#...#",".###."},
 E={"#####","#....","#....","####.","#....","#....","#####"},
 H={"#...#","#...#","#...#","#####","#...#","#...#","#...#"},
 P={"####.","#...#","#...#","####.","#....","#....","#...."},
 R={"####.","#...#","#...#","####.","#.#..","#..#.","#...#"},
 S={".####","#....","#....",".###.","....#","....#","####."},
 N={"#...#","##..#","##..#","#.#.#","#..##","#..##","#...#"},
 W={"#...#","#...#","#...#","#.#.#","#.#.#","##.##","#...#"},
 D={"####.","#...#","#...#","#...#","#...#","#...#","####."},
 I={"#####","..#..","..#..","..#..","..#..","..#..","#####"},
 T={"#####","..#..","..#..","..#..","..#..","..#..","..#.."},
 G={".####","#....","#....","#.###","#...#","#...#",".###."},
 ["1"]={"..#..",".##..","..#..","..#..","..#..","..#..",".###."},
 ["2"]={".###.","#...#","....#","...#.","..#..",".#...","#####"},
 ["3"]={".###.","#...#","....#","..##.","....#","#...#",".###."},
 ["4"]={"...#.","..##.",".#.#.","#..#.","#####","...#.","...#."},
 ["5"]={"#####","#....","####.","....#","....#","#...#",".###."},
 ["6"]={".###.","#....","####.","#...#","#...#","#...#",".###."},
}
function bake(s,sx,sy,sc)
  local Wd=#s*6*sc-sc+8 local Ht=7*sc+8
  local function on(x,y)
    x=x-4 y=y-4
    if x<0 or y<0 then return false end
    local gx,gy=x//sc,y//sc
    if gy>6 then return false end
    local g=GL[s:sub(gx//6+1,gx//6+1)]
    local cx=gx%6
    return g~=nil and cx<5 and g[gy+1]:sub(cx+1,cx+1)=="#"
  end
  for y=0,Ht-1 do for x=0,Wd-1 do
    local c=0
    if on(x,y) then c=((y-4)//sc>=4) and 8 or 9
    elseif on(x-1,y) or on(x+1,y) or on(x,y-1) or on(x,y+1) then c=6
    elseif on(x-2,y-2) or on(x-1,y-1) or on(x-2,y-1) or on(x-1,y-2) then c=1 end
    if c~=0 then sset(sx+x,sy+y,c) end
  end end
  return Wd,Ht
end
function drawlogo(s,x,y,sc,c)
  for i=1,#s do
    local g=GL[s:sub(i,i)]
    if g then
      for r=1,7 do
        local row=g[r] local x0=nil
        for cx=0,5 do
          local on=(cx<5) and row:sub(cx+1,cx+1)=="#"
          if on and not x0 then x0=cx elseif (not on) and x0 then rectf(x+(i-1)*6*sc+x0*sc,y+(r-1)*sc,(cx-x0)*sc,sc,c) x0=nil end
        end
      end
    end
  end
end
function logow(s,sc) return #s*6*sc-sc end
function bake_all()
  -- far mountains (128x20 at y=64) and near hills (128x14 at y=84); periodic so they tile
  local function hf(x) local a=x*6.2832/128 return 8+4.5*sin(a*2+0.5)+3.5*sin(a*5+1.2)+2.2*sin(a*11+2) end
  for x=0,127 do
    local h=clamp(flr(hf(x)+3),3,19)
    local h2=hf((x+1)%128)
    local lit=(h2>hf(x))
    for y=20-h,19 do
      local c=lit and 15 or 13
      if y<20-h+3 and h>11 then c=9 end
      sset(x,64+y,c)
    end
  end
  local function nf(x) local a=x*6.2832/128 return 5+2.6*sin(a*3+1)+2*sin(a*8+0.3)+1.2*sin(a*13) end
  for x=0,127 do
    local h=clamp(flr(nf(x)+2),2,13)
    for y=14-h,13 do sset(x,84+y,(y==14-h) and 9 or ((y<14-h+3) and 8 or 7)) end
  end
  LW1,LH1=bake("SNOWDRIFT",0,98,2)
  LW2,LH2=bake("GP",84,35,2)
end

-- ===== sprite table: {sx,sy,sw,sh, worldW, worldH} =====
SPR={
 pine={0,0,16,24,520,780}, pine2={16,0,16,24,520,780}, sign={32,0,16,16,300,300}, snowman={48,0,16,16,330,330},
 rock={64,0,16,12,320,240}, bank={80,0,24,10,820,270}, lamp={104,0,8,24,150,760}, crystal={112,0,16,24,440,780},
}

-- ===== drawing =====
PRJ={}
function draw_bg(th)
  local t=th
  -- sky
  local bh=HZ/#t.sky
  for k=1,#t.sky do rectf(0,(k-1)*bh,128,bh+1,t.sky[k]) end
  local tm=time()
  if tk.th==1 then
    circf(98+bgx*0.02%1,18,8,10) circf(98,18,6,9)
    for i=0,2 do
      local cx=((i*50+bgx*0.12)%190)-30
      local cy=10+i*8
      circf(cx,cy,5,9) circf(cx+6,cy+1,4,9) circf(cx-6,cy+2,3,9) rectf(cx-8,cy+3,18,2,8)
    end
  elseif tk.th==2 then
    for i=1,22 do
      local sx_,sy_=(i*47+bgx*0.05)%128,(i*29)%(HZ-10)
      if (flr(tm*2+i)%6)~=0 then px(sx_,sy_,(i%3==0) and 8 or 9) end
    end
    circf(26,16,6,9) circf(28,15,5,1)
    for x=0,127,3 do
      local wx=x-bgx*0.1
      local y1=10+sin(wx*0.05+tm*0.6)*7+sin(wx*0.12+tm*0.3)*3
      local h=14+sin(wx*0.07+tm*0.5)*5
      rectf(x,y1-3,3,3,2)
      rectf(x,y1,3,h*0.55,3)
      rectf(x,y1+h*0.55,3,h*0.3,4)
      rectf(x,y1+h*0.85,3,2,5)
    end
  else
    -- ice tunnel: dark cave, glowing exit where the road ends, hanging icicles
    local gx=64
    local P=PRJ[DRAWN-3]
    if P and P.ok then gx=clamp(P.sx1,12,116) end
    circf(gx,HZ,24,1) circf(gx,HZ,17,6) circf(gx,HZ,12,7) circf(gx,HZ,8,8) circf(gx,HZ,4,9)
    local o=bgx*0.6
    local k0=flr(o/4)
    for i=0,32 do
      local id=i+k0
      local x=i*4-(o%4)
      local h=4+((id*7)%9)+(id%3)*2
      rectf(x,0,4,h,6) rectf(x,0,1,h,7) rectf(x+1,h,2,2+(id%2)*3,7) rectf(x+1,h+2,1,1+(id%2)*2,8)
    end
  end
  -- far mountains + hills (parallax)
  if tk.th~=3 then
    pal(15,t.far[1]) pal(13,t.far[2]) pal(9,t.far[3])
    local ox=(bgx*0.22)%128
    sspr(0,64,128,20,ox,HZ-19) sspr(0,64,128,20,ox-128,HZ-19)
    pal()
    pal(8,t.near[1]) pal(7,t.near[2]) pal(9,t.near[3])
    ox=(bgx*0.5)%128
    sspr(0,84,128,14,ox,HZ-12) sspr(0,84,128,14,ox-128,HZ-12)
    pal()
  end
  rectf(0,HZ+1,128,128-HZ-1,t.ground[1])
end

function draw_road(th)
  local base=S[flr(pos/SEGL)%N+1]
  local bp=(pos%SEGL)/SEGL
  local pseg=segat(pos+PZ)
  local pp=((pos+PZ)%SEGL)/SEGL
  local py=pseg.y1+(pseg.y2-pseg.y1)*pp
  local camy=py+CAMH
  local camx=px_*ROADW
  local x=0 local dx=-(base.curve*bp)*CURVK
  local maxy=128
  local sk=0
  for n=0,DRAWN-1 do
    local idx=(base.i-1+n)%N+1
    local s=S[idx]
    local looped=(base.i+n)>N
    local z1=(s.i-1)*SEGL-pos+(looped and TL or 0)
    local z2=z1+SEGL
    local P=PRJ[n+1]
    if not P then P={} PRJ[n+1]=P end
    P.idx=idx P.clip=maxy P.ok=false
    if z1>30 then
      local sc1,sc2=CAMD/z1,CAMD/z2
      local sx1=64-sc1*(camx-x)*64
      local sx2=64-sc2*(camx-x-dx)*64
      local sy1=HZ-sc1*(s.y1-camy)*64
      local sy2=HZ-sc2*(s.y2-camy)*64
      local w1=sc1*ROADW*64 local w2=sc2*ROADW*64
      P.ok=true P.sc1=sc1 P.sx1=sx1 P.sy1=sy1 P.sc2=sc2 P.sx2=sx2 P.sy2=sy2
      if sy2<sy1 and sy2<maxy then
        local ya=max(flr(sy2),HZ-10)
        if ya<0 then ya=0 end
        local yb=min(flr(sy1),maxy)
        if yb>ya then
          local alt=s.alt
          rectf(0,ya,128,yb-ya,th.ground[alt+1])
          local rumc=th.rumble[alt+1]
          local roadc=(alt==0) and th.road[1] or th.road2[1]
          if s.boost then roadc=(alt==0) and 10 or 11 end
          if s.finish then roadc=9 end
          local lane=(alt==0) and not s.finish
          local span=sy1-sy2
          for y=ya,yb-1 do
            local t=(y+0.5-sy2)/span
            local cx=sx2+(sx1-sx2)*t
            local w=w2+(w1-w2)*t
            if w<2.2 then
              rectf(cx-w,y,2*w,1,roadc)
            else
              local rw=w*1.13
              rectf(cx-rw,y,2*rw,1,rumc)
              rectf(cx-w,y,2*w,1,roadc)
              if lane then local lw=max(0.6,w*0.025) rectf(cx-lw,y,2*lw,1,th.lane) end
              if s.finish then
                local o=((y//3)%2==0) and 0 or 0.5
                rectf(cx-w+w*o,y,w*0.5,1,0) rectf(cx+w*o-w*0.0,y,w*0.5,1,0)
              end
            end
          end
        end
        maxy=min(maxy,flr(sy2))
      end
    end
  end
  return base
end

function draw_banner(P,s,th)
  local sc=P.sc1
  local hw=ROADW*1.18*sc*64
  local top=P.sy1-950*sc*64
  if hw>170 then return end
  local pw=max(1,110*sc*64)
  local bh=max(2,230*sc*64)
  local cx=P.sx1
  local c1,c2=9,12
  if s.gantry==2 then c1,c2=10,11 end
  rectf(cx-hw,top,pw,P.sy1-top,15) rectf(cx+hw-pw,top,pw,P.sy1-top,15)
  rectf(cx-hw,top,2*hw,bh,c1)
  local n=6
  for i=0,n-1 do if i%2==0 then rectf(cx-hw+i*(2*hw/n),top,2*hw/n,bh,c2) end end
end
function draw_arch(P,s,th)
  local sc=P.sc1
  local hw=ROADW*1.32*sc*64
  local top=P.sy1-1050*sc*64
  if hw>170 then return end
  local pw=max(1,95*sc*64)
  local cx=P.sx1
  local c=(s.i%2==0) and 8 or 7
  rectf(cx-hw,top,pw,P.sy1-top,c) rectf(cx+hw-pw,top,pw,P.sy1-top,c)
  rectf(cx-hw,top,2*hw,pw,c)
  if pw>=2 then
    rectf(cx-hw,top,pw*0.5,P.sy1-top,9) rectf(cx-hw,top,2*hw,pw*0.5,9)
    rectf(cx-hw+pw,top+pw,2*hw-2*pw,max(1,pw*0.4),3)
    rectf(cx-hw,top+pw*3,pw,pw*1.2,10) rectf(cx+hw-pw,top+pw*3,pw,pw*1.2,10)
  end
end
function draw_sprite(e,P,th)
  local d=SPR[e.k]
  local sc=P.sc1
  local dw=d[5]*sc*64 local dh=d[6]*sc*64
  if dw<1 or dw>110 then return end
  local cx=P.sx1+sc*e.off*ROADW*64
  local dy=P.sy1-dh
  if cx+dw/2<0 or cx-dw/2>128 then return end
  local flip=false
  if e.k=="sign" then flip=e.off<0 end
  local pp=false
  if (e.k=="pine" or e.k=="pine2") and th.treepal~=4 then pal(4,th.treepal) pp=true end
  sspr(d[1],d[2],d[3],d[4],cx-dw/2,dy,dw,dh,flip)
  if pp then pal() end
end
function draw_car(c,P,th)
  local pc=(c.z%SEGL)/SEGL
  local sc=P.sc1+(P.sc2-P.sc1)*pc
  local sx=P.sx1+(P.sx2-P.sx1)*pc
  local sy=P.sy1+(P.sy2-P.sy1)*pc
  local dw=340*sc*64 local dh=300*sc*64
  if dw<1 or dw>100 then return end
  local cx=sx+sc*c.x*ROADW*64
  pal(12,c.col)
  sspr(48,24,16,14,cx-dw/2,sy-dh,dw,dh,c.x<c.lane-0.05)
  pal()
end

function draw_scene(withcars)
  local th=TH[tk.th]
  draw_bg(th)
  draw_road(th)
  for n=DRAWN,1,-1 do
    local P=PRJ[n]
    if P and P.ok then
      local s=S[P.idx]
      clip(0,0,128,P.clip)
      if s.gantry then draw_banner(P,s,th) end
      if s.arch then draw_arch(P,s,th) end
      if withcars then
        for _,c in ipairs(s.cars) do draw_car(c,P,th) end
      end
      for _,e in ipairs(s.spr) do draw_sprite(e,P,th) end
    end
  end
  clip()
end

function draw_player()
  local x=52 local y=97
  if spd>MAXV*0.2 and frames()%6<3 then y=y+1 end
  local fx=false local f=0
  if steer~=0 or abs(lv)>0.7 then f=24 end
  if steer<0 or lv<-0.7 then fx=true end
  if crashT>0 then fx=(flr(spin)%2==0) f=24 if frames()%4<2 then y=y-2 end end
  if crashT>0 and frames()%6<2 then return end
  sspr(f,24,24,16,x,y,24,16,fx)
end

function draw_hud()
  local th=TH[tk.th]
  tx_("LAP "..min(lap,LAPS).."/"..LAPS,2,2,9)
  local tl=flr(timeleft+0.99)
  local tc=(timeleft<10 and frames()%30<15) and 12 or 10
  local tstr=tostring(tl)
  tx_(tstr,64-textw(tstr)//2,2,tc)
  tx_("POS "..rank.."/6",94,2,9)
  tx_(fmt(racet-lapstart),2,10,8)
  -- speed
  local kmh=flr(spd/MAXV*210)
  tx_(kmh.." KM/H",2,116,9)
  local sp=clamp(spd/(MAXV*1.28),0,1)
  rectf(2,122,48,4,1)
  local bc=(sp<0.5) and 5 or ((sp<0.8) and 10 or 12)
  if boostT>0 then bc=(frames()%4<2) and 11 or 10 end
  rectf(3,123,flr(46*sp),2,bc)
  -- progress bar with dots
  rectf(60,124,64,1,6)
  rectf(60,122,1,5,6) rectf(123,122,1,5,6)
  for i=1,#cars do local c=cars[i] local f=clamp(c.dist/(TL*LAPS),0,1) rectf(60+f*62,122,2,3,c.col) end
  local f=clamp(dist/(TL*LAPS),0,1) rectf(59+f*62,120,4,6,9) rectf(60+f*62,121,2,4,12)
  if msgs and msgT>0 then ctext(msgs,28,10) end
end

function panel(x,y,w,h)
  rectf(x,y,w,h,1) rect(x,y,w,h,8) rect(x+1,y+1,w-2,h-2,6)
end
function ordinal(n) return ({"1ST","2ND","3RD","4TH","5TH","6TH"})[n] or (n.."TH") end

function draw()
  local sx,sy=0,0
  if shk>0 then camera(rndi(-1,1)*(shk>4 and 2 or 1),rndi(-1,1)) end
  if state=="title" then
    draw_scene(false)
    camera()
    -- logo plate
    rectf(0,0,128,50,1) rect(0,49,128,1,6)
    sspr(0,98,LW1,LH1,7,2)
    sspr(84,35,LW2,LH2,7,25)
    tx_("SLED RACING FOR",42,27,8) tx_("PENGUINS WITH",42,34,8) tx_("ATTITUDE!",42,41,10)
    -- track card
    for i=1,3 do rectf(50+i*8,73,6,2,(i==sel) and 10 or 6) end
    panel(6,79,116,48)
    local nm=TRACKS[sel].name
    tx_("\132",12,84,8) tx_("\133",112,84,8)
    ctext(nm,84,10)
    ctext(TRACKS[sel].sub.." / "..TH[TRACKS[sel].th].name,92,({5,10,12})[sel])
    local bt=dget(sel-1) local bl=dget(3+sel-1)
    tx_("BEST "..fmt(bt),20,101,9)
    tx_("LAP  "..fmt(bl),20,108,8)
    if (st//45)%2==0 then ctext("PRESS Z TO RACE",117,10) else ctext("\132\133 TRACK  Z GAS  X BRAKE",117,15) end
    camera()
    return
  end
  draw_scene(true)
  camera()
  -- particles
  for i=1,#PART do local q=PART[i] rectf(q.x,q.y,2,2,q.c) end
  if state~="countdown" or true then draw_player() end
  -- boost flames
  if boostT>0 then
    for i=1,2 do rectf(58+rnd(12),112+rnd(4),2,2+rnd(3),(rnd()<0.5) and 10 or 11) end
  end
  if draft>8 and spd>MAXV*0.6 then
    for i=1,3 do local lx=rnd(128) rectf(lx,30+rnd(60),1,6+rnd(8),9) end
  end
  draw_hud()
  if state=="countdown" then
    local k=st//60
    if k<3 then
      local s=tostring(3-k)
      local wd=logow(s,5)
      drawlogo(s,64-wd//2+2,30+2,5,1)
      drawlogo(s,64-wd//2,30,5,(k==0) and 12 or ((k==1) and 10 or 5))
    end
    for i=1,3 do circf(50+i*14-14,20,4,(st>=i*60-60 and st<180 and i<=k+1) and ((k==2) and 5 or 12) or 1) end
  elseif state=="pause" then
    panel(26,44,76,40) ctext("PAUSED",50,10) ctext("START: RESUME",62,9) ctext("X: QUIT TO MENU",71,8)
  elseif state=="timeup" then
    panel(18,36,92,58) ctext("TIME UP!",44,12) ctext("YOU RAN OUT OF TIME",56,9)
    ctext("POS "..rank.."/6",66,8)
    if st>90 then ctext("Z: RETRY   X: MENU",80,10) end
  elseif state=="finish" then
    if st>40 then
      panel(10,22,108,88)
      ctext("FINISH!",27,10)
      local o=ordinal(finrank)
      local wd=logow(o,3)
      drawlogo(o,64-wd//2+1,38+1,3,1)
      drawlogo(o,64-wd//2,38,3,(finrank<=3) and 10 or 9)
      ctext("TIME "..fmt(fin_time),63,9)
      ctext("BEST LAP "..fmt(bestlap),71,8)
      if newrec then ctext("NEW TRACK RECORD!",80,12) elseif newlap then ctext("NEW BEST LAP!",80,12) else ctext("RECORD "..fmt(dget(sel-1)),80,7) end
      if st>150 and (st//30)%2==0 then ctext("Z: MENU    X: RETRY",94,9) end
    end
  end
end
`,t2=[{id:`shmup`,title:`Aurora Raid`,kind:`Shoot-em-up`,blurb:`Pilot a sled-ship through an aurora storm. Waves, bosses, power-ups.`,build:function(){let e=new ey({title:`Aurora Raid`,author:`Penguin Suite`,description:`Pilot an ice-sled through an aurora storm.`});e.code(String.raw`
-- AURORA RAID : vertical shoot-em-up.  Arrows move, A fires, B bombs, START pauses.
state = "title"
T = 0
hi = 0
shake = 0
flash = 0
sfxhold = 0
paused = false
stage = 1
wave = 1
score = 0
lives = 3
bombs = 2

---------------------------------------------------------------- helpers
bigc = {}
function bigprep(s)
  if bigc[s] then return end
  camera() clip()
  rectf(0, 0, 128, 8, 0)
  text(s, 0, 0, 9)
  local runs, w = {}, textw(s)
  for y = 0, 4 do
    local x = 0
    while x < w do
      if px(x, y) == 9 then
        local x0 = x
        while x < w and px(x, y) == 9 do x = x + 1 end
        runs[#runs + 1] = { x0, y, x - x0 }
      else x = x + 1 end
    end
  end
  bigc[s] = { runs = runs, w = w }
end
function big(s, x, y, c, sc, sh)
  local t = bigc[s]
  if not t then return end
  if sh then
    for _, r in ipairs(t.runs) do
      local rx, ry, rw = x + r[1] * sc, y + r[2] * sc + 1, r[3] * sc
      rectf(rx - 1, ry, rw, sc, sh) rectf(rx + 1, ry, rw, sc, sh)
      rectf(rx, ry - 1, rw, sc, sh) rectf(rx, ry + 1, rw, sc, sh) rectf(rx + 1, ry + 1, rw, sc, sh)
    end
  end
  for _, r in ipairs(t.runs) do
    local col = c
    if type(c) == "table" then col = c[r[2] + 1] end
    rectf(x + r[1] * sc, y + r[2] * sc, r[3] * sc, sc, col)
  end
end
function bigw(s, sc) return bigc[s].w * sc end
function shtext(s, x, y, c, sh)
  text(s, x + 1, y + 1, sh or 0)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh)
  shtext(s, 64 - textw(s) // 2, y, c, sh)
end
function pad(n, d)
  local s = tostring(flr(n))
  while #s < d do s = "0" .. s end
  return s
end
function snd(n, hold)
  sfx(n, 3)
  if hold then sfxhold = frames() + hold end
end
function snd_lo(n)
  if frames() >= sfxhold then sfx(n, 3) end
end
function musguard(lo, hi2)
  local p = musicpos()
  if p < lo or p > hi2 then music(lo) end
end

---------------------------------------------------------------- background
function bg_init()
  stars = {}
  for i = 1, 56 do stars[i] = { x = rnd(128), y = rnd(128), l = 1 + i % 3 } end
  flakes = {}
  for i = 1, 14 do flakes[i] = { x = rnd(128), y = rnd(128), s = 2 + rnd(2) } end
  clouds = {}
  for i = 1, 5 do clouds[i] = { x = rnd(128), y = rnd(170) - 20, r = 9 + rnd(8), s = 0.45 + rnd(0.3) } end
end
function bg_update(spd)
  for _, s in ipairs(stars) do
    s.y = s.y + (0.12 * s.l * s.l) * spd
    if s.y > 128 then s.y = s.y - 128 s.x = rnd(128) end
  end
  for _, f in ipairs(flakes) do
    f.y = f.y + f.s * spd f.x = f.x - 0.4 * spd
    if f.y > 130 then f.y = -4 f.x = rnd(140) end
    if f.x < -4 then f.x = 130 end
  end
  for _, c in ipairs(clouds) do
    c.y = c.y + c.s * spd
    if c.y > 150 then c.y = -30 c.x = rnd(128) c.r = 9 + rnd(8) end
  end
end
AUR = { { 3, 4, 5 }, { 2, 6, 7 } }
function bg_draw(ox)
  local st = stage
  cls(0)
  -- raster sky gradient
  local c2 = st == 1 and 1 or 2
  for y = 36, 43 do if y % 2 == 0 then line(0, y, 127, y, 1) end end
  rectf(0, 44, 128, 84, 1)
  if st == 2 then
    for y = 100, 107 do if y % 2 == 0 then line(0, y, 127, y, 2) end end
    rectf(0, 108, 128, 20, 2)
  else
    for y = 84, 91 do if y % 2 == 0 then line(0, y, 127, y, 0) end end
  end
  -- stars
  for _, s in ipairs(stars) do
    local c = s.l == 1 and 15 or (s.l == 2 and 7 or 9)
    px(s.x - ox * 0.02 * s.l, s.y, c)
  end
  -- aurora curtains
  local t = T * 0.012
  local col = AUR[st]
  for k = 1, 3 do
    local base = 14 + k * 20 + sin(t * 0.7 + k) * 6
    local shift = ox * 0.15 * k
    for i = 0, 42 do
      local x = i * 3
      local xx = x + shift
      local wob = sin(xx * 0.045 + t * 5 + k * 2.1) * 9 + sin(xx * 0.11 - t * 3) * 4
      local y = base + wob
      local h = 14 + k * 3 + sin(xx * 0.07 + t * 6 + k) * 6 + ((i * 7) % 5) * 1.5
      rectf(x, y - h, 3, h * 0.5, col[1])
      rectf(x, y - h * 0.5, 3, h * 0.35, col[2])
      rectf(x, y - h * 0.08, 3, h * 0.08 + 2, col[3])
    end
  end
  -- storm clouds
  for _, c in ipairs(clouds) do
    local cx = c.x - ox * 0.3
    circf(cx, c.y, c.r, 1) circf(cx + c.r * 0.8, c.y + 3, c.r * 0.7, 1) circf(cx - c.r * 0.7, c.y + 4, c.r * 0.6, 1)
  end
  -- snow streaks
  for _, f in ipairs(flakes) do
    line(f.x, f.y, f.x + 1, f.y + f.s + 1, f.s > 3 and 9 or 15)
  end
end

---------------------------------------------------------------- particles
fx = {}
tx = {}
function spark(x, y, vx, vy, life, c)
  if #fx > 260 then return end
  fx[#fx + 1] = { k = 1, x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c }
end
function boom(x, y, sz)
  fx[#fx + 1] = { k = 3, x = x, y = y, life = 8 + sz * 4, max = 8 + sz * 4, r = sz * 4 }
  for i = 1, sz * 6 do
    local a, s = rnd(6.28), 0.5 + rnd(1.6) * (0.6 + sz * 0.3)
    spark(x, y, cos(a) * s, sin(a) * s, 14 + rndi(0, 14), ({ 9, 10, 11, 12, 11 })[rndi(1, 5)])
  end
  if sz >= 2 then
    fx[#fx + 1] = { k = 4, x = x, y = y, life = 16, max = 16, r = sz * 3 }
    for i = 1, sz * 2 do
      local a = rnd(6.28)
      fx[#fx + 1] = { k = 2, x = x, y = y, vx = cos(a) * 0.5, vy = sin(a) * 0.5 - 0.2, life = 26 + rndi(0, 14), max = 40, r = 2 }
    end
  end
  shake = max(shake, sz * 2)
end
function ptext(s, x, y, c)
  tx[#tx + 1] = { s = s, x = x - textw(s) / 2, y = y, c = c or 9, life = 50 }
end
function fx_update()
  for i = #fx, 1, -1 do
    local p = fx[i]
    p.life = p.life - 1
    if p.vx then p.x = p.x + p.vx p.y = p.y + p.vy end
    if p.k == 1 then p.vx = p.vx * 0.96 p.vy = p.vy * 0.96 end
    if p.life <= 0 then table.remove(fx, i) end
  end
  for i = #tx, 1, -1 do
    local p = tx[i]
    p.y = p.y - 0.4 p.life = p.life - 1
    if p.life <= 0 then table.remove(tx, i) end
  end
end
function fx_draw()
  for _, p in ipairs(fx) do
    local f = p.life / p.max
    if p.k == 1 then
      px(p.x, p.y, f > 0.5 and p.c or 12)
      if f > 0.7 then px(p.x + 1, p.y, p.c) end
    elseif p.k == 2 then
      circ(p.x, p.y, p.r + (1 - f) * 5, f > 0.5 and 15 or 1)
    elseif p.k == 3 then
      local g = 1 - f
      local r = p.r * (g < 0.5 and g * 2 or f * 1.4 + 0.3)
      circf(p.x, p.y, r, g < 0.25 and 9 or (g < 0.5 and 10 or (g < 0.75 and 11 or 12)))
    elseif p.k == 4 then
      circ(p.x, p.y, p.r + (1 - f) * 18, f > 0.4 and 9 or 15)
    end
  end
end

---------------------------------------------------------------- player
function newplayer()
  P = { x = 64, y = 140, vx = 0, vy = 0, wpn = 1, shield = 0, inv = 120, cd = 0, dead = 0, enter = true }
end
function fire()
  local w = P.wpn
  local function sh(dx, vx) pb[#pb + 1] = { x = P.x + dx, y = P.y - 8, vx = vx, vy = -5, dmg = 1 } end
  if w == 1 then sh(0, 0)
  elseif w == 2 then sh(-3, 0) sh(3, 0)
  elseif w == 3 then sh(0, 0) sh(-4, -0.9) sh(4, 0.9)
  else sh(-2, 0) sh(2, 0) sh(-5, -0.8) sh(5, 0.8) sh(0, 0) end
  P.cd = w >= 4 and 5 or 6
  P.nsh = (P.nsh or 0) + 1
  if P.nsh % 2 == 0 then snd_lo(0) end
end
function useBomb()
  bombs = bombs - 1
  snd(6, 60)
  fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 30, max = 30, r = 8 }
  fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 24, max = 24, r = 2 }
  for i = #eb, 1, -1 do
    local b = eb[i]
    spark(b.x, b.y, 0, -1, 12, 8)
    score = score + 5
    table.remove(eb, i)
  end
  for _, e in ipairs(en) do if e.y > -8 then damage(e, e.boss and 14 or 14) end end
  P.inv = max(P.inv, 110)
  shake = 10 flash = 3
end
function hurt()
  if P.inv > 0 or P.dead > 0 then return end
  if P.shield > 0 then
    P.shield = 0 P.inv = 70
    snd(5, 20)
    fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 14, max = 14, r = 9 }
    shake = 4
    return
  end
  lives = lives - 1
  boom(P.x, P.y, 3)
  snd(5, 40)
  flash = 3 shake = 12
  P.dead = 70 P.wpn = max(1, P.wpn - 1) chain = 0
  for i = #eb, 1, -1 do
    if dist(eb[i].x, eb[i].y, P.x, P.y) < 40 then table.remove(eb, i) end
  end
end
function player_update()
  if P.dead > 0 then
    P.dead = P.dead - 1
    if P.dead == 0 then
      if lives < 0 then return end
      P.x = 64 P.y = 140 P.enter = true P.inv = 150 P.vx = 0
    end
    return
  end
  local dx = (btn(RIGHT) and 1 or 0) - (btn(LEFT) and 1 or 0)
  local dy = (btn(DOWN) and 1 or 0) - (btn(UP) and 1 or 0)
  if P.enter then dx = 0 dy = 0 P.y = P.y - 1.5 if P.y <= 104 then P.enter = false end end
  if dx ~= 0 and dy ~= 0 then dx = dx * 0.72 dy = dy * 0.72 end
  P.vx = P.vx + (dx * 1.7 - P.vx) * 0.3
  P.vy = P.vy + (dy * 1.7 - P.vy) * 0.3
  P.x = clamp(P.x + P.vx, 8, 120)
  if not P.enter then P.y = clamp(P.y + P.vy, 22, 118) end
  if P.inv > 0 then P.inv = P.inv - 1 end
  if P.cd > 0 then P.cd = P.cd - 1 end
  if btn(BTN_A) and P.cd == 0 and not P.enter then fire() end
  if btnp(BTN_B) and bombs > 0 and not P.enter then useBomb() end
  if T % 2 == 0 then
    spark(P.x - 2 + rnd(4), P.y + 8, rnd(0.6) - 0.3, 1.5 + rnd(1), 9, rndi(0, 1) == 0 and 11 or 10)
  end
end
function player_draw()
  if P.dead > 0 then return end
  if P.inv > 0 and (P.inv // 3) % 2 == 0 and P.shield == 0 then return end
  local flip = P.vx < -0.5
  local fr = math.abs(P.vx) > 0.5 and 2 or 0
  spr(6 + (T // 3) % 2, P.x - 4, P.y + 6)
  spr(fr, P.x - 8, P.y - 8, 2, 2, flip)
  if P.shield > 0 then
    if P.inv > 0 or T % 6 < 4 then circ(P.x, P.y, 11, 8) end
    if T % 12 < 6 then px(P.x + cos(T * 0.2) * 11, P.y + sin(T * 0.2) * 11, 9) end
  end
end

---------------------------------------------------------------- scoring
function addscore(n)
  score = score + n * mult()
  if score >= nextlife then
    nextlife = nextlife + 40000
    lives = min(lives + 1, 5)
    snd(13, 30)
    ptext("1UP", P.x, P.y - 14, 13)
  end
end
function mult() return min(5, 1 + chain // 6) end

---------------------------------------------------------------- bullets
function ebul(x, y, ang, spd, k)
  if #eb > 230 then return end
  local s = spd * (1 + (wave - 1) * 0.03)
  eb[#eb + 1] = { x = x, y = y, vx = cos(ang) * s, vy = sin(ang) * s, k = k or 0 }
end
function aim(x, y) return atan2(P.y - y, P.x - x) end
function pbullets_update()
  for i = #pb, 1, -1 do
    local b = pb[i]
    b.x = b.x + b.vx b.y = b.y + b.vy
    if b.y < -6 or b.dead or b.x < -6 or b.x > 134 then table.remove(pb, i) end
  end
  for i = #eb, 1, -1 do
    local b = eb[i]
    b.x = b.x + b.vx b.y = b.y + b.vy
    if b.y < -8 or b.y > 136 or b.x < -8 or b.x > 136 then table.remove(eb, i) end
  end
end
function bullets_draw()
  for _, b in ipairs(pb) do spr(8, b.x - 4, b.y - 4) end
  for _, b in ipairs(eb) do
    if b.k == 0 then spr(9, b.x - 4, b.y - 4) else spr(10 + (T // 5) % 2, b.x - 4, b.y - 4) end
  end
end

---------------------------------------------------------------- enemies
en = {} pb = {} eb = {} pu = {}
-- kind: 1 drone 2 gull 3 crystal 4 dart 5 cruiser 6 mine 10/11 boss
STAT = {
  [1] = { hp = 1, w = 8, h = 8, sc = 100 }, [2] = { hp = 2, w = 8, h = 8, sc = 150 },
  [3] = { hp = 8, w = 14, h = 14, sc = 400 }, [4] = { hp = 1, w = 8, h = 8, sc = 150 },
  [5] = { hp = 18, w = 14, h = 14, sc = 800 }, [6] = { hp = 4, w = 8, h = 8, sc = 250 },
  [10] = { hp = 200, w = 30, h = 20, sc = 10000 }, [11] = { hp = 280, w = 28, h = 22, sc = 20000 },
}
function spawn(k, x, y, o)
  local s = STAT[k]
  local e = { k = k, x = x, y = y, x0 = x, y0 = y, hp = s.hp, mhp = s.hp, w = s.w, h = s.h, age = 0, flash = 0, ph = 0, amp = 16, d = 1, stay = 220 }
  if o then for kk, v in pairs(o) do e[kk] = v end end
  e.boss = k >= 10
  e.fire = e.fire or (40 + rndi(0, 50))
  en[#en + 1] = e
  return e
end
function en_update(e)
  e.age = e.age + 1
  if e.flash > 0 then e.flash = e.flash - 1 end
  local k, a = e.k, e.age
  local rate = max(0.5, 1 - wave * 0.04)
  if k == 1 then
    e.y = e.y + 0.65 + wave * 0.02
    e.x = e.x0 + sin(a * 0.05 + e.ph) * e.amp
    if e.y > 6 and e.y < 90 and a % (flr(120 * rate) + e.fire % 30) == e.fire % 60 and wave > 1 then
      ebul(e.x, e.y + 4, aim(e.x, e.y), 1.1) snd_lo(11)
    end
    if e.y > 136 then e.gone = true end
  elseif k == 2 then
    e.x = e.x + e.d * 1.25
    e.y = e.y + cos(a * 0.045) * 1.4 + 0.25
    if a == 45 + e.fire % 20 and wave > 2 then ebul(e.x, e.y + 4, aim(e.x, e.y), 1.2) snd_lo(11) end
    if e.x < -12 or e.x > 140 or e.y > 136 then e.gone = true end
  elseif k == 3 then
    if a < 50 then e.y = e.y + 0.8
    elseif a < 50 + e.stay then
      e.x = e.x0 + sin(a * 0.03) * 8
      if (a - 50) % flr(70 * rate) == 20 then
        local b = aim(e.x, e.y)
        for i = -1, 1 do ebul(e.x, e.y + 6, b + i * 0.3, 1.2) end
        snd_lo(11)
      end
    else e.y = e.y + 0.9 end
    if e.y > 140 then e.gone = true end
  elseif k == 4 then
    if a < 40 then
      e.x = e.x0 + (a % 4 < 2 and 0.5 or -0.5)
    elseif a == 40 then
      local an = aim(e.x, e.y)
      e.vx = cos(an) * 1.6 e.vy = sin(an) * 1.6
      snd_lo(11)
    else
      e.vx = e.vx * 1.012 e.vy = e.vy * 1.012
      e.x = e.x + e.vx e.y = e.y + e.vy
    end
    if e.y > 136 or e.x < -12 or e.x > 140 then e.gone = true end
  elseif k == 5 then
    if e.y < 24 then e.y = e.y + 0.7
    else
      e.x = e.x0 + sin(a * 0.02) * 30
      if a % flr(110 * rate) == 0 then
        for i = 0, 9 do ebul(e.x, e.y + 4, i * 0.628 + a * 0.01, 0.9) end
        snd_lo(11)
      end
      if a % flr(50 * rate) == 25 then
        local b = aim(e.x, e.y)
        ebul(e.x - 5, e.y + 6, b, 1.4) ebul(e.x + 5, e.y + 6, b, 1.4) snd_lo(11)
      end
    end
    if a > 600 then e.y = e.y + 1 if e.y > 140 then e.gone = true end end
  elseif k == 6 then
    e.y = e.y + 0.5
    e.x = e.x0 + sin(a * 0.04 + e.ph) * 10
    if e.y > 140 then e.gone = true end
  elseif k == 10 then boss1_update(e)
  elseif k == 11 then boss2_update(e)
  end
end
function en_draw(e)
  local k, a = e.k, e.age
  if e.flash > 0 then for i = 1, 15 do pal(i, 9) end end
  if k == 1 then spr(32 + (a // 8) % 2, e.x - 4, e.y - 4)
  elseif k == 2 then spr(34 + (a // 6) % 2, e.x - 4, e.y - 4)
  elseif k == 3 then spr(48 + ((a // 10) % 2) * 2, e.x - 8, e.y - 8, 2, 2)
  elseif k == 4 then spr(36 + (a // 4) % 2, e.x - 4, e.y - 4)
  elseif k == 5 then spr(52 + ((a // 10) % 2) * 2, e.x - 8, e.y - 8, 2, 2)
  elseif k == 6 then spr(38 + (a // 10) % 2, e.x - 4, e.y - 4)
  elseif k == 10 then
    if e.phase == 3 then pal(7, 12) pal(8, 13) end
    spr(128, e.x - 16, e.y - 12, 4, 3)
  elseif k == 11 then
    if e.phase == 3 then pal(2, 12) end
    spr(132, e.x - 16, e.y - 12 + sin(a * 0.1) * 1, 4, 3)
  end
  pal()
end
function damage(e, n)
  if e.dead or e.invuln then return end
  e.hp = e.hp - n
  e.flash = 2
  if e.hp <= 0 then kill(e) else
    if e.boss then snd_lo(1) else snd_lo(1) end
  end
end
function kill(e)
  e.dead = true
  chain = chain + 1 chaint = 150
  addscore(STAT[e.k].sc)
  if e.boss then return end
  local sz = (e.k == 3 or e.k == 5) and 2 or 1
  boom(e.x, e.y, sz)
  snd(sz == 2 and 3 or 2, sz == 2 and 20 or 8)
  if e.k == 6 then
    for i = 0, 5 do ebul(e.x, e.y, i * 1.047, 1.0) end
  end
  local carrier = e.k == 3 or e.k == 5
  if carrier and chance(0.7) or chance(0.04) then dropit(e.x, e.y) end
end
function dropit(x, y)
  local r = rnd()
  local kk
  if r < (P.wpn < 4 and 0.55 or 0.12) then kk = 1
  elseif r < 0.75 then kk = 2
  elseif r < 0.95 then kk = 3
  else kk = 4 end
  if kk == 4 and lives >= 4 then kk = 3 end
  pu[#pu + 1] = { x = x, y = y, k = kk, age = 0, vx = rnd(0.8) - 0.4 }
end
function enemies_update()
  for i = #en, 1, -1 do
    local e = en[i]
    if not e.dead and not e.gone then en_update(e) end
    if e.dead or e.gone then table.remove(en, i) end
  end
end

---------------------------------------------------------------- pickups
function pickups_update()
  for i = #pu, 1, -1 do
    local p = pu[i]
    p.age = p.age + 1
    p.y = p.y + 0.55 p.x = p.x + p.vx
    if p.x < 6 or p.x > 122 then p.vx = -p.vx end
    local got = P.dead == 0 and abs(p.x - P.x) < 10 and abs(p.y - P.y) < 10
    if got then
      if p.k == 1 then
        if P.wpn < 4 then P.wpn = P.wpn + 1 ptext("POWER UP", P.x, P.y - 14, 5) else addscore(1000) ptext("1000", P.x, P.y - 14, 5) end
        snd(4, 25)
      elseif p.k == 2 then
        P.shield = 1 ptext("SHIELD", P.x, P.y - 14, 7) snd(12, 25)
      elseif p.k == 3 then
        bombs = min(bombs + 1, 5) ptext("BOMB", P.x, P.y - 14, 10) snd(4, 25)
      else
        lives = min(lives + 1, 5) ptext("1UP", P.x, P.y - 14, 13) snd(13, 30)
      end
      score = score + 200
      for j = 1, 8 do local a = rnd(6.28) spark(p.x, p.y, cos(a) * 1.5, sin(a) * 1.5, 14, 9) end
      table.remove(pu, i)
    elseif p.y > 136 then table.remove(pu, i) end
  end
end
function pickups_draw()
  for _, p in ipairs(pu) do
    local bob = sin(p.age * 0.12) * 1.5
    if p.age % 24 < 3 then pal(1, 9) end
    spr(11 + p.k, p.x - 4, p.y - 4 + bob)
    pal()
  end
end

---------------------------------------------------------------- collisions
function collisions()
  for _, b in ipairs(pb) do
    if not b.dead then
      for _, e in ipairs(en) do
        if not e.dead and e.y > -6 and abs(b.x - e.x) < e.w / 2 + 2 and abs(b.y - e.y) < e.h / 2 + 3 then
          b.dead = true
          damage(e, b.dmg)
          spark(b.x, b.y, rnd(2) - 1, rnd(1) - 2, 8, 8)
          break
        end
      end
    end
  end
  if P.dead == 0 and not P.enter then
    for i = #eb, 1, -1 do
      local b = eb[i]
      if abs(b.x - P.x) < 3 and abs(b.y - P.y) < 3 and (P.inv == 0) then
        table.remove(eb, i) hurt()
        if P.dead > 0 then break end
      end
    end
    for _, e in ipairs(en) do
      if not e.dead and abs(e.x - P.x) < e.w / 2 + 2 and abs(e.y - P.y) < e.h / 2 + 2 and P.inv == 0 then
        if not e.boss then damage(e, 6) end
        hurt()
        break
      end
    end
  end
end

---------------------------------------------------------------- bosses
function boss_common(e)
  local a = e.age
  if a < 90 then e.y = lerp(-20, 30, (a / 90) ^ 0.5) e.invuln = true return false end
  e.invuln = false
  local f = e.hp / e.mhp
  local ph = f > 0.66 and 1 or (f > 0.33 and 2 or 3)
  if ph ~= e.phase then
    e.phase = ph
    if ph > 1 then
      snd(3, 20) boom(e.x, e.y, 3) flash = 2
      for i = #eb, 1, -1 do spark(eb[i].x, eb[i].y, 0, 0, 8, 8) table.remove(eb, i) end
      ptext("PHASE " .. ph, 64, 60, 12)
    end
  end
  return true
end
function boss1_update(e)
  if not boss_common(e) then return end
  local a, ph = e.age, e.phase
  e.x = 64 + sin(a * (0.014 + ph * 0.004)) * 34
  e.y = 30 + sin(a * 0.03) * 4
  local t = a - 90
  if ph == 1 then
    if t % 60 == 0 then
      local b = aim(e.x, e.y)
      for i = -2, 2 do ebul(e.x, e.y + 8, b + i * 0.22, 1.3) end
      snd_lo(11)
    end
    if t % 100 > 60 and t % 6 == 0 then
      ebul(e.x - 12, e.y + 10, 1.5708, 1.4) ebul(e.x + 12, e.y + 10, 1.5708, 1.4)
    end
  elseif ph == 2 then
    if t % 70 == 0 then
      for i = 0, 13 do ebul(e.x, e.y + 6, i * 0.449 + t * 0.02, 1.0) end
      snd_lo(11)
    end
    if t % 45 == 20 then
      local b = aim(e.x, e.y)
      for i = -1, 1 do ebul(e.x, e.y + 8, b + i * 0.18, 1.7) end
    end
  else
    if t % 5 == 0 then
      ebul(e.x, e.y + 6, t * 0.31, 1.1) ebul(e.x, e.y + 6, t * 0.31 + 3.14, 1.1)
    end
    if t % 80 == 0 then
      local b = aim(e.x, e.y)
      for i = -3, 3 do ebul(e.x, e.y + 8, b + i * 0.2, 1.5, 1) end
      snd_lo(11)
    end
  end
end
function boss2_update(e)
  if not boss_common(e) then return end
  local a, ph = e.age, e.phase
  e.x = 64 + sin(a * 0.017) * 30
  e.y = 30 + sin(a * 0.04) * 6
  local t = a - 90
  if ph == 1 then
    if t % 55 == 0 then
      local gap = flr(1 + (t / 55) % 7)
      for i = 0, 8 do if abs(i - gap) > 1 then ebul(8 + i * 14, 6, 1.5708, 1.0) end end
      snd_lo(11)
    end
    if t % 40 == 15 then ebul(e.x, e.y + 8, aim(e.x, e.y), 1.5, 1) end
  elseif ph == 2 then
    if t % 4 == 0 then
      for i = 0, 3 do ebul(e.x, e.y + 4, t * 0.07 + i * 1.5708, 1.0) end
    end
    if t % 90 == 40 then snd_lo(11) local b = aim(e.x, e.y) for i = -2, 2 do ebul(e.x, e.y + 8, b + i * 0.25, 1.4, 1) end end
  else
    if t % 3 == 0 then
      ebul(e.x, e.y + 4, t * 0.09, 1.1) ebul(e.x, e.y + 4, -t * 0.09 + 3.14, 1.1)
    end
    if t % 70 == 0 then
      local gap = flr(1 + (t / 70) % 7)
      for i = 0, 8 do if abs(i - gap) > 1 then ebul(8 + i * 14, 6, 1.5708, 1.2) end end
      snd_lo(11)
    end
    if t % 100 == 50 then for i = 0, 15 do ebul(e.x, e.y + 4, i * 0.3927, 1.2, 1) end end
  end
end
function bossbar()
  local e = bossref
  if not e or e.dead then return end
  local w = 100 * max(0, e.hp) / e.mhp
  rectf(13, 10, 102, 4, 1)
  rectf(14, 11, w, 2, e.phase == 3 and 12 or 11)
  rect(13, 10, 102, 4, 15)
end

---------------------------------------------------------------- waves
sched = {}
wt = 0
function S(f, k, x, y, o) sched[#sched + 1] = { f = f, k = k, x = x, y = y, o = o } end
function lineof(n, k, f0, gap, x0, dx, y, o)
  for i = 0, n - 1 do S(f0 + i * gap, k, x0 + i * dx, y, o) end
end
WAVES = {}
WAVES[1] = function()
  for i = 0, 4 do S(i * 16, 1, 20 + i * 22, -8, { ph = i * 0.3, x0 = 20 + i * 22 }) end
  for i = 0, 4 do S(220 + i * 16, 1, 108 - i * 22, -8, { ph = 3 + i * 0.3, x0 = 108 - i * 22 }) end
  for i = 0, 5 do S(480 + i * 18, 1, 64 + (i % 2 == 0 and -1 or 1) * (6 + i * 7), -8, { x0 = 64 + (i % 2 == 0 and -1 or 1) * (6 + i * 7), amp = 6 }) end
end
WAVES[2] = function()
  lineof(4, 2, 0, 22, 4, 0, 20, { d = 1 })
  lineof(4, 2, 150, 22, 124, 0, 36, { d = -1 })
  lineof(6, 1, 330, 16, 16, 18, -8, { amp = 10 })
  lineof(4, 2, 520, 20, 4, 0, 26, { d = 1 })
  lineof(4, 2, 540, 20, 124, 0, 50, { d = -1 })
end
WAVES[3] = function()
  S(0, 3, 40, -10, { x0 = 40 }) S(120, 3, 88, -10, { x0 = 88 })
  lineof(5, 1, 200, 14, 14, 24, -8, { amp = 8 })
  lineof(4, 4, 400, 20, 20, 28, 14)
  lineof(6, 2, 520, 18, 4, 0, 24, { d = 1 })
end
WAVES[4] = function()
  S(0, 6, 30, -8, { x0 = 30 }) S(40, 6, 64, -8, { x0 = 64, ph = 2 }) S(80, 6, 98, -8, { x0 = 98, ph = 4 })
  lineof(4, 2, 140, 20, 124, 0, 30, { d = -1 })
  S(260, 3, 64, -10, { x0 = 64 })
  lineof(5, 4, 380, 14, 18, 22, 12)
  lineof(5, 1, 480, 14, 108, -22, -8, { amp = 12 })
  S(600, 3, 30, -10, { x0 = 30 }) S(620, 3, 98, -10, { x0 = 98 })
end
WAVES[6] = function()
  lineof(6, 4, 0, 12, 14, 20, 12)
  S(120, 5, 64, -14, { x0 = 64 })
  lineof(6, 2, 260, 16, 4, 0, 30, { d = 1 })
  lineof(6, 4, 420, 12, 114, -20, 12)
  lineof(5, 1, 520, 14, 16, 24, -8, { amp = 10 })
end
WAVES[7] = function()
  for i = 0, 3 do S(i * 50, 6, 20 + i * 30, -8, { x0 = 20 + i * 30, ph = i }) end
  S(120, 5, 40, -14, { x0 = 64 })
  lineof(6, 2, 240, 16, 124, 0, 24, { d = -1 })
  lineof(6, 2, 340, 16, 4, 0, 44, { d = 1 })
  lineof(4, 4, 480, 16, 20, 30, 14)
  S(560, 3, 30, -10, { x0 = 30 }) S(560, 3, 98, -10, { x0 = 98 })
end
WAVES[8] = function()
  S(0, 5, 34, -14, { x0 = 40 }) S(60, 5, 94, -14, { x0 = 90 })
  lineof(6, 4, 220, 10, 14, 20, 12)
  lineof(7, 1, 340, 14, 12, 17, -8, { amp = 8 })
  lineof(6, 4, 480, 10, 114, -20, 12)
  lineof(5, 2, 520, 16, 4, 0, 34, { d = 1 })
end
WAVES[9] = function()
  for i = 0, 2 do S(i * 120, 3, 26 + i * 38, -10, { x0 = 26 + i * 38 }) end
  lineof(6, 2, 60, 16, 4, 0, 24, { d = 1 }) lineof(6, 2, 220, 16, 124, 0, 40, { d = -1 })
  for i = 0, 3 do S(300 + i * 40, 6, 20 + i * 30, -8, { x0 = 20 + i * 30, ph = i }) end
  lineof(8, 4, 420, 10, 10, 15, 12)
  S(520, 5, 64, -14, { x0 = 64 })
  lineof(8, 1, 560, 12, 12, 14, -8, { amp = 6 })
end
function startwave()
  sched = {} wt = 0
  if wave % 5 == 0 then ph = "warn" bt = 150 snd(8, 100) music(-1) mus = "none" return end
  WAVES[wave]()
  table.sort(sched, function(a, b) return a.f < b.f end)
  ph = "fight"
end

---------------------------------------------------------------- game flow
function newgame()
  score = 0 lives = 3 bombs = 2 wave = 1 stage = 1
  nextlife = 30000 chain = 0 chaint = 0 shake = 0 flash = 0
  en = {} pb = {} eb = {} pu = {} fx = {} tx = {}
  sched = {} wt = 0
  newplayer()
  ph = "banner" bt = 110
  bigprep("WAVE 1")
  bossref = nil
  newhi = false
  paused = false
  mus = "main"
  music(10, 300)
end
function nextwave()
  wave = wave + 1
  if wave == 6 then stage = 2 flash = 3 mus = "main" music(6, 200) end
  bigprep("WAVE " .. wave)
  ph = "banner" bt = 110
  if stage == 1 and mus ~= "main" then mus = "main" music(10, 200) end
end
function gameover()
  state = "over"
  music(-1) snd(9, 100)
  newhi = score > hi
  if newhi then hi = score dset(0, hi) end
  ovt = 0
end
function winner()
  state = "win" ovt = 0
  music(-1) snd(10, 120)
  score = score + lives * 5000 + bombs * 1000
  newhi = score > hi
  if newhi then hi = score dset(0, hi) end
end
function play_update()
  if btnp(START) then paused = not paused end
  if paused then return end
  bg_update(ph == "warn" and 3 or 1)
  if chaint > 0 then chaint = chaint - 1 if chaint == 0 then chain = 0 end end
  player_update()
  pbullets_update()
  enemies_update()
  pickups_update()
  fx_update()
  collisions()
  if shake > 0 then shake = shake * 0.88 if shake < 0.3 then shake = 0 end end
  if flash > 0 then flash = flash - 1 end
  -- music guard
  if mus == "main" then if stage == 1 then musguard(10, 13) else musguard(6, 9) end
  elseif mus == "boss" then musguard(2, 5) end
  if lives < 0 and P.dead == 0 then gameover() return end
  if ph == "banner" then
    bt = bt - 1
    if bt <= 0 then startwave() end
  elseif ph == "fight" then
    wt = wt + 1
    while #sched > 0 and sched[1].f <= wt do
      local s = table.remove(sched, 1)
      spawn(s.k, s.x, s.y, s.o)
    end
    if #sched == 0 and #en == 0 then
      ph = "clear" bt = 100 snd(14, 40)
      addscore(500) ptext("WAVE CLEAR", 64, 56, 10)
    end
  elseif ph == "clear" then
    bt = bt - 1
    if bt <= 0 then nextwave() end
  elseif ph == "warn" then
    bt = bt - 1
    if bt == 120 then mus = "boss" music(2) end
    if bt <= 0 then
      bossref = spawn(wave == 5 and 10 or 11, 64, -20, { x0 = 64 })
      ph = "boss"
    end
  elseif ph == "boss" then
    if bossref.dead then
      ph = "bossdie" bt = 130
      mus = "none" music(-1)
      snd(15, 130)
      for i = #eb, 1, -1 do spark(eb[i].x, eb[i].y, 0, -1, 10, 8) table.remove(eb, i) end
    end
  elseif ph == "bossdie" then
    bt = bt - 1
    local e = bossref
    if bt % 6 == 0 then boom(e.x + rndi(-14, 14), e.y + rndi(-10, 10), 2) end
    shake = max(shake, 4)
    if bt == 0 then
      boom(e.x, e.y, 3) flash = 4 shake = 14
      for i = 1, 24 do local a = rnd(6.28) spark(e.x, e.y, cos(a) * 3, sin(a) * 3, 30, 9) end
      pu[#pu + 1] = { x = e.x - 10, y = e.y, k = 4, age = 0, vx = 0.3 }
      pu[#pu + 1] = { x = e.x + 10, y = e.y, k = 3, age = 0, vx = -0.3 }
      bossref = nil
      if wave == 10 then winner() else
        ph = "clear" bt = 160 ptext("STAGE CLEAR", 64, 56, 10)
      end
    end
  end
end

---------------------------------------------------------------- drawing
function hud()
  shtext(pad(score, 7), 2, 2, 9)
  local h = "HI " .. pad(hi, 7)
  shtext(h, 126 - textw(h), 2, 15)
  if chain >= 6 then shtext("X" .. mult(), 54, 2, 10) end
  for i = 1, max(0, lives) do spr(20, 2 + (i - 1) * 8, 119) end
  for i = 1, bombs do spr(21, 126 - i * 8, 119) end
  if P then
    for i = 1, 4 do
      rectf(58 + i * 5, 123, 4, 2, i <= P.wpn and 5 or 1)
    end
  end
end
function banner_draw()
  if ph == "banner" and bt > 20 then
    local s = "WAVE " .. wave
    local w = bigw(s, 2)
    local y = 46
    if bt > 90 then y = 46 - (bt - 90) * 2 end
    big(s, 64 - w // 2, y, { 9, 9, 8, 8, 7 }, 2, 1)
  end
  if ph == "warn" then
    if T % 20 < 12 then
      rectf(0, 44, 128, 26, 1)
      for x = -(T % 16), 128, 16 do line(x, 44, x + 8, 44, 12) line(x, 69, x + 8, 69, 12) end
      ctext("WARNING", 49, 12, 0)
      ctext(wave == 5 and "THE GLACIER MAW" or "THE AURORA MOTH", 59, 9, 0)
    end
  end
end
function play_draw()
  local ox = P.x - 64
  bg_draw(ox)
  local sx, sy = 0, 0
  if shake > 0 then sx = rnd(shake * 2) - shake sy = rnd(shake * 2) - shake end
  camera(sx, sy)
  pickups_draw()
  for _, e in ipairs(en) do en_draw(e) end
  player_draw()
  bullets_draw()
  fx_draw()
  for _, t in ipairs(tx) do shtext(t.s, t.x, t.y, t.c) end
  camera()
  if flash > 0 then
    for y = 0, 127, 2 do line(0, y, 127, y, 9) end
  end
  hud()
  bossbar()
  banner_draw()
  if paused then
    rectf(30, 50, 68, 24, 1) rect(30, 50, 68, 24, 8)
    ctext("PAUSED", 55, 9) ctext("START TO RESUME", 63, 15)
  end
end

---------------------------------------------------------------- title / over / win
function title_update()
  bg_update(1)
  tp = (tp or 0) + 1
  if tp == 1 then music(0) end
  musguard(0, 1)
  if btnp(BTN_A) or btnp(START) then
    snd(7, 30)
    state = "play" newgame()
  end
end
function title_draw()
  bg_draw(sin(T * 0.01) * 30)
  local cols1 = { 9, 9, 8, 8, 7 }
  local cols2 = { 8, 7, 7, 6, 6 }
  local bob = sin(T * 0.04) * 2
  big("AURORA", 64 - bigw("AURORA", 4) // 2, 14 + bob, cols1, 4, 0)
  big("RAID", 64 - bigw("RAID", 4) // 2, 38 + bob, cols2, 4, 0)
  local y = 82 + sin(T * 0.05) * 4
  spr(6 + (T // 3) % 2, 60, y + 14)
  spr(0, 56, y, 2, 2)
  if T % 60 < 40 then ctext("PRESS A OR START", 100, 10) end
  ctext("ARROWS MOVE  A FIRE  B BOMB", 111, 15)
  ctext("HI " .. pad(hi, 7), 120, 8)
end
function over_update()
  bg_update(0.5)
  ovt = ovt + 1
  fx_update()
  if ovt == 140 then music(0) end
  if ovt > 140 then musguard(0, 1) end
  if ovt > 50 and (btnp(BTN_A) or btnp(START)) then state = "title" tp = 0 snd(7, 20) end
end
function over_draw()
  bg_draw(0)
  big("GAME OVER", 64 - bigw("GAME OVER", 2) // 2, 30, { 12, 12, 13, 12, 11 }, 2, 1)
  ctext("SCORE " .. pad(score, 7), 56, 9)
  ctext("WAVE " .. wave, 66, 15)
  if newhi then if T % 30 < 20 then ctext("NEW HIGH SCORE!", 78, 10) end
  else ctext("BEST " .. pad(hi, 7), 78, 8) end
  if ovt > 50 and T % 60 < 40 then ctext("PRESS A OR START", 100, 7) end
end
function win_update()
  bg_update(1.5)
  ovt = ovt + 1
  if ovt == 150 then music(0) end
  if ovt > 150 then musguard(0, 1) end
  if ovt % 8 == 0 and ovt < 400 then
    local x, y = rnd(128), 20 + rnd(60)
    for i = 1, 14 do local a = rnd(6.28) spark(x, y, cos(a) * 1.4, sin(a) * 1.4, 28, ({ 9, 10, 8, 13, 5 })[rndi(1, 5)]) end
    sfx(2, 2)
  end
  fx_update()
  if ovt > 60 and (btnp(BTN_A) or btnp(START)) then state = "title" tp = 0 snd(7, 20) end
end
function win_draw()
  bg_draw(0)
  fx_draw()
  big("VICTORY", 64 - bigw("VICTORY", 3) // 2, 24, { 9, 10, 10, 11, 11 }, 3, 1)
  ctext("THE AURORA IS SAFE", 52, 8)
  ctext("SCORE " .. pad(score, 7), 66, 9)
  ctext("BONUS LIVES AND BOMBS", 76, 7)
  if newhi and T % 30 < 20 then ctext("NEW HIGH SCORE!", 88, 10) end
  if ovt > 60 and T % 60 < 40 then ctext("PRESS A OR START", 106, 7) end
end

---------------------------------------------------------------- main
function init()
  hi = dget(0)
  bg_init()
  for _, s in ipairs({ "AURORA", "RAID", "GAME OVER", "VICTORY" }) do bigprep(s) end
  for i = 1, 10 do bigprep("WAVE " .. i) end
  P = { x = 64, y = 100, vx = 0, vy = 0, wpn = 1, shield = 0, inv = 0, cd = 0, dead = 0 }
  tp = 0
end
function update()
  T = T + 1
  if state == "title" then title_update()
  elseif state == "play" then play_update()
  elseif state == "over" then over_update()
  elseif state == "win" then win_update() end
end
function draw()
  if state == "title" then title_draw()
  elseif state == "play" then play_draw()
  elseif state == "over" then over_draw()
  elseif state == "win" then win_draw() end
end

`);let t=(e,t)=>{let n=Array.from({length:t},()=>Array(e).fill(`.`)),r={g:n,set(i,a,o){return i=Math.round(i),a=Math.round(a),i>=0&&a>=0&&i<e&&a<t&&(n[a][i]=o),r},get(r,i){return r>=0&&i>=0&&r<e&&i<t?n[i][r]:`.`},ell(i,a,o,s,c){for(let r=0;r<t;r++)for(let t=0;t<e;t++){let e=(t+.5-i)/o,l=(r+.5-a)/s;e*e+l*l<=1&&(n[r][t]=c)}return r},rect(e,t,n,i,a){for(let o=t;o<t+i;o++)for(let t=e;t<e+n;t++)r.set(t,o,a);return r},both(t){return t((t,n,i)=>{r.set(t,n,i),r.set(e-1-t,n,i)},!1),r},mirrorEll(t,n,i,a,o){return r.ell(t,n,i,a,o),r.ell(e-t,n,i,a,o),r},mirrorRect(t,n,i,a,o){return r.rect(t,n,i,a,o),r.rect(e-t-i,n,i,a,o),r},outline(i=`1`){let a=[];for(let o=0;o<t;o++)for(let t=0;t<e;t++)n[o][t]===`.`&&(r.get(t-1,o)!==`.`&&r.get(t-1,o)!==i||r.get(t+1,o)!==`.`&&r.get(t+1,o)!==i||r.get(t,o-1)!==`.`&&r.get(t,o-1)!==i||r.get(t,o+1)!==`.`&&r.get(t,o+1)!==i)&&a.push([t,o]);return a.forEach(([e,t])=>n[t][e]=i),r},rows(){return n.map(e=>e.join(``))}};return r};e.sprite(0,ty([`.......1`,`......18`,`......18`,`.....187`,`.....187`,`....1877`,`1...1877`,`c1..187a`,`c61.1811`,`c761.119`,`c7761.19`,`cc7761.1`,`1cc7761.`,`.1cc6661`,`..1cc111`,`...1111.`])),e.sprite(2,ty([`........`,`.......1`,`......18`,`.....187`,`.....187`,`....1877`,`....1877`,`1...187a`,`61..1811`,`761.1119`,`7761.119`,`c7761.19`,`cc7761.1`,`1cc6661.`,`.1cc1111`,`..1111..`])),e.sprite(6,[`........`,`..1bb1..`,`..1ba1..`,`...1b1..`,`...11...`,`........`,`........`,`........`]),e.sprite(7,[`........`,`..1aa1..`,`..1bb1..`,`...bb...`,`...1b...`,`....1...`,`........`,`........`]),e.sprite(8,[`........`,`...11...`,`..1991..`,`..1881..`,`..1881..`,`...11...`,`........`,`........`]),e.sprite(9,[`........`,`........`,`...11...`,`..1bb1..`,`..1bb1..`,`...11...`,`........`,`........`]),e.sprite(10,[`..1111..`,`.1cbbc1.`,`1cbb9bc1`,`1cb99bc1`,`1cbbbbc1`,`.1cbbc1.`,`..1111..`,`........`]),e.sprite(11,[`..1111..`,`.1ddddc1`,`1dd99ddc`,`1d999ddc`,`1dddddcc`,`.1ddcc1.`,`..1111..`,`........`]);let n=(e,t)=>{let n=[`..1111..`,`.1xxxx1.`,`1xxxxxx1`,`1xxxxxx1`,`1xxxxxx1`,`1xxxxxx1`,`.1xxxx1.`,`..1111..`].map(t=>t.replace(/x/g,e));return t.forEach((e,t)=>{let r=[...n[2+t]];[...e].forEach((e,t)=>{e===`#`&&(r[3+t-1]=`1`)}),n[2+t]=r.join(``)}),n};e.sprite(12,n(`5`,[`#.#`,`#.#`,`###`,`###`,`#.#`])),e.sprite(13,n(`7`,[`###`,`#..`,`###`,`..#`,`###`])),e.sprite(14,n(`a`,[`##.`,`#.#`,`##.`,`#.#`,`##.`])),e.sprite(15,n(`d`,[`#.#`,`###`,`###`,`.#.`,`...`])),e.sprite(20,[`.cc..cc.`,`cdcccccc`,`cccccccc`,`cccccccc`,`.cccccc.`,`..cccc..`,`...cc...`,`........`]),e.sprite(21,[`....ba..`,`...1....`,`..1ff1..`,`.1f9ff1.`,`.1ffff1.`,`.1ffff1.`,`..1111..`,`........`]),e.sprite(32,[`........`,`..1111..`,`.178871.`,`17899871`,`1c1cc1c1`,`.111111.`,`..c..c..`,`........`]),e.sprite(33,[`........`,`..1111..`,`.178871.`,`17899871`,`1c1cc1c1`,`.111111.`,`.c....c.`,`........`]),e.sprite(34,ty([`1...`,`1d..`,`.1d1`,`.1d9`,`..19`,`...1`,`....`,`....`])),e.sprite(35,ty([`....`,`....`,`..11`,`.1d9`,`1d89`,`1d81`,`.111`,`....`])),e.sprite(36,[`.1....1.`,`1a1..1a1`,`1a1551a1`,`.155551.`,`..1551..`,`..1cc1..`,`...11...`,`........`]),e.sprite(37,[`.1....1.`,`1a1..1a1`,`1a1551a1`,`.155551.`,`..1551..`,`..1bb1..`,`...bb...`,`...1....`]),e.sprite(38,[`...11...`,`.1.ff.1.`,`..ffff..`,`1ffc9ff1`,`1ffffff1`,`..ffff..`,`.1.ff.1.`,`...11...`]),e.sprite(39,[`...11...`,`.1.ff.1.`,`..ffff..`,`1ff9cff1`,`1ffffff1`,`..ffff..`,`.1.ff.1.`,`...11...`]);let r=(e,t)=>{let n=[`.......1`,`......18`,`.....189`,`....1897`,`...18977`,`..189777`,`.18977`+e+t,`189777`+t+e];return ty([...n,...n.slice().reverse()])};e.sprite(48,r(`b`,`c`)),e.sprite(50,r(`a`,`b`));let i=e=>ty([`......11`,`.....1d2`,`1...1d22`,`21.1d222`,`221d2222`,`2f12cc22`,`ff1222`+e+`b`,`f1122cc`+e,`1.1d2222`,`..12ff22`,`..1f1222`,`..1c11d2`,`..1cc1.1`,`..1bb1..`,`...11...`,`........`]);e.sprite(52,i(`c`)),e.sprite(54,i(`a`)),e.sprite(128,(e=>{let n=t(32,24);n.mirrorRect(1,12,5,10,`f`).mirrorRect(2,13,2,8,`9`),n.mirrorRect(2,20,3,3,`b`),n.ell(16,11,15,10,`6`).ell(16,10,14,8,`7`).ell(15,8,11,5,`8`).ell(13,6,6,2,`9`),n.ell(16,15,9,6,`1`).ell(16,15,8,5,`f`).ell(16,15,6,4,`1`).ell(16,15,5,3,e).ell(15,14,2,1,`9`);for(let e of[6,9,23,26])n.rect(e,4,1,3,`9`);return n.mirrorRect(7,19,2,3,`8`),n.outline().rows()})(`c`)),e.sprite(132,(()=>{let e=t(32,24);return e.mirrorEll(8,8,8,7,`2`).mirrorEll(8,8,6,5,`d`).mirrorEll(10,17,6,5,`2`).mirrorEll(10,17,4,3,`d`),e.mirrorEll(7,7,2,2,`5`).mirrorEll(11,10,1.5,1.5,`4`).mirrorEll(9,16,2,1.5,`5`).mirrorEll(5,11,1.5,1.5,`8`),e.ell(16,12,3.5,10,`2`).ell(16,12,2.5,9,`d`).ell(16,6,4,4,`2`).ell(16,6,3,3,`d`),e.rect(14,5,1,2,`c`).rect(17,5,1,2,`c`).rect(15,11,2,7,`2`).rect(15,20,2,2,`b`),e.rect(12,0,1,2,`2`).rect(19,0,1,2,`2`).set(11,0,`a`).set(20,0,`a`),e.outline().rows()})());let a=(t,n)=>e.sfx(t,n);a(0,{speed:1,notes:[`A-5,4,3`,`F-5,4,3`,`D-5,4,2`,`A-4,4,2`,`F-4,4,1`]}),a(1,{speed:1,notes:[`C-5,6,4`,`G-4,6,3`,`C-4,6,2`]}),a(2,{speed:3,notes:[`G-3,6,7`,`E-3,6,7`,`C-3,6,6`,`A-2,6,5`,`F-2,6,5`,`D-2,6,4`,`C-2,6,3`,`C-2,6,2`,`C-2,6,1`]}),a(3,{speed:4,notes:[`C-4,6,7`,`A-3,6,7`,`F-3,6,7`,`D-3,6,7`,`C-3,6,6`,`A-2,6,6`,`F-2,6,6`,`D-2,6,5`,`C-2,6,5`,`C-2,6,4`,`C-2,6,4`,`C-2,6,3`,`C-2,6,2`,`C-2,6,2`,`C-2,6,1`]}),a(4,{speed:3,wave:3,vol:4,notes:[`C-4`,`E-4`,`G-4`,`C-5`,`E-5`,`G-5`,`C-6,3,4,5`]}),a(5,{speed:3,notes:[`C-4,6,7`,`G-3,2,7,3`,`E-3,6,7`,`C-3,2,6,3`,`A-2,6,6`,`F-2,2,5,3`,`D-2,6,4`,`C-2,6,3`,`C-2,6,2`,`C-2,6,1`]});let o=[];for(let e=0;e<14;e++)o.push([e*2,2,6,1]);for(let e=0;e<16;e++)o.push([20-e,6,7-Math.floor(e/3),0]);a(6,{speed:4,notes:o}),a(7,{speed:3,wave:3,vol:4,notes:[`C-4`,`G-4`,`C-5`,`E-5`,`G-5,3,5,5`]}),a(8,{speed:8,wave:3,vol:5,notes:[`A-3`,`--`,`A-3`,`--`,`E-3`,`--`,`E-3`,`--`,`A-3`,`--`,`A-3`,`--`,`E-3`,`--`,`E-3`,`--`]}),a(9,{speed:10,wave:1,vol:6,notes:[`G-3`,`G-3`,`E-3`,`E-3`,`C-3`,`C-3`,`G-2,1,6,5`,`G-2,1,5,5`,`C-2,1,4,5`]}),a(10,{speed:5,wave:7,vol:5,notes:[`C-4`,`E-4`,`G-4`,`C-5`,`--`,`G-4`,`C-5`,`E-5`,`G-5`,`--`,`E-5`,`G-5`,`C-6,7,5,5`]}),a(11,{speed:1,notes:[`E-5,5,3`,`C-5,5,2`,`A-4,5,2`,`F-4,5,1`]}),a(12,{speed:2,wave:0,vol:5,notes:[`C-4`,`G-4,0,5,1`,`C-5,0,5,1`,`G-5,0,5,1`,`C-6,0,4,5`]}),a(13,{speed:3,wave:3,vol:4,notes:[`C-5`,`E-5`,`G-5`,`C-6`,`--`,`G-5`,`C-6`,`E-6`,`G-6,3,4,5`]}),a(14,{speed:4,wave:3,vol:4,notes:[`G-4`,`B-4`,`D-5`,`G-5`,`--`,`D-5`,`G-5,3,4,5`]});let s=[];for(let e=0;e<32;e++)s.push(e%2?[`C-2`,0,7,0]:[[`C-3`,`G-2`,`E-3`,`C-2`][(e>>1)%4].length?12-(e>>2):0,6,7-Math.floor(e/5),0]);a(15,{speed:5,notes:s}),e.instrument(0,{name:`bass`,wave:2,vol:14,a:0,d:4,s:6,r:3}),e.instrument(1,{name:`arp`,wave:4,vol:9,a:0,d:3,s:2,r:2}),e.instrument(2,{name:`lead`,wave:4,vol:11,a:0,d:5,s:8,r:4,vib:3}),e.instrument(3,{name:`kick`,wave:6,vol:15,a:0,d:6,s:0,r:2}),e.instrument(4,{name:`snare`,wave:6,vol:13,a:0,d:7,s:0,r:3}),e.instrument(5,{name:`hat`,wave:6,vol:9,a:0,d:3,s:0,r:1}),e.instrument(6,{name:`pad`,wave:1,vol:12,a:8,d:8,s:11,r:9}),e.instrument(7,{name:`bell`,wave:0,vol:12,a:0,d:8,s:0,r:6}),e.instrument(8,{name:`bossbass`,wave:2,vol:15,a:0,d:3,s:7,r:2}),e.instrument(9,{name:`stab`,wave:5,vol:11,a:0,d:5,s:5,r:4,vib:2});let c=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`],l=e=>c[(e%12+12)%12]+(Math.floor(e/12)+2),u=(e,t)=>({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[e[0]]+(e[1]===`#`?1:e[1]===`b`?-1:0)+(t-2)*12,d=()=>Array(32).fill(`...`),f={m:[0,3,7,12],M:[0,4,7,12]},p=e=>{let t=Array(16).fill(`...`),n=`C-2 3 F`,r=`C-4 4 D`,i=e=>`C-6 5 `+e;return e===`main`?[[0,n],[2,i(`8`)],[4,r],[6,i(`8`)],[8,n],[10,n],[12,r],[14,i(`8`)],[15,i(`4`)]].forEach(([e,n])=>t[e]=n):e===`boss`?[[0,n],[2,i(`9`)],[3,i(`5`)],[4,r],[6,i(`9`)],[7,n],[8,n],[10,i(`9`)],[12,r],[13,i(`6`)],[14,r],[15,i(`9`)]].forEach(([e,n])=>t[e]=n):[[0,i(`5`)],[4,i(`3`)],[8,i(`5`)],[12,i(`3`)]].forEach(([e,n])=>t[e]=n),t},m=(e,t)=>{let n=d();return e.forEach(([e,r,i])=>{let a=/^([A-G]#?)-?(\d)$/.exec(r),o=u(a[1],+a[2])+t;n[e]=l(o)+` 2 B`,e+i<32&&(n[e+i]=`OFF`)}),n},h=[[[0,`A4`,3],[4,`C5`,2],[6,`E5`,2],[8,`E5`,2],[10,`D5`,2],[12,`C5`,4],[16,`A4`,3],[20,`C5`,2],[22,`F5`,2],[24,`E5`,4],[28,`C5`,2],[30,`A4`,2]],[[0,`G4`,3],[4,`C5`,2],[6,`E5`,2],[8,`G5`,4],[12,`E5`,2],[14,`C5`,2],[16,`B4`,3],[20,`D5`,2],[22,`G5`,2],[24,`D5`,4],[28,`B4`,2],[30,`A4`,2]],[[0,`A5`,6],[8,`G5`,2],[10,`E5`,2],[12,`C5`,4],[16,`C5`,2],[18,`F5`,6],[24,`E5`,2],[26,`D5`,2],[28,`C5`,4]],[[0,`E5`,2],[2,`G5`,4],[8,`E5`,2],[10,`C5`,2],[12,`E5`,4],[16,`D5`,2],[18,`G5`,6],[24,`F5`,2],[26,`D5`,2],[28,`B4`,4]]],g=[[[`A`,`m`],[`F`,`M`]],[[`C`,`M`],[`G`,`M`]],[[`A`,`m`],[`F`,`M`]],[[`C`,`M`],[`G`,`M`]]],_=(e,t,n)=>{let r=[],i=[],a=[];g[e].forEach(([e,n])=>{let o=u(e,e===`A`||e===`F`?2:3)+t,s=o>=21?o-12:o,c=s<7?s+12:s;for(let e=0;e<16;e++)e%2?r.push(`...`):r.push(l(c+[0,0,12,0,0,0,12,7][e/2])+(e===0?` 0 F`:` 0 D`));let d=f[n],m=c+24,h=[0,1,2,3,2,1,2,1];for(let e=0;e<16;e++)i.push(l(m+d[h[e%8]])+(e===0?` 1 9`:` 1 7`));a.push(...p(`main`))});let o=m(h[e],t);return{speed:n,len:32,ch:[r,e<2?o.map((t,n)=>n<16&&e===0?`...`:t):o,i,a]}};for(let t=0;t<4;t++)e.pattern(t,_(t,0,13));for(let t=0;t<4;t++)e.pattern(8+t,_(t,5,12));let v=(e,t,n)=>{let r=[],i=[],a=[],o=d();return e.forEach(([e,n,s],c)=>{let d=u(e,s);for(let e=0;e<16;e++)r.push(l(d+(e%4==2?12:0))+(e%8==0?` 8 F`:` 8 C`));let f=n===`m`?[0,3,7,12]:[0,4,7,12];for(let e=0;e<16;e++)i.push(e%2?`...`:l(d+24+f[[0,2,1,3,2,3,1,2][e/2|0]])+` 1 8`);a.push(...p(`boss`)),t[c].forEach(([e,t,n])=>{let r=/^([A-G]#?)(\d)$/.exec(t);o[c*16+e]=l(u(r[1],+r[2]))+` 9 B`,e+n<16&&(o[c*16+e+n]=`OFF`)})}),{speed:n,len:32,ch:[r,o,i,a]}};e.pattern(4,v([[`E`,`m`,2],[`C`,`M`,3]],[[[0,`E5`,3],[3,`G5`,3],[6,`B5`,2],[8,`A5`,3],[11,`G5`,2],[13,`E5`,3]],[[0,`G5`,3],[3,`E5`,3],[6,`C5`,2],[8,`D5`,3],[11,`E5`,2],[13,`G5`,3]]],11)),e.pattern(5,v([[`A`,`m`,2],[`B`,`M`,2]],[[[0,`A5`,3],[3,`C5`,3],[6,`E5`,2],[8,`A5`,4],[12,`G5`,2],[14,`E5`,2]],[[0,`B5`,3],[3,`F#5`,3],[6,`D#5`,2],[8,`F#5`,4],[12,`D#5`,2],[14,`B4`,2]]],11));let y=(e,t)=>{let n=d(),r=d(),i=d(),a=d();e.forEach(([e,t],o)=>{let s=u(e,3),c=f[t];n[o*16]=l(s)+` 6 B`,r[o*16]=l(s+c[1]+12)+` 6 8`,r[o*16+8]=l(s+c[2]+12)+` 6 8`;for(let e=0;e<16;e+=2)i[o*16+e]=l(s+24+c[[0,1,2,3,2,1,3,2][e/2|0]])+` 7 8`;for(let e=0;e<16;e+=4)a[o*16+e]=`C-6 5 `+(e%8?`3`:`5`)});let o=d();return t.forEach(([e,t,n])=>{let r=/^([A-G]#?)(\d)$/.exec(t);o[e]=l(u(r[1],+r[2]))+` 7 F`}),{speed:15,len:32,ch:[n,o,r.map((e,t)=>i[t]===`...`?e:i[t]),a]}};return e.pattern(6,y([[`A`,`m`],[`F`,`M`]],[[0,`E5`,0],[8,`C5`,0],[16,`A4`,0],[24,`C5`,0]])),e.pattern(7,y([[`C`,`M`],[`G`,`M`]],[[0,`G5`,0],[8,`E5`,0],[16,`D5`,0],[24,`B4`,0]])),e.order([6,7,4,5,4,5,8,9,10,11,0,1,2,3],10),e.cart.sfx.forEach(e=>{for(let t=0;t<32;t++){let n=e.steps[t*4+2];n>0&&(e.steps[t*4+2]=Math.min(7,Math.ceil(n*1.4)))}}),e.build()}},{id:`platformer`,title:`Floe Hopper`,kind:`Platformer`,blurb:`Hop, slide and flap across a scrolling arctic world.`,build:function(){let e=new ey({title:`Floe Hopper`,author:`Penguin Suite`,description:`Hop, slide and flap across a scrolling arctic world.`});return oy(e),sy(e),hy(e),e.code(gy(e)+_y),e.build()}},{id:`puzzle`,title:`Glacier Glide`,kind:`Puzzle`,blurb:`Slide across ice, fish in flipper. Plan every stop.`,build:function(){let e=new ey({title:`Glacier Glide`,author:`Penguin Suite`,description:`Slide across the ice, gather fish, find the exit hole.`}),t=`LEVELS = {
`+ny.map(e=>`  { par = `+e.par+`, rows = { `+e.rows.map(e=>JSON.stringify(e)).join(`, `)+` } },`).join(`
`)+`
}
`;e.code(String.raw`
-- GLACIER GLIDE : sliding-ice puzzle.  Arrows slide, B undo, START restart, A confirm.
--LEVELS--

state = "title"
T = 0
DX = { [0] = 0, 1, 0, -1 }  -- 0 up, 1 right, 2 down, 3 left
DY = { [0] = -1, 0, 1, 0 }
NL = #LEVELS
unlocked = 1
shake = 0
fx = {}
sel = 1

---------------------------------------------------------------- helpers
bigc = {}
function bigprep(s)
  if bigc[s] then return end
  camera() clip()
  rectf(0, 0, 128, 8, 0)
  text(s, 0, 0, 9)
  local runs, w = {}, textw(s)
  for y = 0, 4 do
    local x = 0
    while x < w do
      if px(x, y) == 9 then
        local x0 = x
        while x < w and px(x, y) == 9 do x = x + 1 end
        runs[#runs + 1] = { x0, y, x - x0 }
      else x = x + 1 end
    end
  end
  bigc[s] = { runs = runs, w = w }
end
function big(s, x, y, c, sc, sh)
  local t = bigc[s]
  if not t then return end
  if sh then
    for _, r in ipairs(t.runs) do
      local rx, ry, rw = x + r[1] * sc, y + r[2] * sc + 1, r[3] * sc
      rectf(rx - 1, ry, rw, sc, sh) rectf(rx + 1, ry, rw, sc, sh)
      rectf(rx, ry - 1, rw, sc, sh) rectf(rx, ry + 1, rw, sc, sh) rectf(rx + 1, ry + 1, rw, sc, sh)
    end
  end
  for _, r in ipairs(t.runs) do
    local col = c
    if type(c) == "table" then col = c[r[2] + 1] end
    rectf(x + r[1] * sc, y + r[2] * sc, r[3] * sc, sc, col)
  end
end
function bigw(s, sc) return bigc[s].w * sc end
function shtext(s, x, y, c, sh)
  text(s, x + 1, y + 1, sh or 1)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh) shtext(s, 64 - textw(s) // 2, y, c, sh) end
function snd(n, ch) sfx(n, ch or 3) end

function savedata()
  local st = 0
  for i = 1, NL do
    local b = dget(10 + i)
    b = flr(b) best[i] = b
    if b > 0 then st = st + starsfor(i, b) end
  end
  totalstars = st
  unlocked = max(1, flr(dget(0)))
end
function starsfor(i, moves)
  if moves <= 0 then return 0 end
  local p = LEVELS[i].par
  if moves <= p then return 3 elseif moves <= p + 3 then return 2 end
  return 1
end

---------------------------------------------------------------- particles
function spark(x, y, vx, vy, life, c, g)
  if #fx > 200 then return end
  fx[#fx + 1] = { x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c, g = g or 0 }
end
function puff(x, y, n, c)
  for i = 1, n do
    local a = rnd(6.28)
    spark(x, y, cos(a) * (0.3 + rnd(0.8)), sin(a) * (0.3 + rnd(0.8)) - 0.2, 14 + rndi(0, 12), c or 9, 0.02)
  end
end
function fx_update()
  for i = #fx, 1, -1 do
    local p = fx[i]
    p.life = p.life - 1
    p.x = p.x + p.vx p.y = p.y + p.vy p.vy = p.vy + p.g
    p.vx = p.vx * 0.97
    if p.life <= 0 then table.remove(fx, i) end
  end
end
function fx_draw()
  for _, p in ipairs(fx) do
    local f = p.life / p.max
    if p.ring then circ(p.x, p.y, p.ring * (1 - f) + 1, f > 0.5 and 9 or 8)
    else
      px(p.x, p.y, f > 0.4 and p.c or 8)
      if f > 0.7 then px(p.x + 1, p.y, p.c) end
    end
  end
end
function ring(x, y, r, life)
  fx[#fx + 1] = { x = x, y = y, vx = 0, vy = 0, g = 0, life = life or 16, max = life or 16, ring = r or 8, c = 9 }
end

---------------------------------------------------------------- level logic
function cell(x, y)
  if x < 1 or y < 1 or x > W or y > H then return "#" end
  return G[y][x]
end
function loadlevel(n)
  lv = n
  local L = LEVELS[n]
  H = #L.rows W = #L.rows[1]
  G = {}
  fishleft = 0 fishtotal = 0
  for y = 1, H do
    G[y] = {}
    for x = 1, W do
      local c = L.rows[y]:sub(x, x)
      if c == "P" then sx, sy = x, y c = "."
      elseif c == "E" then ex, ey = x, y c = "."
      elseif c == "f" then fishtotal = fishtotal + 1 end
      G[y][x] = c
    end
  end
  fishleft = fishtotal
  gx, gy = sx, sy
  moves = 0 undo = {} mv = nil buf = nil winanim = nil
  ox = (128 - W * 8) // 2
  oy = 14 + (102 - H * 8) // 2
  face = 0 idle = 0 fx = {}
  state = "play"
  ct = 0
end
function snapshot()
  local g = {}
  for y = 1, H do g[y] = {} for x = 1, W do g[y][x] = G[y][x] end end
  return { g = g, x = gx, y = gy, moves = moves, fl = fishleft }
end
function restore(s)
  for y = 1, H do for x = 1, W do G[y][x] = s.g[y][x] end end
  gx, gy, moves, fishleft = s.x, s.y, s.moves, s.fl
end
-- plan a slide in direction d; returns list of steps (empty if blocked)
function plan(d)
  local dx, dy = DX[d], DY[d]
  local x, y = gx, gy
  local path = {}
  local fl = fishleft
  while true do
    local nx, ny = x + dx, y + dy
    local c = cell(nx, ny)
    if c == "#" or c == "~" then break end
    local st = { x = nx, y = ny }
    if cell(x, y) == "x" then st.leave = { x, y } end
    path[#path + 1] = st
    x, y = nx, ny
    if c == "f" then st.fish = true fl = fl - 1 end
    if x == ex and y == ey and fl == 0 then st.win = true break end
    if c == "o" then break end
  end
  return path
end
function trymove(d)
  if mv or winanim or state ~= "play" then return false end
  local path = plan(d)
  face = d
  if #path == 0 then
    snd(7) shake = 1
    bump = 6 bumpd = d
    return false
  end
  undo[#undo + 1] = snapshot()
  moves = moves + 1
  mv = { path = path, i = 1, prog = 0, spd = 0.9, d = d }
  snd(0)
  return true
end
function doundo()
  if mv or winanim or #undo == 0 then return end
  restore(table.remove(undo))
  snd(5, 2) puff(ox + gx * 8 - 4, oy + gy * 8 - 4, 8, 7)
  face = 0
end
function arrive(st)
  gx, gy = st.x, st.y
  local px_, py_ = ox + gx * 8 - 4, oy + gy * 8 - 4
  if st.leave then
    local lx, ly = st.leave[1], st.leave[2]
    G[ly][lx] = "~"
    snd(4, 2) shake = max(shake, 1.5)
    for i = 1, 10 do spark(ox + lx * 8 - 4, oy + ly * 8 - 4, rnd(2) - 1, rnd(2) - 1.5, 20, 8, 0.1) end
    puff(ox + lx * 8 - 4, oy + ly * 8 - 4, 4, 7)
  end
  if st.fish then
    G[gy][gx] = "."
    fishleft = fishleft - 1
    snd(1, 2)
    for i = 1, 10 do local a = rnd(6.28) spark(px_, py_, cos(a) * 1.3, sin(a) * 1.3, 18, ({ 10, 9, 11 })[rndi(1, 3)]) end
    ring(px_, py_, 9, 14)
    if fishleft == 0 then ptext = 90 end
  end
  if st.win then
    winanim = { t = 0, x = px_, y = py_ }
    snd(10, 2) shake = 1
    ring(px_, py_, 12, 20)
  end
end
function finish_move()
  local d = mv.d
  local nx, ny = gx + DX[d], gy + DY[d]
  local c = cell(nx, ny)
  local px_, py_ = ox + gx * 8 - 4, oy + gy * 8 - 4
  if c == "#" or c == "~" then
    snd(2) shake = 2.5
    for i = 1, 8 do spark(px_ + DX[d] * 4, py_ + DY[d] * 4, rnd(1.2) - 0.6 + DX[d] * -0.3, rnd(1.2) - 0.9, 16, 9, 0.05) end
  else
    snd(3)
    puff(px_, py_, 10, 9)
  end
  mv = nil
  if buf then local b = buf buf = nil trymove(b) end
end
function level_update()
  if mv then
    local m = mv
    m.spd = min(m.spd + 0.18, 3.3)
    m.prog = m.prog + m.spd
    local d = m.d
    if T % 2 == 0 then
      local cx = ox + gx * 8 - 4 + DX[d] * m.prog
      local cy = oy + gy * 8 - 4 + DY[d] * m.prog
      spark(cx - DX[d] * 3 + rnd(2) - 1, cy - DY[d] * 3 + rnd(2) - 1, -DX[d] * 0.3, -DY[d] * 0.3 - 0.1, 12, rndi(0, 1) == 0 and 9 or 8, 0.01)
    end
    while mv and m.prog >= 8 do
      m.prog = m.prog - 8
      arrive(m.path[m.i])
      m.i = m.i + 1
      if winanim then mv = nil break end
      if m.i > #m.path then
        m.prog = 0
        finish_move()
        break
      end
    end
    if btnp(LEFT) then buf = 3 elseif btnp(RIGHT) then buf = 1 elseif btnp(UP) then buf = 0 elseif btnp(DOWN) then buf = 2 end
  elseif winanim then
    winanim.t = winanim.t + 1
    if winanim.t == 24 then
      snd(11, 1)
      puff(winanim.x, winanim.y, 14, 8) ring(winanim.x, winanim.y, 14, 24)
    end
    if winanim.t > 70 then levelclear() end
  else
    idle = idle + 1
    if btnp(LEFT) then trymove(3) elseif btnp(RIGHT) then trymove(1) elseif btnp(UP) then trymove(0) elseif btnp(DOWN) then trymove(2) end
    if btnp(BTN_B) then doundo() end
    if btnp(BTN_A) then state = "select" sel = lv snd(5, 2) end
  end
  if btnp(START) and not winanim then
    local keep = lv
    loadlevel(keep) snd(6, 2)
  end
  if bump and bump > 0 then bump = bump - 1 end
  if ptext and ptext > 0 then ptext = ptext - 1 end
end
function levelclear()
  state = "clear" ct = 0
  local prev = best[lv]
  newbest = (prev == 0 or moves < prev)
  if newbest then best[lv] = moves dset(10 + lv, moves) end
  local st = 0
  totalstars = 0
  for i = 1, NL do totalstars = totalstars + starsfor(i, best[i]) end
  earned = starsfor(lv, moves)
  if lv + 1 > unlocked and lv < NL then unlocked = lv + 1 dset(0, unlocked) end
  if lv == NL then dset(0, max(unlocked, NL)) end
  shownstars = 0
end

---------------------------------------------------------------- drawing
function water_bg()
  rectf(0, 0, 128, 128, 6)
  for i = 0, 23 do
    local x = (i * 37 + T * 0.15 * (1 + i % 3)) % 140 - 6
    local y = (i * 29) % 128
    local w = 3 + i % 4
    line(x, y, x + w, y, 7)
  end
end
function tile(c, x, y, gxx, gyy)
  if c == "~" then spr(19 + (T // 30 + gxx + gyy) % 2, x, y)
  elseif c == "#" then spr(18, x, y)
  else
    spr(16 + (gxx * 7 + gyy * 3) % 2, x, y)
    if c == "o" then spr(21, x, y)
    elseif c == "x" then spr(26, x, y)
    end
  end
end
function draw_level(ghost)
  water_bg()
  -- soft island shadow
  for y = 1, H do for x = 1, W do
    local c = G[y][x]
    local sx, sy = ox + (x - 1) * 8, oy + (y - 1) * 8
    tile(c, sx, sy, x, y)
  end end
  -- exit
  local exx, exy = ox + (ex - 1) * 8, oy + (ey - 1) * 8
  if fishleft == 0 then
    spr(24, exx, exy)
    circ(exx + 3.5, exy + 3.5, 5 + sin(T * 0.1) * 1, 9)
  else
    spr(25, exx, exy)
  end
  -- fish
  for y = 1, H do for x = 1, W do
    if G[y][x] == "f" then
      local sx, sy = ox + (x - 1) * 8, oy + (y - 1) * 8 + sin(T * 0.08 + x * 1.3 + y) * 1.2
      spr(22, sx, sy)
      if (T + x * 7 + y * 13) % 90 < 4 then px(sx + 5, sy + 1, 9) px(sx + 4, sy + 2, 9) end
    end
  end end
end
function penguin_draw()
  local x = ox + (gx - 1) * 8
  local y = oy + (gy - 1) * 8
  if winanim then
    local t = winanim.t
    local s = max(0, 1 - t / 24)
    if t < 24 then
      local sz = 8 * s
      sspr(0, 0, 8, 8, x + 4 - sz / 2, y + 4 - sz / 2 + t * 0.2, sz, sz)
    elseif t < 28 then
      -- splash
    end
    return
  end
  if mv then
    local d = mv.d
    x = x + DX[d] * mv.prog y = y + DY[d] * mv.prog
    if d == 1 then spr(2, x, y)
    elseif d == 3 then spr(2, x, y, 1, 1, true)
    elseif d == 2 then spr(3, x, y)
    else spr(4, x, y) end
  else
    local bx, by = 0, 0
    if bump and bump > 0 then bx = DX[bumpd] * (bump > 3 and 1 or 0) by = DY[bumpd] * (bump > 3 and 1 or 0) end
    local bob = (idle // 20) % 2
    local f = (idle % 150 > 144) and 1 or 0
    if idle % 150 > 144 then f = 1 end
    -- shadow
    spr(f, x + bx, y + by - bob * 0 + 0)
  end
end
function hud()
  rectf(0, 0, 128, 11, 1)
  line(0, 11, 127, 11, 7)
  shtext("LV" .. lv, 2, 3, 9, 0)
  local par = LEVELS[lv].par
  local ms = "MOVES " .. moves .. "/" .. par
  shtext(ms, 64 - textw(ms) // 2, 3, moves > par and 11 or 10, 0)
  spr(22, 105, 2)
  local fs = (fishtotal - fishleft) .. "/" .. fishtotal
  shtext(fs, 114, 3, fishleft == 0 and 10 or 9, 0)
  rectf(0, 118, 128, 10, 1)
  line(0, 118, 127, 118, 7)
  if fishleft == 0 and not winanim and ptext and ptext > 0 and T % 16 < 11 then ctext("EXIT OPEN! GO GO GO", 121, 10, 1)
  else ctext((T // 200) % 2 == 0 and "ARROWS SLIDE   B UNDO" or "START RESTART   A MENU", 121, 15, 1) end
end
function play_draw()
  local sx, sy = 0, 0
  if shake > 0 then sx = rnd(shake * 2) - shake sy = rnd(shake * 2) - shake end
  camera(sx, sy)
  draw_level()
  penguin_draw()
  fx_draw()
  camera()
  hud()
end

---------------------------------------------------------------- screens
function title_update()
  tt = (tt or 0) + 1
  if tt == 1 then music(0) end
  if tt % 6 == 0 then spark(rnd(130), -2, -0.3, 0.5 + rnd(0.5), 200, 9, 0) end
  if btnp(BTN_A) or btnp(START) then snd(9, 2) state = "select" savedata() end
end
function title_draw()
  water_bg()
  -- ice floor with sliding penguin
  for x = 0, 15 do spr(16 + x % 2, x * 8, 92) spr(16 + (x + 1) % 2, x * 8, 100) end
  for x = 0, 15 do spr(19 + (T // 30 + x) % 2, x * 8, 108) spr(19 + (T // 30 + x + 1) % 2, x * 8, 116) end
  local cyc = (T % 240) / 240
  local px_ = -10 + cyc * 150
  spr(2, px_, 95)
  if T % 2 == 0 then puff(px_ - 2, 99, 1, 9) end
  spr(22, 70 + sin(T * 0.08) * 1, 94 + sin(T * 0.08) * 1)
  spr(22, 100, 102 + sin(T * 0.08 + 1))
  spr(18, 26, 92) spr(21, 110, 92)
  fx_update() fx_draw()
  local bob = sin(T * 0.04) * 2
  big("GLACIER", 64 - bigw("GLACIER", 3) // 2, 14 + bob, { 9, 9, 8, 8, 7 }, 3, 1)
  big("GLIDE", 64 - bigw("GLIDE", 3) // 2, 36 + bob, { 8, 7, 7, 6, 6 }, 3, 1)
  spr(0, 60, 62 + sin(T * 0.1) * 1.5)
  if T % 60 < 40 then ctext("PRESS A OR START", 78, 10) end
  ctext("SLIDE TO THE EXIT HOLE", 119, 15, 1)
end
function select_update()
  local c = (sel - 1) % 5
  local r = (sel - 1) // 5
  local old = sel
  if btnp(LEFT) then c = (c + 4) % 5 elseif btnp(RIGHT) then c = (c + 1) % 5 end
  if btnp(UP) then r = (r + 2) % 3 elseif btnp(DOWN) then r = (r + 1) % 3 end
  sel = r * 5 + c + 1
  if sel ~= old then snd(8, 2) end
  if btnp(BTN_A) or btnp(START) then
    if sel <= unlocked then snd(9, 2) loadlevel(sel) else snd(16, 2) shake = 1 end
  end
  if btnp(BTN_B) then state = "title" snd(5, 2) end
  if shake > 0 then shake = shake * 0.8 end
end
function select_draw()
  water_bg()
  shtext("SELECT LEVEL", 64 - textw("SELECT LEVEL") // 2, 6, 9)
  local s = "\129 " .. totalstars .. "/" .. NL * 3
  shtext(s, 64 - textw(s) // 2, 15, 10)
  for i = 1, NL do
    local c, r = (i - 1) % 5, (i - 1) // 5
    local x, y = 7 + c * 23, 28 + r * 30
    local locked = i > unlocked
    local bx = x + (sel == i and 0 or 0)
    rectf(x, y, 21, 26, locked and 1 or 8)
    rect(x, y, 21, 26, locked and 15 or 9)
    if sel == i then
      local o = 1 + sin(T * 0.2) * 1
      rect(x - o, y - o, 21 + o * 2, 26 + o * 2, 10)
    end
    local n = tostring(i)
    shtext(n, x + 10 - textw(n) // 2, y + 4, locked and 15 or 1, locked and 1 or 9)
    if locked then
      rectf(x + 7, y + 13, 7, 5, 15) rect(x + 8, y + 10, 5, 4, 15) rectf(x + 10, y + 15, 1, 2, 1)
    else
      local st = starsfor(i, best[i])
      for k = 1, 3 do sspr(k <= st and 96 or 104, 8, 8, 8, x + 2 + (k - 1) * 6, y + 17, 6, 6) end
      if best[i] > 0 then text("" .. best[i], x + 10 - textw("" .. best[i]) // 2, y + 11, 6) else text("PAR" .. LEVELS[i].par, x + 10 - textw("PAR" .. LEVELS[i].par) // 2, y + 11, 6) end
    end
  end
  ctext("A PLAY   B BACK", 118, 15)
end
function clear_update()
  ct = ct + 1
  fx_update()
  if ct % 14 == 0 and ct < 140 then
    local x, y = 20 + rnd(88), 24 + rnd(30)
    for i = 1, 8 do local a = rnd(6.28) spark(x, y, cos(a) * 1.2, sin(a) * 1.2, 24, ({ 9, 10, 8, 13 })[rndi(1, 4)], 0.02) end
  end
  if shownstars < earned and ct > 30 and (ct - 30) % 22 == 0 then
    shownstars = shownstars + 1
    snd(11 + shownstars, 1)
    ring(64 + (shownstars - 2) * 16, 62, 10, 16)
  end
  if ct > 50 + earned * 22 then
    if btnp(BTN_A) then
      if lv < NL then loadlevel(lv + 1) snd(9, 2) else state = "end" ct = 0 music(0) snd(15, 1) end
    elseif btnp(BTN_B) then loadlevel(lv) snd(6, 2)
    elseif btnp(START) then state = "select" sel = lv snd(9, 2) end
  end
end
function clear_draw()
  camera()
  draw_level()
  penguin_draw()
  fx_draw()
  rectf(14, 22, 100, 76, 1) rect(14, 22, 100, 76, 9) rect(16, 24, 96, 72, 7)
  big("LEVEL", 64 - bigw("LEVEL", 2) // 2, 28, { 9, 9, 8, 8, 7 }, 2, 0)
  ctext("CLEAR", 42, 10, 0)
  ctext("MOVES " .. moves .. "   PAR " .. LEVELS[lv].par, 52, 9, 0)
  for k = 1, 3 do
    local x = 64 + (k - 2) * 16 - 4
    if k <= shownstars then
      local pop = (ct - 30 - k * 22 > -22 and ct < 30 + k * 22 - 14) and 4 or 0
      sspr(96, 8, 8, 8, x - 4 - pop / 2, 57 - pop / 2, 16 + pop, 16 + pop)
    else sspr(104, 8, 8, 8, x - 4, 57, 16, 16) end
  end
  if newbest and ct > 40 and T % 30 < 20 then ctext("NEW BEST!", 72, 13, 0) end
  if ct > 50 + earned * 22 then
    ctext(lv < NL and "A NEXT  B RETRY" or "A FINISH  B RETRY", 82, 10, 0)
    ctext("START LEVELS", 89, 15, 0)
  end
end
function end_update()
  ct = ct + 1
  fx_update()
  if ct % 8 == 0 then
    local x, y = rnd(128), 10 + rnd(70)
    for i = 1, 10 do local a = rnd(6.28) spark(x, y, cos(a) * 1.4, sin(a) * 1.4, 28, ({ 9, 10, 8, 13, 5 })[rndi(1, 5)], 0.02) end
  end
  if ct > 60 and (btnp(BTN_A) or btnp(START)) then state = "select" sel = 1 snd(9, 2) end
end
function end_draw()
  water_bg()
  for x = 0, 15 do spr(16 + x % 2, x * 8, 96) spr(17 - x % 2, x * 8, 104) end
  fx_draw()
  big("ALL", 64 - bigw("ALL", 3) // 2, 14, { 9, 9, 8, 8, 7 }, 3, 1)
  big("CLEAR", 64 - bigw("CLEAR", 3) // 2, 34, { 10, 10, 11, 11, 12 }, 3, 1)
  local x = (T * 0.7) % 150 - 10
  spr(5, 60, 62 + sin(T * 0.2) * 2)
  ctext("STARS " .. totalstars .. "/" .. NL * 3, 78, 10)
  ctext(totalstars >= NL * 3 and "PERFECT GLIDE!" or "TRY FOR 3 STARS EACH", 88, 9)
  spr(22, 24, 98 + sin(T * 0.1)) spr(22, 96, 98 + sin(T * 0.1 + 1))
  if ct > 60 and T % 60 < 40 then ctext("PRESS A", 118, 10) end
end

---------------------------------------------------------------- main
function init()
  best = {}
  for i = 1, NL do best[i] = 0 end
  savedata()
  for _, s in ipairs({ "GLACIER", "GLIDE", "LEVEL", "ALL", "CLEAR" }) do bigprep(s) end
end
function update()
  T = T + 1
  if shake > 0 then shake = shake * 0.85 if shake < 0.2 then shake = 0 end end
  if state == "title" then title_update()
  elseif state == "select" then select_update() fx_update()
  elseif state == "play" then level_update() fx_update()
  elseif state == "clear" then clear_update()
  elseif state == "end" then end_update() end
end
function draw()
  if state == "title" then title_draw()
  elseif state == "select" then
    if shake > 0 then camera(rnd(shake * 2) - shake, 0) end
    select_draw() camera()
  elseif state == "play" then play_draw()
  elseif state == "clear" then clear_draw()
  elseif state == "end" then end_draw() end
end

`.replace(`--LEVELS--`,t)),e.sprite(0,[`..1111..`,`.111111.`,`.191191.`,`.11aa11.`,`.199991.`,`11999911`,`.199991.`,`.bb..bb.`]),e.sprite(1,[`..1111..`,`.111111.`,`.111111.`,`.11aa11.`,`.199991.`,`11999911`,`.199991.`,`.bb..bb.`]),e.sprite(2,[`........`,`..11111.`,`.1111111`,`1111119a`,`1999991a`,`.1999991`,`..11111.`,`........`]),e.sprite(3,[`..1111..`,`.111111.`,`11199111`,`19999991`,`19999991`,`.199991.`,`..1991..`,`..b..b..`]),e.sprite(4,[`..b..b..`,`.111111.`,`11111111`,`12111121`,`11111111`,`11111111`,`.111111.`,`..1111..`]),e.sprite(5,[`1.1111.1`,`11111111`,`11911911`,`.11aa11.`,`.199991.`,`.199991.`,`.199991.`,`.bb..bb.`]),e.sprite(16,[`88888888`,`89888878`,`88888888`,`88878888`,`88888898`,`88988888`,`88888878`,`78888888`]),e.sprite(17,[`88888888`,`88878888`,`88888898`,`88888888`,`98888878`,`88888888`,`88898888`,`88888888`]),e.sprite(18,[`88111188`,`81999918`,`19ff9ff1`,`19ffffd1`,`1fffff71`,`1f7fff71`,`81f77718`,`88111188`]),e.sprite(19,[`66666666`,`67766676`,`66666666`,`66667766`,`66666666`,`77666676`,`66666666`,`66776666`]),e.sprite(20,[`66666666`,`66677666`,`66666666`,`77666677`,`66666666`,`66667766`,`67766666`,`66666666`]),e.sprite(21,[`88888888`,`88899888`,`88999988`,`89999998`,`99999999`,`79999997`,`87777778`,`88888888`]),e.sprite(22,[`........`,`...11...`,`.111c1.1`,`1ddcc911`,`1ddccc11`,`.111c1.1`,`...11...`,`........`]),e.sprite(24,[`88999988`,`89911998`,`99166199`,`91677619`,`91677619`,`99166199`,`89911998`,`88999988`]),e.sprite(25,[`88777788`,`87788778`,`77899877`,`78988987`,`78988987`,`77899877`,`87788778`,`88777788`]),e.sprite(26,[`88888888`,`88871888`,`88871788`,`87718888`,`88178888`,`88871888`,`88887188`,`88888888`]),e.sprite(28,[`...11...`,`..1aa1..`,`1111aa11`,`1aaaaaa1`,`.1aabb1.`,`.1abba1.`,`1aa11aa1`,`.11..11.`]),e.sprite(29,[`...11...`,`..1ff1..`,`1111ff11`,`1ffffff1`,`.1ffff1.`,`.1ffff1.`,`1ff11ff1`,`.11..11.`]),e.sprite(27,[`..1111..`,`.188881.`,`18999981`,`18999981`,`.188881.`,`..1111..`,`........`,`........`]);let n=(t,n)=>e.sfx(t,n);n(0,{speed:3,notes:[`C-4,6,2`,`E-4,6,3`,`G-4,6,3`,`C-5,6,3`,`C-5,6,3`,`A-4,6,2`,`F-4,6,2`,`D-4,6,1`]}),n(1,{speed:2,notes:[`E-5,3,4`,`A-5,3,4`,`E-6,3,4`,`A-6,3,3,5`]}),n(2,{speed:2,notes:[`G-2,2,7`,`C-2,6,6`,`C-2,6,4`,`C-2,6,2`]}),n(3,{speed:2,notes:[`C-4,6,4`,`A-3,6,3`,`F-3,6,2`,`C-3,6,1`]}),n(4,{speed:1,notes:[`C-6,6,5`,`G-5,6,3`,`C-6,6,4`,`E-5,6,2`,`C-6,6,3`,`C-5,6,1`]}),n(5,{speed:2,notes:[`A-4,1,5`,`F-4,1,5`,`D-4,1,5`,`A-3,1,4`]}),n(6,{speed:2,notes:[`C-5,3,4`,`G-4,3,4`,`C-4,3,4`]}),n(7,{speed:1,notes:[`C-3,3,4`,`C-3,6,3`]}),n(8,{speed:1,notes:[`E-5,4,3`]}),n(9,{speed:2,notes:[`C-4,3,4`,`G-4,3,4`,`C-5,3,5`,`E-5,3,5`,`G-5,3,5,5`]}),n(10,{speed:3,notes:[`C-5,0,6,1`,`G-4,0,6,1`,`C-4,0,6,1`,`G-3,0,6,1`,`C-3,0,5`,`--`,`E-5,3,4`,`C-6,3,3,5`]}),n(11,{speed:5,wave:7,vol:5,notes:[`C-4`,`E-4`,`G-4`,`C-5`,`--`,`G-4`,`C-5`,`E-5`,`G-5`,`--`,`E-5`,`G-5`,`C-6,7,5,5`]}),n(12,{speed:2,notes:[`C-6,3,4`,`E-6,3,4`]}),n(13,{speed:2,notes:[`E-6,3,4`,`G-6,3,4`]}),n(14,{speed:2,notes:[`G-6,3,4`,`C-7,3,4,5`]}),n(15,{speed:6,wave:7,vol:5,notes:[`F-4`,`A-4`,`C-5`,`F-5`,`--`,`C-5`,`F-5`,`A-5`,`C-6`,`--`,`A-5`,`C-6`,`F-6,7,5,5`]}),n(16,{speed:3,notes:[`C-3,3,4`,`--`,`C-3,3,4`]}),e.instrument(0,{name:`padlow`,wave:1,vol:14,a:8,d:8,s:11,r:9}),e.instrument(1,{name:`bell`,wave:0,vol:15,a:0,d:8,s:0,r:6}),e.instrument(2,{name:`lead`,wave:4,vol:11,a:1,d:6,s:8,r:5,vib:3}),e.instrument(3,{name:`hat`,wave:6,vol:7,a:0,d:3,s:0,r:1}),e.instrument(4,{name:`padhi`,wave:0,vol:12,a:9,d:8,s:11,r:10}),e.instrument(5,{name:`pluckbass`,wave:1,vol:12,a:0,d:6,s:4,r:4});let r=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`],i=e=>r[(e%12+12)%12]+(Math.floor(e/12)+2),a=(e,t)=>({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[e[0]]+(e[1]===`#`?1:e[1]===`b`?-1:0)+(t-2)*12,o={M:[0,4,7,12],m:[0,3,7,12]},s=()=>Array(32).fill(`...`),c=(e,t,n)=>{let r=s(),c=s(),l=s(),u=s(),d=s();return e.forEach(([e,t],s)=>{let d=a(e,3),f=o[t];r[s*16]=i(d-12+(d-12<0?12:0))+` 5 C`,r[s*16+8]=i(d-12+(d-12<0?12:0)+7)+` 5 9`,c[s*16]=i(d+f[1]+12)+` 4 8`;for(let e=0;e<16;e+=2)l[s*16+e]=i(d+12+f[[0,1,2,3,2,1,2,1][e/2]])+` 1 `+(e%8==0?`B`:`8`);if(n)for(let e=2;e<16;e+=4)u[s*16+e]=`C-6 3 `+(e%8==2?`8`:`4`)}),t.forEach(([e,t,n])=>{let r=/^([A-G]#?)(\d)$/.exec(t);d[e]=i(a(r[1],+r[2]))+` 2 B`,e+n<32&&d[e+n]===`...`&&(d[e+n]=`OFF`)}),{speed:16,len:32,ch:[r,d,l.map((e,t)=>e===`...`?c[t]:e),u]}},l=[`F`,`M`],u=[`D`,`m`],d=[`A#`,`M`],f=[`C`,`M`];return e.pattern(0,c([l,u],[],!1)),e.pattern(1,c([l,u],[[0,`A4`,4],[4,`C5`,2],[6,`D5`,2],[8,`C5`,4],[12,`A4`,4],[16,`D5`,4],[20,`F5`,2],[22,`E5`,2],[24,`D5`,4],[28,`A4`,4]],!0)),e.pattern(2,c([d,f],[[0,`D5`,4],[4,`F5`,4],[8,`D5`,2],[10,`C5`,2],[12,`A#4`,4],[16,`C5`,4],[20,`E5`,4],[24,`G5`,6],[30,`E5`,2]],!0)),e.pattern(3,c([l,u],[[0,`F5`,4],[4,`E5`,2],[6,`C5`,2],[8,`A4`,4],[12,`C5`,4],[16,`D5`,2],[18,`F5`,2],[20,`A5`,4],[24,`G5`,4],[28,`F5`,4]],!0)),e.pattern(4,c([d,f],[[0,`D5`,4],[4,`C5`,4],[8,`A#4`,4],[12,`A4`,4],[16,`G4`,4],[20,`C5`,4],[24,`E5`,4],[28,`C5`,4]],!0)),e.order([0,1,2,3,4],1),e.cart.sfx.forEach(e=>{for(let t=0;t<32;t++){let n=e.steps[t*4+2];n>0&&(e.steps[t*4+2]=Math.min(7,Math.ceil(n*1.4)))}}),e.build()}},{id:`racer`,title:`Snowdrift GP`,kind:`Racing`,blurb:`Pseudo-3D sled racing over hills and curves.`,build:function(){let e=new ey({title:`Snowdrift GP`,author:`Penguin Suite`,description:`Pseudo-3D sled racing over hills and curves.`});return xy(e),Ty(e),e.code(Ey(e)+e2),e.build()}},{id:`toy`,title:`Aurora Synth`,kind:`Music toy`,blurb:`Play the sky: a generative music and light show.`,build:function(){let e=new ey({title:`Aurora Synth`,author:`Penguin Suite`,description:`A generative aurora light show you can play along with.`}),t=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`],n=e=>t[(e%12+12)%12]+(Math.floor(e/12)+2),r={C:0,D:2,E:4,F:5,G:7,A:9,B:11},i={r:9,t:[0,3,7]},a={r:5,t:[0,4,7]},o={r:0,t:[0,4,7]},s={r:7,t:[0,4,7]},c=e=>{let t=/^([A-G])(#?)(\d)$/.exec(e);return r[t[1]]+ +!!t[2]+(t[3]-2)*12},l={K:`C-2 4 F`,S:`C-4 5 D`,H:`C-6 6 7`,h:`C-6 6 4`,O:`C-5 7 6`},u={none:`................`,soft:`h...h...h...h...`,groove:`K.H.S.H.K.K.S.HH`,groove2:`K.H.S.HhK.K.S.HO`,build1:`K.h.S.h.K.h.S.S.`,roll:`SsSsSSSSSSSSSSSS`},d=e=>{let t=Array(32).fill(`...`),r=Array(32).fill(`...`),i=Array(32).fill(`...`),a=Array(32).fill(`...`),o={d:``,b:Array(32).fill(0),l:Array(32).fill(0),a:Array(32).fill(0)};e.chords.forEach((a,s)=>{let c=s*8,l=a.r+12,u=[0,12,7,12,0,12,7,12];for(let r=0;r<8;r++)if(e.bass===`arp`){let e=l+u[r];t[c+r]=n(e)+` 0 `+(r===0?`F`:`C`),o.b[c+r]=e+1}else if(e.bass===`long`&&r===0){let e=l-(l>14?12:0);t[c]=n(e)+` 8 C`,o.b[c]=e+1}if(e.pad){let e=a.r+36+a.t[1]-12,t=a.r+36+a.t[2]-12;r[c]=n(e)+` 1 A`,r[c+4]=n(t)+` 1 8`}if(e.bells&&[[2,0],[5,1],[7,2]].forEach(([e,t])=>{let r=a.r+36+a.t[t];i[c+e]=n(r)+` 2 9`,o.a[c+e]=r+1}),e.arpbells)for(let e=0;e<8;e+=2){let t=a.r+36+a.t[[0,1,2,1][e/2]];i[c+e]=n(t)+` 2 9`,o.a[c+e]=t+1}}),e.lead&&e.lead.forEach(([e,t,r])=>{let a=c(t);i[e]=n(a)+` 3 C`,o.l[e]=a+1,e+r<32&&i[e+r]===`...`&&(i[e+r]=`OFF`)});let s=e.drums,d=``;for(let e=0;e<2;e++){let t=u[s[e]];for(let n=0;n<16;n++){let r=t[n];d+=r===`.`?`.`:r.toLowerCase()===`s`&&s[e]===`roll`?`s`:r;let i=e*16+n;r===`K`?a[i]=l.K:r===`S`||r===`s`?a[i]=s[e]===`roll`?`C-4 5 `+(4+Math.floor(i/3)).toString(16).toUpperCase():l.S:r===`H`?a[i]=l.H:r===`h`?a[i]=l.h:r===`O`&&(a[i]=l.O)}}return o.d=d,{pat:{speed:15,len:32,ch:[t,r,i,a]},data:o}},f=[d({chords:[i,a,o,s],bass:`long`,pad:!0,bells:!1,arpbells:!0,drums:[`soft`,`soft`]}),d({chords:[i,a,o,s],bass:`arp`,pad:!0,bells:!0,drums:[`groove`,`groove2`]}),d({chords:[i,a,o,s],bass:`arp`,pad:!0,lead:[[0,`E5`,3],[3,`D5`,1],[4,`C5`,2],[6,`A4`,2],[8,`C5`,3],[11,`A4`,1],[12,`C5`,2],[14,`D5`,2],[16,`E5`,2],[18,`G5`,2],[20,`E5`,2],[22,`D5`,2],[24,`D5`,3],[27,`E5`,1],[28,`G5`,3],[31,`A5`,1]],drums:[`groove`,`groove2`]}),d({chords:[a,s,i,i],bass:`long`,pad:!0,arpbells:!0,drums:[`none`,`soft`]}),d({chords:[i,a,o,s],bass:`arp`,pad:!0,bells:!0,drums:[`build1`,`roll`]})];f.forEach((t,n)=>e.pattern(n,t.pat));let p=[0,1,2,1,3,4,2,1];e.order(p,1),e.instrument(0,{name:`arpbass`,wave:2,vol:12,a:0,d:4,s:5,r:2}),e.instrument(1,{name:`pad`,wave:1,vol:12,a:8,d:8,s:11,r:9}),e.instrument(2,{name:`bell`,wave:0,vol:12,a:0,d:8,s:0,r:6}),e.instrument(3,{name:`lead`,wave:4,vol:10,a:0,d:6,s:7,r:5,vib:4}),e.instrument(4,{name:`kick`,wave:6,vol:15,a:0,d:6,s:0,r:2}),e.instrument(5,{name:`snare`,wave:6,vol:12,a:0,d:7,s:0,r:3}),e.instrument(6,{name:`hat`,wave:6,vol:8,a:0,d:3,s:0,r:1}),e.instrument(7,{name:`ohat`,wave:6,vol:7,a:0,d:6,s:0,r:4}),e.instrument(8,{name:`subpad`,wave:0,vol:14,a:6,d:8,s:12,r:8});let m=e=>`{`+e.join(`,`)+`}`,h=`SONG = { order = `+m(p.map(e=>e))+`, pats = {
`+f.map((e,t)=>`  [${t}] = { d = "${e.data.d}", b = ${m(e.data.b)}, l = ${m(e.data.l)}, a = ${m(e.data.a)} },`).join(`
`)+`
} }
`;return[{notes:[24,26,28,31,33,36],wave:0,speed:7,vols:[7,6,5,5,4,4,3,3,2,2,1,1],ping:!0},{notes:[33,36,38,40,43,45],wave:4,speed:4,vols:[7,5,4,3,3,2,2,1,1]},{notes:[29,31,33,36,38,41],wave:1,speed:6,vols:[5,7,7,6,5,5,4,4,3,3,2,2,1],vib:5},{notes:[19,21,23,26,28,31],wave:7,speed:5,vols:[6,7,7,7,6,6,5,5,4,3,2,1],vib:3}].forEach((t,n)=>t.notes.forEach((r,i)=>{let a=[];t.ping&&a.push([r+12,0,4,0]),t.vols.forEach((e,n)=>a.push([r,t.wave,e,t.vib&&n>=t.vib?2:0])),e.sfx(8+n*6+i,{speed:t.speed,notes:a})})),e.sfx(40,{speed:2,notes:[`C-4,6,2`,`E-4,6,3`,`G-4,6,4`,`C-5,6,5`,`E-5,6,5`,`G-5,6,4`,`C-6,6,3`,`E-6,6,2`,`G-6,6,1`]}),e.sfx(41,{speed:3,wave:0,vol:4,notes:[`C-5`,`G-5,0,4,1`,`C-6,0,3,5`]}),e.sprite(0,[`..1111..`,`.111111.`,`11111111`,`12111121`,`11111111`,`.111111.`,`..1111..`,`..b..b..`]),e.sprite(1,[`...aa...`,`..a99a..`,`.aa99aa.`,`aaaaaaaa`,`.aa99aa.`,`..a99a..`,`...aa...`,`........`]),e.code(String.raw`
-- AURORA SYNTH : a generative light show that follows the built-in song.
-- Arrows + A/B play notes (each scene has its own key and voice). START changes scene.
--SONGDATA--

T = 0
scene = 0
NS = 4
SCENES = { "AURORA", "WARP", "RIPPLES", "PRISM" }
KEYSN = { "C MAJOR  BELL", "A MINOR  PLUCK", "F MAJOR  GLASS", "G MAJOR  ORGAN" }
KEYS = { LEFT, DOWN, UP, RIGHT, BTN_A, BTN_B }
KC = { 5, 8, 13, 10, 7, 12 }
KN = { "\132", "\131", "\130", "\133", "A", "B" }
nv = { 0, 0, 0, 0, 0, 0 }
pulses = {}
ps = {}
chfree = { 0, 0 }
kickv, snarev, hatv, bassv, leadv, arpv, beatv, barv = 0, 0, 0, 0, 0, 0, 0, 0
chord = 0
bassp, leadp, arpp = 0, 0, 0
lastpos, lastrow, tref = -1, -1, 0
trans = 0
labelt = 0
lastplay = 0

---------------------------------------------------------------- helpers
bigc = {}
function bigprep(s)
  if bigc[s] then return end
  camera() clip()
  rectf(0, 0, 128, 8, 0)
  text(s, 0, 0, 9)
  local runs, w = {}, textw(s)
  for y = 0, 4 do
    local x = 0
    while x < w do
      if px(x, y) == 9 then
        local x0 = x
        while x < w and px(x, y) == 9 do x = x + 1 end
        runs[#runs + 1] = { x0, y, x - x0 }
      else x = x + 1 end
    end
  end
  bigc[s] = { runs = runs, w = w }
end
function big(s, x, y, c, sc, sh)
  local t = bigc[s]
  if not t then return end
  if sh then
    for _, r in ipairs(t.runs) do
      local rx, ry, rw = x + r[1] * sc, y + r[2] * sc + 1, r[3] * sc
      rectf(rx - 1, ry, rw, sc, sh) rectf(rx + 1, ry, rw, sc, sh)
      rectf(rx, ry - 1, rw, sc, sh) rectf(rx, ry + 1, rw, sc, sh) rectf(rx + 1, ry + 1, rw, sc, sh)
    end
  end
  for _, r in ipairs(t.runs) do
    local col = c
    if type(c) == "table" then col = c[r[2] + 1] end
    rectf(x + r[1] * sc, y + r[2] * sc, r[3] * sc, sc, col)
  end
end
function bigw(s, sc) return bigc[s].w * sc end
function shtext(s, x, y, c, sh)
  text(s, x + 1, y + 1, sh or 0)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh) shtext(s, 64 - textw(s) // 2, y, c, sh) end

function addp(k, x, y, vx, vy, life, c)
  if #ps > 170 then return end
  ps[#ps + 1] = { k = k, x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c }
end
function ps_update()
  for i = #ps, 1, -1 do
    local p = ps[i]
    p.x = p.x + p.vx p.y = p.y + p.vy
    p.vx = p.vx * 0.98 p.vy = p.vy * 0.98
    p.life = p.life - 1
    if p.life <= 0 then table.remove(ps, i) end
  end
end
function ps_draw()
  for _, p in ipairs(ps) do
    local f = p.life / p.max
    if p.k == 1 then
      px(p.x, p.y, f > 0.4 and p.c or 15)
    elseif p.k == 2 then
      if f > 0.3 or T % 4 < 2 then
        pal(10, p.c) pal(9, 9)
        spr(1, p.x - 4, p.y - 4)
        pal()
      end
    else
      circ(p.x, p.y, (1 - f) * p.vx, f > 0.5 and p.c or 1)
    end
  end
end
garr = {}
function glow_build()
  for i = 0, 43 do garr[i] = 0 end
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0 then
      local c0 = flr(p.x / 3)
      for i = max(0, c0 - 9), min(43, c0 + 9) do
        local d = abs(i - c0) / 9
        garr[i] = garr[i] + a * a * (1 - d)
      end
    end
  end
end

---------------------------------------------------------------- music clock
function fire(p, row)
  local id = SONG.order[p + 1]
  local pat = SONG.pats[id]
  local d = pat.d:sub(row + 1, row + 1)
  if d == "K" then kickv = 1 on_kick()
  elseif d == "S" or d == "s" then snarev = 1 on_snare()
  elseif d == "H" or d == "h" or d == "O" then hatv = 1 end
  local b = pat.b[row + 1]
  if b > 0 then bassv = 1 bassp = b - 1 end
  local l = pat.l[row + 1]
  if l > 0 then leadv = 1 leadp = l - 1 on_lead(l - 1) end
  local a = pat.a[row + 1]
  if a > 0 then arpv = 1 arpp = a - 1 on_arp(a - 1) end
  chord = row // 8
  if row % 4 == 0 then beatv = 1 on_beat() end
  if row == 0 then barv = 1 end
  curpat = id
end
function music_clock()
  local p = musicpos()
  if p < 0 then music(0) p = 0 lastpos = -1 end
  if p ~= lastpos then lastpos = p tref = time() lastrow = -1 end
  local r = (time() - tref) / 0.125
  local row = clamp(flr(r), 0, 31)
  while lastrow < row do
    lastrow = lastrow + 1
    fire(p, lastrow)
  end
  rowf = clamp(r - row, 0, 1)
end

---------------------------------------------------------------- playing notes
function play(k)
  local slot = 8 + scene * 6 + (k - 1)
  local ch = (chfree[1] <= chfree[2]) and 1 or 2
  chfree[ch] = time() + 0.35
  sfx(slot, ch)
  nv[k] = 1
  lastplay = T
  local x = (k - 0.5) * 128 / 6
  local y = 96 - (k - 1) * 11 + rnd(6)
  pulses[#pulses + 1] = { k = k, x = x, y = y, col = KC[k], t = 0, life = 90 }
  if #pulses > 10 then table.remove(pulses, 1) end
  on_note(k, x, y)
end

---------------------------------------------------------------- scene hooks (event -> visuals)
function on_kick() if scene == 1 then warpboost = 0.04 elseif scene == 2 then newring(64 + rnd(50) - 25, 66 + rnd(40) - 20, 7, 1.1, 0) elseif scene == 3 then kburst(6, 0, 0.9, 8) end end
function on_snare() if scene == 2 then newring(64, 64, 9, 1.6, 1) elseif scene == 3 then kburst(12, 1, 1.4, 9) end end
function on_beat() end
function on_lead(p)
  local c = ({ 5, 8, 13, 10, 7, 12 })[(p % 6) + 1]
  if scene == 0 then
    local x = 8 + (p % 12) * 10
    for i = 1, 3 do addp(1, x, 40 + rnd(20), rnd(1) - 0.5, -0.4 - rnd(0.6), 40, c) end
  elseif scene == 2 then newring(10 + (p % 14) * 8, 40 + ((p * 7) % 40), c, 1.2, 1)
  elseif scene == 3 then kburst(3, 2, 1.0, c) end
end
function on_arp(p)
  if scene == 0 then
    addp(1, 10 + (p * 11) % 110, 30 + rnd(30), 0, -0.3, 30, 9)
  elseif scene == 3 then kburst(2, 3, 0.7, 8) end
end
function on_note(k, x, y)
  local c = KC[k]
  if scene == 0 then
    for i = 1, 8 do addp(1, x + rnd(8) - 4, y, rnd(1.2) - 0.6, -0.6 - rnd(1.2), 40 + rndi(0, 20), c) end
    addp(2, x, 30 + rnd(20), 0, -0.2, 50, c)
  elseif scene == 1 then
    warpboost = 0.06
    ringw[#ringw + 1] = { r = 2, c = c, life = 40 }
    for i = 1, 10 do local a = rnd(6.28) addp(1, 64, 64, cos(a) * (1 + rnd(2)), sin(a) * (1 + rnd(2)), 24, c) end
  elseif scene == 2 then
    newring(x, y, c, 1.0, 2)
    for i = 1, 6 do local a = rnd(6.28) addp(1, x, y, cos(a) * 1.2, sin(a) * 1.2, 20, 9) end
  else
    kburst(10, 4, 1.2, c)
  end
end

---------------------------------------------------------------- scene 0 : aurora curtains
AURP = { { 3, 4, 5 }, { 2, 13, 10 }, { 6, 7, 8 }, { 3, 7, 13 } }
astars = {} ridge = {}
function aur_init()
  for i = 1, 56 do astars[i] = { x = rnd(128), y = rnd(96), p = rndi(0, 40) } end
  for i = 0, 63 do ridge[i] = 6 + 5 * sin(i * 0.21) + 3 * sin(i * 0.57 + 1) + 2 * sin(i * 1.3) end
end
function aur_draw()
  cls(0)
  glow_build()
  for y = 24, 31 do if y % 2 == 0 then line(0, y, 127, y, 1) end end
  rectf(0, 32, 128, 44, 1)
  for y = 76, 83 do if y % 2 == 0 then line(0, y, 127, y, 2) end end
  rectf(0, 84, 128, 18, 2)
  for _, s in ipairs(astars) do
    local tw = (T + s.p) % 50
    px(s.x, s.y, tw < 3 and 9 or (s.y > 60 and 15 or 7))
  end
  local t = T * 0.012
  for k = 1, 4 do
    local pl = AURP[(chord + k) % 4 + 1]
    local base = 26 + k * 12 + sin(t * 0.5 + k) * 4
    local boost = kickv * 4 + leadv * 5 + bassv * 2
    local c1, c2, c3 = pl[1], pl[2], pl[3]
    for i = 0, 42 do
      local x = i * 3
      local w = sin(x * 0.04 + t * 7 + k * 1.7) * 10 + sin(x * 0.09 - t * 5 + k) * 5
      local y = base + w
      local g = garr[i]
      local h = 8 + k * 1.5 + boost + sin(x * 0.13 + t * 8 + k * 2) * 4 + ((i * 7) % 5) * 1.8 + g * 22
      rectf(x, y - h, 3, h * 0.6, c1)
      rectf(x, y - h * 0.4, 3, h * 0.4 + 1, c2)
      rectf(x, y - 2, 3, 3 + g * 3, c3)
    end
  end
  -- iceberg ridge and frozen floor
  for i = 0, 63 do rectf(i * 2, 102 - ridge[i], 2, ridge[i] + 1, 0) end
  rectf(0, 102, 128, 26, 1)
  local pl = AURP[chord % 4 + 1]
  for i = 0, 15 do
    local x = (i * 37 + T * 0.3) % 140 - 8
    local y = 105 + (i * 13) % 20
    line(x, y, x + 4 + i % 5, y, (i + T // 20) % 3 == 0 and pl[2] or 2)
  end
  spr(0, 60, 95 + 0)
  if beatv > 0.5 then px(63, 94, 9) end
end

---------------------------------------------------------------- scene 1 : starfield warp
wst = {} ringw = {}
warpboost = 0
WC = { { 7, 8, 9 }, { 13, 9, 8 }, { 5, 8, 9 }, { 10, 9, 7 } }
function warp_init()
  for i = 1, 130 do wst[i] = { x = rnd(2) - 1, y = rnd(2) - 1, z = 0.05 + rnd(0.95), c = rndi(1, 3) } end
end
function warp_update()
  warpboost = warpboost * 0.92
  local spd = 0.011 + warpboost
  for _, s in ipairs(wst) do
    s.pz = s.z
    s.z = s.z - spd * (0.4 + s.z)
    if s.z <= 0.03 then s.x = rnd(2) - 1 s.y = rnd(2) - 1 s.z = 1 s.pz = 1 end
  end
  for i = #ringw, 1, -1 do
    local r = ringw[i]
    r.r = r.r + 3.5 r.life = r.life - 1
    if r.life <= 0 then table.remove(ringw, i) end
  end
end
function warp_draw()
  cls(0)
  local pl = WC[chord % 4 + 1]
  -- tunnel rings
  for i = 0, 6 do
    local z = ((T * 0.008 + i / 7) % 1)
    local r = 4 + 90 * z * z
    circ(64, 64, r, z > 0.7 and 2 or 1)
  end
  circf(64, 64, 6 + beatv * 4, 1)
  circ(64, 64, 8 + beatv * 6 + kickv * 6, pl[1])
  circf(64, 64, 2 + kickv * 4, pl[3])
  for _, s in ipairs(wst) do
    local sx, sy = 64 + s.x / s.z * 30, 64 + s.y / s.z * 30
    local qz = s.z + (s.pz - s.z) * 7
    local px_, py_ = 64 + s.x / qz * 30, 64 + s.y / qz * 30
    if sx < -4 or sx > 132 or sy < -4 or sy > 132 then s.z = 0.01
    else
      local c = s.z < 0.25 and 9 or (s.z < 0.5 and pl[s.c] or 15)
      line(px_, py_, sx, sy, c)
    end
  end
  for _, r in ipairs(ringw) do
    circ(64, 64, r.r, r.c) circ(64, 64, r.r - 2, r.life > 20 and 9 or r.c)
  end
  -- pulses shoot coloured streaks
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0 then
      local ang = p.k * 1.047 + p.t * 0.02
      local r0, r1 = 6 + p.t * 1.2, 14 + p.t * 2.2
      line(64 + cos(ang) * r0, 64 + sin(ang) * r0, 64 + cos(ang) * r1, 64 + sin(ang) * r1, p.col)
      line(64 - cos(ang) * r0, 64 - sin(ang) * r0, 64 - cos(ang) * r1, 64 - sin(ang) * r1, p.col)
    end
  end
end

---------------------------------------------------------------- scene 2 : ripples on ice
rings = {}
flk = {}
function ripple_init()
  for i = 1, 24 do flk[i] = { x = rnd(128), y = rnd(128), s = 0.2 + rnd(0.4) } end
end
function newring(x, y, c, vr, kind)
  if #rings > 22 then table.remove(rings, 1) end
  rings[#rings + 1] = { x = x, y = y, r = 1, vr = vr, c = c, kind = kind }
end
function ripple_update()
  for i = #rings, 1, -1 do
    local r = rings[i]
    r.r = r.r + r.vr
    if r.r > 80 then table.remove(rings, i) end
  end
  for _, f in ipairs(flk) do
    f.y = f.y + f.s
    if f.y > 128 then f.y = 0 f.x = rnd(128) end
  end
end
function ripple_draw()
  cls(1)
  rectf(0, 0, 128, 128, 1)
  -- frozen lake cracks and moon
  circf(98, 30, 14 + beatv * 2, 2)
  circf(98, 30, 9, 6)
  circf(96, 28, 6, 8)
  line(10, 90, 40, 80, 2) line(40, 80, 44, 60, 2) line(44, 60, 70, 56, 2) line(80, 110, 110, 100, 2) line(110, 100, 120, 80, 2)
  line(5, 40, 20, 50, 2) line(20, 50, 28, 70, 2)
  for _, r in ipairs(rings) do
    local f = 1 - r.r / 80
    local c = r.c
    circ(r.x, r.y, r.r, f > 0.4 and c or 6)
    if r.r > 4 then circ(r.x, r.y, r.r - 3, f > 0.5 and 9 or 7) end
    if r.r > 9 and f > 0.3 then circ(r.x, r.y, r.r - 6, 8) end
  end
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0.5 then circf(p.x, p.y, 2, 9) end
  end
  for _, f in ipairs(flk) do px(f.x + sin(T * 0.03 + f.y) * 3, f.y, f.s > 0.4 and 9 or 15) end
end

---------------------------------------------------------------- scene 3 : prism kaleidoscope
kp = {}
ka = 0
function kburst(n, kind, spd, c)
  for i = 1, n do
    if #kp > 52 then table.remove(kp, 1) end
    kp[#kp + 1] = { r = 2, a = rnd(6.28), vr = spd * (0.5 + rnd(0.8)), va = (rnd(1) - 0.5) * 0.06, c = c or 9, sz = kind == 1 and 2 or (kind == 4 and 2 or 1), life = 70 + rndi(0, 30) }
  end
end
function prism_update()
  ka = ka + 0.004 + kickv * 0.02 + leadv * 0.01
  for i = #kp, 1, -1 do
    local p = kp[i]
    p.r = p.r + p.vr p.a = p.a + p.va + 0.01 p.life = p.life - 1
    if p.life <= 0 or p.r > 90 then table.remove(kp, i) end
  end
end
function prism_draw()
  cls(0)
  local pl = WC[chord % 4 + 1]
  -- radial spokes
  for i = 0, 11 do
    local a = ka * 2 + i * 0.5236
    local r1 = 60 + sin(T * 0.03 + i) * 8
    line(64 + cos(a) * 12, 64 + sin(a) * 12, 64 + cos(a) * r1, 64 + sin(a) * r1, i % 2 == 0 and 1 or 2)
  end
  for i = 1, 4 do circ(64, 64, i * 14 + beatv * 3 * (5 - i) * 0.3, i % 2 == 0 and 2 or 1) end
  for _, p in ipairs(kp) do
    local f = p.life / 100
    local c = f > 0.25 and p.c or 15
    local pa, pr = p.a - (p.va + 0.01) * 3, max(0, p.r - p.vr * 3)
    local a, a2, b, b2 = p.a + ka, -p.a + ka, pa + ka, -pa + ka
    local x1, y1, u1, v1 = cos(a) * p.r, sin(a) * p.r, cos(b) * pr, sin(b) * pr
    local x2, y2, u2, v2 = cos(a2) * p.r, sin(a2) * p.r, cos(b2) * pr, sin(b2) * pr
    for i = 0, 5 do
      line(64 + u1, 64 + v1, 64 + x1, 64 + y1, c) line(64 + u2, 64 + v2, 64 + x2, 64 + y2, c)
      if p.sz == 2 then px(64 + x1, 64 + y1, 9) px(64 + x2, 64 + y2, 9) end
      x1, y1 = x1 * 0.5 - y1 * 0.866, x1 * 0.866 + y1 * 0.5
      u1, v1 = u1 * 0.5 - v1 * 0.866, u1 * 0.866 + v1 * 0.5
      x2, y2 = x2 * 0.5 - y2 * 0.866, x2 * 0.866 + y2 * 0.5
      u2, v2 = u2 * 0.5 - v2 * 0.866, u2 * 0.866 + v2 * 0.5
    end
  end
  -- mandala heart
  local r = 5 + kickv * 5 + bassv * 2
  for i = 0, 5 do
    local a = ka * 3 + i * 1.0472
    circf(64 + cos(a) * r, 64 + sin(a) * r, 2 + beatv, pl[(i % 3) + 1])
  end
  circf(64, 64, 3 + kickv * 2, 9)
end

---------------------------------------------------------------- HUD
function pads()
  local x0 = 64 - 3 * 14
  for i = 1, 6 do
    local x = x0 + (i - 1) * 14 + 1
    local y = 116
    local on = nv[i]
    rectf(x, y, 12, 10, on > 0.3 and KC[i] or 1)
    rect(x, y, 12, 10, on > 0.3 and 9 or 15)
    local lab = KN[i]
    text(lab, x + 6 - textw(lab) // 2, y + 2, on > 0.3 and 1 or KC[i])
  end
end
function hud()
  pads()
  -- scene label
  if labelt > 0 then
    local s = SCENES[scene + 1]
    local c = labelt > 20 or T % 4 < 2
    if c then ctext(s, 4, 9) ctext(KEYSN[scene + 1], 12, 15) end
  end
  -- help line, visible at the start and again when idle
  local idle = T - lastplay
  if T < 600 or idle > 600 then
    ctext("ARROWS A B PLAY  START SCENE", 105, 8)
  end
  -- title overlay
  if T < 200 and (T < 170 or T % 4 < 2) then
    big("AURORA", 64 - bigw("AURORA", 3) // 2, 30, { 9, 9, 8, 8, 7 }, 3, 1)
    big("SYNTH", 64 - bigw("SYNTH", 3) // 2, 50, { 13, 13, 5, 5, 4 }, 3, 1)
  end
  -- scene wipe
  if trans > 0 then
    local w = 128 * trans / 14
    for y = 0, 120, 8 do
      rectf(0, y, w, 4, 1) rectf(128 - w, y + 4, w, 4, 2)
    end
  end
end

---------------------------------------------------------------- main
function init()
  aur_init() warp_init() ripple_init()
  for _, s in ipairs({ "AURORA", "SYNTH" }) do bigprep(s) end
  music(0)
  tref = time()
  lastpos = 0 lastrow = -1
  kburst(4, 0, 0.6, 8)
end
function update()
  T = T + 1
  music_clock()
  for i = 1, 6 do
    if btnp(KEYS[i]) then play(i) end
    nv[i] = max(0, nv[i] - 0.06)
  end
  if btnp(START) then
    scene = (scene + 1) % NS
    trans = 14 labelt = 90
    sfx(41, 3)
    ps = {} ringw = {}
    if scene == 3 then kburst(8, 0, 0.8, 8) end
  end
  if trans > 0 then trans = trans - 1 end
  if labelt > 0 then labelt = labelt - 1 end
  kickv = kickv * 0.86 snarev = snarev * 0.88 hatv = hatv * 0.8
  bassv = bassv * 0.9 leadv = leadv * 0.92 arpv = arpv * 0.9
  beatv = beatv * 0.9 barv = barv * 0.94
  for i = #pulses, 1, -1 do
    local p = pulses[i]
    p.t = p.t + 1
    if p.t > p.life then table.remove(pulses, i) end
  end
  ps_update()
  if scene == 1 then warp_update() elseif scene == 2 then ripple_update() elseif scene == 3 then prism_update() end
end
function draw()
  if scene == 0 then aur_draw()
  elseif scene == 1 then warp_draw()
  elseif scene == 2 then ripple_draw()
  else prism_draw() end
  ps_draw()
  hud()
end

`.replace(`--SONGDATA--`,h)),e.cart.sfx.forEach(e=>{for(let t=0;t<32;t++){let n=e.steps[t*4+2];n>0&&(e.steps[t*4+2]=Math.min(7,Math.ceil(n*1.3)))}}),e.build()}},{id:`hello`,title:`Hello Ice`,kind:`Starter`,blurb:`The tiniest working cart.`,build:function(){let e=new ey({title:`Hello Ice`,author:`Penguin Suite`});return e.code(String.raw`
local x, y, t = 64, 64, 0
function init() print("hello\tworld") end
function update()
  t = t + 1
  if btn(LEFT) then x = x - 1 end
  if btn(RIGHT) then x = x + 1 end
  if btnp(BTN_A) then sfx(0) end
end
function draw()
  cls(1)
  circf(x, y, 6, BEAK)
  circ(64, 64, 20 + sin(t / 10) * 5, ICE)
  spr(1, x, y)
  text("HELLO\nICE", 4, 4, SNOW)
  music(0)
end
`),e.sprite(1,[`..0000..`,`.000000.`,`.090900.`,`.00AA00.`,`.099990.`,`.099990.`,`..9999..`,`..A..A..`]),e.sfx(0,{speed:4,wave:3,notes:[`C-4`,`E-4`,`G-4`,`C-5`]}),e.instrument(0,{wave:3,vol:12}),e.pattern(0,{ch:[[`C-3`,`...`,`E-3`,`...`,`G-3`,`...`,`OFF`]]}),e.order([0],0),e.build()}}];function n2(e,t=150){let n=new pv(e,{onLog:()=>{},timeLimit:800});try{if(!n.start())return r2(e);let r=null;for(let e=0;e<t;e++){let t=0;if(e>=25&&e<28?t=80:e>=40&&(t=16|(Math.floor(e/35)%2?2:1)),n.setButtons(0,t),!n.runFrame())break;r=e>20?n.snapshot():r}return n.stop(),r||r2(e)}catch{return r2(e)}}function r2(e){let t=new Uint8Array(16384);return t.set(e.gfx),t}function i2(e){return e.label||(e.label=n2(e,120)),e.label}function a2(e,t){let n=1<<e,r=n+1,i=e+1,a=r+1,o=new Map,s=[],c=0,l=0,u=e=>{for(c|=e<<l,l+=i;l>=8;)s.push(c&255),c>>>=8,l-=8};u(n);let d=t[0];for(let s=1;s<t.length;s++){let c=t[s],l=d<<8|c,f=o.get(l);f===void 0?(u(d),a===4096?(u(n),o.clear(),a=r+1,i=e+1):(a>=1<<i&&i++,o.set(l,a++)),d=c):d=f}return u(d),u(r),l>0&&s.push(c&255),s}function o2(e,t=128,n=128,r=3,i=2){let a=t*i,o=n*i,s=[],c=e=>s.push(e&255,e>>8&255);for(let e of`GIF89a`)s.push(e.charCodeAt(0));c(a),c(o),s.push(243,0,0);for(let[e,t,n]of n_)s.push(e,t,n);s.push(33,255,11);for(let e of`NETSCAPE2.0`)s.push(e.charCodeAt(0));s.push(3,1,0,0,0);for(let n of e){s.push(33,249,4,0,r&255,r>>8&255,0,0),s.push(44),c(0),c(0),c(a),c(o),s.push(0);let e;if(i===1)e=n;else{e=new Uint8Array(a*o);for(let r=0;r<o;r++){let o=Math.floor(r/i)*t;for(let t=0;t<a;t++)e[r*a+t]=n[o+Math.floor(t/i)]}}s.push(4);let l=a2(4,e);for(let e=0;e<l.length;e+=255){let t=Math.min(255,l.length-e);s.push(t);for(let n=0;n<t;n++)s.push(l[e+n])}s.push(0)}return s.push(59),Uint8Array.from(s)}var s2=`penguin-console:autosave:v1`,c2=1e3/60,l2=e=>{let t=``;for(let n=0;n<e.length;n+=32768)t+=String.fromCharCode.apply(null,e.subarray(n,n+32768));return btoa(t)},u2=e=>Uint8Array.from(atob(e),e=>e.charCodeAt(0)),d2=new WeakMap,f2=new WeakMap,p2=new WeakMap,m2=new WeakMap,h2=new WeakMap,g2=new WeakMap,_2=new WeakMap,v2=new WeakMap,y2=new WeakMap,b2=new WeakMap,x2=new WeakMap,S2=new WeakMap,C2=new WeakMap,w2=new WeakMap,T2=new WeakMap,E2=new WeakMap,e4=new WeakMap,t4=new WeakMap,n4=new WeakMap,r4=new WeakMap,i4=new WeakMap,a4=new WeakMap,o4=new WeakMap,s4=new WeakMap,c4=new WeakMap,l4=new WeakMap,u4=new WeakMap,$=new class{get cart(){return Y(G(d2,this))}set cart(e){K(G(d2,this),e)}get rev(){return Y(G(f2,this))}set rev(e){K(G(f2,this),e,!0)}get tab(){return Y(G(p2,this))}set tab(e){K(G(p2,this),e,!0)}get running(){return Y(G(m2,this))}set running(e){K(G(m2,this),e,!0)}get paused(){return Y(G(h2,this))}set paused(e){K(G(h2,this),e,!0)}get playMode(){return Y(G(g2,this))}set playMode(e){K(G(g2,this),e,!0)}get error(){return Y(G(_2,this))}set error(e){K(G(_2,this),e,!0)}get logs(){return Y(G(v2,this))}set logs(e){K(G(v2,this),e,!0)}get toasts(){return Y(G(y2,this))}set toasts(e){K(G(y2,this),e,!0)}get modal(){return Y(G(b2,this))}set modal(e){K(G(b2,this),e,!0)}get fileName(){return Y(G(x2,this))}set fileName(e){K(G(x2,this),e,!0)}get dirty(){return Y(G(S2,this))}set dirty(e){K(G(S2,this),e,!0)}get fps(){return Y(G(C2,this))}set fps(e){K(G(C2,this),e,!0)}get audioStatus(){return Y(G(w2,this))}set audioStatus(e){K(G(w2,this),e,!0)}get audioError(){return Y(G(T2,this))}set audioError(e){K(G(T2,this),e,!0)}get muted(){return Y(G(E2,this))}set muted(e){K(G(E2,this),e,!0)}get volume(){return Y(G(e4,this))}set volume(e){K(G(e4,this),e,!0)}get crt(){return Y(G(t4,this))}set crt(e){K(G(t4,this),e,!0)}get hasAutosave(){return Y(G(n4,this))}set hasAutosave(e){K(G(n4,this),e,!0)}get apiOpen(){return Y(G(r4,this))}set apiOpen(e){K(G(r4,this),e,!0)}get gameFocus(){return Y(G(i4,this))}set gameFocus(e){K(G(i4,this),e,!0)}get helpTopic(){return Y(G(a4,this))}set helpTopic(e){K(G(a4,this),e,!0)}get status(){return Y(G(o4,this))}set status(e){K(G(o4,this),e,!0)}get confirm(){return Y(G(s4,this))}set confirm(e){K(G(s4,this),e,!0)}constructor(){St(this,d2,Ti(v_())),St(this,f2,Ti(oa({code:0,gfx:0,map:0,sfx:0,song:0,meta:0,cart:0}))),St(this,p2,Ti(`code`)),St(this,m2,Ti(!1)),St(this,h2,Ti(!1)),St(this,g2,Ti(!1)),St(this,_2,Ti(null)),St(this,v2,Ti(oa([]))),St(this,y2,Ti(oa([]))),St(this,b2,Ti(`start`)),St(this,x2,Ti(``)),St(this,S2,Ti(!1)),St(this,C2,Ti(0)),St(this,w2,Ti(`idle`)),St(this,T2,Ti(``)),St(this,E2,Ti(!1)),St(this,e4,Ti(.8)),St(this,t4,Ti(!1)),St(this,n4,Ti(!1)),St(this,r4,Ti(!1)),St(this,i4,Ti(!1)),St(this,a4,Ti(`keys`)),St(this,o4,Ti(`Ready.`)),St(this,s4,Ti(null)),N(this,`clipboardNote`,``),N(this,`audio`,new xv),N(this,`machine`,null),N(this,`histories`,{}),N(this,`canvases`,new Set),N(this,`keys`,new Set),N(this,`vpad`,[0,0]),N(this,`raf`,0),N(this,`acc`,0),N(this,`last`,0),N(this,`fpsCount`,0),N(this,`fpsT`,0),N(this,`img`,null),N(this,`u32`,null),N(this,`logId`,1),N(this,`autosaveTimer`,0),N(this,`labelTimer`,0),St(this,c4,Ti(!1)),St(this,l4,Ti(0)),N(this,`recFrames`,null),N(this,`screenEl`,null),St(this,u4,Ti(null)),N(this,`gotoN`,0),this.audio.onStatus=(e,t)=>{this.audioStatus=e,this.audioError=t||``},this.audio.setCart(this.cart);try{this.hasAutosave=!!localStorage.getItem(s2)}catch{this.hasAutosave=!1}}toast(e,t=`info`,n=4200){let r=this.logId++;this.toasts.push({id:r,text:e,kind:t}),setTimeout(()=>{this.toasts=this.toasts.filter(e=>e.id!==r)},n),t===`error`&&this.log(`error`,e)}log(e,t,n=0){this.logs.push({id:this.logId++,level:e,text:String(t),line:n,t:Math.floor((this.machine?this.machine.frames:0)/6)/10}),this.logs.length>400&&this.logs.splice(0,this.logs.length-400)}clearLogs(){this.logs=[],this.error=null}touch(e=`meta`){this.rev[e]++,this.dirty=!0,clearTimeout(this.autosaveTimer),this.autosaveTimer=setTimeout(()=>this.autosave(),1500)}autosave(){try{localStorage.setItem(s2,l2(w_(this.cart))),this.hasAutosave=!0}catch(e){this._warnedStorage||(this._warnedStorage=!0,this.toast(`Auto-save to browser storage failed (`+e.message+`). Use File > Save to keep your work.`,`warn`,7e3))}}restoreAutosave(){try{let e=localStorage.getItem(s2);return e?(this.setCart(T_(u2(e)),`restored.png`,!1),this.toast(`Restored your last session.`,`ok`),!0):!1}catch(e){return this.toast(`Could not restore the last session: `+e.message,`error`),!1}}setCart(e,t=``,n=!0){this.stop(),this.cart=e,this.audio.setCart(e),this.fileName=t,this.dirty=!1,this.error=null;for(let e in this.rev)this.rev[e]++;for(let e of Object.values(this.histories))e.reset()}newCart(){let e=v_();this.setCart(e,``),this.tab=`code`,this.modal=null,this.toast(`New empty cart. Press F5 to run.`)}loadDemo(e){let t=t2.find(t=>t.id===e);if(t)try{let e=t.build();this.setCart(e,``),this.tab=`code`,this.modal=null,this.log(`info`,`Loaded demo "${t.title}" (${t.kind}).`),this.status=`Loaded demo ${t.title}`,i2(e)}catch(e){this.toast(`Could not load demo: `+e.message,`error`)}}askConfirm(e,t,n,r=`Discard changes`){this.confirm={title:e,text:t,onOk:n,okLabel:r}}guardDirty(e){if(!this.dirty)return e();this.askConfirm(`Unsaved changes`,`The current cart has changes that have not been saved to a file. Continue anyway?`,e)}safeName(){return(this.cart.title||`cart`).toLowerCase().replace(/[^a-z0-9]+/g,`-`).replace(/^-|-$/g,``)||`cart`}async savePng(){try{i2(this.cart);let e=await wv(await s1(this.cart),this.safeName()+`.pgn.png`,[{description:`Penguin Console cartridge (PNG)`,accept:{"image/png":[`.png`]}}]);if(!e){this.status=`Save cancelled.`;return}this.fileName=e.name,this.dirty=!1,this.toast(e.how===`picker`?`Saved cartridge ${e.name}`:`Downloaded ${e.name} (browser download${Sv()?``:`; file picker needs https`})`,`ok`)}catch(e){this.toast(`Save failed: `+e.message,`error`)}}async saveBin(){try{let e=w_(this.cart),t=await wv(new Blob([e],{type:`application/octet-stream`}),this.safeName()+`.pgn`,[{description:`Penguin Console binary cart`,accept:{"application/octet-stream":[`.pgn`]}}]);t&&this.toast(`Saved ${t.name} (${e.length} bytes)`,`ok`)}catch(e){this.toast(`Save failed: `+e.message,`error`)}}async exportLua(){try{let e=await wv(new Blob([this.cart.code],{type:`text/plain`}),this.safeName()+`.lua`,[{description:`Lua source`,accept:{"text/plain":[`.lua`,`.txt`]}}]);e&&this.toast(`Exported code to ${e.name}`,`ok`)}catch(e){this.toast(`Export failed: `+e.message,`error`)}}async openCart(){try{let e=await Tv(`.png,.pgn,.lua,.txt`,[{description:`Cartridge or Lua`,accept:{"image/png":[`.png`],"application/octet-stream":[`.pgn`],"text/plain":[`.lua`,`.txt`]}}]);if(!e){this.status=`Open cancelled.`;return}await this.loadBytes(e.name,e.bytes)}catch(e){this.toast(`Open failed: `+e.message,`error`)}}async loadBytes(e,t){try{if(/\.(lua|txt)$/i.test(e)&&(t[0]!==80||t[1]!==71)){let n=new TextDecoder().decode(t),r=this.cart;r.code=n,this.touch(`code`),this.rev.cart++,this.histories.code?.reset(),this.modal=null,this.toast(`Imported Lua code from ${e}`,`ok`);return}let n=await l1(t);this.setCart(n,e),this.modal=null,this.toast(`Loaded cartridge "${n.title}" from ${e}`,`ok`)}catch(t){this.toast(`Cannot load ${e}: ${t.message}`,`error`,7e3)}}async screenshot(){if(!this.machine){this.toast(`Run a cart first, then take a screenshot.`,`warn`);return}let e=this.machine.snapshot(),t=document.createElement(`canvas`);t.width=512,t.height=512;let n=t.getContext(`2d`);n.imageSmoothingEnabled=!1;let r=n.createImageData(128,128);for(let t=0;t<16384;t++){let n=n_[e[t]];r.data[t*4]=n[0],r.data[t*4+1]=n[1],r.data[t*4+2]=n[2],r.data[t*4+3]=255}let i=document.createElement(`canvas`);i.width=128,i.height=128,i.getContext(`2d`).putImageData(r,0,0),n.drawImage(i,0,0,512,512);let a=await wv(await new Promise(e=>t.toBlob(e,`image/png`)),this.safeName()+`-screenshot.png`,[{description:`PNG image`,accept:{"image/png":[`.png`]}}]);a&&this.toast(`Screenshot saved: `+a.name,`ok`)}captureLabel(){this.machine?(this.cart.label=this.machine.snapshot(),this.dirty=!0,this.toast(`Cartridge label captured from the screen.`,`ok`)):this.toast(`Run the cart, then press F7 to use the current frame as its cartridge label.`,`warn`)}envNote(){return Cv()}undo(){let e=this.histories[this.tab];e&&!e.undo()&&(this.status=`Nothing to undo.`)}redo(){let e=this.histories[this.tab];e&&!e.redo()&&(this.status=`Nothing to redo.`)}register(e,t){this.histories[e]=t}registerCanvas(e){let t={cv:e,ctx:e.getContext(`2d`)};return this.canvases.add(t),this.blit(),()=>this.canvases.delete(t)}blit(){this.img||(this.img=new ImageData(128,128),this.u32=new Uint32Array(this.img.data.buffer)),this.machine&&this.machine.toRGBA(this.u32);for(let e of this.canvases)e.ctx.putImageData(this.img,0,0)}clearScreen(){this.img||(this.img=new ImageData(128,128),this.u32=new Uint32Array(this.img.data.buffer)),this.u32.fill(0xff1f0e0a);for(let e of this.canvases)e.ctx.putImageData(this.img,0,0)}run(){this.stop(!0),this.error=null,!this.audio.ensure()&&this.audio.error&&this.log(`warn`,this.audio.error),this.audio.setCart(this.cart),this.audio.synth.stopAll();let e=`penguin-console:data:`+this.cart.title,t=new pv(this.cart,{synth:this.audio.synth,store:{load:()=>{try{return JSON.parse(localStorage.getItem(e))}catch{return null}},save:t=>{try{localStorage.setItem(e,JSON.stringify(t))}catch{}}},onLog:(e,t)=>this.log(e,t)});return this.machine=t,this.log(`info`,`▶ running "${this.cart.title}"`),t.start()?(this.running=!0,this.paused=!1,this.acc=0,this.last=performance.now(),this.fpsT=this.last,this.fpsCount=0,this.status=`Running. Esc stops, Alt+Enter toggles full-screen play.`,this.playMode||queueMicrotask(()=>this.focusScreen()),this.raf=requestAnimationFrame(e=>this.loop(e)),clearTimeout(this.labelTimer),this.cart.label||(this.labelTimer=setTimeout(()=>{this.machine===t&&this.running&&!this.cart.label&&(this.cart.label=t.snapshot())},2500)),!0):(this.reportError(t.error),this.running=!1,this.blit(),!1)}reportError(e){if(e){this.error=e,this.log(`error`,(e.line?`line ${e.line}: `:``)+e.message,e.line);for(let t of e.trace||[])this.log(`trace`,t,0);this.status=`Error: `+e.message,this.toast(`Runtime error: `+e.message,`warn`,3500)}}stop(e=!1){cancelAnimationFrame(this.raf);let t=this.running;this.running=!1,this.paused=!1,clearTimeout(this.labelTimer),this.machine&&this.machine.stop(),this.audio.synth.stopAll(),t&&!e&&(this.log(`info`,`■ stopped`),this.status=`Stopped.`)}togglePause(){if(this.running){this.paused=!this.paused,this.last=performance.now();let e=this.audio.ctx;this.audio.userSuspended=this.paused;try{e&&(this.paused?e.suspend():e.resume())}catch{}}}loop(e){if(!this.running||(this.raf=requestAnimationFrame(e=>this.loop(e)),this.paused))return;this.acc+=Math.min(e-this.last,100),this.last=e;let t=0,n=this.machine;for(;this.acc>=16.166666666666668&&t<3;)if(this.acc-=c2,t++,this.pollInput(n),!n.runFrame()){this.blit();let e=this.running;this.running=!1,cancelAnimationFrame(this.raf),this.audio.synth.stopAll(),n.error?this.reportError(n.error):e&&(this.log(`info`,`cart called quit()`),this.status=`Cart finished.`);return}this.acc>c2*2&&(this.acc=0),t>0&&(this.blit(),this.fpsCount+=t,this.recording&&this.recFrames&&!(n.frames&1)&&(this.recFrames.push(n.snapshot()),this.recSecs=this.recFrames.length/30,this.recFrames.length>=600&&this.finishRecord())),e-this.fpsT>=1e3&&(this.fps=Math.round(this.fpsCount*1e3/(e-this.fpsT)),this.fpsCount=0,this.fpsT=e)}keyMask(e){let t=this.keys,n=e===0?[[`ArrowLeft`],[`ArrowRight`],[`ArrowUp`],[`ArrowDown`],[`KeyZ`,`KeyC`,`Space`],[`KeyX`,`KeyV`],[`Enter`]]:[[`KeyA`],[`KeyD`],[`KeyW`],[`KeyS`],[`KeyF`],[`KeyG`],[`KeyH`]],r=0;return n.forEach((e,n)=>{e.some(e=>t.has(e))&&(r|=1<<n)}),r}padMask(e){if(!e)return 0;let t=e.buttons,n=e.axes,r=e=>t[e]&&(t[e].pressed||t[e].value>.5),i=0;return(r(14)||(n[0]||0)<-.5)&&(i|=1),(r(15)||(n[0]||0)>.5)&&(i|=2),(r(12)||(n[1]||0)<-.5)&&(i|=4),(r(13)||(n[1]||0)>.5)&&(i|=8),(r(0)||r(2))&&(i|=16),(r(1)||r(3))&&(i|=32),(r(9)||r(8))&&(i|=64),i}pollInput(e){let t=[];try{t=navigator.getGamepads?Array.from(navigator.getGamepads()).filter(Boolean):[]}catch{t=[]}this.padCount=t.length;let n=this.playMode||this.gameFocus;for(let r=0;r<2;r++){let i=this.vpad[r]|this.padMask(t[r]);n&&(i|=this.keyMask(r)),e.setButtons(r,i)}this.mouseInfo&&(e.mouseState=this.mouseInfo)}isGameKey(e){return[`ArrowLeft`,`ArrowRight`,`ArrowUp`,`ArrowDown`,`KeyZ`,`KeyX`,`KeyC`,`KeyV`,`Space`,`Enter`,`KeyA`,`KeyD`,`KeyW`,`KeyS`,`KeyF`,`KeyG`,`KeyH`].includes(e)}setVpad(e,t,n){n?this.vpad[e]|=1<<t:this.vpad[e]&=~(1<<t)}async enterPlay(){!this.running&&!this.error&&this.run(),this.playMode=!0;try{document.documentElement.requestFullscreen&&!document.fullscreenElement&&await document.documentElement.requestFullscreen()}catch(e){this.toast(`Browser full-screen was refused (`+(e&&e.message?e.message:`unsupported`)+`); using a full-window view instead.`,`warn`)}}async exitPlay(){this.playMode=!1;try{document.fullscreenElement&&await document.exitFullscreen()}catch{}}togglePlay(){this.playMode?this.exitPlay():this.enterPlay()}get recording(){return Y(G(c4,this))}set recording(e){K(G(c4,this),e,!0)}get recSecs(){return Y(G(l4,this))}set recSecs(e){K(G(l4,this),e,!0)}toggleRecord(){this.recording?this.finishRecord():this.running?(this.recFrames=[],this.recording=!0,this.recSecs=0,this.status=`Recording GIF… press F9 again to stop and save.`):this.toast(`Run a cart first, then press F9 to record a GIF (up to 20 s).`,`warn`)}async finishRecord(){let e=this.recFrames;if(this.recording=!1,this.recFrames=null,!e||e.length<2)this.toast(`Recording too short, nothing saved.`,`warn`);else try{let t=o2(e,128,128,3,2),n=await wv(new Blob([t],{type:`image/gif`}),this.safeName()+`.gif`,[{description:`GIF animation`,accept:{"image/gif":[`.gif`]}}]);n&&this.toast(`Saved ${n.name} (${e.length} frames, ${(t.length/1024).toFixed(0)} KB)`,`ok`)}catch(e){this.toast(`GIF export failed: `+e.message,`error`)}}focusScreen(){try{this.screenEl?.focus({preventScroll:!0})}catch{}}refocus(){document.activeElement&&document.activeElement===this.screenEl&&(document.activeElement.blur(),window.dispatchEvent(new Event(`pc-refocus`)))}get goto(){return Y(G(u4,this))}set goto(e){K(G(u4,this),e,!0)}gotoLine(e){this.tab=`code`,this.goto={line:e,n:++this.gotoN}}cloneCart(){return y_(this.cart)}},d4=ad(`<rect width="1" height="1"></rect>`),f4=ad(`<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"></svg>`);function p4(e,t){ht(t,!0);let n=ih(t,`size`,3,32),r=[`................`,`.....bbbbbb.....`,`....bbbbbbbb....`,`...bbbbbbbbbb...`,`...bbwwbbwwbb...`,`...bbwkbbwkbb...`,`...bbbyyyybbb...`,`..bbbbyyyybbbb..`,`.bbbbwwwwwwbbbb.`,`.bbbwwwwwwwwbbb.`,`.bbbwwwwwwwwbbb.`,`..bbwwwwwwwwbb..`,`...bbwwwwwwbb...`,`....bwwwwwwb....`,`....ee....ee....`,`...eeee..eeee...`],i={b:`#1f45a8`,w:`#f5f7ff`,k:`#0a0e1f`,y:`#f4c34d`,e:`#ef8a38`},a=[];r.forEach((e,t)=>[...e].forEach((e,n)=>{i[e]&&a.push({x:n,y:t,f:i[e]})}));var o=f4();ap(o,21,()=>a,wf,(e,t)=>{var n=d4();as(()=>{sm(n,`x`,Y(t).x),sm(n,`y`,Y(t).y),sm(n,`fill`,Y(t).f)}),Z(e,n)}),H(o),as(()=>{sm(o,`width`,n()),sm(o,`height`,n())}),Z(e,o),gt()}var m4=rd(`<div class="sep svelte-1kzoi4f"></div>`),h4=rd(`<span class="kbd"> </span>`),g4=rd(`<button class="item svelte-1kzoi4f" role="menuitem"><span class="il"> </span> <!></button>`),_4=rd(`<div class="drop svelte-1kzoi4f" role="menu"></div>`),v4=rd(`<div class="menu svelte-1kzoi4f"><button aria-haspopup="menu"> </button> <!></div>`);function y4(e,t){ht(t,!0);let n=ih(t,`isOpen`,3,!1),r=ih(t,`anyOpen`,3,!1),i;var a=v4();bu(`pointerdown`,la,function(e){n()&&i&&!i.contains(e.target)&&t.onclose?.()});var o=q(a);let s;var c=_a(o,!0),l=J(o,2),u=e=>{var n=_4();ap(n,21,()=>t.items,wf,(e,n)=>{var r=od(),i=ga(r),a=e=>{Z(e,m4())},o=e=>{var r=g4(),i=q(r),a=_a(i,!0),o=J(i,2),s=e=>{var t=h4(),r=_a(t,!0);as(()=>Q(r,Y(n).shortcut)),Z(e,t)};hf(o,e=>{Y(n).shortcut&&e(s)}),H(r),as(()=>{r.disabled=Y(n).disabled,sm(r,`title`,Y(n).hint||``),Q(a,Y(n).label)}),X(`click`,r,()=>function(e){t.onclose?.(),!e.disabled&&e.action&&e.action()}(Y(n))),Z(e,r)};hf(i,e=>{Y(n).sep?e(a):e(o,-1)}),Z(e,r)}),H(n),Z(e,n)};hf(l,e=>{n()&&e(u)}),H(a),Tm(a,e=>i=e,()=>i),as(()=>{s=pp(o,1,`mbtn pix svelte-1kzoi4f`,null,s,{open:n()}),sm(o,`aria-expanded`,n()),Q(c,t.label)}),X(`click`,o,()=>t.ontoggle?.()),bu(`pointerenter`,o,()=>{r()&&!n()&&t.onhover?.()}),Z(e,a),gt()}xu([`click`]),ot=!0;var b4=rd(`<div class="scan svelte-1c97q1e"></div>`),x4=rd(`<div class="msg svelte-1c97q1e"><b class="pix">Paused</b></div>`),S4=rd(`<div class="msg err svelte-1c97q1e"><b class="pix">Error</b> <span> </span></div>`),C4=rd(`<div class="msg idle svelte-1c97q1e"><b class="pix">Press F5 to run</b></div>`),w4=rd(`<div class="hint pix svelte-1c97q1e">click here for keyboard</div>`),T4=rd(`<div tabindex="0" role="application" aria-label="Game screen (click to focus keyboard)"><canvas width="128" height="128" aria-label="Penguin Console display" class="svelte-1c97q1e"></canvas> <!> <!> <!> <!></div>`);function E4(e,t){ht(t,!0);let n=ih(t,`overlay`,3,!1),r,i;ah(()=>{let e=$.registerCanvas(r);return n()||($.screenEl=i),$.machine||$.clearScreen(),n()&&i.focus(),e});function a(e){let t=r.getBoundingClientRect();$.mouseInfo={x:Math.max(0,Math.min(127,Math.floor((e.clientX-t.left)/t.width*128))),y:Math.max(0,Math.min(127,Math.floor((e.clientY-t.top)/t.height*128))),b:(e.buttons&1?1:0)|(e.buttons&2?2:0)|(e.buttons&4?4:0)}}var o=T4();let s;var c=q(o);Tm(c,e=>r=e,()=>r);var l=J(c,2),u=e=>{Z(e,b4())};hf(l,e=>{$.crt&&e(u)});var d=J(l,2),f=e=>{Z(e,x4())};hf(d,e=>{$.paused&&e(f)});var p=J(d,2),m=e=>{var t=S4(),n=_a(J(q(t),2));H(t),as(()=>Q(n,`${$.error.line?`line `+$.error.line+`: `:``}${$.error.message??``}`)),Z(e,t)},h=e=>{Z(e,C4())};hf(p,e=>{$.error&&!$.running?e(m):!$.running&&!$.machine&&e(h,1)});var g=J(p,2),_=e=>{Z(e,w4())};hf(g,e=>{$.running&&!$.gameFocus&&!n()&&e(_)}),H(o),Tm(o,e=>i=e,()=>i),as(()=>s=pp(o,1,`screen svelte-1c97q1e`,null,s,{overlay:n(),crt:$.crt})),bu(`focus`,o,()=>$.gameFocus=!0),bu(`blur`,o,()=>$.gameFocus=!1),X(`pointerdown`,o,e=>{i.focus(),a(e)}),X(`pointermove`,o,a),X(`pointerup`,o,a),X(`contextmenu`,o,e=>e.preventDefault()),Z(e,o),gt()}xu([`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var e3=rd(`<div class="empty svelte-1oe9zjv">print("hello") output and errors appear here.</div>`),t3=rd(`<button><i class="svelte-1oe9zjv"> </i><span> </span></button>`),n3=rd(`<div><i class="svelte-1oe9zjv"> </i><span> </span></div>`),r3=rd(`<div class="console panel svelte-1oe9zjv"><div class="head svelte-1oe9zjv"><span class="label">Console</span> <span class="spacer svelte-1oe9zjv"></span> <button class="btn small" title="Clear console">Clear</button></div> <div class="lines svelte-1oe9zjv" role="log" aria-live="polite"><!> <!></div></div>`);function i3(e,t){ht(t,!0);let n;Eo(()=>{$.logs.length,n&&queueMicrotask(()=>{n.scrollTop=n.scrollHeight})});let r={error:`✖`,warn:`▲`,info:`•`,log:`›`,trace:` `};var i=r3(),a=q(i),o=J(q(a),4);H(a);var s=J(a,2),c=q(s),l=e=>{Z(e,e3())};hf(c,e=>{$.logs.length===0&&e(l)}),ap(J(c,2),17,()=>$.logs,e=>e.id,(e,t)=>{var n=od(),i=ga(n),a=e=>{var n=t3(),i=q(n),a=_a(i,!0),o=_a(J(i),!0);H(n),as(()=>{pp(n,1,`line ${Y(t).level??``} link`,`svelte-1oe9zjv`),sm(n,`title`,`Jump to line ${Y(t).line??``}`),Q(a,r[Y(t).level]),Q(o,Y(t).text)}),X(`click`,n,()=>$.gotoLine(Y(t).line)),Z(e,n)},o=e=>{var n=n3(),i=q(n),a=_a(i,!0),o=_a(J(i),!0);H(n),as(()=>{pp(n,1,`line ${Y(t).level??``}`,`svelte-1oe9zjv`),Q(a,r[Y(t).level]??`•`),Q(o,Y(t).text)}),Z(e,n)};hf(i,e=>{Y(t).line?e(a):e(o,-1)}),Z(e,n)}),H(s),Tm(s,e=>n=e,()=>n),H(i),X(`click`,o,()=>$.clearLogs()),Z(e,i),gt()}xu([`click`]);var a3=rd(`<div aria-label="On-screen controller"><div class="dpad svelte-kr3cc3"><button>▲</button> <button>◀</button> <button>▶</button> <button>▼</button> <i class="svelte-kr3cc3"></i></div> <div class="mid"><button>Start</button></div> <div class="ab svelte-kr3cc3"><button>B</button> <button>A</button></div></div>`);function o3(e,t){ht(t,!0);let n=ih(t,`player`,3,0),r=ih(t,`big`,3,!1);function i(e,t,r){r?.preventDefault(),$.setVpad(n(),e,t)}let a=e=>({onpointerdown:t=>{t.currentTarget.setPointerCapture?.(t.pointerId),i(e,!0,t)},onpointerup:t=>i(e,!1,t),onpointercancel:t=>i(e,!1,t),onlostpointercapture:t=>i(e,!1)});var o=a3();let s;var c=q(o),l=q(c);lm(l,e=>({class:`u`,"aria-label":`Up`,...e}),[()=>a(2)],void 0,void 0,`svelte-kr3cc3`);var u=J(l,2);lm(u,e=>({class:`l`,"aria-label":`Left`,...e}),[()=>a(0)],void 0,void 0,`svelte-kr3cc3`);var d=J(u,2);lm(d,e=>({class:`r`,"aria-label":`Right`,...e}),[()=>a(1)],void 0,void 0,`svelte-kr3cc3`),lm(J(d,2),e=>({class:`d`,"aria-label":`Down`,...e}),[()=>a(3)],void 0,void 0,`svelte-kr3cc3`),et(2),H(c);var f=J(c,2);lm(q(f),e=>({class:`st pix`,"aria-label":`Start`,...e}),[()=>a(6)],void 0,void 0,`svelte-kr3cc3`),H(f);var p=J(f,2),m=q(p);lm(m,e=>({class:`b pix`,"aria-label":`B button`,...e}),[()=>a(5)],void 0,void 0,`svelte-kr3cc3`),lm(J(m,2),e=>({class:`a pix`,"aria-label":`A button`,...e}),[()=>a(4)],void 0,void 0,`svelte-kr3cc3`),H(p),H(o),as(()=>s=pp(o,1,`pad svelte-kr3cc3`,null,s,{big:r()})),Z(e,o),gt()}var s3=th(()=>$),c3=rd(`<div class="audiowarn svelte-ncbs33" role="status"> </div>`),l3=rd(`<aside class="dock svelte-ncbs33"><div class="bezel svelte-ncbs33"><div class="top svelte-ncbs33"><span></span> <span class="pix name svelte-ncbs33">PENGUIN-16</span> <span class="spacer svelte-ncbs33"></span> <span class="pix fps svelte-ncbs33"> </span></div> <!> <div class="ctl svelte-ncbs33"><button class="btn primary svelte-ncbs33" title="Run (F5 / Ctrl+Enter)" aria-label="Run">▶ Run</button> <button class="btn danger svelte-ncbs33" title="Stop (Esc)" aria-label="Stop">■ Stop</button> <button class="btn icon svelte-ncbs33" title="Pause / resume (F6)" aria-label="Pause"> </button> <button title="Record a GIF (F9)" aria-label="Record GIF"><span>●</span> </button> <button class="btn svelte-ncbs33" title="Full-screen play (Alt+Enter)" aria-label="Full screen">▣ Full</button></div> <!> <div class="opts svelte-ncbs33"><label title="Master volume" class="svelte-ncbs33"><span class="label svelte-ncbs33">Vol</span> <input type="range" min="0" max="1" step="0.05" aria-label="Volume" class="svelte-ncbs33"/></label> <button title="Mute (M)"> </button> <button title="CRT scanlines">CRT</button></div> <!></div> <!></aside>`);function u3(e,t){ht(t,!1),Em();var n=l3(),r=q(n),i=q(r),a=q(i);let o;var s=_a(J(a,6),!0);H(i);var c=J(i,2);E4(c,{});var l=J(c,2),u=q(l),d=J(u,2),f=J(d,2),p=_a(f,!0),m=J(f,2);let h;var g=q(m);let _;var v=J(g);H(m);var y=J(m,2);H(l);var b=J(l,2);o3(b,{player:0});var x=J(b,2),S=q(x),C=J(q(S),2);im(C),H(S);var w=J(S,2);let T;var E=_a(w,!0),D=J(w,2);let O;H(x);var k=J(x,2),A=e=>{var t=c3(),n=_a(t,!0);as(()=>Q(n,s3().audioStatus===`blocked`?`Audio is blocked until you click or press a key in the page.`:s3().audioError)),Z(e,t)};hf(k,e=>{(s3().audioStatus===`unavailable`||s3().audioStatus===`blocked`)&&e(A)}),H(r),i3(J(r,2),{}),H(n),as(e=>{o=pp(a,1,`led svelte-ncbs33`,null,o,{on:s3().running&&!s3().paused,err:!!s3().error&&!s3().running}),Q(s,s3().running?s3().fps+` FPS`:s3().error?`ERROR`:`IDLE`),d.disabled=!s3().running,f.disabled=!s3().running,Q(p,s3().paused?`▶`:`❚❚`),h=pp(m,1,`btn svelte-ncbs33`,null,h,{warn:s3().recording}),_=pp(g,1,`rec svelte-ncbs33`,null,_,{live:s3().recording}),Q(v,` ${e??``}`),T=pp(w,1,`btn small svelte-ncbs33`,null,T,{on:s3().muted}),Q(E,s3().muted?`Muted`:`Sound`),O=pp(D,1,`btn small svelte-ncbs33`,null,O,{on:s3().crt})},[()=>s3().recording?s3().recSecs.toFixed(1)+`s`:`GIF`]),X(`click`,u,()=>s3().run()),X(`click`,d,()=>s3().stop()),X(`click`,f,()=>s3().togglePause()),X(`click`,m,()=>s3().toggleRecord()),X(`click`,y,()=>s3().enterPlay()),X(`input`,C,()=>s3(s3().audio.volume=s3().volume)),pm(C,()=>s3().volume,e=>s3(s3().volume=e)),X(`click`,w,()=>{s3(s3().muted=!s3().muted),s3(s3().audio.muted=s3().muted)}),X(`click`,D,()=>s3(s3().crt=!s3().crt)),Z(e,n),gt()}xu([`click`,`input`]);var d3=rd(`<canvas width="128" height="128" style="width:100%;aspect-ratio:1;display:block"></canvas>`);function f3(e,t){ht(t,!0);let n=ih(t,`data`,3,null),r;Eo(()=>{if(!r)return;let e=r.getContext(`2d`),t=new ImageData(128,128),i=new Uint32Array(t.data.buffer);if(n())for(let e=0;e<16384;e++)i[e]=r_[n()[e]&15];else i.fill(0xff2a1a12);e.putImageData(t,0,0)});var i=d3();Tm(i,e=>r=e,()=>r),Z(e,i),gt()}var p3=rd(`<button class="btn">Continue last session</button>`),m3=rd(`<div class="card svelte-1a02bum" role="group"><div class="shot svelte-1a02bum"><!></div> <div class="meta svelte-1a02bum"><span class="kind pix svelte-1a02bum"> </span> <h3 class="svelte-1a02bum"> </h3> <p class="svelte-1a02bum"> </p> <div class="row svelte-1a02bum"><button class="btn small primary">▶ Play</button> <button class="btn small">Open code</button> <a class="btn small svelte-1a02bum" title="Download this demo as a PNG cartridge file (drop it back on the page to load it)">⬇ PNG</a></div></div></div>`),h3=rd(`<span class="note svelte-1a02bum"> </span>`),g3=rd(`<div class="scrim svelte-1a02bum" role="dialog" aria-label="Welcome to Penguin Console"><div class="start svelte-1a02bum"><header class="svelte-1a02bum"><div class="logo svelte-1a02bum"><!></div> <div><h1 class="pix svelte-1a02bum">Penguin Console</h1> <p class="tag svelte-1a02bum">A fantasy 8-bit computer you can program, draw, compose and share.</p> <div class="chips svelte-1a02bum"><span class="svelte-1a02bum">128×128 screen</span><span class="svelte-1a02bum">16 colours</span><span class="svelte-1a02bum">4 sound channels</span><span class="svelte-1a02bum">256 sprites</span><span class="svelte-1a02bum">128×64 map</span><span class="svelte-1a02bum">Lua scripting</span><span class="svelte-1a02bum">PNG cartridges</span></div></div> <div class="acts svelte-1a02bum"><button class="btn primary">+ New cart</button> <button class="btn">Open cart…</button> <!> <button class="btn">Workspace ▸</button> <a class="btn suite2 svelte-1a02bum" href="../../" title="Back to the Penguin Suite hub">◂ Penguin Suite</a></div></header> <h2 class="pix label svelte-1a02bum">Demo cartridges — click to load, then press Run (F5)</h2> <div class="grid svelte-1a02bum"></div> <footer class="svelte-1a02bum"><span>Tip: drop a cartridge <b>.png</b> onto the page to load it. Everything runs locally in your browser.</span> <!></footer></div></div>`);function _3(e,t){var n;ht(t,!0);let r=(n=globalThis).__pgThumbs||(n.__pgThumbs=new Map),i=oa({}),a=Cv();ah(()=>{let e=!0,t=t2.filter(e=>e.id!==`hello`),n=0,a=()=>{if(!e||n>=t.length)return;let o=t[n++];if(r.has(o.id))return i[o.id]=r.get(o.id),a();setTimeout(()=>{if(e){try{let e=n2(o.build(),170);r.set(o.id,e),i[o.id]=e}catch(e){console.warn(`thumb failed`,o.id,e)}a()}},30)};return a(),()=>{e=!1}});let o=t2.filter(e=>e.id!==`hello`);var s=g3(),c=q(s),l=q(c),u=q(l);p4(q(u),{size:72}),H(u);var d=J(u,4),f=q(d),p=J(f,2),m=J(p,2),h=e=>{var t=p3();X(`click`,t,()=>{$.restoreAutosave()&&($.modal=null)}),Z(e,t)};hf(m,e=>{$.hasAutosave&&e(h)});var g=J(m,2);et(2),H(d),H(l);var _=J(l,4);ap(_,21,()=>o,e=>e.id,(e,t)=>{var n=m3(),r=q(n);f3(q(r),{get data(){return i[Y(t).id]}}),H(r);var a=J(r,2),o=q(a),s=_a(o,!0),c=J(o,2),l=_a(c,!0),u=J(c,2),d=_a(u,!0),f=J(u,2),p=q(f),m=J(p,2),h=J(m,2);H(f),H(a),H(n),as(()=>{sm(n,`aria-label`,Y(t).title),Q(s,Y(t).kind),Q(l,Y(t).title),Q(d,Y(t).blurb),sm(p,`data-demo`,Y(t).id),sm(m,`data-demo-open`,Y(t).id),sm(h,`href`,`./carts/${Y(t).id??``}.pgn.png`),sm(h,`download`,`${Y(t).id??``}.pgn.png`)}),X(`click`,p,()=>{$.loadDemo(Y(t).id),$.run()}),X(`click`,m,()=>$.loadDemo(Y(t).id)),Z(e,n)}),H(_);var v=J(_,2),y=J(q(v),2),b=e=>{var t=h3(),n=_a(t);as(()=>Q(n,`ℹ ${a??``}`)),Z(e,t)};hf(y,e=>{a&&e(b)}),H(v),H(c),H(s),X(`click`,f,()=>$.newCart()),X(`click`,p,()=>$.openCart()),X(`click`,g,()=>$.modal=null),Z(e,s),gt()}xu([`click`]);var v3=th(()=>$),y3=rd(`<tr><td class="svelte-urd4y6"> </td><td class="svelte-urd4y6"><span class="kbd"> </span></td></tr>`),b3=rd(`<table class="svelte-urd4y6"><tbody></tbody></table>`),x3=rd(`<tr><td class="k svelte-urd4y6"> </td><td class="svelte-urd4y6"> </td></tr>`),S3=rd(`<table class="svelte-urd4y6"><tbody></tbody></table> <p class="note svelte-urd4y6"> </p>`,1),C3=rd(`<div class="scrim svelte-urd4y6" role="dialog" tabindex="-1" aria-label="Help"><div class="box panel svelte-urd4y6"><div class="hd svelte-urd4y6"><h2 class="pix svelte-urd4y6">Help</h2> <button>Shortcuts</button> <button>Specs &amp; files</button> <span class="sp svelte-urd4y6"></span> <button class="btn small">Close (Esc)</button></div> <!></div></div>`);function w3(e,t){ht(t,!1);let n=[[`Run / restart cart`,`F5 or Ctrl+Enter`],[`Stop the cart`,`Esc`],[`Pause / resume`,`F6`],[`Full-screen play`,`Alt+Enter`],[`Save cartridge PNG`,`Ctrl+S`],[`Open cartridge`,`Ctrl+O`],[`New cart`,`Alt+N`],[`Undo / redo (any editor)`,`Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z)`],[`Switch tool tab`,`Alt+1 … Alt+5`],[`Capture cartridge label`,`F7`],[`Screenshot`,`F8`],[`Record / save GIF (max 20 s)`,`F9`],[`This help`,`F1`],[`Code: comment line`,`Ctrl+/`],[`Code: duplicate line`,`Ctrl+D`],[`Code: find`,`Ctrl+F`],[`Code: indent / outdent`,`Tab / Shift+Tab`],[`Code: autocomplete API`,`Ctrl+Space, then Tab/Enter`],[`Sprites: tools`,`P pencil · E eraser · F fill · L line · R rect · C circle · I pick · S select`],[`Sprites: flip / rotate`,`H / V / O`],[`Map: tools`,`P pencil · E eraser · F fill · R rect · I pick · S select`],[`SFX: play / stop`,`Space`],[`Tracker: notes`,`Z S X D C V G B H N J M (low octave) · Q 2 W 3 E R 5 T 6 Y 7 U (high)`],[`Tracker: play / stop`,`Space (song) · Shift+Space (pattern)`],[`Tracker: note-off / clear`,"` (backquote) / Delete"],[`Game: player 1`,`Arrows · Z/C/Space = A · X/V = B · Enter = Start`],[`Game: player 2`,`W A S D · F = A · G = B · H = Start`]],r=[[`Screen`,`128 × 128 pixels, 16 fixed colours (Antarctic palette), remappable via pal()`],[`Sprites`,`256 sprites of 8×8 on a 128×128 sheet, 8 flag bits per sprite`],[`Map`,`128 × 64 tiles (tile 0 = empty), drawn with map()`],[`Sound`,`4 channels · 8 waveforms · 64 SFX slots × 32 steps · 8 step effects`],[`Music`,`16 instruments (ADSR), 64 patterns × 32 rows × 4 channels, order list with loop`],[`Code`,`Lua 5.3 (fengari); init() / update() / draw() at 60 fps; 64K characters`],[`Input`,`Two players: keyboard, gamepads, on-screen pad, mouse()`],[`Cartridge`,`PNG image 320 px wide; the data is hidden in the two low bits of each colour channel (≈0.75 bytes per pixel) with a CRC. Also .pgn (raw) and .lua export.`]];Em();var i=C3(),a=q(i),o=q(a),s=J(q(o),2);let c;var l=J(s,2);let u;var d=J(l,4);H(o);var f=J(o,2),p=e=>{var t=b3(),r=q(t);ap(r,5,()=>n,wf,(e,t)=>{let n=nn(()=>A(Y(t),2)),r=()=>Y(n)[0],i=()=>Y(n)[1];var a=y3(),o=q(a),s=_a(o,!0),c=J(o),l=_a(q(c),!0);H(c),H(a),as(()=>{Q(s,r()),Q(l,i())}),Z(e,a)}),H(r),H(t),Z(e,t)},m=e=>{var t=S3(),n=ga(t),i=q(n);ap(i,5,()=>r,wf,(e,t)=>{let n=nn(()=>A(Y(t),2)),r=()=>Y(n)[0],i=()=>Y(n)[1];var a=x3(),o=q(a),s=_a(o,!0),c=_a(J(o),!0);H(a),as(()=>{Q(s,r()),Q(c,i())}),Z(e,a)}),H(i),H(n);var a=_a(J(n,2));as(e=>Q(a,`Saving & loading: ${e??``}`),[()=>Cv()||`your browser supports the File System Access API, so Save and Open use native file dialogs.`]),Z(e,t)};hf(f,e=>{v3().helpTopic===`keys`?e(p):e(m,-1)}),H(a),H(i),as(()=>{c=pp(s,1,`btn small`,null,c,{on:v3().helpTopic===`keys`}),u=pp(l,1,`btn small`,null,u,{on:v3().helpTopic===`specs`})}),X(`pointerdown`,i,e=>{e.target===e.currentTarget&&v3(v3().modal=null)}),X(`click`,s,()=>v3(v3().helpTopic=`keys`)),X(`click`,l,()=>v3(v3().helpTopic=`specs`)),X(`click`,d,()=>v3(v3().modal=null)),Z(e,i),gt()}xu([`pointerdown`,`click`]);var T3=[[`Callbacks`,`init`,`function init() ... end`,`Optional. Called once when the cart starts, after your main chunk ran.`],[`Callbacks`,`update`,`function update() ... end`,`Optional. Called 60 times per second before draw(). Put game logic here.`],[`Callbacks`,`draw`,`function draw() ... end`,`Optional. Called after update() every frame. Draw the frame here.`],[`Graphics`,`cls`,`cls([c=0])`,`Clear the screen with colour c and reset the clip rectangle.`],[`Graphics`,`color`,`color(c)`,`Set the default pen colour used when a drawing call omits c.`],[`Graphics`,`px`,`px(x, y [, c])`,`Set a pixel; with no c it returns the colour at (x,y).`],[`Graphics`,`line`,`line(x0, y0, x1, y1 [, c])`,`Draw a line.`],[`Graphics`,`rect`,`rect(x, y, w, h [, c])`,`Rectangle outline.`],[`Graphics`,`rectf`,`rectf(x, y, w, h [, c])`,`Filled rectangle.`],[`Graphics`,`circ`,`circ(x, y, r [, c])`,`Circle outline centred on x,y.`],[`Graphics`,`circf`,`circf(x, y, r [, c])`,`Filled circle.`],[`Graphics`,`spr`,`spr(n, x, y [, w=1, h=1, flipx, flipy])`,`Draw sprite n (0-255). w,h count 8x8 sprites for bigger blocks.`],[`Graphics`,`sspr`,`sspr(sx, sy, sw, sh, dx, dy [, dw, dh, flipx, flipy])`,`Stretch-blit a pixel rectangle from the sprite sheet.`],[`Graphics`,`text`,`text(str, x, y [, c])`,`Draw text in the 4x6 font (returns the x after the text). Lowercase shows as capitals; "\\n" starts a new line.`],[`Graphics`,`textw`,`textw(str)`,`Pixel width of a string.`],[`Graphics`,`camera`,`camera([x, y])`,`Offset all drawing by -x,-y. camera() resets.`],[`Graphics`,`clip`,`clip([x, y, w, h])`,`Restrict drawing to a rectangle. clip() resets.`],[`Graphics`,`pal`,`pal([a, b [, display]])`,`Remap colour a to b while drawing (or on the display if display is true). pal() resets all.`],[`Graphics`,`palt`,`palt([c, transparent])`,`Make colour c transparent (or opaque) for sprites. Colour 0 is transparent by default. palt() resets.`],[`Graphics`,`sget`,`sget(x, y)`,`Read a pixel from the sprite sheet.`],[`Graphics`,`sset`,`sset(x, y [, c])`,`Write a pixel into the (runtime copy of the) sprite sheet.`],[`Map`,`map`,`map(cx, cy, sx, sy, cw, ch [, flagmask])`,`Draw cw x ch map cells starting at cell cx,cy at screen position sx,sy. Tile 0 is empty. flagmask draws only tiles with those flag bits.`],[`Map`,`mget`,`mget(cx, cy)`,`Tile index at a map cell (0 outside the map).`],[`Map`,`mset`,`mset(cx, cy, tile)`,`Change a map cell at runtime.`],[`Map`,`fget`,`fget(n [, bit])`,`Sprite flags: whole byte, or one bit (0-7) as boolean.`],[`Map`,`fset`,`fset(n, bit, bool) / fset(n, byte)`,`Set a sprite flag bit, or the whole flag byte.`],[`Input`,`btn`,`btn(i [, player=0])`,`True while button i is held. LEFT=0 RIGHT=1 UP=2 DOWN=3 BTN_A=4 BTN_B=5 START=6.`],[`Input`,`btnp`,`btnp(i [, player=0])`,`True only on the frame button i was pressed.`],[`Input`,`btnr`,`btnr(i [, player=0])`,`True only on the frame button i was released.`],[`Input`,`mouse`,`mouse()`,`Returns x, y, buttons (1 left, 2 right, 4 middle) in screen pixels.`],[`Sound`,`sfx`,`sfx(n [, channel=-1, offset=0])`,`Play SFX slot n (0-63). channel -1 picks a free one. sfx(-1) stops all, sfx(-1, ch) stops one channel.`],[`Sound`,`music`,`music(pos [, fade_ms])`,`Start the song at order position pos. music(-1) stops.`],[`Sound`,`stopsound`,`stopsound()`,`Silence every channel and the music.`],[`Sound`,`musicpos`,`musicpos()`,`Current order position of the song, or -1 when stopped.`],[`System`,`time`,`time()`,`Seconds since the cart started (frames / 60).`],[`System`,`frames`,`frames()`,`Number of frames run so far.`],[`System`,`dget`,`dget(i)`,`Read persistent number i (0-63), saved in this browser per cart title.`],[`System`,`dset`,`dset(i, v)`,`Store persistent number i. Great for high scores.`],[`System`,`quit`,`quit()`,`Stop the cart after this frame.`],[`System`,`print`,`print(...)`,`Write values to the console panel (does not draw on screen; use text()).`],[`System`,`warn`,`warn(...)`,`Write a highlighted warning to the console.`],[`Math`,`rnd`,`rnd([n=1])`,`Random float in [0, n).`],[`Math`,`rndi`,`rndi(a [, b])`,`Random integer in [a, b] (or [1, a]).`],[`Math`,`srand`,`srand(seed)`,`Seed the random generator.`],[`Math`,`flr`,`flr(x)`,`Round down (math.floor).`],[`Math`,`ceil`,`ceil(x)`,`Round up.`],[`Math`,`abs`,`abs(x)`,`Absolute value.`],[`Math`,`min`,`min(a, b, ...)`,`Smallest argument.`],[`Math`,`max`,`max(a, b, ...)`,`Largest argument.`],[`Math`,`mid`,`mid(a, b, c)`,`The median of three numbers (handy for clamping).`],[`Math`,`clamp`,`clamp(x, lo, hi)`,`Limit x to the range lo..hi.`],[`Math`,`sgn`,`sgn(x)`,`-1 for negative numbers, 1 otherwise.`],[`Math`,`lerp`,`lerp(a, b, t)`,`Linear interpolation.`],[`Math`,`dist`,`dist(x1, y1, x2, y2)`,`Distance between two points.`],[`Math`,`sqrt`,`sqrt(x)`,`Square root.`],[`Math`,`sin`,`sin(radians)`,`Sine (standard Lua, radians).`],[`Math`,`cos`,`cos(radians)`,`Cosine (radians).`],[`Math`,`atan2`,`atan2(y, x)`,`Angle of a vector in radians.`],[`Math`,`chance`,`chance(p)`,`True with probability p (0-1).`],[`Tables`,`add`,`add(tbl, v)`,`Append v to a list and return it.`],[`Tables`,`del`,`del(tbl, v)`,`Remove the first occurrence of v from a list.`]],E3=`LEFT.RIGHT.UP.DOWN.BTN_A.BTN_B.START.SCREEN_W.SCREEN_H.INK.DUSK.PLUM.TEAL.KELP.LIME.OCEAN.SKY.ICE.SNOW.BEAK.EMBER.CORAL.BLUSH.WOOD.SLATE.pi`.split(`.`),e6=new Set(T3.map(e=>e[1])),t6=new Set(E3),n6=[...new Set(T3.map(e=>e[0]))],r6=Object.fromEntries(T3.map(e=>[e[1],e[2]])),i6=new Set([`and`,`break`,`do`,`else`,`elseif`,`end`,`for`,`function`,`goto`,`if`,`in`,`local`,`not`,`or`,`repeat`,`return`,`then`,`until`,`while`]),a6=new Set([`true`,`false`,`nil`]),o6=new Set([`math`,`string`,`table`,`os`,`self`]),s6=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`);function c6(e){let t=``,n=e.length,r=0,i=(e,n)=>{t+=e?`<span class="t-${e}">${s6(n)}</span>`:s6(n)},a=``;for(;r<n;){let o=e[r];if(o===`-`&&e[r+1]===`-`){let t=r+2,a=/^\[(=*)\[/.exec(e.slice(t,t+12));if(a){let r=`]`+a[1]+`]`,i=e.indexOf(r,t+a[0].length);t=i<0?n:i+r.length}else for(;t<n&&e[t]!==`
`;)t++;i(`com`,e.slice(r,t)),r=t}else if(o===`"`||o===`'`){let t=r+1;for(;t<n&&e[t]!==o&&e[t]!==`
`;)e[t]===`\\`&&t++,t++;e[t]===o&&t++,i(`str`,e.slice(r,t)),r=t,a=`str`}else{if(o===`[`){let t=/^\[(=*)\[/.exec(e.slice(r,r+12));if(t){let a=`]`+t[1]+`]`,o=e.indexOf(a,r+t[0].length),s=o<0?n:o+a.length;i(`str`,e.slice(r,s)),r=s;continue}}if(/[0-9]/.test(o)||o===`.`&&/[0-9]/.test(e[r+1]||``)){let t=/^(0[xX][0-9a-fA-F]+|\d*\.?\d+(?:[eE][+-]?\d+)?)/.exec(e.slice(r,r+40)),n=t?t[0]:o;i(`num`,n),r+=n.length,a=`num`}else if(/[A-Za-z_]/.test(o)){let t=r+1;for(;t<n&&/[A-Za-z0-9_]/.test(e[t]);)t++;let o=e.slice(r,t),s=``;if(i6.has(o))s=`kw`;else if(a6.has(o))s=`lit`;else if(a===`function`)s=`fn`;else if(a===`.`||a===`:`)s=``;else if(e6.has(o))s=`api`;else if(t6.has(o))s=`const`;else if(o6.has(o))s=`lib`;else{let r=t;for(;r<n&&e[r]===` `;)r++;e[r]===`(`&&(s=`call`)}i(s,o),r=t,a=o}else o===`
`||o===` `||o===`	`?(t+=o,r++):(i(/[{}()\[\]]/.test(o)?`br`:`op`,o),a=o,r++)}}return t}var l6=rd(`<div class="findbar svelte-zl5yqe"><input class="field svelte-zl5yqe" placeholder="Find" aria-label="Find"/> <input class="field svelte-zl5yqe" placeholder="Replace with" aria-label="Replace with"/> <button class="btn small">Prev</button> <button class="btn small">Next</button> <button class="btn small">Replace</button> <button class="btn small">All</button> <label class="mc svelte-zl5yqe"><input type="checkbox"/> Aa</label> <span class="fc svelte-zl5yqe"> </span> <button class="btn small icon" aria-label="Close find">✕</button></div>`),u6=rd(`<div></div>`),d6=rd(`<div class="errbar svelte-zl5yqe"></div>`),f6=rd(`<div class="fmark svelte-zl5yqe"></div>`),p6=rd(`<button role="option"><b> </b><span class="svelte-zl5yqe"> </span></button>`),m6=rd(`<div class="ac svelte-zl5yqe" role="listbox"></div>`),h6=rd(`<button class="errtxt svelte-zl5yqe"> </button>`),g6=rd(`<span class="sig svelte-zl5yqe"> </span>`),_6=rd(`<span class="dim svelte-zl5yqe"> </span>`),v6=rd(`<button class="ai svelte-zl5yqe" title="Click to insert at the cursor"><code class="svelte-zl5yqe"> </code> <span class="svelte-zl5yqe"> </span></button>`),y6=rd(`<h4 class="pix svelte-zl5yqe"> </h4> <!>`,1),b6=rd(`<aside class="api svelte-zl5yqe"><div class="ah svelte-zl5yqe"><span class="label">Lua API</span><span class="sp svelte-zl5yqe"></span><button class="btn small icon" aria-label="Close API panel">✕</button></div> <input class="field" placeholder="Search API…" aria-label="Search API"/> <div class="alist svelte-zl5yqe"><!> <p class="foot svelte-zl5yqe">Constants: LEFT RIGHT UP DOWN BTN_A BTN_B START · colours INK DUSK PLUM TEAL KELP LIME OCEAN SKY ICE SNOW BEAK EMBER CORAL BLUSH WOOD SLATE. Full Lua 5.3 standard library available (math, string, table).</p></div></aside>`),x6=rd(`<div class="ce svelte-zl5yqe"><div class="main svelte-zl5yqe"><div class="tools svelte-zl5yqe"><button class="btn small" title="Undo (Ctrl+Z)">↶ Undo</button> <button class="btn small" title="Redo (Ctrl+Y)">↷ Redo</button> <button class="btn small" title="Find / replace (Ctrl+F)">Find</button> <button class="btn small" title="Toggle comment (Ctrl+/)">-- Comment</button> <button class="btn small" title="Download the code as a .lua file">Export .lua</button> <span class="sp svelte-zl5yqe"></span> <span> </span> <button title="Show the API reference">API help</button></div> <!> <div class="editor svelte-zl5yqe"><div class="gutter svelte-zl5yqe"><div class="gin svelte-zl5yqe"></div></div> <div class="codewrap svelte-zl5yqe"><!> <div class="curbar svelte-zl5yqe"></div> <!> <pre class="hl svelte-zl5yqe" aria-hidden="true"></pre> <textarea spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="Lua code editor" class="svelte-zl5yqe"></textarea> <span class="measure svelte-zl5yqe" aria-hidden="true">MMMMMMMMMMMMMMMMMMMM</span> <!></div></div> <div><!></div></div> <!></div>`);function S6(e,t){ht(t,!0);let n,r,i,a,o=Ti(7.8),s=Ti(oa({line:0,col:0})),c=Ti(oa({x:0,y:0})),l=Ti(oa({open:!1,items:[],sel:0,x:0,y:0,word:``})),u=oa({open:!1,q:``,r:``,idx:-1,count:0,mark:null,matchCase:!1}),d=Ti(``),f=Ti(void 0),p=tn(()=>($.rev.code,$.rev.cart,c6($.cart.code)+`
`)),m=tn(()=>($.rev.code,$.rev.cart,$.cart.code.split(`
`).length)),h=Ti(null),g=0;Eo(()=>{$.rev.code,$.rev.cart;let e=$.cart.code;clearTimeout(g),g=setTimeout(()=>{try{K(h,mv(e),!0)}catch{K(h,null)}},350)});let _=tn(()=>$.error&&$.error.line?$.error.line:Y(h)?Y(h).line:0),v=[],y=0,b=0;function x(){return{v:n.value,s:n.selectionStart,e:n.selectionEnd}}function S(){n&&(v=[x()],y=0,b=0)}function C(e){let t=performance.now(),n=x();v[y]&&v[y].v===n.v?v[y]=n:(!e&&t-b<700&&y===v.length-1&&y>0?v[y]=n:(v.length=y+1,v.push(n),y++,v.length>400&&(v.shift(),y--)),b=t)}function w(e){n.value=e.v,n.setSelectionRange(e.s,e.e),E(!1)}let T={undo(){return y<=0?!1:(y--,w(v[y]),b=0,!0)},redo(){return y>=v.length-1?!1:(y++,w(v[y]),b=0,!0)},reset(){S()},get canUndo(){return y>0},get canRedo(){return y<v.length-1}};function E(e=!0,t=!1){$.cart.code=n.value,$.error&&!$.running&&($.error=null),$.touch(`code`),e&&C(t),D()}function D(){if(!n)return;let e=n.selectionStart,t=n.value.slice(0,e),r=t.split(`
`).length-1,i=e-(t.lastIndexOf(`
`)+1);K(s,{line:r,col:i},!0)}function O(e,t,r,i=e+r.length,a=i,o=!0){let s=n.scrollTop,c=n.scrollLeft;n.value=n.value.slice(0,e)+r+n.value.slice(t),n.setSelectionRange(i,a),n.scrollTop=s,n.scrollLeft=c,E(!0,o)}Eo(()=>{$.rev.cart,$.rev.code;let e=$.cart.code;n&&n.value!==e&&(n.value=e,D())}),Eo(()=>{$.rev.cart,n&&S()});let k=(e,t)=>e.lastIndexOf(`
`,t-1)+1,A=(e,t)=>{let n=e.indexOf(`
`,t);return n<0?e.length:n},j=e=>/^[ \t]*/.exec(e)[0];function M(e){let t=n.value,r=n.selectionStart,i=n.selectionEnd,a=k(t,r),o=A(t,i>r&&t[i-1]===`
`?i-1:i),s=t.slice(a,o).split(`
`),c=s.map(t=>e?t.replace(/^( {1,2}|\t)/,``):`  `+t),l=c.join(`
`),u=e?c[0].length-s[0].length:2;O(a,o,l,Math.max(a,r+u),i+(l.length-(o-a)))}function N(){let e=n.value,t=n.selectionStart,r=n.selectionEnd,i=k(e,t),a=A(e,r>t&&e[r-1]===`
`?r-1:r),o=e.slice(i,a).split(`
`),s=o.every(e=>/^\s*--/.test(e)||e.trim()===``),c=o.map(e=>e.trim()===``?e:s?e.replace(/^(\s*)-- ?/,`$1`):e.replace(/^(\s*)/,`$1-- `)).join(`
`);O(i,a,c,i,i+c.length)}function ee(e){let t=n.value,r=n.selectionStart,i=n.selectionEnd,a=k(t,r),o=A(t,i);if(e<0&&a===0||e>0&&o>=t.length)return;let s=t.slice(a,o);if(e<0){let e=k(t,a-1),n=t.slice(e,a-1);O(e,o,s+`
`+n,r-n.length-1,i-n.length-1)}else{let e=A(t,o+1),n=t.slice(o+1,e);O(a,e,n+`
`+s,r+n.length+1,i+n.length+1)}}let P={"(":`)`,"[":`]`,"{":`}`,'"':`"`,"'":`'`},te=[`and`,`break`,`do`,`else`,`elseif`,`end`,`false`,`for`,`function`,`if`,`in`,`local`,`nil`,`not`,`or`,`repeat`,`return`,`then`,`true`,`until`,`while`];function F(){Y(l).open=!1}function ne(e){let t=n.value,r=n.selectionStart,i=/[A-Za-z_][A-Za-z0-9_]*$/.exec(t.slice(Math.max(0,r-40),r));if(!i||!e&&i[0].length<2||/[.:]$/.test(t.slice(0,r-i[0].length))){F();return}let a=i[0],s=a.toLowerCase(),c=new Set,u=[],d=(e,t,n)=>{c.has(e)||e===a||e.toLowerCase().startsWith(s)&&(c.add(e),u.push({name:e,sig:t,kind:n}))};for(let e of T3)d(e[1],e[2],`api`);for(let e of E3)d(e,`constant`,`const`);for(let e of te)d(e,`keyword`,`kw`);for(let e of new Set(t.match(/[A-Za-z_][A-Za-z0-9_]*/g)||[]))d(e,`in this cart`,`var`);if(!u.length){F();return}let f=t.slice(0,r-a.length),p=f.split(`
`).length-1,m=f.length-(f.lastIndexOf(`
`)+1);K(l,{open:!0,items:u.slice(0,8),sel:0,x:54+m*Y(o)-n.scrollLeft,y:8+(p+1)*20-n.scrollTop,word:a},!0)}function re(){let e=Y(l).items[Y(l).sel];if(!e)return;let t=n.selectionStart,r=Y(l).word;F(),O(t-r.length,t,e.name,t-r.length+e.name.length,t-r.length+e.name.length,!0)}function ie(){let e=n.value.slice(n.selectionStart,n.selectionEnd);e&&!e.includes(`
`)&&(u.q=e),u.open=!0,El().then(()=>{Y(f)?.focus(),Y(f)?.select()}),L(0)}function I(){if(!u.q)return[];let e=u.matchCase?n.value:n.value.toLowerCase(),t=u.matchCase?u.q:u.q.toLowerCase(),r=[],i=0;for(;(i=e.indexOf(t,i))>=0&&(r.push(i),i+=Math.max(1,t.length),!(r.length>5e3)););return r}function L(e=1,t=!0){let r=I();if(u.count=r.length,!r.length){u.mark=null,u.idx=-1;return}let i=t?e>=0?n.selectionEnd-(u.mark,0):n.selectionStart:0,a;if(e===0)a=Math.max(0,r.findIndex(e=>e>=n.selectionStart));else if(e>0)(a=r.findIndex(e=>e>=(u.mark?u.mark.pos+1:i)))<0&&(a=0);else{a=-1;for(let e=r.length-1;e>=0;e--)if(r[e]<(u.mark?u.mark.pos:i)){a=e;break}a<0&&(a=r.length-1)}a<0&&(a=0),R(r[a],a)}function R(e,t){let r=n.value.slice(0,e),i=r.split(`
`).length-1,a=e-(r.lastIndexOf(`
`)+1);u.mark={pos:e,line:i,col:a,len:u.q.length},u.idx=t,n.setSelectionRange(e,e+u.q.length);let s=i*20;(s<n.scrollTop+20||s>n.scrollTop+n.clientHeight-60)&&(n.scrollTop=Math.max(0,s-n.clientHeight/3));let c=a*Y(o);(c<n.scrollLeft||c>n.scrollLeft+n.clientWidth-80)&&(n.scrollLeft=Math.max(0,c-100))}function ae(){if(!u.mark){L(1);return}let e=u.mark,t=n.value.slice(e.pos,e.pos+e.len);(u.matchCase?t:t.toLowerCase())===(u.matchCase?u.q:u.q.toLowerCase())&&(O(e.pos,e.pos+e.len,u.r,e.pos,e.pos+u.r.length),u.mark={...e,pos:e.pos+u.r.length-1}),L(1)}function z(){let e=I();if(!e.length)return;let t=n.value,r=``,i=0;for(let n of e)r+=t.slice(i,n)+u.r,i=n+u.q.length;r+=t.slice(i),O(0,t.length,r,0,0),u.mark=null,u.count=0,$.status=`Replaced ${e.length} occurrence(s).`}function oe(e){e.key===`Enter`?(e.preventDefault(),L(e.shiftKey?-1:1)):e.key===`Escape`?(e.preventDefault(),e.stopPropagation(),u.open=!1,u.mark=null,n.focus()):(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()===`f`&&(e.preventDefault(),Y(f).select())}Eo(()=>{let e=$.goto;if(!e||!n)return;let t=n.value,r=0;for(let n=1;n<e.line;n++){let e=t.indexOf(`
`,r);if(e<0)break;r=e+1}let i=A(t,r);n.focus(),n.setSelectionRange(r,i),n.scrollTop=Math.max(0,(e.line-1)*20-n.clientHeight/3),D()});let se=tn(()=>{let e=Y(d).trim().toLowerCase();return n6.map(t=>({g:t,items:T3.filter(n=>n[0]===t&&(!e||n[1].toLowerCase().includes(e)||n[3].toLowerCase().includes(e)))})).filter(e=>e.items.length)});function ce(e){let[t,r,i]=e,a;a=t===`Callbacks`?`function ${r}()
  
end
`:i.replace(/\s*\[[^\]]*\]/g,``).replace(/ \/ .*$/,``);let o=n.selectionStart,s=n.selectionEnd;n.focus(),O(o,s,a,o+a.length,o+a.length),$.status=i}let le=tn(()=>{if(Y(s),$.rev.code,!n)return``;let e=n.value,t=n.selectionStart,r=k(e,t),i=e.slice(r,t),a=/([A-Za-z_][A-Za-z0-9_]*)$/.exec(i),o=/^[A-Za-z0-9_]*/.exec(e.slice(t))[0],c=a?a[1]+o:``;if(c&&r6[c])return r6[c];let l=[...i.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)];for(let e=l.length-1;e>=0;e--){let t=i.slice(l[e].index+l[e][0].length),n=0;for(let e of t)e===`(`?n++:e===`)`&&n--;if(n>=0&&r6[l[e][1]])return r6[l[e][1]]}return``});ah(()=>{window.addEventListener(`pc-refocus`,()=>{$.tab===`code`&&n?.focus()}),$.register(`code`,T);let e=a.getBoundingClientRect();e.width&&K(o,e.width/20),n.value=$.cart.code,S(),D()});var ue=x6(),de=q(ue),fe=q(de),pe=q(fe),me=J(pe,2),B=J(me,2),he=J(B,2),ge=J(he,2),_e=J(ge,4);let V;var ve=_a(_e),ye=J(_e,2);let be;H(fe);var xe=J(fe,2),Se=e=>{var t=l6(),n=q(t);im(n),Tm(n,e=>K(f,e),()=>Y(f));var r=J(n,2);im(r);var i=J(r,2),a=J(i,2),o=J(a,2),s=J(o,2),c=J(s,2),l=q(c);im(l),et(),H(c);var d=J(c,2),p=_a(d,!0),m=J(d,2);H(t),as(()=>Q(p,u.q?u.count?`${u.idx+1}/${u.count}`:`no matches`:``)),X(`input`,n,()=>{u.mark=null,L(0)}),X(`keydown`,n,oe),pm(n,()=>u.q,e=>u.q=e),X(`keydown`,r,oe),pm(r,()=>u.r,e=>u.r=e),X(`click`,i,()=>L(-1)),X(`click`,a,()=>L(1)),X(`click`,o,ae),X(`click`,s,z),X(`change`,l,()=>L(0)),mm(l,()=>u.matchCase,e=>u.matchCase=e),X(`click`,m,()=>{u.open=!1,u.mark=null}),Z(e,t)};hf(xe,e=>{u.open&&e(Se)});var Ce=J(xe,2);hp(Ce,`--lh:20px; --pad:8px`);var we=q(Ce),Te=q(we);ap(Te,21,()=>({length:Y(m)}),wf,(e,t,n)=>{var r=u6();let i;r.textContent=n+1,as(()=>i=pp(r,1,`ln svelte-zl5yqe`,null,i,{cur:n===Y(s).line,err:n+1===Y(_)})),Z(e,r)}),H(Te),Tm(Te,e=>i=e,()=>i),H(we);var Ee=J(we,2),tt=q(Ee),U=e=>{var t=d6();as(()=>hp(t,`top:${8+(Y(_)-1)*20-Y(c).y}px`)),Z(e,t)};hf(tt,e=>{Y(_)&&e(U)});var nt=J(tt,2),rt=J(nt,2),it=e=>{var t=f6();as(()=>hp(t,`top:${8+u.mark.line*20-Y(c).y}px; left:${8+u.mark.col*Y(o)-Y(c).x}px; width:${u.mark.len*Y(o)}px`)),Z(e,t)};hf(rt,e=>{u.open&&u.mark&&e(it)});var at=J(rt,2);dp(at,()=>Y(p),!0),H(at),Tm(at,e=>r=e,()=>r);var ot=J(at,2);Tm(ot,e=>n=e,()=>n);var st=J(ot,2);Tm(st,e=>a=e,()=>a);var W=J(st,2),ct=e=>{var t=m6();ap(t,21,()=>Y(l).items,wf,(e,t,n)=>{var r=p6();let i;var a=q(r),o=_a(a,!0),s=_a(J(a),!0);H(r),as(()=>{i=pp(r,1,`aci svelte-zl5yqe`,null,i,{sel:n===Y(l).sel}),sm(r,`aria-selected`,n===Y(l).sel),pp(a,1,`k-`+Y(t).kind,`svelte-zl5yqe`),Q(o,Y(t).name),Q(s,Y(t).sig)}),X(`mousedown`,r,e=>{e.preventDefault(),Y(l).sel=n,re()}),Z(e,r)}),H(t),as(e=>hp(t,`left:${e??``}px; top:${Y(l).y??``}px`),[()=>Math.max(0,Y(l).x-46)]),Z(e,t)};hf(W,e=>{Y(l).open&&e(ct)}),H(Ee),H(Ce);var lt=J(Ce,2);let ut;var dt=q(lt),ft=e=>{var t=h6(),n=_a(t);as(()=>Q(n,`✖ line ${($.error.line||`?`)??``}: ${$.error.message??``}`)),X(`click`,t,()=>$.gotoLine($.error.line)),Z(e,t)},pt=e=>{var t=h6(),n=_a(t);as(()=>Q(n,`⚠ syntax error, line ${Y(h).line??``}: ${Y(h).message??``}`)),X(`click`,t,()=>$.gotoLine(Y(h).line)),Z(e,t)},mt=e=>{var t=g6(),n=_a(t,!0);as(()=>Q(n,Y(le))),Z(e,t)},_t=e=>{var t=_6(),n=_a(t);as(()=>Q(n,`Ln ${Y(s).line+1}, Col ${Y(s).col+1} · Ctrl+Space autocomplete · Ctrl+/ comment · Ctrl+F find · F5 run`)),Z(e,t)};hf(dt,e=>{$.error&&!$.running?e(ft):Y(h)?e(pt,1):Y(le)?e(mt,2):e(_t,-1)}),H(lt),H(de);var vt=J(de,2),yt=e=>{var t=b6(),n=q(t),r=J(q(n),2);H(n);var i=J(n,2);im(i);var a=J(i,2);ap(q(a),17,()=>Y(se),wf,(e,t)=>{var n=y6(),r=ga(n),i=_a(r,!0);ap(J(r,2),17,()=>Y(t).items,wf,(e,t)=>{var n=v6(),r=q(n),i=_a(r,!0),a=_a(J(r,2),!0);H(n),as(()=>{Q(i,Y(t)[2]),Q(a,Y(t)[3])}),X(`click`,n,()=>ce(Y(t))),Z(e,n)}),as(()=>Q(i,Y(t).g)),Z(e,n)}),et(2),H(a),H(t),X(`click`,r,()=>$.apiOpen=!1),pm(i,()=>Y(d),e=>K(d,e)),Z(e,t)};hf(vt,e=>{$.apiOpen&&e(yt)}),H(ue),as((e,t)=>{V=pp(_e,1,`count svelte-zl5yqe`,null,V,{warn:$.cart.code.length>Eg*.9}),Q(ve,`${e??``} / ${t??``}`),be=pp(ye,1,`btn small`,null,be,{on:$.apiOpen}),hp(nt,`top:${8+Y(s).line*20-Y(c).y}px`),ut=pp(lt,1,`infobar svelte-zl5yqe`,null,ut,{err:$.error&&!$.running||Y(h)})},[()=>$.cart.code.length.toLocaleString(),()=>Eg.toLocaleString()]),X(`click`,pe,()=>T.undo()),X(`click`,me,()=>T.redo()),X(`click`,B,ie),X(`click`,he,N),X(`click`,ge,()=>$.exportLua()),X(`click`,ye,()=>$.apiOpen=!$.apiOpen),X(`input`,ot,function(){E(!0,!1),ne(!1)}),X(`keydown`,ot,function(e){let t=e.ctrlKey||e.metaKey,r=e.key;if(Y(l).open){if(r===`ArrowDown`){e.preventDefault(),Y(l).sel=(Y(l).sel+1)%Y(l).items.length;return}if(r===`ArrowUp`){e.preventDefault(),Y(l).sel=(Y(l).sel-1+Y(l).items.length)%Y(l).items.length;return}if(r===`Tab`||r===`Enter`){e.preventDefault(),re();return}if(r===`Escape`){e.preventDefault(),e.stopPropagation(),F();return}}if(t&&!e.shiftKey&&r.toLowerCase()===`z`)e.preventDefault(),e.stopPropagation(),T.undo()||($.status=`Nothing to undo.`);else if(t&&(r.toLowerCase()===`y`||e.shiftKey&&r.toLowerCase()===`z`))e.preventDefault(),e.stopPropagation(),T.redo()||($.status=`Nothing to redo.`);else if(t&&r===`/`)e.preventDefault(),N();else if(t&&r.toLowerCase()===`d`)e.preventDefault(),function(){let e=n.value,t=n.selectionStart,r=n.selectionEnd,i=k(e,t),a=A(e,r),o=e.slice(i,a);O(a,a,`
`+o,r+o.length+1,r+o.length+1+(r-t)-(r-t))}();else if(t&&r.toLowerCase()===`f`)e.preventDefault(),ie();else if(t&&r===` `)e.preventDefault(),ne(!0);else if(e.altKey&&(r===`ArrowUp`||r===`ArrowDown`))e.preventDefault(),ee(r===`ArrowUp`?-1:1);else if(r===`Tab`){e.preventDefault();let t=n.selectionStart,r=n.selectionEnd;t!==r||e.shiftKey?M(e.shiftKey):O(t,r,`  `)}else if(r===`Enter`&&!t){e.preventDefault();let t=n.value,r=n.selectionStart,i=n.selectionEnd,a=k(t,r),o=t.slice(a,r),s=j(o),c=o.replace(/--.*$/,``).trim();(/(\bthen|\bdo|\belse|\brepeat|\bfunction\b.*\)|\{)$/.test(c)||/^function\b/.test(c)&&/\)$/.test(c))&&(s+=`  `);let l=t.slice(i,A(t,i));if(/^\s*(end|until|else|elseif|\})/.test(l)&&s.length>=2&&/(then|do|else|repeat|\)|\{)$/.test(c)){let e=r+1+s.length;O(r,i,`
`+s+`
`+s.slice(0,-2),e,e)}else O(r,i,`
`+s)}else{if(P[r]&&!t&&!e.altKey&&n.selectionStart===n.selectionEnd){let t=n.value,i=n.selectionStart,a=t[i]||``,o=t[i-1]||``;if((r===`"`||r===`'`)&&(/[A-Za-z0-9_]/.test(o)||a===r)){a===r&&(e.preventDefault(),n.setSelectionRange(i+1,i+1),D());return}if(a===``||/[\s)\]}.,;]/.test(a)){e.preventDefault(),O(i,i,r+P[r],i+1,i+1,!1);return}}if((r===`)`||r===`]`||r===`}`)&&n.value[n.selectionStart]===r&&n.selectionStart===n.selectionEnd)e.preventDefault(),n.setSelectionRange(n.selectionStart+1,n.selectionStart+1),D();else if(r===`Backspace`&&n.selectionStart===n.selectionEnd){let t=n.value,r=n.selectionStart;P[t[r-1]]===t[r]&&t[r-1]!==void 0&&t[r]!==void 0&&(e.preventDefault(),O(r-1,r+1,``,r-1,r-1,!1))}}}),X(`keyup`,ot,function(e){[`ArrowLeft`,`ArrowRight`,`ArrowUp`,`ArrowDown`,`Home`,`End`,`PageUp`,`PageDown`].includes(e.key)&&(D(),Y(l).open&&![`ArrowUp`,`ArrowDown`].includes(e.key)&&F())}),X(`click`,ot,()=>{D(),F()}),bu(`scroll`,ot,function(){K(c,{x:n.scrollLeft,y:n.scrollTop},!0),r&&(r.style.transform=`translate(${-n.scrollLeft}px, ${-n.scrollTop}px)`),i&&(i.style.transform=`translateY(${-n.scrollTop}px)`),Y(l).open&&F()}),bu(`blur`,ot,()=>setTimeout(F,120)),Z(e,ue),gt()}xu([`click`,`input`,`keydown`,`change`,`keyup`,`mousedown`]);var C6=class{constructor(e,t,n=120){this.snap=e,this.apply=t,this.limit=n,this.reset()}reset(){this.stack=[this.snap()],this.idx=0,this.ver=0}record(){let e=this.snap();this.stack.length=this.idx+1,this.stack.push(e),this.stack.length>this.limit&&this.stack.shift(),this.idx=this.stack.length-1,this.ver++}get canUndo(){return this.idx>0}get canRedo(){return this.idx<this.stack.length-1}undo(){return this.canUndo?(this.idx--,this.apply(this.stack[this.idx]),this.ver++,!0):!1}redo(){return this.canRedo?(this.idx++,this.apply(this.stack[this.idx]),this.ver++,!0):!1}};function w6(e,t,n,r,i){let a=Math.abs(n-e),o=-Math.abs(r-t),s=e<n?1:-1,c=t<r?1:-1,l=a+o;for(let u=0;u<4096&&(i(e,t),e!==n||t!==r);u++){let n=2*l;n>=o&&(l+=o,e+=s),n<=a&&(l+=a,t+=c)}}function T6(e,t,n,r,i,a){let o=Math.min(e,n),s=Math.max(e,n),c=Math.min(t,r),l=Math.max(t,r);for(let e=c;e<=l;e++)for(let t=o;t<=s;t++)(i||t===o||t===s||e===c||e===l)&&a(t,e)}function E6(e,t,n,r,i,a){let o=Math.min(e,n),s=Math.max(e,n),c=Math.min(t,r),l=Math.max(t,r),u=(o+s)/2,d=(c+l)/2,f=(s-o)/2+.5,p=(l-c)/2+.5,m=(e,t)=>(e-u)*(e-u)/(f*f)+(t-d)*(t-d)/(p*p)<=1;for(let e=c;e<=l;e++)for(let t=o;t<=s;t++)m(t,e)&&(!i&&m(t-1,e)&&m(t+1,e)&&m(t,e-1)&&m(t,e+1)||a(t,e))}function eb(e,t,n,r,i,a,o){if(e<0||t<0||e>=n||t>=r)return;let s=i(e,t);if(s===o)return;let c=[[e,t]];for(;c.length;){let[e,t]=c.pop();e<0||t<0||e>=n||t>=r||i(e,t)!==s||(a(e,t,o),c.push([e+1,t],[e-1,t],[e,t+1],[e,t-1]))}}var tb=rd(`<button> </button>`),nb=rd(`<span class="label">Pixel</span> <span class="num svelte-154une2"> </span>`,1),rb=rd(`<button><i class="svelte-154une2"></i></button>`),ib=rd(`<div class="se svelte-154une2"><section class="left svelte-154une2"><div class="toolbar svelte-154une2"><!> <span class="sep svelte-154une2"></span> <button class="btn small" title="Flip horizontally (H)">Flip H</button> <button class="btn small" title="Flip vertically (V)">Flip V</button> <button class="btn small" title="Rotate 90° (O)">Rot</button> <button class="btn small" title="Shift left (Shift+←)">←</button> <button class="btn small" title="Shift right (Shift+→)">→</button> <button class="btn small" title="Shift up (Shift+↑)">↑</button> <button class="btn small" title="Shift down (Shift+↓)">↓</button> <button class="btn small danger" title="Clear (Delete)">Clear</button></div> <div class="canvaswrap svelte-154une2"><canvas class="edit svelte-154une2" aria-label="Sprite pixel editor"></canvas></div> <div class="under svelte-154une2"><span class="label">Sprite</span> <b class="num svelte-154une2"> </b> <span class="label">Pos</span> <span class="num svelte-154une2"> </span> <!> <span class="sp svelte-154une2"></span> <button title="Grid (G)">Grid</button></div> <div class="box svelte-154une2"><div class="label">Palette <span class="dimt svelte-154une2">left click = draw, right click = alt</span></div> <div class="pal svelte-154une2" role="listbox" aria-label="Palette"></div> <div class="cur svelte-154une2"><span class="chip svelte-154une2"></span> <span class="chip svelte-154une2"></span> </div></div></section> <section class="right svelte-154une2"><div class="box svelte-154une2"><div class="label">Sprite sheet <span class="dimt svelte-154une2">click to select</span></div> <canvas width="128" height="128" class="sheet svelte-154une2" aria-label="Sprite sheet"></canvas> <div class="row svelte-154une2"><span class="label">Edit size</span> <!></div></div> <div class="box svelte-154une2"><div class="label">Flags <span class="dimt svelte-154une2"> </span></div> <div class="flags svelte-154une2"></div></div> <div class="box svelte-154une2"><div class="label">Preview <!></div> <div class="prev svelte-154une2"><canvas class="svelte-154une2"></canvas> <canvas class="svelte-154une2"></canvas></div></div> <div class="box acts svelte-154une2"><button class="btn small" title="Copy (Ctrl+C)">Copy</button> <button class="btn small" title="Cut (Ctrl+X)">Cut</button> <button class="btn small" title="Paste (Ctrl+V)">Paste</button> <button class="btn small" title="Undo (Ctrl+Z)">↶</button> <button class="btn small" title="Redo (Ctrl+Y)">↷</button> <button class="btn small" title="Import any image, quantised to the palette">Import img</button> <button class="btn small">Export PNG</button></div></section></div>`);function ab(e,t){ht(t,!0);let n=Ti(1),r=Ti(1),i=Ti(`pencil`),a=Ti(9),o=Ti(0),s=Ti(null),c=Ti(null),l=Ti(!0),u,d,f,p,m=null,h=null,g=Ti(`dark`),_=tn(()=>Y(r)*8),v=tn(()=>480/Y(_)),y=tn(()=>(Y(n)&15)*8),b=tn(()=>(Y(n)>>4)*8),x=tn(()=>($.rev.gfx,$.cart.flags[Y(n)])),S=[[`pencil`,`Pencil`,`P`,`✎`],[`eraser`,`Eraser`,`E`,`⌫`],[`fill`,`Fill`,`F`,`▼`],[`line`,`Line`,`L`,`╱`],[`rect`,`Rectangle`,`R`,`▭`],[`rectf`,`Filled rectangle`,`Shift+R`,`■`],[`circ`,`Ellipse`,`C`,`◯`],[`circf`,`Filled ellipse`,`Shift+C`,`●`],[`pick`,`Colour picker`,`I`,`◉`],[`select`,`Select region`,`S`,`⬚`]],C=new C6(()=>({g:$.cart.gfx.slice(),f:$.cart.flags.slice()}),e=>{$.cart.gfx.set(e.g),$.cart.flags.set(e.f),$.touch(`gfx`),N()});function w(){C.record(),$.touch(`gfx`),N()}let T=(e,t)=>(Y(b)+t)*128+Y(y)+e,E=(e,t)=>e>=0&&t>=0&&e<Y(_)&&t<Y(_),D=(e,t)=>$.cart.gfx[T(e,t)],O=(e,t,n)=>{E(e,t)&&($.cart.gfx[T(e,t)]=n)};function k(){if(!u)return;let e=u.getContext(`2d`),t=Y(v);for(let n=0;n<Y(_);n++)for(let r=0;r<Y(_);r++){let i=D(r,n);e.fillStyle=i===0?r+n&1?`#0f1630`:`#0b1126`:e_[i],e.fillRect(r*t,n*t,t,t)}if(Y(l)){e.fillStyle=`#ffffff14`;for(let n=1;n<Y(_);n++)e.fillRect(n*t,0,1,480),e.fillRect(0,n*t,480,1);e.fillStyle=`#9be7f244`;for(let n=8;n<Y(_);n+=8)e.fillRect(n*t-1,0,2,480),e.fillRect(0,n*t-1,480,2)}if(Y(s)){let n=Math.min(Y(s).x0,Y(s).x1),r=Math.max(Y(s).x0,Y(s).x1),i=Math.min(Y(s).y0,Y(s).y1),a=Math.max(Y(s).y0,Y(s).y1);e.strokeStyle=`#f4c34d`,e.setLineDash([6,4]),e.lineWidth=2,e.strokeRect(n*t+1,i*t+1,(r-n+1)*t-2,(a-i+1)*t-2),e.setLineDash([])}Y(c)&&E(Y(c).x,Y(c).y)&&!m&&(e.strokeStyle=`#ffffffaa`,e.lineWidth=1,e.strokeRect(Y(c).x*t+.5,Y(c).y*t+.5,t-1,t-1))}function j(){if(!d)return;let e=d.getContext(`2d`),t=e.createImageData(128,128),n=$.cart.gfx;for(let e=0;e<16384;e++){let r=n[e],i,a,o;if(r===0){let t=e&127,n=e>>7,r=(t>>1)+(n>>1)&1?14:22;i=r,a=r+4,o=r+18}else[i,a,o]=n_[r];t.data[e*4]=i,t.data[e*4+1]=a,t.data[e*4+2]=o,t.data[e*4+3]=255}e.putImageData(t,0,0),e.strokeStyle=`#f4c34d`,e.lineWidth=1,e.strokeRect(Y(y)+.5,Y(b)+.5,Y(_)-1,Y(_)-1),e.strokeStyle=`#000`,e.strokeRect(Y(y)-.5,Y(b)-.5,Y(_)+1,Y(_)+1)}function M(){for(let[e,t]of[[f,1],[p,3]]){if(!e)continue;let t=e.getContext(`2d`);t.fillStyle=Y(g)===`dark`?`#262a55`:Y(g)===`light`?`#9be7f2`:`#3d9ae8`,t.fillRect(0,0,e.width,e.height);let n=t.createImageData(Y(_),Y(_));for(let e=0;e<Y(_);e++)for(let t=0;t<Y(_);t++){let r=D(t,e),i=(e*Y(_)+t)*4;r===0?n.data[i+3]=0:(n.data[i]=n_[r][0],n.data[i+1]=n_[r][1],n.data[i+2]=n_[r][2],n.data[i+3]=255)}let r=document.createElement(`canvas`);r.width=Y(_),r.height=Y(_),r.getContext(`2d`).putImageData(n,0,0),t.imageSmoothingEnabled=!1,t.drawImage(r,0,0,e.width,e.height)}}function N(){k(),j(),M()}Eo(()=>{$.rev.gfx,$.rev.cart,Y(n),Y(r),Y(s),Y(l),Y(g),u&&$.tab===`sprites`&&iu(N)}),Eo(()=>{$.rev.cart,C.reset()});function ee(e){let t=u.getBoundingClientRect();return{x:Math.floor((e.clientX-t.left)/t.width*Y(_)),y:Math.floor((e.clientY-t.top)/t.height*Y(_))}}function P(e,t,n){O(e,t,n)}function te(e){let t=m;$.cart.gfx.set(t.base);let n=(e,n)=>O(e,n,t.c);Y(i)===`line`?w6(t.x0,t.y0,e.x,e.y,n):Y(i)===`rect`||Y(i)===`rectf`?T6(t.x0,t.y0,e.x,e.y,Y(i)===`rectf`,n):(Y(i)===`circ`||Y(i)===`circf`)&&E6(t.x0,t.y0,e.x,e.y,Y(i)===`circf`,n),k(),j(),M()}function F(e){let t=e&15,i=e>>4;t=Math.min(t,16-Y(r)),i=Math.min(i,16-Y(r)),K(n,i*16+t),K(s,null)}function ne(){return Y(s)?{a:Math.min(Y(s).x0,Y(s).x1),b:Math.max(Y(s).x0,Y(s).x1),c:Math.min(Y(s).y0,Y(s).y1),d:Math.max(Y(s).y0,Y(s).y1)}:{a:0,b:Y(_)-1,c:0,d:Y(_)-1}}function re(e){let t=e.b-e.a+1,n=e.d-e.c+1,r=new Uint8Array(t*n);for(let i=0;i<n;i++)for(let n=0;n<t;n++)r[i*t+n]=D(e.a+n,e.c+i);return{w:t,h:n,data:r}}function ie(e,t,n=t.w,r=t.h){for(let i=0;i<r;i++)for(let r=0;r<n;r++)O(e.a+r,e.c+i,t.data[i*n+r])}function I(e){let t=ne(),n=re(t),r={w:n.w,h:n.h,data:new Uint8Array(n.data.length)};for(let t=0;t<n.h;t++)for(let i=0;i<n.w;i++)r.data[t*n.w+i]=e?n.data[t*n.w+(n.w-1-i)]:n.data[(n.h-1-t)*n.w+i];ie(t,r),w()}function L(){let e=ne(),t=re(e),n=Math.min(t.w,t.h),r={w:n,h:n,data:new Uint8Array(n*n)};for(let e=0;e<n;e++)for(let i=0;i<n;i++)r.data[i*n+(n-1-e)]=t.data[e*t.w+i];ie(e,r),w()}function R(e,t){let n=ne(),r=re(n),i={w:r.w,h:r.h,data:new Uint8Array(r.data.length)};for(let n=0;n<r.h;n++)for(let a=0;a<r.w;a++)i.data[(n+t+r.h)%r.h*r.w+(a+e+r.w)%r.w]=r.data[n*r.w+a];ie(n,i),w()}function ae(){let e=ne(),t=re(e);t.data.fill(0),ie(e,t),w()}function z(e){h=re(ne()),$.status=`Copied ${h.w}×${h.h} pixels${e?` (cut)`:``}.`,e&&ae()}function oe(){if(!h){$.status=`Clipboard is empty.`;return}let e=Y(s)?ne():{a:0,c:0};ie({a:e.a,c:e.c},h),w()}function se(e){let t=1<<e,i=!($.cart.flags[Y(n)]&t);for(let e=0;e<Y(r);e++)for(let a=0;a<Y(r);a++){let r=Y(n)+e*16+a;i?$.cart.flags[r]|=t:$.cart.flags[r]&=~t}w()}ah(()=>{$.register(`sprites`,C),N()});var ce=ib();bu(`keydown`,la,function(e){if($.tab!==`sprites`||$.modal||$.confirm)return;let t=e.target&&e.target.tagName;if(t===`INPUT`||t===`TEXTAREA`||t===`SELECT`)return;let r=e.ctrlKey||e.metaKey,o=e.key.toLowerCase();if(r){o===`c`?(e.preventDefault(),z(!1)):o===`x`?(e.preventDefault(),z(!0)):o===`v`&&(e.preventDefault(),oe());return}if(e.altKey)return;let c={p:`pencil`,e:`eraser`,f:`fill`,l:`line`,i:`pick`,s:`select`};if(o===`r`)K(i,e.shiftKey?`rectf`:`rect`,!0);else if(o===`c`)K(i,e.shiftKey?`circf`:`circ`,!0);else if(c[o])K(i,c[o],!0);else if(o===`h`)I(!0);else if(o===`v`)I(!1);else if(o===`o`)L();else if(o===`g`)K(l,!Y(l));else if(o===`[`)K(a,(Y(a)+15)%16);else if(o===`]`)K(a,(Y(a)+1)%16);else if(o===`delete`||o===`backspace`)ae();else if(o===`escape`)K(s,null);else if(o===`arrowleft`&&e.shiftKey)R(-1,0);else if(o===`arrowright`&&e.shiftKey)R(1,0);else if(o===`arrowup`&&e.shiftKey)R(0,-1);else if(o===`arrowdown`&&e.shiftKey)R(0,1);else if(o===`arrowleft`)F(Math.max(0,Y(n)-1));else if(o===`arrowright`)F(Math.min(255,Y(n)+1));else if(o===`arrowup`)F(Math.max(0,Y(n)-16));else if(o===`arrowdown`)F(Math.min(255,Y(n)+16));else return;e.preventDefault()});var le=q(ce),ue=q(le),de=q(ue);ap(de,17,()=>S,wf,(e,t)=>{let n=nn(()=>A(Y(t),4)),r=()=>Y(n)[0],a=()=>Y(n)[1],o=()=>Y(n)[2],s=()=>Y(n)[3];var c=tb();let l;var u=_a(c,!0);as(()=>{l=pp(c,1,`btn icon tl svelte-154une2`,null,l,{on:Y(i)===r()}),sm(c,`title`,`${a()??``} (${o()??``})`),sm(c,`aria-label`,a()),sm(c,`data-tool`,r()),Q(u,s())}),X(`click`,c,()=>K(i,r(),!0)),Z(e,c)});var fe=J(de,4),pe=J(fe,2),me=J(pe,2),B=J(me,2),he=J(B,2),ge=J(he,2),_e=J(ge,2),V=J(_e,2);H(ue);var ve=J(ue,2),ye=q(ve);sm(ye,`width`,480),sm(ye,`height`,480),Tm(ye,e=>u=e,()=>u),H(ve);var be=J(ve,2),xe=J(q(be),2),Se=_a(xe,!0),Ce=J(xe,4),we=_a(Ce),Te=J(Ce,2),Ee=e=>{var t=nb(),n=_a(J(ga(t),2));as((e,t)=>Q(n,`${Y(c).x??``},${Y(c).y??``} = ${e??``} ${t??``}`),[()=>D(Y(c).x,Y(c).y),()=>t_[D(Y(c).x,Y(c).y)]]),Z(e,t)},et=tn(()=>Y(c)&&E(Y(c).x,Y(c).y));hf(Te,e=>{Y(et)&&e(Ee)});var tt=J(Te,4);let U;H(be);var nt=J(be,2),rt=J(q(nt),2);ap(rt,21,()=>e_,wf,(e,t,n)=>{var r=rb();let i;sm(r,`data-color`,n);var s=q(r);s.textContent=n===0?`∅`:``,H(r),as(()=>{i=pp(r,1,`sw svelte-154une2`,null,i,{c1:Y(a)===n,c2:Y(o)===n}),hp(r,`background:${Y(t)??``}`),sm(r,`title`,`${n} ${t_[n]??``}`),sm(r,`aria-label`,`Colour ${n} ${t_[n]??``}`)}),X(`click`,r,()=>K(a,n,!0)),X(`contextmenu`,r,e=>{e.preventDefault(),K(o,n,!0)}),Z(e,r)}),H(rt);var it=J(rt,2),at=q(it),ot=J(at),st=J(ot),W=J(st);H(it),H(nt),H(le);var ct=J(le,2),lt=q(ct),ut=J(q(lt),2);Tm(ut,e=>d=e,()=>d);var dt=J(ut,2);ap(J(q(dt),2),16,()=>[1,2,4],wf,(e,t)=>{var i=tb();let a;var o=_a(i);as(()=>{a=pp(i,1,`btn small`,null,a,{on:Y(r)===t}),sm(i,`data-bsize`,t),Q(o,`${t??``}×${t??``}`)}),X(`click`,i,()=>function(e){K(r,e,!0),F(Y(n)),K(s,null)}(t)),Z(e,i)}),H(dt),H(lt);var ft=J(lt,2),pt=q(ft),mt=_a(J(q(pt)));H(pt);var _t=J(pt,2);ap(_t,20,()=>[0,1,2,3,4,5,6,7],wf,(e,t)=>{var n=tb();let r;var i=_a(n,!0);as(()=>{r=pp(n,1,`fl svelte-154une2`,null,r,{on:Y(x)>>t&1}),sm(n,`title`,`Flag bit ${t??``} (fget(n,${t??``}))`),sm(n,`aria-label`,`Flag ${t??``}`),Q(i,t)}),X(`click`,n,()=>se(t)),Z(e,n)}),H(_t),H(ft);var vt=J(ft,2),yt=q(vt);ap(J(q(yt)),16,()=>[`dark`,`light`,`sky`],wf,(e,t)=>{var n=tb();let r;var i=_a(n,!0);as(()=>{r=pp(n,1,`mini svelte-154une2`,null,r,{on:Y(g)===t}),sm(n,`aria-label`,`${t??``} background`),Q(i,t[0])}),X(`click`,n,()=>K(g,t,!0)),Z(e,n)}),H(yt);var bt=J(yt,2),xt=q(bt);Tm(xt,e=>f=e,()=>f);var St=J(xt,2);Tm(St,e=>p=e,()=>p),H(bt),H(vt);var Ct=J(vt,2),wt=q(Ct),G=J(wt,2),Tt=J(G,2),Et=J(Tt,2),en=J(Et,2),rn=J(en,2),an=J(rn,2);H(Ct),H(ct),H(ce),as((e,t)=>{Q(Se,Y(n)),Q(we,`${Y(y)??``},${Y(b)??``}`),U=pp(tt,1,`btn small`,null,U,{on:Y(l)}),hp(at,`background:${e_[Y(a)]??``}`),Q(ot,` ${Y(a)??``} ${t_[Y(a)]??``} `),hp(st,`background:${e_[Y(o)]??``}`),Q(W,` alt ${Y(o)??``}`),Q(mt,`sprite ${Y(n)??``}${Y(r)>1?`…`:``} · value ${Y(x)??``}`),sm(xt,`width`,Y(_)),sm(xt,`height`,Y(_)),hp(xt,`width:${Y(_)??``}px;height:${Y(_)??``}px`),sm(St,`width`,Y(_)*3),sm(St,`height`,Y(_)*3),hp(St,`width:${e??``}px;height:${t??``}px`)},[()=>Math.min(Y(_)*3,96),()=>Math.min(Y(_)*3,96)]),X(`click`,fe,()=>I(!0)),X(`click`,pe,()=>I(!1)),X(`click`,me,L),X(`click`,B,()=>R(-1,0)),X(`click`,he,()=>R(1,0)),X(`click`,ge,()=>R(0,-1)),X(`click`,_e,()=>R(0,1)),X(`click`,V,ae),X(`pointerdown`,ye,function(e){u.setPointerCapture?.(e.pointerId);let t=ee(e),n=e.button===2,r=Y(n?o:a);if(e.altKey||Y(i)===`pick`)E(t.x,t.y)&&K(n?o:a,D(t.x,t.y),!0),Y(i)===`pick`&&e.altKey;else if(Y(i)===`select`)m={kind:`select`,x0:t.x,y0:t.y},K(s,{x0:t.x,y0:t.y,x1:t.x,y1:t.y},!0);else if(Y(i)===`fill`)eb(t.x,t.y,Y(_),Y(_),D,O,(Y(i),r)),w();else if(Y(i)===`pencil`||Y(i)===`eraser`){let e=Y(i)===`eraser`?0:r;m={kind:`free`,last:t,c:e},P(t.x,t.y,e),k(),j(),M()}else m={kind:`shape`,x0:t.x,y0:t.y,base:$.cart.gfx.slice(),c:r},te(t)}),X(`pointermove`,ye,function(e){let t=ee(e);if(K(c,t,!0),!m){k();return}let n=m;n.kind===`free`?(w6(n.last.x,n.last.y,t.x,t.y,(e,t)=>P(e,t,n.c)),n.last=t,k(),j(),M()):n.kind===`shape`?te(t):n.kind===`select`&&K(s,{x0:n.x0,y0:n.y0,x1:Math.max(0,Math.min(Y(_)-1,t.x)),y1:Math.max(0,Math.min(Y(_)-1,t.y))},!0)}),X(`pointerup`,ye,function(e){if(!m)return;let t=m;m=null,t.kind===`select`?Y(s)&&Y(s).x0===Y(s).x1&&Y(s).y0===Y(s).y1&&t.x0===Y(s).x1&&(t.y0,Y(s).y1):w()}),bu(`pointerleave`,ye,function(){K(c,null),m||k()}),X(`contextmenu`,ye,e=>e.preventDefault()),X(`click`,tt,()=>K(l,!Y(l))),X(`pointerdown`,ut,function(e){let t=d.getBoundingClientRect(),n=Math.floor((e.clientX-t.left)/t.width*16),r=Math.floor((e.clientY-t.top)/t.height*16);F(Math.max(0,Math.min(15,r))*16+Math.max(0,Math.min(15,n)))}),X(`click`,wt,()=>z(!1)),X(`click`,G,()=>z(!0)),X(`click`,Tt,oe),X(`click`,Et,()=>C.undo()),X(`click`,en,()=>C.redo()),X(`click`,rn,async function(){try{let e=await Tv(`image/*,.png,.gif,.jpg,.jpeg,.webp`,[{description:`Image`,accept:{"image/*":[`.png`,`.gif`,`.jpg`,`.jpeg`,`.webp`]}}]);if(!e)return;let t=await createImageBitmap(new Blob([e.bytes])),n=document.createElement(`canvas`);n.width=128,n.height=128;let r=n.getContext(`2d`,{willReadFrequently:!0}),i=Math.min(1,128/t.width,128/t.height);r.drawImage(t,0,0,Math.round(t.width*i),Math.round(t.height*i));let a=r.getImageData(0,0,128,128).data,o=$.cart.gfx;for(let e=0;e<16384;e++){if(a[e*4+3]<128){o[e]=0;continue}let t=1,n=1e9;for(let r=1;r<16;r++){let i=n_[r],o=(i[0]-a[e*4])**2+(i[1]-a[e*4+1])**2+(i[2]-a[e*4+2])**2;o<n&&(n=o,t=r)}o[e]=t}w(),$.toast(`Imported ${e.name} onto the sprite sheet (nearest palette colours).`,`ok`)}catch(e){$.toast(`Could not import image: `+e.message,`error`)}}),X(`click`,an,async function(){let e=document.createElement(`canvas`);e.width=512,e.height=512;let t=e.getContext(`2d`);t.imageSmoothingEnabled=!1;let n=document.createElement(`canvas`);n.width=128,n.height=128;let r=n.getContext(`2d`),i=r.createImageData(128,128);for(let e=0;e<16384;e++){let t=$.cart.gfx[e];i.data.set([...n_[t],t===0?0:255],e*4)}r.putImageData(i,0,0),t.drawImage(n,0,0,512,512);let a=await wv(await new Promise(t=>e.toBlob(t,`image/png`)),$.safeName()+`-sprites.png`,[{description:`PNG image`,accept:{"image/png":[`.png`]}}]);a&&$.toast(`Sprite sheet exported: `+a.name,`ok`)}),Z(e,ce),gt()}xu([`click`,`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var ob=rd(`<button> </button>`),sb=rd(`<div class="grid svelte-1fv3ygx"></div>`),cb=rd(`<div class="frame svelte-1fv3ygx"></div>`),lb=rd(`<div class="cursor svelte-1fv3ygx"></div> <!>`,1),ub=rd(`<div class="selbox svelte-1fv3ygx"></div>`),db=rd(`<span>Tile <b> </b> = <b> </b></span>`),fb=rd(`<span class="dim svelte-1fv3ygx">Hover the map…</span>`),pb=rd(`<div class="me svelte-1fv3ygx"><section class="main svelte-1fv3ygx"><div class="toolbar svelte-1fv3ygx"><!> <span class="sep svelte-1fv3ygx"></span> <span class="label">Zoom</span> <!> <button title="Grid (G)">Grid</button> <button title="Show a 16×16 tile screen frame at the cursor">Screen frame</button> <span class="sp svelte-1fv3ygx"></span> <button class="btn small" title="Undo (Ctrl+Z)">↶ Undo</button> <button class="btn small" title="Redo (Ctrl+Y)">↷ Redo</button> <button class="btn small danger">Clear map</button></div> <div><div class="stage svelte-1fv3ygx"><canvas aria-label="Map editor canvas" class="svelte-1fv3ygx"></canvas> <!> <!> <!></div></div> <div class="status svelte-1fv3ygx"><!> <span class="dim svelte-1fv3ygx">Middle-drag or hold Space + drag to pan · right-click erases · Alt+click picks</span></div></section> <aside class="side svelte-1fv3ygx"><div class="box svelte-1fv3ygx"><div class="label">Tiles <span class="dimt svelte-1fv3ygx">click · drag for a block (max 8×8)</span></div> <canvas width="384" height="384" class="tiles svelte-1fv3ygx" aria-label="Tile palette"></canvas> <div class="info svelte-1fv3ygx">Selected: tile <b class="svelte-1fv3ygx"> </b> </div></div> <div class="box svelte-1fv3ygx"><div class="label">Selection</div> <div class="acts svelte-1fv3ygx"><button class="btn small" title="Ctrl+C">Copy</button> <button class="btn small" title="Ctrl+X">Cut</button> <button class="btn small" title="Ctrl+V (at cursor)">Paste</button> <button class="btn small" title="Delete">Clear</button></div> <p class="dim svelte-1fv3ygx">Map: 128×64 tiles. Draw it from Lua with <code class="svelte-1fv3ygx">map(cx, cy, sx, sy, cw, ch)</code>. Tile 0 is empty and is not drawn.</p></div></aside></div>`);function mb(e,t){ht(t,!0);let n=Ti(2),r=Ti(`pencil`),i=Ti(oa({x:1,y:0,w:1,h:1})),a=Ti(null),o,s,c,l=null,u=Ti(null),d=null,f=Ti(!0),p=Ti(!0),m=null,h=null,g=Ti(!1),_=tn(()=>8*Y(n)),v=new C6(()=>$.cart.map.slice(),e=>{$.cart.map.set(e),$.touch(`map`),S()}),y=[[`pencil`,`Pencil`,`P`,`✎`],[`eraser`,`Eraser`,`E`,`⌫`],[`fill`,`Flood fill`,`F`,`▼`],[`line`,`Line`,`L`,`╱`],[`rect`,`Rectangle outline`,`R`,`▭`],[`rectf`,`Filled rectangle`,`Shift+R`,`■`],[`pick`,`Pick tile`,`I`,`◉`],[`select`,`Select region`,`S`,`⬚`]];function b(){m||(m=document.createElement(`canvas`),m.width=128,m.height=128);let e=m.getContext(`2d`),t=e.createImageData(128,128),n=$.cart.gfx;for(let e=0;e<16384;e++){let r=n[e];r!==0&&(t.data[e*4]=n_[r][0],t.data[e*4+1]=n_[r][1],t.data[e*4+2]=n_[r][2],t.data[e*4+3]=255)}e.putImageData(t,0,0)}function x(e,t,n){let r=$.cart.map[n*128+t];e.fillStyle=t+n&1?`#0e1530`:`#0b1126`,e.fillRect(t*Y(_),n*Y(_),Y(_),Y(_)),r&&e.drawImage(m,(r&15)*8,(r>>4)*8,8,8,t*Y(_),n*Y(_),Y(_),Y(_))}function S(){if(!o)return;b();let e=o.getContext(`2d`);e.imageSmoothingEnabled=!1;for(let t=0;t<64;t++)for(let n=0;n<128;n++)x(e,n,t);C()}function C(){if(!s)return;let e=s.getContext(`2d`);e.imageSmoothingEnabled=!1,e.fillStyle=`#0b1126`,e.fillRect(0,0,384,384);for(let t=0;t<256;t++){let n=t&15,r=t>>4;n+r&1&&(e.fillStyle=`#0e1530`,e.fillRect(n*24,r*24,24,24))}e.drawImage(m,0,0,384,384),e.strokeStyle=`#ffffff12`;for(let t=1;t<16;t++)e.beginPath(),e.moveTo(t*24+.5,0),e.lineTo(t*24+.5,384),e.moveTo(0,t*24+.5),e.lineTo(384,t*24+.5),e.stroke();e.strokeStyle=`#f4c34d`,e.lineWidth=2,e.strokeRect(Y(i).x*24+1,Y(i).y*24+1,Y(i).w*24-2,Y(i).h*24-2)}Eo(()=>{$.rev.gfx,$.rev.map,$.rev.cart,Y(n),Y(i),o&&iu(S)}),Eo(()=>{$.rev.cart,v.reset(),K(u,null)});let w=e=>{let t=o.getBoundingClientRect();return{x:Math.floor((e.clientX-t.left)/Y(_)),y:Math.floor((e.clientY-t.top)/Y(_))}},T=(e,t)=>e>=0&&t>=0&&e<128&&t<64;function E(e,t,n,r){T(e,t)&&($.cart.map[t*128+e]=n,x(r||o.getContext(`2d`),e,t))}function D(e,t,n){let r=o.getContext(`2d`);for(let a=0;a<Y(i).h;a++)for(let o=0;o<Y(i).w;o++)E(e+o,t+a,n?0:(Y(i).y+a)*16+Y(i).x+o,r)}let O=()=>Y(i).y*16+Y(i).x;function k(e){let t=l;$.cart.map.set(t.base);let n=t.erase?0:O(),i=(e,t)=>{T(e,t)&&($.cart.map[t*128+e]=n)};Y(r)===`line`?w6(t.x0,t.y0,e.x,e.y,i):T6(t.x0,t.y0,e.x,e.y,Y(r)===`rectf`,i),S()}function j(){v.record(),$.touch(`map`)}let M=null;function N(e){let t=s.getBoundingClientRect();return{x:Math.max(0,Math.min(15,Math.floor((e.clientX-t.left)/t.width*16))),y:Math.max(0,Math.min(15,Math.floor((e.clientY-t.top)/t.height*16)))}}function ee(){return Y(u)?{a:Math.min(Y(u).x0,Y(u).x1),b:Math.max(Y(u).x0,Y(u).x1),c:Math.min(Y(u).y0,Y(u).y1),d:Math.max(Y(u).y0,Y(u).y1)}:null}function P(e){let t=ee();if(!t){$.status=`Select a region first (S tool).`;return}let n=t.b-t.a+1,r=t.d-t.c+1,i=new Uint8Array(n*r);for(let e=0;e<r;e++)for(let r=0;r<n;r++)i[e*n+r]=$.cart.map[(t.c+e)*128+t.a+r];d={w:n,h:r,data:i},$.status=`Copied ${n}×${r} tiles.`,e&&te()}function te(){let e=ee();if(e){for(let t=e.c;t<=e.d;t++)for(let n=e.a;n<=e.b;n++)$.cart.map[t*128+n]=0;j(),S()}}function F(){if(!d){$.status=`Clipboard is empty.`;return}let e=Y(a)&&T(Y(a).x,Y(a).y)?Y(a):ee()?{x:ee().a,y:ee().c}:{x:0,y:0};for(let t=0;t<d.h;t++)for(let n=0;n<d.w;n++)T(e.x+n,e.y+t)&&($.cart.map[(e.y+t)*128+e.x+n]=d.data[t*d.w+n]);j(),S()}function ne(e){if(e.type===`keyup`){e.code===`Space`&&K(g,!1);return}if($.tab!==`map`||$.modal||$.confirm)return;let t=e.target&&e.target.tagName;if(t===`INPUT`||t===`TEXTAREA`||t===`SELECT`)return;let i=e.ctrlKey||e.metaKey,a=e.key.toLowerCase();if(e.code===`Space`){K(g,!0),e.preventDefault();return}if(i){a===`c`?(e.preventDefault(),P(!1)):a===`x`?(e.preventDefault(),P(!0)):a===`v`&&(e.preventDefault(),F());return}if(e.altKey)return;let o={p:`pencil`,e:`eraser`,f:`fill`,l:`line`,i:`pick`,s:`select`};if(a===`r`)K(r,e.shiftKey?`rectf`:`rect`,!0);else if(o[a])K(r,o[a],!0);else if(a===`g`)K(f,!Y(f));else if(a===`=`||a===`+`)K(n,Math.min(4,Y(n)+1),!0);else if(a===`-`)K(n,Math.max(1,Y(n)-1),!0);else if(a===`delete`||a===`backspace`)te();else if(a===`escape`)K(u,null);else return;e.preventDefault()}ah(()=>{$.register(`map`,v),b(),S()});let re=tn(()=>{let e=ee();return e?`left:${e.a*Y(_)}px;top:${e.c*Y(_)}px;width:${(e.b-e.a+1)*Y(_)}px;height:${(e.d-e.c+1)*Y(_)}px`:``});var ie=pb();bu(`keydown`,la,ne),bu(`keyup`,la,ne);var I=q(ie),L=q(I),R=q(L);ap(R,17,()=>y,wf,(e,t)=>{let n=nn(()=>A(Y(t),4)),i=()=>Y(n)[0],a=()=>Y(n)[1],o=()=>Y(n)[2],s=()=>Y(n)[3];var c=ob();let l;var u=_a(c,!0);as(()=>{l=pp(c,1,`btn icon tl svelte-1fv3ygx`,null,l,{on:Y(r)===i()}),sm(c,`title`,`${a()??``} (${o()??``})`),sm(c,`aria-label`,a()),sm(c,`data-tool`,i()),Q(u,s())}),X(`click`,c,()=>K(r,i(),!0)),Z(e,c)});var ae=J(R,6);ap(ae,16,()=>[1,2,3,4],wf,(e,t)=>{var r=ob();let i;var a=_a(r);as(()=>{i=pp(r,1,`btn small`,null,i,{on:Y(n)===t}),sm(r,`data-zoom`,t),Q(a,`${t??``}×`)}),X(`click`,r,()=>K(n,t,!0)),Z(e,r)});var z=J(ae,2);let oe;var se=J(z,2);let ce;var le=J(se,4),ue=J(le,2),de=J(ue,2);H(L);var fe=J(L,2);let pe;var me=q(fe),B=q(me);Tm(B,e=>o=e,()=>o);var he=J(B,2),ge=e=>{var t=sb();as(()=>hp(t,`--ts:${Y(_)??``}px`)),Z(e,t)};hf(he,e=>{Y(f)&&e(ge)});var _e=J(he,2),V=e=>{var t=lb(),n=ga(t),o=J(n,2),s=e=>{var t=cb();as(()=>hp(t,`left:${Y(a).x*Y(_)}px;top:${Y(a).y*Y(_)}px;width:${16*Y(_)}px;height:${16*Y(_)}px`)),Z(e,t)};hf(o,e=>{Y(p)&&e(s)}),as(()=>hp(n,`left:${Y(a).x*Y(_)}px;top:${Y(a).y*Y(_)}px;width:${(Y(r)===`pencil`||Y(r)===`eraser`?Y(i).w*Y(_):Y(_))??``}px;height:${(Y(r)===`pencil`||Y(r)===`eraser`?Y(i).h*Y(_):Y(_))??``}px`)),Z(e,t)},ve=tn(()=>Y(a)&&T(Y(a).x,Y(a).y));hf(_e,e=>{Y(ve)&&e(V)});var ye=J(_e,2),be=e=>{var t=ub();as(()=>hp(t,Y(re))),Z(e,t)};hf(ye,e=>{Y(u)&&e(be)}),H(me),H(fe),Tm(fe,e=>c=e,()=>c);var xe=J(fe,2),Se=q(xe),Ce=e=>{var t=db(),n=J(q(t)),r=_a(n),i=_a(J(n,2),!0);H(t),as(()=>{Q(r,`${Y(a).x??``},${Y(a).y??``}`),Q(i,$.cart.map[Y(a).y*128+Y(a).x])}),Z(e,t)},we=tn(()=>Y(a)&&T(Y(a).x,Y(a).y)),Te=e=>{Z(e,fb())};hf(Se,e=>{Y(we)?e(Ce):e(Te,-1)}),et(2),H(xe),H(I);var Ee=J(I,2),tt=q(Ee),U=J(q(tt),2);Tm(U,e=>s=e,()=>s);var nt=J(U,2),rt=J(q(nt)),it=_a(rt,!0),at=J(rt);H(nt),H(tt);var ot=J(tt,2),st=J(q(ot),2),W=q(st),ct=J(W,2),lt=J(ct,2),ut=J(lt,2);H(st),et(2),H(ot),H(Ee),H(ie),as(e=>{oe=pp(z,1,`btn small`,null,oe,{on:Y(f)}),ce=pp(se,1,`btn small`,null,ce,{on:Y(p)}),pe=pp(fe,1,`scroller svelte-1fv3ygx`,null,pe,{pan:Y(g)}),hp(me,`width:${128*Y(_)}px;height:${64*Y(_)}px`),sm(B,`width`,128*Y(_)),sm(B,`height`,64*Y(_)),Q(it,e),Q(at,` (${Y(i).w??``}×${Y(i).h??``})`)},[()=>O()]),X(`click`,z,()=>K(f,!Y(f))),X(`click`,se,()=>K(p,!Y(p))),X(`click`,le,()=>v.undo()),X(`click`,ue,()=>v.redo()),X(`click`,de,function(){$.askConfirm(`Clear the whole map?`,`Every tile will be set to 0. You can undo this with Ctrl+Z.`,()=>{$.cart.map.fill(0),j(),S()},`Clear map`)}),X(`pointerdown`,B,function(e){if(e.button===1||Y(g)){h={x:e.clientX,y:e.clientY,sl:c.scrollLeft,st:c.scrollTop},o.setPointerCapture?.(e.pointerId),e.preventDefault();return}o.setPointerCapture?.(e.pointerId);let t=w(e),n=e.button===2||Y(r)===`eraser`;if(e.altKey||Y(r)===`pick`){if(T(t.x,t.y)){let e=$.cart.map[t.y*128+t.x];K(i,{x:e&15,y:e>>4,w:1,h:1},!0)}}else if(Y(r)===`select`)l={kind:`select`,x0:t.x,y0:t.y},K(u,{x0:t.x,y0:t.y,x1:t.x,y1:t.y},!0);else if(Y(r)===`fill`){let e=n?0:O();eb(t.x,t.y,128,64,(e,t)=>$.cart.map[t*128+e],(e,t,n)=>{$.cart.map[t*128+e]=n},e),j(),S()}else Y(r)===`pencil`||Y(r)===`eraser`?(l={kind:`free`,last:t,erase:n},D(t.x,t.y,n)):(l={kind:`shape`,x0:t.x,y0:t.y,base:$.cart.map.slice(),erase:n},k(t))}),X(`pointermove`,B,function(e){if(h){c.scrollLeft=h.sl-(e.clientX-h.x),c.scrollTop=h.st-(e.clientY-h.y);return}let t=w(e);K(a,t,!0);let n=l;n&&(n.kind===`free`?(w6(n.last.x,n.last.y,t.x,t.y,(e,t)=>D(e,t,n.erase)),n.last=t):n.kind===`shape`?k(t):n.kind===`select`&&K(u,{x0:n.x0,y0:n.y0,x1:Math.max(0,Math.min(127,t.x)),y1:Math.max(0,Math.min(63,t.y))},!0))}),X(`pointerup`,B,function(){if(h=null,!l)return;let e=l;l=null,e.kind!==`select`&&j()}),bu(`pointerleave`,B,()=>K(a,null)),X(`contextmenu`,B,e=>e.preventDefault()),X(`pointerdown`,U,function(e){s.setPointerCapture?.(e.pointerId);let t=N(e);M=t,K(i,{x:t.x,y:t.y,w:1,h:1},!0),(Y(r)===`eraser`||Y(r)===`pick`)&&K(r,`pencil`)}),X(`pointermove`,U,function(e){if(!M)return;let t=N(e),n=Math.min(M.x,t.x),r=Math.min(M.y,t.y);K(i,{x:n,y:r,w:Math.min(8,Math.abs(t.x-M.x)+1),h:Math.min(8,Math.abs(t.y-M.y)+1)},!0)}),X(`pointerup`,U,function(){M=null}),X(`click`,W,()=>P(!1)),X(`click`,ct,()=>P(!0)),X(`click`,lt,F),X(`click`,ut,te),Z(e,ie),gt()}xu([`click`,`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var hb=rd(`<button><canvas width="40" height="18" class="svelte-hkoskc"></canvas> <i class="svelte-hkoskc"></i></button>`),gb=rd(`<button class="btn small warn"> </button>`),_b=rd(`<button><canvas width="32" height="16" class="svelte-hkoskc"></canvas><i class="svelte-hkoskc"> </i></button>`),vb=rd(`<button> </button>`),yb=rd(`<button> <i class="svelte-hkoskc"> </i></button>`),bb=rd(`<div class="ph svelte-hkoskc"></div>`),xb=rd(`<button class="cell svelte-hkoskc"> </button>`),Sb=rd(`<span class="dim svelte-hkoskc"> </span>`),Cb=rd(`Step <b class="svelte-hkoskc"> </b> <!>`,1),wb=rd(`<span class="dim svelte-hkoskc">Click or drag to draw pitch · right-click removes a note · lanes below paint volume, wave and effect · Space plays</span>`),Tb=rd(`<div class="sx svelte-hkoskc"><section class="slots svelte-hkoskc"><div class="label">SFX slots</div> <div class="grid svelte-hkoskc"></div></section> <section class="main svelte-hkoskc"><div class="bar svelte-hkoskc"><button class="btn primary" title="Play / stop (Space)"> </button> <span class="label">Slot</span><b class="cn svelte-hkoskc"> </b> <label class="num svelte-hkoskc"><span class="label">Speed</span><input type="range" min="1" max="32" aria-label="Speed" class="svelte-hkoskc"/><b class="svelte-hkoskc"> </b></label> <label class="num svelte-hkoskc"><span class="label">Loop</span> <input class="field n svelte-hkoskc" type="number" min="0" max="32" aria-label="Loop start"/> <input class="field n svelte-hkoskc" type="number" min="0" max="32" aria-label="Loop end"/></label> <span class="sp svelte-hkoskc"></span> <button class="btn small" title="Undo (Ctrl+Z)">↶</button> <button class="btn small" title="Redo (Ctrl+Y)">↷</button></div> <div class="tools svelte-hkoskc"><label class="chk svelte-hkoskc"><input type="checkbox"/> brush overwrites wave/fx when editing pitch</label> <span class="sp svelte-hkoskc"></span> <button class="btn small">Copy</button> <button class="btn small">Paste</button> <button class="btn small">+1</button> <button class="btn small">−1</button> <button class="btn small">+12</button> <button class="btn small">−12</button> <button class="btn small">Reverse</button> <button class="btn small danger">Clear</button></div> <div class="tools gens svelte-hkoskc"><span class="label">Generate</span> <!></div> <div class="brushes svelte-hkoskc"><div class="grp svelte-hkoskc"><span class="label">Wave (1-8)</span> <div class="wv svelte-hkoskc"></div></div> <div class="grp svelte-hkoskc"><span class="label">Volume</span> <div class="vv svelte-hkoskc"></div></div> <div class="grp svelte-hkoskc"><span class="label">Effect</span> <div class="fv svelte-hkoskc"></div></div></div> <div class="editor svelte-hkoskc"><div class="pw svelte-hkoskc"><canvas class="pitch svelte-hkoskc" aria-label="Pitch editor"></canvas> <!></div> <div class="lane svelte-hkoskc"><span class="ll label svelte-hkoskc">Vol</span> <div class="pw svelte-hkoskc"><canvas height="64" class="vol svelte-hkoskc" aria-label="Volume editor"></canvas> <!></div></div> <div class="lane svelte-hkoskc"><span class="ll label svelte-hkoskc">Wave</span> <div class="cells svelte-hkoskc"></div></div> <div class="lane svelte-hkoskc"><span class="ll label svelte-hkoskc">FX</span> <div class="cells svelte-hkoskc"></div></div> <div class="readout svelte-hkoskc"><!></div></div></section></div>`);function Eb(e,t){ht(t,!0);let n=[8,7,5,10,11,12,15,13].map(e=>e_[e]),r=Ti(0),i=oa({wave:3,vol:5,fx:0}),a=Ti(!1),o=Ti(void 0),s=Ti(void 0),c=oa([]),l=oa([]),u=Ti(-1),d=Ti(-1),f=Ti(-1),p=null,m=null,h=0,g=tn(()=>($.rev.cart,$.cart.sfx[Y(r)])),_=new C6(()=>$.cart.sfx.map(e=>({speed:e.speed,ls:e.loopStart,le:e.loopEnd,st:e.steps.slice()})),e=>{e.forEach((e,t)=>{let n=$.cart.sfx[t];n.speed=e.speed,n.loopStart=e.ls,n.loopEnd=e.le,n.steps.set(e.st)}),$.touch(`sfx`),y()}),v=()=>{_.record(),$.touch(`sfx`),y()};function y(){b(),x(),S()}function b(){if(!Y(o))return;let e=Y(o).getContext(`2d`),t=$.cart.sfx[Y(r)];e.fillStyle=`#080d1e`,e.fillRect(0,0,704,256);for(let t=0;t<64;t++){let n=(63-t)*4;e.fillStyle=[1,3,6,8,10].includes(t%12)?`#0b1226`:`#0e162d`,e.fillRect(0,n,704,4),t%12==0&&(e.fillStyle=`#2a3a74`,e.fillRect(0,n+4-1,704,1),e.fillStyle=`#5d6c9c`,e.font=`9px monospace`,e.fillText(`C`+(t/12+2),2,n-1))}for(let t=0;t<=32;t++)e.fillStyle=t%4==0?`#2a3a74`:`#141d3a`,e.fillRect(t*22,0,1,256);t.loopEnd>t.loopStart&&(e.fillStyle=`#3fa46818`,e.fillRect(t.loopStart*22,0,(t.loopEnd-t.loopStart)*22,256),e.fillStyle=`#3fa468`,e.fillRect(t.loopStart*22,0,2,256),e.fillRect(t.loopEnd*22-2,0,2,256));for(let r=0;r<32;r++){let i=r*4,a=t.steps[i],o=t.steps[i+1],s=t.steps[i+2],c=t.steps[i+3];if(s===0){e.fillStyle=`#ffffff10`,e.fillRect(r*22+3,(63-a)*4+1,16,2);continue}let l=(63-a)*4;e.globalAlpha=.35+s/7*.65,e.fillStyle=n[o],e.fillRect(r*22+1,l,20,256-l),e.globalAlpha=1,e.fillStyle=`#fff`,e.fillRect(r*22+1,l,20,2),c&&(e.fillStyle=`#04122a`,e.font=`bold 10px monospace`,e.fillText(String(c),r*22+7,l+12>254?l-2:l+12))}Y(u)>=0&&(e.strokeStyle=`#ffffff66`,e.strokeRect(Y(u)*22+.5,.5,21,255))}function x(){if(!Y(s))return;let e=Y(s).getContext(`2d`),t=$.cart.sfx[Y(r)];e.fillStyle=`#080d1e`,e.fillRect(0,0,704,64);for(let t=1;t<=7;t++)e.fillStyle=`#141d3a`,e.fillRect(0,64-t*8,704,1);for(let r=0;r<32;r++){let i=t.steps[r*4+2],a=t.steps[r*4+1];e.fillStyle=i?n[a]:`#222c55`,e.fillRect(r*22+2,64-Math.max(1,i)*8+1,18,Math.max(1,i)*8-1)}}function S(){for(let e=0;e<64;e++){let t=c[e];if(!t)continue;let r=t.getContext(`2d`),i=$.cart.sfx[e];r.fillStyle=`#0a1028`,r.fillRect(0,0,40,18);for(let e=0;e<32;e++){let t=i.steps[e*4+2];if(!t)continue;let a=i.steps[e*4],o=2+Math.round(a/63*14);r.fillStyle=n[i.steps[e*4+1]],r.globalAlpha=.5+t/14,r.fillRect(Math.floor(e*1.25),18-o,1,o)}r.globalAlpha=1}}function C(e,t){let r=e.getContext(`2d`);r.fillStyle=`#080d1e`,r.fillRect(0,0,32,16),r.strokeStyle=n[t],r.lineWidth=1.5,r.beginPath();let i=7;for(let e=0;e<32;e++){let n=e/16%1,a;switch(t){case 0:a=Math.sin(n*6.283);break;case 1:a=1-4*Math.abs(n-.5);break;case 2:a=2*n-1;break;case 3:a=n<.5?1:-1;break;case 4:a=n<.25?1:-1;break;case 5:a=n<.125?1:-1;break;case 6:i=i*16807%0x7fffffff,a=i/0x7fffffff*2-1;break;default:a=(Math.sin(n*6.283)+.5*Math.sin(n*12.566)+.3*Math.sin(n*25.1))*.62}let o=8-a*6;e===0?r.moveTo(e,o):r.lineTo(e,o)}r.stroke()}Eo(()=>{$.rev.sfx,$.rev.cart,Y(r),Y(u),Y(o)&&iu(y)}),Eo(()=>{$.rev.cart,_.reset()});let w=(e,t)=>{let n=t.getBoundingClientRect();return Math.max(0,Math.min(31,Math.floor((e.clientX-n.left)/n.width*32)))},T=e=>{let t=Y(o).getBoundingClientRect();return Math.max(0,Math.min(63,63-Math.floor((e.clientY-t.top)/t.height*64)))};function E(e,t,n){let o=$.cart.sfx[Y(r)],s=e*4;if(n){o.steps[s+2]=0;return}let c=o.steps[s+2];o.steps[s]=t,(c===0||Y(a))&&(o.steps[s+1]=i.wave,o.steps[s+3]=i.fx),c===0&&(o.steps[s+2]=i.vol||1)}function D(e){let t=$.cart.sfx[Y(r)],n=e*4;t.steps[n+2]&&($.audio.ensure(),$.audio.setCart($.cart),$.audio.synth.previewStep(t.steps[n],t.steps[n+1],t.steps[n+2],0))}function O(e){let t=Y(s).getBoundingClientRect(),n=w(e,Y(s)),a=Math.max(0,Math.min(7,Math.round((1-(e.clientY-t.top)/t.height)*8))),o=n*4,c=$.cart.sfx[Y(r)];c.steps[o+2]=a,a>0&&c.steps[o+1]===0&&c.steps[o]===0&&!c.steps[o+3]&&(c.steps[o+1]=i.wave),y()}let k=null;function A(e,t,n){n.currentTarget.releasePointerCapture?.(n.pointerId),k=e;let a=$.cart.sfx[Y(r)];a.steps[t*4+(e===`wave`?1:3)]=e===`wave`?i.wave:i.fx,$.touch(`sfx`),y()}function j(e,t,n){if(n.buttons===1&&k===e){let n=$.cart.sfx[Y(r)];n.steps[t*4+(e===`wave`?1:3)]=e===`wave`?i.wave:i.fx,$.touch(`sfx`),y()}}function M(e,t){let n=$.cart.sfx[Y(r)];t=Math.max(0,Math.min(32,+t||0)),e===`s`?n.loopStart=t:n.loopEnd=t,v()}function N(e){let t=$.cart.sfx[Y(r)];for(let n=0;n<32;n++)t.steps[n*4]=Math.max(0,Math.min(63,t.steps[n*4]+e));v()}let ee=(e,t)=>e+Math.floor(Math.random()*(t-e+1)),P={Coin(){let e=ee(30,40);return{speed:3,steps:[[e,3,6,0],[e+12,3,6,0],[e+12,3,4,5]]}},Laser(){let e=[],t=ee(48,58);for(let n=0;n<10;n++)e.push([Math.max(4,t-n*5),ee(0,1)?2:3,6-Math.floor(n/3),0]);return{speed:2,steps:e}},Boom(){let e=[];for(let t=0;t<20;t++)e.push([Math.max(0,22-t),6,Math.max(1,7-Math.floor(t/3)),t<2?0:3]);return{speed:4,steps:e}},Jump(){let e=[],t=ee(20,28);for(let n=0;n<6;n++)e.push([t+n*3,3,5-Math.floor(n/3),0]);return{speed:2,steps:e}},Power(){let e=[],t=ee(24,32);return[0,4,7,12,16,19,24].forEach((n,r)=>e.push([t+n,4,6-Math.floor(r/3),0])),{speed:3,steps:e}},Hit(){return{speed:3,steps:[[ee(14,24),6,7,3],[ee(8,14),6,4,5]]}},Blip(){return{speed:3,steps:[[ee(36,52),1,6,0],[ee(36,52),1,3,5]]}},Siren(){let e=[];for(let t=0;t<16;t++)e.push([t%2?40:34,3,5,1]);return{speed:5,steps:e}},Random(){let e=[],t=ee(4,20);for(let n=0;n<t;n++)e.push([ee(10,55),ee(0,7),ee(2,7),ee(0,3)===0?ee(1,7):0]);return{speed:ee(2,9),steps:e}}};function te(e){let t=P[e](),n=$.cart.sfx[Y(r)];n.steps.fill(0),n.speed=t.speed,n.loopStart=0,n.loopEnd=0,t.steps.slice(0,32).forEach((e,t)=>n.steps.set(e,t*4)),v(),F()}function F(){$.audio.ensure(),$.audio.setCart($.cart),$.audio.synth.playSfx(Y(r),0),re()}function ne(){$.audio.synth.stopChannel(-1),K(f,-1)}function re(){cancelAnimationFrame(h);let e=()=>{let t=$.audio.synth.sfxv[0];t.idx===Y(r)?(K(f,Math.floor(t.t/Math.max(1,$.cart.sfx[Y(r)].speed)),!0),h=requestAnimationFrame(e)):K(f,-1)};h=requestAnimationFrame(e)}let ie=tn(()=>Y(f)>=0);ah(()=>($.register(`sfx`,_),l.forEach((e,t)=>e&&C(e,t)),y(),()=>cancelAnimationFrame(h)));var I=Tb();bu(`keydown`,la,function(e){if($.tab!==`sfx`||$.modal||$.confirm)return;let t=e.target&&e.target.tagName;t!==`INPUT`&&t!==`TEXTAREA`&&t!==`SELECT`&&(e.code===`Space`&&!e.ctrlKey?(e.preventDefault(),document.activeElement?.blur?.(),Y(ie)?ne():F()):e.ctrlKey||e.metaKey||e.altKey||(e.key===`ArrowRight`?(K(r,Math.min(63,Y(r)+1),!0),e.preventDefault()):e.key===`ArrowLeft`?(K(r,Math.max(0,Y(r)-1),!0),e.preventDefault()):e.key===`ArrowDown`?(K(r,Math.min(63,Y(r)+8),!0),e.preventDefault()):e.key===`ArrowUp`?(K(r,Math.max(0,Y(r)-8),!0),e.preventDefault()):/^[1-8]$/.test(e.key)&&(i.wave=e.key-1)))}),bu(`pointerup`,la,()=>{p&&(p=null,v()),k&&(k=null,v())});var L=q(I),R=J(q(L),2);ap(R,20,()=>({length:64}),wf,(e,t,n)=>{var i=hb();let a;sm(i,`aria-label`,`SFX ${n}`),sm(i,`data-slot`,n);var o=q(i);Tm(o,(e,t)=>c[t]=e,e=>c?.[e],()=>[n]);var s=J(o,2);s.textContent=n,H(i),as(e=>a=pp(i,1,`slot svelte-hkoskc`,null,a,{on:Y(r)===n,used:e}),[()=>$.cart.sfx[n].steps.some((e,t)=>t%4==2&&e)]),X(`click`,i,()=>K(r,n,!0)),Z(e,i)}),H(R),H(L);var ae=J(L,2),z=q(ae),oe=q(z),se=_a(oe,!0),ce=J(oe,3),le=_a(ce,!0),ue=J(ce,2),de=J(q(ue));im(de);var fe=_a(J(de),!0);H(ue);var pe=J(ue,2),me=J(q(pe),2);im(me);var B=J(me,2);im(B),H(pe);var he=J(pe,4),ge=J(he,2);H(z);var _e=J(z,2),V=q(_e),ve=q(V);im(ve),et(),H(V);var ye=J(V,4),be=J(ye,2),xe=J(be,2),Se=J(xe,2),Ce=J(Se,2),we=J(Ce,2),Te=J(we,2),Ee=J(Te,2);H(_e);var tt=J(_e,2);ap(J(q(tt),2),17,()=>Object.keys(P),wf,(e,t)=>{var n=gb(),r=_a(n,!0);as(()=>{sm(n,`data-gen`,Y(t)),Q(r,Y(t))}),X(`click`,n,()=>te(Y(t))),Z(e,n)}),H(tt);var U=J(tt,2),nt=q(U),rt=J(q(nt),2);ap(rt,21,()=>i_,wf,(e,t,n)=>{var r=_b();let a;sm(r,`data-wave`,n);var o=q(r);Tm(o,(e,t)=>l[t]=e,e=>l?.[e],()=>[n]);var s=_a(J(o),!0);H(r),as(()=>{a=pp(r,1,`wb svelte-hkoskc`,null,a,{on:i.wave===n}),sm(r,`title`,Y(t)),sm(r,`aria-label`,`Wave ${Y(t)??``}`),Q(s,Y(t))}),X(`click`,r,()=>i.wave=n),Z(e,r)}),H(rt),H(nt);var it=J(nt,2),at=J(q(it),2);ap(at,20,()=>[1,2,3,4,5,6,7],wf,(e,t)=>{var n=vb();let r;var a=_a(n,!0);as(()=>{r=pp(n,1,`vb svelte-hkoskc`,null,r,{on:i.vol===t}),sm(n,`aria-label`,`Volume ${t??``}`),Q(a,t)}),X(`click`,n,()=>i.vol=t),Z(e,n)}),H(at),H(it);var ot=J(it,2),st=J(q(ot),2);ap(st,21,()=>a_,wf,(e,t,n)=>{var r=yb();let a;sm(r,`data-fx`,n);var o=q(r,!0);o.nodeValue=n;var s=_a(J(o),!0);H(r),as(()=>{a=pp(r,1,`fb svelte-hkoskc`,null,a,{on:i.fx===n}),sm(r,`title`,Y(t)),sm(r,`aria-label`,`Effect ${Y(t)??``}`),Q(s,Y(t))}),X(`click`,r,()=>i.fx=n),Z(e,r)}),H(st),H(ot),H(U);var W=J(U,2),ct=q(W),lt=q(ct);sm(lt,`height`,256),Tm(lt,e=>K(o,e),()=>Y(o));var ut=J(lt,2),dt=e=>{var t=bb();as(()=>hp(t,`left:${Y(f)*22}px;height:256px`)),Z(e,t)};hf(ut,e=>{Y(f)>=0&&e(dt)}),H(ct);var ft=J(ct,2),pt=J(q(ft),2),mt=q(pt);Tm(mt,e=>K(s,e),()=>Y(s));var _t=J(mt,2),vt=e=>{var t=bb();as(()=>hp(t,`left:${Y(f)*22}px;height:64px`)),Z(e,t)};hf(_t,e=>{Y(f)>=0&&e(vt)}),H(pt),H(ft);var yt=J(ft,2),bt=J(q(yt),2);ap(bt,21,()=>({length:32}),wf,(e,t,r)=>{var i=xb();sm(i,`aria-label`,`Wave of step ${r}`);var a=_a(i,!0);as(()=>{hp(i,`background:${(Y(g).steps[r*4+2]?n[Y(g).steps[r*4+1]]:`#161f45`)??``}`),Q(a,Y(g).steps[r*4+2]?Y(g).steps[r*4+1]+1:``)}),X(`pointerdown`,i,e=>A(`wave`,r,e)),bu(`pointerenter`,i,e=>j(`wave`,r,e)),Z(e,i)}),H(bt),H(yt);var xt=J(yt,2),St=J(q(xt),2);ap(St,21,()=>({length:32}),wf,(e,t,n)=>{var r=vb();let i;sm(r,`aria-label`,`Effect of step ${n}`);var a=_a(r,!0);as(()=>{i=pp(r,1,`cell fxc svelte-hkoskc`,null,i,{has:Y(g).steps[n*4+3]>0&&Y(g).steps[n*4+2]>0}),Q(a,Y(g).steps[n*4+2]&&Y(g).steps[n*4+3]?Y(g).steps[n*4+3]:``)}),X(`pointerdown`,r,e=>A(`fx`,n,e)),bu(`pointerenter`,r,e=>j(`fx`,n,e)),Z(e,r)}),H(St),H(xt);var Ct=J(xt,2),wt=q(Ct),G=e=>{var t=Cb(),n=J(ga(t)),r=_a(n,!0),i=J(n),a=J(i),o=e=>{var t=Sb(),n=_a(t);as(e=>Q(n,`| cursor pitch ${e??``}`),[()=>s_(Y(d))]),Z(e,t)};hf(a,e=>{Y(d)>=0&&e(o)}),as((e,t)=>{Q(r,Y(u)),Q(i,` · ${e??``} (${t??``} Hz) · ${i_[Y(g).steps[Y(u)*4+1]]??``} · vol ${Y(g).steps[Y(u)*4+2]??``} · ${a_[Y(g).steps[Y(u)*4+3]]??``} `)},[()=>s_(Y(g).steps[Y(u)*4]),()=>Math.round(c_(Y(g).steps[Y(u)*4]))]),Z(e,t)},Tt=e=>{Z(e,wb())};hf(wt,e=>{Y(u)>=0?e(G):e(Tt,-1)}),H(Ct),H(W),H(ae),H(I),as(()=>{Q(se,Y(ie)?`■ Stop`:`▶ Play`),Q(le,Y(r)),am(de,Y(g).speed),Q(fe,Y(g).speed),am(me,Y(g).loopStart),am(B,Y(g).loopEnd),sm(lt,`width`,704),sm(mt,`width`,704)}),X(`click`,oe,()=>Y(ie)?ne():F()),X(`input`,de,e=>($.cart.sfx[Y(r)].speed=+e.target.value,$.touch(`sfx`))),X(`change`,de,()=>v()),X(`change`,me,e=>M(`s`,e.target.value)),X(`change`,B,e=>M(`e`,e.target.value)),X(`click`,he,()=>_.undo()),X(`click`,ge,()=>_.redo()),mm(ve,()=>Y(a),e=>K(a,e)),X(`click`,ye,function(){let e=$.cart.sfx[Y(r)];m={speed:e.speed,ls:e.loopStart,le:e.loopEnd,st:e.steps.slice()},$.status=`Copied SFX ${Y(r)}.`}),X(`click`,be,function(){if(!m){$.status=`Nothing copied yet.`;return}let e=$.cart.sfx[Y(r)];e.speed=m.speed,e.loopStart=m.ls,e.loopEnd=m.le,e.steps.set(m.st),v()}),X(`click`,xe,()=>N(1)),X(`click`,Se,()=>N(-1)),X(`click`,Ce,()=>N(12)),X(`click`,we,()=>N(-12)),X(`click`,Te,function(){let e=$.cart.sfx[Y(r)],t=e.steps.slice();for(let n=0;n<32;n++)for(let r=0;r<4;r++)e.steps[n*4+r]=t[(31-n)*4+r];v()}),X(`click`,Ee,function(){let e=$.cart.sfx[Y(r)];e.steps.fill(0),e.loopStart=0,e.loopEnd=0,e.speed=8,v()}),X(`pointerdown`,lt,function(e){Y(o).setPointerCapture?.(e.pointerId);let t=w(e,Y(o)),n=T(e),r=e.button===2;p={kind:`pitch`,erase:r},E(t,n,r),r||D(t),y()}),X(`pointermove`,lt,function(e){let t=w(e,Y(o)),n=T(e);if(K(u,t,!0),K(d,n,!0),p&&p.kind===`pitch`){let e=$.cart.sfx[Y(r)].steps[t*4];E(t,n,p.erase),!p.erase&&e!==n&&D(t),b(),x()}}),bu(`pointerleave`,lt,()=>{K(u,-1),K(d,-1)}),X(`contextmenu`,lt,e=>e.preventDefault()),X(`pointerdown`,mt,function(e){Y(s).setPointerCapture?.(e.pointerId),p={kind:`vol`},O(e)}),X(`pointermove`,mt,function(e){p&&p.kind===`vol`?O(e):K(u,w(e,Y(s)),!0)}),Z(e,I),gt()}xu([`click`,`input`,`change`,`pointerdown`,`pointermove`,`contextmenu`]);var e8=rd(`<span class="lp svelte-ovw5c8" title="loop back to here">↺</span>`),t8=rd(`<button role="option"><span class="oi-n svelte-ovw5c8"> </span><span class="oi-p svelte-ovw5c8"> </span> <!></button>`),n8=rd(`<span class="ch svelte-ovw5c8"><b class="svelte-ovw5c8"> </b><button title="Mute channel for preview"> </button></span>`),r8=rd(`<span><button data-f="0"> </button> <button data-f="1"> </button> <button data-f="2"> </button></span>`),i8=rd(`<div><span class="rn svelte-ovw5c8"> </span> <!></div>`),a8=rd(`<button> </button>`),o8=rd(`<label class="sl svelte-ovw5c8"><span class="label"> </span><input type="range" min="0"/><b class="svelte-ovw5c8"> </b></label>`),s8=rd('<div class="mu svelte-ovw5c8"><section class="orderp svelte-ovw5c8"><div class="label">Song order <span class="dimt svelte-ovw5c8"> </span></div> <div class="olist svelte-ovw5c8" role="listbox" aria-label="Song order"></div> <div class="obtns svelte-ovw5c8"><button class="btn small" title="Insert current pattern after selection">+ Add</button> <button class="btn small" title="Put the current pattern in this slot">Set</button> <button class="btn small">Del</button> <button class="btn small">▲</button> <button class="btn small">▼</button> <button title="Loop back to this entry at the end of the song">↺ Loop</button></div> <p class="dimp svelte-ovw5c8">music(n) starts the song at order position n. The song ends (or loops back) after the last entry.</p></section> <section class="center svelte-ovw5c8"><div class="bar svelte-ovw5c8"><button class="btn primary" title="Play / stop song (Space)"> </button> <button class="btn" title="Loop this pattern (Shift+Space)"> </button> <label class="chk svelte-ovw5c8"><input type="checkbox"/> follow</label> <span class="sep svelte-ovw5c8"></span> <span class="label">Pattern</span> <button class="btn small icon" aria-label="Previous pattern">◀</button> <b class="pn svelte-ovw5c8"> </b> <button class="btn small icon" aria-label="Next pattern">▶</button> <label class="num svelte-ovw5c8"><span class="label">Rows</span><input class="field n svelte-ovw5c8" type="number" min="1" max="32" aria-label="Pattern rows"/></label> <label class="num svelte-ovw5c8"><span class="label">Speed</span><input class="field n svelte-ovw5c8" type="number" min="1" max="48" aria-label="Ticks per row"/><span class="dimt svelte-ovw5c8"> </span></label> <span class="sep svelte-ovw5c8"></span> <span class="label">Octave</span> <button class="btn small icon" aria-label="Octave down">−</button><b class="pn svelte-ovw5c8"> </b><button class="btn small icon" aria-label="Octave up">+</button> <label class="num svelte-ovw5c8"><span class="label">Step</span><input class="field n svelte-ovw5c8" type="number" min="0" max="8" aria-label="Edit step"/></label> <span class="sp svelte-ovw5c8"></span> <button class="btn small" title="Undo (Ctrl+Z)">↶</button> <button class="btn small" title="Redo (Ctrl+Y)">↷</button></div> <div class="tracker svelte-ovw5c8" role="grid" aria-label="Pattern editor"><div class="thead svelte-ovw5c8"><span class="rn svelte-ovw5c8"></span> <!></div> <div class="tbody svelte-ovw5c8"></div></div> <div class="tfoot svelte-ovw5c8"><button class="btn small">Copy pat</button> <button class="btn small">Paste pat</button> <button class="btn small">Duplicate → free slot</button> <button class="btn small">+1</button> <button class="btn small">−1</button> <button class="btn small">+12</button> <button class="btn small">−12</button> <button class="btn small danger">Clear pat</button> <button class="btn small warn" title="Render the whole song to a .wav file">Export WAV</button> <span class="dimp svelte-ovw5c8">Keys: Z S X D C V G B H N J M = notes · Q 2 W 3 E R… upper octave · ` = note off · 0-9 A-F in inst/vol columns · Del clears</span></div></section> <section class="inst svelte-ovw5c8"><div class="label">Instruments</div> <div class="igrid svelte-ovw5c8"></div> <label class="f2 svelte-ovw5c8"><span class="label">Name</span><input class="field" maxlength="12" aria-label="Instrument name"/></label> <div class="label">Wave</div> <div class="wv svelte-ovw5c8"></div> <!> <canvas width="240" height="64" class="env svelte-ovw5c8"></canvas> <div class="audrow svelte-ovw5c8"><button class="btn small">▶ Test note</button> <button class="btn small">▶ +7</button></div> <p class="dimp svelte-ovw5c8">Instruments are shared by the whole song. Tracker notes use the instrument entered in the cell.</p></section></div>');function c8(e,t){ht(t,!0);let n=Ti(0),r=Ti(oa({row:0,ch:0,field:0})),i=Ti(4),a=Ti(1),o=Ti(0),s=Ti(0),c=Ti(oa({pos:-1,row:-1,pat:-1})),l=Ti(!0),u=oa([!1,!1,!1,!1]),d,f=0,p=null,m=tn(()=>($.rev.cart,$.rev.song,$.cart.song)),h=tn(()=>($.rev.song,$.rev.cart,$.cart.song.patterns[Y(n)])),g=tn(()=>($.rev.song,$.rev.cart,$.cart.song.instruments[Y(o)])),_=tn(()=>Math.round(1800/Math.max(1,Y(h).speed))),v=new C6(()=>({pats:$.cart.song.patterns.map(e=>({len:e.len,speed:e.speed,cells:e.cells.slice()})),order:$.cart.song.order.slice(),loop:$.cart.song.loop,insts:$.cart.song.instruments.map(e=>({...e}))}),e=>{let t=$.cart.song;e.pats.forEach((e,n)=>{let r=t.patterns[n];r.len=e.len,r.speed=e.speed,r.cells.set(e.cells)}),t.order=e.order.slice(),t.loop=e.loop,e.insts.forEach((e,n)=>Object.assign(t.instruments[n],e)),$.touch(`song`)}),y=()=>{v.record(),$.touch(`song`)};Eo(()=>{$.rev.cart,v.reset()});let b={KeyZ:0,KeyS:1,KeyX:2,KeyD:3,KeyC:4,KeyV:5,KeyG:6,KeyB:7,KeyH:8,KeyN:9,KeyJ:10,KeyM:11,KeyQ:12,Digit2:13,KeyW:14,Digit3:15,KeyE:16,KeyR:17,Digit5:18,KeyT:19,Digit6:20,KeyY:21,Digit7:22,KeyU:23,KeyI:24},x=(e,t)=>(e*4+t)*3;function S(e,t=Y(r).ch){$.audio.ensure(),$.audio.setCart($.cart),$.audio.synth.triggerNote(t===void 0?3:t,e,Y(o),15),$.audio.synth.musv[t].autoOff=30}function C(e,t,n){let{row:i,ch:a,field:o}=Y(r);i+=e,n&&((o+=n)>2&&(o=0,a++),o<0&&(o=2,a--)),t&&(a+=t),a>3&&(a=0),a<0&&(a=3),i=Math.max(0,Math.min(Y(h).len-1,i)),K(r,{row:i,ch:a,field:o},!0)}function w(e){Y(h).len=Math.max(1,Math.min(32,+e||32)),Y(r).row>=Y(h).len&&K(r,{...Y(r),row:Y(h).len-1},!0),y()}function T(e){let t=Y(h).cells;for(let n=0;n<128;n++){let r=t[n*3];r>0&&r<127&&(t[n*3]=Math.max(1,Math.min(84,r+e)))}y()}function E(e){let t=$.cart.song.order,n=Y(s)+e;n<0||n>=t.length||([t[Y(s)],t[n]]=[t[n],t[Y(s)]],K(s,n),y())}function D(){for(let e=0;e<64;e++)if(!$.cart.song.patterns[e].cells.some((e,t)=>t%3==0&&e))return e;return-1}function O(e,t){Y(g)[e]=typeof t==`string`&&e!==`name`?+t:t,$.touch(`song`),j()}function k(){v.record()}function j(){if(!d)return;let e=d.getContext(`2d`);e.fillStyle=`#080d1e`,e.fillRect(0,0,240,64);let t=e=>.003*1.6**e,n=t(Y(g).a),r=t(Y(g).d),i=t(Y(g).r),a=Y(g).s/15,o=.35,s=n+r+o+i,c=e=>e/s*232+4,l=e=>58-e*52*(Y(g).vol/15);e.strokeStyle=e_[10],e.lineWidth=2,e.beginPath(),e.moveTo(c(0),l(0)),e.lineTo(c(n),l(1)),e.lineTo(c(n+r),l(a)),e.lineTo(c(n+r+o),l(a)),e.lineTo(c(s),l(0)),e.stroke(),e.fillStyle=`#5d6c9c`,e.font=`9px monospace`,e.fillText(`A D S R`,6,10)}Eo(()=>{$.rev.song,$.rev.cart,Y(o),d&&j()});function M(){let e=$.audio.synth;e.music.playing?e.stopMusic():($.audio.ensure(),$.audio.setCart($.cart),e.playMusic(Y(s)),ee())}function N(){$.audio.ensure(),$.audio.setCart($.cart),$.audio.synth.playPattern(Y(n),!0),ee()}function ee(){cancelAnimationFrame(f);let e=()=>{let t=$.audio.synth;if(t.music.playing){let r=t.lastRow||{pos:0,row:0};K(c,{pos:t.music.solo===void 0?r.pos:-1,row:r.row,pat:t.music.pat},!0),Y(l)&&Y(c).pat!==Y(n)&&(K(n,Y(c).pat,!0),Y(c).pos>=0&&K(s,Y(c).pos,!0)),f=requestAnimationFrame(e)}else K(c,{pos:-1,row:-1,pat:-1},!0)};f=requestAnimationFrame(e)}let P=tn(()=>Y(c).row>=0),te=(e,t,n)=>Y(h).cells[(e*4+t)*3+n],F=e=>e===0?`---`:e===127?`===`:s_(e-1),ne=e=>e.toString(16).toUpperCase(),re=tn(()=>Array.from({length:Y(h).len},(e,t)=>t));ah(()=>($.register(`music`,v),j(),()=>{cancelAnimationFrame(f),$.audio.synth.mutedCh.fill(!1)}));var ie=s8();bu(`keydown`,la,function(e){if($.tab!==`music`||$.modal||$.confirm)return;let t=e.target&&e.target.tagName;if(t===`INPUT`||t===`TEXTAREA`||t===`SELECT`||e.ctrlKey||e.metaKey||e.altKey)return;let n=e.code,s=e.key;if(n===`Space`){e.preventDefault(),document.activeElement?.blur?.(),e.shiftKey?N():M();return}if(s===`ArrowUp`){e.preventDefault(),C(-1,0,0);return}if(s===`ArrowDown`){e.preventDefault(),C(1,0,0);return}if(s===`ArrowLeft`){e.preventDefault(),C(0,0,-1);return}if(s===`ArrowRight`){e.preventDefault(),C(0,0,1);return}if(s===`Tab`){e.preventDefault(),C(0,e.shiftKey?-1:1,0);return}if(s===`PageUp`){e.preventDefault(),C(-8,0,0);return}if(s===`PageDown`){e.preventDefault(),C(8,0,0);return}if(s===`Home`){e.preventDefault(),K(r,{...Y(r),row:0},!0);return}if(s===`End`){e.preventDefault(),K(r,{...Y(r),row:Y(h).len-1},!0);return}if(s===`[`){K(i,Math.max(1,Y(i)-1),!0);return}if(s===`]`){K(i,Math.min(6,Y(i)+1),!0);return}let c=Y(h).cells,l=x(Y(r).row,Y(r).ch);if(s===`Delete`||s===`Backspace`)e.preventDefault(),Y(r).field===0?c[l]=0:Y(r).field===1?c[l+1]=0:c[l+2]=15,y(),C(s===`Backspace`?-1:Y(a),0,0);else if(Y(r).field===0){if(s==="`"||s===`1`||n===`Backquote`){e.preventDefault(),c[l]=127,y(),C(Y(a),0,0);return}if(n in b){e.preventDefault();let t=Math.min(83,(Y(i)-2)*12+b[n]);if(t<0)return;(function(e,t,n){let r=Y(h).cells,i=x(e,t);r[i]=n+1,r[i+1]=Y(o),r[i+2]===0&&(r[i+2]=15)})(Y(r).row,Y(r).ch,t),y(),S(t,Y(r).ch),C(Y(a),0,0)}}else if(/^[0-9a-fA-F]$/.test(s)){e.preventDefault();let t=parseInt(s,16);Y(r).field===1?(c[l+1]=t,K(o,t,!0)):c[l+2]=t,y(),C(Y(a),0,0)}});var I=q(ie),L=q(I),R=_a(J(q(L)));H(L);var ae=J(L,2);ap(ae,21,()=>Y(m).order,wf,(e,t,i)=>{var a=t8();let o;sm(a,`data-order`,i);var l=q(a),u=_a(l,!0),d=J(l),f=_a(d),p=J(d,2),h=e=>{Z(e,e8())};hf(p,e=>{Y(m).loop===i&&e(h)}),H(a),as((e,t)=>{o=pp(a,1,`oi svelte-ovw5c8`,null,o,{sel:Y(s)===i,now:Y(c).pos===i}),sm(a,`aria-selected`,Y(s)===i),Q(u,e),Q(f,`pat ${t??``}`)},[()=>i.toString().padStart(2,`0`),()=>Y(t).toString().padStart(2,`0`)]),X(`click`,a,()=>function(e){K(s,e,!0),K(n,$.cart.song.order[e],!0),K(r,{...Y(r),row:0},!0)}(i)),Z(e,a)}),H(ae);var z=J(ae,2),oe=q(z),se=J(oe,2),ce=J(se,2),le=J(ce,2),ue=J(le,2),de=J(ue,2);let fe;H(z),et(2),H(I);var pe=J(I,2),me=q(pe),B=q(me),he=_a(B,!0),ge=J(B,2),_e=_a(ge,!0),V=J(ge,2),ve=q(V);im(ve),et(),H(V);var ye=J(V,6),be=J(ye,2),xe=_a(be,!0),Se=J(be,2),Ce=J(Se,2),we=J(q(Ce));im(we),H(Ce);var Te=J(Ce,2),Ee=J(q(Te));im(Ee);var tt=_a(J(Ee));H(Te);var U=J(Te,6),nt=J(U),rt=_a(nt,!0),it=J(nt),at=J(it,2),ot=J(q(at));im(ot),H(at);var st=J(at,4),W=J(st,2);H(me);var ct=J(me,2),lt=q(ct);ap(J(q(lt),2),16,()=>[0,1,2,3],wf,(e,t)=>{var n=n8(),r=q(n),i=_a(r),a=J(r);let o;var s=_a(a,!0);H(n),as(()=>{Q(i,`CH ${t+1}`),o=pp(a,1,`mut svelte-ovw5c8`,null,o,{on:u[t]}),sm(a,`aria-label`,`Mute channel ${t+1}`),Q(s,u[t]?`muted`:`M`)}),X(`click`,a,()=>function(e){u[e]=!u[e],$.audio.synth.mutedCh[e]=u[e]}(t)),Z(e,n)}),H(lt);var ut=J(lt,2);ap(ut,20,()=>Y(re),e=>e,(e,t)=>{var i=i8();let a;var o=q(i),s=_a(o,!0);ap(J(o,2),16,()=>[0,1,2,3],wf,(e,n)=>{var i=r8();let a;var o=q(i);let s;var c=_a(o,!0),l=J(o,2);let u;var d=_a(l,!0),f=J(l,2);let p;var m=_a(f,!0);H(i),as((e,h,g,_,v)=>{a=pp(i,1,`cell svelte-ovw5c8`,null,a,{has:e}),s=pp(o,1,`f nt svelte-ovw5c8`,null,s,{cf:Y(r).row===t&&Y(r).ch===n&&Y(r).field===0,off:h}),sm(o,`data-r`,t),sm(o,`data-c`,n),Q(c,g),u=pp(l,1,`f in svelte-ovw5c8`,null,u,{cf:Y(r).row===t&&Y(r).ch===n&&Y(r).field===1}),Q(d,_),p=pp(f,1,`f vl svelte-ovw5c8`,null,p,{cf:Y(r).row===t&&Y(r).ch===n&&Y(r).field===2}),Q(m,v)},[()=>te(t,n,0)>0,()=>te(t,n,0)===127,()=>F(te(t,n,0)),()=>te(t,n,0)>0&&te(t,n,0)<127?ne(te(t,n,1)):`·`,()=>te(t,n,0)>0&&te(t,n,0)<127||te(t,n,2)!==15?ne(te(t,n,2)):`·`]),X(`click`,o,()=>K(r,{row:t,ch:n,field:0},!0)),X(`click`,l,()=>K(r,{row:t,ch:n,field:1},!0)),X(`click`,f,()=>K(r,{row:t,ch:n,field:2},!0)),Z(e,i)}),H(i),as(e=>{a=pp(i,1,`trow svelte-ovw5c8`,null,a,{beat:t%4==0,bar:t%16==0,play:Y(c).row===t&&Y(c).pat===Y(n),crow:Y(r).row===t}),Q(s,e)},[()=>t.toString(16).toUpperCase().padStart(2,`0`)]),Z(e,i)}),H(ut),H(ct);var dt=J(ct,2),ft=q(dt),pt=J(ft,2),mt=J(pt,2),_t=J(mt,2),vt=J(_t,2),yt=J(vt,2),bt=J(yt,2),xt=J(bt,2),St=J(xt,2);et(2),H(dt),H(pe);var Ct=J(pe,2),wt=J(q(Ct),2);ap(wt,21,()=>Y(m).instruments,wf,(e,t,n)=>{var r=a8();let i;sm(r,`data-inst`,n);var a=_a(r,!0);as(e=>{i=pp(r,1,`ib svelte-ovw5c8`,null,i,{sel:Y(o)===n}),sm(r,`title`,Y(t).name),Q(a,e)},[()=>ne(n)]),X(`click`,r,()=>K(o,n,!0)),Z(e,r)}),H(wt);var G=J(wt,2),Tt=J(q(G));im(Tt),H(G);var Et=J(G,4);ap(Et,21,()=>i_,wf,(e,t,n)=>{var r=a8();let i;var a=_a(r,!0);as(()=>{i=pp(r,1,`wb svelte-ovw5c8`,null,i,{on:Y(g).wave===n}),Q(a,Y(t))}),X(`click`,r,()=>{O(`wave`,n),k()}),Z(e,r)}),H(Et);var en=J(Et,2);ap(en,16,()=>[[`vol`,`Volume`,15],[`a`,`Attack`,15],[`d`,`Decay`,15],[`s`,`Sustain`,15],[`r`,`Release`,15],[`vib`,`Vibrato`,15]],wf,(e,t)=>{let n=nn(()=>A(t,3)),r=()=>Y(n)[0],i=()=>Y(n)[1],a=()=>Y(n)[2];var o=o8(),s=q(o),c=_a(s,!0),l=J(s);im(l);var u=_a(J(l),!0);H(o),as(()=>{Q(c,i()),sm(l,`max`,a()),am(l,Y(g)[r()]),sm(l,`aria-label`,i()),Q(u,Y(g)[r()])}),X(`input`,l,e=>O(r(),e.target.value)),X(`change`,l,k),Z(e,o)});var rn=J(en,2);Tm(rn,e=>d=e,()=>d);var an=J(rn,2),on=q(an),sn=J(on,2);H(an),et(2),H(Ct),H(ie),as(e=>{Q(R,`${Y(m).order.length??``}/64`),fe=pp(de,1,`btn small`,null,fe,{on:Y(m).loop===Y(s)}),Q(he,Y(P)&&Y(c).pos>=0?`■ Stop`:`▶ Song`),Q(_e,Y(P)&&Y(c).pos<0?`■ Stop`:`↻ Pattern`),sm(be,`data-pat`,Y(n)),Q(xe,e),am(we,Y(h).len),am(Ee,Y(h).speed),Q(tt,`${Y(_)??``} bpm`),Q(rt,Y(i)),am(Tt,Y(g).name)},[()=>Y(n).toString().padStart(2,`0`)]),X(`click`,oe,function(){let e=$.cart.song.order;e.length>=64||(e.splice(Y(s)+1,0,Y(n)),K(s,Math.min(e.length-1,Y(s)+1),!0),y())}),X(`click`,se,function(){$.cart.song.order[Y(s)]=Y(n),y()}),X(`click`,ce,function(){let e=$.cart.song;e.order.length<=1?$.status=`The song needs at least one order entry.`:(e.order.splice(Y(s),1),e.loop>=e.order.length&&(e.loop=e.order.length-1),K(s,Math.min(Y(s),e.order.length-1),!0),K(n,e.order[Y(s)],!0),y())}),X(`click`,le,()=>E(-1)),X(`click`,ue,()=>E(1)),X(`click`,de,function(){let e=$.cart.song;e.loop=e.loop===Y(s)?-1:Y(s),y()}),X(`click`,B,M),X(`click`,ge,()=>Y(P)?($.audio.synth.stopMusic(),void 0):N()),mm(ve,()=>Y(l),e=>K(l,e)),X(`click`,ye,()=>K(n,Math.max(0,Y(n)-1),!0)),X(`click`,Se,()=>K(n,Math.min(63,Y(n)+1),!0)),X(`change`,we,e=>w(e.target.value)),X(`change`,Ee,e=>function(e){Y(h).speed=Math.max(1,Math.min(48,+e||15)),y()}(e.target.value)),X(`click`,U,()=>K(i,Math.max(1,Y(i)-1),!0)),X(`click`,it,()=>K(i,Math.min(6,Y(i)+1),!0)),pm(ot,()=>Y(a),e=>K(a,e)),X(`click`,st,()=>v.undo()),X(`click`,W,()=>v.redo()),X(`click`,ft,function(){p={len:Y(h).len,speed:Y(h).speed,cells:Y(h).cells.slice()},$.status=`Copied pattern ${Y(n)}.`}),X(`click`,pt,function(){p?(Y(h).len=p.len,Y(h).speed=p.speed,Y(h).cells.set(p.cells),y()):$.status=`Copy a pattern first.`}),X(`click`,mt,function(){let e=D();if(e<0){$.toast(`No empty pattern slots left.`,`warn`);return}let t=$.cart.song.patterns[e];t.len=Y(h).len,t.speed=Y(h).speed,t.cells.set(Y(h).cells),K(n,e,!0),y(),$.status=`Duplicated into pattern ${e}.`}),X(`click`,_t,()=>T(1)),X(`click`,vt,()=>T(-1)),X(`click`,yt,()=>T(12)),X(`click`,bt,()=>T(-12)),X(`click`,xt,function(){let e=__();Y(h).cells.set(e.cells),y()}),X(`click`,St,async function(){try{let e=22050,t=2205,n=new bv(e);n.setCart($.cart),n.playMusic(0);let r=[],i=[],a=!1,o=0,s=0;for(;s<e*240;){let e=new Float32Array(t),c=new Float32Array(t);if(n.render(e,c,t),r.push(e),i.push(c),s+=t,n.music.loops>0&&(a=!0),n.music.pos,(a||!n.music.playing)&&++o>6)break}let c=s*2,l=new ArrayBuffer(44+c*2),u=new DataView(l),d=(e,t)=>{for(let n=0;n<t.length;n++)u.setUint8(e+n,t.charCodeAt(n))};d(0,`RIFF`),u.setUint32(4,36+c*2,!0),d(8,`WAVEfmt `),u.setUint32(16,16,!0),u.setUint16(20,1,!0),u.setUint16(22,2,!0),u.setUint32(24,e,!0),u.setUint32(28,e*4,!0),u.setUint16(32,4,!0),u.setUint16(34,16,!0),d(36,`data`),u.setUint32(40,c*2,!0);let f=44;for(let e=0;e<r.length;e++)for(let n=0;n<t;n++)u.setInt16(f,Math.max(-1,Math.min(1,r[e][n]))*32767,!0),u.setInt16(f+2,Math.max(-1,Math.min(1,i[e][n]))*32767,!0),f+=4;let p=await wv(new Blob([l],{type:`audio/wav`}),$.safeName()+`-music.wav`,[{description:`WAV audio`,accept:{"audio/wav":[`.wav`]}}]);p&&$.toast(`Exported ${(s/e).toFixed(1)} s of music to ${p.name}`,`ok`)}catch(e){$.toast(`WAV export failed: `+e.message,`error`)}}),X(`input`,Tt,e=>O(`name`,e.target.value)),X(`change`,Tt,k),X(`click`,on,()=>S((Y(i)-2)*12,3)),X(`click`,sn,()=>S((Y(i)-2)*12+7,3)),Z(e,ie),gt()}xu([`click`,`change`,`input`]);var l8=rd(`<i class="dirty svelte-1n46o8q" title="unsaved changes">●</i>`),u8=rd(`<button role="tab"><span class="ti svelte-1n46o8q"> </span> <span class="kbd svelte-1n46o8q"> </span></button>`),d8=rd(`<span class="aud svelte-1n46o8q"> </span>`),f8=rd(`<div class="scrim2 svelte-1n46o8q" role="dialog" aria-label="Cart info"><form class="dlg panel svelte-1n46o8q"><h3 class="pix svelte-1n46o8q">Cart info</h3> <label class="svelte-1n46o8q">Title <input class="field" maxlength="32"/></label> <label class="svelte-1n46o8q">Author <input class="field" maxlength="32"/></label> <label class="svelte-1n46o8q">Description <textarea class="field" rows="3" maxlength="200"></textarea></label> <div class="row svelte-1n46o8q"><button type="button" class="btn">Cancel</button><button class="btn primary">Save</button></div></form></div>`),p8=rd(`<div class="scrim2 svelte-1n46o8q" role="alertdialog"><div class="dlg panel svelte-1n46o8q"><h3 class="pix svelte-1n46o8q"> </h3> <p class="svelte-1n46o8q"> </p> <div class="row svelte-1n46o8q"><button class="btn">Cancel</button><button class="btn danger"> </button></div></div></div>`),m8=rd(`<div class="playmode svelte-1n46o8q" role="dialog" aria-label="Full-screen play"><div class="pm-screen svelte-1n46o8q"><!></div> <div class="pm-bar svelte-1n46o8q"><span class="pix"> </span> <span class="hintx svelte-1n46o8q">Arrows + Z/X · Enter = start · Esc exits · P2: WASD + F/G</span> <span class="spacer svelte-1n46o8q"></span> <button class="btn small">↻ Restart</button> <button>CRT</button> <button class="btn small">✕ Exit</button></div> <div class="pm-touch svelte-1n46o8q"><!></div></div>`),h8=rd(`<div> </div>`),g8=rd(`<div class="shell svelte-1n46o8q"><header class="top svelte-1n46o8q"><button class="brand svelte-1n46o8q" title="Welcome screen"><!> <span class="pix svelte-1n46o8q">Penguin<br/>Console</span></button> <nav class="menus svelte-1n46o8q" aria-label="Main menu"></nav> <div class="runbar svelte-1n46o8q"><button class="btn primary" title="Run (F5)">▶ Run</button> <button class="btn danger" title="Stop (Esc)">■ Stop</button> <button class="btn" title="Full-screen play (Alt+Enter)">⛶ Play</button></div> <button class="title svelte-1n46o8q" title="Edit cart title and author"><span class="label">Cart</span><b class="svelte-1n46o8q"> </b><!></button> <span class="spacer svelte-1n46o8q"></span> <button class="btn small" title="Undo (Ctrl+Z)" aria-label="Undo">↶ Undo</button> <button class="btn small" title="Redo (Ctrl+Y)" aria-label="Redo">↷ Redo</button> <a class="suite pix svelte-1n46o8q" href="../../" title="Back to the Penguin Suite hub">◂ Penguin Suite</a></header> <div class="tabs svelte-1n46o8q" role="tablist"><!> <span class="spacer svelte-1n46o8q"></span> <span class="meter svelte-1n46o8q" title="Compressed cartridge size"> </span></div> <div class="body svelte-1n46o8q"><main class="work svelte-1n46o8q"><div class="pane svelte-1n46o8q"><!></div> <div class="pane svelte-1n46o8q"><!></div> <div class="pane svelte-1n46o8q"><!></div> <div class="pane svelte-1n46o8q"><!></div> <div class="pane svelte-1n46o8q"><!></div></main> <!></div> <footer class="status svelte-1n46o8q"><span class="msg svelte-1n46o8q"> </span> <span class="spacer svelte-1n46o8q"></span> <!> <span> </span> <span>PENGUIN-16 · 128×128 · 16 col · 4 ch</span></footer></div> <!> <!> <!> <!> <!> <div aria-live="polite"></div>`,1);xu([`click`]),function(e,t){return ef(e,t)}(function(e,t){ht(t,!0);let n=[{id:`code`,label:`Code`,key:1,icon:`{ }`},{id:`sprites`,label:`Sprites`,key:2,icon:`▦`},{id:`map`,label:`Map`,key:3,icon:`▤`},{id:`sfx`,label:`SFX`,key:4,icon:`∿`},{id:`music`,label:`Music`,key:5,icon:`♪`}],r=Ti(``),i=Ti(``),a=Ti(``),o=Ti(``),s=tn(()=>{$.rev.code,$.rev.gfx,$.rev.map,$.rev.sfx,$.rev.song;try{return w_($.cart).length}catch{return 0}}),c=tn(()=>[{label:`New cart`,shortcut:`Alt+N`,action:()=>$.guardDirty(()=>$.newCart())},{label:`Open cart…`,shortcut:`Ctrl+O`,action:()=>$.guardDirty(()=>$.openCart())},{sep:!0},{label:`Save cartridge (PNG)`,shortcut:`Ctrl+S`,action:()=>$.savePng()},{label:`Save binary (.pgn)`,action:()=>$.saveBin()},{label:`Export Lua code (.lua)`,action:()=>$.exportLua()},{sep:!0},{label:`Cart info…`,action:p},{label:`Capture label from screen`,shortcut:`F7`,action:()=>$.captureLabel()},{label:`Screenshot (PNG)`,shortcut:`F8`,action:()=>$.screenshot()},{label:$.recording?`Stop recording GIF`:`Record GIF`,shortcut:`F9`,action:()=>$.toggleRecord()},{sep:!0},{label:`Welcome / demo browser`,action:()=>$.modal=`start`}]),l=tn(()=>t2.map(e=>({label:`${e.title}  ·  ${e.kind}`,action:()=>$.guardDirty(()=>$.loadDemo(e.id))}))),u=tn(()=>[{label:`Undo`,shortcut:`Ctrl+Z`,action:()=>$.undo()},{label:`Redo`,shortcut:`Ctrl+Y`,action:()=>$.redo()}]),d=tn(()=>[{label:`Run / restart`,shortcut:`F5`,action:()=>$.run()},{label:`Stop`,shortcut:`Esc`,disabled:!$.running,action:()=>$.stop()},{label:$.paused?`Resume`:`Pause`,shortcut:`F6`,disabled:!$.running,action:()=>$.togglePause()},{label:`Full-screen play`,shortcut:`Alt+Enter`,action:()=>$.enterPlay()},{sep:!0},{label:$.crt?`CRT effect: on`:`CRT effect: off`,action:()=>$.crt=!$.crt}]),f=tn(()=>[{label:`Keyboard shortcuts`,shortcut:`F1`,action:()=>($.helpTopic=`keys`,$.modal=`help`)},{label:`Console specs & cart format`,action:()=>($.helpTopic=`specs`,$.modal=`help`)},{label:`Lua API reference`,action:()=>($.tab=`code`,$.apiOpen=!0)}]);function p(){K(i,$.cart.title,!0),K(a,$.cart.author,!0),K(o,$.cart.description,!0),$.modal=`meta`}function m(){$.cart.title=Y(i).trim()||`untitled`,$.cart.author=Y(a).trim(),$.cart.description=Y(o).trim(),$.touch(`meta`),$.modal=null}function h(e){let t=e.target&&e.target.tagName,r=t===`INPUT`||t===`TEXTAREA`||t===`SELECT`,i=e.ctrlKey||e.metaKey;if(($.running||$.playMode)&&($.playMode||$.gameFocus)&&$.isGameKey(e.code)&&!i&&!e.altKey&&(e.type===`keydown`&&$.keys.add(e.code),e.preventDefault(),e.type===`keydown`&&$.playMode),e.type===`keyup`){$.keys.delete(e.code);return}if($.modal===`start`||$.modal===`help`||$.modal===`meta`){e.key===`Escape`&&($.modal=null,e.preventDefault());return}if($.confirm){e.key===`Escape`&&($.confirm=null);return}let a=e.key;if(a===`F5`||i&&a===`Enter`)e.preventDefault(),$.run();else if(e.altKey&&a===`Enter`)e.preventDefault(),$.togglePlay();else if(a===`F6`)e.preventDefault(),$.togglePause();else if(a===`F1`)e.preventDefault(),$.helpTopic=`keys`,$.modal=`help`;else if(a===`F7`)e.preventDefault(),$.captureLabel();else if(a===`F8`)e.preventDefault(),$.screenshot();else if(a===`F9`)e.preventDefault(),$.toggleRecord();else{if(a===`Escape`){if($.playMode){e.preventDefault(),$.exitPlay();return}if($.running){e.preventDefault(),$.refocus(),$.stop();return}}i&&!e.shiftKey&&a.toLowerCase()===`s`?(e.preventDefault(),$.savePng()):i&&!e.shiftKey&&a.toLowerCase()===`o`?(e.preventDefault(),$.guardDirty(()=>$.openCart())):e.altKey&&!i&&a.toLowerCase()===`n`?(e.preventDefault(),$.guardDirty(()=>$.newCart())):e.altKey&&!i&&/^[1-5]$/.test(a)?(e.preventDefault(),$.tab=n[a-1].id):e.code&&e.altKey&&!i&&/^Digit[1-5]$/.test(e.code)?(e.preventDefault(),$.tab=n[e.code.slice(5)-1].id):i&&!r&&a.toLowerCase()===`z`&&!e.shiftKey?(e.preventDefault(),$.undo()):i&&!r&&(a.toLowerCase()===`y`||a.toLowerCase()===`z`&&e.shiftKey)&&(e.preventDefault(),$.redo())}}ah(()=>{let e=()=>{!document.fullscreenElement&&$.playMode&&($.playMode=!1)};document.addEventListener(`fullscreenchange`,e);let t=()=>$.keys.clear();window.addEventListener(`blur`,t),window.__app=$;try{let e=new URLSearchParams(location.search),t=e.get(`demo`);t&&t2.some(e=>e.id===t)&&($.loadDemo(t),e.get(`run`)===`1`&&$.run()),e.get(`tab`)&&[`code`,`sprites`,`map`,`sfx`,`music`].includes(e.get(`tab`))&&($.tab=e.get(`tab`))}catch{}return()=>{document.removeEventListener(`fullscreenchange`,e),window.removeEventListener(`blur`,t)}});var g=g8();bu(`keydown`,la,h),bu(`keyup`,la,h),bu(`dragover`,la,e=>e.preventDefault()),bu(`drop`,la,async function(e){e.preventDefault();let t=e.dataTransfer?.files?.[0];t&&$.loadBytes(t.name,new Uint8Array(await t.arrayBuffer()))});var _=ga(g),v=q(_),y=q(v);p4(q(y),{size:26}),et(2),H(y);var b=J(y,2);ap(b,21,()=>[[`file`,`File`,Y(c)],[`edit`,`Edit`,Y(u)],[`run`,`Run`,Y(d)],[`demos`,`Demos`,Y(l)],[`help`,`Help`,Y(f)]],wf,(e,t)=>{let n=nn(()=>A(Y(t),3)),i=()=>Y(n)[0],a=()=>Y(n)[1],o=()=>Y(n)[2];{let t=tn(()=>Y(r)===i()),n=tn(()=>!!Y(r));y4(e,{get label(){return a()},get items(){return o()},get isOpen(){return Y(t)},get anyOpen(){return Y(n)},ontoggle:()=>K(r,Y(r)===i()?``:i(),!0),onhover:()=>K(r,i(),!0),onclose:()=>K(r,``)})}}),H(b);var x=J(b,2),S=q(x),C=J(S,2),w=J(C,2);H(x);var T=J(x,2),E=J(q(T)),D=_a(E,!0),O=J(E),k=e=>{Z(e,l8())};hf(O,e=>{$.dirty&&e(k)}),H(T);var j=J(T,4),M=J(j,2);et(2),H(v);var N=J(v,2),ee=q(N);ap(ee,17,()=>n,wf,(e,t)=>{var n=u8();let r;var i=q(n),a=_a(i,!0),o=J(i),s=_a(J(o),!0);H(n),as(()=>{sm(n,`aria-selected`,$.tab===Y(t).id),r=pp(n,1,`tab pix svelte-1n46o8q`,null,r,{active:$.tab===Y(t).id}),sm(n,`title`,`${Y(t).label??``} (Alt+${Y(t).key??``})`),sm(n,`data-tab`,Y(t).id),Q(a,Y(t).icon),Q(o,` ${Y(t).label??``} `),Q(s,Y(t).key)}),X(`click`,n,()=>$.tab=Y(t).id),Z(e,n)});var P=_a(J(ee,4));H(N);var te=J(N,2),F=q(te),ne=q(F);S6(q(ne),{}),H(ne);var re=J(ne,2);ab(q(re),{}),H(re);var ie=J(re,2);mb(q(ie),{}),H(ie);var I=J(ie,2);Eb(q(I),{}),H(I);var L=J(I,2);c8(q(L),{}),H(L),H(F),u3(J(F,2),{}),H(te);var R=J(te,2),ae=q(R),z=_a(ae,!0),oe=J(ae,4),se=e=>{var t=d8(),n=_a(t);as(()=>{sm(t,`title`,$.audioError),Q(n,`♪ audio ${$.audioStatus??``}`)}),Z(e,t)};hf(oe,e=>{$.audioStatus!==`running`&&e(se)});var ce=J(oe,2),le=_a(ce,!0);et(2),H(R),H(_);var ue=J(_,2),de=e=>{_3(e,{})};hf(ue,e=>{$.modal===`start`&&e(de)});var fe=J(ue,2),pe=e=>{w3(e,{})};hf(fe,e=>{$.modal===`help`&&e(pe)});var me=J(fe,2),B=e=>{var t=f8(),n=q(t),r=J(q(n),2),s=J(q(r));im(s),H(r);var c=J(r,2),l=J(q(c));im(l),H(c);var u=J(c,2),d=J(q(u));(function(e){be&&ma(e)!==null&&va(e)})(d),H(u);var f=J(u,2),p=q(f);et(),H(f),H(n),H(t),bu(`submit`,n,e=>{e.preventDefault(),m()}),pm(s,()=>Y(i),e=>K(i,e)),pm(l,()=>Y(a),e=>K(a,e)),pm(d,()=>Y(o),e=>K(o,e)),X(`click`,p,()=>$.modal=null),Z(e,t)};hf(me,e=>{$.modal===`meta`&&e(B)});var he=J(me,2),ge=e=>{var t=p8(),n=q(t),r=q(n),i=_a(r,!0),a=J(r,2),o=_a(a,!0),s=J(a,2),c=q(s),l=J(c),u=_a(l,!0);H(s),H(n),H(t),as(()=>{sm(t,`aria-label`,$.confirm.title),Q(i,$.confirm.title),Q(o,$.confirm.text),Q(u,$.confirm.okLabel)}),X(`click`,c,()=>$.confirm=null),X(`click`,l,()=>{let e=$.confirm.onOk;$.confirm=null,e()}),Z(e,t)};hf(he,e=>{$.confirm&&e(ge)});var _e=J(he,2),V=e=>{var t=m8(),n=q(t);E4(q(n),{overlay:!0}),H(n);var r=J(n,2),i=q(r),a=_a(i,!0),o=J(i,6),s=J(o,2);let c;var l=J(s,2);H(r);var u=J(r,2);o3(q(u),{player:0,big:!0}),H(u),H(t),as(()=>{Q(a,$.cart.title),c=pp(s,1,`btn small`,null,c,{on:$.crt})}),X(`click`,o,()=>$.run()),X(`click`,s,()=>$.crt=!$.crt),X(`click`,l,()=>$.exitPlay()),Z(e,t)};hf(_e,e=>{$.playMode&&e(V)});var ve=J(_e,2);let ye;ap(ve,21,()=>$.toasts,e=>e.id,(e,t)=>{var n=h8(),r=_a(n,!0);as(()=>{pp(n,1,`toast ${Y(t).kind??``}`,`svelte-1n46o8q`),Q(r,Y(t).text)}),Z(e,n)}),H(ve),as((e,t,n,r)=>{C.disabled=!$.running,Q(D,$.cart.title),Q(P,`cart ${e??``} KB · code ${t??``}k chars`),sm(ne,`hidden`,$.tab!==`code`),sm(re,`hidden`,$.tab!==`sprites`),sm(ie,`hidden`,$.tab!==`map`),sm(I,`hidden`,$.tab!==`sfx`),sm(L,`hidden`,$.tab!==`music`),Q(z,$.status),sm(ce,`title`,n),Q(le,r),ye=pp(ve,1,`toasts svelte-1n46o8q`,null,ye,{hide:$.playMode})},[()=>(Y(s)/1024).toFixed(1),()=>($.cart.code.length/1e3).toFixed(1),()=>Cv()||`File System Access API available`,()=>Cv()?`⬇ downloads`:`▣ file picker`]),X(`click`,y,()=>$.modal=`start`),X(`click`,S,()=>$.run()),X(`click`,C,()=>$.stop()),X(`click`,w,()=>$.enterPlay()),X(`click`,T,p),X(`click`,j,()=>$.undo()),X(`click`,M,()=>$.redo()),Z(e,g),gt()},{target:document.getElementById(`app`)});