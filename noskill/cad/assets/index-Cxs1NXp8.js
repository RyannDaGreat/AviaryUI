(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n)}})();var e=Array.isArray,t=Array.prototype.indexOf,n=Array.prototype.includes,r=Array.from,i=Object.defineProperty,a=Object.getOwnPropertyDescriptor,o=Object.getOwnPropertyDescriptors,s=Object.prototype,c=Array.prototype,l=Object.getPrototypeOf,u=Object.isExtensible,d=Object.prototype.hasOwnProperty,f=()=>{};function p(){var e,t;return{promise:new Promise((n,r)=>{e=n,t=r}),resolve:e,reject:t}}function m(e,t,n=!1){return e===void 0?n?t():t:e}function h(e,t){if(Array.isArray(e))return e;if(t===void 0)return Array.from(e);if(!(Symbol.iterator in Object(e))){let n=Math.min(t,e.length);return Array.from({length:n},(t,n)=>e[n])}let n=[];for(let r of e)if(n.push(r),n.length===t)break;return n}var g=2048,_=4096,v=8192,y=16384,b=32768,x=1<<25,S=65536,C=1<<19,w=1<<28,T=1<<21,E=1<<22,D=1<<23,O=1<<26,k=Symbol(`$state`),A=Symbol(`component`),j=Symbol(`legacy props`),ee=Symbol(`attributes`),M=Symbol(`class`),te=Symbol(`style`),ne=Symbol(`text`),re=Symbol(`form reset`),ie=!!globalThis.document?.contentType&&globalThis.document.contentType.includes(`xml`),ae={},oe=Symbol(`uninitialized`),se=`http://www.w3.org/2000/svg`,ce=`http://www.w3.org/1998/Math/MathML`;function le(e){console.warn(`https://svelte.dev/e/hydration_mismatch`)}function ue(e){console.warn(`https://svelte.dev/e/svelte_boundary_reset_noop`)}var N=!1;function de(e){N=e}var fe=!1;function pe(e){fe=e}var me;function he(e){if(e===null)throw le(),ae;return me=e}function ge(){return he(Sr(me))}function P(e){if(N){if(Sr(me)!==null)throw le(),ae;me=e}}function F(e=1){if(N){for(var t=e,n=me;t--;)n=Sr(n);me=n}}function _e(e=!0){for(var t=0,n=me;;){if(ri(n)===8){var r=ui(n)??``;if(r===`]`){if(t===0)return n;--t}else(r===`[`||r===`[!`||r.startsWith(`[?`)||r[0]===`[`&&!isNaN(Number(r.slice(1))))&&(t+=1)}var i=Sr(n);e&&li(n),n=i}}function ve(e){if(!e||ri(e)!==8)throw le(),ae;return ui(e)??``}function ye(e){return e===this.v}function be(e){return!function(e,t){return e==e?e!==t||typeof e==`object`&&!!e||typeof e==`function`:t==t}(e,this.v)}function xe(e){throw Error(`https://svelte.dev/e/effect_update_depth_exceeded`)}function Se(e){throw Error(`https://svelte.dev/e/invalid_bundler_config`)}function I(e){throw Error(`https://svelte.dev/e/svelte_boundary_reset_onerror`)}var Ce=[];function we(){var e=Ce;Ce=[],function(e){for(var t=0;t<e.length;t++)e[t]()}(e)}function Te(e){if(Ce.length===0&&!nn){var t=Ce;queueMicrotask(()=>{t===Ce&&we()})}Ce.push(e)}function L(){for(;Ce.length>0;)we()}var Ee=~(g|_);function R(e,t){e.f=e.f&Ee|t}function et(e){e.f&512||e.edges===null?R(e,0):R(e,_)}var tt=null;function nt(e){tt=e}function rt(e,t=!1,n){tt={p:tt,i:!1,c:null,e:null,s:e,x:null,r:ao,l:null}}function it(e){var t=tt,n=t.e;if(n!==null){t.e=null;for(var r of n)Ei(r)}return e!==void 0&&(t.x=e),t.i=!0,tt=t.p,at(e)}function at(e={}){return i(e,A,{value:!0}),e}function ot(){return!0}var st=null;function ct(e){for(;e.merged!==null;)e=e.merged;return e}function lt(e){var t=2|g;return ao!==null&&(ao.f|=C),{ctx:tt,deps:null,dv:null,edges:null,effects:null,equals:ye,f:t,fn:e,reactions:null,mv:0,rv:0,v:oe,wv:0,parent:ao,ac:null}}function z(e){let t=lt(e);return co(t),t}function ut(e){let t=lt(e);return t.equals=be,t}function dt(e){var t=e.effects;if(t!==null){e.effects=null;for(var n=0;n<t.length;n+=1)ua(t[n])}}function ft(e){var t=ao,n=e.parent;if(!wa&&n!==null&&e.v!==oe&&n.f&24576)return console.warn(`https://svelte.dev/e/derived_inert`),et(e),e.v;oo(n);try{return dt(e),us(e)}finally{oo(t)}}function pt(e){var t=e;if(ss(t)){var n=en?.records,r=n?.get(t),i=r===void 0?null:as(t);if(r!==void 0&&ns(r.deps,r.dv,i)){if(os(i))return;n.delete(t),gs(t,r)}else ft(t)}}function mt(e){return e}function ht(e){if(e.effects!==null)for(let t of e.effects)t.teardown&&t.fn!==null&&Ss(t)}var gt=null,_t=null,vt=null,yt=null,bt=null;function xt(e){bt=e}function St(e){var t=bt={reverted_values:new Map(bt?.reverted_values),derived_cache:null,parent:bt};for(let[n,r]of e??[])t.reverted_values.set(n,r);return t}function Ct(e,t){for(var n=bt;n!==null;n=n.parent){var r=n.reverted_values;if(t!==void 0){var i=r.get(e);if(i===void 0||i.v===Tt(e))continue;r.set(t,{v:t.v,wv:es(),e:!1,assigned:!1})}r.delete(e),n.derived_cache?.clear()}}var wt=null;function Tt(e){return(wt?.get(e)??e).v}var Et=null,en=null,tn=null,nn=!1,rn=null,an=null,on=0,sn=0;function cn(){return++sn}var ln=1,un=null,dn=0,fn=[],pn=[],mn=class e{id=ln++;started=!1;linked=!0;prev=null;next=null;async_deriveds=null;current=new Map;previous=new Map;records=null;folded=[];#e=null;#t=null;#n=null;#r=[];#i=null;#a=null;#o=[];#s=null;#c=null;is_fork=!1;merged=null;merge_requests=null;constructor(){_t===null?gt=_t=this:(_t.next=this,this.prev=_t),_t=this}#l(){return!1}#u(e){if(this.#s?.has(e))return!0;if(this.#c?.has(e))return!1;if(e.f&268435456)return!0;for(var t=this.folded.length-1;t>=0;t--){var n=this.folded[t];if(n.#s?.has(e))return!0;if(n.#c?.has(e))return!1}return!1}is_skipped(e){for(var t=e;t!==null;t=t.parent)if(this.#u(t))return!0;return!1}is_blocked_by(e,t=null){return!1}is_boundary_ready(e){return!0}skip_effect(e){(this.#s??=new Set).add(e),this.#c?.delete(e)}unskip_effect(e){(this.#s?.delete(e)||!this.#c?.has(e)&&e.f&268435456)&&this.revalidate_branch(e),(this.#c??=new Set).add(e)}get has_skipped_branches(){return this.#s!==null&&this.#s.size>0}unskip_new_effect(e){(this.#c??=new Set).add(e)}revalidate_branch(e){for(var t=e.first;t!==null;t=t.next){var n=t.f;!(n&24576)&&!this.#u(t)&&(!(n&131168)&&t.fn!==null&&this.schedule(t,_),this.revalidate_branch(t))}}#d(e){var t=[];for(let i of this.#o)if(!(i.f&24576||!(i.f&6144))){for(var n=i,r=!1;n.parent!==null;)if((n=n.parent).f&96){if(n.wv===e){r=!0;break}n.wv=e}r||t.push(n)}return this.#o=[],t}#f(){for(var e=this;e!==null;)e=e.#p()}#p(){if(vt=yt=this,this.#n!==null&&this.#r.length>0){for(let e of this.#r){var t=this.#n.get(e)??0;t<=1?this.#n.delete(e):this.#n.set(e,t-1)}this.#r.length=0}if(bt?.derived_cache?.clear(),this.started=!0,un=this.id,this.#a!==null){for(let[e,t]of this.#a)this.#x(e,t);this.#a.clear()}this.activate();var n=rn=[],r=[],i=an=[];for(dn+1;this.#o.length>0;){on++>1e3&&(this.#C(),_n());var a=++dn,o=this.#d(a);fn.push(o),pn.push(a);try{for(let e=0;e<o.length;e++){var s=o[e];s.f&16384||this.#m(s,n,r,a)}}catch(e){let t=this.#l();if(t)this.#y(r),this.#y(n),this.#y(this.#o),this.#y(i);else{for(let e of this.#o)R(e,0);for(let e of i)R(e,0)}this.#o=[];for(let e of o)rr(e,0);throw t||this.discard(),e}finally{fn.pop(),pn.pop()}if(this.#o.length>0){for(let e of r)this.#o.push(e);for(let e of n)this.#o.push(e);r.length=0,n.length=0}}if(vt=null,i.length>0){var c=e.ensure();for(let e of i)e.f&6144&&c.schedule(e,_)}if(an=rn=null,this.merge_requests!==null&&this.merge_requests.size>0){let e=Array.from(this.merge_requests,ct).filter(e=>e!==this&&e.linked&&!e.is_fork).sort((e,t)=>e.id-t.id);if(this.merge_requests.clear(),e.length>0){this.#y(r),this.#y(n);for(var l=this,u=e.length;u--;){var d=e[u];d!==l&&(d.#_(l),l=d)}return l}}let f=this.#h();if(f)return this.#y(r),this.#y(n),f.#_(this),f;this.#S(!0),this.#b(this.#e);var p=vn,m=yn;try{vn=!0,Cn(n,Cn(r))}finally{vn=p,yn=m}this.#i?.resolve();var h=vt;if(this.#n?.size||this.#o.length!==0&&h===null||this.#C(),h!==null&&bt!==null)for(let[e,t]of bt.reverted_values)h.previous.get(e)?.wv!==t.wv&&bt.reverted_values.delete(e);return h}#m(e,t,n,r){e.wv=r-1;for(var i=e.first;i!==null;){var a=i.f,o=!!(a&96);if(!(o&&i.wv<r||a&139264||this.#u(i))&&i.fn!==null){o?a&64&&(i.wv=r-1):a&4?t.push(i):a&1048576?n.push(i):ss(i)&&Ss(i);var s=i.first;if(s!==null){i=s;continue}}for(;i!==null;){var c=i.next;if(c!==null){i=c;break}i=i.parent}}}#h(){for(var e=this.prev;e!==null;e=e.prev)if(!e.is_fork&&this.#g(e))return e;return null}#g(e){for(let t of this.current.keys())if(e.current.has(t))return!0;return!1}#_(e){if(e.merge_requests!==null){for(let t of e.merge_requests)(this.merge_requests??=new Set).add(t);e.merge_requests.clear()}for(let[t,n]of e.current){if(!this.previous.has(t)){let n=e.previous.get(t);n&&this.previous.set(t,n)}this.current.set(t,n)}for(let[t,n]of e.records??[])t.f&16||(this.records?.get(t),(this.records??=new Map).set(t,n),e.records?.delete(t));if(e.#r.length>0){for(let t of e.#r)this.#r.push(t);e.#r.length=0}if(e.#a!==null){for(let[t,n]of e.#a)this.#v(t,n);e.#a.clear()}let t=()=>e.discard();this.oncommit(t),this.ondiscard(t),e.merged=this,e.#C()}#v(e,t){(t===2048||this.#a?.get(e)!==2048)&&(this.#a??=new Map).set(e,t)}#y(e){for(var t=0;t<e.length;t+=1){var n=e[t],r=n.f&(g|_);r!==0&&(this.#v(n,n.dv===null?_:r),R(n,0))}}capture(e,t,n,r=!1,i=null){var a=this.previous.get(e),o=wn(this,e);a===void 0&&((a=o?.previous.get(e))!==void 0||e.v===oe&&e.f&4194306||(a={v:e.v,wv:e.wv,e:(e.f&D)!==0,assigned:(e.f&O)!==0}),a!==void 0&&this.previous.set(e,a)),wa?Ct(e):a!==void 0&&(bt?.reverted_values.set(e,a),bt?.derived_cache?.clear());var s={v:t,wv:n?e.wv:es(),e:r,assigned:!!(e.f&2),async:(e.f&E)!==0};this.current.set(e,s),vn&&(yn??=new Set).add(e),wt?.set(e,s),n&&To(),Et?.delete(e),!this.is_fork&&o!==null&&o.previous.set(e,s),!this.is_fork&&!n&&o===null&&Tn(e,s),n||(sn++,this.mark(e,g,i))}deactivate(){vt=yt=en=null}flush(){var e=St(this.previous);try{this.#f()}finally{on=0,an=rn=tn=null,bt=e.parent,this.deactivate()}}discard(){this.#b(this.#t),this.#C(),this.#i?.resolve()}commit_writes(){}increment(e){}decrement(e){}oncommit(e){(this.#e??=new Map).set(e,xn?.size?xn:null)}ondiscard(e){(this.#t??=new Map).set(e,xn?.size?xn:null)}#b(e){e!==null&&e.size!==0&&(tc(()=>{for(let[n,r]of e)if(r===null)n(this);else{var t=St();for(let[e,n]of r)t.reverted_values.has(e)&&t.reverted_values.set(e,n);try{n(this)}finally{bt=t.parent}}}),e.clear())}settled(){return(this.#i??=p()).promise}static ensure(){if(vt===null){let t=vt=new e;yt===null&&!nn&&Te(()=>{t.started||t.flush()})}return vt}activate(){vt=this,en=this,un!==this.id&&(un=null)}with_view(e){return en===this?e():nr(()=>(this.activate(),e()))}get_record(e){return this.records?.get(e)}mark(e,t,n=null){var r=e.reactions;if(r!==null)for(var i=ot(),a=r.length,o=0;o<a;o++){var s=r[o],c=s.f;if(i||s!==ao){var l=(c&g)===0;if(ea&&c&131072){if(!this.is_fork){l&&R(s,t);var u=s;En.size===0&&Te(er),En.set(u,this)}}else if(c&2){l&&R(s,t);var d=s;Et?.delete(d),d.mv!==sn&&(d.mv=sn,this.mark(d,_,n))}else if(l){var f=s;c&16&&bn!==null&&(R(f,t),bn.add(f)),n===null?this.schedule(f,t):(R(f,t),n.push(f))}}}}schedule(e,t){tn=e,yt===this||!this.started&&!this.is_fork&&e===to||!this.started&&!this.is_fork&&this.prev===null&&this.next===null&&en===null?this.#x(e,t):(e.f&2097152||(t=_),this.#v(e,t))}#x(e,t){e.f&2048||R(e,t),this.#o.push(e)}#S(e=!1){var t=this.records;if(t!==null){this.records=null;for(let[n,r]of t)n.f&16386||(e&&gs(n,r),vs(n))}}#C(){if(this.linked){var e=this.prev,t=this.next;e===null?gt=t:e.next=t,t===null?_t=e:t.prev=e,this.linked=!1,this.#S()}}};function hn(e){return gn(e)}function gn(e){var t=nn,n=en===vt?null:en;nn=!0;try{var r;for(e&&(gn(),r=e());;){if(L(),vt===null)return r;vt.flush()}}finally{nn=t,en=n}}function _n(){try{xe()}catch(e){xi(e,tn)}}var vn=!1,yn=null,bn=null,xn=null;function Sn(e){if((e.f&32772)!=4)return!1;for(var t=e.b;t!==null;t=t.parent)if(t.is_pending)return t.defer_effect(e),!0;return!1}function Cn(e,t=null){var n=e.length;if(n===0)return t;for(var r=0;r<n;){var i=e[r++];if(!(i.f&24576)&&!vt?.is_skipped(i)&&!Sn(i)&&ss(i)){bn=new Set;var a=po;if(Ss(i),i.edges===null&&i.first===null&&i.nodes===null&&i.teardown===null&&i.ac===null&&fa(i),bn?.size>0){var o=bt;t!==null&&St(t);var s=xn;xn=new Map(t);try{for(let e of bn){if(e.f&24576||vt?.is_skipped(e))continue;let t=[e],n=e.parent;for(;n!==null;)bn.has(n)&&(bn.delete(n),t.push(n)),n=n.parent;for(let e=t.length-1;e>=0;e--){let n=t[e];n.f&24576||vt?.is_skipped(n)||Ss(n)}}}finally{xn=s,bn?.clear(),bt=o}}if(po!==a&&vt!==null&&yn!==null)for(let e of yn){var c=vt.current.get(e);c!==void 0&&c.wv>a&&(t??=new Map).set(e,c)}}yn?.clear()}return bn=null,t}function wn(e,t){for(var n=e.next;n!==null&&(n.is_fork||!n.current.has(t));)n=n.next;return n}function Tn(e,t){To(),e.v=t.v,e.wv=t.wv,e.f=t.e?e.f|D:e.f&~D,e.f&2&&(e.f|=O,et(e))}var En=new Map;function er(){hn(()=>{let e=En;En=new Map;for(let[t,n]of e){let e=tr.get(t);t.f&16384||!(t.f&10240)&&(t.f&4096||R(t,_),ss(t)===!1)||ur(e)}})}var tr=new WeakMap;function nr(e){var t=en;en=null;try{return e()}finally{en=t}}function rr(e,t){if(!(t!==0&&e.f&32&&e.wv<t)){R(e,0);for(var n=e.first;n!==null;)rr(n,t),n=n.next}}function ir(e,t){return{f:0,v:e,reactions:null,equals:ye,rv:0,wv:0}}function ar(e,t){let n=ir(e,t);return co(n),n}function or(e,t=!1,n=!0){let r=ir(e);return t||(r.equals=be),r}function sr(e){if(to!==null){var t=to.f;(t&131072||!ro&&t&4194322)&&ot()&&(so===null||!so.has(e))&&function(e){throw Error(`https://svelte.dev/e/state_unsafe_mutation`)}()}}function B(e,t,n=!1){return sr(e),cr(e,t,n)}function cr(e,t,n=!1){return lr(e,n?pr(t):t,an)}function lr(e,t,n=null){var r=e.equals(t)&&!(e.f&8388608),i=wt?.get(e);if(!r||i!==void 0&&(i.e||!e.equals.call(i,t))){var a=mn.ensure();(e.f&67110914)==2050&&ft(e),a.capture(e,t,r,!1,n),ot()&&ao!==null&&!(ao.f&6240)&&function(e){no!==null&&(fo??=[]).push(e)}(e)}else wa&&Ct(e);return t}function ur(e){{let t=e,n=e.v+1;sr(t),lr(t,n,an)}}function dr(e){cr(e,e.v+1)}function fr(e){return((wa&&e.wv<=Ta?bt?.reverted_values.get(e):void 0)??wt?.get(e)??e).v}function pr(t){if(typeof t!=`object`||!t||k in t||A in t)return t;let n=l(t);if(n!==s&&n!==c)return t;var r=new Map,i=e(t),o=ar(0),f=null,p=yo,m=e=>{if(yo===p)return e();var t=to,n=yo;io(null),bo(p);var r=e();return io(t),bo(n),r},h=t;i&&r.set(`length`,ar(t.length,f));var g=(e,t)=>m(()=>{var e=t?.writable?t.value:oe,n=ar(e,f);try{n.v=pr(e)}catch{}return n});return new Proxy(h,{defineProperty(e,t,n){`value`in n&&n.configurable!==!1&&n.enumerable!==!1&&n.writable!==!1||function(e){throw Error(`https://svelte.dev/e/state_descriptors_fixed`)}(),sr(o);var i=r.get(t);return i===void 0?m(()=>{var e=ar(n.value,f);return r.set(t,e),e}):cr(i,n.value,!0),!0},deleteProperty(e,t){sr(o);var n=r.get(t);if(n===void 0){var i=a(e,t);if(i===void 0)return!0;n=g(t,i),r.set(t,n)}else if(Tt(n)===oe)return wa&&Ct(n,o),!0;return cr(n,oe),dr(o),!0},get(e,i,o){if(i===k)return t;var s=r.get(i);if(s===void 0){var c=i in e,l=c?a(e,i):void 0;(!c||l?.writable||!l&&to!==null)&&(s=m(()=>ar(l?pr(e[i]):oe,f)),r.set(i,s))}if(s!==void 0){var u=G(s);return u===oe?Reflect.get(n,i,o):u}return Reflect.get(e,i,o)},getOwnPropertyDescriptor(e,t){this.has?.(e,t);var n=Reflect.getOwnPropertyDescriptor(e,t),i=r.get(t);if(i===void 0&&n===void 0&&to!==null&&(i=g(t,n),r.set(t,i)),i!==void 0){var a=G(i);if(a===oe)return;if(n&&`value`in n)n.value=a;else return{enumerable:!0,configurable:!0,value:a,writable:!0}}return n},has(e,t){if(t===k)return!0;var i=r.get(t),o=i===void 0&&Reflect.has(e,t);return i!==void 0||(ao!==null||to!==null)&&(!o||a(e,t)?.writable)?(i===void 0&&(i=m(()=>ar(o?pr(e[t]):oe,f)),r.set(t,i)),G(i)!==oe||t in n):o},set(e,t,c,l){sr(o);var d=r.get(t),f=a(e,t),p=d===void 0?f!==void 0:Tt(d)!==oe;if(!p&&f===void 0&&t in e&&(!(a(n,t)??a(s,t))?.writable||!u(e)))return!0;if(i&&t===`length`)for(var h=c;h<Tt(d);h+=1){var _=r.get(h+``);_===void 0&&h in e&&(_=g(h+``,a(e,h)),r.set(h+``,_)),_!==void 0&&cr(_,oe)}if(d===void 0)(!p||f?.writable)&&(d=g(t,f),cr(d,pr(c)),r.set(t,d));else{var v=m(()=>pr(c));cr(d,v)}if(f?.set&&f.set.call(l,c),!p){if(i&&typeof t==`string`){var y=r.get(`length`),b=Number(t);Number.isInteger(b)&&b>=Tt(y)&&cr(y,b+1)}dr(o)}return!0},ownKeys(e){G(o);var t=Reflect.ownKeys(e).filter(e=>{var t=r.get(e);return t===void 0||fr(t)!==oe});for(var[n,i]of r)fr(i)!==oe&&!d.call(e,n)&&t.push(n);return t},setPrototypeOf(){(function(e){throw Error(`https://svelte.dev/e/state_prototype_fixed`)})()}})}function mr(e){try{if(typeof e==`object`&&e&&k in e)return e[k]}catch{}return e}function hr(e,t){return Object.is(mr(e),mr(t))}var gr,_r=Se,vr=Se;function yr(){return document.createTextNode(``)}function br(){return document.createTextNode(``)}function xr(e){return _r.call(e)}function Sr(e){return vr.call(e)}function V(e,t){if(!N)return xr(e);var n=xr(me);if(n===null)n=si(me,yr());else if(t&&ri(n)!==3){var r=yr();return ci(n,r),he(r),r}return t&&ni(n),he(n),n}function Cr(e,t=!1){if(!N){var n=xr(e);return n instanceof Comment&&ui(n)===``?Sr(n):n}if(t){if(ri(me)!==3){var r=yr();return me&&ci(me,r),he(r),r}ni(me)}return me}function H(e,t=!1){if(!N)return xr(e);var n=V(e,t);return P(e),n}function U(e,t=1,n=!1){let r=N?me:e;for(var i;t--;)i=r,r=Sr(r);if(!N)return r;if(n){if(ri(r)!==3){var a=yr();return r===null?i&&function(e,t){e.after(t)}(i,a):ci(r,a),he(a),a}ni(r)}return he(r),r}function wr(){return xn!==null&&(ao.f&b)!==0}function Tr(e,t,n){return t==null||t===`http://www.w3.org/1999/xhtml`?n?document.createElement(e,{is:n}):document.createElement(e):n?document.createElementNS(t,e,{is:n}):document.createElementNS(t,e)}function Er(){return document.createDocumentFragment()}function ei(e=``){return document.createComment(e)}function ti(e,t,n=``){if(t.startsWith(`xlink:`))e.setAttributeNS(`http://www.w3.org/1999/xlink`,t,n);else return e.setAttribute(t,n)}function ni(e){if(e.nodeValue.length<65536)return;let t=e.nextSibling;for(;t!==null&&ri(t)===3;)t.remove(),e.nodeValue+=t.nodeValue,t=e.nextSibling}function ri(e){if(e!=null)return e.nodeType}function ii(e){return e.nodeName}function ai(e){return e.lastChild}function oi(e){return e.parentNode}function si(e,t){return e.appendChild(t)}function ci(e,t){e.before(t)}function li(e){e.remove()}function ui(e){return e.nodeValue}function di(e,t){return e.getAttribute(t)}function fi(e,t){e.removeAttribute(t)}function pi(e,t){return e.hasAttribute(t)}function mi(e,t){e.innerHTML=t}function hi(e,t){return document.importNode(e,t)}function gi(e,t,n,r){e.addEventListener(t,n,r)}function _i(e,t,n,r){e.style.setProperty(t,n,r)}function vi(e,t){e.style.removeProperty(t)}function yi(e,t,n){e.classList.toggle(t,n)}function bi(e){var t=ao;if(t===null)return e;if(!(t.f&32768)&&!(t.f&4))throw e;xi(e,t)}function xi(e,t){if(e===ae)throw e;if(!(t!==null&&t.f&16384)){for(;t!==null;){if(t.f&128&&!(t.f&33570816)){if(!(t.f&32768))throw e;try{t.b.error(e);return}catch(t){e=t}}t=t.parent}throw e}}function Si(e){ao===null&&(to===null&&function(e){throw Error(`https://svelte.dev/e/effect_orphan`)}({rune:e}),function(e){throw Error(`https://svelte.dev/e/effect_in_unowned_derived`)}()),wa&&function(e){throw Error(`https://svelte.dev/e/effect_in_teardown`)}({rune:e})}function Ci(e,t){var n=ao;n!==null&&n.f&8192&&(e|=v);var r={ctx:tt,deps:null,dv:null,edges:null,nodes:null,f:e|g|512,first:null,fn:t,last:null,next:null,parent:n,b:n&&n.b,prev:null,teardown:null,wv:0,ac:null,r:st},i=r;if(e&4)rn===null?mn.ensure().schedule(r,g):rn.push(r);else if(t!==null){try{Ss(r)}catch(e){throw ua(r),e}i.edges===null&&i.teardown===null&&i.nodes===null&&i.first===i.last&&!(i.f&524288)&&(i=i.first,e&16&&e&65536&&i!==null&&(i.f|=S))}if(i!==null&&(i.parent=n,n!==null&&function(e,t){var n=t.last;n===null?t.last=t.first=e:(n.next=e,e.prev=n,t.last=e)}(i,n),to!==null&&to.f&2&&!(e&64))){var a=to;(a.effects??=[]).push(i)}return r}function wi(e){let t=Ci(0,null);return R(t,0),t.teardown=e,t}function Ti(e){Si(`$effect`);var t=ao.f;if(!to&&t&32&&tt!==null&&!tt.i){var n=tt;(n.e??=[]).push(e)}else return Ei(e)}function Ei(e){return Ci(4,e)}var ea=!1;function ta(e){mn.ensure();let t=Ci(64|C,e);return(e={})=>new Promise(n=>{e.outro?pa(t,()=>{ua(t),n(void 0)}):(ua(t),n(void 0))})}function na(e){return Ci(4,e)}function ra(e,t=0){return Ci(t,e)}function W(e,t=[],n=[],r=[]){(function(e,t,n,r){r(t.map(ot()?lt:ut))})(r,t,n,t=>{Ci(0,()=>{e(...t.map(G))})})}function ia(e,t=0){return Ci(16|t,e)}function aa(e){return Ci(32|C,e)}function oa(e){var t=e.teardown;if(t!==null){e.teardown=null;let n=wa,r=Ta,i=bt,a=to;Ea(!0),io(null);try{t.call(null)}catch(t){xi(t,e.parent)}finally{Ea(n,r),xt(i),io(a)}}}function sa(e,t=!1,n=null){var r=n===null?e.first:n.next;for(n===null&&(e.first=e.last=null);r!==null;){var i=r.next;r.f&64?(n!==null&&fa(r),la(r)):ua(r,t),r=i}}function ca(e){for(var t=e.first;t!==null;){var n=t.next;t.f&64?(fa(t),la(t)):t.f&32||ua(t),t=n}}function la(e){e.parent=e.prev=e.next=null,function(e){for(let t=pn.length-1;t>=0;t--)e.wv>=pn[t]&&fn[t].push(e)}(e)}function ua(e,t=!0){var n=!1;try{t&&e.nodes!==null&&e.nodes.end!==null&&(da(e.nodes.start,e.nodes.end),n=!0),e.f|=x,sa(e,t&&!n),xs(e);var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)e.stop();oa(e)}finally{}e.f^=x,e.f|=y;var i=e.parent;i!==null&&i.first!==null&&fa(e),e.next=e.prev=e.teardown=e.ctx=e.deps=e.dv=e.edges=e.fn=e.nodes=e.ac=e.b=e.r=null}function da(e,t){for(;e!==null;){var n=e===t?null:Sr(e);li(e),e=n}}function fa(e){var t=e.parent,n=e.prev,r=e.next;n!==null&&(n.next=r),r!==null&&(r.prev=n),t!==null&&(t.first===e&&(t.first=r),t.last===e&&(t.last=n))}function pa(e,t,n=!0){var r=[];e.f|=256,ma(e,r,!0);var i=()=>{n&&ua(e),t&&t()},a=r.length;if(a>0){var o=bt,s=()=>{if(!--a){var e=bt;try{o&&(o.derived_cache?.clear(),xt(o)),i()}finally{o&&xt(e)}}};for(var c of r)c.out(s)}else i()}function ma(e,t,n){if(!(e.f&8192)){e.f^=v;var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)(e.is_global||n)&&t.push(e);for(var i=e.first;i!==null;){var a=i.next;if(!(i.f&268435520)){var o=!!(i.f&65536)||!!(i.f&32)&&!!(e.f&16);ma(i,t,o?n:!1)}i=a}}}function ha(e){if(e.f&8448){var t=(e.f&w)===0;t&&(e.f&=-257),ga(e,!0,t)}}function ga(e,t,n){e.f&=~v,e.f&6144&&mn.ensure().schedule(e,_);for(var r=e.first;r!==null;){var i=r.next,a=!!(r.f&65536)||!!(r.f&32);r.f&268435776||ga(r,a?t:!1,n),r=i}var o=e.nodes&&e.nodes.t;if(n&&o!==null)for(let e of o)(e.is_global||t)&&e.in()}function _a(e,t){if(e.nodes)try{for(var n=e.nodes.start,r=e.nodes.end;n!==null;){var i=n===r?null:Sr(n);si(t,n),n=i}}finally{}}var va=null,ya=!1;function ba(){ya||(ya=!0,gi(document,`reset`,e=>{if(!(e.target instanceof HTMLFormElement))return;let t=e.target;Promise.resolve().then(function n(){if(e.eventPhase!==Event.NONE)setTimeout(n);else if(!e.defaultPrevented){var r=Reflect.get(HTMLFormElement.prototype,`elements`,t);for(let e of r)e[re]?.()}})},{capture:!0}))}function xa(e){var t=to,n=ao;io(null),oo(null);try{return e()}finally{io(t),oo(n)}}function Sa(e,t,n,r=n){e.addEventListener(t,()=>xa(n));let i=e[re];e[re]=i?()=>{i(),r(!0)}:()=>r(!0),ba()}function Ca(e,t){return typeof t==`object`&&t?e.some(e=>e===t||mr(e)===t):e.includes(t)}var wa=!1,Ta=0;function Ea(e,t=po){wa=e,Ta=t}var eo={v:void 0,wv:0,e:!1,assigned:!1},to=null,no=null,ro=!1;function io(e){to=e}var ao=null;function oo(e){ao=e}var so=null;function co(e){to!==null&&(to.f&2097152||to.f&2)&&(so??=new Set).add(e)}var lo=null,uo=null,fo=null,po=1,mo=[],ho=1,go=1;function _o(){return go-ho-(lo===null?0:lo.length)}var vo=0,yo=0;function bo(e){yo=e}var xo=0,So=null,Co=0,wo=0;function To(){(xo!==0||wt!==null)&&(So?.clear(),wo++,Co=cn())}function Eo(){xo=0,So=null}function es(e=!1){return e||To(),++po}function ts(e){return wt===null?(pt(e),e.wv):e.f&2?mt(e).wv:(wt.get(e)??e).wv}function ns(e,t,n=null){if(e!==null){xo!==0&&wt!==null&&(xo+=t.length)>1e5&&(So??=new Map);for(var r=0;r<t.length;r++){var i=ts(e[r]);if(os(n))return!0;if(i!==t[r])return!1}}return!0}function rs(e,t,n=null,r=null){if(e!==null)for(var i=0;i<e.length;i++){if(os(n))return!1;var a=e[i];if(a.f&2){var o=a;if(wt===null?pt(a):o=mt(a),os(n))return!1;if(o.wv>t){if(o===a?a.f&67108864:!(`dv`in o))return!0;if(r===null)r=new Set;else if(r.has(o))continue;if(rs(o.deps,t,n,r))return!0;r.add(o)}}else if(ts(a)>t)return!0}return!1}function is(e){return!!(e.f&4194320)&&en?.get_record(e)||e}function as(e){var t=e.f&2?e.parent:e;return os(t)?null:t}function os(e){return e!==null&&!!(e.f&16384)}function ss(e){var t=e.f;if(!(t&6144))return!1;if((t&67110912)==2048)return!0;var n=as(e);if(t&67108864){if(rs(e.deps,e.wv,n))return!0}else{var r=is(e),i=r.deps,a=r.dv;if(a===null)return!0;if(xo!==0&&(t&514)==2&&wt===null){var o=e,s=Co;if(o.mv===s)return!1;if(!ns(i,a,n))return!0;s===Co&&!os(n)&&(o.mv=s)}else if(!ns(i,a,n))return!0}return os(n)||t&512&&R(e,0),!1}function cs(e,t,n,r=g){var i=e.reactions;if(i!==null&&!(so!==null&&so.has(e)))for(var a=0;a<i.length;a++){var o=i[a];if(o.f&2){var s=o;if(s.mv===n)continue;s.mv=n,cs(s,t,n,_)}else t===o&&mn.ensure().schedule(t,r)}}var ls=null;function us(e){var t=lo,n=ho,r=uo,i=fo,a=to,o=no,s=so,c=tt,l=ro,u=yo,d=e.f,f=e.deps;ho=go,fo=uo=lo=null,to=d&96?null:e,so=null,no=e,nt(e.ctx),ro=!1,yo=++vo;var p=ls;ls=null;try{e.f|=T;var m=(0,e.fn)();if(e.f|=b,fs(e,d,m,!1),fo!==null&&ot()&&!ro&&go>ho&&!(e.f&6146))for(var h=cn(),g=0;g<fo.length;g++)cs(fo[g],e,h);return fo!==null&&a!==null&&a===o&&a!==e&&(i===null?i=fo:i.push(...fo)),m}catch(t){var _=t;try{_=bi(t)}finally{fs(e,d,_,_===t)}return _}finally{ls?.signal,lo!==null&&ds(lo,lo.length),f!==null&&ds(f,_o()),e.f^=T,go=ho,ho=n,lo=t,uo=r,fo=i,to=a,no=o,so=s,nt(c),ro=l,yo=u,ls=p}}function ds(e,t){if(ho===1)for(let n=0;n<t;n++)e[n].rv=0;else for(let n=t-1;n>=0;n--)e[n].rv=mo.pop()}function fs(e,t,n,r){var i=e.deps,a=go-ho,o=e.dv;if(!(e.f&16384)){if(t&2&&wa)Ts(i,a,t,n,r);else if(t&2&&wt===null&&gt!==null&&gt.next!==null&&hs(e,t),lo===null&&wt===null&&o!==null&&a===i?.length&&e.edges===i&&!(t&4194320)){for(var s=0;s<a;s++)o[s]=i[s].wv;o.length!==a&&(o.length=a),t&2&&ps(e,n,r)}else ms(e,t,a,n,r)}}function ps(e,t,n){var r=e.f&~O;(n||r&8388608||!e.equals(t))&&(e.v=t,e.wv=es(!0),r=n?r|D:r&~D),e.f=r,et(e)}function ms(e,t,r,i,a){var o=!(t&4194304)&&(t&32784)!=32784?!1:en!==null&&en===vt,s=e.deps,c=s,l=_o();(lo!==null||l!==s?.length)&&(c=l===0?lo:s.slice(0,l).concat(lo??[]));var u=(!o&&wt===null?e.dv:uo)??[];if(wt===null)for(var d=0;d<r;d++)u[d]=c[d].wv;else for(d=0;d<r;d++){var f=c[d];f.f&2?u[d]??=-1:u[d]=(wt.get(f)??f).wv}if(wt!==null&&t&2){var p=e,m=wt.get(p);for(o=m!==void 0&&m.wv!==p.wv,d=0;!o&&d<r;d++)f=c[d],o=u[d]!==f.wv||!!(f.f&6144);o||hs(p,t)}u.length!==r&&(u.length=r);var h=o||_s(e),g=to!==null&&!ro&&!!(e.f&512),_=e.edges;if(o&&_!==null){if(lo!==null){e.edges=_=_.slice();for(f of lo)n.call(_,f)||(_.push(f),g&&(f.reactions??=[]).push(e))}}else if(!h&&_===s){if(_!==null)for(d=l;d<_.length;d++)bs(e,_[d]);if(g&&lo!==null)for(f of lo)(f.reactions??=[]).push(e);e.edges=c}else{var v=new Set(c);if(h)for(var y=gt;y!==null;y=y.next)for(f of y.records?.get(e)?.deps??[])v.add(f);var b=h?Array.from(v):c;for(f of _??[])v.delete(f)||bs(e,f);if(g)for(f of v)(f.reactions??=[]).push(e);e.edges=b}if(o){var x=en;(x.records??=new Map).set(e,t&2?{deps:c,dv:u,v:i,e:a,wv:function(e,t,n,r){return e.wv}(e,x,i,a),ac:ls}:{deps:c,dv:u,ac:ls})}else e.deps=c,e.dv=u,t&2&&(ps(e,i,a),en?.records?.delete(e))}function hs(e,t){var n=e.dv;if(!(n===null||n.length===0||t&67108864))for(var r,i=gt;i!==null;i=i.next)i!==en&&!i.records?.has(e)&&(r??={deps:e.deps,dv:n.slice(),v:e.v,wv:e.wv,e:(t&D)!==0},(i.records??=new Map).set(e,r))}function gs(e,t){if(e.deps=t.deps,e.dv=e.f&2?t.dv.slice():t.dv,e.f&2){var n=e;n.v=t.v,n.wv=t.wv,n.f=(t.e?n.f|D:n.f&~D)&~O,et(n)}e.ac=t.ac??null,t.ac=null}function _s(e){for(var t=gt;t!==null;t=t.next)if(t.records?.has(e))return!0;return!1}function vs(e){var t=e.edges,r=e.deps;if(!(t===r||_s(e))){for(var i of t)r!==null&&n.call(r,i)||bs(e,i);e.edges=r}}function ys(e,t){var r=e.reactions??=[];n.call(r,t)||r.push(t)}function bs(e,r){let i=r.reactions;if(i!==null){var a=t.call(i,e);if(a!==-1){var o=i.length-1;o===0?i=r.reactions=null:(i[a]=i[o],i.pop())}}if(i===null&&r.f&2&&(lo===null||!n.call(lo,r))){var s=r;s.f&512&&(s.f^=512,Et?.delete(s)),s.v!==oe&&et(s),function(e){if(e.effects!==null)for(let t of e.effects)(t.teardown||t.f&0x8000000)&&(t.teardown?.(),t.fn!==null&&(t.teardown=f),xs(t),sa(t))}(s),xs(s)}}function xs(e){var t=e.edges;if(t!==null)for(var n=0;n<t.length;n++)bs(e,t[n])}function Ss(e){var t=e.f;if(!(t&16384)){R(e,0);var n=ao;ao=e;try{if(t&16777232?ca(e):sa(e),oa(e),e.f&16384)return;var r=us(e);e.teardown=typeof r==`function`?r:null,t&96||(e.wv=po)}finally{ao=n}}}async function Cs(){await Promise.resolve(),hn()}function G(e){var t=e.f,r=!!(t&2),i=!1;va?.add(e);var a=null,o=!1;if(to!==null&&!ro&&!(ao!==null&&ao.f&16384)&&(so===null||!so.has(e))){i=r&&!(e.f&512)&&!!(to.f&512);var s=to.deps;if(to.f&2097152)e.rv<ho&&(ho!==1&&mo.push(e.rv),e.rv=go++,lo===null?(s===null||s[e.rv-ho]!==e)&&(lo=[e]):lo.push(e)),o=!0;else{a=to;var c=to.edges;c!==null&&n.call(c,e)||(to.edges=c===null?[e]:[...c,e]),ys(e,to)}}if(wa){var l=Es(e);if(l!==void 0){if(l.e)throw l.v;return l.v}}var u;if(r){var d=e,f=!(t&32768)&&d.edges===null;if(i&&(d.f|=512),!(t&512)&&!f){var p=xo===0;p&&(xo=1,Co=cn());try{wt===null?pt(d):u=mt(d)}finally{p&&Eo(),i&&(ht(d),ws(d))}}else wt===null?pt(d):u=mt(d);if(u!==void 0&&o){var m=e.rv-ho,h=uo??=Array(m+1),g=h[m];g===void 0?h[m]=u.wv:g!==u.wv&&(h[m]=-1)}}else wt!==null&&(u=wt.get(e));if(a!==null&&function(e,t,r){var i=is(e),a=i.deps;i.dv===null||a!==null&&n.call(a,t)||(i.deps=a===null?[t]:[...a,t],i.dv.push(r))}(a,e,u===void 0?e.wv:u.wv),u!==void 0&&u!==e){if(u.e)throw u.v;return u.v}if(e.f&8388608)throw e.v;return e.v}function ws(e){if(e.f|=512,e.edges!==null)for(let t of e.edges)ys(t,e),t.f&2&&!(t.f&512)&&(ht(t),ws(t))}function Ts(e,t,n,r,i){for(var a=0,o=_o(),s=0;s<t;s++){var c=s<o?e[s]:lo[s-o];a=Math.max(a,ec(c))}eo={v:r,wv:a,e:i,assigned:(n&O)!==0}}function Es(e){var t=e.wv>Ta?void 0:bt?.reverted_values.get(e);if(!(e.f&2))return t;var n=e,r=(bt??St()).derived_cache??=new Map,i=r.get(n);if(i!==void 0)return i;var a=t??wt?.get(n),o=a===void 0?(n.f&O)!==0:a.assigned,s=a===void 0&&!o?n.dv:null,c=n.deps??[],l=o||s!==null,u=s?.length??c.length;a??={v:n.v,wv:n.wv,e:(n.f&D)!==0,assigned:(n.f&O)!==0};for(var d=0;l&&d<u;d++){var f=ec(c[d]);l=s===null?f<=a.wv:f===s[d]}return l?i=a:(ft(n),i=eo,a.wv<i.wv&&!a.e&&!i.e&&n.equals.call(a,i.v)&&(i.wv=a.wv)),r.set(n,i),i}function ec(e){return(Es(e)??wt?.get(e)??e).wv}function tc(e){var t=ro;try{return ro=!0,e()}finally{ro=t}}[...`allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback`.split(`.`)];var nc=[`touchstart`,`touchmove`];function rc(e){return nc.includes(e)}var ic=Symbol(`events`),ac=Symbol(`propagation stopped at`),oc=new Set,sc=new Set;function cc(e,t,n,r={}){var i=st!=null;function a(...e){if(i)return xa(()=>n?.apply(this,e));var a=e[0];if(r.capture||hc.call(t,a),r.capture||a[ac]!==t)return xa(()=>n?.call(this,a))}return gi(t,e,a,r),a}function lc(e,t,n,r,i){var a={capture:r,passive:i},o=cc(e,t,n,a);st==null&&(t===document.body||t===window||t===document||t instanceof HTMLMediaElement)&&wi(()=>{{let n=t,r=e,i=o,s=a;n.removeEventListener(r,i,s)}})}function K(e,t,n){(t[ic]??={})[e]=n}function uc(e){for(var t=0;t<e.length;t++)oc.add(e[t]);for(var n of sc)n(e)}var dc=new Map;function fc(e){var t=new Set,n=n=>{for(var r=0;r<n.length;r++){var i=n[r];if(!t.has(i)){t.add(i);var a=rc(i);for(let t of[e,document]){var o=dc.get(t);o===void 0&&(o=new Map,dc.set(t,o));var s=o.get(i);s===void 0?(t.addEventListener(i,hc,{passive:a}),o.set(i,1)):o.set(i,s+1)}}}};return n(r(oc)),sc.add(n),()=>{for(var r of t)for(let t of[e,document]){var i=dc.get(t),a=i.get(r);--a==0?(t.removeEventListener(r,hc),i.delete(r),i.size===0&&dc.delete(t)):i.set(r,a)}sc.delete(n)}}var pc=null,mc=!1;function hc(e){var t=this,n=e.cancelBubble;if(!(n&&e[ac]===t)){n||delete e[ac];var r=t.ownerDocument,a=e.type,o=e.composedPath?.()||[],s=o[0]||e.target;pc=e,mc||(mc=!0,setTimeout(()=>{mc=!1,pc=null}));var c=0,l=pc===e&&e[ic];if(l){var u=o.indexOf(l);if(u!==-1&&(t===document||t===window)){e[ic]=t;return}var d=o.indexOf(t);if(d===-1)return;u<=d&&(c=u)}if((s=o[c]||e.target)!==t){i(e,`currentTarget`,{configurable:!0,get(){return s||r}});var f=to,p=ao;io(null),oo(null);try{for(var m,h=[];s!==null&&s!==t;){try{var g=s[ic]?.[a];g==null||s.disabled&&e.target!==s||g.call(s,e)}catch(e){m?h.push(e):m=e}if(e.cancelBubble){n||(e[ac]=t);break}c++,s=c<o.length?o[c]:null}if(m){for(let e of h)queueMicrotask(()=>{throw e});throw m}}finally{s=null,e[ic]=t,delete e.currentTarget,io(f),oo(p)}}}}var gc=globalThis?.window?.trustedTypes&&globalThis.window.trustedTypes.createPolicy(`svelte-trusted-html`,{createHTML:e=>e});function _c(e){var t,n=Tr(`template`);return mi(n,(t=e.replaceAll(`<!>`,`<!---->`),gc?.createHTML(t)??t)),n.content}function vc(e,t){var n=ao;n.nodes===null&&(n.nodes={start:e,end:t,a:null,t:null})}function q(e,t){var n=!!(t&1),r,i=!e.startsWith(`<!>`);return()=>{if(N)return vc(me,null),me;r===void 0&&(r=_c(i?e:`<!>`+e),n||(r=xr(r)));var t=hi(r,!0);return n?vc(xr(t),ai(t)):vc(t,t),t}}function yc(e,t,n=`svg`){var r=!e.startsWith(`<!>`),i=!!(t&1),a=`<${n}>${r?e:`<!>`+e}</${n}>`,o;return()=>{if(N)return vc(me,null),me;if(!o){var e=xr(_c(a));if(i)for(o=Er();xr(e);)si(o,xr(e));else o=xr(e)}var t=hi(o,!0);return i?vc(xr(t),ai(t)):vc(t,t),t}}function bc(e,t){return yc(e,t,`svg`)}function xc(e=``){if(!N){var t=function(e){return document.createTextNode(e)}(e+``);return vc(t,t),t}var n=me;return ri(n)===3?ni(n):(ci(n,n=yr()),he(n)),vc(n,n),n}function Sc(){if(N)return vc(me,null),me;var e=Er(),t=ei(``),n=br();return si(e,t),si(e,n),vc(t,n),e}function J(e,t){if(N){var n=ao;n.f&32768&&n.nodes.end!==null||(n.nodes.end=me),ge()}else e!==null&&ci(e,t)}var Cc=S|C,wc=class{parent;is_pending=!1;transform_error;#e;#t=N?me:null;#n;#r;#i;#a=null;#o=null;#s=null;#c=null;local_pending_count=0;#l=[];effect_pending=null;effect_pending_subscriber=null;constructor(e,t,n,r){this.#e=e,this.#n=t,this.#r=e=>{var t=ao;t.b=this,t.f|=128,n(e)},this.parent=ao.b,this.transform_error=r??this.parent?.transform_error??(e=>e),this.#i=ia(()=>{if(N){let e=ve(this.#t);if(ge(),e.startsWith(`[?`)){let t=JSON.parse(e.slice(2));this.#d(t)}else this.#u()}else this.#m()},Cc),N&&(this.#e=me)}#u(){var e=N;try{this.#a=aa(()=>this.#r(this.#e))}catch(t){e&&de(!0),this.error(t)}}#d(e){let t=this.#n.failed,{reset:n,invoke_onerror:r}=this.#f(e);Te(r),t&&(this.#s=aa(()=>{t(this.#e,()=>e,()=>n)}))}#f(e){var t=!1,n=!1;let r=()=>{this.#p()||(t?ue():(t=!0,n&&I(),this.#s!==null&&pa(this.#s,()=>{this.#s=null}),this.#h(()=>{this.#m()})))};return{reset:r,invoke_onerror:()=>{if(!this.#p())try{n=!0,this.#n.onerror?.(e,r),n=!1}catch(e){xi(e,this.#i&&this.#i.parent)}}}}#p(){return(this.#i.f&(y|x))!==0}#m(){try{this.local_pending_count=0,this.#a=aa(()=>{this.#r(this.#e)}),mn.ensure()}catch(e){this.error(e)}}defer_effect(e){this.#l.push(e)}#h(e){var t=ao,n=to,r=tt;oo(this.#i),io(this.#i),nt(this.#i.ctx);try{return mn.ensure().with_view(e)}finally{oo(t),io(n),nt(r)}}is_ready(e){return e.is_boundary_ready(this.#a)}reveal(){if(this.is_pending=!1,this.#o&&pa(this.#o,()=>{this.#o=null}),this.#c)try{ci(this.#e,this.#c),this.#c=null}finally{}}queue_effects(e){for(let t of this.#l)R(t,g),e.push(t);this.#l.length=0}update_effect_pending(e){}error(e){throw e}};function Y(e,t){var n=t==null?``:typeof t==`object`?`${t}`:t;n!==(e[ne]??=ui(e))&&(e[ne]=n,function(e,t){e.nodeValue=t}(e,`${n}`))}function Tc(e,t){var n=fe;pe(!1);try{return Ec(e,t)}finally{pe(n)}}function Ec(e,{target:t,anchor:n,props:r={},events:i,context:a,intro:o=!0,transformError:s,renderer:c}){var l=void 0,u=ta(()=>{var o=n??si(t,br());new wc(o,{pending:()=>{}},t=>{rt({});var n=tt;if(a&&(n.c=a),i&&(r.$$events=i),N&&vc(t,null),l=e(t,r)||at(),N&&(ao.nodes.end=me,me===null||ri(me)!==8||ui(me)!==`]`))throw le(),ae;it()},s);var u=c?null:fc(t);return()=>{if(u?.(),o!==n){var e=oi(o);e&&function(e,t){return e.removeChild(t)}(e,o)}}});return el.set(l,u),l}var el=new WeakMap,tl=class{anchor;#e=new Map;#t=new Map;#n=new Map;#r=new Set;#i=!0;#a=null;#o=null;constructor(e,t=!0){this.anchor=e,this.#i=t,this.#a=st}#s(e,t){if(this.#e.has(t)){if(e&&t.is_skipped(e))R(e,g),this.#c(t);else try{var n=this.#e.get(t),r=this.#t.get(n);if(r)ha(r),this.#r.delete(n);else{var i=this.#n.get(n);i&&(this.#t.set(n,i.effect),this.#n.delete(n),li(ai(i.fragment)),ci(this.anchor,i.fragment),r=i.effect,r.f&=~w,ha(r))}this.#c(t);for(let[e,t]of this.#t){if(e===n||this.#r.has(e))continue;let i=()=>{if(Array.from(this.#e.values()).includes(e)){var n=Er();_a(t,n),t.f|=w,ha(t),si(n,br()),this.#n.set(e,{effect:t,fragment:n})}else ua(t);this.#r.delete(e),this.#t.delete(e)};this.#i||!r?(this.#r.add(e),pa(t,i,!1)):i()}}finally{}}}#c=e=>{for(let t of this.#e.keys())t!==e&&t.linked||this.#e.delete(t);let t=Array.from(this.#e.values());for(let[e,n]of this.#n)t.includes(e)||(ua(n.effect),this.#n.delete(e))};ensure(e,t){var n=vt,r=wr();if(t&&!this.#t.has(e)&&!this.#n.has(e)){if(r){var i=Er(),a=br();si(i,a);var o=aa(()=>t(a));o.f|=w,n.unskip_new_effect(o),this.#n.set(e,{effect:o,fragment:i})}else this.#t.set(e,aa(()=>t(this.anchor)))}if(this.#e.set(n,e),N&&(this.anchor=me),r){for(let[t,r]of this.#t)t===e?n.unskip_effect(r):n.skip_effect(r);for(let[t,r]of this.#n)t===e?n.unskip_effect(r.effect):n.skip_effect(r.effect);this.#o??=this.#s.bind(this,ao),n.oncommit(this.#o),n.ondiscard(this.#c)}else if(this.#s(null,n),n!==null&&n.has_skipped_branches){var s=this.#t.get(e);s!==void 0&&n.unskip_effect(s)}}};function nl(e,t,n=!1){var r;N&&(r=me,ge());var i=new tl(e);function a(e,t){if(N){var n=ve(r);if(e!==parseInt(n.substring(1))){var a=_e();he(a),i.anchor=a,de(!1),i.ensure(e,t),de(!0);return}}i.ensure(e,t)}ia(()=>{var e=!1;t((t,n=0)=>{e=!0,a(n,t)}),e||a(-1,null)},n?S:0)}function rl(e){return typeof e==`object`?al(e):e??``}var il=/[ \t\n\r\f\v\u00a0\ufeff]+/;function al(t){var n=[],r=new Map;function i(e){var t=n.length;if(n.push(e),!il.test(e)){var i=r.get(e);i?i.push(t):r.set(e,[t])}}function a(){for(n.pop();n[n.length-1]===``;)n.pop()}function o(t){if(t){if(typeof t==`string`||typeof t==`number`){n.length&&i(` `);for(var s of(``+t).match(/[^ \t\n\r\f\v\u00a0\ufeff]+|[ \t\n\r\f\v\u00a0\ufeff]/g)||[])i(s)}else if(e(t))for(var c=0;c<t.length;c++)o(t[c]);else if(typeof t==`object`)for(var l in t){var u=t[l];if(u&&l)o(l);else if(u===!1)for(var d of l.split(il)){var f=r.get(d);if(f){r.delete(d);for(var p of f)p<n.length-2?n[p]=n[p+1]=``:(a(),a())}}}}}return o(t),n.join(``)}function ol(e,t){for(var n=0;(n=e.indexOf(t,n))>=0;){var r=n+t.length;if((n===0||il.test(e[n-1]))&&(r===e.length||il.test(e[r]))){if(r===e.length)return e.substring(0,n-1);e=e.substring(0,n)+e.substring(r+1)}else n=r}return e}function sl(e,t,n){var r=e==null?``:``+e;if(t&&(r=r?r+` `+t:t),n)for(var i of Object.keys(n))n[i]?r=r?r+` `+i:i:r.length&&(r=ol(r,i));return r===``?null:r}function cl(e,t=!1){var n=t?` !important;`:`;`,r=``;for(var i of Object.keys(e)){var a=e[i];a!=null&&a!==``&&(r+=` `+i+`: `+a+n)}return r}function ll(e){return e[0]!==`-`||e[1]!==`-`?e.toLowerCase():e}function ul(e,t){if(t){var n=``,r,i;if(Array.isArray(t)?(r=t[0],i=t[1]):r=t,e){e=String(e).trim();var a=!1,o=0,s=[];r&&s.push(...Object.keys(r).map(ll)),i&&s.push(...Object.keys(i).map(ll));var c=0,l=``,u=null;let t=e.length;for(var d=0;d<=t;d++){var f=e[d];if(a)a===f&&(a=!1);else if(f===`/`&&e[d+1]===`*`){var p=e.indexOf(`*/`,d+2);if(p===-1)break;l+=e.slice(c,d),d=p+1,c=d+1}else f===`"`||f===`'`?a=f:f===`(`?o++:f===`)`?o--:o===0&&(f===`:`&&u===null?u=ll((l+e.slice(c,d)).trim()):(f===`;`||d===t)&&(u!==null&&!s.includes(u)&&(l+=e.slice(c,d),n+=` `+l.trim()+`;`),c=d+1,l=``,u=null))}}return r&&(n+=cl(r)),i&&(n+=cl(i,!0)),(n=n.trim())===``?null:n}return e==null?null:String(e)}function dl(e,t){return t}function fl(e,t,n){for(var i=[],a=t.length,o,s=0;s<a;s++){let n=t[s];pa(n,()=>{if(o){if(o.pending.delete(n),o.done.add(n),o.pending.size===0){var t=e.outrogroups;ml(e,r(o.done)),t.delete(o),t.size===0&&(e.outrogroups=null)}}else i.push(n)},!1)}if(i.length===a){var c=n!==null&&e.pending.size===0;if(c){var l=n,u=oi(l);(function(e){e.textContent=``})(u),si(u,l),e.items.clear()}ml(e,t,!c)}else{o={pending:new Set(t),done:new Set(i)};for(let e of i)o.pending.delete(e);(e.outrogroups??=new Set).add(o)}}function pl(e){var t=new Set;for(let n of e.pending.values())for(let r of n)t.add(e.items.get(r).e);return t}function ml(e,t,n=!0){for(var r=e.pending.size>0?pl(e):void 0,i=0;i<t.length;i++){var a=t[i];r?.has(a)?(a.f|=w,_a(a,Er()),ha(a),a!==e.effect.last&&(wl(e,a.prev,a.next),wl(e,e.effect.last,a),wl(e,a,null))):ua(t[i],n)}}function hl(e,t){if(e.outrogroups!==null){for(let n of e.outrogroups)if(n.pending.has(t)||n.done.has(t))return!0}return!1}var gl=new WeakMap,_l={};function vl(){var e=gl.get(st??_l);if(e)return e;var t=br();return gl.set(st??_l,t),t}function yl(t,n,i,a,o,s=null){var c=t,l=new Map;if(n&4){var u=t;c=N?he(xr(u)):si(u,br())}N&&ge();var d=null,f=ut(()=>{var t=i();return e(t)?t:t==null?[]:r(t)}),p=new Map,m=0;function h(e){if(!(v.effect.f&16384)){try{if(v.pending.delete(e),m===1)return;var t=G(f);v.fallback=d,xl(v,t,c,n,a),d!==null&&(t.length===0?d.f&268435456?(d.f^=w,Cl(d,null,c)):ha(d):pa(d,()=>{d=null}))}finally{}_()}}function g(e){v.pending.delete(e),v.effect.f&16384||_()}function _(){for(var e,t=v.effect.last;t!==null;){var n=t.prev;if(t.f&32&&t!==d){if(!(t.f&268435456))break;!(e??=pl(v)).has(t)&&!hl(v,t)&&ua(t)}t=n}}var v={effect:ia(()=>{var e=++m===1,t=G(f),r=t.length;let u=!1;N&&ve(c)===`[!`!=(r===0)&&(c=_e(),he(c),de(!1),u=!0);for(var _=new Set,v=vt,y=wr()||!1,b=0;b<r;b+=1){N&&ri(me)===8&&ui(me)===`]`&&(c=me,u=!0,de(!1));var x=t[b],S=a(x,b),C=e?null:l.get(S);C?(C.v&&lr(C.v,x),C.i&&lr(C.i,b),y&&v.unskip_effect(C.e)):(C=Sl(l,e?c:vl(),x,S,b,o,n,i),e||(C.e.f|=w),y&&v.unskip_new_effect(C.e),l.set(S,C)),_.add(S)}if(r===0&&s&&!d&&(e?d=aa(()=>s(c)):(d=aa(()=>s(vl())),d.f|=w,y&&v.unskip_new_effect(d))),y&&d!==null&&(r===0?v.unskip_effect(d):v.skip_effect(d)),r>_.size&&function(e){throw Error(`https://svelte.dev/e/each_key_duplicate`)}({a:``,b:``,value:``}),N&&r>0&&he(_e()),!e||y){if(p.set(v,_),y){if(l.size!==_.size)for(let[e,t]of l)_.has(e)||v.skip_effect(t.e);v.oncommit(h),v.ondiscard(g)}else if(h(v),v!==null&&v.has_skipped_branches){for(let e of _){var T=l.get(e);T!==void 0&&v.unskip_effect(T.e)}r===0&&d!==null&&v.unskip_effect(d)}}u&&de(!0),G(f)}),flags:n,items:l,pending:p,outrogroups:null,fallback:d};N&&(c=me)}function bl(e){for(;e!==null&&!(e.f&32);)e=e.next;return e}function xl(e,t,n,i,a){var o=!!(i&8),s=t.length,c=e.items,l=bl(e.effect.first),u,d=null,f,p=[],m=[],h,g,_,v;if(o)for(v=0;v<s;v+=1)h=t[v],g=a(h,v),(_=c.get(g).e).f&268435456||(_.nodes?.a?.measure(),(f??=new Set).add(_));for(v=0;v<s;v+=1){if(h=t[v],g=a(h,v),_=c.get(g).e,e.outrogroups!==null)for(let t of e.outrogroups)t.pending.delete(_),t.done.delete(_);if(_.f&8192&&(ha(_),o&&(_.nodes?.a?.unfix(),(f??=new Set).delete(_))),_.f&268435456){if(_.f^=w,o&&_.nodes?.a?.unfix(),_===l)Cl(_,null,n),ha(_);else{var y=d?d.next:l;_===e.effect.last&&(e.effect.last=_.prev),_.prev&&(_.prev.next=_.next),_.next&&(_.next.prev=_.prev),wl(e,d,_),wl(e,_,y),Cl(_,y,n),ha(_),d=_,p=[],m=[],l=bl(d.next);continue}}if(_!==l){if(u!==void 0&&u.has(_)){if(p.length<m.length){var b=m[0],x;d=b.prev;var S=p[0],C=p[p.length-1];for(x=0;x<p.length;x+=1)Cl(p[x],b,n);for(x=0;x<m.length;x+=1)u.delete(m[x]);wl(e,S.prev,C.next),wl(e,d,S),wl(e,C,b),l=b,d=C,--v,p=[],m=[]}else u.delete(_),Cl(_,l,n),wl(e,_.prev,_.next),wl(e,_,d===null?e.effect.first:d.next),wl(e,d,_),d=_;continue}for(p=[],m=[];l!==null&&l!==_;)(u??=new Set).add(l),m.push(l),l=bl(l.next);if(l===null)continue}_.f&268435456||p.push(_),d=_,l=bl(_.next)}if(e.outrogroups!==null){for(let t of e.outrogroups)t.pending.size===0&&(ml(e,r(t.done)),e.outrogroups?.delete(t));e.outrogroups.size===0&&(e.outrogroups=null)}if(l!==null||u!==void 0){var T=[];if(u!==void 0)for(_ of u)_.f&8192||T.push(_);for(;l!==null;)!(l.f&268443648)&&l!==e.fallback&&T.push(l),l=bl(l.next);var E=T.length;if(E>0){var D=i&4&&s===0?n:null;if(o){for(v=0;v<E;v+=1){var O=T[v].nodes?.a;O?.measure(),O?.capture_size()}for(v=0;v<E;v+=1)T[v].nodes?.a?.set_position();for(v=0;v<E;v+=1)T[v].nodes?.a?.set_transform()}fl(e,T,D)}}o&&Te(()=>{if(f!==void 0)for(_ of f)_.nodes?.a?.apply()})}function Sl(e,t,n,r,i,a,o,s){var c=o&1?o&16?ir(n):or(n,!1,!1):null,l=o&2?ir(i):null;return{v:c,i:l,e:aa(()=>(a(t,c??n,l??i,s),()=>{e.delete(r)}))}}function Cl(e,t,n){if(e.nodes)for(var r=e.nodes.start,i=e.nodes.end,a=t&&!(t.f&268435456)?t.nodes.start:n;r!==null;){var o=Sr(r);if(ci(a,r),r===i)return;r=o}}function wl(e,t,n){t===null?e.effect.first=n:t.next=n,n===null?e.effect.last=t:n.prev=t}function Tl(e,t,n=!1,r=!1,i=!1,a=!1,o){var s=e,c=``;if(n){var l=e;N&&(s=he(xr(l)))}W(()=>{var e=ao;if(c===(c=t()??``))N&&ge();else if(n&&!N)e.nodes=null,mi(l,c),c!==``&&vc(xr(l),ai(l));else if(e.nodes!==null&&(da(e.nodes.start,e.nodes.end),e.nodes=null),c!==``){if(N){ui(me);for(var a=ge(),o=a;a!==null&&(ri(a)!==8||ui(a)!==``);)o=a,a=Sr(a);if(a===null)throw le(),ae;vc(me,o),s=he(a)}else{var u=Tr(r?`svg`:i?`math`:`template`,r?se:i?ce:void 0);mi(u,c);var d=r||i?u:u.content;if(vc(xr(d),ai(d)),r||i)for(;xr(d);)ci(s,xr(d));else ci(s,d)}}})}function El(e,t,n,r,i,a){var o=e[M];if(N||o!==n||o===void 0){var s=sl(n,r,a);N&&s===di(e,`class`)||(s==null?fi(e,`class`):t?e.className=s:ti(e,`class`,s)),e[M]=n}else if(a&&i!==a)for(var c in a){var l=!!a[c];(i==null||l!==!!i[c])&&yi(e,c,l)}return a}function eu(e,t={},n,r){for(var i in n){var a=n[i];t[i]!==a&&(n[i]==null?vi(e,i):_i(e,i,a,r))}}function tu(e,t,n,r){var i=e[te];if(N||i!==t){var a=ul(t,r);N&&a===di(e,`style`)||(a==null?fi(e,`style`):function(e,t){e.style.cssText=t}(e,a)),e[te]=t}else r&&(Array.isArray(r)?(eu(e,n?.[0],r[0]),eu(e,n?.[1],r[1],`important`)):eu(e,n,r));return r}function nu(e,t){t?pi(e,`selected`)||ti(e,`selected`,``):fi(e,`selected`)}function ru(t,n){var r=t.__defaultValue,i=t.multiple,a=i?r??[]:null;if(!i||e(a)){var o=t.selectedIndex,s=n&&i?new Set(t.selectedOptions):null;for(var c of t.options){var l=su(c);nu(c,i?Ca(a,l):hr(l,r))}if(n){if(s!==null)for(c of t.options){var u=s.has(c);c.selected!==u&&(c.selected=u)}else t.selectedIndex!==o&&(t.selectedIndex=o)}}}function iu(t,n,r=!1){if(t.multiple){if(n==null)return;if(!e(n))return console.warn(`https://svelte.dev/e/select_multiple_invalid_value`),void 0;for(var i of t.options)i.selected=Ca(n,su(i))}else{for(i of t.options)if(hr(su(i),n)){t.size>1&&!i.selected?t.selectedIndex=i.index:i.selected=!0;return}r&&n===void 0||(t.selectedIndex=-1)}}function au(e){var t=new MutationObserver(t=>{t.every(cu)||(`__defaultValue`in e&&ru(e,!1),`__value`in e&&iu(e,e.__value))});t.observe(e,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[`value`]}),wi(()=>{t.disconnect()})}function ou(t,n,r=n){var i=new WeakSet,a=!0;Sa(t,`change`,e=>{var n=e?`[selected]`:`:checked`,a;if(t.multiple)a=[].map.call(t.querySelectorAll(n),su);else{var o=t.querySelector(n)??t.querySelector(`option:not([disabled])`);a=o&&su(o)}r(a),t.__value=a,vt!==null&&i.add(vt)}),na(()=>{var o=n();if(t===document.activeElement&&i.has(en)){if(t.multiple&&e(o))for(let e=0;e<o.length;e++)o[e]}else{if(iu(t,o,a),a&&o===void 0){var s=t.querySelector(`:checked`);s!==null&&(o=su(s),r(o))}t.__value=o,a=!1}})}function su(e){return`__value`in e?e.__value:e.value}function cu(e){if(e.target.closest(`selectedcontent`)!==null)return!0;if(e.type===`childList`){var t=[...e.addedNodes,...e.removedNodes];return t.length>0&&t.every(e=>e.nodeName===`SELECTEDCONTENT`)}return!1}var lu=Symbol(`is custom element`),uu=Symbol(`is html`),du=ie?`link`:`LINK`;function fu(e){if(N){var t=!1,n=()=>{if(!t){if(t=!0,pi(e,`value`)){var n=e.value;hu(e,`value`,null),e.value=n}if(pi(e,`checked`)){var r=e.checked;hu(e,`checked`,null),e.checked=r}}};e[re]=n,Te(n),ba()}}function pu(e,t){var n=gu(e);n.value===(n.value=t??void 0)||st==null&&typeof t==`string`&&e.value===t||function(e,t){e.value=t??``}(e,t)}function mu(e,t){var n=gu(e);n.checked!==(n.checked=t??void 0)&&function(e,t){e.checked=t}(e,t)}function hu(e,t,n,r){var i=gu(e);if(!(N&&(i[t]=di(e,t),t===`src`||t===`srcset`||t===`href`&&ii(e)===du))){var a=i[t];a!==(i[t]=n)&&(n==null?fi(e,t):typeof n!=`string`&&vu(e).has(t)?e[t]=n:(!N||typeof n!=`number`&&typeof n!=`boolean`||a!==String(n))&&ti(e,t,n))}}function gu(e){return e[ee]??={[lu]:ii(e).includes(`-`),[uu]:st==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`}}var _u=new Map;function vu(e){var t=di(e,`is`),n=t||ii(e),r=_u.get(n);if(r)return r;r=new Set,customElements&&(t||n.includes(`-`))&&!customElements.get(t||n.toLowerCase())||_u.set(n,r);for(var i,a=e,s=Element.prototype;s!==a;){for(var c in i=o(a))i[c].set&&c!==`innerHTML`&&c!==`textContent`&&c!==`innerText`&&r.add(c);a=l(a)}return r}function yu(e,t,n=t){var r=new WeakSet;Sa(e,`input`,async i=>{var a=i?e.defaultValue:e.value;if(a=xu(e)?Su(a):a,n(a),vt!==null&&r.add(vt),await Cs(),a!==(a=t())){var o=e.selectionStart,s=e.selectionEnd,c=e.value.length;if(e.value=a??``,s!==null){var l=e.value.length;o===s&&s===c&&l>c?(e.selectionStart=l,e.selectionEnd=l):(e.selectionStart=o,e.selectionEnd=Math.min(s,l))}}}),(N&&e.defaultValue!==e.value||tc(t)==null&&e.value)&&(n(xu(e)?Su(e.value):e.value),vt!==null&&r.add(vt)),ra(()=>{var n=t();e===document.activeElement&&r.has(en)||xu(e)&&n===Su(e.value)||(e.type!==`date`||n||e.value)&&n!==e.value&&(e.value=n??``)})}function bu(e,t,n=t){Sa(e,`change`,t=>{n(t?e.defaultChecked:e.checked)}),(N&&e.defaultChecked!==e.checked||tc(t)==null)&&n(e.checked),ra(()=>{e.checked=!!t()})}function xu(e){var t=e.type;return t===`number`||t===`range`}function Su(e){return e===``?null:+e}function Cu(e,t){return e===t||e?.[k]===t}function wu(e=at(),t,n,r){var i=tt.r,a=ao;return na(()=>{var o,s;return ra(()=>{o=s,s=r?.()||[],tc(()=>{Cu(n(...s),e)||(t(e,...s),o&&Cu(n(...o),e)&&t(null,...o))})}),()=>{let r=a;for(;r!==i&&r.parent!==null&&r.parent.f&33554432;)r=r.parent;let o=()=>{s&&Cu(n(...s),e)&&t(null,...s)},c=r.teardown;r.teardown=()=>{o(),c?.()}}}),e}var Tu=!1;function Eu(e){var t=Tu;try{return Tu=!1,[e(),Tu]}finally{Tu=t}}function ed(e,t,n,r){var i=!!(n&8),o=!!(n&16),s=r,c=!0,l=void 0,u=()=>o?(l??=lt(r),G(l)):(c&&(c=!1,s=o?tc(r):r),s);let d;if(i){var f=k in e||j in e;d=a(e,t)?.set??(f&&t in e?n=>e[t]=n:void 0)}var p,m=!1;i?[p,m]=Eu(()=>e[t]):p=e[t],p===void 0&&r!==void 0&&(p=u(),d&&(function(e){throw Error(`https://svelte.dev/e/props_invalid_value`)}({key:t}),d(p)));var h=()=>{var n=e[t];return n===void 0?u():(c=!0,n)};if(!(n&4))return h;if(d){var g=e.$$legacy;return(function(e,t){return arguments.length>0?((!t||g||m)&&d(t?h():e),e):h()})}var _=(n&1?lt:ut)(h);i&&G(_);var v=ao;return(function(e,t){if(arguments.length>0){let n=t?G(_):i?pr(e):e;return B(_,n),s!==void 0&&(s=n),e}return v.f&16384?_.v:G(_)})}function td(e){tt===null&&function(e){throw Error(`https://svelte.dev/e/lifecycle_outside_component`)}({name:`onMount`}),Ti(()=>{let t=tc(e);if(typeof t==`function`)return t})}(function(){if(gr===void 0){gr=window;var e=Element.prototype,t=Node.prototype,n=Text.prototype;_r=a(t,`firstChild`).get,vr=a(t,`nextSibling`).get,u(e)&&(e[M]=void 0,e[ee]=null,e[te]=void 0,e.__e=void 0),u(n)&&(n[ne]=void 0)}})(),typeof window<`u`&&((globalThis.__svelte??={}).v??=new Set).add(`5`);var nd=`modulepreload`,rd=function(e,t){return new URL(e,t).href},id={},ad={},od=function(e){return e.pathname.endsWith(`.css`)},sd=function(e,t,n){if(t in e)return e[t];let r=n();if(!r){e[t]=void 0;return}let i=r.then(()=>{e[t]=void 0},n=>{throw delete e[t],n});return e[t]=i,i},cd=function(e,t,n){let r=Promise.resolve();if(t&&t.length>0){let e,i=document.querySelector(`meta[property=csp-nonce]`),a=i?.nonce||i?.getAttribute(`nonce`);r=function(e){return Promise.all(e.map(e=>Promise.resolve(e).then(e=>({status:`fulfilled`,value:e}),e=>({status:`rejected`,reason:e}))))}(t.map(t=>{var r;t=rd(t,n);let i=(r=t,import.meta.resolve?new URL(import.meta.resolve(r)):new URL(r,import.meta.url)),o=od(i);return sd(id,i.href,()=>{if(e===void 0){e={all:new Set,styles:new Set};let t=document.getElementsByTagName(`link`);for(let n=t.length-1;n>=0;n--){let r=t[n];e.all.add(r.href),r.rel===`stylesheet`&&e.styles.add(r.href)}}let t=o?e.styles:e.all,n=o?ad[i.href]:void 0;if(!n&&t.has(i.href))return;let r=document.createElement(`link`);if(r.rel=o?`stylesheet`:nd,o||(r.as=`script`),r.crossOrigin=``,r.href=i.href,a&&r.setAttribute(`nonce`,a),n&&delete ad[i.href],n?.isConnected?n.replaceWith(r):document.head.appendChild(r),o)return new Promise((e,t)=>{let n=a=>{r.removeEventListener(`load`,n),r.removeEventListener(`error`,n),a.type===`error`?(ad[i.href]=r,t(Error(`Unable to preload CSS for ${i}`))):e(a)};r.addEventListener(`load`,n),r.addEventListener(`error`,n)})})}).filter(e=>e!==void 0))}function i(e){let t=new Event(`vite:preloadError`,{cancelable:!0});if(t.payload=e,window.dispatchEvent(t),!t.defaultPrevented)throw e}return r.then(t=>{for(let e of t||[])e.status===`rejected`&&i(e.reason);return e().catch(i)})},ld=null,ud=null;async function dd(){return ld||(ud||=(async()=>{let[{default:e},t]=await Promise.all([cd(()=>import(`./manifold-C2AqQrkU.js`),[],import.meta.url),cd(()=>import(`./manifold-DloR7K4w.js`),[],import.meta.url)]),n=t.default,r=await e({locateFile:e=>e.endsWith(`.wasm`)?n:e});return r.setup(),ld=r})())}var fd={sin:e=>Math.sin(e*Math.PI/180),cos:e=>Math.cos(e*Math.PI/180),tan:e=>Math.tan(e*Math.PI/180),asin:e=>Math.asin(e)*180/Math.PI,acos:e=>Math.acos(e)*180/Math.PI,atan:e=>Math.atan(e)*180/Math.PI,atan2:(e,t)=>Math.atan2(e,t)*180/Math.PI,sqrt:Math.sqrt,abs:Math.abs,min:Math.min,max:Math.max,round:Math.round,floor:Math.floor,ceil:Math.ceil,pow:Math.pow,exp:Math.exp,ln:Math.log,log:Math.log10,sign:Math.sign,hypot:Math.hypot,rad:e=>e*Math.PI/180,deg:e=>e*180/Math.PI,mix:(e,t,n)=>e+(t-e)*n,clamp:(e,t,n)=>Math.min(n,Math.max(t,e)),if:(e,t,n)=>e?t:n},pd={pi:Math.PI,PI:Math.PI,tau:Math.PI*2,e:Math.E};function md(e){let t=[],n=0;for(;n<e.length;){let r=e[n];if(/\s/.test(r))n++;else if(/[0-9.]/.test(r)){let r=/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(e.slice(n));if(!r)throw Error(`Bad number at `+n);t.push({t:`num`,v:parseFloat(r[0])}),n+=r[0].length}else if(/[A-Za-z_$]/.test(r)){let r=/^[A-Za-z_$][A-Za-z0-9_$]*/.exec(e.slice(n));t.push({t:`id`,v:r[0]}),n+=r[0].length}else if(`+-*/%^(),<>=!`.includes(r)){let i=e.substr(n,2);if([`<=`,`>=`,`==`,`!=`].includes(i)){t.push({t:`op`,v:i}),n+=2;continue}t.push({t:`op`,v:r}),n++}else throw Error(`Unexpected "${r}"`)}return t}function hd(e,t={}){if(typeof e==`number`)return e;if(e==null)throw Error(`Empty expression`);let n=String(e).trim().replace(/,(?=\d{3}\b)/g,``);if(!n)throw Error(`Empty expression`);if(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(n))return parseFloat(n);let r=md(n),i=0,a=()=>r[i],o=e=>{let t=r[i];return t&&t.t===`op`&&t.v===e?(i++,!0):!1};function s(){let e=c();for(;;){let t=a();if(t&&t.t===`op`&&[`<`,`>`,`<=`,`>=`,`==`,`!=`].includes(t.v)){i++;let n=c();e=t.v===`<`?+(e<n):t.v===`>`?+(e>n):t.v===`<=`?+(e<=n):t.v===`>=`?+(e>=n):t.v===`==`?+(e===n):+(e!==n)}else return e}}function c(){let e=l();for(;;)if(o(`+`))e+=l();else if(o(`-`))e-=l();else return e}function l(){let e=u();for(;;)if(o(`*`))e*=u();else if(o(`/`)){let t=u();if(t===0)throw Error(`Division by zero`);e/=t}else if(o(`%`))e%=u();else return e}function u(){return o(`-`)?-u():o(`+`)?u():function(){let e=d();return o(`^`)?e**+u():e}()}function d(){let e=r[i++];if(!e)throw Error(`Unexpected end`);if(e.t===`num`)return e.v;if(e.t===`id`){if(o(`(`)){let t=[];if(!o(`)`)){do t.push(s());while(o(`,`));if(!o(`)`))throw Error(`Missing )`)}let n=fd[e.v];if(!n)throw Error(`Unknown function ${e.v}`);return n(...t)}if(Object.prototype.hasOwnProperty.call(t,e.v))return t[e.v];if(e.v in pd)return pd[e.v];throw Error(`Unknown name "${e.v}"`)}if(e.t===`op`&&e.v===`(`){let e=s();if(!o(`)`))throw Error(`Missing )`);return e}throw Error(`Unexpected "${e.v}"`)}let f=s();if(i<r.length)throw Error(`Unexpected "${r[i].v}"`);if(!Number.isFinite(f))throw Error(`Not a finite number`);return f}function gd(e){let t={},n={};for(let r of e||[])if(!r.name||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(r.name))n[r.name||`?`]=`Invalid name`;else try{t[r.name]=hd(r.expr,t)}catch(e){n[r.name]=e.message,t[r.name]=0}return{scope:t,errors:n}}var _d=1e-6,vd=1e-11,yd=.3,bd=1e-13,xd=2*Math.PI,Sd=new Float64Array(16),Cd=new Float64Array(16);function wd(e){let t=e&&e.entities||[],n=new Map,r=new Map,i=0;for(let e of t)e&&e.id!=null&&n.set(e.id,e);for(let e of t)e&&e.type===`point`&&r.get(e.id)===void 0&&n.get(e.id)===e&&(r.set(e.id,i),i+=2);for(let e of t)e&&e.type===`circle`&&n.get(e.id)===e&&(r.set(e.id,i),i+=1);let a=new Float64Array(i),o=new Uint8Array(i),s=Array(i);for(let[e,t]of r){let r=n.get(e);r.type===`point`?(a[t]=Number.isFinite(r.x)?r.x:0,a[t+1]=Number.isFinite(r.y)?r.y:0,s[t]=s[t+1]=e,r.fixed&&(o[t]=o[t+1]=1)):(a[t]=Number.isFinite(r.r)&&r.r>0?r.r:1,s[t]=e)}let c={byId:n,slot:r,X:a,fixed:o,idOf:s,n:i},l=e=>{let t=n.get(e);return t&&t.type===`point`?r.get(e):-1};return c.ref=e=>{let t=n.get(e);if(!t)return null;if(t.type===`point`)return{k:`p`,s:r.get(e)};if(t.type===`line`){let e=l(t.a),n=l(t.b);return e<0||n<0?null:{k:`l`,a:e,b:n}}if(t.type===`circle`){let n=l(t.c);return n<0?null:{k:`c`,c:n,r:r.get(e)}}if(t.type===`arc`){let e=l(t.c),n=l(t.a),r=l(t.b);return e<0||n<0||r<0?null:{k:`a`,c:e,a:n,b:r}}return null},c}function Td(e){switch(e.k){case`p`:return[e.s,e.s+1];case`l`:return[e.a,e.a+1,e.b,e.b+1];case`c`:return[e.c,e.c+1,e.r];default:return[e.c,e.c+1,e.a,e.a+1,e.b,e.b+1]}}var Ed=(e,t,n)=>{let r=e[t]-e[n],i=e[t+1]-e[n+1];return r*r+i*i},ef=(e,t,n)=>Math.sqrt(Ed(e,t,n)+1e-24),tf=(e,t)=>t.k===`c`?e[t.r]:ef(e,t.c,t.a),nf=(e,t)=>Math.max(Math.hypot(e[t.b]-e[t.a],e[t.b+1]-e[t.a+1]),1e-9),rf=(e,t,n)=>((e[t.b]-e[t.a])*(e[n+1]-e[t.a+1])-(e[t.b+1]-e[t.a+1])*(e[n]-e[t.a]))/nf(e,t),af=e=>e.k===`c`||e.k===`a`;function of(e,t,n){for(let r of t)for(let t of n)if(r===t||Ed(e,r,t)<1e-12)return r;return-1}var sf=e=>e<0?-1:1;function cf(e,t,n,r){let i=e[t.b]-e[t.a],a=e[t.b+1]-e[t.a+1],o=e[n.b]-e[n.a],s=e[n.b+1]-e[n.a+1],c=Math.atan2(i*s-a*o,i*o+a*s)-r;return c-xd*Math.round(c/xd)}function lf(e,t){if(!t||!Array.isArray(t.refs))return null;let n=e.X,r=t.refs.map(t=>e.ref(t));if(r.some(e=>!e))return null;let i=r.map(e=>e.k).join(``),a=Number(t.value),o=t.value!=null&&t.value!==``&&Number.isFinite(a),s=1,c=null;switch(t.type){case`coincident`:{if(i!==`pp`)return null;let e=r[0].s,t=r[1].s;s=2,c=(n,r,i)=>{r[i]=n[e]-n[t],r[i+1]=n[e+1]-n[t+1]};break}case`pointOn`:{if(i[0]!==`p`||i.length!==2)return null;let e=r[0].s,t=r[1];if(t.k===`l`)c=(n,r,i)=>{r[i]=rf(n,t,e)};else if(t.k===`p`)return null;else c=(n,r,i)=>{r[i]=ef(n,e,t.c)-tf(n,t)};break}case`horizontal`:case`vertical`:{let e,n;if(i===`l`)e=r[0].a,n=r[0].b;else if(i===`pp`)e=r[0].s,n=r[1].s;else return null;let a=+(t.type===`horizontal`);c=(t,r,i)=>{r[i]=t[e+a]-t[n+a]};break}case`parallel`:case`perpendicular`:{if(i!==`ll`)return null;let[e,n]=r,a=t.type===`parallel`;c=(t,r,i)=>{let o=t[e.b]-t[e.a],s=t[e.b+1]-t[e.a+1],c=t[n.b]-t[n.a],l=t[n.b+1]-t[n.a+1],u=Math.max(Math.hypot(o,s),Math.hypot(c,l),1e-9);r[i]=(a?o*l-s*c:o*c+s*l)/u};break}case`collinear`:{if(i!==`ll`)return null;let[e,t]=r;s=2,c=(n,r,i)=>{r[i]=rf(n,e,t.a),r[i+1]=rf(n,e,t.b)};break}case`tangent`:{if(r.length!==2)return null;let[e,t]=r,i=e.k===`l`?e:t.k===`l`?t:null;if(i){let r=i===e?t:e;if(!af(r))return null;let a=r.k===`a`?of(n,[r.a,r.b],[i.a,i.b]):-1;if(a>=0){c=(e,t,n)=>{let o=e[i.b]-e[i.a],s=e[i.b+1]-e[i.a+1];t[n]=((e[r.c]-e[a])*o+(e[r.c+1]-e[a+1])*s)/nf(e,i)};break}let o=sf(rf(n,i,r.c));c=(e,t,n)=>{t[n]=o*rf(e,i,r.c)-tf(e,r)}}else if(af(e)&&af(t)){let r=e.k===`a`&&t.k===`a`?of(n,[e.a,e.b],[t.a,t.b]):-1;if(r>=0){c=(n,i,a)=>{let o=n[e.c]-n[r],s=n[e.c+1]-n[r+1],c=n[t.c]-n[r],l=n[t.c+1]-n[r+1];i[a]=(o*l-s*c)/Math.max(Math.hypot(o,s),Math.hypot(c,l),1e-9)};break}let i=Math.sqrt(Ed(n,e.c,t.c)),a=tf(n,e),o=tf(n,t),s=Math.abs(i-(a+o))<=Math.abs(i-Math.abs(a-o)),l=a>=o?1:-1;c=s?(n,r,i)=>{r[i]=ef(n,e.c,t.c)-tf(n,e)-tf(n,t)}:(n,r,i)=>{r[i]=ef(n,e.c,t.c)-l*(tf(n,e)-tf(n,t))}}else return null;break}case`equal`:if(i===`ll`){let[e,t]=r;c=(n,r,i)=>{r[i]=nf(n,e)-nf(n,t)}}else if(r.length===2&&af(r[0])&&af(r[1])){let[e,t]=r;c=(n,r,i)=>{r[i]=tf(n,e)-tf(n,t)}}else return null;break;case`symmetric`:if(i===`ppl`){let e=r[0].s,t=r[1].s,n=r[2];s=2,c=(r,i,a)=>{let o=r[n.b]-r[n.a],s=r[n.b+1]-r[n.a+1],c=nf(r,n),l=(r[e]+r[t])/2-r[n.a];i[a]=(o*((r[e+1]+r[t+1])/2-r[n.a+1])-s*l)/c,i[a+1]=((r[t]-r[e])*o+(r[t+1]-r[e+1])*s)/c}}else if(i===`ppp`){let e=r[0].s,t=r[1].s,n=r[2].s;s=2,c=(r,i,a)=>{i[a]=r[e]+r[t]-2*r[n],i[a+1]=r[e+1]+r[t+1]-2*r[n+1]}}else return null;break;case`midpoint`:{if(i!==`pl`)return null;let e=r[0].s,t=r[1];s=2,c=(n,r,i)=>{r[i]=n[e]-(n[t.a]+n[t.b])/2,r[i+1]=n[e+1]-(n[t.a+1]+n[t.b+1])/2};break}case`concentric`:{if(r.length!==2||!af(r[0])||!af(r[1]))return null;let e=r[0].c,t=r[1].c;s=2,c=(n,r,i)=>{r[i]=n[e]-n[t],r[i+1]=n[e+1]-n[t+1]};break}case`fixed`:if(i!==`p`)return null;s=0,c=()=>{};break;case`distance`:{if(!o)return null;let e=Math.abs(a);if(i===`pp`){let t=r[0].s,n=r[1].s;e<1e-12?(s=2,c=(e,r,i)=>{r[i]=e[t]-e[n],r[i+1]=e[t+1]-e[n+1]}):c=(r,i,a)=>{i[a]=ef(r,t,n)-e}}else if(i===`l`){let t=r[0];c=(n,r,i)=>{r[i]=nf(n,t)-e}}else if(i===`pl`||i===`lp`){let t=(i===`pl`?r[0]:r[1]).s,a=i===`pl`?r[1]:r[0],o=sf(rf(n,a,t));c=(n,r,i)=>{r[i]=o*rf(n,a,t)-e}}else return null;break}case`hdist`:case`vdist`:{if(i!==`pp`||!o)return null;let e=r[0].s,n=r[1].s,s=t.type===`hdist`?0:1;c=(t,r,i)=>{r[i]=t[n+s]-t[e+s]-a};break}case`radius`:case`diameter`:{if(r.length!==1||!af(r[0])||!o)return null;let e=r[0],n=t.type===`radius`?1:2;c=(t,r,i)=>{r[i]=n*tf(t,e)-a};break}case`angle`:{if(i!==`ll`||!o)return null;let[e,t]=r,n=a*Math.PI/180;c=(r,i,a)=>{i[a]=cf(r,e,t,n)*Math.min(nf(r,e),nf(r,t))};break}default:return null}return{id:t.id,nr:s,fn:c,slots:r.flatMap(Td),R:r}}function uf(e,t){if(e.nr===0)return 0;e.fn(t,Sd,0);let n=0;for(let t=0;t<e.nr;t++){let e=Math.abs(Sd[t]);e<=n||(n=e)}return n}function df(e,t,n,r,i){for(let a=0;a<t;a++){let t=n[a],o=r[a];for(let s=t;s<a;s++){let a=n[s],c=r[s],l=e[o+s-t];for(let n=Math.max(t,a);n<s;n++)l-=i[n]*e[c+n-a];i[s]=l,e[o+s-t]=l/e[c+s-a]}let s=e[o+a-t];for(let n=t;n<a;n++)s-=i[n]*e[o+n-t];e[o+a-t]=s>1e-300?s:1e-300}}function ff(e,t,n,r,i,a){for(let o=0;o<t;o++){let t=n[o],s=r[o],c=i[o];for(let n=t;n<o;n++)c-=e[s+n-t]*a[n];a[o]=c}for(let i=0;i<t;i++)a[i]/=e[r[i]+i-n[i]];for(let i=t-1;i>=0;i--){let t=n[i],o=r[i],s=a[i];for(let n=t;n<i;n++)a[n]-=e[o+n-t]*s}}function pf(e,t){let n=new Int32Array(t).map((e,t)=>t),r=e=>{for(;n[e]!==e;)n[e]=n[n[e]],e=n[e];return e};for(let t of e)for(let e=1;e<t.free.length;e++){let i=r(t.free[0]),a=r(t.free[e]);i!==a&&(n[i]=a)}let i=new Map;for(let t of e){if(!t.free.length)continue;let e=r(t.free[0]),n=i.get(e);n||i.set(e,n={cons:[]}),n.cons.push(t)}let a=[],o=new Int32Array(t).fill(-1);for(let e of i.values()){let t=[];for(let n of e.cons)for(let e of n.free)o[e]<0&&(o[e]=t.length,t.push(e));let n=t.length,r=Array.from({length:n},()=>[]);e.cons.forEach((e,t)=>{for(let n of e.free)r[o[n]].push(t)});let i=0;for(let e=1;e<n;e++)r[e].length<r[i].length&&(i=e);let s=[i],c=new Uint8Array(n),l=new Uint8Array(e.cons.length);c[i]=1;for(let t=0;t<s.length;t++)for(let n of r[s[t]])if(!l[n]){l[n]=1;for(let t of e.cons[n].free){let e=o[t];c[e]||(c[e]=1,s.push(e))}}s.reverse();let u=new Int32Array(n);s.forEach((e,t)=>{u[e]=t});let d=s.map(e=>t[e]);for(let e of t)o[e]=-1;d.forEach((e,t)=>{o[e]=t});let f=new Int32Array(n).map((e,t)=>t),p=new Int32Array(n);for(let t of e.cons){t.cols=Int32Array.from(t.free,e=>o[e]),t.jb=new Float64Array(t.nr*t.cols.length);let e=n;for(let n of t.cols)n<e&&(e=n);for(let n of t.cols)e<f[n]&&(f[n]=e)}let m=0;for(let e=0;e<n;e++)p[e]=m,m+=e-f[e]+1;for(let e of d)o[e]=-1;a.push({cons:e.cons,vars:d,n,first:f,off:p,size:m})}return a}function mf(e,t,n){let r=0;for(let i of e)i.fn(t,n,r),r+=i.nr}function hf(e,t,n){for(let r of e){let e=r.free.length,i=r.nr,a=r.jb;for(let o=0;o<e;o++){let s=r.free[o],c=t[s],l=(n?1e-7:1e-6)*Math.max(1,Math.abs(c));if(t[s]=c+l,r.fn(t,Sd,0),n)for(let t=0;t<i;t++)a[t*e+o]=(Sd[t]-n[r.ro+t])/l;else{t[s]=c-l,r.fn(t,Cd,0);for(let t=0;t<i;t++)a[t*e+o]=(Sd[t]-Cd[t])/(2*l)}t[s]=c}}}function gf(e,t,n,r,i){r.fill(0),i.fill(0);let{first:a,off:o}=t;for(let t of e){let e=t.cols,s=e.length,c=t.jb;for(let l=0;l<t.nr;l++){let u=n?n[t.ro+l]:0,d=l*s;for(let t=0;t<s;t++){let n=c[d+t];if(n===0)continue;let l=e[t];i[l]+=n*u;for(let t=0;t<s;t++){let i=e[t],s=c[d+t];i>l||s===0||(r[o[l]+i-a[l]]+=n*s)}}}}}function _f(e,t,n,r,i,a){let{n:o,vars:s,first:c,off:l,size:u}=t,d=0;for(let t of e)t.ro=d,d+=t.nr;let f=new Float64Array(d),p=new Float64Array(d),m=new Float64Array(u),h=new Float64Array(u),g=new Float64Array(o),_=new Float64Array(o),v=new Float64Array(o),y=new Float64Array(o),b=e=>{let t=0;for(let n=0;n<e.length;n++)t+=e[n]*e[n];return .5*t},x=e=>{let t=0;for(let n=0;n<e.length;n++){let r=Math.abs(e[n]);r<=t||(t=r)}return t};mf(e,n,f);let S=b(f),C=.001,w=0,T=0;for(;w<r&&!(!(x(f)>vd)&&T<1e-9);w++){hf(e,n,f),gf(e,t,f,m,g);for(let e=0;e<o;e++)g[e]=-g[e];let r=!1;for(let t=0;t<14&&!r;t++){h.set(m);for(let e=0;e<o;e++)h[l[e]+e-c[e]]+=C;df(h,o,c,l,y),ff(h,o,c,l,g,_),T=0;for(let e=0;e<o;e++){let t=s[e];v[e]=n[t];let r=v[e]+_[e];i[t]&&r<1e-6&&(r=1e-6),n[t]=r;let a=Math.abs(r-v[e]);a>T&&(T=a)}mf(e,n,p);let t=b(p);if(t<S){r=!0,S=t;let e=f;f=p,p=e,C=Math.max(C/4,bd)}else{for(let e=0;e<o;e++)n[s[e]]=v[e];C*=6}}if(!r||T<(a||1e-11))break}return w}var vf=1e-8;function yf(e,t){let{cons:n,n:r}=e;hf(n,t,null);let i=new Int32Array(r).fill(-1);for(let e of n){let t=r,n=-1;for(let r of e.cols)r<t&&(t=r),r>n&&(n=r);n>i[t]&&(i[t]=n)}let a=new Int32Array(r),o=new Int32Array(r),s=-1,c=0;for(let e=0;e<r;e++)i[e]>s&&(s=i[e]),a[e]=Math.max(e,s),o[e]=c,c+=a[e]-e+1;let l=new Float64Array(c),u=new Uint8Array(r),d=new Float64Array(r),f=[];for(let e of n){let t=e.cols.length;for(let n=0;n<e.nr;n++){let i=r,s=-1;for(let r=0;r<t;r++){let a=e.jb[n*t+r],o=e.cols[r];Math.abs(a)>=vf&&(d[o]=a,o<i&&(i=o),o>s&&(s=o))}let c=!1,p=s;for(let e=i;e<=p;e++){let t=d[e];if(t===0)continue;if(Math.abs(t)<vf){d[e]=0;continue}let n=o[e],r=a[e];if(!u[e]){for(let t=e;t<=r;t++)l[n+t-e]=d[t],d[t]=0;u[e]=1,c=!0;break}let i=l[n],s=Math.hypot(i,t),f=i/s,m=t/s;for(let t=e;t<=r;t++){let r=l[n+t-e],i=d[t];l[n+t-e]=f*r+m*i,d[t]=f*i-m*r}d[e]=0,r>p&&(p=r)}if(!c){e.id!=null&&f.push(e.id);for(let e=Math.max(i,0);e<=Math.min(p,r-1);e++)d[e]=0}}}let p=0,m=new Uint8Array(r),h=new Float64Array(r);for(let e=0;e<r;e++){if(u[e])continue;p++,h.fill(0,0,e+1);for(let t=e-1;t>=0;t--){if(!u[t]||a[t]<e)continue;let n=o[t],r=l[n+e-t],i=Math.min(a[t],e-1);for(let e=t+1;e<=i;e++)u[e]&&(r-=l[n+e-t]*h[e]);h[t]=r/l[n]}let t=1;for(let n=0;n<e;n++)t+=h[n]*h[n];t=Math.sqrt(t),m[e]=1;for(let n=0;n<e;n++)Math.abs(h[n])>1e-5*t&&(m[n]=1)}return{rank:r-p,nullity:p,freeLocal:m,redundant:f}}function bf(e,t){t||={};let n={ok:!1,dof:0,status:`conflict`,conflicts:[],free:[],iterations:0,residual:NaN},r;try{r=wd(e)}catch{return n}try{return xf(e,r,t)}catch{return n}}function xf(e,t,n){let r=t.X,i=t.n,a=t.fixed,o=n.maxIter>0?n.maxIter:100,s=[],c=[],l=Array.isArray(e.constraints)?e.constraints:[];for(let e of l)if(e&&e.type===`fixed`&&Array.isArray(e.refs)){let n=e.refs.length===1?t.ref(e.refs[0]):null;n&&n.k===`p`&&(a[n.s]=a[n.s+1]=1)}let u=[],d=e=>{e.free=[...new Set(e.slots)].filter(e=>!a[e]),u.push(e)};for(let e of t.byId.values()){if(e.type!==`arc`)continue;let n=t.ref(e.id);n&&d({id:null,nr:1,slots:[n.c,n.c+1,n.a,n.a+1,n.b,n.b+1],fn:(e,t,r)=>{t[r]=ef(e,n.c,n.a)-ef(e,n.c,n.b)}})}for(let e of l){let n=e&&lf(t,e);n?n.nr>0&&d(n):e&&e.id!=null&&c.push(e.id)}let f=new Uint8Array(i);for(let e of t.byId.values())e.type===`circle`&&(f[t.slot.get(e.id)]=1);let p=pf(u,i),m=new Int32Array(i).fill(-1);p.forEach((e,t)=>{for(let n of e.vars)m[n]=t});let h=-1,g=null,_=n.drag;if(_&&_.id!=null&&Number.isFinite(_.x)&&Number.isFinite(_.y)){let e=t.ref(_.id);e&&e.k===`p`&&!a[e.s]&&(h=e.s)}let v=-1;if(h>=0){if(m[h]<0)r[h]=_.x,r[h+1]=_.y;else{v=m[h];let e=h,t=p[v].vars;g={id:null,nr:2,free:[e,e+1],slots:[e,e+1],tx:_.x,ty:_.y,fn:(t,n,r)=>{n[r]=yd*(t[e]-g.tx),n[r+1]=yd*(t[e+1]-g.ty)}},g.cols=Int32Array.from([t.indexOf(e),t.indexOf(e+1)]),g.jb=new Float64Array(4)}}let y=0;p.forEach((e,t)=>{if(t!==v){y+=_f(e.cons,e,r,o,f);return}let n=e.cons.concat([g]),i=e.vars.map(e=>r[e]),a=()=>e.cons.every(e=>!(uf(e,r)>_d)),s=r[h],c=r[h+1],l=_.x,u=_.y;for(let t of[1,8,0]){e.vars.forEach((e,t)=>{r[e]=i[t]});for(let i=1;i<=t;i++)g.tx=s+(l-s)*i/t,g.ty=c+(u-c)*i/t,y+=_f(n,e,r,i<t?30:o,f,1e-5);if(y+=_f(e.cons,e,r,o,f),a())break}});for(let e=0;e<i;e++)if(!Number.isFinite(r[e]))return{ok:!1,dof:0,status:`conflict`,conflicts:u.filter(e=>e.id!=null).map(e=>e.id).concat(c),free:[],iterations:y,residual:NaN};let b=0,x=[];for(let e of u){let t=uf(e,r);t>b&&(b=t),e.id!=null&&t>_d&&x.push([e.id,t])}let S,C=[],w=new Set,T=0,E=new Uint8Array(i);for(let e of p){let n=yf(e,r);if(T+=n.nullity,e.vars.forEach((e,r)=>{E[e]=1,n.freeLocal[r]&&w.add(t.idOf[e])}),!x.length)for(let e of n.redundant)C.push(e)}for(let e=0;e<i;e++)!a[e]&&!E[e]&&(T++,w.add(t.idOf[e]));if(!x.length)for(let e of u)e.id!=null&&!e.free.length&&C.push(e.id);if(x.length||c.length){S=`conflict`;let e=x.reduce((e,t)=>Math.max(e,t[1]),0);x.sort((e,t)=>t[1]-e[1]);for(let[t,n]of x)n>=.01*e&&s.push(t);for(let e of c)s.push(e)}else if(C.length){S=`over`;for(let e of C)s.push(e)}else S=T===0?`full`:`under`;for(let[e,n]of t.slot){let i=t.byId.get(e);i.type===`point`?t.fixed[n]||(i.x=r[n],i.y=r[n+1]):i.r=r[n]}let D=[...w].filter(e=>e!=null);return{ok:S!==`conflict`,dof:T,status:S,conflicts:[...new Set(s)],free:D,iterations:y,residual:b}}var Sf=e=>Math.tan(e)-e;function Cf({module:e=2,teeth:t=20,pressure:n=20,clearance:r=.25,addendum:i=1,backlash:a=0}){t=Math.max(6,Math.round(t));let o=n*Math.PI/180,s=e*t/2,c=s*Math.cos(o),l=s+i*e,u=Math.max(.2*e,s-(i+r)*e);return{z:t,alpha:o,rp:s,rb:c,ra:l,rf:u,m:e}}function wf(e,t=9){let{z:n,alpha:r,rp:i,rb:a,ra:o,rf:s}=Cf(e),c=(e.backlash||0)/(2*i),l=e=>{let t=Math.max(e,a+1e-9);return Math.PI/(2*n)+Sf(r)-Sf(Math.acos(Math.min(1,a/t)))-c},u=Math.max(a,s),d=[],f=(e,t)=>[e*Math.cos(t),e*Math.sin(t)];for(let e=0;e<n;e++){let r=2*Math.PI*e/n;s<a-1e-6&&d.push(f(s,r-l(a)));for(let e=0;e<=t;e++){let n=u+(o-u)*e/t;d.push(f(n,r-l(n)))}let i=l(o);for(let e=1;e<3;e++)d.push(f(o,r-i+2*i*e/3));for(let e=t;e>=0;e--){let n=u+(o-u)*e/t;d.push(f(n,r+l(n)))}s<a-1e-6&&d.push(f(s,r+l(a)));let c=r+l(u),p=r+2*Math.PI/n-l(u);if(p>c)for(let e=1;e<3;e++)d.push(f(s<a-1e-6?s:u,c+(p-c)*e/3))}return d}var Tf=Math.PI*2;function Ef(e){let t=new Map;for(let n of e.entities)t.set(n.id,n);return t}function ep(e,t){let n=e.get(t.c),r=e.get(t.a),i=e.get(t.b),a=Math.hypot(r.x-n.x,r.y-n.y),o=Math.atan2(r.y-n.y,r.x-n.x),s=Math.atan2(i.y-n.y,i.x-n.x);for(;s<=o+1e-9;)s+=Tf;return{cx:n.x,cy:n.y,r:a,a0:o,a1:s}}function tp(e,t,n=14){let r=e.length;if(r<2)return e.slice();let i=[],a=n=>t?e[(n%r+r)%r]:n<0?[2*e[0][0]-e[1][0],2*e[0][1]-e[1][1]]:n>=r?[2*e[r-1][0]-e[r-2][0],2*e[r-1][1]-e[r-2][1]]:e[n],o=t?r:r-1;for(let e=0;e<o;e++){let t=a(e-1),r=a(e),o=a(e+1),s=a(e+2),c=(e,t)=>(Math.hypot(e[0]-t[0],e[1]-t[1])||1e-6)**.5,l=0+c(t,r),u=l+c(r,o),d=u+c(o,s);for(let e=0;e<n;e++){let a=l+(u-l)*e/n,c=(e,t,n,r)=>[(r-a)/(r-n)*e[0]+(a-n)/(r-n)*t[0],(r-a)/(r-n)*e[1]+(a-n)/(r-n)*t[1]],f=c(t,r,0,l),p=c(r,o,l,u),m=c(o,s,u,d),h=c(f,p,0,u),g=c(p,m,l,d);i.push(c(h,g,l,u))}}return t||i.push(e[r-1].slice()),i}function np(e,t,n,r,i,a=6){let o=Math.max(2,Math.ceil((i-r)*180/Math.PI/a)),s=[];for(let a=0;a<=o;a++){let c=r+(i-r)*a/o;s.push([e+n*Math.cos(c),t+n*Math.sin(c)])}return s}function rp(e,{construction:t=!0}={}){let n=Ef(e),r=[];for(let i of e.entities){if(i.ref||i.construction&&!t)continue;let e=!!i.construction;if(i.type===`line`){let t=n.get(i.a),a=n.get(i.b);t&&a&&r.push({kind:`line`,x1:t.x,y1:t.y,x2:a.x,y2:a.y,construction:e,id:i.id})}else if(i.type===`circle`){let t=n.get(i.c);t&&r.push({kind:`circle`,cx:t.x,cy:t.y,r:i.r,construction:e,id:i.id})}else if(i.type===`arc`){if(n.get(i.c)&&n.get(i.a)&&n.get(i.b)){let t=ep(n,i);r.push({kind:`arc`,cx:t.cx,cy:t.cy,r:t.r,a0:t.a0,a1:t.a1,construction:e,id:i.id})}}else if(i.type===`spline`){let t=i.pts.map(e=>n.get(e)).filter(Boolean).map(e=>[e.x,e.y]);t.length>=2&&r.push({kind:`poly`,pts:tp(t,!!i.closed),closed:!!i.closed,construction:e,id:i.id})}else if(i.type===`gear`){let t=n.get(i.c);t&&i._poly&&r.push({kind:`poly`,pts:i._poly.map(e=>[e[0]+t.x,e[1]+t.y]),closed:!0,construction:e,id:i.id})}}return r}function ip(e,t=1e-4){let n=Ef(e),r=[],i=[],a=(()=>{let e=new Map,n=[];return(r,i)=>{let a=Math.round(r/t),o=Math.round(i/t);for(let s=-1;s<=1;s++)for(let c=-1;c<=1;c++){let l=e.get(`${a+s},${o+c}`);if(l!==void 0&&Math.hypot(n[l][0]-r,n[l][1]-i)<t*2)return l}return n.push([r,i]),e.set(`${a},${o}`,n.length-1),n.length-1}})();for(let t of e.entities)if(!(t.ref||t.construction)){if(t.type===`line`){let e=n.get(t.a),r=n.get(t.b);if(!e||!r)continue;i.push({id:t.id,pts:[[e.x,e.y],[r.x,r.y]]})}else if(t.type===`arc`){if(!n.get(t.c)||!n.get(t.a)||!n.get(t.b))continue;let e=ep(n,t);i.push({id:t.id,pts:np(e.cx,e.cy,e.r,e.a0,e.a1,5)})}else if(t.type===`spline`){let e=t.pts.map(e=>n.get(e)).filter(Boolean).map(e=>[e.x,e.y]);if(e.length<2)continue;let a=tp(e,!!t.closed);t.closed?r.push({pts:a,ids:[t.id]}):i.push({id:t.id,pts:a})}else if(t.type===`circle`){let e=n.get(t.c);if(!e||!(t.r>1e-9))continue;let i=Math.max(48,Math.min(240,Math.ceil(t.r*8))),a=[];for(let n=0;n<i;n++)a.push([e.x+t.r*Math.cos(Tf*n/i),e.y+t.r*Math.sin(Tf*n/i)]);r.push({pts:a,ids:[t.id]})}else if(t.type===`gear`){let e=n.get(t.c);if(!e||!t._poly)continue;r.push({pts:t._poly.map(t=>[t[0]+e.x,t[1]+e.y]),ids:[t.id]})}}let o=new Set,s=new Map;for(let e of i){e.ka=a(...e.pts[0]),e.kb=a(...e.pts[e.pts.length-1]);for(let[t,n]of[[e.ka,0],[e.kb,1]])s.has(t)||s.set(t,[]),s.get(t).push({it:e,end:n})}let c=new Set;for(let e of i){if(c.has(e))continue;c.add(e);let t=e.pts.slice(),n=[e.id],i=e.kb,a=e.ka,l=!1,u=0;for(;u++<1e4;){if(i===a){l=!0;break}let e=(s.get(i)||[]).filter(e=>!c.has(e.it));if(!e.length)break;let r=e[0];c.add(r.it),n.push(r.it.id);let o=r.end===0?r.it.pts:r.it.pts.slice().reverse();t=t.concat(o.slice(1)),i=r.end===0?r.it.kb:r.it.ka}if(l)t.pop(),t.length>=3&&r.push({pts:t,ids:n});else for(let e of n)o.add(e)}return{loops:r,open:[...o]}}function ap(e){let t=0;for(let n=0;n<e.length;n++){let r=e[(n+1)%e.length];t+=e[n][0]*r[1]-r[0]*e[n][1]}return t/2}function op(e,t,n){let r=!1;for(let i=0,a=n.length-1;i<n.length;a=i++){let o=n[i][0],s=n[i][1],c=n[a][0],l=n[a][1];s>t!=l>t&&e<(c-o)*(t-s)/(l-s)+o&&(r=!r)}return r}function sp(e){let{loops:t,open:n}=ip(e),r=t.map((e,t)=>({...e,i:t,area:Math.abs(ap(e.pts))})),i=Array(r.length).fill(-1);for(let e=0;e<r.length;e++){let t=-1;for(let n=0;n<r.length;n++){if(e===n||r[n].area<=r[e].area)continue;let i=r[e].pts,a=0,o=Math.max(1,Math.floor(i.length/5)),s=0;for(let e=0;e<i.length;e+=o)s++,op(i[e][0],i[e][1],r[n].pts)&&a++;a>=Math.ceil(s/2)&&(t<0||r[n].area<r[t].area)&&(t=n)}i[e]=t}let a=r.map((e,t)=>{let n=0,r=i[t];for(;r>=0;)n++,r=i[r];return n}),o=[];return r.forEach((e,t)=>{if(a[t]%2==0){let n=r.filter((e,n)=>i[n]===t&&a[n]%2==1);o.push({id:o.length,outer:e.pts,holes:n.map(e=>e.pts),area:e.area-n.reduce((e,t)=>e+t.area,0),ids:e.ids})}}),o.sort((e,t)=>t.area-e.area),o.forEach((e,t)=>e.id=t),{regions:o,open:n,loops:t}}function cp(e){let t=[],n=e.outer.map(e=>[e[0],e[1]]);ap(n)<0&&n.reverse(),t.push(n);for(let n of e.holes){let e=n.map(e=>[e[0],e[1]]);ap(e)>0&&e.reverse(),t.push(e)}return t}function lp(e,t,n,r,i,a){let o=i-n,s=a-r,c=o*o+s*s,l=c?((e-n)*o+(t-r)*s)/c:0;return l=Math.max(0,Math.min(1,l)),Math.hypot(e-(n+l*o),t-(r+l*s))}var up=Math.cos(35*Math.PI/180),dp=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],fp=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],pp=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],mp=e=>Math.hypot(e[0],e[1],e[2]),hp=e=>{let t=mp(e)||1;return[e[0]/t,e[1]/t,e[2]/t]};function gp(e,t){let n=t.length/3,r=t=>[e[t*3],e[t*3+1],e[t*3+2]],i=new Float32Array(n*3),a=new Float32Array(n);for(let e=0;e<n;e++){let n=r(t[e*3]),o=r(t[e*3+1]),s=r(t[e*3+2]),c=pp(dp(o,n),dp(s,n)),l=mp(c);a[e]=l/2,l>1e-20&&(i[e*3]=c[0]/l,i[e*3+1]=c[1]/l,i[e*3+2]=c[2]/l)}let o=new Map,s=e.length/3;for(let e=0;e<n;e++)for(let n=0;n<3;n++){let r=t[e*3+n],i=t[e*3+(n+1)%3],a=r<i?r*s+i:i*s+r,c=o.get(a);c||(c={a:Math.min(r,i),b:Math.max(r,i),tris:[]},o.set(a,c)),c.tris.push(e)}let c=Array.from({length:n},()=>[]);for(let e of o.values())e.tris.length===2&&(c[e.tris[0]].push(e.tris[1]),c[e.tris[1]].push(e.tris[0]));let l=e=>[i[e*3],i[e*3+1],i[e*3+2]],u=new Int32Array(n).fill(-1),d=[];for(let e=0;e<n;e++){if(u[e]>=0)continue;let n=d.length,i=l(e),o=[e];u[e]=n;let s=[];for(;o.length;){let e=o.pop();s.push(e);for(let t of c[e])u[t]>=0||fp(l(t),i)>.99996&&(u[t]=n,o.push(t))}let f=0,p=[0,0,0];for(let e of s){f+=a[e];for(let n=0;n<3;n++){let i=r(t[e*3+n]);p[0]+=i[0]*a[e]/3,p[1]+=i[1]*a[e]/3,p[2]+=i[2]*a[e]/3}}f>0&&(p[0]/=f,p[1]/=f,p[2]/=f),d.push({id:n,tris:s,normal:i,centroid:p,d:fp(i,p),area:f})}let f=[];for(let e of o.values())e.tris.length===2&&fp(l(e.tris[0]),l(e.tris[1]))<up&&f.push(e);let p=Array.from({length:s},()=>[]);for(let e=0;e<n;e++)for(let n=0;n<3;n++)p[t[e*3+n]].push(e);let m=new Float32Array(n*9),h=new Float32Array(n*9);for(let r=0;r<n;r++){let n=l(r);for(let i=0;i<3;i++){let o=t[r*3+i];m[r*9+i*3]=e[o*3],m[r*9+i*3+1]=e[o*3+1],m[r*9+i*3+2]=e[o*3+2];let s=0,c=0,u=0;for(let e of p[o]){let t=l(e);fp(t,n)>=up&&(s+=t[0]*a[e],c+=t[1]*a[e],u+=t[2]*a[e])}let d=Math.hypot(s,c,u)||1;h[r*9+i*3]=s/d,h[r*9+i*3+1]=c/d,h[r*9+i*3+2]=u/d}}let g=[],_=new Float32Array(f.length*6);return f.forEach((e,n)=>{let i=r(e.a),a=r(e.b);_.set([...i,...a],n*6);let o=hp(dp(a,i)),s=e.tris.map(n=>{let s=-1;for(let r=0;r<3;r++){let i=t[n*3+r];i!==e.a&&i!==e.b&&(s=i)}let c=dp(r(s),[(i[0]+a[0])/2,(i[1]+a[1])/2,(i[2]+a[2])/2]),u=fp(c,o);return c=hp([c[0]-o[0]*u,c[1]-o[1]*u,c[2]-o[2]*u]),{n:l(n),inn:c,tri:n}});g.push({i:n,a:e.a,b:e.b,pa:i,pb:a,t:o,f:s})}),{nTri:n,triNormals:i,triFace:u,faces:d,flatPositions:m,smoothNormals:h,edgeLines:_,sedges:g,chains:_p(g,r)}}function _p(e,t){let n=new Map;for(let t of e)for(let e of[t.a,t.b])n.has(e)||n.set(e,[]),n.get(e).push(t);let r=new Set,i=[],a=(e,t)=>e.a===t?e.b:e.a,o=(e,t)=>e.a===t?e.t:[-e.t[0],-e.t[1],-e.t[2]],s=(e,t)=>{let i=n.get(t);if(i.length!==2)return null;let a=i[0]===e?i[1]:i[0];return r.has(a)&&a!==null?a:-fp(o(e,t),o(a,t))<Math.cos(45*Math.PI/180)?null:a};for(let n of e){if(r.has(n))continue;r.add(n);let e=[{e:n,from:n.a,to:n.b}],o=n,c=n.b,l=!1;for(;;){let t=s(o,c);if(!t)break;if(t===n){l=!0;break}if(r.has(t))break;r.add(t),e.push({e:t,from:c,to:a(t,c)}),c=a(t,c),o=t}let u=[];if(!l)for(o=n,c=n.a;;){let e=s(o,c);if(!e||r.has(e))break;r.add(e),u.push({e,from:a(e,c),to:c}),c=a(e,c),o=e}let d=u.reverse().concat(e),f=[d[0].from,...d.map(e=>e.to)];l&&f.pop();let p=f.map(e=>t(e)),m=d.map(e=>{let n=hp(dp(t(e.to),t(e.from))),[r,i]=e.e.f,a=hp([r.n[0]+i.n[0],r.n[1]+i.n[1],r.n[2]+i.n[2]]),o=pp(n,a),s=r,c=i;return fp(r.inn,o)<fp(i.inn,o)&&(s=i,c=r),{t:n,n1:s.n,n2:c.n,in1:s.inn,in2:c.inn,w:a}}),h=0,g=[0],_=l?p.length:p.length-1;for(let e=0;e<_;e++)h+=mp(dp(p[(e+1)%p.length],p[e])),g.push(h);let v=e=>{let t=h*e;for(let e=0;e<_;e++)if(g[e+1]>=t){let n=(t-g[e])/(g[e+1]-g[e]||1),r=p[e],i=p[(e+1)%p.length];return[r[0]+(i[0]-r[0])*n,r[1]+(i[1]-r[1])*n,r[2]+(i[2]-r[2])*n]}return p[p.length-1]},y=m[0],b=fp(y.n2,y.in1)<0,x=v(.5),S=v(.25),C=v(.75);if(l){let e=[0,0,0];for(let t of p)e[0]+=t[0]/p.length,e[1]+=t[1]/p.length,e[2]+=t[2]/p.length;x=e,S=e,C=e}i.push({id:i.length,pts:p,closed:l,segInfo:m,len:h,p:x,q:S,q2:C,convex:b,straight:d.length===1})}return i}function vp(e,t,n=2){let r=null,i=1/0;for(let n of e){let e=mp(dp(n.p,t.p))+Math.min(mp(dp(n.q,t.q)),mp(dp(n.q2,t.q)))+(n.closed?Math.abs(n.len-(t.len||n.len)):0);e<i&&(i=e,r=n)}let a=n+.08*(t.len||0);return r&&i<a*2?r:null}var yp=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],bp=(e,t)=>[e[0]+t[0],e[1]+t[1],e[2]+t[2]],xp=(e,t)=>[e[0]*t,e[1]*t,e[2]*t],Sp=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],Cp=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],wp=e=>{let t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]};function Tp(e,t){let n=wp(bp(e.t,t.t)),r=wp(bp(e.n1,t.n1)),i=wp(bp(e.n2,t.n2)),a=e=>wp(yp(e,xp(n,Sp(e,n))));return{t:n,n1:r,n2:i,in1:a(bp(e.in1,t.in1)),in2:a(bp(e.in2,t.in2))}}function Ep(e,t,n,r,i,a){let o=Math.max(-1,Math.min(1,Sp(t.in1,t.in2))),s=Math.acos(o);if(s<.05||s>Math.PI-.05)return null;let c=s/2,l=r===`chamfer`?n:n/Math.tan(c),u=wp(bp(t.n1,t.n2)),d=+Math.max(l,n)+.05,f=i?bp(e,xp(u,d)):yp(e,xp(u,d)),p=bp(e,xp(t.in1,l)),m=bp(e,xp(t.in2,l)),h=[];if(r===`chamfer`)h.push(p,m);else{let r=bp(e,xp(wp(bp(t.in1,t.in2)),n/Math.sin(c))),i=xp(yp(p,r),1/n),a=xp(yp(m,r),1/n),o=Math.acos(Math.max(-1,Math.min(1,Sp(i,a)))),s=Math.max(3,Math.ceil(o*180/Math.PI/11));for(let e=0;e<=s;e++){let t=e/s,c=Math.sin((1-t)*o)/Math.sin(o),l=Math.sin(t*o)/Math.sin(o),u=bp(xp(i,c),xp(a,l));h.push(bp(r,xp(u,n)))}}return h.push(f),h}function em(e,t,n){let r=e.pts.length,i=e.segInfo.length,a=[],o=[];for(let t=0;t<r;t++){let n;n=e.closed?Tp(e.segInfo[(t-1+i)%i],e.segInfo[t%i]):t===0?Tp(e.segInfo[0],e.segInfo[0]):t===r-1?Tp(e.segInfo[i-1],e.segInfo[i-1]):Tp(e.segInfo[t-1],e.segInfo[t]),o.push(n)}let s=e.convex,c=Math.max(.05,t*.25);for(let i=0;i<r;i++){let l=e.pts[i];!e.closed&&i===0&&(l=yp(l,xp(o[i].t,c))),!e.closed&&i===r-1&&(l=bp(l,xp(o[i].t,c)));let u=Ep(l,o[i],t,n,s,6);if(!u)return null;a.push(u)}let l=a[0].length;if(a.some(e=>e.length!==l))return null;let u=a.length,d=new Float32Array(u*l*3);a.forEach((e,t)=>e.forEach((e,n)=>d.set(e,(t*l+n)*3)));let f=[],p=(e,t)=>e*l+(t%l+l)%l,m=e.closed?u:u-1;for(let e=0;e<m;e++){let t=(e+1)%u;for(let n=0;n<l;n++)f.push(p(e,n),p(e,n+1),p(t,n+1)),f.push(p(e,n),p(t,n+1),p(t,n))}if(!e.closed){let e=l-1;for(let t=0;t<l-2;t++)f.push(p(0,e),p(0,t+1),p(0,t)),f.push(p(u-1,e),p(u-1,t),p(u-1,t+1))}let h=0,g=e=>[d[e*3],d[e*3+1],d[e*3+2]];for(let e=0;e<f.length;e+=3)h+=Sp(g(f[e]),Cp(g(f[e+1]),g(f[e+2])))/6;if(h<0)for(let e=0;e<f.length;e+=3){let t=f[e+1];f[e+1]=f[e+2],f[e+2]=t}return{verts:d,tris:new Uint32Array(f),add:!s}}var tm=[`#8fb4d9`,`#e0a96d`,`#8cc9a2`,`#c79ad9`,`#d9847f`,`#d9d27f`],nm={id:()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],translate:(e,t,n)=>[1,0,0,0,0,1,0,0,0,0,1,0,e,t,n,1],mul(e,t){let n=Array(16).fill(0);for(let r=0;r<4;r++)for(let i=0;i<4;i++){let a=0;for(let n=0;n<4;n++)a+=e[n*4+i]*t[r*4+n];n[r*4+i]=a}return n},rotAxis(e,t){let n=Math.hypot(...e)||1,[r,i,a]=e.map(e=>e/n),o=t*Math.PI/180,s=Math.cos(o),c=Math.sin(o),l=1-s;return[l*r*r+s,l*r*i+c*a,l*r*a-c*i,0,l*r*i-c*a,l*i*i+s,l*i*a+c*r,0,l*r*a+c*i,l*i*a-c*r,l*a*a+s,0,0,0,0,1]},frame:e=>[e.x[0],e.x[1],e.x[2],0,e.y[0],e.y[1],e.y[2],0,e.n[0],e.n[1],e.n[2],0,e.o[0],e.o[1],e.o[2],1]};function rm(e,t=0){let n;return n=e===`XZ`?{x:[1,0,0],y:[0,0,1],n:[0,-1,0]}:e===`YZ`?{x:[0,1,0],y:[0,0,1],n:[1,0,0]}:{x:[1,0,0],y:[0,1,0],n:[0,0,1]},n.o=[n.n[0]*t,n.n[1]*t,n.n[2]*t],n}function im(e,t){let n=e,r=Math.hypot(...n),i=n.map(e=>e/r),a=[0,0,1],o;if(Math.abs(i[2])>.999)o=[1,0,0];else{o=[a[1]*i[2]-a[2]*i[1],a[2]*i[0]-a[0]*i[2],a[0]*i[1]-a[1]*i[0]];let e=Math.hypot(...o);o=o.map(t=>t/e)}let s=[i[1]*o[2]-i[2]*o[1],i[2]*o[0]-i[0]*o[2],i[0]*o[1]-i[1]*o[0]],c=i[0]*t[0]+i[1]*t[1]+i[2]*t[2];return{o:[i[0]*c,i[1]*c,i[2]*c],x:o,y:s,n:i}}function am(e){let t=new Set(e.entities.map(e=>e.id)),n=n=>{t.has(n.id)||e.entities.unshift(n)};return n({id:`AY`,type:`line`,a:`AYa`,b:`AYb`,ref:!0}),n({id:`AX`,type:`line`,a:`AXa`,b:`AXb`,ref:!0}),n({id:`AYb`,type:`point`,x:0,y:1e4,fixed:!0,ref:!0}),n({id:`AYa`,type:`point`,x:0,y:-1e4,fixed:!0,ref:!0}),n({id:`AXb`,type:`point`,x:1e4,y:0,fixed:!0,ref:!0}),n({id:`AXa`,type:`point`,x:-1e4,y:0,fixed:!0,ref:!0}),n({id:`O`,type:`point`,x:0,y:0,fixed:!0,ref:!0}),e}var om=new Set([`distance`,`hdist`,`vdist`,`radius`,`diameter`,`angle`]),sm=e=>om.has(e.type),cm=new WeakMap;function lm(e){let t=e.getMesh(),n=t.numProp,r;if(n===3)r=new Float32Array(t.vertProperties);else{let e=t.vertProperties.length/n;r=new Float32Array(e*3);for(let i=0;i<e;i++)for(let e=0;e<3;e++)r[i*3+e]=t.vertProperties[i*n+e]}let i=new Uint32Array(t.triVerts);return{positions:r,indices:i}}function um(e){let t=cm.get(e);if(!t){let n=lm(e);t={...n,an:gp(n.positions,n.indices)},cm.set(e,t)}return t}function dm(e,t,n=[],r){am(e);let i=(e,r)=>{try{return hd(e,t)}catch(t){return n.push(`${t.message} in "${e}"`),r}};for(let t of e.constraints)sm(t)&&t.expr!==void 0&&t.expr!==``&&(t.value=i(t.expr,t.value??0));for(let t of e.entities)if(t.type===`gear`){let e=(e,n)=>i(t[e]??String(n),n);try{t._poly=wf({module:e(`module`,2),teeth:e(`teeth`,20),pressure:e(`pressure`,20),clearance:e(`clearance`,.25),backlash:e(`backlash`,0)})}catch(e){n.push(`Gear: `+e.message),t._poly=null}}return bf(e,r)}function fm(e,t={}){let{Manifold:n,CrossSection:r,Mesh:i}=function(){if(!ld)throw Error(`Solid kernel is not loaded yet`);return ld}(),a=performance.now(),{scope:o,errors:s}=gd(e.params),c={bodies:[],tools:{},sk:{},status:{},all:[],scope:o,paramErrors:s},l=e=>(c.all.push(e),e),u=t.rollback??e.features.length,d=(e,t,n)=>{try{return hd(e,o)}catch(r){return n.msgs.push(`${r.message} in "${e}"`),t}},f=()=>{let e=[1e9,1e9,1e9],t=[-1e9,-1e9,-1e9];for(let n of c.bodies){let r=n.m.boundingBox();for(let n=0;n<3;n++)e[n]=Math.min(e[n],r.min[n]),t[n]=Math.max(t[n],r.max[n])}return c.bodies.length||(e=[-50,-50,-50],t=[50,50,50]),{min:e,max:t,diag:Math.hypot(t[0]-e[0],t[1]-e[1],t[2]-e[2])}},p=(e,t)=>{let n=e.boundingBox(),r=t.boundingBox();for(let e=0;e<3;e++)if(n.max[e]<r.min[e]-1e-6||r.max[e]<n.min[e]-1e-6)return!1;let i=l(e.add(t)),a=e=>{let t=e.decompose(),n=t.length;return t.forEach(e=>e.delete()),n};return a(i)<a(e)+a(t)||i.volume()<e.volume()+t.volume()-1e-6};function m(e,t,n,r,i){let a=c.bodies;if(e===`new`||a.length===0){if((e===`cut`||e===`intersect`)&&a.length===0)throw Error(`Nothing to `+e+` — create a body first`);a.push({id:r,name:i,m:l(t)});return}let o=n&&n!==`all`&&n!==`auto`?a.filter(e=>e.id===n):a;if(e===`join`){if(n&&n!==`all`&&n!==`auto`){if(!o.length)throw Error(`Target body not found`);o[0].m=l(o[0].m.add(t));return}if(a.length===1){a[0].m=l(a[0].m.add(t));return}let e=a.filter(e=>p(e.m,t));if(!e.length){a.push({id:r,name:i,m:l(t)});return}let s=t;for(let t of e)s=l(s.add(t.m));e[0].m=s;for(let t of e.slice(1))a.splice(a.indexOf(t),1)}else{if(!o.length)throw Error(`Target body not found`);for(let n of o){let r=n.m.boundingBox(),i=t.boundingBox(),a=!1;for(let e=0;e<3;e++)(r.max[e]<i.min[e]-1e-6||i.max[e]<r.min[e]-1e-6)&&(a=!0);e===`cut`?a||(n.m=l(n.m.subtract(t))):e===`intersect`&&(n.m=l(n.m.intersect(t)))}c.bodies=a.filter(e=>!e.m.isEmpty())}}function h(e,t){let n=d(t.plane?.offset??`0`,0,e);if(t.plane?.kind===`face`){let e=t.plane.frame,r={o:e.o.slice(),x:e.x.slice(),y:e.y.slice(),n:e.n.slice()},i=t.plane.attach;if(i&&c.bodies.length){let e=null,n=1/0;for(let t of c.bodies){let r=um(t.m).an;for(let t of r.faces){if(t.normal[0]*i.n[0]+t.normal[1]*i.n[1]+t.normal[2]*i.n[2]<.999)continue;let r=Math.abs(i.n[0]*(t.centroid[0]-i.c[0])+i.n[1]*(t.centroid[1]-i.c[1])+i.n[2]*(t.centroid[2]-i.c[2]))+.02*Math.hypot(t.centroid[0]-i.c[0],t.centroid[1]-i.c[1],t.centroid[2]-i.c[2])-1e-6*t.area;r<n&&(n=r,e=t)}}if(e&&n<500){let n=i.n[0]*(e.centroid[0]-r.o[0])+i.n[1]*(e.centroid[1]-r.o[1])+i.n[2]*(e.centroid[2]-r.o[2]);if(Math.abs(n)>1e-9){for(let e=0;e<3;e++)r.o[e]+=r.n[e]*n;t.plane.frame={o:r.o.slice(),x:r.x,y:r.y,n:r.n}}i.c=e.centroid.slice()}}for(let e=0;e<3;e++)r.o[e]+=r.n[e]*n;return r}return rm(t.plane?.name||`XY`,n)}function g(e){let t=h(e,e),n=dm(e,o,e.msgs),r=sp(e);c.sk[e.id]={frame:t,regions:r.regions,open:r.open,solve:n,feature:e},n.ok||e.msgs.push(n.status===`conflict`?`Sketch constraints conflict`:`Sketch not solved`),r.open.length&&!r.regions.length&&e.msgs.push(`Sketch has no closed profile (open curves)`)}function _(e,t){let n=t.regions;if(e.regions!==`all`&&Array.isArray(e.regions)&&(n=n.filter(t=>e.regions.includes(t.id))),!n.length)throw Error(`No closed profile in sketch "`+(t.feature.name||``)+`"`);return n}let v=(e,t)=>{let n=[];for(let r of e){let e=t?{outer:r.outer.map(t),holes:r.holes.map(e=>e.map(t))}:r;n.push(...cp(e))}return l(new r(n))};function y(e){let t=c.sk[e.sketch];if(!t)throw Error(`Sketch not found`);let n=_(e,t),r=v(n),i=d(e.dist,10,e),a=d(e.dist2??`0`,0,e),o=e.mode||`one`,s,u;if(o===`through`&&(i=f().diag*2+200),!(Math.abs(i)>1e-9)&&o!==`two`)throw Error(`Extrude distance is zero`);if(o===`sym`?(s=-i/2,u=i/2):o===`two`?(s=-a,u=i):o===`through`&&e.op===`cut`&&e.both?(s=-i,u=i):(s=0,u=i),e.reverse){let e=-u,t=-s;s=e,u=t}if(s>u){let e=s;s=u,u=e}let p=u-s,h=d(e.taper??`0`,0,e),g;if(Math.abs(h)>1e-6){let e=r.bounds(),t=(e.min[0]+e.max[0])/2,n=(e.min[1]+e.max[1])/2,i=Math.min(e.max[0]-e.min[0],e.max[1]-e.min[1]),a=Math.max(.02,1-2*p*Math.tan(h*Math.PI/180)/i),o=l(r.translate(-t,-n));g=l(o.extrude(p,0,0,a)),g=l(g.translate(t,n,0))}else g=l(r.extrude(p));g=l(g.translate(0,0,s));let y=l(g.transform(nm.frame(t.frame)));c.tools[e.id]={tool:y,op:e.op||`new`,target:e.target,name:e.name},m(e.op||`new`,y,e.target,e.id,e.name)}function b(e){let t=c.sk[e.sketch];if(!t)throw Error(`Sketch not found`);let n=_(e,t),r=Ef(t.feature),i=r.get(e.axis||`AY`);if(!i||i.type!==`line`)throw Error(`Pick a line in the sketch as the revolve axis`);let a=r.get(i.a),o=r.get(i.b),s=o.x-a.x,u=o.y-a.y,f=Math.hypot(s,u);if(f<1e-9)throw Error(`Axis has zero length`);s/=f,u/=f;let p=u,h=-s,g=0,y=0;for(let e of n)for(let t of e.outer)g+=(t[0]-a.x)*p+(t[1]-a.y)*h,y++;g<0&&(p=-p,h=-h);let b=v(n,e=>[(e[0]-a.x)*p+(e[1]-a.y)*h,(e[0]-a.x)*s+(e[1]-a.y)*u]),x=d(e.angle??`360`,360,e);x=Math.max(1,Math.min(360,Math.abs(x))),Math.max(12,Math.ceil(x/360*120));let S=l(b.revolve(120,x));e.reverse&&x<360&&(S=l(S.rotate([0,0,-x])));let C=t.frame,w=[p*C.x[0]+h*C.y[0],p*C.x[1]+h*C.y[1],p*C.x[2]+h*C.y[2]],T=[s*C.x[0]+u*C.y[0],s*C.x[1]+u*C.y[1],s*C.x[2]+u*C.y[2]],E=[T[1]*w[2]-T[2]*w[1],T[2]*w[0]-T[0]*w[2],T[0]*w[1]-T[1]*w[0]],D=[0,1,2].map(e=>C.o[e]+a.x*C.x[e]+a.y*C.y[e]),O=[...w,0,...E,0,...T,0,...D,1],k=l(S.transform(O));c.tools[e.id]={tool:k,op:e.op||`new`,target:e.target,name:e.name},m(e.op||`new`,k,e.target,e.id,e.name)}function x(e){return Array.isArray(e)?e.map(e=>hd(e,o)):e===`X`?[1,0,0]:e===`Y`?[0,1,0]:e===`-X`?[-1,0,0]:e===`-Y`?[0,-1,0]:e===`-Z`?[0,0,-1]:[0,0,1]}function S(e){let t=c.tools[e.source];if(!t)throw Error(`Pattern source must be an extrude/revolve feature (that is not suppressed)`);let n=Math.max(1,Math.round(d(e.count??`2`,2,e)));if(n>400)throw Error(`Too many instances`);let r=[];if(e.kind===`circular`){let t=x(e.dir||`Z`),i=[d(e.cx??`0`,0,e),d(e.cy??`0`,0,e),d(e.cz??`0`,0,e)],a=d(e.angle??`360`,360,e),o=Math.abs(a-360)<1e-9?a/n:n>1?a/(n-1):0;for(let e=1;e<n;e++){let n=nm.rotAxis(t,o*e),a=nm.mul(nm.translate(i[0],i[1],i[2]),nm.mul(n,nm.translate(-i[0],-i[1],-i[2])));r.push(a)}}else{let t=x(e.dir||`X`),i=Math.hypot(...t)||1,a=d(e.spacing??`10`,10,e),o=Math.max(1,Math.round(d(e.count2??`1`,1,e))),s=d(e.spacing2??`10`,10,e),c=x(e.dir2||`Y`),l=Math.hypot(...c)||1;for(let e=0;e<o;e++)for(let o=0;o<n;o++)(o||e)&&r.push(nm.translate(t[0]/i*a*o+c[0]/l*s*e,t[1]/i*a*o+c[1]/l*s*e,t[2]/i*a*o+c[2]/l*s*e))}let i=t.op===`new`?`join`:t.op;t.op===`new`&&c.bodies.length,r.forEach((n,r)=>{let a=l(t.tool.transform(n));m(t.op===`new`?`new`:i,a,t.target,`${e.id}_${r+1}`,`${e.name} ${r+2}`)})}function C(e,t,n){let r=t===`XY`?[0,0,1]:t===`XZ`?[0,1,0]:[1,0,0],i=[r[0]*n,r[1]*n,r[2]*n],a=l(e.translate(-i[0],-i[1],-i[2]));return a=l(a.mirror(r)),l(a.translate(i[0],i[1],i[2]))}function w(e){let t=d(e.offset??`0`,0,e);if(e.source&&e.source!==`body`){let n=c.tools[e.source];if(!n)throw Error(`Mirror source must be an extrude/revolve feature`);let r=C(n.tool,e.plane||`YZ`,t);m(n.op===`new`?`new`:n.op,r,n.target,e.id,e.name)}else{let n=e.target&&e.target!==`all`?c.bodies.filter(t=>t.id===e.target):c.bodies.slice();if(!n.length)throw Error(`No body to mirror`);for(let r of n){let n=C(r.m,e.plane||`YZ`,t);r.m=l(r.m.add(n))}}}function T(e){let t=e.target&&e.target!==`all`?c.bodies.filter(t=>t.id===e.target):c.bodies;if(!t.length)throw Error(`Body to move not found`);let n=t=>d(e[t]??`0`,0,e),r=[n(`tx`),n(`ty`),n(`tz`)],i=[n(`rx`),n(`ry`),n(`rz`)];for(let e of t){let t=e.m.boundingBox(),n=[0,1,2].map(e=>(t.min[e]+t.max[e])/2),a=nm.id();a=nm.mul(nm.rotAxis([1,0,0],i[0]),a),a=nm.mul(nm.rotAxis([0,1,0],i[1]),a),a=nm.mul(nm.rotAxis([0,0,1],i[2]),a);let o=nm.mul(nm.translate(r[0]+n[0],r[1]+n[1],r[2]+n[2]),nm.mul(a,nm.translate(-n[0],-n[1],-n[2])));e.m=l(e.m.transform(o))}}function E(e){let t=d(e.size??`1`,1,e);if(!(t>0))throw Error(`Size must be positive`);let r=e.mode===`chamfer`?`chamfer`:`fillet`,a=e.target&&e.target!==`all`?c.bodies.filter(t=>t.id===e.target):c.bodies;if(!a.length)throw Error(`Target body not found`);if(!e.edges?.length)throw Error(`Select one or more edges`);let o=0,s=[];for(let c of a){let a=um(c.m).an,u=[],d=[];for(let c of e.edges){let f=vp(a.chains,c);if(!f){s.push(c);continue}let p=em(f,t,r);if(!p){e.msgs.push(`Edge too short or degenerate for this size`);continue}let m=new i({numProp:3,vertProperties:p.verts,triVerts:p.tris}),h;try{h=l(new n(m))}catch(t){e.msgs.push(`Cutter invalid: `+t.message);continue}(p.add?d:u).push(h),o++}let f=c.m;u.length&&(f=l(f.subtract(u.length>1?l(n.union(u)):u[0]))),d.length&&(f=l(f.add(d.length>1?l(n.union(d)):d[0]))),c.m=f}if(!o)throw Error(`Selected edges were not found — re-select them`);s.length&&e.msgs.push(`${s.length} edge(s) no longer exist`)}let D=Math.min(u,e.features.length);e.features.forEach((e,t)=>{e.msgs=[];let n={state:`ok`,msg:``};if(c.status[e.id]=n,t>=D)n.state=`rolled`;else if(e.suppressed)n.state=`suppressed`;else{try{switch(e.type){case`sketch`:g(e);break;case`extrude`:y(e);break;case`revolve`:b(e);break;case`fillet`:E(e);break;case`pattern`:S(e);break;case`mirror`:w(e);break;case`move`:T(e);break;default:throw Error(`Unknown feature type `+e.type)}e.msgs.length&&(n.state=`warn`,n.msg=e.msgs.join(`; `))}catch(e){n.state=`error`,n.msg=e&&e.message||String(e),e&&e.code&&(n.msg+=` (${e.code})`)}delete e.msgs}});let O=new Set(c.bodies.map(e=>e.m));for(let e of c.all)if(!O.has(e))try{e.delete()}catch{}return c.bodies.forEach((e,t)=>{e.color=tm[t%tm.length]}),c.all=[],c.tools={},c.ms=performance.now()-a,c}function pm(e){if(e){for(let t of e.bodies)try{t.m.delete()}catch{}e.bodies=[]}}function mm(e){let t=0,n=0,r=[1e9,1e9,1e9],i=[-1e9,-1e9,-1e9];for(let a of e.bodies){t+=a.m.volume(),n+=a.m.surfaceArea();let e=a.m.boundingBox();for(let t=0;t<3;t++)r[t]=Math.min(r[t],e.min[t]),i[t]=Math.max(i[t],e.max[t])}return e.bodies.length?{vol:t,area:n,min:r,max:i}:{vol:0,area:0,min:[0,0,0],max:[0,0,0]}}var hm=0;function gm(e=`e`){return hm++,e+Date.now().toString(36).slice(-4)+(hm+Math.floor(Math.random()*1296)).toString(36)}var _m=class{constructor(e,t,n={kind:`std`,name:`XY`,offset:`0`}){this.f={id:e,type:`sketch`,name:t,plane:n,entities:[],constraints:[]},am(this.f),this.n=0}nid(e){return`${e}${++this.n}`}P(e,t,n=!1){let r=this.nid(`p`);return this.f.entities.push({id:r,type:`point`,x:e,y:t,...n?{fixed:!0}:{}}),r}L(e,t,n=!1){let r=this.nid(`l`);return this.f.entities.push({id:r,type:`line`,a:e,b:t,...n?{construction:!0}:{}}),r}C(e,t,n=!1){let r=this.nid(`c`);return this.f.entities.push({id:r,type:`circle`,c:e,r:t,...n?{construction:!0}:{}}),r}A(e,t,n,r=!1){let i=this.nid(`a`);return this.f.entities.push({id:i,type:`arc`,c:e,a:t,b:n,...r?{construction:!0}:{}}),i}S(e,t=!1){let n=this.nid(`s`);return this.f.entities.push({id:n,type:`spline`,pts:e,closed:t}),n}G(e,t){let n=this.nid(`g`);return this.f.entities.push({id:n,type:`gear`,c:e,...t}),n}con(e,t,n={}){let r=this.nid(`k`);return this.f.constraints.push({id:r,type:e,refs:t,...n}),r}dim(e,t,n,r={}){let i=this.nid(`d`);return this.f.constraints.push({id:i,type:e,refs:t,expr:String(n),...r}),i}poly(e,t=!0){let n=e.map(([e,t])=>this.P(e,t)),r=[],i=t?n.length:n.length-1;for(let e=0;e<i;e++)r.push(this.L(n[e],n[(e+1)%n.length]));return{p:n,l:r}}rect(e,t,n,r){let i=this.poly([[e,t],[n,t],[n,r],[e,r]],!0);return this.con(`horizontal`,[i.l[0]]),this.con(`horizontal`,[i.l[2]]),this.con(`vertical`,[i.l[1]]),this.con(`vertical`,[i.l[3]]),i}roundRect(e,t,n,r,i,a={}){let o=e-n/2,s=e+n/2,c=t-r/2,l=t+r/2,u=this.P(o+i,c),d=this.P(s-i,c),f=this.P(s,c+i),p=this.P(s,l-i),m=this.P(s-i,l),h=this.P(o+i,l),g=this.P(o,l-i),_=this.P(o,c+i),v=this.P(s-i,c+i),y=this.P(s-i,l-i),b=this.P(o+i,l-i),x=this.P(o+i,c+i),S=this.L(u,d),C=this.L(f,p),w=this.L(m,h),T=this.L(g,_),E=this.A(v,d,f),D=this.A(y,p,m),O=this.A(b,h,g),k=this.A(x,_,u);return this.con(`horizontal`,[S]),this.con(`horizontal`,[w]),this.con(`vertical`,[C]),this.con(`vertical`,[T]),this.con(`tangent`,[S,E]),this.con(`tangent`,[C,E]),this.con(`tangent`,[C,D]),this.con(`tangent`,[w,D]),this.con(`tangent`,[w,O]),this.con(`tangent`,[T,O]),this.con(`tangent`,[T,k]),this.con(`tangent`,[S,k]),this.con(`equal`,[E,D]),this.con(`equal`,[D,O]),this.con(`equal`,[O,k]),a.r!==void 0&&this.dim(`radius`,[E],a.r),a.w!==void 0&&this.dim(`distance`,[S],a.w),a.h!==void 0&&this.dim(`distance`,[T],a.h),a.center&&a.w!==void 0&&a.h!==void 0&&(this.dim(`hdist`,[`O`,u],`-(${a.w})/2`),this.dim(`vdist`,[`O`,_],`-(${a.h})/2`)),{lines:[S,C,w,T],arcs:[E,D,O,k],pts:{b1:u,b2:d,r1:f,r2:p,t1:m,t2:h,l1:g,l2:_}}}slot(e,t,n,r,i){let a=n-e,o=r-t,s=Math.hypot(a,o),c=-o/s*i,l=a/s*i,u=this.P(e,t),d=this.P(n,r),f=this.P(e+c,t+l),p=this.P(e-c,t-l),m=this.P(n-c,r-l),h=this.P(n+c,r+l),g=this.L(p,m),_=this.L(h,f),v=this.A(d,m,h),y=this.A(u,f,p);return this.con(`tangent`,[g,v]),this.con(`tangent`,[g,y]),this.con(`tangent`,[_,v]),this.con(`tangent`,[_,y]),this.con(`equal`,[y,v]),{c1:u,c2:d,lines:[g,_],arcs:[y,v]}}build(){return this.f}},vm={extrude:(e,t,n,r={})=>({id:e,type:`extrude`,name:t,sketch:n,regions:`all`,dist:`10`,dist2:`0`,mode:`one`,reverse:!1,taper:`0`,op:`new`,target:`all`,...r}),revolve:(e,t,n,r={})=>({id:e,type:`revolve`,name:t,sketch:n,regions:`all`,axis:`AY`,angle:`360`,reverse:!1,op:`new`,target:`all`,...r}),fillet:(e,t,n={})=>({id:e,type:`fillet`,name:t,target:`all`,mode:`fillet`,size:`1`,edges:[],...n}),pattern:(e,t,n,r={})=>({id:e,type:`pattern`,name:t,kind:`linear`,source:n,dir:`X`,count:`2`,spacing:`10`,count2:`1`,spacing2:`10`,dir2:`Y`,cx:`0`,cy:`0`,cz:`0`,angle:`360`,...r}),mirror:(e,t,n,r={})=>({id:e,type:`mirror`,name:t,source:n,plane:`YZ`,offset:`0`,target:`all`,...r}),move:(e,t,n={})=>({id:e,type:`move`,name:t,target:`all`,tx:`0`,ty:`0`,tz:`0`,rx:`0`,ry:`0`,rz:`0`,...n})};function ym(e=`Untitled`){return{app:`penguin-cad`,version:1,name:e,params:[],features:[]}}var bm=[{id:`bracket`,title:`Mounting bracket`,blurb:`L-bracket with gussets, slot, patterned holes, fillets and chamfers.`,make:function(){let e=ym(`Mounting bracket`);e.params=[{name:`width`,expr:`80`,note:`plate width (X)`},{name:`depth`,expr:`50`,note:`base depth (Y)`},{name:`thick`,expr:`6`,note:`plate thickness`},{name:`height`,expr:`45`,note:`wall height (Z)`},{name:`hole_d`,expr:`6.5`,note:`mounting hole diameter`},{name:`inset`,expr:`11`,note:`hole distance from edges`},{name:`rib_t`,expr:`5`,note:`gusset thickness`},{name:`rib_x`,expr:`20`,note:`gusset position`},{name:`corner`,expr:`6`,note:`corner fillet radius`}];let t=e.features,n=new _m(`sk_base`,`Base sketch`,{kind:`std`,name:`XY`,offset:`0`}),r=n.rect(0,0,80,50);n.con(`coincident`,[r.p[0],`O`]),n.dim(`distance`,[r.l[0]],`width`),n.dim(`distance`,[r.l[3]],`depth`),t.push(n.build()),t.push(vm.extrude(`ex_base`,`Base plate`,`sk_base`,{dist:`thick`,op:`new`})),n=new _m(`sk_wall`,`Wall sketch`,{kind:`std`,name:`XZ`,offset:`0`}),r=n.rect(0,0,80,45),n.con(`coincident`,[r.p[0],`O`]),n.dim(`distance`,[r.l[0]],`width`),n.dim(`distance`,[r.l[3]],`height`),t.push(n.build()),t.push(vm.extrude(`ex_wall`,`Back wall`,`sk_wall`,{dist:`thick`,reverse:!0,op:`join`})),n=new _m(`sk_rib`,`Gusset sketch`,{kind:`std`,name:`YZ`,offset:`rib_x`});let i=n.poly([[0,0],[35,0],[0,31.5]],!0);n.con(`coincident`,[i.p[0],`O`]),n.con(`horizontal`,[i.l[0]]),n.con(`vertical`,[i.l[2]]),n.dim(`distance`,[i.l[0]],`depth*0.7`),n.dim(`distance`,[i.l[2]],`height*0.7`),t.push(n.build()),t.push(vm.extrude(`ex_rib`,`Gusset`,`sk_rib`,{mode:`sym`,dist:`rib_t`,op:`join`})),t.push(vm.mirror(`mi_rib`,`Mirror gusset`,`ex_rib`,{plane:`YZ`,offset:`width/2`})),n=new _m(`sk_holes`,`Hole sketch`,{kind:`std`,name:`XY`,offset:`thick`});let a=n.P(11,39),o=n.C(a,3.25);n.dim(`diameter`,[o],`hole_d`),n.dim(`hdist`,[`O`,a],`inset`),n.dim(`vdist`,[`O`,a],`depth-inset`),t.push(n.build()),t.push(vm.extrude(`ex_holes`,`Mounting hole`,`sk_holes`,{mode:`through`,reverse:!0,op:`cut`})),t.push(vm.pattern(`pa_holes`,`Hole pattern`,`ex_holes`,{kind:`linear`,dir:`X`,count:`2`,spacing:`width-2*inset`})),n=new _m(`sk_slot`,`Slot sketch`,{kind:`std`,name:`XZ`,offset:`0`});let s=n.slot(28,28,52,28,4);return n.dim(`hdist`,[`O`,s.c1],`width/2-12`),n.dim(`vdist`,[`O`,s.c1],`height*0.62`),n.con(`horizontal`,[s.c1,s.c2]),n.dim(`distance`,[s.c1,s.c2],`24`),n.dim(`radius`,[s.arcs[0]],`4`),t.push(n.build()),t.push(vm.extrude(`ex_slot`,`Wall slot`,`sk_slot`,{mode:`through`,reverse:!0,op:`cut`})),t.push(vm.fillet(`fi_corner`,`Round plate corners`,{mode:`fillet`,size:`corner`,target:`ex_base`,edges:[{p:[0,50,3],q:[0,50,1.5],len:6},{p:[80,50,3],q:[80,50,1.5],len:6}]})),t.push(vm.fillet(`ch_top`,`Chamfer wall top`,{mode:`chamfer`,size:`2`,target:`ex_base`,edges:[{p:[40,0,45],q:[20,0,45],len:80},{p:[40,6,45],q:[20,6,45],len:80}]})),e}},{id:`gear`,title:`Involute spur gear`,blurb:`Module, teeth, pressure angle drive a true involute outline; web recess, lightening holes, keyway.`,make:function(){let e=ym(`Involute spur gear`);e.params=[{name:`module`,expr:`2.5`,note:`tooth size (mm)`},{name:`teeth`,expr:`24`,note:`number of teeth`},{name:`pressure`,expr:`20`,note:`pressure angle (deg)`},{name:`thick`,expr:`12`,note:`face width`},{name:`bore`,expr:`10`,note:`shaft bore diameter`},{name:`hub_d`,expr:`26`,note:`hub diameter`},{name:`rim`,expr:`5`,note:`rim width below the teeth`},{name:`web`,expr:`4`,note:`web thickness`},{name:`hole_n`,expr:`6`,note:`number of lightening holes`},{name:`key_w`,expr:`4`,note:`keyway width`},{name:`key_h`,expr:`2.5`,note:`keyway depth beyond bore`},{name:`pitch_d`,expr:`module*teeth`,note:`pitch diameter (derived)`},{name:`root_r`,expr:`pitch_d/2-1.25*module`,note:`root radius (derived)`},{name:`hole_r`,expr:`(root_r-rim+hub_d/2)/2`,note:`lightening hole circle radius`},{name:`hole_d`,expr:`(root_r-rim-hub_d/2)*0.7`,note:`lightening hole diameter`}];let t=e.features,n=new _m(`sk_gear`,`Gear profile`,{kind:`std`,name:`XY`,offset:`0`});n.G(`O`,{module:`module`,teeth:`teeth`,pressure:`pressure`,clearance:`0.25`,backlash:`0`});let r=n.C(`O`,5);n.dim(`diameter`,[r],`bore`),t.push(n.build()),t.push(vm.extrude(`ex_gear`,`Gear blank`,`sk_gear`,{dist:`thick`,op:`new`})),n=new _m(`sk_recess`,`Web recess`,{kind:`std`,name:`XY`,offset:`thick`});let i=n.C(`O`,22),a=n.C(`O`,13);n.dim(`diameter`,[i],`2*(root_r-rim)`),n.dim(`diameter`,[a],`hub_d`),t.push(n.build()),t.push(vm.extrude(`ex_recess`,`Web recess`,`sk_recess`,{dist:`(thick-web)/2`,reverse:!0,op:`cut`})),t.push(vm.mirror(`mi_recess`,`Mirror recess`,`ex_recess`,{plane:`XY`,offset:`thick/2`})),n=new _m(`sk_lh`,`Lightening hole`,{kind:`std`,name:`XY`,offset:`thick`});let o=n.P(17.4,0),s=n.C(o,3.1);n.con(`pointOn`,[o,`AX`]),n.dim(`hdist`,[`O`,o],`hole_r`),n.dim(`diameter`,[s],`hole_d`),t.push(n.build()),t.push(vm.extrude(`ex_lh`,`Lightening hole`,`sk_lh`,{mode:`through`,reverse:!0,op:`cut`})),t.push(vm.pattern(`pa_lh`,`Hole circular pattern`,`ex_lh`,{kind:`circular`,dir:`Z`,count:`hole_n`,angle:`360`})),n=new _m(`sk_key`,`Keyway`,{kind:`std`,name:`XY`,offset:`thick`});let c=n.rect(-2,0,2,7.5);return n.con(`pointOn`,[c.p[0],`AX`]),n.dim(`hdist`,[`O`,c.p[0]],`-key_w/2`),n.dim(`distance`,[c.l[0]],`key_w`),n.dim(`vdist`,[c.p[0],c.p[3]],`bore/2+key_h`),t.push(n.build()),t.push(vm.extrude(`ex_key`,`Keyway`,`sk_key`,{mode:`through`,reverse:!0,op:`cut`})),e}},{id:`enclosure`,title:`Enclosure with lid`,blurb:`Two bodies: hollow box with bosses, port and vents, plus a lip lid. Slide “explode” to 0 to close it.`,make:function(){let e=ym(`Electronics enclosure with lid`);e.params=[{name:`L`,expr:`100`,note:`length (X)`},{name:`W`,expr:`64`,note:`width (Y)`},{name:`H`,expr:`30`,note:`box height`},{name:`wall`,expr:`2.5`,note:`wall thickness`},{name:`corner`,expr:`6`,note:`outer corner radius`},{name:`lid_t`,expr:`2.5`,note:`lid thickness`},{name:`lip`,expr:`1.6`,note:`lid lip thickness`},{name:`boss_d`,expr:`7`,note:`screw boss diameter`},{name:`boss_off`,expr:`5`,note:`boss distance from outer walls`},{name:`screw_d`,expr:`2.6`,note:`screw pilot hole`},{name:`explode`,expr:`22`,note:`lid lift (0 = closed)`}];let t=e.features,n=(e,t,n,r,i,a,o)=>e.roundRect(t,n,r,i,a,{...o,center:!0}),r=new _m(`sk_base`,`Outline`,{kind:`std`,name:`XY`,offset:`0`});n(r,0,0,100,64,6,{r:`corner`,w:`L-2*corner`,h:`W-2*corner`}),t.push(r.build()),t.push(vm.extrude(`ex_base`,`Base`,`sk_base`,{dist:`H`,op:`new`})),r=new _m(`sk_cav`,`Cavity`,{kind:`std`,name:`XY`,offset:`wall`}),n(r,0,0,95,59,3.5,{r:`corner-wall`,w:`L-2*corner`,h:`W-2*corner`}),t.push(r.build()),t.push(vm.extrude(`ex_cav`,`Hollow out`,`sk_cav`,{dist:`H`,op:`cut`,target:`ex_base`})),r=new _m(`sk_boss`,`Boss`,{kind:`std`,name:`XY`,offset:`wall`});let i=r.P(45,27),a=r.C(i,3.5);r.dim(`diameter`,[a],`boss_d`),r.dim(`hdist`,[`O`,i],`L/2-boss_off`),r.dim(`vdist`,[`O`,i],`W/2-boss_off`),t.push(r.build()),t.push(vm.extrude(`ex_boss`,`Screw boss`,`sk_boss`,{dist:`H-wall-3`,op:`join`,target:`ex_base`})),t.push(vm.pattern(`pa_boss`,`Boss pattern`,`ex_boss`,{kind:`linear`,dir:`X`,count:`2`,spacing:`-(L-2*boss_off)`,count2:`2`,dir2:`Y`,spacing2:`-(W-2*boss_off)`})),r=new _m(`sk_pilot`,`Pilot hole`,{kind:`std`,name:`XY`,offset:`H-3`}),i=r.P(45,27),a=r.C(i,1.3),r.dim(`diameter`,[a],`screw_d`),r.dim(`hdist`,[`O`,i],`L/2-boss_off`),r.dim(`vdist`,[`O`,i],`W/2-boss_off`),t.push(r.build()),t.push(vm.extrude(`ex_pilot`,`Pilot hole`,`sk_pilot`,{dist:`H-wall-6`,reverse:!0,op:`cut`,target:`ex_base`})),t.push(vm.pattern(`pa_pilot`,`Pilot pattern`,`ex_pilot`,{kind:`linear`,dir:`X`,count:`2`,spacing:`-(L-2*boss_off)`,count2:`2`,dir2:`Y`,spacing2:`-(W-2*boss_off)`})),r=new _m(`sk_port`,`Port`,{kind:`std`,name:`XZ`,offset:`W/2`});let o=r.rect(-31,8,-19,14);return r.dim(`distance`,[o.l[0]],`12`),r.dim(`distance`,[o.l[3]],`6`),r.dim(`hdist`,[`O`,o.p[0]],`-L/4-6`),r.dim(`vdist`,[`O`,o.p[0]],`8`),t.push(r.build()),t.push(vm.extrude(`ex_port`,`USB port`,`sk_port`,{mode:`sym`,dist:`wall*2+1`,op:`cut`,target:`ex_base`})),r=new _m(`sk_vent`,`Vent slot`,{kind:`std`,name:`YZ`,offset:`L/2`}),o=r.rect(-16.5,8,-13.5,22),r.dim(`distance`,[o.l[0]],`3`),r.dim(`distance`,[o.l[3]],`14`),r.dim(`hdist`,[`O`,o.p[0]],`-16.5`),r.dim(`vdist`,[`O`,o.p[0]],`8`),t.push(r.build()),t.push(vm.extrude(`ex_vent`,`Vent slot`,`sk_vent`,{mode:`sym`,dist:`wall*2+1`,op:`cut`,target:`ex_base`})),t.push(vm.pattern(`pa_vent`,`Vent pattern`,`ex_vent`,{kind:`linear`,dir:`Y`,count:`6`,spacing:`6.6`})),t.push(vm.fillet(`fi_bottom`,`Round bottom edge`,{mode:`fillet`,size:`1.2`,target:`ex_base`,edges:[{p:[0,0,0],q:[0,0,0],len:317.7}]})),r=new _m(`sk_lid`,`Lid outline`,{kind:`std`,name:`XY`,offset:`H+explode`}),n(r,0,0,100,64,6,{r:`corner`,w:`L-2*corner`,h:`W-2*corner`}),t.push(r.build()),t.push(vm.extrude(`ex_lid`,`Lid`,`sk_lid`,{dist:`lid_t`,op:`new`})),r=new _m(`sk_lip`,`Lid lip`,{kind:`std`,name:`XY`,offset:`H+explode`}),n(r,0,0,94.6,58.6,3.3,{r:`corner-wall-0.2`,w:`L-2*corner`,h:`W-2*corner`}),n(r,0,0,91.4,55.4,1.7,{r:`corner-wall-0.2-lip`,w:`L-2*corner`,h:`W-2*corner`}),t.push(r.build()),t.push(vm.extrude(`ex_lip`,`Lid lip`,`sk_lip`,{dist:`3`,reverse:!0,op:`join`,target:`ex_lid`})),r=new _m(`sk_lh`,`Lid screw hole`,{kind:`std`,name:`XY`,offset:`H+explode`}),i=r.P(45,27),a=r.C(i,1.8),r.dim(`diameter`,[a],`screw_d+1`),r.dim(`hdist`,[`O`,i],`L/2-boss_off`),r.dim(`vdist`,[`O`,i],`W/2-boss_off`),t.push(r.build()),t.push(vm.extrude(`ex_lh`,`Lid screw hole`,`sk_lh`,{dist:`lid_t+1`,op:`cut`,target:`ex_lid`,mode:`two`,dist2:`4`})),t.push(vm.pattern(`pa_lh`,`Lid hole pattern`,`ex_lh`,{kind:`linear`,dir:`X`,count:`2`,spacing:`-(L-2*boss_off)`,count2:`2`,dir2:`Y`,spacing2:`-(W-2*boss_off)`})),t.push(vm.fillet(`ch_lid`,`Chamfer lid edge`,{mode:`chamfer`,size:`1`,target:`ex_lid`,edges:[{p:[0,0,54.5],q:[0,0,54.5],len:317.7}]})),e}},{id:`bishop`,title:`Chess bishop`,blurb:`Spline profile revolved about an axis, ball finial, mitre slit cut.`,make:function(){let e=ym(`Chess bishop (revolved)`);e.params=[{name:`base_r`,expr:`17`,note:`plinth radius`},{name:`plinth_h`,expr:`4`,note:`plinth height`},{name:`collar_r`,expr:`9.5`,note:`collar radius`},{name:`height`,expr:`61`,note:`overall height (body)`},{name:`finial`,expr:`3.2`,note:`finial ball radius`},{name:`slit_len`,expr:`17`,note:`mitre slit length`},{name:`slit_w`,expr:`1.8`,note:`mitre slit width`},{name:`slit_angle`,expr:`40`,note:`mitre slit angle`}];let t=e.features,n=new _m(`sk_prof`,`Profile`,{kind:`std`,name:`XZ`,offset:`0`}),r=n.P(17,0),i=n.P(17,4),a=[n.P(14.5,6),n.P(9,9),n.P(5.2,15),n.P(4,24)],o=n.P(4.6,32),s=n.P(9.5,32.8),c=n.P(9.5,35),l=n.P(4.5,36.4),u=[n.P(8,40),n.P(9.8,46),n.P(8.2,52),n.P(4.2,57)],d=n.P(0,61);n.L(`O`,r),n.L(r,i),n.S([i,...a,o],!1),n.L(o,s),n.L(s,c),n.L(c,l),n.S([l,...u,d],!1),n.L(d,`O`),n.con(`horizontal`,[`O`,r]),n.dim(`hdist`,[`O`,r],`base_r`),n.dim(`vdist`,[r,i],`plinth_h`),n.con(`vertical`,[r,i]),n.con(`vertical`,[s,c]),n.dim(`hdist`,[`O`,s],`collar_r`),n.con(`pointOn`,[d,`AY`]),n.dim(`vdist`,[`O`,d],`height`),t.push(n.build()),t.push(vm.revolve(`rv_body`,`Revolve body`,`sk_prof`,{axis:`AY`,angle:`360`,op:`new`})),n=new _m(`sk_ball`,`Finial`,{kind:`std`,name:`XZ`,offset:`0`});let f=n.P(0,62.4),p=n.C(f,3.2);n.con(`pointOn`,[f,`AY`]),n.dim(`vdist`,[`O`,f],`height+finial*0.45`),n.dim(`radius`,[p],`finial`),t.push(n.build()),t.push(vm.revolve(`rv_ball`,`Finial ball`,`sk_ball`,{axis:`AY`,op:`join`})),n=new _m(`sk_slit`,`Mitre slit`,{kind:`std`,name:`XZ`,offset:`0`});let m=40*Math.PI/180,h=1.8,g=4.5,_=Math.cos(m),v=Math.sin(m),y=-v,b=_,x=n.poly([[g-_*17/2-y*h/2,50-v*17/2-b*h/2],[g+_*17/2-y*h/2,50+v*17/2-b*h/2],[g+_*17/2+y*h/2,50+v*17/2+b*h/2],[g-_*17/2+y*h/2,50-v*17/2+b*h/2]],!0);return n.con(`perpendicular`,[x.l[0],x.l[1]]),n.con(`perpendicular`,[x.l[1],x.l[2]]),n.con(`perpendicular`,[x.l[2],x.l[3]]),n.dim(`hdist`,[`O`,x.p[0]],(g-_*17/2-y*h/2).toFixed(3)),n.dim(`vdist`,[`O`,x.p[0]],(50-v*17/2-b*h/2).toFixed(3)),n.dim(`distance`,[x.l[0]],`slit_len`),n.dim(`distance`,[x.l[1]],`slit_w`),n.dim(`angle`,[`AX`,x.l[0]],`slit_angle`),t.push(n.build()),t.push(vm.extrude(`ex_slit`,`Mitre slit`,`sk_slit`,{mode:`sym`,dist:`40`,op:`cut`})),e}},{id:`flange`,title:`Pipe flange`,blurb:`Revolved flange with circular bolt pattern and a neck fillet.`,make:function(){let e=ym(`Pipe flange`);e.params=[{name:`od`,expr:`90`,note:`flange outer diameter`},{name:`thick`,expr:`12`,note:`flange thickness`},{name:`pipe_od`,expr:`42`,note:`neck outer diameter`},{name:`pipe_id`,expr:`30`,note:`bore diameter`},{name:`neck_h`,expr:`22`,note:`neck height above flange`},{name:`bolts`,expr:`6`,note:`bolt count`},{name:`bolt_d`,expr:`8.5`,note:`bolt hole diameter`},{name:`pcd`,expr:`66`,note:`bolt circle diameter`}];let t=e.features,n=new _m(`sk_prof`,`Profile`,{kind:`std`,name:`XZ`,offset:`0`}),r=n.poly([[15,0],[45,0],[45,12],[21,12],[21,34],[15,34]],!0);n.dim(`hdist`,[`O`,r.p[0]],`pipe_id/2`),n.con(`horizontal`,[r.l[0]]),n.con(`pointOn`,[r.p[0],`AX`]),n.dim(`hdist`,[r.p[0],r.p[1]],`(od-pipe_id)/2`),n.con(`vertical`,[r.l[1]]),n.dim(`vdist`,[r.p[1],r.p[2]],`thick`),n.con(`horizontal`,[r.l[2]]),n.dim(`hdist`,[`O`,r.p[3]],`pipe_od/2`),n.con(`vertical`,[r.l[3]]),n.dim(`vdist`,[r.p[3],r.p[4]],`neck_h`),n.con(`horizontal`,[r.l[4]]),n.con(`vertical`,[r.l[5]]),t.push(n.build()),t.push(vm.revolve(`rv`,`Revolve flange`,`sk_prof`,{axis:`AY`,op:`new`})),n=new _m(`sk_bolt`,`Bolt hole`,{kind:`std`,name:`XY`,offset:`thick`});let i=n.P(33,0),a=n.C(i,4.25);return n.con(`pointOn`,[i,`AX`]),n.dim(`hdist`,[`O`,i],`pcd/2`),n.dim(`diameter`,[a],`bolt_d`),t.push(n.build()),t.push(vm.extrude(`ex_bolt`,`Bolt hole`,`sk_bolt`,{mode:`through`,reverse:!0,op:`cut`})),t.push(vm.pattern(`pa_bolt`,`Bolt circle`,`ex_bolt`,{kind:`circular`,dir:`Z`,count:`bolts`,angle:`360`})),t.push(vm.fillet(`fi_neck`,`Neck fillet`,{mode:`fillet`,size:`3`,target:`rv`,edges:[{p:[0,0,12],q:[0,0,12],len:132}]})),e}}];function xm(e){let t=bm.find(t=>t.id===e);return t?t.make():ym()}var Sm=()=>typeof window<`u`&&window.isSecureContext&&typeof window.showSaveFilePicker==`function`;function Cm(){return typeof window>`u`?{ok:!1,reason:`no window`}:Sm()?{ok:!0,reason:``}:window.isSecureContext?{ok:!1,reason:`This browser has no File System Access API; files are saved as downloads.`}:{ok:!1,reason:`The File System Access API needs HTTPS (or localhost). On plain http, files are saved as downloads and opened with a file chooser.`}}async function wm(e,t,n,{handle:r=null,types:i=null,forcePicker:a=!1}={}){let o=t instanceof Blob?t:new Blob([t],{type:n});if(Sm())try{let t=r;(!t||a)&&(t=await window.showSaveFilePicker({suggestedName:e,types:i||[{description:`File`,accept:{[n]:[`.`+e.split(`.`).pop()]}}]}));let s=await t.createWritable();return await s.write(o),await s.close(),{method:`fsa`,name:t.name,handle:t}}catch(e){if(e&&e.name===`AbortError`)return null;console.warn(`FSA save failed, falling back to download`,e)}return function(e,t){let n=URL.createObjectURL(t),r=document.createElement(`a`);r.href=n,r.download=e,r.style.display=`none`,document.body.appendChild(r),r.click(),setTimeout(()=>{r.remove(),URL.revokeObjectURL(n)},4e3)}(e,o),{method:`download`,name:e}}async function Tm({accept:e=`.pcad,.json`,types:t=null}={}){if(Sm()&&typeof window.showOpenFilePicker==`function`)try{let[e]=await window.showOpenFilePicker({types:t||[{description:`Penguin CAD project`,accept:{"application/json":[`.pcad`,`.json`]}}],multiple:!1}),n=await e.getFile();return{name:n.name,text:await n.text(),handle:e}}catch(e){if(e&&e.name===`AbortError`)return null;console.warn(`FSA open failed, falling back to file input`,e)}return new Promise(t=>{let n=document.createElement(`input`);n.type=`file`,n.accept=e,n.style.display=`none`,document.body.appendChild(n);let r=!1,i=e=>{r||(r=!0,n.remove(),t(e))};n.addEventListener(`change`,async()=>{let e=n.files&&n.files[0];if(!e)return i(null);i({name:e.name,text:await e.text()})}),n.addEventListener(`cancel`,()=>i(null)),n.click()})}function Em(e){return Math.floor((e.indices?e.indices.length:0)/3)}function eh(e,t){let n=e.positions,r=e.indices,i=r[3*t]*3,a=r[3*t+1]*3,o=r[3*t+2]*3,s=n[a]-n[i],c=n[a+1]-n[i+1],l=n[a+2]-n[i+2],u=n[o]-n[i],d=n[o+1]-n[i+1],f=n[o+2]-n[i+2],p=c*f-l*d,m=l*u-s*f,h=s*d-c*u,g=Math.hypot(p,m,h);return g>0?[p/g,m/g,h/g,g]:[0,0,0,0]}function th(e,t){return e&&e.name||`body${t+1}`}function nh(e){if(!Number.isFinite(e))return`0`;let t=String(e);return t===`-0`?`0`:t}function rh(e,{binary:t=!0,name:n=`penguin-cad`}={}){let r=0;for(let t of e)r+=Em(t);if(t){let t=new ArrayBuffer(84+r*50),i=new DataView(t),a=new Uint8Array(t),o=`Penguin CAD binary STL: ${n}`.replace(/[^\x20-\x7e]/g,`?`).slice(0,80);for(let e=0;e<o.length;e++)a[e]=o.charCodeAt(e);i.setUint32(80,r,!0);let s=84;for(let t of e){let e=t.positions,n=t.indices,r=Em(t);for(let a=0;a<r;a++){let r=eh(t,a);i.setFloat32(s,r[0],!0),i.setFloat32(s+4,r[1],!0),i.setFloat32(s+8,r[2],!0),s+=12;for(let t=0;t<3;t++){let r=n[3*a+t]*3;i.setFloat32(s,e[r],!0),i.setFloat32(s+4,e[r+1],!0),i.setFloat32(s+8,e[r+2],!0),s+=12}i.setUint16(s,0,!0),s+=2}}return a}let i=String(n).replace(/[\r\n]/g,` `),a=[`solid ${i}`];for(let t of e){let e=t.positions,n=t.indices,r=Em(t);for(let i=0;i<r;i++){let r=eh(t,i);a.push(`  facet normal ${nh(r[0])} ${nh(r[1])} ${nh(r[2])}`),a.push(`    outer loop`);for(let t=0;t<3;t++){let r=n[3*i+t]*3;a.push(`      vertex ${nh(e[r])} ${nh(e[r+1])} ${nh(e[r+2])}`)}a.push(`    endloop`),a.push(`  endfacet`)}}return a.push(`endsolid ${i}`),a.join(`
`)+`
`}function ih(e,{name:t=`penguin-cad`}={}){let n=[`# ${String(t).replace(/[\r\n]/g,` `)}`,`# Penguin CAD OBJ export (mm, Z up)`],r=0,i=0;return e.forEach((e,t)=>{let a=e.positions,o=e.indices,s=Em(e);n.push(`o ${th(e,t).replace(/\s+/g,`_`)}`);let c=new Map,l=new Int32Array(a.length/3).fill(-1),u=0,d=[],f=e=>{if(l[e]>=0)return l[e];let t=a[3*e],n=a[3*e+1],r=a[3*e+2],i=`${t},${n},${r}`,o=c.get(i);return o===void 0&&(o=u++,c.set(i,o),d.push(`v ${nh(t)} ${nh(n)} ${nh(r)}`)),l[e]=o,o},p=[],m=[];for(let t=0;t<s;t++){let n=f(o[3*t]),a=f(o[3*t+1]),s=f(o[3*t+2]),c=eh(e,t);m.push(`vn ${nh(c[0])} ${nh(c[1])} ${nh(c[2])}`);let l=i+t+1;p.push(`f ${r+n+1}//${l} ${r+a+1}//${l} ${r+s+1}//${l}`)}for(let e of d)n.push(e);for(let e of m)n.push(e);for(let e of p)n.push(e);r+=u,i+=s}),n.join(`
`)+`
`}function ah(e){if(!Number.isFinite(e)||Object.is(e,-0)||e===0)return`0.`;let t=String(e);if(t.includes(`e`)){let[e,n]=t.split(`e`);return e.includes(`.`)||(e+=`.`),n=n.replace(`+`,``),`${e}E${n}`}return t.includes(`.`)||(t+=`.`),t}function oh(e){e=String(e??``).replace(/[\r\n]+/g,` `);let t=``,n=``,r=()=>{n&&=(t+=`\\X2\\${n}\\X0\\`,``)};for(let i of e){let e=i.codePointAt(0);e>=32&&e<127?(r(),t+=i===`'`?`''`:i===`\\`?`\\\\`:i):n+=e>65535?e.toString(16).toUpperCase().padStart(8,`0`):e.toString(16).toUpperCase().padStart(4,`0`)}return r(),t}function sh(e,t){let n=e.length,r=Array(n);for(let i=0;i<n;i++){let[n,a,o]=e[i],s=t[n],c=t[a],l=t[o],u=c[0]-s[0],d=c[1]-s[1],f=c[2]-s[2],p=l[0]-s[0],m=l[1]-s[1],h=l[2]-s[2],g=d*h-f*m,_=f*p-u*h,v=u*m-d*p,y=Math.hypot(g,_,v)||1;g/=y,_/=y,v/=y,r[i]=[g,_,v,g*s[0]+_*s[1]+v*s[2]]}let i=(e,t)=>Math.abs(e[0]-t[0])<1e-7&&Math.abs(e[1]-t[1])<1e-7&&Math.abs(e[2]-t[2])<1e-7&&Math.abs(e[3]-t[3])<1e-5,a=new Map,o=(e,t)=>e<t?e*4294967296+t:t*4294967296+e;for(let t=0;t<n;t++)for(let n=0;n<3;n++){let r=o(e[t][n],e[t][(n+1)%3]),i=a.get(r);i?i.push(t):a.set(r,[t])}let s=new Uint8Array(n),c=[];for(let t=0;t<n;t++){if(s[t])continue;s[t]=1;let n=[t];for(let c=0;c<n.length;c++){let l=n[c];for(let c=0;c<3;c++){let u=a.get(o(e[l][c],e[l][(c+1)%3]));if(u.length!==2)continue;let d=u[0]===l?u[1]:u[0];!s[d]&&i(r[t],r[d])&&(s[d]=1,n.push(d))}}if(n.length===1){c.push(e[t]);continue}let l=new Map;for(let t of n)for(let n=0;n<3;n++){let r=e[t][n],i=e[t][(n+1)%3];l.set(r*4294967296+i,[r,i])}let u=new Map,d=!0,f=0;for(let[,[e,t]]of l)if(!l.has(t*4294967296+e)){if(u.has(e)){d=!1;break}u.set(e,t),f++}let p=null;if(d&&f>=3){let e=u.keys().next().value;p=[e];let t=u.get(e);for(;t!==e&&t!==void 0&&p.length<=f;)p.push(t),t=u.get(t);(t!==e||p.length!==f)&&(p=null)}if(p)c.push(p);else for(let t of n)c.push(e[t])}return c}function ch(e){let t=0,n=0,r=0;for(let i=0;i<e.length;i++){let a=e[i],o=e[(i+1)%e.length];t+=(a[1]-o[1])*(a[2]+o[2]),n+=(a[2]-o[2])*(a[0]+o[0]),r+=(a[0]-o[0])*(a[1]+o[1])}let i=Math.hypot(t,n,r)||1;t/=i,n/=i,r/=i;let a=e[0],o=e[1],s=o[0]-a[0],c=o[1]-a[1],l=o[2]-a[2],u=s*t+c*n+l*r;s-=u*t,c-=u*n,l-=u*r;let d=Math.hypot(s,c,l)||1;return{o:a,n:[t,n,r],r:[s/d,c/d,l/d]}}function lh(e,{name:t=`penguin-cad`,author:n=``,org:r=``}={}){let i=[],a=1,o=e=>{let t=a++;return i.push(`#${t}=${e};`),t},s=oh(t),c=new Date().toISOString().replace(/\.\d+Z$/,``),l=o(`APPLICATION_CONTEXT('core data for automotive_design')`);o(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${l})`);let u=o(`PRODUCT('${s}','${s}','',(#${o(`PRODUCT_CONTEXT('',#${l},'mechanical')`)}))`);o(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(#${u}))`);let d=o(`PRODUCT_DEFINITION_SHAPE('','',#${o(`PRODUCT_DEFINITION('design','',#${o(`PRODUCT_DEFINITION_FORMATION('','',#${u})`)},#${o(`PRODUCT_DEFINITION_CONTEXT('part definition',#${l},'design')`)})`)})`),f=o(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`),p=o(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`),m=o(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`),h=o(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${o(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),#${f},'distance_accuracy_value','confusion accuracy')`)}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${f},#${p},#${m}))REPRESENTATION_CONTEXT('Context3D','3D Context with UNIT and UNCERTAINTY'))`),g=o(`AXIS2_PLACEMENT_3D('',#${o(`CARTESIAN_POINT('',(0.,0.,0.))`)},#${o(`DIRECTION('',(0.,0.,1.))`)},#${o(`DIRECTION('',(1.,0.,0.))`)})`),_=[],v=new Map;return e.forEach((e,t)=>{let n=e.positions,r=e.indices,i=Em(e),a=new Map,s=[],c=new Int32Array(n.length/3).fill(-1),l=e=>{if(c[e]>=0)return c[e];let t=e=>{let t=Math.round(e*1e6)/1e6;return t===0?0:t},r=t(n[3*e]),i=t(n[3*e+1]),o=t(n[3*e+2]),l=`${r},${i},${o}`,u=a.get(l);return u===void 0&&(u=s.length,s.push([r,i,o]),a.set(l,u)),c[e]=u,u},u=[];for(let e=0;e<i;e++){let t=l(r[3*e]),n=l(r[3*e+1]),i=l(r[3*e+2]);if(t===n||n===i||t===i)continue;let a=s[t],o=s[n],c=s[i],d=o[0]-a[0],f=o[1]-a[1],p=o[2]-a[2],m=c[0]-a[0],h=c[1]-a[1],g=c[2]-a[2];Math.hypot(f*g-p*h,p*m-d*g,d*h-f*m)>1e-9&&u.push([t,n,i])}if(!u.length)return;let d=sh(u,s),f=new Map,p=e=>{let t=f.get(e);if(t===void 0){let[n,r,i]=s[e],a=`${n},${r},${i}`;(t=v.get(a))===void 0&&(t=o(`CARTESIAN_POINT('',(${ah(n)},${ah(r)},${ah(i)}))`),v.set(a,t)),f.set(e,t)}return t},m=[];for(let e of d){let t=e.map(p),n=o(`POLY_LOOP('',(${t.map(e=>`#`+e).join(`,`)}))`),r=o(`FACE_OUTER_BOUND('',#${n},.T.)`),i=ch(e.map(e=>s[e])),a=o(`CARTESIAN_POINT('',(${i.o.map(ah).join(`,`)}))`),c=o(`DIRECTION('',(${i.n.map(ah).join(`,`)}))`),l=o(`DIRECTION('',(${i.r.map(ah).join(`,`)}))`),u=o(`AXIS2_PLACEMENT_3D('',#${a},#${c},#${l})`),d=o(`PLANE('',#${u})`);m.push(o(`FACE_SURFACE('',(#${r}),#${d},.T.)`))}let h=o(`CLOSED_SHELL('',(${m.map(e=>`#`+e).join(`,`)}))`);_.push(o(`FACETED_BREP('${oh(th(e,t))}',#${h})`))}),o(`SHAPE_DEFINITION_REPRESENTATION(#${d},#${o(`FACETED_BREP_SHAPE_REPRESENTATION('${s}',(#${g}${_.map(e=>`,#`+e).join(``)}),#${h})`)})`),[`ISO-10303-21;`,`HEADER;`,`FILE_DESCRIPTION(('${s} - Penguin CAD faceted B-rep export'),'2;1');`,`FILE_NAME('${s}.step','${c}',('${oh(n)}'),('${oh(r)}'),'Penguin CAD','Penguin CAD','');`,`FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`,`ENDSEC;`,`DATA;`].concat(i,[`ENDSEC;`,`END-ISO-10303-21;`,``]).join(`
`)}var uh=Math.PI*2;function dh(e,t){let n=(t-e)%uh;return n<0&&(n+=uh),n<1e-12?Math.abs(t-e)>1e-9?uh:0:n}function fh(e){let t=1/0,n=1/0,r=-1/0,i=-1/0,a=(e,a)=>{e<t&&(t=e),e>r&&(r=e),a<n&&(n=a),a>i&&(i=a)};for(let t of e)if(t.kind===`line`)a(t.x1,t.y1),a(t.x2,t.y2);else if(t.kind===`circle`)a(t.cx-t.r,t.cy-t.r),a(t.cx+t.r,t.cy+t.r);else if(t.kind===`arc`){let e=dh(t.a0,t.a1);a(t.cx+t.r*Math.cos(t.a0),t.cy+t.r*Math.sin(t.a0)),a(t.cx+t.r*Math.cos(t.a0+e),t.cy+t.r*Math.sin(t.a0+e));for(let n=0;n<4;n++){let r=n*Math.PI/2,i=(r-t.a0)%uh;i<0&&(i+=uh),i<=e&&a(t.cx+t.r*Math.cos(r),t.cy+t.r*Math.sin(r))}}else if(t.kind===`poly`)for(let[e,n]of t.pts)a(e,n);return Number.isFinite(t)?{minX:t,minY:n,maxX:r,maxY:i}:{minX:0,minY:0,maxX:10,maxY:10}}function ph(e,t){return(e||[]).filter(e=>t||!e.construction)}function mh(e){if(!Number.isFinite(e))return`0`;let t=(Math.round(e*1e4)/1e4).toString();return t===`-0`&&(t=`0`),t}function hh(e){return String(e).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`)}function gh(e,{margin:t=5,stroke:n=`#000`,strokeWidth:r=.25,includeConstruction:i=!1,title:a}={}){let o=ph(e,i),s=fh(o),c=s.minX-t,l=-s.maxY-t,u=s.maxX-s.minX+2*t,d=s.maxY-s.minY+2*t,f=[];for(let e of o){let t=`${e.construction?`stroke="#888888" stroke-dasharray="2 1" `:`stroke="${hh(n)}" `}stroke-width="${mh(r)}" fill="none"`;if(e.kind===`line`)f.push(`<line x1="${mh(e.x1)}" y1="${mh(-e.y1)}" x2="${mh(e.x2)}" y2="${mh(-e.y2)}" ${t}/>`);else if(e.kind===`circle`)f.push(`<circle cx="${mh(e.cx)}" cy="${mh(-e.cy)}" r="${mh(e.r)}" ${t}/>`);else if(e.kind===`arc`){let n=dh(e.a0,e.a1),r=mh(e.r),i=t=>`${mh(e.cx+e.r*Math.cos(t))} ${mh(-(e.cy+e.r*Math.sin(t)))}`,a;if(n>=uh-1e-9){let t=e.a0+Math.PI;a=`M ${i(e.a0)} A ${r} ${r} 0 0 0 ${i(t)} A ${r} ${r} 0 0 0 ${i(e.a0)}`}else if(n>0){let t=+(n>Math.PI);a=`M ${i(e.a0)} A ${r} ${r} 0 ${t} 0 ${i(e.a0+n)}`}else continue;f.push(`<path d="${a}" ${t}/>`)}else if(e.kind===`poly`){if(!e.pts||e.pts.length<2)continue;let n=e.pts.map(([e,t])=>`${mh(e)},${mh(-t)}`).join(` `);f.push(`<${e.closed?`polygon`:`polyline`} points="${n}" ${t}/>`)}}let p=[`<?xml version="1.0" encoding="UTF-8"?>`,`<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${mh(u)}mm" height="${mh(d)}mm" viewBox="${mh(c)} ${mh(l)} ${mh(u)} ${mh(d)}">`];a&&p.push(`<title>${hh(a)}</title>`),p.push(`<g stroke-linecap="round" stroke-linejoin="round">`);for(let e of f)p.push(`  `+e);return p.push(`</g>`,`</svg>`,``),p.join(`
`)}function _h(e){if(!Number.isFinite(e))return`0`;let t=e.toFixed(6);return t.includes(`.`)&&(t=t.replace(/0+$/,``).replace(/\.$/,``)),(t===`-0`||t===``)&&(t=`0`),t}function vh(e){let t=e*180/Math.PI%360;return t<0&&(t+=360),t}function yh(e,{includeConstruction:t=!1}={}){let n=[],r=(e,t)=>{n.push(String(e).padStart(3,` `)),n.push(typeof t==`number`?_h(t):String(t))};r(0,`SECTION`),r(2,`HEADER`),r(9,`$ACADVER`),r(1,`AC1009`),r(9,`$INSUNITS`),r(70,4),r(9,`$MEASUREMENT`),r(70,1),r(0,`ENDSEC`),r(0,`SECTION`),r(2,`TABLES`),r(0,`TABLE`),r(2,`LTYPE`),r(70,2),r(0,`LTYPE`),r(2,`CONTINUOUS`),r(70,0),r(3,`Solid line`),r(72,65),r(73,0),r(40,0),r(0,`LTYPE`),r(2,`DASHED`),r(70,0),r(3,`Dashed`),r(72,65),r(73,2),r(40,9),r(49,6),r(49,-3),r(0,`ENDTAB`),r(0,`TABLE`),r(2,`LAYER`),r(70,2),r(0,`LAYER`),r(2,`0`),r(70,0),r(62,7),r(6,`CONTINUOUS`),r(0,`LAYER`),r(2,`CONSTRUCTION`),r(70,0),r(62,8),r(6,`DASHED`),r(0,`ENDTAB`),r(0,`ENDSEC`),r(0,`SECTION`),r(2,`ENTITIES`);for(let n of ph(e,t)){let e=n.construction?`CONSTRUCTION`:`0`;if(n.kind===`line`)r(0,`LINE`),r(8,e),r(10,n.x1),r(20,n.y1),r(30,0),r(11,n.x2),r(21,n.y2),r(31,0);else if(n.kind===`circle`)r(0,`CIRCLE`),r(8,e),r(10,n.cx),r(20,n.cy),r(30,0),r(40,n.r);else if(n.kind===`arc`){let t=dh(n.a0,n.a1);t>=uh-1e-9?(r(0,`CIRCLE`),r(8,e),r(10,n.cx),r(20,n.cy),r(30,0),r(40,n.r)):t>0&&(r(0,`ARC`),r(8,e),r(10,n.cx),r(20,n.cy),r(30,0),r(40,n.r),r(50,vh(n.a0)),r(51,vh(n.a0+t)))}else if(n.kind===`poly`){if(!n.pts||n.pts.length<2)continue;r(0,`POLYLINE`),r(8,e),r(66,1),r(10,0),r(20,0),r(30,0),r(70,+!!n.closed);for(let[t,i]of n.pts)r(0,`VERTEX`),r(8,e),r(10,t),r(20,i),r(30,0);r(0,`SEQEND`),r(8,e)}}return r(0,`ENDSEC`),r(0,`EOF`),n.join(`\r
`)+`\r
`}var bh=`penguin-cad/autosave-v1`,xh=(e,t)=>e[0]===`_`?void 0:t,X=new class{#e=ar(pr(ym()));get _p(){return G(this.#e)}set _p(e){B(this.#e,e,!0)}#t=ar(0);get rev(){return G(this.#t)}set rev(e){B(this.#t,e,!0)}#n=ar(null);get result(){return G(this.#n)}set result(e){B(this.#n,e)}#r=ar(0);get resultRev(){return G(this.#r)}set resultRev(e){B(this.#r,e,!0)}#i=ar(!1);get ready(){return G(this.#i)}set ready(e){B(this.#i,e,!0)}#a=ar(``);get kernelError(){return G(this.#a)}set kernelError(e){B(this.#a,e,!0)}#o=ar(!1);get building(){return G(this.#o)}set building(e){B(this.#o,e,!0)}#s=ar(0);get buildMs(){return G(this.#s)}set buildMs(e){B(this.#s,e,!0)}#c=ar(null);get selId(){return G(this.#c)}set selId(e){B(this.#c,e,!0)}#l=ar(`model`);get mode(){return G(this.#l)}set mode(e){B(this.#l,e,!0)}#u=ar(null);get sketchId(){return G(this.#u)}set sketchId(e){B(this.#u,e,!0)}#d=ar(null);get rollback(){return G(this.#d)}set rollback(e){B(this.#d,e,!0)}#f=ar(pr([]));get toasts(){return G(this.#f)}set toasts(e){B(this.#f,e,!0)}#p=ar(!0);get showStart(){return G(this.#p)}set showStart(e){B(this.#p,e,!0)}#m=ar(!1);get dirty(){return G(this.#m)}set dirty(e){B(this.#m,e,!0)}#h=ar(``);get fileName(){return G(this.#h)}set fileName(e){B(this.#h,e,!0)}#g=ar(null);get pick(){return G(this.#g)}set pick(e){B(this.#g,e,!0)}#_=ar(pr({on:!1,axis:`Z`,offset:0,flip:!1}));get section(){return G(this.#_)}set section(e){B(this.#_,e,!0)}#v=ar(pr({ortho:!1,edges:!0,wire:!1,sketches:!0,grid:!0}));get viewOpts(){return G(this.#v)}set viewOpts(e){B(this.#v,e,!0)}#y=ar(0);get undoN(){return G(this.#y)}set undoN(e){B(this.#y,e,!0)}#b=ar(0);get redoN(){return G(this.#b)}set redoN(e){B(this.#b,e,!0)}#x=ar(null);get dialog(){return G(this.#x)}set dialog(e){B(this.#x,e,!0)}#S=ar({cx:0,cy:0,scale:4,w:800,h:600});get sketchView(){return G(this.#S)}set sketchView(e){B(this.#S,e)}#C=ar([]);get sketchRef(){return G(this.#C)}set sketchRef(e){B(this.#C,e)}#w=ar(null);get stats(){return G(this.#w)}set stats(e){B(this.#w,e)}#T=ar(`features`);get leftTab(){return G(this.#T)}set leftTab(e){B(this.#T,e,!0)}#E=ar({pts:[],text:``});get measure(){return G(this.#E)}set measure(e){B(this.#E,e)}#D=ar(null);get viewCmd(){return G(this.#D)}set viewCmd(e){B(this.#D,e)}fsa=Cm();#O=ar(`select`);get sketchTool(){return G(this.#O)}set sketchTool(e){B(this.#O,e,!0)}#k=ar(pr([]));get sketchSel(){return G(this.#k)}set sketchSel(e){B(this.#k,e,!0)}#A=ar(!0);get snapOn(){return G(this.#A)}set snapOn(e){B(this.#A,e,!0)}#j=ar(!0);get autoCon(){return G(this.#j)}set autoCon(e){B(this.#j,e,!0)}#M=ar(!0);get showConstraints(){return G(this.#M)}set showConstraints(e){B(this.#M,e,!0)}#N=ar(6);get polySides(){return G(this.#N)}set polySides(e){B(this.#N,e,!0)}#P=ar(6);get cornerR(){return G(this.#P)}set cornerR(e){B(this.#P,e,!0)}#F=ar(3);get filletR(){return G(this.#F)}set filletR(e){B(this.#F,e,!0)}#I=ar(`auto`);get dimMode(){return G(this.#I)}set dimMode(e){B(this.#I,e,!0)}#L=ar(null);get solveInfo(){return G(this.#L)}set solveInfo(e){B(this.#L,e)}_undo=[];_redo=[];_lastKey=null;_lastT=0;_rbTimer=null;_asTimer=null;_handle=null;_warnedAutosave=!1;get project(){return this.rev,this._p}get features(){return this.rev,this._p.features}get params(){return this.rev,this._p.params}get scope(){return this.resultRev,this.result?this.result.scope:{}}get demos(){return bm}featureById(e){return this._p.features.find(t=>t.id===e)||null}featureIndex(e){return this._p.features.findIndex(t=>t.id===e)}get selected(){return this.rev,this.selId?this.featureById(this.selId):null}get sketch(){return this.rev,this.sketchId?this.featureById(this.sketchId):null}statusOf(e){return this.resultRev,this.result?.status[e]||null}sketchInfo(e){return this.resultRev,this.result?.sk[e]||null}async init(){try{this.hasAutosave=!!localStorage.getItem(bh)}catch{}try{await dd(),this.ready=!0}catch(e){console.error(e),this.kernelError=e&&e.message||String(e),this.toast(`Could not load the solid kernel (WebAssembly): `+this.kernelError,`error`,2e4);return}try{localStorage.getItem(bh)&&(this.hasAutosave=!0)}catch{}return this.doRebuild(),!1}#R=ar(!1);get hasAutosave(){return G(this.#R)}set hasAutosave(e){B(this.#R,e,!0)}continueAutosave(){try{let e=localStorage.getItem(bh);return e?(this.loadProject(JSON.parse(e),`autosave`),this.showStart=!1,!0):!1}catch(e){return this.toast(`Could not restore the autosave: `+e.message,`error`),!1}}toast(e,t=`info`,n=4200){let r=Math.random().toString(36).slice(2);this.toasts=[...this.toasts,{id:r,msg:e,kind:t}],t===`error`&&console.warn(`[toast]`,e),setTimeout(()=>{this.toasts=this.toasts.filter(e=>e.id!==r)},t===`error`?Math.max(n,9e3):n)}_snap(){return JSON.stringify(this._p,xh)}pushUndo(){this._undo.push(this._snap()),this._undo.length>200&&this._undo.shift(),this._redo=[],this.undoN=this._undo.length,this.redoN=0}edit(e,t){let n=performance.now();e&&e===this._lastKey&&n-this._lastT<1500||this.pushUndo(),this._lastKey=e,this._lastT=n,t(this._p),this.touch()}commit(e){this.pushUndo(),this._lastKey=null,e(this._p),this.touch()}touch({rebuild:e=!0,delay:t=60}={}){this.rev++,this.dirty=!0,e&&this.scheduleRebuild(t),this._autosaveSoon()}_restore(e){this._p=JSON.parse(e);for(let e of this._p.features)e.type===`sketch`&&am(e);this.mode===`sketch`&&!this.sketch&&this.exitSketch(),this.selId&&!this.featureById(this.selId)&&(this.selId=null),this.rev++,this.dirty=!0,this.doRebuild(),this._autosaveSoon()}undo(){this._undo.length?(this._redo.push(this._snap()),this._restore(this._undo.pop()),this.undoN=this._undo.length,this.redoN=this._redo.length,this._lastKey=null):this.toast(`Nothing to undo`)}redo(){this._redo.length?(this._undo.push(this._snap()),this._restore(this._redo.pop()),this.undoN=this._undo.length,this.redoN=this._redo.length,this._lastKey=null):this.toast(`Nothing to redo`)}scheduleRebuild(e=60){clearTimeout(this._rbTimer),this._rbTimer=setTimeout(()=>this.doRebuild(),e)}doRebuild(){if(clearTimeout(this._rbTimer),!this.ready)return;this.building=!0;let e=this.rollback,t;this.mode===`sketch`&&this.sketchId?e=this.featureIndex(this.sketchId)+1:this.pick&&this.pick.kind===`edges`&&(e=Math.max(0,this.featureIndex(this.pick.featId)));try{t=fm(this._p,{rollback:e??void 0})}catch(e){console.error(e),this.toast(`Rebuild failed: `+(e.message||e),`error`),this.building=!1;return}let n=this.result;this.result=t,this.buildMs=t.ms;try{this.stats=mm(t)}catch{this.stats=null}this.mode===`sketch`&&(this._computeSketchRef(t),this.solveInfo=t.sk[this.sketchId]?.solve||null),this.resultRev++,this.building=!1,n&&setTimeout(()=>pm(n),250)}_computeSketchRef(e){let t=e.sk[this.sketchId],n=[];if(t){let r=t.frame,i=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],a=[r.x[0],r.y[0],r.n[0],0,r.x[1],r.y[1],r.n[1],0,r.x[2],r.y[2],r.n[2],0,-i(r.x,r.o),-i(r.y,r.o),-i(r.n,r.o),1];for(let t of e.bodies)try{let e=t.m.transform(a),r=e.slice(0);for(let e of r.toPolygons())n.push(e.map(e=>[e[0],e[1]]));r.delete(),e.delete()}catch(e){console.warn(`sketch ref`,e)}}this.sketchRef=n}loadProject(e,t=``,n=null){if(!e||e.app!==`penguin-cad`||!Array.isArray(e.features))throw Error(`Not a Penguin CAD project file`);e.params=e.params||[];for(let t of e.features)t.type===`sketch`&&am(t);this._p=e,this._undo=[],this._redo=[],this.undoN=0,this.redoN=0,this.selId=null,this.mode=this.mode===`sketch`?`model`:this.mode,this.sketchId=null,this.mode=`model`,this.rollback=null,this.pick=null,this.section={...this.section,on:!1},this.measure={pts:[],text:``},this.fileName=t,this._handle=n,this.dirty=!1,this.rev++,this.doRebuild(),this.viewCmd={name:`fit`,t:performance.now()},this.showStart=!1}newProject(){this.loadProject(ym(`Untitled`),``),this.toast(`New empty project. Start with Sketch ▸ a plane.`)}loadDemo(e){let t=xm(e);this.loadProject(t,``),this.viewCmd={name:`iso`,t:performance.now()},this.toast(`Opened demo “${t.name}”. Try changing a value in the Parameters tab.`)}async saveProject(e=!1){let t=JSON.stringify(this._p,xh,1),n=(this._p.name||`project`).replace(/[^\w\- ]+/g,``).trim()||`project`;try{let r=await wm(n+`.pcad`,t,`application/json`,{handle:e?null:this._handle,forcePicker:e,types:[{description:`Penguin CAD project`,accept:{"application/json":[`.pcad`]}}]});if(!r)return;this._handle=r.handle||null,this.fileName=r.name,this.dirty=!1,r.method===`download`?this.toast(`Saved “${r.name}” to your Downloads. ${this.fsa.ok?``:this.fsa.reason}`,`info`,7e3):this.toast(`Saved “${r.name}”.`)}catch(e){this.toast(`Save failed: `+(e.message||e),`error`)}}async openProject(){try{let e=await Tm();if(!e)return;this.loadProject(JSON.parse(e.text),e.name,e.handle||null),this.toast(`Opened “${e.name}”.`)}catch(e){this.toast(`Could not open that file: `+(e.message||e),`error`)}}loadFromText(e,t=`file`){try{return this.loadProject(JSON.parse(e),t),!0}catch(e){return this.toast(`Could not open that file: `+e.message,`error`),!1}}_autosaveSoon(){clearTimeout(this._asTimer),this._asTimer=setTimeout(()=>{try{localStorage.setItem(bh,this._snap())}catch(e){this._warnedAutosave||(this._warnedAutosave=!0,this.toast(`Autosave is unavailable in this browser (`+(e.name||`storage error`)+`). Use File ▸ Save.`,`error`))}},800)}_meshes(){return!this.result||!this.result.bodies.length?[]:this.result.bodies.map(e=>({...lm(e.m),name:e.name||e.id}))}async exportModel(e){let t=this._meshes();if(!t.length){this.toast(`Nothing to export: the model has no solid body yet.`,`error`);return}let n=(this._p.name||`model`).replace(/[^\w\- ]+/g,``).trim()||`model`;try{let r,i,a;e===`stl`?(r=rh(t,{binary:!0,name:n}),i=`stl`,a=`model/stl`):e===`obj`?(r=ih(t,{name:n}),i=`obj`,a=`text/plain`):(r=lh(t,{name:n}),i=`step`,a=`application/step`);let o=await wm(`${n}.${i}`,r,a,{forcePicker:!0,types:[{description:i.toUpperCase(),accept:{[a]:[`.`+i]}}]});o&&this.toast(`Exported ${o.name} (${t.reduce((e,t)=>e+t.indices.length/3,0)} triangles${e===`step`?`, faceted B-rep`:``}).`)}catch(e){this.toast(`Export failed: `+(e.message||e),`error`)}}currentSketchFeature(){if(this.sketch)return this.sketch;let e=this.selected;if(e&&e.type===`sketch`)return e;let t=this._p.features.filter(e=>e.type===`sketch`);return t[t.length-1]||null}async exportSketch(e){let t=this.currentSketchFeature();if(!t){this.toast(`Select or create a sketch to export it as SVG/DXF.`,`error`);return}let n=rp(t,{construction:!0});if(!n.length){this.toast(`This sketch is empty.`,`error`);return}let r=(t.name||`sketch`).replace(/[^\w\- ]+/g,``).trim()||`sketch`;try{let i=e===`svg`?gh(n,{title:t.name}):yh(n),a=e===`svg`?`image/svg+xml`:`application/dxf`,o=await wm(`${r}.${e}`,i,a,{forcePicker:!0,types:[{description:e.toUpperCase(),accept:{[a]:[`.`+e]}}]});o&&this.toast(`Exported sketch “${t.name}” as ${o.name}.`)}catch(e){this.toast(`Export failed: `+(e.message||e),`error`)}}nextName(e){return`${e} ${this._p.features.filter(t=>(t.name||``).startsWith(e)).length+1}`}addFeature(e,{select:t=!0}={}){return this.commit(t=>{this.rollback==null?t.features.push(e):(t.features.splice(this.rollback,0,e),this.rollback+=1)}),t&&(this.selId=e.id),e}addSketch(e){let t={id:gm(`sk`),type:`sketch`,name:this.nextName(`Sketch`),plane:e,entities:[],constraints:[]};return am(t),this.addFeature(t),this.enterSketch(t.id),t}addSketchOnStd(e){return this.addSketch({kind:`std`,name:e,offset:`0`})}addSketchOnFace(e){let t=im(e.normal,e.centroid);return this.addSketch({kind:`face`,frame:t,attach:{n:e.normal.slice(),c:e.centroid.slice()},offset:`0`})}startSketchOnFace(){this.pick={kind:`face`,hint:`Click a flat face of the model to sketch on it (Esc to cancel)`,cb:e=>{this.pick=null,this.addSketchOnFace(e)}}}enterSketch(e){this.mode=`sketch`,this.sketchId=e,this.selId=e,this.pick=null,this.doRebuild()}exitSketch(){this.mode===`sketch`&&(this.mode=`model`,this.sketchId=null,this.sketchRef=[],this.doRebuild())}profileSketchCandidate(){let e=this.selected;if(e&&e.type===`sketch`)return e;let t=new Set(this._p.features.filter(e=>e.sketch).map(e=>e.sketch)),n=this._p.features.filter(e=>e.type===`sketch`);return[...n].reverse().find(e=>!t.has(e.id))||n[n.length-1]||null}addExtrude(e=null){let t=this.profileSketchCandidate();if(!t){this.toast(`Create a sketch with a closed profile first (Sketch menu).`,`error`);return}let n=(this.result?.bodies.length||0)>0,r=e||(n?`join`:`new`),i={id:gm(`ex`),type:`extrude`,name:this.nextName(r===`cut`?`Cut`:`Extrude`),sketch:t.id,regions:`all`,dist:`10`,dist2:`0`,mode:`one`,reverse:!1,taper:`0`,op:r,target:`all`};this.addFeature(i)}addRevolve(e=null){let t=this.profileSketchCandidate();if(!t){this.toast(`Create a sketch with a closed profile first (Sketch menu).`,`error`);return}let n=(this.result?.bodies.length||0)>0,r={id:gm(`rv`),type:`revolve`,name:this.nextName(`Revolve`),sketch:t.id,regions:`all`,axis:`AY`,angle:`360`,reverse:!1,op:e||(n?`join`:`new`),target:`all`};this.addFeature(r)}addFillet(e=`fillet`){if(!this.result?.bodies.length){this.toast(`Create a solid first.`,`error`);return}let t={id:gm(`fi`),type:`fillet`,name:this.nextName(e===`chamfer`?`Chamfer`:`Fillet`),target:`all`,mode:e,size:`1`,edges:[]};this.addFeature(t),this.beginEdgePick(t.id)}beginEdgePick(e){this.pick={kind:`edges`,featId:e,hint:`Click edges to add/remove them. Edges are shown before this feature is applied. Done to finish.`},this.doRebuild()}toggleEdge(e,t){this.edit(`edge`+e,n=>{let r=n.features.find(t=>t.id===e);if(!r)return;let i=r.edges.findIndex(e=>Math.hypot(e.p[0]-t.p[0],e.p[1]-t.p[1],e.p[2]-t.p[2])<.05&&Math.abs(e.len-t.len)<.05);i>=0?r.edges.splice(i,1):r.edges.push(t)})}geometryFeatures(){return this._p.features.filter(e=>(e.type===`extrude`||e.type===`revolve`)&&!e.suppressed)}addPattern(e=`linear`){let t=this.geometryFeatures().slice(-1)[0];if(!t){this.toast(`Pattern needs an extrude/revolve feature to repeat.`,`error`);return}let n={id:gm(`pa`),type:`pattern`,name:this.nextName(e===`linear`?`Linear pattern`:`Circular pattern`),kind:e,source:t.id,dir:e===`linear`?`X`:`Z`,count:`3`,spacing:`20`,count2:`1`,spacing2:`20`,dir2:`Y`,cx:`0`,cy:`0`,cz:`0`,angle:`360`};this.addFeature(n)}addMirror(){let e=this.geometryFeatures().slice(-1)[0];if(!e&&!this.result?.bodies.length){this.toast(`Create a solid first.`,`error`);return}let t={id:gm(`mi`),type:`mirror`,name:this.nextName(`Mirror`),source:e?e.id:`body`,plane:`YZ`,offset:`0`,target:`all`};this.addFeature(t)}addMove(){if(!this.result?.bodies.length){this.toast(`Create a solid first.`,`error`);return}let e={id:gm(`mv`),type:`move`,name:this.nextName(`Move body`),target:this.result.bodies[this.result.bodies.length-1].id,tx:`0`,ty:`0`,tz:`20`,rx:`0`,ry:`0`,rz:`0`};this.addFeature(e)}deleteFeature(e){let t=this.featureById(e);if(!t)return;let n=this._p.features.filter(t=>t.sketch===e||t.source===e);this.commit(t=>{t.features=t.features.filter(t=>t.id!==e)}),this.selId===e&&(this.selId=null),this.sketchId===e&&this.exitSketch(),this.rollback!=null&&(this.rollback=Math.min(this.rollback,this._p.features.length)),n.length&&this.toast(`Deleted “${t.name}”. ${n.length} later feature(s) referenced it and now show an error.`,`info`,6e3)}toggleSuppress(e){this.commit(t=>{let n=t.features.find(t=>t.id===e);n&&(n.suppressed=!n.suppressed)})}toggleHide(e){this.edit(`hide`+e,t=>{let n=t.features.find(t=>t.id===e);n&&(n.hidden=!n.hidden)})}moveFeature(e,t){let n=this.featureIndex(e),r=n+t;n<0||r<0||r>=this._p.features.length||this.commit(e=>{let[t]=e.features.splice(n,1);e.features.splice(r,0,t)})}duplicateFeature(e){let t=this.featureById(e);if(!t||t.type===`sketch`){this.toast(`Only non-sketch features can be duplicated.`);return}let n=JSON.parse(JSON.stringify(t,xh));n.id=gm(t.type.slice(0,2)),n.name=t.name+` copy`,this.addFeature(n)}setRollback(e){this.rollback=e,this.doRebuild()}rename(e,t){this.edit(`rename`+e,n=>{let r=n.features.find(t=>t.id===e);r&&t.trim()&&(r.name=t.trim())})}addParam(){this.commit(e=>{let t=1;for(;e.params.some(e=>e.name===`p`+t);)t++;e.params.push({name:`p`+t,expr:`10`,note:``})})}deleteParam(e){this.commit(t=>{t.params.splice(e,1)})}toggleMeasure(){this.pick?.kind===`measure`?(this.cancelPick(),this.measure={pts:[],text:``}):(this.measure={pts:[],text:``},this.pick={kind:`measure`,mode:`point`,hint:`Click two points (vertices snap) to measure`})}toggleSection(){let e=!this.section.on,t=this.section.offset;if(e&&this.stats){let e={X:0,Y:1,Z:2}[this.section.axis];t=+((this.stats.min[e]+this.stats.max[e])/2).toFixed(2)}this.section={...this.section,on:e,offset:t}}view(e){this.viewCmd={name:e,t:performance.now()}}cancelPick(){if(!this.pick)return;let e=this.pick.kind===`edges`;this.pick=null,e&&this.doRebuild()}sketchApply(e,t=null){let n=this.sketch;n&&this.edit(t,()=>{e(n),this.solveInfo=dm(n,this.scope,[])})}sketchLive(e){let t=this.sketch;if(!t)return;let n=e(t);this.solveInfo=dm(t,this.scope,[],n&&n.drag?{drag:n.drag}:void 0),this.rev++}dimConstraints(e){return e.constraints.filter(sm)}m4=nm};typeof window<`u`&&(window.__app=X);var Sh=bc(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>`);function Ch(e,t){let n=ed(t,`size`,3,18),r={sketch:`<path d="M4 20l1-4 11-11 3 3L8 19z"/><path d="M14 7l3 3"/>`,extrude:`<path d="M5 17l7 3 7-3V9l-7 3-7-3z"/><path d="M5 9l7-3 7 3"/><path d="M12 12v8"/><path d="M12 2v4M10 4l2-2 2 2"/>`,revolve:`<ellipse cx="12" cy="14" rx="7" ry="3"/><path d="M5 14V8c0-1.7 3.1-3 7-3s7 1.3 7 3v6"/><path d="M12 2v20" stroke-dasharray="2 2"/>`,cut:`<path d="M4 9l8-4 8 4v7l-8 4-8-4z"/><path d="M9 12h6M12 9v6" transform="rotate(45 12 12)"/>`,fillet:`<path d="M4 20V10a6 6 0 016-6h10"/><path d="M4 20h16"/><path d="M20 4v16" stroke-dasharray="2 3"/>`,chamfer:`<path d="M4 20V11l7-7h9"/><path d="M4 20h16V4" stroke-dasharray="2 3"/>`,patternL:`<rect x="3" y="9" width="5" height="6" rx="1"/><rect x="10" y="9" width="5" height="6" rx="1" stroke-dasharray="2 2"/><rect x="17" y="9" width="4" height="6" rx="1" stroke-dasharray="2 2"/>`,patternC:`<circle cx="12" cy="12" r="8" stroke-dasharray="2 3"/><circle cx="12" cy="4" r="2"/><circle cx="19" cy="14" r="2"/><circle cx="6" cy="15" r="2"/>`,mirror:`<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 17h5z"/><path d="M15 7l5 10h-5z" stroke-dasharray="2 2"/>`,move:`<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>`,section:`<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M3 13h18" stroke="#ff9f1c"/>`,measure:`<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>`,fit:`<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="9" y="9" width="6" height="6"/>`,iso:`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>`,ortho:`<rect x="5" y="5" width="14" height="14"/><path d="M5 5l3-2h11l-3 2M19 5l-3 2M19 19V8"/>`,wire:`<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>`,edges:`<path d="M4 8l8-4 8 4v8l-8 4-8-4z" fill="currentColor" fill-opacity=".25"/><path d="M4 8l8 4 8-4M12 12v8"/>`,grid:`<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>`,undo:`<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>`,redo:`<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>`,select:`<path d="M5 3l14 8-6 2 4 7-3 1-4-7-5 4z"/>`,line:`<path d="M5 19L19 5"/><circle cx="5" cy="19" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/>`,rect:`<rect x="4" y="6" width="16" height="12"/>`,rectc:`<rect x="4" y="6" width="16" height="12"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>`,rrect:`<rect x="4" y="6" width="16" height="12" rx="4"/>`,circle:`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>`,arc:`<path d="M4 18A10 10 0 0120 18"/><circle cx="4" cy="18" r="1.8" fill="currentColor"/><circle cx="20" cy="18" r="1.8" fill="currentColor"/>`,spline:`<path d="M3 17C7 3 10 21 14 9s5-2 7-4"/>`,slot:`<rect x="3" y="8" width="18" height="8" rx="4"/>`,polygon:`<path d="M12 3l8 6-3 10H7L4 9z"/>`,point:`<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/>`,dim:`<path d="M4 8v8M20 8v8M4 12h16M4 12l3-2v4zM20 12l-3-2v4z" fill="currentColor"/>`,coincident:`<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M3 20L12 12M21 4L12 12"/>`,horizontal:`<path d="M3 12h18"/><path d="M6 8v8M18 8v8" stroke-dasharray="1 3"/>`,vertical:`<path d="M12 3v18"/><path d="M8 6h8M8 18h8" stroke-dasharray="1 3"/>`,parallel:`<path d="M7 20L13 4M13 20L19 4"/>`,perpendicular:`<path d="M4 20h16M12 20V5"/><path d="M12 15h5v5"/>`,tangent:`<circle cx="12" cy="15" r="6"/><path d="M2 9h20"/>`,equal:`<path d="M5 9h14M5 15h14"/>`,symmetric:`<path d="M12 2v20" stroke-dasharray="2 2"/><path d="M7 7l-4 5 4 5zM17 7l4 5-4 5z"/>`,midpoint:`<path d="M3 19L21 5"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M12 4v5" stroke-dasharray="1 2"/>`,pointon:`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="4" r="2.2" fill="currentColor"/>`,concentric:`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>`,fix:`<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>`,construction:`<path d="M3 19L21 5" stroke-dasharray="3 3"/>`,finish:`<path d="M4 12l5 5L20 6"/>`,eye:`<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>`,eyeoff:`<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" opacity=".4"/><path d="M4 4l16 16"/>`,trash:`<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>`,up:`<path d="M6 15l6-6 6 6"/>`,down:`<path d="M6 9l6 6 6-6"/>`,copy:`<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>`,plus:`<path d="M12 5v14M5 12h14"/>`,x:`<path d="M6 6l12 12M18 6L6 18"/>`,folder:`<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>`,save:`<path d="M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>`,download:`<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>`,help:`<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5"/>`,link:`<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1"/>`,face:`<path d="M4 15l8-4 8 4-8 4z" fill="currentColor" fill-opacity=".3"/><path d="M4 15v3l8 4 8-4v-3"/><path d="M12 11V3M9 6l3-3 3 3"/>`,body:`<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>`,param:`<path d="M5 5l6 14M5 19L11 5" opacity="0"/><path d="M8 4c-2 0-3 1-3 3v2c0 1.5-1 3-2 3 1 0 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 3 2 3-1 0-2 1.5-2 3v2c0 2-1 3-3 3"/><circle cx="12" cy="12" r="1" fill="currentColor"/>`};var i=Sh();Tl(i,()=>r[t.name]||``,!0),P(i),W(()=>{hu(i,`width`,n()),hu(i,`height`,n())}),J(e,i)}var wh=bc(`<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#10324a"></rect><path d="M8 52h48" stroke="#4fc3f7" stroke-width="2" stroke-dasharray="4 3"></path><ellipse cx="32" cy="35" rx="16" ry="20" fill="#18212b"></ellipse><ellipse cx="32" cy="39" rx="10.5" ry="14.5" fill="#f4f7fa"></ellipse><circle cx="26.5" cy="24" r="3.2" fill="#f4f7fa"></circle><circle cx="37.5" cy="24" r="3.2" fill="#f4f7fa"></circle><circle cx="26.5" cy="24.4" r="1.4" fill="#111"></circle><circle cx="37.5" cy="24.4" r="1.4" fill="#111"></circle><path d="M27.5 29h9L32 35.5z" fill="#ffa726"></path><path d="M13 38c-5 4-6 10-4 14 3-1 6-5 7-10z" fill="#18212b"></path><path d="M51 38c5 4 6 10 4 14-3-1-6-5-7-10z" fill="#18212b"></path><path d="M24 56l4-3 4 3 4-3 4 3" stroke="#ffa726" stroke-width="2.4" fill="none" stroke-linecap="round"></path></svg>`);function Th(e,t){let n=ed(t,`size`,3,28);var r=wh();W(()=>{hu(r,`width`,n()),hu(r,`height`,n())}),J(e,r)}var Eh=q(`<div class="sp svelte-1b4sr40"></div>`),eg=q(`<button role="menuitem" class="svelte-1b4sr40"><span class="ck svelte-1b4sr40"> </span><span class="lb"> </span><span class="kb svelte-1b4sr40"> </span></button>`),tg=q(`<div class="dd svelte-1b4sr40" role="menu"></div>`),ng=q(`<div class="m svelte-1b4sr40"><button aria-haspopup="menu"> </button> <!></div>`),rg=q(`<span class="dot svelte-1b4sr40" title="Unsaved changes">●</span>`),ig=q(`<header class="top svelte-1b4sr40"><a class="brand svelte-1b4sr40" href="./" title="Penguin CAD"><!><b class="svelte-1b4sr40">Penguin CAD</b></a> <nav class="mb svelte-1b4sr40" aria-label="Main menu"></nav> <div class="title svelte-1b4sr40"><input aria-label="Project name" spellcheck="false" class="svelte-1b4sr40"/> <!></div> <div class="right svelte-1b4sr40"><button class="ib svelte-1b4sr40" title="Undo (Ctrl+Z)" aria-label="Undo"><!></button> <button class="ib svelte-1b4sr40" title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><!></button> <button class="ib svelte-1b4sr40" title="Save (Ctrl+S)" aria-label="Save"><!></button> <button class="ib svelte-1b4sr40" title="Open (Ctrl+O)" aria-label="Open"><!></button> <button class="ib svelte-1b4sr40" title="Keyboard shortcuts (?)" aria-label="Help"><!></button> <a class="suite svelte-1b4sr40" href="../../" title="Back to the Penguin Suite hub"><!> Penguin Suite</a></div></header>`);function ag(e,t){rt(t,!0);let n=ar(null),r=()=>X.mode===`sketch`,i=z(()=>[[`File`,[{l:`New project`,k:`Ctrl+N`,a:()=>X.newProject()},{l:`Open…`,k:`Ctrl+O`,a:()=>X.openProject()},{l:`Save`,k:`Ctrl+S`,a:()=>X.saveProject(!1)},{l:`Save as…`,k:`Ctrl+Shift+S`,a:()=>X.saveProject(!0)},{sep:1},{l:`Export STL (binary)…`,a:()=>X.exportModel(`stl`)},{l:`Export OBJ…`,a:()=>X.exportModel(`obj`)},{l:`Export STEP (faceted)…`,a:()=>X.exportModel(`step`)},{l:`Export sketch as SVG…`,a:()=>X.exportSketch(`svg`)},{l:`Export sketch as DXF…`,a:()=>X.exportSketch(`dxf`)},{sep:1},{l:`Start screen`,a:()=>X.showStart=!0}]],[`Edit`,[{l:`Undo`,k:`Ctrl+Z`,a:()=>X.undo(),d:X.undoN===0},{l:`Redo`,k:`Ctrl+Shift+Z`,a:()=>X.redo(),d:X.redoN===0},{sep:1},{l:`Delete selected feature`,k:`Del`,a:()=>X.selId&&X.deleteFeature(X.selId),d:!X.selId||r()},{l:`Duplicate feature`,a:()=>X.selId&&X.duplicateFeature(X.selId),d:!X.selId||r()},{l:`Add parameter`,a:()=>{X.leftTab=`params`,X.addParam()}}]],[`Insert`,[{l:`Sketch on Top plane (XY)`,a:()=>X.addSketchOnStd(`XY`),d:r()},{l:`Sketch on Front plane (XZ)`,a:()=>X.addSketchOnStd(`XZ`),d:r()},{l:`Sketch on Right plane (YZ)`,a:()=>X.addSketchOnStd(`YZ`),d:r()},{l:`Sketch on a model face…`,a:()=>X.startSketchOnFace(),d:r()},{sep:1},{l:`Extrude`,k:`E`,a:()=>X.addExtrude(),d:r()},{l:`Cut-extrude`,k:`C`,a:()=>X.addExtrude(`cut`),d:r()},{l:`Revolve`,k:`R`,a:()=>X.addRevolve(),d:r()},{l:`Fillet`,k:`F`,a:()=>X.addFillet(`fillet`),d:r()},{l:`Chamfer`,k:`H`,a:()=>X.addFillet(`chamfer`),d:r()},{sep:1},{l:`Linear pattern`,k:`P`,a:()=>X.addPattern(`linear`),d:r()},{l:`Circular pattern`,a:()=>X.addPattern(`circular`),d:r()},{l:`Mirror`,a:()=>X.addMirror(),d:r()},{l:`Move body`,a:()=>X.addMove(),d:r()}]],[`View`,[{l:`Isometric`,k:`7`,a:()=>X.view(`iso`)},{l:`Front`,k:`1`,a:()=>X.view(`front`)},{l:`Back`,k:`2`,a:()=>X.view(`back`)},{l:`Left`,k:`3`,a:()=>X.view(`left`)},{l:`Right`,k:`4`,a:()=>X.view(`right`)},{l:`Top`,k:`5`,a:()=>X.view(`top`)},{l:`Bottom`,k:`6`,a:()=>X.view(`bottom`)},{l:`Fit all`,k:`Z`,a:()=>X.view(`fit`)},{sep:1},{l:`Orthographic camera`,k:`O`,c:X.viewOpts.ortho,a:()=>X.viewOpts.ortho=!X.viewOpts.ortho},{l:`Show edges`,c:X.viewOpts.edges,a:()=>X.viewOpts.edges=!X.viewOpts.edges},{l:`Wireframe`,c:X.viewOpts.wire,a:()=>X.viewOpts.wire=!X.viewOpts.wire},{l:`Ground grid`,c:X.viewOpts.grid,a:()=>X.viewOpts.grid=!X.viewOpts.grid},{l:`Show sketches`,c:X.viewOpts.sketches,a:()=>X.viewOpts.sketches=!X.viewOpts.sketches}]],[`Demos`,X.demos.map(e=>({l:e.title,a:()=>X.loadDemo(e.id)}))],[`Help`,[{l:`Keyboard shortcuts`,k:`?`,a:()=>X.dialog=`shortcuts`},{l:`About & file storage`,a:()=>X.dialog=`about`}]]]);function a(e){e.d||(B(n,null),e.a())}var o=ig();lc(`click`,gr,e=>{G(n)&&!e.target.closest?.(`.mb`)&&B(n,null)}),lc(`keydown`,gr,e=>{e.key===`Escape`&&B(n,null)});var s=V(o);Th(V(s),{size:26}),F(),P(s);var c=U(s,2);yl(c,21,()=>G(i),dl,(e,t)=>{let r=ut(()=>h(G(t),2)),i=()=>G(r)[0],o=()=>G(r)[1];var s=ng(),c=V(s),l=H(c,!0),u=U(c,2),d=e=>{var t=tg();yl(t,21,o,dl,(e,t)=>{var n=Sc(),r=Cr(n),i=e=>{J(e,Eh())},o=e=>{var n=eg(),r=V(n),i=H(r,!0),o=U(r),s=H(o,!0),c=H(U(o),!0);P(n),W(()=>{n.disabled=G(t).d,Y(i,G(t).c?`✓`:``),Y(s,G(t).l),Y(c,G(t).k||``)}),K(`click`,n,()=>a(G(t))),J(e,n)};nl(r,e=>{G(t).sep?e(i):e(o,-1)}),J(e,n)}),P(t),J(e,t)};nl(u,e=>{G(n)===i()&&e(d)}),P(s),W(()=>{El(c,1,rl([`mt`,{open:G(n)===i()}]),`svelte-1b4sr40`),hu(c,`aria-expanded`,G(n)===i()),Y(l,i())}),K(`click`,c,()=>B(n,G(n)===i()?null:i(),!0)),lc(`mouseenter`,c,()=>{G(n)&&B(n,i(),!0)}),J(e,s)}),P(c);var l=U(c,2),u=V(l);fu(u);var d=U(u,2),f=e=>{J(e,rg())};nl(d,e=>{X.dirty&&e(f)}),P(l);var p=U(l,2),m=V(p);Ch(V(m),{name:`undo`,size:17}),P(m);var g=U(m,2);Ch(V(g),{name:`redo`,size:17}),P(g);var _=U(g,2);Ch(V(_),{name:`save`,size:17}),P(_);var v=U(_,2);Ch(V(v),{name:`folder`,size:17}),P(v);var y=U(v,2);Ch(V(y),{name:`help`,size:17}),P(y);var b=U(y,2);Ch(V(b),{name:`link`,size:14}),F(),P(b),P(p),P(o),W(()=>{pu(u,X.project.name),m.disabled=X.undoN===0,g.disabled=X.redoN===0}),K(`input`,u,e=>X.edit(`pname`,t=>{t.name=e.currentTarget.value})),K(`click`,m,()=>X.undo()),K(`click`,g,()=>X.redo()),K(`click`,_,()=>X.saveProject(!1)),K(`click`,v,()=>X.openProject()),K(`click`,y,()=>X.dialog=`shortcuts`),J(e,o),it()}uc([`click`,`input`]);function og(e,t){let n=1,r=new Set(e.entities.map(e=>e.id).concat(e.constraints.map(e=>e.id)));for(n=(e._n||0)+1;r.has(t+n);)n++;return e._n=n,t+n}var sg=e=>e&&(e.type===`line`||e.type===`circle`||e.type===`arc`),cg=e=>e&&(e.type===`circle`||e.type===`arc`);function lg(e,t,n){let r=og(e,`p`);return e.entities.push({id:r,type:`point`,x:t,y:n}),r}function ug(e,t,n,r=!1){let i=og(e,`l`);return e.entities.push({id:i,type:`line`,a:t,b:n,...r?{construction:!0}:{}}),i}function dg(e,t,n,r=!1){let i=og(e,`c`);return e.entities.push({id:i,type:`circle`,c:t,r:n,...r?{construction:!0}:{}}),i}function fg(e,t,n,r){let i=og(e,`a`);return e.entities.push({id:i,type:`arc`,c:t,a:n,b:r}),i}function pg(e,t,n,r={}){let i=e.constraints.find(e=>e.type===t&&e.refs.length===n.length&&n.every((t,n)=>e.refs[n]===t)&&!r.expr);if(i)return i.id;let a=og(e,`k`);return e.constraints.push({id:a,type:t,refs:n,...r}),a}function mg(e,t,n,r,i){let a=[lg(e,t,n),lg(e,r,n),lg(e,r,i),lg(e,t,i)],o=[ug(e,a[0],a[1]),ug(e,a[1],a[2]),ug(e,a[2],a[3]),ug(e,a[3],a[0])];return pg(e,`horizontal`,[o[0]]),pg(e,`horizontal`,[o[2]]),pg(e,`vertical`,[o[1]]),pg(e,`vertical`,[o[3]]),{p:a,l:o}}function hg(e,t,n,r,i,a){r-t,i-n;let o=Math.min(t,r),s=Math.min(n,i),c=Math.max(t,r),l=Math.max(n,i);a=Math.min(a,(c-o)/2-.001,(l-s)/2-.001);let u=(t,n)=>lg(e,t,n),d=u(o+a,s),f=u(c-a,s),p=u(c,s+a),m=u(c,l-a),h=u(c-a,l),g=u(o+a,l),_=u(o,l-a),v=u(o,s+a),y=u(c-a,s+a),b=u(c-a,l-a),x=u(o+a,l-a),S=u(o+a,s+a),C=ug(e,d,f),w=ug(e,p,m),T=ug(e,h,g),E=ug(e,_,v),D=fg(e,y,f,p),O=fg(e,b,m,h),k=fg(e,x,g,_),A=fg(e,S,v,d);pg(e,`horizontal`,[C]),pg(e,`horizontal`,[T]),pg(e,`vertical`,[w]),pg(e,`vertical`,[E]);for(let[t,n]of[[C,D],[w,D],[w,O],[T,O],[T,k],[E,k],[E,A],[C,A]])pg(e,`tangent`,[t,n]);return pg(e,`equal`,[D,O]),pg(e,`equal`,[O,k]),pg(e,`equal`,[k,A]),{lines:[C,w,T,E]}}function gg(e,t,n,r,i,a){let o=r-t,s=i-n,c=Math.hypot(o,s)||1e-6,l=-s/c*a,u=o/c*a,d=lg(e,t,n),f=lg(e,r,i),p=lg(e,t+l,n+u),m=lg(e,t-l,n-u),h=lg(e,r-l,i-u),g=lg(e,r+l,i+u),_=ug(e,m,h),v=ug(e,g,p),y=fg(e,f,h,g),b=fg(e,d,p,m);for(let[t,n]of[[_,y],[_,b],[v,y],[v,b]])pg(e,`tangent`,[t,n]);return pg(e,`equal`,[b,y]),{lines:[_,v]}}function _g(e,t,n,r,i,a){let o=lg(e,t,n),s=Math.hypot(r-t,i-n)||1,c=Math.atan2(i-n,r-t),l=dg(e,o,s,!0),u=[];for(let r=0;r<a;r++)u.push(lg(e,t+s*Math.cos(c+Tf*r/a),n+s*Math.sin(c+Tf*r/a)));let d=u.map((t,n)=>ug(e,t,u[(n+1)%a]));u.forEach(t=>pg(e,`pointOn`,[t,l]));for(let t=1;t<a;t++)pg(e,`equal`,[d[0],d[t]]);return{lines:d,center:o}}function vg(e,t,n){let r=2*(e[0]*(t[1]-n[1])+t[0]*(n[1]-e[1])+n[0]*(e[1]-t[1]));if(Math.abs(r)<1e-9)return null;let i=e[0]**2+e[1]**2,a=t[0]**2+t[1]**2,o=n[0]**2+n[1]**2,s=(i*(t[1]-n[1])+a*(n[1]-e[1])+o*(e[1]-t[1]))/r,c=(i*(n[0]-t[0])+a*(e[0]-n[0])+o*(t[0]-e[0]))/r;return{cx:s,cy:c,r:Math.hypot(e[0]-s,e[1]-c)}}function yg(e,t,n){let r=Ef(e),i=r.get(t),a=e.entities.filter(e=>e.type===`line`&&(e.a===t||e.b===t));if(!i||a.length!==2)return`Click a corner where exactly two lines meet.`;let[o,s]=a.map(e=>{let n=r.get(e.a===t?e.b:e.a),a=n.x-i.x,o=n.y-i.y,s=Math.hypot(a,o);return{l:e,other:n,u:[a/s,o/s],len:s,atA:e.a===t}}),c=o.u[0]*s.u[0]+o.u[1]*s.u[1],l=Math.acos(Math.max(-1,Math.min(1,c)));if(l<.05||l>Math.PI-.05)return`Lines are (nearly) parallel.`;let u=n/Math.tan(l/2);if(u>o.len-1e-6||u>s.len-1e-6)return`Radius is too large for these lines.`;let d=[i.x+o.u[0]*u,i.y+o.u[1]*u],f=[i.x+s.u[0]*u,i.y+s.u[1]*u],p=[o.u[0]+s.u[0],o.u[1]+s.u[1]],m=Math.hypot(...p),h=n/Math.sin(l/2),g=[i.x+p[0]/m*h,i.y+p[1]/m*h],_=lg(e,d[0],d[1]),v=lg(e,f[0],f[1]),y=lg(e,g[0],g[1]);o.atA?o.l.a=_:o.l.b=_,s.atA?s.l.a=v:s.l.b=v;let b=(d[0]-g[0])*(f[1]-g[1])-(d[1]-g[1])*(f[0]-g[0])>0?fg(e,y,_,v):fg(e,y,v,_);return pg(e,`tangent`,[o.l.id,b]),pg(e,`tangent`,[s.l.id,b]),e.entities.some(e=>e.id!==t&&(e.a===t||e.b===t||e.c===t||e.pts&&e.pts.includes(t)))||bg(e,[t]),null}function bg(e,t){let n=new Set(t);for(let t of[...n])e.entities.find(e=>e.id===t)?.ref&&n.delete(t);let r=Ef(e),i=!0;for(;i;){i=!1;for(let t of e.entities){if(n.has(t.id)||t.ref)continue;let e=t.type===`line`?[t.a,t.b]:t.type===`circle`?[t.c]:t.type===`arc`?[t.c,t.a,t.b]:t.type===`spline`?t.pts:t.type===`gear`?[t.c]:[];t.type!==`point`&&(t.type===`circle`||t.type===`arc`||t.type===`line`)&&e.some(e=>n.has(e)&&r.get(e)?.type===`point`)&&(n.add(t.id),i=!0)}}let a=new Set;for(let t of e.entities)n.has(t.id)||t.type===`point`||(t.type===`line`?[t.a,t.b]:t.type===`circle`?[t.c]:t.type===`arc`?[t.c,t.a,t.b]:t.type===`spline`?t.pts:t.type===`gear`?[t.c]:[]).forEach(e=>a.add(e));for(let t of e.entities){if(!n.has(t.id)||t.type===`point`)continue;let e=t.type===`line`?[t.a,t.b]:t.type===`circle`?[t.c]:t.type===`arc`?[t.c,t.a,t.b]:t.type===`spline`?t.pts:t.type===`gear`?[t.c]:[];for(let t of e)!a.has(t)&&r.get(t)&&!r.get(t).ref&&n.add(t)}return e.entities=e.entities.filter(e=>!n.has(e.id)),e.constraints=e.constraints.filter(e=>!e.refs.some(e=>n.has(e))),n}var xg={coincident:`Coincident`,pointOn:`Point on curve`,horizontal:`Horizontal`,vertical:`Vertical`,parallel:`Parallel`,perpendicular:`Perpendicular`,collinear:`Collinear`,tangent:`Tangent`,equal:`Equal`,symmetric:`Symmetric`,midpoint:`Midpoint`,concentric:`Concentric`,fixed:`Fix`},Sg=e=>xg[e]||e;function Cg(e,t,n){let r=Ef(e),i=t.map(e=>r.get(e)).filter(Boolean),a=i.filter(e=>e.type===`point`),o=i.filter(e=>e.type===`line`),s=i.filter(cg),c=i.filter(sg),l=e=>({ok:!1,msg:e}),u=(t,n)=>pg(e,t,n),d=0;switch(n){case`coincident`:if(a.length<2)return l(`Select two points (click one, shift-click the other).`);for(let e=1;e<a.length;e++)u(`coincident`,[a[0].id,a[e].id]),d++;break;case`concentric`:if(s.length<2)return l(`Select two circles/arcs.`);u(`concentric`,[s[0].id,s[1].id]),d++;break;case`horizontal`:case`vertical`:if(o.length)o.forEach(e=>{u(n,[e.id]),d++});else if(a.length>=2)for(let e=1;e<a.length;e++)u(n,[a[0].id,a[e].id]),d++;else return l(`Select line(s) or two points.`);break;case`parallel`:case`perpendicular`:case`collinear`:if(o.length<2)return l(`Select two lines.`);for(let e=1;e<o.length;e++)u(n,[o[0].id,o[e].id]),d++;break;case`equal`:if(o.length>=2&&!s.length)for(let e=1;e<o.length;e++)u(`equal`,[o[0].id,o[e].id]),d++;else if(s.length>=2&&!o.length)for(let e=1;e<s.length;e++)u(`equal`,[s[0].id,s[e].id]),d++;else return l(`Select two lines, or two circles/arcs.`);break;case`tangent`:if(c.length!==2||c[0].type===`line`&&c[1].type===`line`)return l(`Select a line and a circle/arc, or two circles/arcs.`);u(`tangent`,[c[0].id,c[1].id]),d++;break;case`symmetric`:if(a.length===2&&o.length===1)u(`symmetric`,[a[0].id,a[1].id,o[0].id]),d++;else if(a.length===3)u(`symmetric`,[a[0].id,a[1].id,a[2].id]),d++;else return l(`Select two points and a mirror line (or three points: centre last).`);break;case`midpoint`:if(a.length!==1||o.length!==1)return l(`Select a point and a line.`);u(`midpoint`,[a[0].id,o[0].id]),d++;break;case`pointOn`:if(a.length!==1||c.length<1)return l(`Select a point and a line/circle/arc.`);u(`pointOn`,[a[0].id,c[0].id]),d++;break;case`fixed`:{let e=a.slice();if(!e.length)for(let t of i)(t.type===`line`?[t.a,t.b]:t.type===`circle`||t.type===`arc`?[t.c]:[]).forEach(t=>r.get(t)&&e.push(r.get(t)));if(!e.length)return l(`Select points or curves to fix.`);e.forEach(e=>{u(`fixed`,[e.id]),d++});break}default:return l(`Unknown constraint`)}return{ok:!0,msg:`${Sg(n)} applied`+(d>1?` ×${d}`:``)}}function wg(e){return e.type===`line`?[e.a,e.b]:e.type===`circle`?[e.c]:e.type===`arc`?[e.c,e.a,e.b]:e.type===`spline`?e.pts:e.type===`gear`?[e.c]:[]}var Tg=q(`<button><!><span class="svelte-r6mtbs"> </span></button>`),Eg=q(`<select class="mini svelte-r6mtbs" aria-label="Dimension mode" title="Dimension type for the next dimension"><option>Auto</option><option>Horizontal</option><option>Vertical</option><option>Radius</option><option>Diameter</option></select>`),e_=q(`<label class="num svelte-r6mtbs">sides <input type="number" min="3" max="32" class="svelte-r6mtbs"/></label>`),t_=q(`<label class="num svelte-r6mtbs">radius <input type="number" min="0.1" step="0.5" class="svelte-r6mtbs"/></label>`),n_=q(`<button class="rb ic svelte-r6mtbs"><!></button>`),r_=q(`<div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button class="rb svelte-r6mtbs" title="Fit sketch to window" aria-label="Fit"><!><span class="svelte-r6mtbs">Fit</span></button> <button class="rb finish svelte-r6mtbs" title="Finish sketch (Ctrl+Enter)" aria-label="Finish sketch" data-testid="finish-sketch"><!><span class="svelte-r6mtbs">Finish sketch</span></button></div> <div class="gl svelte-r6mtbs">Sketch</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"></div> <div class="gl svelte-r6mtbs">Draw</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button title="Dimension (D)" aria-label="Dimension" data-tool="dim"><!><span class="svelte-r6mtbs">Dimension</span></button> <!> <!> <!> <!></div> <div class="gl svelte-r6mtbs">Dimension</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp wide svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"></div> <div class="gl svelte-r6mtbs">Constraints <small class="svelte-r6mtbs">(select geometry, shift-click for several)</small></div></div>`,1),i_=q(`<div class="pm svelte-r6mtbs" role="menu"><button role="menuitem" class="svelte-r6mtbs">Top plane (XY)</button> <button role="menuitem" class="svelte-r6mtbs">Front plane (XZ)</button> <button role="menuitem" class="svelte-r6mtbs">Right plane (YZ)</button> <button role="menuitem" class="svelte-r6mtbs">On a model face…</button></div>`),a_=q(`<div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><div class="planewrap svelte-r6mtbs"><button class="rb svelte-r6mtbs" title="New sketch on a plane or face" aria-label="New sketch" data-testid="new-sketch"><!><span class="svelte-r6mtbs">Sketch ▾</span></button> <!></div> <button class="rb svelte-r6mtbs" title="Edit the selected sketch" aria-label="Edit sketch"><!><span class="svelte-r6mtbs">Edit sketch</span></button></div> <div class="gl svelte-r6mtbs">Sketch</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button class="rb svelte-r6mtbs" title="Extrude (E)" aria-label="Extrude"><!><span class="svelte-r6mtbs">Extrude</span></button> <button class="rb svelte-r6mtbs" title="Cut-extrude (C)" aria-label="Cut"><!><span class="svelte-r6mtbs">Cut</span></button> <button class="rb svelte-r6mtbs" title="Revolve (R)" aria-label="Revolve"><!><span class="svelte-r6mtbs">Revolve</span></button> <button class="rb svelte-r6mtbs" title="Fillet edges (F)" aria-label="Fillet"><!><span class="svelte-r6mtbs">Fillet</span></button> <button class="rb svelte-r6mtbs" title="Chamfer edges (H)" aria-label="Chamfer"><!><span class="svelte-r6mtbs">Chamfer</span></button></div> <div class="gl svelte-r6mtbs">Solid</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button class="rb svelte-r6mtbs" title="Linear pattern (P)" aria-label="Linear pattern"><!><span class="svelte-r6mtbs">Linear</span></button> <button class="rb svelte-r6mtbs" title="Circular pattern" aria-label="Circular pattern"><!><span class="svelte-r6mtbs">Circular</span></button> <button class="rb svelte-r6mtbs" title="Mirror" aria-label="Mirror"><!><span class="svelte-r6mtbs">Mirror</span></button> <button class="rb svelte-r6mtbs" title="Move / rotate a body" aria-label="Move body"><!><span class="svelte-r6mtbs">Move</span></button></div> <div class="gl svelte-r6mtbs">Pattern</div></div> <div class="sep svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button title="Section plane (X)" aria-label="Section"><!><span class="svelte-r6mtbs">Section</span></button> <button title="Measure (M)" aria-label="Measure"><!><span class="svelte-r6mtbs">Measure</span></button></div> <div class="gl svelte-r6mtbs">Inspect</div></div> <div class="spacer svelte-r6mtbs"></div> <div class="grp svelte-r6mtbs"><div class="btnrow svelte-r6mtbs"><button class="rb sm svelte-r6mtbs" title="Isometric (7)" aria-label="Isometric view"><!><span class="svelte-r6mtbs">Iso</span></button> <button class="rb sm svelte-r6mtbs" title="Front (1)" aria-label="Front view"><span class="big svelte-r6mtbs">F</span><span class="svelte-r6mtbs">Front</span></button> <button class="rb sm svelte-r6mtbs" title="Top (5)" aria-label="Top view"><span class="big svelte-r6mtbs">T</span><span class="svelte-r6mtbs">Top</span></button> <button class="rb sm svelte-r6mtbs" title="Right (4)" aria-label="Right view"><span class="big svelte-r6mtbs">R</span><span class="svelte-r6mtbs">Right</span></button> <button class="rb sm svelte-r6mtbs" title="Fit all (Z)" aria-label="Fit"><!><span class="svelte-r6mtbs">Fit</span></button> <button title="Orthographic / perspective (O)" aria-label="Orthographic"><!><span class="svelte-r6mtbs">Ortho</span></button> <button title="Wireframe" aria-label="Wireframe"><!><span class="svelte-r6mtbs">Wire</span></button></div> <div class="gl svelte-r6mtbs">View</div></div>`,1),o_=q(`<div class="ribbon svelte-r6mtbs" data-testid="ribbon"><!></div>`);function s_(e,t){rt(t,!0);let n=ar(!1),r=[[`select`,`Select`,`V`,`select`],[`line`,`Line`,`L`,`line`],[`rect`,`Rectangle`,`R`,`rect`],[`rectc`,`Centre rect`,``,`rectc`],[`rrect`,`Rounded rect`,``,`rrect`],[`circle`,`Circle`,`C`,`circle`],[`arc`,`3-pt arc`,`A`,`arc`],[`spline`,`Spline`,`S`,`spline`],[`slot`,`Slot`,`O`,`slot`],[`polygon`,`Polygon`,`G`,`polygon`],[`point`,`Point`,`P`,`point`],[`fillet`,`Corner fillet`,`F`,`fillet`]],i=[[`coincident`,`Coincident`,`coincident`],[`horizontal`,`Horizontal`,`horizontal`],[`vertical`,`Vertical`,`vertical`],[`parallel`,`Parallel`,`parallel`],[`perpendicular`,`Perpendicular`,`perpendicular`],[`tangent`,`Tangent`,`tangent`],[`equal`,`Equal`,`equal`],[`symmetric`,`Symmetric`,`symmetric`],[`midpoint`,`Midpoint`,`midpoint`],[`pointOn`,`Point on curve`,`pointon`],[`concentric`,`Concentric`,`concentric`],[`fixed`,`Fix`,`fix`]];function a(e){let t;if(X.sketchApply(n=>{t=Cg(n,X.sketchSel,e)}),!t.ok)X.toast(t.msg,`info`,3500),X.undo();else{let e=X.solveInfo;X.toast(t.msg+(e?.status===`conflict`?` — but it conflicts with existing constraints; undo with Ctrl+Z.`:``),e?.status===`conflict`?`error`:`info`,2200)}}function o(e){B(n,!1),X.addSketchOnStd(e)}var s=o_();lc(`click`,gr,e=>{G(n)&&!e.target.closest?.(`.planewrap`)&&B(n,!1)});var c=V(s),l=e=>{var t=r_(),n=Cr(t),o=V(n),s=V(o);Ch(V(s),{name:`fit`,size:20}),F(),P(s);var c=U(s,2);Ch(V(c),{name:`finish`,size:20}),F(),P(c),P(o),F(2),P(n);var l=U(n,4),u=V(l);yl(u,21,()=>r,dl,(e,t)=>{let n=ut(()=>h(G(t),4)),r=()=>G(n)[0],i=()=>G(n)[1],a=()=>G(n)[2],o=()=>G(n)[3];var s=Tg(),c=V(s);Ch(c,{get name(){return o()},size:20});var l=H(U(c),!0);P(s),W(()=>{El(s,1,rl([`rb`,{on:X.sketchTool===r()}]),`svelte-r6mtbs`),hu(s,`title`,i()+(a()?` (${a()})`:``)),hu(s,`aria-label`,i()),hu(s,`data-tool`,r()),Y(l,i())}),K(`click`,s,()=>X.sketchTool=r()),J(e,s)}),P(u),F(2),P(l);var d=U(l,4),f=V(d),p=V(f);Ch(V(p),{name:`dim`,size:20}),F(),P(p);var m=U(p,2),g=e=>{var t=Eg(),n=V(t);n.value=n.__value=`auto`;var r=U(n);r.value=r.__value=`h`;var i=U(r);i.value=i.__value=`v`;var a=U(i);a.value=a.__value=`r`;var o=U(a);o.value=o.__value=`d`,P(t),au(t),ou(t,()=>X.dimMode,e=>X.dimMode=e),J(e,t)};nl(m,e=>{X.sketchTool===`dim`&&e(g)});var _=U(m,2),v=e=>{var t=e_(),n=U(V(t));fu(n),P(t),yu(n,()=>X.polySides,e=>X.polySides=e),J(e,t)};nl(_,e=>{X.sketchTool===`polygon`&&e(v)});var y=U(_,2),b=e=>{var t=t_(),n=U(V(t));fu(n),P(t),yu(n,()=>X.filletR,e=>X.filletR=e),J(e,t)};nl(y,e=>{X.sketchTool===`fillet`&&e(b)});var x=U(y,2),S=e=>{var t=t_(),n=U(V(t));fu(n),P(t),yu(n,()=>X.cornerR,e=>X.cornerR=e),J(e,t)};nl(x,e=>{X.sketchTool===`rrect`&&e(S)}),P(f),F(2),P(d);var C=U(d,4),w=V(C);yl(w,21,()=>i,dl,(e,t)=>{let n=ut(()=>h(G(t),3)),r=()=>G(n)[0],i=()=>G(n)[1],o=()=>G(n)[2];var s=n_();Ch(V(s),{get name(){return o()},size:20}),P(s),W(()=>{hu(s,`title`,i()+` — select geometry first`),hu(s,`aria-label`,i()),hu(s,`data-constraint`,r())}),K(`click`,s,()=>a(r())),J(e,s)}),P(w),F(2),P(C),W(()=>El(p,1,rl([`rb`,{on:X.sketchTool===`dim`}]),`svelte-r6mtbs`)),K(`click`,s,()=>X.sketchTool=`fit`),K(`click`,c,()=>X.exitSketch()),K(`click`,p,()=>X.sketchTool=`dim`),J(e,t)},u=e=>{var t=a_(),r=Cr(t),i=V(r),a=V(i),s=V(a);Ch(V(s),{name:`sketch`,size:22}),F(),P(s);var c=U(s,2),l=e=>{var t=i_(),r=V(t),i=U(r,2),a=U(i,2),s=U(a,2);P(t),K(`click`,r,()=>o(`XY`)),K(`click`,i,()=>o(`XZ`)),K(`click`,a,()=>o(`YZ`)),K(`click`,s,()=>{B(n,!1),X.startSketchOnFace()}),J(e,t)};nl(c,e=>{G(n)&&e(l)}),P(a);var u=U(a,2);Ch(V(u),{name:`select`,size:22}),F(),P(u),P(i),F(2),P(r);var d=U(r,4),f=V(d),p=V(f);Ch(V(p),{name:`extrude`,size:22}),F(),P(p);var m=U(p,2);Ch(V(m),{name:`cut`,size:22}),F(),P(m);var h=U(m,2);Ch(V(h),{name:`revolve`,size:22}),F(),P(h);var g=U(h,2);Ch(V(g),{name:`fillet`,size:22}),F(),P(g);var _=U(g,2);Ch(V(_),{name:`chamfer`,size:22}),F(),P(_),P(f),F(2),P(d);var v=U(d,4),y=V(v),b=V(y);Ch(V(b),{name:`patternL`,size:22}),F(),P(b);var x=U(b,2);Ch(V(x),{name:`patternC`,size:22}),F(),P(x);var S=U(x,2);Ch(V(S),{name:`mirror`,size:22}),F(),P(S);var C=U(S,2);Ch(V(C),{name:`move`,size:22}),F(),P(C),P(y),F(2),P(v);var w=U(v,4),T=V(w),E=V(T);Ch(V(E),{name:`section`,size:22}),F(),P(E);var D=U(E,2);Ch(V(D),{name:`measure`,size:22}),F(),P(D),P(T),F(2),P(w);var O=U(w,4),k=V(O),A=V(k);Ch(V(A),{name:`iso`,size:18}),F(),P(A);var j=U(A,2),ee=U(j,2),M=U(ee,2),te=U(M,2);Ch(V(te),{name:`fit`,size:18}),F(),P(te);var ne=U(te,2);Ch(V(ne),{name:`ortho`,size:18}),F(),P(ne);var re=U(ne,2);Ch(V(re),{name:`wire`,size:18}),F(),P(re),P(k),F(2),P(O),W(()=>{u.disabled=X.selected?.type!==`sketch`,El(E,1,rl([`rb`,{on:X.section.on}]),`svelte-r6mtbs`),El(D,1,rl([`rb`,{on:X.pick?.kind===`measure`}]),`svelte-r6mtbs`),El(ne,1,rl([`rb sm`,{on:X.viewOpts.ortho}]),`svelte-r6mtbs`),El(re,1,rl([`rb sm`,{on:X.viewOpts.wire}]),`svelte-r6mtbs`)}),K(`click`,s,()=>B(n,!G(n))),K(`click`,u,()=>X.enterSketch(X.selId)),K(`click`,p,()=>X.addExtrude()),K(`click`,m,()=>X.addExtrude(`cut`)),K(`click`,h,()=>X.addRevolve()),K(`click`,g,()=>X.addFillet(`fillet`)),K(`click`,_,()=>X.addFillet(`chamfer`)),K(`click`,b,()=>X.addPattern(`linear`)),K(`click`,x,()=>X.addPattern(`circular`)),K(`click`,S,()=>X.addMirror()),K(`click`,C,()=>X.addMove()),K(`click`,E,()=>X.toggleSection()),K(`click`,D,()=>X.toggleMeasure()),K(`click`,A,()=>X.view(`iso`)),K(`click`,j,()=>X.view(`front`)),K(`click`,ee,()=>X.view(`top`)),K(`click`,M,()=>X.view(`right`)),K(`click`,te,()=>X.view(`fit`)),K(`click`,ne,()=>X.viewOpts.ortho=!X.viewOpts.ortho),K(`click`,re,()=>X.viewOpts.wire=!X.viewOpts.wire),J(e,t)};nl(c,e=>{X.mode===`sketch`?e(l):e(u,-1)}),P(s),J(e,s),it()}uc([`click`]);var c_=q(`<span class="tag err svelte-yya0wl"> </span>`),l_=q(`<span class="tag svelte-yya0wl"> </span>`),u_=q(`<span class="tag dim svelte-yya0wl"> </span>`),d_=q(`<div><input spellcheck="false" autocomplete="off" class="svelte-yya0wl"/> <!></div>`);function f_(e,t){rt(t,!0);let n=ed(t,`label`,3,``),r=ed(t,`id`,3,void 0),i=ed(t,`suffix`,3,``),a=z(()=>{try{return{v:hd(String(t.value??``),X.scope)}}catch(e){return{err:e.message}}}),o=z(()=>/^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(String(t.value??``))),s=e=>(Math.round(e*1e4)/1e4).toString();var c=d_(),l=V(c);fu(l);var u=U(l,2),d=e=>{var t=c_(),n=H(t);W(()=>{hu(t,`title`,G(a).err),Y(n,`⚠ ${G(a).err??``}`)}),J(e,t)},f=e=>{var t=l_(),n=H(t);W(e=>Y(n,`= ${e??``}${i()??``}`),[()=>s(G(a).v)]),J(e,t)},p=e=>{var t=u_(),n=H(t,!0);W(()=>Y(n,i())),J(e,t)};nl(u,e=>{G(a).err?e(d):G(o)?i()&&e(p,2):e(f,1)}),P(c),W(()=>{El(c,1,rl([`expr`,{bad:G(a).err}]),`svelte-yya0wl`),hu(l,`id`,r()),hu(l,`aria-label`,n()),pu(l,t.value??``)}),K(`input`,l,e=>t.oninput(e.currentTarget.value)),J(e,c),it()}uc([`input`]);var p_=q(`<div class="rb svelte-17meqmy" title="Features below are rolled back">▶ rollback marker — features below are not built</div>`),m_=q(`<input class="rn svelte-17meqmy"/>`),h_=q(`<span class="nm svelte-17meqmy"> </span>`),g_=q(`<span class="b err svelte-17meqmy">✖</span>`),__=q(`<span class="b warn svelte-17meqmy">⚠</span>`),v_=q(`<button class="mini svelte-17meqmy"><!></button>`),y_=q(`<!> <div role="button" tabindex="0"><span class="ic svelte-17meqmy"><!></span> <!> <!> <!> <!></div>`,1),b_=q(`<div class="rb svelte-17meqmy">▶ rollback marker</div>`),x_=q(`<p class="empty svelte-17meqmy">No features yet.<br/>Use <b>Sketch</b> in the toolbar to begin.</p>`),S_=q(`<button title="Edit sketch (Enter)" class="svelte-17meqmy"><!></button>`),C_=q(`<div class="actions svelte-17meqmy"><!> <button title="Move up" class="svelte-17meqmy"><!></button> <button title="Move down" class="svelte-17meqmy"><!></button> <button class="svelte-17meqmy"><!></button> <button title="Duplicate" class="svelte-17meqmy"><!></button> <button class="svelte-17meqmy">⏪</button> <button class="del svelte-17meqmy" title="Delete (Del)"><!></button></div>`),w_=q(`<div class="bd svelte-17meqmy"><i class="svelte-17meqmy"></i> </div>`),T_=q(`<div class="sect svelte-17meqmy">Bodies</div> <!>`,1),E_=q(`<div class="tree svelte-17meqmy" data-testid="feature-tree"><div class="origin svelte-17meqmy"><!> Origin · planes XY XZ YZ</div> <!> <!> <!> <!> <!></div>`),e1=q(`<div class="perr svelte-17meqmy"> </div>`),t1=q(`<div class="prow svelte-17meqmy"><input class="pn svelte-17meqmy" aria-label="Parameter name"/> <!> <button class="mini svelte-17meqmy" title="Delete parameter"><!></button> <div class="pnote svelte-17meqmy"><span class="val svelte-17meqmy"> </span> <input class="note svelte-17meqmy" placeholder="note" aria-label="Note"/></div> <!></div>`),n1=q(`<div class="params svelte-17meqmy" data-testid="param-table"><div class="phead svelte-17meqmy"><span>Name</span><span>Expression</span><span></span></div> <!> <button class="add svelte-17meqmy"><!> Add parameter</button> <p class="hint svelte-17meqmy">Parameters can be used in any numeric field and in sketch dimensions: <code class="svelte-17meqmy">width/2</code>, <code class="svelte-17meqmy">sin(30)*r</code>. Edit a value and the model rebuilds.</p></div>`),r1=q(`<div class="tabs svelte-17meqmy" role="tablist"><button role="tab">Features</button> <button role="tab" class="svelte-17meqmy">Parameters <span> </span></button></div> <!>`,1);function i1(e,t){rt(t,!0);let n={sketch:`sketch`,extrude:`extrude`,revolve:`revolve`,fillet:`fillet`,pattern:`patternL`,mirror:`mirror`,move:`move`},r=z(()=>X.features),i=z(()=>(X.resultRev,X.result)),a=ar(null),o=z(()=>X.selected);function s(e){return e.type===`extrude`&&e.op===`cut`?`cut`:e.type===`fillet`&&e.mode===`chamfer`?`chamfer`:e.type===`pattern`&&e.kind===`circular`?`patternC`:n[e.type]||`body`}function c(e){let t=X.statusOf(e.id);return t?t.state:null}function l(e){X.selId=e.id}let u=e=>e===void 0?``:(Math.round(e*1e4)/1e4).toString(),d=(e,t)=>(X.resultRev,u(X.scope[e.name]));var f=r1(),p=Cr(f),m=V(p),h=U(m,2),g=U(V(h)),_=H(g,!0);P(h),P(p);var v=U(p,2),y=e=>{var t=E_(),n=V(t);Ch(V(n),{name:`grid`,size:14}),F(),P(n);var u=U(n,2);yl(u,19,()=>G(r),e=>e.id,(e,t,n)=>{var r=y_(),i=Cr(r),o=e=>{J(e,p_())};nl(i,e=>{X.rollback===G(n)&&e(o)});var u=U(i,2),d=V(u),f=V(d);{let e=z(()=>s(G(t)));Ch(f,{get name(){return G(e)},size:16})}P(d);var p=U(d,2),m=e=>{var n=m_();fu(n),W(()=>pu(n,G(t).name)),K(`click`,n,e=>e.stopPropagation()),K(`input`,n,e=>X.rename(G(t).id,e.currentTarget.value)),lc(`blur`,n,()=>B(a,null)),K(`keydown`,n,e=>{(e.key===`Enter`||e.key===`Escape`)&&B(a,null)}),J(e,n)},h=e=>{var n=h_(),r=H(n,!0);W(()=>Y(r,G(t).name)),J(e,n)};nl(p,e=>{G(a)===G(t).id?e(m):e(h,-1)});var g=U(p,2),_=e=>{var n=g_();W(e=>hu(n,`title`,e),[()=>X.statusOf(G(t).id).msg]),J(e,n)},v=z(()=>c(G(t))===`error`);nl(g,e=>{G(v)&&e(_)});var y=U(g,2),b=e=>{var n=__();W(e=>hu(n,`title`,e),[()=>X.statusOf(G(t).id).msg]),J(e,n)},x=z(()=>c(G(t))===`warn`);nl(y,e=>{G(x)&&e(b)});var S=U(y,2),C=e=>{var n=v_(),r=V(n);{let e=z(()=>G(t).hidden?`eyeoff`:`eye`);Ch(r,{get name(){return G(e)},size:14})}P(n),W(()=>hu(n,`title`,G(t).hidden?`Show sketch`:`Hide sketch`)),K(`click`,n,e=>{e.stopPropagation(),X.toggleHide(G(t).id)}),J(e,n)};nl(S,e=>{G(t).type===`sketch`&&e(C)}),P(u),W(e=>{El(u,1,e,`svelte-17meqmy`),hu(u,`data-feature`,G(t).id)},[()=>rl([`item`,{sel:X.selId===G(t).id,sup:G(t).suppressed,rolled:X.statusOf(G(t).id)?.state===`rolled`}])]),K(`click`,u,()=>l(G(t))),K(`dblclick`,u,()=>function(e){e.type===`sketch`?X.enterSketch(e.id):B(a,e.id,!0)}(G(t))),K(`keydown`,u,e=>{e.key===`Enter`&&l(G(t))}),J(e,r)});var d=U(u,2),f=e=>{J(e,b_())};nl(d,e=>{X.rollback===G(r).length&&e(f)});var p=U(d,2),m=e=>{J(e,x_())};nl(p,e=>{G(r).length||e(m)});var h=U(p,2),g=e=>{var t=Sc(),n=Cr(t),r=e=>{var t=C_(),n=V(t),r=e=>{var t=S_();Ch(V(t),{name:`sketch`,size:14}),P(t),K(`click`,t,()=>X.enterSketch(G(o).id)),J(e,t)};nl(n,e=>{G(o).type===`sketch`&&e(r)});var i=U(n,2);Ch(V(i),{name:`up`,size:14}),P(i);var a=U(i,2);Ch(V(a),{name:`down`,size:14}),P(a);var s=U(a,2),c=V(s);{let e=z(()=>G(o).suppressed?`eyeoff`:`eye`);Ch(c,{get name(){return G(e)},size:14})}P(s);var l=U(s,2);Ch(V(l),{name:`copy`,size:14}),P(l);var u=U(l,2),d=U(u,2);Ch(V(d),{name:`trash`,size:14}),P(d),P(t),W(e=>{hu(s,`title`,G(o).suppressed?`Unsuppress`:`Suppress`),hu(u,`title`,e)},[()=>X.rollback===X.featureIndex(G(o).id)+1?`Clear rollback`:`Roll the model back to just after this feature`]),K(`click`,i,()=>X.moveFeature(G(o).id,-1)),K(`click`,a,()=>X.moveFeature(G(o).id,1)),K(`click`,s,()=>X.toggleSuppress(G(o).id)),K(`click`,l,()=>X.duplicateFeature(G(o).id)),K(`click`,u,()=>X.setRollback(X.rollback===X.featureIndex(G(o).id)+1?null:X.featureIndex(G(o).id)+1)),K(`click`,d,()=>X.deleteFeature(G(o).id)),J(e,t)};nl(n,e=>{G(o)&&e(r)}),J(e,t)};nl(h,e=>{X.selId&&e(g)});var _=U(h,2),v=e=>{var t=T_();yl(U(Cr(t),2),17,()=>G(i).bodies,dl,(e,t)=>{var n=w_(),r=V(n),i=U(r,1,!0);P(n),W(()=>{tu(r,`background:${G(t).color??``}`),Y(i,G(t).name||G(t).id)}),J(e,n)}),J(e,t)};nl(_,e=>{G(i)&&G(i).bodies.length&&e(v)}),P(t),J(e,t)},b=e=>{var t=n1(),n=U(V(t),2);yl(n,17,()=>X.params,dl,(e,t,n)=>{var r=t1(),i=V(r);fu(i);var a=U(i,2);{let e=z(()=>`Value of `+G(t).name);f_(a,{get value(){return G(t).expr},get label(){return G(e)},suffix:``,oninput:e=>X.edit(`pe`+n,()=>{G(t).expr=e})})}var o=U(a,2);Ch(V(o),{name:`x`,size:13}),P(o);var s=U(o,2),c=V(s),l=H(c),u=U(c,2);fu(u),P(s);var f=U(s,2),p=e=>{var n=e1(),r=H(n);W(()=>Y(r,`⚠ ${X.result.paramErrors[G(t).name]??``}`)),J(e,n)};nl(f,e=>{X.result?.paramErrors[G(t).name]&&e(p)}),P(r),W(e=>{pu(i,G(t).name),Y(l,`= ${e??``}`),pu(u,G(t).note||``)},[()=>d(G(t),n)]),K(`input`,i,e=>X.edit(`pn`+n,()=>{G(t).name=e.currentTarget.value.replace(/[^A-Za-z0-9_]/g,``)})),K(`click`,o,()=>X.deleteParam(n)),K(`input`,u,e=>X.edit(`pt`+n,()=>{G(t).note=e.currentTarget.value})),J(e,r)});var r=U(n,2);Ch(V(r),{name:`plus`,size:14}),F(),P(r),F(2),P(t),K(`click`,r,()=>X.addParam()),J(e,t)};nl(v,e=>{X.leftTab===`features`?e(y):e(b,-1)}),W(()=>{El(m,1,rl([{on:X.leftTab===`features`}]),`svelte-17meqmy`),hu(m,`aria-selected`,X.leftTab===`features`),hu(h,`aria-selected`,X.leftTab===`params`),El(g,1,rl([`cnt`,{on:X.leftTab===`params`}]),`svelte-17meqmy`),Y(_,X.params.length)}),K(`click`,m,()=>X.leftTab=`features`),K(`click`,h,()=>X.leftTab=`params`),J(e,f),it()}uc([`click`,`dblclick`,`keydown`,`input`]);var a1=(e,t=f,n=f,r=f,i=f)=>{var a=o1(),o=V(a),s=H(o,!0),c=U(o);{let e=z(()=>`p-`+t());f_(c,{get id(){return G(e)},get value(){return r()},suffix:` mm`,get label(){return n()},get oninput(){return i()}})}P(a),W(()=>{hu(o,`for`,`p-`+t()),Y(s,n())}),J(e,a)},o1=q(`<div class="row svelte-j1fpf"><label class="svelte-j1fpf"> </label><!></div>`),s1=q(`<option> </option>`),c1=q(`<div class="row svelte-j1fpf"><label class="svelte-j1fpf"> </label> <select class="svelte-j1fpf"></select></div>`),l1=q(`<div class="row svelte-j1fpf"><label class="svelte-j1fpf"> </label><input type="checkbox" class="svelte-j1fpf"/></div>`),u1=q(`<div class="body svelte-j1fpf"><i class="svelte-j1fpf"></i><span> </span><em class="svelte-j1fpf"> </em></div>`),d1=q(`<div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Bodies</span><b class="svelte-j1fpf"> </b></div> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Volume</span><b class="svelte-j1fpf"> </b></div> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Surface area</span><b class="svelte-j1fpf"> </b></div> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Size X×Y×Z</span><b class="svelte-j1fpf"> </b></div> <div class="row svelte-j1fpf"><label for="dens" class="svelte-j1fpf">Density g/cm³</label><input id="dens" type="number" step="0.01" class="svelte-j1fpf"/></div> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Mass</span><b class="svelte-j1fpf"> </b></div> <h4 class="svelte-j1fpf">Bodies</h4> <!>`,1),f1=q(`<p class="muted svelte-j1fpf">No solid yet. Create a sketch on a plane, draw a closed profile, then Extrude it. Or open a demo from the Demos menu.</p>`),p1=q(`<h3 class="svelte-j1fpf">Model</h3> <!> <p class="muted small svelte-j1fpf">Select a feature in the tree to edit its parameters. Values accept expressions and parameter names, e.g. <code class="svelte-j1fpf">width/2 + 3</code>.</p>`,1),m1=q(`<div role="alert"> </div>`),h1=q(`<div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Plane</span><b class="svelte-j1fpf"> </b></div> <!> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Entities</span><b class="svelte-j1fpf"> </b></div> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Constraints</span><b class="svelte-j1fpf"> </b></div> <div class="btns svelte-j1fpf"><button class="primary"><!> Edit sketch</button> <button>SVG</button> <button>DXF</button></div>`,1),g1=q(`<label class="rg svelte-j1fpf"><input type="checkbox" class="svelte-j1fpf"/> </label>`),_1=q(`<div class="row top svelte-j1fpf"><span class="lbl svelte-j1fpf">Regions</span> <div class="regions svelte-j1fpf"></div></div>`),v1=q(`<!> <!> <!> <!> <!> <!> <!> <!> <!>`,1),y1=q(`<!> <!> <!> <!> <!> <!>`,1),b1=q(`<!> <!> <!> <div class="stat svelte-j1fpf"><span class="svelte-j1fpf">Edges selected</span><b class="svelte-j1fpf"> </b></div> <div class="btns svelte-j1fpf"><button class="primary">Pick edges</button> <button>Clear</button></div> <p class="muted small svelte-j1fpf">Edges are remembered by position, so they follow the model when parameters change. Works on edges between flat or smoothly curved faces; convex edges are rounded off, concave edges get a filler.</p>`,1),x1=q(`<!> <!> <!> <!> <!>`,1),S1=q(`<!> <!> <!> <!>`,1),C1=q(`<!> <!><!><!> <!><!><!>`,1),w1=q(`<div class="head svelte-j1fpf"><h3 class="svelte-j1fpf"> </h3> <span class="type svelte-j1fpf"> </span></div> <!> <div class="row svelte-j1fpf"><label for="p-name" class="svelte-j1fpf">Name</label><input id="p-name" class="svelte-j1fpf"/></div> <!> <div class="btns end svelte-j1fpf"><button> </button> <button class="danger"><!> Delete</button></div>`,1),T1=q(`<div class="props svelte-j1fpf" data-testid="properties"><!></div>`);function E1(e,t){rt(t,!0);let n=(e,t=f,n=f,r)=>{let i=ut(()=>m(r?.(),``));var a=o1(),s=V(a),c=H(s,!0),l=U(s);{let e=z(()=>`p-`+t());f_(l,{get id(){return G(e)},get value(){return G(o)[t()]},get suffix(){return G(i)},get label(){return n()},oninput:e=>h(t(),e)})}P(a),W(()=>{hu(s,`for`,`p-`+t()),Y(c,n())}),J(e,a)},r=(e,t=f,n=f,r=f)=>{var i=c1(),a=V(i),s=H(a,!0),c=U(a,2);yl(c,21,r,dl,(e,t)=>{var n=s1(),r=H(n,!0),i={};W(()=>{Y(r,G(t)[1]),i!==(i=G(t)[0])&&(n.value=(n.__value=i)??``)}),J(e,n)}),P(c);var l;au(c),P(i),W(()=>{hu(a,`for`,`p-`+t()),Y(s,n()),hu(c,`id`,`p-`+t()),l!==(l=G(o)[t()])&&(c.value=(c.__value=l)??``,iu(c,l))}),K(`change`,c,e=>g(t(),e.currentTarget.value)),J(e,i)},i=(e,t=f,n=f)=>{var r=l1(),i=V(r),a=H(i,!0),s=U(i);fu(s),P(r),W(()=>{hu(i,`for`,`p-`+t()),Y(a,n()),hu(s,`id`,`p-`+t()),mu(s,!!G(o)[t()])}),K(`change`,s,e=>g(t(),e.currentTarget.checked)),J(e,r)},a=ar(7.85),o=z(()=>X.selected),s=z(()=>G(o)?X.statusOf(G(o).id):null),c=z(()=>X.features.filter(e=>e.type===`sketch`)),l=z(()=>X.features.filter(e=>e.type===`extrude`||e.type===`revolve`)),u=z(()=>(X.resultRev,X.result?X.result.bodies:[])),d=z(()=>G(o)&&G(o).sketch?X.sketchInfo(G(o).sketch):null),p=z(()=>{if(!G(o)||G(o).type!==`revolve`)return[];let e=X.featureById(G(o).sketch);return e?e.entities.filter(e=>e.type===`line`).map(e=>({id:e.id,label:e.id===`AX`?`Horizontal axis (X)`:e.id===`AY`?`Vertical axis (Y)`:`Line `+e.id})):[]}),h=(e,t)=>X.edit(G(o).id+`:`+e,()=>{G(o)[e]=t}),g=(e,t)=>X.commit(()=>{G(o)[e]=t}),_=e=>(Math.round(e*100)/100).toLocaleString();function v(e){let t=G(d)?G(d).regions.map(e=>e.id):[],n=G(o).regions===`all`||!Array.isArray(G(o).regions)?t.slice():G(o).regions.slice();n=n.includes(e)?n.filter(t=>t!==e):[...n,e],X.commit(()=>{G(o).regions=n.length===t.length?`all`:n})}let y=e=>G(o).regions===`all`||Array.isArray(G(o).regions)&&G(o).regions.includes(e),b=[`X`,`Y`,`Z`,`-X`,`-Y`,`-Z`];var x=T1(),S=V(x),C=e=>{var t=p1(),n=U(Cr(t),2),r=e=>{var t=d1(),n=Cr(t),r=H(U(V(n)),!0);P(n);var i=U(n,2),o=H(U(V(i)));P(i);var s=U(i,2),c=H(U(V(s)));P(s);var l=U(s,2),d=H(U(V(l)));P(l);var f=U(l,2),p=U(V(f));fu(p),P(f);var m=U(f,2),h=H(U(V(m)));P(m),yl(U(m,4),17,()=>G(u),dl,(e,t)=>{var n=u1(),r=V(n),i=U(r),a=H(i,!0),o=H(U(i));P(n),W(e=>{tu(r,`background:${G(t).color??``}`),Y(a,G(t).name||G(t).id),Y(o,`${e??``} cm³`)},[()=>_(G(t).m.volume()/1e3)]),J(e,n)}),W((e,t,n,i,a,s)=>{Y(r,G(u).length),Y(o,`${e??``} cm³`),Y(c,`${t??``} cm²`),Y(d,`${n??``} × ${i??``} × ${a??``} mm`),Y(h,`${s??``} g`)},[()=>_(X.stats.vol/1e3),()=>_(X.stats.area/100),()=>_(X.stats.max[0]-X.stats.min[0]),()=>_(X.stats.max[1]-X.stats.min[1]),()=>_(X.stats.max[2]-X.stats.min[2]),()=>_(X.stats.vol/1e3*G(a))]),yu(p,()=>G(a),e=>B(a,e)),J(e,t)},i=e=>{J(e,f1())};nl(n,e=>{X.stats&&G(u).length?e(r):e(i,-1)}),F(2),J(e,t)},w=e=>{var t=w1(),a=Cr(t),f=V(a),m=H(f,!0),h=H(U(f,2),!0);P(a);var g=U(a,2),x=e=>{var t=m1(),n=H(t);W(()=>{El(t,1,`msg ${G(s).state??``}`,`svelte-j1fpf`),Y(n,`${G(s).state===`error`?`✖`:`⚠`} ${G(s).msg??``}`)}),J(e,t)};nl(g,e=>{G(s)&&(G(s).state===`error`||G(s).state===`warn`)&&e(x)});var S=U(g,2),C=U(V(S));fu(C),P(S);var w=U(S,2),T=e=>{var t=h1(),n=Cr(t),r=H(U(V(n)),!0);P(n);var i=U(n,2);a1(i,()=>`plane-offset`,()=>`Offset`,()=>G(o).plane.offset??`0`,()=>e=>X.edit(G(o).id+`:off`,()=>{G(o).plane.offset=e}));var a=U(i,2),s=H(U(V(a)),!0);P(a);var c=U(a,2),l=H(U(V(c)),!0);P(c);var u=U(c,2),d=V(u);Ch(V(d),{name:`sketch`,size:15}),F(),P(d);var f=U(d,2),p=U(f,2);P(u),W(e=>{Y(r,G(o).plane.kind===`std`?{XY:`Top (XY)`,XZ:`Front (XZ)`,YZ:`Right (YZ)`}[G(o).plane.name]:`Face-based`),Y(s,e),Y(l,G(o).constraints.length)},[()=>G(o).entities.filter(e=>!e.ref).length]),K(`click`,d,()=>X.enterSketch(G(o).id)),K(`click`,f,()=>X.exportSketch(`svg`)),K(`click`,p,()=>X.exportSketch(`dxf`)),J(e,t)},E=e=>{var t=v1(),a=Cr(t);{let e=z(()=>G(c).map(e=>[e.id,e.name]));r(a,()=>`sketch`,()=>`Profile`,()=>G(e))}var s=U(a,2),l=e=>{var t=_1(),n=U(V(t),2);yl(n,21,()=>G(d).regions,dl,(e,t)=>{var n=g1(),r=V(n);fu(r);var i=U(r);P(n),W((e,n)=>{mu(r,e),Y(i,` #${G(t).id+1} · ${n??``} mm²`)},[()=>y(G(t).id),()=>_(G(t).area)]),K(`change`,r,()=>v(G(t).id)),J(e,n)}),P(n),P(t),J(e,t)};nl(s,e=>{G(d)&&G(d).regions.length>1&&e(l)});var f=U(s,2);r(f,()=>`op`,()=>`Operation`,()=>[[`new`,`New body`],[`join`,`Join`],[`cut`,`Cut`],[`intersect`,`Intersect`]]);var p=U(f,2);r(p,()=>`mode`,()=>`Extent`,()=>[[`one`,`One side`],[`sym`,`Symmetric`],[`two`,`Two sides`],[`through`,`Through all`]]);var m=U(p,2),h=e=>{n(e,()=>`dist`,()=>G(o).mode===`sym`?`Total length`:`Distance`,()=>` mm`)};nl(m,e=>{G(o).mode!==`through`&&e(h)});var g=U(m,2),b=e=>{n(e,()=>`dist2`,()=>`Distance 2`,()=>` mm`)};nl(g,e=>{G(o).mode===`two`&&e(b)});var x=U(g,2);i(x,()=>`reverse`,()=>`Reverse`);var S=U(x,2),C=e=>{n(e,()=>`taper`,()=>`Draft angle`,()=>`°`)};nl(S,e=>{G(o).mode!==`through`&&e(C)});var w=U(S,2);{let e=z(()=>[[`all`,`All bodies`],...G(u).map(e=>[e.id,e.name||e.id])]);r(w,()=>`target`,()=>`Applies to`,()=>G(e))}J(e,t)},D=e=>{var t=y1(),a=Cr(t);{let e=z(()=>G(c).map(e=>[e.id,e.name]));r(a,()=>`sketch`,()=>`Profile`,()=>G(e))}var o=U(a,2);{let e=z(()=>G(p).map(e=>[e.id,e.label]));r(o,()=>`axis`,()=>`Axis`,()=>G(e))}var s=U(o,2);r(s,()=>`op`,()=>`Operation`,()=>[[`new`,`New body`],[`join`,`Join`],[`cut`,`Cut`],[`intersect`,`Intersect`]]);var l=U(s,2);n(l,()=>`angle`,()=>`Angle`,()=>`°`);var d=U(l,2);i(d,()=>`reverse`,()=>`Reverse`);var f=U(d,2);{let e=z(()=>[[`all`,`All bodies`],...G(u).map(e=>[e.id,e.name||e.id])]);r(f,()=>`target`,()=>`Applies to`,()=>G(e))}J(e,t)},O=e=>{var t=b1(),i=Cr(t);r(i,()=>`mode`,()=>`Type`,()=>[[`fillet`,`Fillet (round)`],[`chamfer`,`Chamfer`]]);var a=U(i,2);n(a,()=>`size`,()=>G(o).mode===`chamfer`?`Distance`:`Radius`,()=>` mm`);var s=U(a,2);{let e=z(()=>[[`all`,`All bodies`],...G(u).map(e=>[e.id,e.name||e.id])]);r(s,()=>`target`,()=>`Body`,()=>G(e))}var c=U(s,2),l=H(U(V(c)),!0);P(c);var d=U(c,2),f=V(d),p=U(f,2);P(d),F(2),W(()=>Y(l,G(o).edges.length)),K(`click`,f,()=>X.beginEdgePick(G(o).id)),K(`click`,p,()=>X.commit(()=>{G(o).edges=[]})),J(e,t)},k=e=>{var t=S1(),i=Cr(t);{let e=z(()=>G(l).map(e=>[e.id,e.name]));r(i,()=>`source`,()=>`Feature to repeat`,()=>G(e))}var a=U(i,2);r(a,()=>`kind`,()=>`Type`,()=>[[`linear`,`Linear`],[`circular`,`Circular`]]);var s=U(a,2);n(s,()=>`count`,()=>`Count`);var c=U(s,2),u=e=>{var t=x1(),i=Cr(t);{let e=z(()=>b.map(e=>[e,e]));r(i,()=>`dir`,()=>`Direction`,()=>G(e))}var a=U(i,2);n(a,()=>`spacing`,()=>`Spacing`,()=>` mm`);var o=U(a,2);n(o,()=>`count2`,()=>`Count (2nd dir)`);var s=U(o,2);{let e=z(()=>b.map(e=>[e,e]));r(s,()=>`dir2`,()=>`Direction 2`,()=>G(e))}var c=U(s,2);n(c,()=>`spacing2`,()=>`Spacing 2`,()=>` mm`),J(e,t)},d=e=>{var t=x1(),i=Cr(t);{let e=z(()=>b.map(e=>[e,e]));r(i,()=>`dir`,()=>`Axis`,()=>G(e))}var a=U(i,2);n(a,()=>`angle`,()=>`Total angle`,()=>`°`);var o=U(a,2);n(o,()=>`cx`,()=>`Axis point X`);var s=U(o,2);n(s,()=>`cy`,()=>`Axis point Y`);var c=U(s,2);n(c,()=>`cz`,()=>`Axis point Z`),J(e,t)};nl(c,e=>{G(o).kind===`linear`?e(u):e(d,-1)}),J(e,t)},A=e=>{var t=S1(),i=Cr(t);{let e=z(()=>[[`body`,`Whole body`],...G(l).map(e=>[e.id,`Feature: `+e.name])]);r(i,()=>`source`,()=>`Mirror`,()=>G(e))}var a=U(i,2);r(a,()=>`plane`,()=>`Plane`,()=>[[`XY`,`XY (Top)`],[`XZ`,`XZ (Front)`],[`YZ`,`YZ (Right)`]]);var s=U(a,2);n(s,()=>`offset`,()=>`Plane offset`,()=>` mm`);var c=U(s,2),d=e=>{{let t=z(()=>[[`all`,`All bodies`],...G(u).map(e=>[e.id,e.name||e.id])]);r(e,()=>`target`,()=>`Body`,()=>G(t))}};nl(c,e=>{G(o).source===`body`&&e(d)}),J(e,t)},j=e=>{var t=C1(),i=Cr(t);{let e=z(()=>[[`all`,`All bodies`],...G(u).map(e=>[e.id,e.name||e.id])]);r(i,()=>`target`,()=>`Body`,()=>G(e))}var a=U(i,2);n(a,()=>`tx`,()=>`Move X`,()=>` mm`);var o=U(a);n(o,()=>`ty`,()=>`Move Y`,()=>` mm`);var s=U(o);n(s,()=>`tz`,()=>`Move Z`,()=>` mm`);var c=U(s,2);n(c,()=>`rx`,()=>`Rotate X`,()=>`°`);var l=U(c);n(l,()=>`ry`,()=>`Rotate Y`,()=>`°`);var d=U(l);n(d,()=>`rz`,()=>`Rotate Z`,()=>`°`),J(e,t)};nl(w,e=>{G(o).type===`sketch`?e(T):G(o).type===`extrude`?e(E,1):G(o).type===`revolve`?e(D,2):G(o).type===`fillet`?e(O,3):G(o).type===`pattern`?e(k,4):G(o).type===`mirror`?e(A,5):G(o).type===`move`&&e(j,6)});var ee=U(w,2),M=V(ee),te=H(M,!0),ne=U(M,2);Ch(V(ne),{name:`trash`,size:14}),F(),P(ne),P(ee),W(()=>{Y(m,G(o).name),Y(h,G(o).type),pu(C,G(o).name),Y(te,G(o).suppressed?`Unsuppress`:`Suppress`)}),K(`input`,C,e=>X.rename(G(o).id,e.currentTarget.value)),K(`click`,M,()=>X.toggleSuppress(G(o).id)),K(`click`,ne,()=>X.deleteFeature(G(o).id)),J(e,t)};nl(S,e=>{G(o)?e(w,-1):e(C)}),P(x),J(e,x),it()}uc([`change`,`input`,`click`]);var e0=q(`<div class="note svelte-1a92h4y">Highlighted constraints cannot all be satisfied. Delete one below, or undo (Ctrl+Z).</div>`),t0=q(`<div><button class="nm svelte-1a92h4y"> </button> <!> <button class="x svelte-1a92h4y" title="Delete dimension"><!></button></div>`),n0=q(`<p class="muted svelte-1a92h4y">None yet. Use the Dimension tool (D) and click geometry.</p>`),r0=q(`<div><button class="nm svelte-1a92h4y"> </button> <span class="refs svelte-1a92h4y"> </span> <button class="x svelte-1a92h4y" title="Delete constraint"><!></button></div>`),i0=q(`<p class="muted svelte-1a92h4y">None yet. Select geometry and use the constraint buttons.</p>`),a0=q(`<div class="sp svelte-1a92h4y" data-testid="sketch-panel"><div class="head svelte-1a92h4y"><h3 class="svelte-1a92h4y"> </h3><span class="type svelte-1a92h4y">sketch</span></div> <div data-testid="sketch-status"> </div> <!> <div class="row svelte-1a92h4y"><label for="skname" class="svelte-1a92h4y">Name</label><input id="skname" class="svelte-1a92h4y"/></div> <div class="row svelte-1a92h4y"><label for="skoff" class="svelte-1a92h4y">Plane offset</label><!></div> <div class="opts svelte-1a92h4y"><label class="chk svelte-1a92h4y"><input type="checkbox"/> Snap to grid</label> <label class="chk svelte-1a92h4y"><input type="checkbox"/> Auto horizontal/vertical</label> <label class="chk svelte-1a92h4y"><input type="checkbox"/> Show constraint glyphs</label></div> <div class="btns svelte-1a92h4y"><button title="Toggle selected curves between normal and construction geometry">Construction</button> <button><!> Delete</button></div> <h4 class="svelte-1a92h4y">Dimensions <span class="cnt svelte-1a92h4y"> </span></h4> <!> <h4 class="svelte-1a92h4y">Constraints <span class="cnt svelte-1a92h4y"> </span></h4> <div class="clist svelte-1a92h4y"></div></div>`);function o0(e,t){rt(t,!0);let n=z(()=>X.sketch),r=z(()=>X.solveInfo),i=z(()=>G(n)?G(n).constraints.filter(sm):[]),a=z(()=>G(n)?G(n).constraints.filter(e=>!sm(e)):[]),o=z(()=>new Set(G(r)?.conflicts||[])),s=z(()=>G(r)?G(r).status===`full`?[`ok`,`Fully constrained`]:G(r).status===`under`?[`warn`,`Under-constrained · ${G(r).dof} degree${G(r).dof===1?``:`s`} of freedom`]:G(r).status===`over`?[`warn`,`Redundant constraints (still solvable)`]:[`err`,`Conflicting constraints`]:[``,``]),c=e=>({distance:`Distance`,hdist:`Horizontal`,vdist:`Vertical`,radius:`Radius`,diameter:`Diameter`,angle:`Angle`})[e.type]||e.type;function l(e){X.sketchApply(t=>{t.constraints=t.constraints.filter(t=>t.id!==e)})}let u=()=>X.sketchApply(e=>{for(let t of X.sketchSel){let n=e.entities.find(e=>e.id===t);n&&n.type!==`point`&&(n.construction=!n.construction)}}),d=e=>(Math.round((e??0)*1e3)/1e3).toString();var f=a0(),p=V(f),m=H(V(p),!0);F(),P(p);var h=U(p,2),g=H(h,!0),_=U(h,2),v=e=>{J(e,e0())};nl(_,e=>{G(r)&&G(r).status===`conflict`&&e(v)});var y=U(_,2),b=U(V(y));fu(b),P(y);var x=U(y,2),S=U(V(x));{let e=z(()=>G(n)?.plane?.offset??`0`);f_(S,{id:`skoff`,get value(){return G(e)},suffix:` mm`,label:`Plane offset`,oninput:e=>X.edit(`skoff`,()=>{G(n).plane.offset=e})})}P(x);var C=U(x,2),w=V(C),T=V(w);fu(T),F(),P(w);var E=U(w,2),D=V(E);fu(D),F(),P(E);var O=U(E,2),k=V(O);fu(k),F(),P(O),P(C);var A=U(C,2),j=V(A),ee=U(j,2);Ch(V(ee),{name:`trash`,size:13}),F(),P(ee),P(A);var M=U(A,2),te=H(U(V(M)),!0);P(M);var ne=U(M,2);yl(ne,17,()=>G(i),e=>e.id,(e,t)=>{var n=t0(),r=V(n),i=H(r,!0),a=U(r,2);{let e=z(()=>G(t).expr??d(G(t).value)),n=z(()=>c(G(t))+` value`),r=z(()=>G(t).type===`angle`?`°`:``);f_(a,{get value(){return G(e)},get label(){return G(n)},get suffix(){return G(r)},oninput:e=>function(e,t){X.sketchApply(n=>{let r=n.constraints.find(t=>t.id===e.id);r&&(r.expr=t)},`dim`+e.id)}(G(t),e)})}var s=U(a,2);Ch(V(s),{name:`x`,size:12}),P(s),P(n),W((e,t)=>{El(n,1,e,`svelte-1a92h4y`),Y(i,t)},[()=>rl([`drow`,{bad:G(o).has(G(t).id),sel:X.sketchSel.includes(G(t).id)}]),()=>c(G(t))]),K(`click`,r,()=>X.sketchSel=[G(t).id]),K(`click`,s,()=>l(G(t).id)),J(e,n)},e=>{J(e,n0())});var re=U(ne,2),ie=H(U(V(re)),!0);P(re);var ae=U(re,2);yl(ae,21,()=>G(a),e=>e.id,(e,t)=>{var n=r0(),r=V(n),i=H(r,!0),a=U(r,2),s=H(a,!0),c=U(a,2);Ch(V(c),{name:`x`,size:12}),P(c),P(n),W((e,t,r)=>{El(n,1,e,`svelte-1a92h4y`),Y(i,t),Y(s,r)},[()=>rl([`crow`,{bad:G(o).has(G(t).id),sel:X.sketchSel.includes(G(t).id)}]),()=>Sg(G(t).type),()=>G(t).refs.join(` · `)]),K(`click`,r,()=>X.sketchSel=[G(t).id]),K(`click`,c,()=>l(G(t).id)),J(e,n)},e=>{J(e,i0())}),P(ae),P(f),W(()=>{Y(m,G(n)?.name),El(h,1,`status ${G(s)[0]??``}`,`svelte-1a92h4y`),Y(g,G(s)[1]),pu(b,G(n)?.name),j.disabled=!X.sketchSel.length,ee.disabled=!X.sketchSel.length,Y(te,G(i).length),Y(ie,G(a).length)}),K(`input`,b,e=>X.rename(G(n).id,e.currentTarget.value)),bu(T,()=>X.snapOn,e=>X.snapOn=e),bu(D,()=>X.autoCon,e=>X.autoCon=e),bu(k,()=>X.showConstraints,e=>X.showConstraints=e),K(`click`,j,u),K(`click`,ee,()=>window.__sketchDelete?.()),J(e,f),it()}uc([`input`,`click`]);var s0={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},c0={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},l0=1e3,u0=1001,d0=1002,f0=1003,p0=1004,m0=1005,h0=1006,g0=1007,_0=1008,v0=1009,y0=1010,b0=1011,x0=1012,S0=1013,C0=1014,w0=1015,T0=1016,E0=1017,ev=1018,tv=1020,nv=35902,rv=35899,iv=1021,av=1022,ov=1023,sv=1026,cv=1027,lv=1028,uv=1029,dv=1030,fv=1031,pv=1033,mv=33776,hv=33777,gv=33778,_v=33779,vv=35840,yv=35841,bv=35842,xv=35843,Sv=36196,Cv=37492,wv=37496,Tv=37488,Ev=37489,ey=37490,ty=37491,ny=37808,ry=37809,iy=37810,ay=37811,oy=37812,sy=37813,cy=37814,ly=37815,uy=37816,dy=37817,fy=37818,py=37819,my=37820,hy=37821,gy=36492,_y=36494,vy=36495,yy=36283,by=36284,xy=36285,Sy=36286,Cy=2300,wy=2301,Ty=2302,Ey=2303,e2=2400,t2=2401,n2=2402,r2=3200,i2=`srgb`,a2=`srgb-linear`,o2=`linear`,s2=`srgb`,c2=7680,l2=35044,u2=2e3;function d2(e){for(let t=e.length-1;t>=0;--t)if(e[t]>=65535)return!0;return!1}function f2(e){return ArrayBuffer.isView(e)&&!(e instanceof DataView)}function p2(e){return document.createElementNS(`http://www.w3.org/1999/xhtml`,e)}function m2(){let e=p2(`canvas`);return e.style.display=`block`,e}var h2={};function g2(...e){let t=`THREE.`+e.shift();console.log(t,...e)}function _2(e){let t=e[0];if(typeof t==`string`&&t.startsWith(`TSL:`)){let t=e[1];t&&t.isStackTrace?e[0]+=` `+t.getLocation():e[1]=`Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.`}return e}function v2(...e){e=_2(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.warn(n.getError(t)):console.warn(t,...e)}}function y2(...e){e=_2(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.error(n.getError(t)):console.error(t,...e)}}function b2(...e){let t=e.join(` `);t in h2||(h2[t]=!0,v2(...e))}function x2(e,t,n){return new Promise(function(r,i){function a(){switch(e.clientWaitSync(t,e.SYNC_FLUSH_COMMANDS_BIT,0)){case e.WAIT_FAILED:i();break;case e.TIMEOUT_EXPIRED:setTimeout(a,n);break;default:r()}}setTimeout(a,n)})}var S2={0:0,2:6,4:4,3:5,1:1,6:2,7:7,5:3},C2=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n!==void 0&&n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let r=n[e];if(r!==void 0){let e=r.indexOf(t);e!==-1&&r.splice(e,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let t=n.slice(0);for(let n=0,r=t.length;n<r;n++)t[n].call(this,e);e.target=null}}},w2=`00.01.02.03.04.05.06.07.08.09.0a.0b.0c.0d.0e.0f.10.11.12.13.14.15.16.17.18.19.1a.1b.1c.1d.1e.1f.20.21.22.23.24.25.26.27.28.29.2a.2b.2c.2d.2e.2f.30.31.32.33.34.35.36.37.38.39.3a.3b.3c.3d.3e.3f.40.41.42.43.44.45.46.47.48.49.4a.4b.4c.4d.4e.4f.50.51.52.53.54.55.56.57.58.59.5a.5b.5c.5d.5e.5f.60.61.62.63.64.65.66.67.68.69.6a.6b.6c.6d.6e.6f.70.71.72.73.74.75.76.77.78.79.7a.7b.7c.7d.7e.7f.80.81.82.83.84.85.86.87.88.89.8a.8b.8c.8d.8e.8f.90.91.92.93.94.95.96.97.98.99.9a.9b.9c.9d.9e.9f.a0.a1.a2.a3.a4.a5.a6.a7.a8.a9.aa.ab.ac.ad.ae.af.b0.b1.b2.b3.b4.b5.b6.b7.b8.b9.ba.bb.bc.bd.be.bf.c0.c1.c2.c3.c4.c5.c6.c7.c8.c9.ca.cb.cc.cd.ce.cf.d0.d1.d2.d3.d4.d5.d6.d7.d8.d9.da.db.dc.dd.de.df.e0.e1.e2.e3.e4.e5.e6.e7.e8.e9.ea.eb.ec.ed.ee.ef.f0.f1.f2.f3.f4.f5.f6.f7.f8.f9.fa.fb.fc.fd.fe.ff`.split(`.`),T2=1234567,E2=Math.PI/180,e4=180/Math.PI;function t4(){let e=Math.random()*0xffffffff|0,t=Math.random()*0xffffffff|0,n=Math.random()*0xffffffff|0,r=Math.random()*0xffffffff|0;return(w2[e&255]+w2[e>>8&255]+w2[e>>16&255]+w2[e>>24&255]+`-`+w2[t&255]+w2[t>>8&255]+`-`+w2[t>>16&15|64]+w2[t>>24&255]+`-`+w2[n&63|128]+w2[n>>8&255]+`-`+w2[n>>16&255]+w2[n>>24&255]+w2[r&255]+w2[r>>8&255]+w2[r>>16&255]+w2[r>>24&255]).toLowerCase()}function n4(e,t,n){return Math.max(t,Math.min(n,e))}function r4(e,t){return(e%t+t)%t}function i4(e,t,n){return(1-n)*e+n*t}function a4(e){return 2**Math.floor(Math.log2(e))}function o4(e){switch(e.constructor){case Uint32Array:return 0xffffffff;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 0x7fffffff;case Int16Array:return 32767;case Int8Array:return 127}}function s4(e,t){if(t.constructor===Float32Array||typeof Float16Array<`u`&&t.constructor===Float16Array)return e;let n=o4(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.max(e/n,-1)}function c4(e,t){if(t.constructor===Float32Array||typeof Float16Array<`u`&&t.constructor===Float16Array)return e;let n=o4(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.round(e*n)}var l4={DEG2RAD:E2,RAD2DEG:e4,generateUUID:t4,clamp:n4,euclideanModulo:r4,mapLinear:function(e,t,n,r,i){return r+(e-t)*(i-r)/(n-t)},inverseLerp:function(e,t,n){return e===t?0:(n-e)/(t-e)},lerp:i4,damp:function(e,t,n,r){return i4(e,t,1-Math.exp(-n*r))},pingpong:function(e,t=1){return t-Math.abs(r4(e,t*2)-t)},smoothstep:function(e,t,n){return e<=t?0:e>=n?1:(e=(e-t)/(n-t))*e*(3-2*e)},smootherstep:function(e,t,n){return e<=t?0:e>=n?1:(e=(e-t)/(n-t))*e*e*(e*(e*6-15)+10)},randInt:function(e,t){return e+Math.floor(Math.random()*(t-e+1))},randFloat:function(e,t){return e+Math.random()*(t-e)},randFloatSpread:function(e){return e*(.5-Math.random())},seededRandom:function(e){e!==void 0&&(T2=e);let t=T2+=0x6d2b79f5;return t=Math.imul(t^t>>>15,t|1),(((t^=t+Math.imul(t^t>>>7,t|61))^t>>>14)>>>0)/4294967296},degToRad:function(e){return e*E2},radToDeg:function(e){return e*e4},isPowerOfTwo:function(e){return e>0&&Number.isInteger(e)&&2**Math.round(Math.log2(e))===e},ceilPowerOfTwo:function(e){return 2**Math.ceil(Math.log2(e))},floorPowerOfTwo:a4,setQuaternionFromProperEuler:function(e,t,n,r,i){let a=Math.cos,o=Math.sin,s=a(n/2),c=o(n/2),l=a((t+r)/2),u=o((t+r)/2),d=a((t-r)/2),f=o((t-r)/2),p=a((r-t)/2),m=o((r-t)/2);switch(i){case`XYX`:e.set(s*u,c*d,c*f,s*l);break;case`YZY`:e.set(c*f,s*u,c*d,s*l);break;case`ZXZ`:e.set(c*d,c*f,s*u,s*l);break;case`XZX`:e.set(s*u,c*m,c*p,s*l);break;case`YXY`:e.set(c*p,s*u,c*m,s*l);break;case`ZYZ`:e.set(c*m,c*p,s*u,s*l);break;default:v2(`MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: `+i)}},normalize:c4,denormalize:s4},Z=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw Error(`THREE.Vector2: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw Error(`THREE.Vector2: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=n4(this.x,e.x,t.x),this.y=n4(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=n4(this.x,e,t),this.y=n4(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(n4(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(n4(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),r=Math.sin(t),i=this.x-e.x,a=this.y-e.y;return this.x=i*n-a*r+e.x,this.y=i*r+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},u4=class{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,i,a,o){let s=n[r+0],c=n[r+1],l=n[r+2],u=n[r+3],d=i[a+0],f=i[a+1],p=i[a+2],m=i[a+3];if(u!==m||s!==d||c!==f||l!==p){let e=s*d+c*f+l*p+u*m;e<0&&(d=-d,f=-f,p=-p,m=-m,e=-e);let t=1-o;if(e<.9995){let n=Math.acos(e),r=Math.sin(n);t=Math.sin(t*n)/r,o=Math.sin(o*n)/r,s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o}else{s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o;let e=1/Math.sqrt(s*s+c*c+l*l+u*u);s*=e,c*=e,l*=e,u*=e}}e[t]=s,e[t+1]=c,e[t+2]=l,e[t+3]=u}static multiplyQuaternionsFlat(e,t,n,r,i,a){let o=n[r],s=n[r+1],c=n[r+2],l=n[r+3],u=i[a],d=i[a+1],f=i[a+2],p=i[a+3];return e[t]=o*p+l*u+s*f-c*d,e[t+1]=s*p+l*d+c*u-o*f,e[t+2]=c*p+l*f+o*d-s*u,e[t+3]=l*p-o*u-s*d-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,r=e._y,i=e._z,a=e._order,o=Math.cos,s=Math.sin,c=o(n/2),l=o(r/2),u=o(i/2),d=s(n/2),f=s(r/2),p=s(i/2);switch(a){case`XYZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`YXZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`ZXY`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`ZYX`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`YZX`:this._x=d*l*u+c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u-d*f*p;break;case`XZY`:this._x=d*l*u-c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u+d*f*p;break;default:v2(`Quaternion: .setFromEuler() encountered an unknown order: `+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],r=t[4],i=t[8],a=t[1],o=t[5],s=t[9],c=t[2],l=t[6],u=t[10],d=n+o+u;if(d>0){let e=.5/Math.sqrt(d+1);this._w=.25/e,this._x=(l-s)*e,this._y=(i-c)*e,this._z=(a-r)*e}else if(n>o&&n>u){let e=2*Math.sqrt(1+n-o-u);this._w=(l-s)/e,this._x=.25*e,this._y=(r+a)/e,this._z=(i+c)/e}else if(o>u){let e=2*Math.sqrt(1+o-n-u);this._w=(i-c)/e,this._x=(r+a)/e,this._y=.25*e,this._z=(s+l)/e}else{let e=2*Math.sqrt(1+u-n-o);this._w=(a-r)/e,this._x=(i+c)/e,this._y=(s+l)/e,this._z=.25*e}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(n4(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x*=e,this._y*=e,this._z*=e,this._w*=e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=t._x,s=t._y,c=t._z,l=t._w;return this._x=n*l+a*o+r*c-i*s,this._y=r*l+a*s+i*o-n*c,this._z=i*l+a*c+n*s-r*o,this._w=a*l-n*o-r*s-i*c,this._onChangeCallback(),this}slerp(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=this.dot(e);o<0&&(n=-n,r=-r,i=-i,a=-a,o=-o);let s=1-t;if(o<.9995){let e=Math.acos(o),c=Math.sin(e);s=Math.sin(s*e)/c,t=Math.sin(t*e)/c,this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this._onChangeCallback()}else this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),i=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),i*Math.sin(t),i*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},Q=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw Error(`THREE.Vector3: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw Error(`THREE.Vector3: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(f4.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(f4.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[3]*n+i[6]*r,this.y=i[1]*t+i[4]*n+i[7]*r,this.z=i[2]*t+i[5]*n+i[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=e.elements,a=1/(i[3]*t+i[7]*n+i[11]*r+i[15]);return this.x=(i[0]*t+i[4]*n+i[8]*r+i[12])*a,this.y=(i[1]*t+i[5]*n+i[9]*r+i[13])*a,this.z=(i[2]*t+i[6]*n+i[10]*r+i[14])*a,this}applyQuaternion(e){let t=this.x,n=this.y,r=this.z,i=e.x,a=e.y,o=e.z,s=e.w,c=2*(a*r-o*n),l=2*(o*t-i*r),u=2*(i*n-a*t);return this.x=t+s*c+a*u-o*l,this.y=n+s*l+o*c-i*u,this.z=r+s*u+i*l-a*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[4]*n+i[8]*r,this.y=i[1]*t+i[5]*n+i[9]*r,this.z=i[2]*t+i[6]*n+i[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=n4(this.x,e.x,t.x),this.y=n4(this.y,e.y,t.y),this.z=n4(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=n4(this.x,e,t),this.y=n4(this.y,e,t),this.z=n4(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(n4(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,r=e.y,i=e.z,a=t.x,o=t.y,s=t.z;return this.x=r*s-i*o,this.y=i*a-n*s,this.z=n*o-r*a,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return d4.copy(this).projectOnVector(e),this.sub(d4)}reflect(e){return this.sub(d4.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(n4(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},d4=new Q,f4=new u4,p4=class{static{this.prototype.isMatrix3=!0}constructor(e,t,n,r,i,a,o,s,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c)}set(e,t,n,r,i,a,o,s,c){let l=this.elements;return l[0]=e,l[1]=r,l[2]=o,l[3]=t,l[4]=i,l[5]=s,l[6]=n,l[7]=a,l[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[3],s=n[6],c=n[1],l=n[4],u=n[7],d=n[2],f=n[5],p=n[8],m=r[0],h=r[3],g=r[6],_=r[1],v=r[4],y=r[7],b=r[2],x=r[5],S=r[8];return i[0]=a*m+o*_+s*b,i[3]=a*h+o*v+s*x,i[6]=a*g+o*y+s*S,i[1]=c*m+l*_+u*b,i[4]=c*h+l*v+u*x,i[7]=c*g+l*y+u*S,i[2]=d*m+f*_+p*b,i[5]=d*h+f*v+p*x,i[8]=d*g+f*y+p*S,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8];return t*a*l-t*o*c-n*i*l+n*o*s+r*i*c-r*a*s}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=l*a-o*c,d=o*s-l*i,f=c*i-a*s,p=t*u+n*d+r*f;if(p===0)return this.set(0,0,0,0,0,0,0,0,0);let m=1/p;return e[0]=u*m,e[1]=(r*c-l*n)*m,e[2]=(o*n-r*a)*m,e[3]=d*m,e[4]=(l*t-r*s)*m,e[5]=(r*i-o*t)*m,e[6]=f*m,e[7]=(n*s-c*t)*m,e[8]=(a*t-n*i)*m,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,i,a,o){let s=Math.cos(i),c=Math.sin(i);return this.set(n*s,n*c,-n*(s*a+c*o)+a+e,-r*c,r*s,-r*(-c*a+s*o)+o+t,0,0,1),this}scale(e,t){return b2(`Matrix3: .scale() is deprecated. Use .makeScale() instead.`),this.premultiply(m4.makeScale(e,t)),this}rotate(e){return b2(`Matrix3: .rotate() is deprecated. Use .makeRotation() instead.`),this.premultiply(m4.makeRotation(-e)),this}translate(e,t){return b2(`Matrix3: .translate() is deprecated. Use .makeTranslation() instead.`),this.premultiply(m4.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<9;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}},m4=new p4,h4=new p4().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),g4=new p4().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715),_4=function(){let e={enabled:!0,workingColorSpace:a2,spaces:{},convert:function(e,t,n){return this.enabled===!1||t===n||!t||!n||(this.spaces[t].transfer===`srgb`&&(e.r=v4(e.r),e.g=v4(e.g),e.b=v4(e.b)),this.spaces[t].primaries!==this.spaces[n].primaries&&(e.applyMatrix3(this.spaces[t].toXYZ),e.applyMatrix3(this.spaces[n].fromXYZ)),this.spaces[n].transfer===`srgb`&&(e.r=y4(e.r),e.g=y4(e.g),e.b=y4(e.b))),e},workingToColorSpace:function(e,t){return this.convert(e,this.workingColorSpace,t)},colorSpaceToWorking:function(e,t){return this.convert(e,t,this.workingColorSpace)},getPrimaries:function(e){return this.spaces[e].primaries},getTransfer:function(e){return e===``?o2:this.spaces[e].transfer},getToneMappingMode:function(e){return this.spaces[e].outputColorSpaceConfig.toneMappingMode||`standard`},getLuminanceCoefficients:function(e,t=this.workingColorSpace){return e.fromArray(this.spaces[t].luminanceCoefficients)},define:function(e){Object.assign(this.spaces,e)},_getMatrix:function(e,t,n){return e.copy(this.spaces[n].fromXYZ).multiply(this.spaces[t].toXYZ)},_getDrawingBufferColorSpace:function(e){return this.spaces[e].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(e=this.workingColorSpace){return this.spaces[e].workingColorSpaceConfig.unpackColorSpace}},t=[.64,.33,.3,.6,.15,.06],n=[.2126,.7152,.0722],r=[.3127,.329];return e.define({[a2]:{primaries:t,whitePoint:r,transfer:o2,toXYZ:h4,fromXYZ:g4,luminanceCoefficients:n,workingColorSpaceConfig:{unpackColorSpace:i2},outputColorSpaceConfig:{drawingBufferColorSpace:i2}},[i2]:{primaries:t,whitePoint:r,transfer:s2,toXYZ:h4,fromXYZ:g4,luminanceCoefficients:n,outputColorSpaceConfig:{drawingBufferColorSpace:i2}}}),e}();function v4(e){return e<.04045?e*.0773993808:(e*.9478672986+.0521327014)**2.4}function y4(e){return e<.0031308?e*12.92:1.055*e**.41666-.055}var b4,x4=class{static getDataURL(e,t=`image/png`){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>`u`)return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{b4===void 0&&(b4=p2(`canvas`)),b4.width=e.width,b4.height=e.height;let t=b4.getContext(`2d`);e instanceof ImageData?t.putImageData(e,0,0):t.drawImage(e,0,0,e.width,e.height),n=b4}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap){let t=p2(`canvas`);t.width=e.width,t.height=e.height;let n=t.getContext(`2d`);n.drawImage(e,0,0,e.width,e.height);let r=n.getImageData(0,0,e.width,e.height),i=r.data;for(let e=0;e<i.length;e++)i[e]=v4(i[e]/255)*255;return n.putImageData(r,0,0),t}if(e.data){let t=e.data.slice(0);for(let e=0;e<t.length;e++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[e]=Math.floor(v4(t[e]/255)*255):t[e]=v4(t[e]);return{data:t,width:e.width,height:e.height}}return v2(`ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied.`),e}},S4=0,C4=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:S4++}),this.uuid=t4(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<`u`&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<`u`&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t===null?e.set(0,0,0):e.set(t.width||0,t.height||0,t.depth||0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:``},r=this.data;if(r!==null){let e;if(Array.isArray(r)){e=[];for(let t=0,n=r.length;t<n;t++)r[t].isDataTexture?e.push(w4(r[t].image)):e.push(w4(r[t]))}else e=w4(r);n.url=e}return t||(e.images[this.uuid]=n),n}};function w4(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap?x4.getDataURL(e):e.data?{data:Array.from(e.data),width:e.width,height:e.height,type:e.data.constructor.name}:(v2(`Texture: Unable to serialize Texture.`),{})}var T4=0,E4=new Q,e3=class e extends C2{constructor(t=e.DEFAULT_IMAGE,n=e.DEFAULT_MAPPING,r=u0,i=u0,a=h0,o=_0,s=ov,c=v0,l=e.DEFAULT_ANISOTROPY,u=``){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:T4++}),this.uuid=t4(),this.name=``,this.source=new C4(t),this.mipmaps=[],this.mapping=n,this.channel=0,this.wrapS=r,this.wrapT=i,this.magFilter=a,this.minFilter=o,this.anisotropy=l,this.format=s,this.internalFormat=null,this.type=c,this.offset=new Z(0,0),this.repeat=new Z(1,1),this.center=new Z(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new p4,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(t&&t.depth&&t.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(E4).x}get height(){return this.source.getSize(E4).y}get depth(){return this.source.getSize(E4).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){v2(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?v2(`Texture.setValues(): property '${t}' does not exist.`):r&&n&&r.isVector2&&n.isVector2||r&&n&&r.isVector3&&n.isVector3||r&&n&&r.isMatrix3&&n.isMatrix3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:`Texture`,generator:`Texture.toJSON`},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:`dispose`})}transformUv(e){if(this.mapping!==300)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case l0:e.x-=Math.floor(e.x);break;case u0:e.x=e.x<0?0:1;break;case d0:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x-=Math.floor(e.x)}if(e.y<0||e.y>1)switch(this.wrapT){case l0:e.y-=Math.floor(e.y);break;case u0:e.y=e.y<0?0:1;break;case d0:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y-=Math.floor(e.y)}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};e3.DEFAULT_IMAGE=null,e3.DEFAULT_MAPPING=300,e3.DEFAULT_ANISOTROPY=1;var t3=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,n=0,r=1){this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw Error(`THREE.Vector4: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw Error(`THREE.Vector4: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w===void 0?1:e.w,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*r+a[12]*i,this.y=a[1]*t+a[5]*n+a[9]*r+a[13]*i,this.z=a[2]*t+a[6]*n+a[10]*r+a[14]*i,this.w=a[3]*t+a[7]*n+a[11]*r+a[15]*i,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){let t=n4(e.w,-1,1);this.w=2*Math.acos(t);let n=Math.sqrt(1-t*t);return n<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/n,this.y=e.y/n,this.z=e.z/n),this}setAxisAngleFromRotationMatrix(e){let t,n,r,i,a=.01,o=.1,s=e.elements,c=s[0],l=s[4],u=s[8],d=s[1],f=s[5],p=s[9],m=s[2],h=s[6],g=s[10];if(Math.abs(l-d)<a&&Math.abs(u-m)<a&&Math.abs(p-h)<a){if(Math.abs(l+d)<o&&Math.abs(u+m)<o&&Math.abs(p+h)<o&&Math.abs(c+f+g-3)<o)return this.set(1,0,0,0),this;t=Math.PI;let e=(c+1)/2,s=(f+1)/2,_=(g+1)/2,v=(l+d)/4,y=(u+m)/4,b=(p+h)/4;return e>s&&e>_?e<a?(n=0,i=r=.707106781):(n=Math.sqrt(e),r=v/n,i=y/n):s>_?s<a?(n=.707106781,r=0,i=.707106781):(r=Math.sqrt(s),n=v/r,i=b/r):_<a?(r=n=.707106781,i=0):(i=Math.sqrt(_),n=y/i,r=b/i),this.set(n,r,i,t),this}let _=Math.sqrt((h-p)*(h-p)+(u-m)*(u-m)+(d-l)*(d-l));return Math.abs(_)<.001&&(_=1),this.x=(h-p)/_,this.y=(u-m)/_,this.z=(d-l)/_,this.w=Math.acos((c+f+g-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=n4(this.x,e.x,t.x),this.y=n4(this.y,e.y,t.y),this.z=n4(this.z,e.z,t.z),this.w=n4(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=n4(this.x,e,t),this.y=n4(this.y,e,t),this.z=n4(this.z,e,t),this.w=n4(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(n4(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},n3=class extends C2{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:h0,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new t3(0,0,e,t),this.scissorTest=!1,this.viewport=new t3(0,0,e,t),this.textures=[];let r=n.count;for(let i=0;i<r;i++)this.textures[i]=new e3({width:e,height:t,depth:n.depth}),this.textures[i].isRenderTargetTexture=!0,this.textures[i].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:h0,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let e=0;e<this.textures.length;e++)this.textures[e].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,i=this.textures.length;r<i;r++){let i=this.textures[r],a=i.images?i.images[0]:i.image;a.width=e,a.height=t,a.depth=n,i.isData3DTexture!==!0&&(i.isArrayTexture=a.depth>1)}let r=this._depthTexture;this.textures.length===0&&r!==null&&r.renderTarget===this&&(r.image.width=e,r.image.height=t,r.image.depth=n),this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let n=Object.assign({},e.textures[t].image);this.textures[t].source=new C4(n)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null){if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture}else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:`dispose`})}},r3=class extends n3{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},i3=class extends e3{constructor(e=null,t=1,n=1,r=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=f0,this.minFilter=f0,this.wrapR=u0,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}},a3=class extends e3{constructor(e=null,t=1,n=1,r=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=f0,this.minFilter=f0,this.wrapR=u0,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}},o3=class e{static{this.prototype.isMatrix4=!0}constructor(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h)}set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){let g=this.elements;return g[0]=e,g[4]=t,g[8]=n,g[12]=r,g[1]=i,g[5]=a,g[9]=o,g[13]=s,g[2]=c,g[6]=l,g[10]=u,g[14]=d,g[3]=f,g[7]=p,g[11]=m,g[15]=h,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new e().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,r=1/s3.setFromMatrixColumn(e,0).length(),i=1/s3.setFromMatrixColumn(e,1).length(),a=1/s3.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*i,t[5]=n[5]*i,t[6]=n[6]*i,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,r=e.y,i=e.z,a=Math.cos(n),o=Math.sin(n),s=Math.cos(r),c=Math.sin(r),l=Math.cos(i),u=Math.sin(i);if(e.order===`XYZ`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=-s*u,t[8]=c,t[1]=n+r*c,t[5]=e-i*c,t[9]=-o*s,t[2]=i-e*c,t[6]=r+n*c,t[10]=a*s}else if(e.order===`YXZ`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e+i*o,t[4]=r*o-n,t[8]=a*c,t[1]=a*u,t[5]=a*l,t[9]=-o,t[2]=n*o-r,t[6]=i+e*o,t[10]=a*s}else if(e.order===`ZXY`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e-i*o,t[4]=-a*u,t[8]=r+n*o,t[1]=n+r*o,t[5]=a*l,t[9]=i-e*o,t[2]=-a*c,t[6]=o,t[10]=a*s}else if(e.order===`ZYX`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=r*c-n,t[8]=e*c+i,t[1]=s*u,t[5]=i*c+e,t[9]=n*c-r,t[2]=-c,t[6]=o*s,t[10]=a*s}else if(e.order===`YZX`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=i-e*u,t[8]=r*u+n,t[1]=u,t[5]=a*l,t[9]=-o*l,t[2]=-c*l,t[6]=n*u+r,t[10]=e-i*u}else if(e.order===`XZY`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=-u,t[8]=c*l,t[1]=e*u+i,t[5]=a*l,t[9]=n*u-r,t[2]=r*u-n,t[6]=o*l,t[10]=i*u+e}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(l3,e,u3)}lookAt(e,t,n){let r=this.elements;return p3.subVectors(e,t),p3.lengthSq()===0&&(p3.z=1),p3.normalize(),d3.crossVectors(n,p3),d3.lengthSq()===0&&(Math.abs(n.z)===1?p3.x+=1e-4:p3.z+=1e-4,p3.normalize(),d3.crossVectors(n,p3)),d3.normalize(),f3.crossVectors(p3,d3),r[0]=d3.x,r[4]=f3.x,r[8]=p3.x,r[1]=d3.y,r[5]=f3.y,r[9]=p3.y,r[2]=d3.z,r[6]=f3.z,r[10]=p3.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[4],s=n[8],c=n[12],l=n[1],u=n[5],d=n[9],f=n[13],p=n[2],m=n[6],h=n[10],g=n[14],_=n[3],v=n[7],y=n[11],b=n[15],x=r[0],S=r[4],C=r[8],w=r[12],T=r[1],E=r[5],D=r[9],O=r[13],k=r[2],A=r[6],j=r[10],ee=r[14],M=r[3],te=r[7],ne=r[11],re=r[15];return i[0]=a*x+o*T+s*k+c*M,i[4]=a*S+o*E+s*A+c*te,i[8]=a*C+o*D+s*j+c*ne,i[12]=a*w+o*O+s*ee+c*re,i[1]=l*x+u*T+d*k+f*M,i[5]=l*S+u*E+d*A+f*te,i[9]=l*C+u*D+d*j+f*ne,i[13]=l*w+u*O+d*ee+f*re,i[2]=p*x+m*T+h*k+g*M,i[6]=p*S+m*E+h*A+g*te,i[10]=p*C+m*D+h*j+g*ne,i[14]=p*w+m*O+h*ee+g*re,i[3]=_*x+v*T+y*k+b*M,i[7]=_*S+v*E+y*A+b*te,i[11]=_*C+v*D+y*j+b*ne,i[15]=_*w+v*O+y*ee+b*re,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[12],a=e[1],o=e[5],s=e[9],c=e[13],l=e[2],u=e[6],d=e[10],f=e[14],p=e[3],m=e[7],h=e[11],g=e[15],_=s*f-c*d,v=o*f-c*u,y=o*d-s*u,b=a*f-c*l,x=a*d-s*l,S=a*u-o*l;return t*(m*_-h*v+g*y)-n*(p*_-h*b+g*x)+r*(p*v-m*b+g*S)-i*(p*y-m*x+h*S)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[1],a=e[5],o=e[9],s=e[2],c=e[6],l=e[10];return t*(a*l-o*c)-n*(i*l-o*s)+r*(i*c-a*s)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=e[9],d=e[10],f=e[11],p=e[12],m=e[13],h=e[14],g=e[15],_=t*o-n*a,v=t*s-r*a,y=t*c-i*a,b=n*s-r*o,x=n*c-i*o,S=r*c-i*s,C=l*m-u*p,w=l*h-d*p,T=l*g-f*p,E=u*h-d*m,D=u*g-f*m,O=d*g-f*h,k=_*O-v*D+y*E+b*T-x*w+S*C;if(k===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/k;return e[0]=(o*O-s*D+c*E)*A,e[1]=(r*D-n*O-i*E)*A,e[2]=(m*S-h*x+g*b)*A,e[3]=(d*x-u*S-f*b)*A,e[4]=(s*T-a*O-c*w)*A,e[5]=(t*O-r*T+i*w)*A,e[6]=(h*y-p*S-g*v)*A,e[7]=(l*S-d*y+f*v)*A,e[8]=(a*D-o*T+c*C)*A,e[9]=(n*T-t*D-i*C)*A,e[10]=(p*x-m*y+g*_)*A,e[11]=(u*y-l*x-f*_)*A,e[12]=(o*w-a*E-s*C)*A,e[13]=(t*E-n*w+r*C)*A,e[14]=(m*v-p*b-h*_)*A,e[15]=(l*b-u*v+d*_)*A,this}scale(e){let t=this.elements,n=e.x,r=e.y,i=e.z;return t[0]*=n,t[4]*=r,t[8]*=i,t[1]*=n,t[5]*=r,t[9]*=i,t[2]*=n,t[6]*=r,t[10]*=i,t[3]*=n,t[7]*=r,t[11]*=i,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),r=Math.sin(t),i=1-n,a=e.x,o=e.y,s=e.z,c=i*a,l=i*o;return this.set(c*a+n,c*o-r*s,c*s+r*o,0,c*o+r*s,l*o+n,l*s-r*a,0,c*s-r*o,l*s+r*a,i*s*s+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,i,a){return this.set(1,n,i,0,e,1,a,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){let r=this.elements,i=t._x,a=t._y,o=t._z,s=t._w,c=i+i,l=a+a,u=o+o,d=i*c,f=i*l,p=i*u,m=a*l,h=a*u,g=o*u,_=s*c,v=s*l,y=s*u,b=n.x,x=n.y,S=n.z;return r[0]=(1-(m+g))*b,r[1]=(f+y)*b,r[2]=(p-v)*b,r[3]=0,r[4]=(f-y)*x,r[5]=(1-(d+g))*x,r[6]=(h+_)*x,r[7]=0,r[8]=(p+v)*S,r[9]=(h-_)*S,r[10]=(1-(d+m))*S,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let i=this.determinantAffine();if(i===0)return n.set(1,1,1),t.identity(),this;let a=s3.set(r[0],r[1],r[2]).length(),o=s3.set(r[4],r[5],r[6]).length(),s=s3.set(r[8],r[9],r[10]).length();i<0&&(a=-a),c3.copy(this);let c=1/a,l=1/o,u=1/s;return c3.elements[0]*=c,c3.elements[1]*=c,c3.elements[2]*=c,c3.elements[4]*=l,c3.elements[5]*=l,c3.elements[6]*=l,c3.elements[8]*=u,c3.elements[9]*=u,c3.elements[10]*=u,t.setFromRotationMatrix(c3),n.x=a,n.y=o,n.z=s,this}makePerspective(e,t,n,r,i,a,o=u2,s=!1){let c=this.elements,l=2*i/(t-e),u=2*i/(n-r),d=(t+e)/(t-e),f=(n+r)/(n-r),p,m;if(s)p=i/(a-i),m=a*i/(a-i);else if(o===2e3)p=-(a+i)/(a-i),m=-2*a*i/(a-i);else if(o===2001)p=-a/(a-i),m=-a*i/(a-i);else throw Error(`THREE.Matrix4.makePerspective(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=u,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,n,r,i,a,o=u2,s=!1){let c=this.elements,l=2/(t-e),u=2/(n-r),d=-(t+e)/(t-e),f=-(n+r)/(n-r),p,m;if(s)p=1/(a-i),m=a/(a-i);else if(o===2e3)p=-2/(a-i),m=-(a+i)/(a-i);else if(o===2001)p=-1/(a-i),m=-i/(a-i);else throw Error(`THREE.Matrix4.makeOrthographic(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=0,c[12]=d,c[1]=0,c[5]=u,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<16;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}},s3=new Q,c3=new o3,l3=new Q(0,0,0),u3=new Q(1,1,1),d3=new Q,f3=new Q,p3=new Q,m3=new o3,h3=new u4,g3=class e{constructor(t=0,n=0,r=0,i=e.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=n,this._z=r,this._order=i}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let r=e.elements,i=r[0],a=r[4],o=r[8],s=r[1],c=r[5],l=r[9],u=r[2],d=r[6],f=r[10];switch(t){case`XYZ`:this._y=Math.asin(n4(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-l,f),this._z=Math.atan2(-a,i)):(this._x=Math.atan2(d,c),this._z=0);break;case`YXZ`:this._x=Math.asin(-n4(l,-1,1)),Math.abs(l)<.9999999?(this._y=Math.atan2(o,f),this._z=Math.atan2(s,c)):(this._y=Math.atan2(-u,i),this._z=0);break;case`ZXY`:this._x=Math.asin(n4(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-u,f),this._z=Math.atan2(-a,c)):(this._y=0,this._z=Math.atan2(s,i));break;case`ZYX`:this._y=Math.asin(-n4(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(s,i)):(this._x=0,this._z=Math.atan2(-a,c));break;case`YZX`:this._z=Math.asin(n4(s,-1,1)),Math.abs(s)<.9999999?(this._x=Math.atan2(-l,c),this._y=Math.atan2(-u,i)):(this._x=0,this._y=Math.atan2(o,f));break;case`XZY`:this._z=Math.asin(-n4(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,c),this._y=Math.atan2(o,i)):(this._x=Math.atan2(-l,f),this._y=0);break;default:v2(`Euler: .setFromRotationMatrix() encountered an unknown order: `+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return m3.makeRotationFromQuaternion(e),this.setFromRotationMatrix(m3,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return h3.setFromEuler(this),this.setFromQuaternion(h3,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};g3.DEFAULT_ORDER=`XYZ`;var _3=class{constructor(){this.mask=1}set(e){this.mask=1<<e>>>0}enable(e){this.mask|=1<<e}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e}disable(e){this.mask&=~(1<<e)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return!!(this.mask&1<<e)}},v3=0,y3=new Q,b3=new u4,x3=new o3,S3=new Q,C3=new Q,w3=new Q,T3=new u4,E3=new Q(1,0,0),e6=new Q(0,1,0),t6=new Q(0,0,1),n6={type:`added`},r6={type:`removed`},i6={type:`childadded`,child:null},a6={type:`childremoved`,child:null},o6=!0,s6=!0,c6=class e extends C2{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:v3++}),this.uuid=t4(),this.name=``,this.type=`Object3D`,this.parent=null,this.children=[],this.up=e.DEFAULT_UP.clone();let t=new Q,n=new g3,r=new u4,i=new Q(1,1,1);n._onChange(function(){r.setFromEuler(n,!1)}),r._onChange(function(){n.setFromQuaternion(r,void 0,!1)}),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:n},quaternion:{configurable:!0,enumerable:!0,value:r},scale:{configurable:!0,enumerable:!0,value:i},modelViewMatrix:{value:new o3},normalMatrix:{value:new p4}}),this.matrix=new o3,this.matrixWorld=new o3,this.matrixAutoUpdate=o6,this.matrixWorldAutoUpdate=s6,this.matrixWorldNeedsUpdate=!1,this.layers=new _3,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return b3.setFromAxisAngle(e,t),this.quaternion.multiply(b3),this}rotateOnWorldAxis(e,t){return b3.setFromAxisAngle(e,t),this.quaternion.premultiply(b3),this}rotateX(e){return this.rotateOnAxis(E3,e)}rotateY(e){return this.rotateOnAxis(e6,e)}rotateZ(e){return this.rotateOnAxis(t6,e)}translateOnAxis(e,t){return y3.copy(e).applyQuaternion(this.quaternion),this.position.add(y3.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(E3,e)}translateY(e){return this.translateOnAxis(e6,e)}translateZ(e){return this.translateOnAxis(t6,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(x3.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?S3.copy(e):S3.set(e,t,n);let r=this.parent;this.updateWorldMatrix(!0,!1),C3.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?x3.lookAt(C3,S3,this.up):x3.lookAt(S3,C3,this.up),this.quaternion.setFromRotationMatrix(x3),r&&(x3.extractRotation(r.matrixWorld),b3.setFromRotationMatrix(x3),this.quaternion.premultiply(b3.invert()))}add(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return e===this?(y2(`Object3D.add: object can't be added as a child of itself.`,e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(n6),i6.child=e,this.dispatchEvent(i6),i6.child=null):y2(`Object3D.add: object not an instance of THREE.Object3D.`,e),this)}remove(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.remove(arguments[e]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(r6),a6.child=e,this.dispatchEvent(a6),a6.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),x3.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),x3.multiply(e.parent.matrixWorld)),e.applyMatrix4(x3),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(n6),i6.child=e,this.dispatchEvent(i6),i6.child=null,this}getObjectById(e){return this.getObjectByProperty(`id`,e)}getObjectByName(e){return this.getObjectByProperty(`name`,e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){let r=this.children[n].getObjectByProperty(e,t);if(r!==void 0)return r}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let r=this.children;for(let i=0,a=r.length;i<a;i++)r[i].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(C3,e,w3),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(C3,T3,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,r=e.z,i=this.matrix.elements;i[12]+=t-i[0]*t-i[4]*n-i[8]*r,i[13]+=n-i[1]*t-i[5]*n-i[9]*r,i[14]+=r-i[2]*t-i[6]*n-i[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1)===!0&&(n=!0),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let e=this.children;for(let t=0,r=e.length;t<r;t++)e[t].updateWorldMatrix(!1,!0,n)}return n}toJSON(e){let t=e===void 0||typeof e==`string`,n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:`Object`,generator:`Object3D.toJSON`});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,r.matrixWorldAutoUpdate=this.matrixWorldAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isMesh&&(r.count=this.count),this.isInstancedMesh&&(r.type=`InstancedMesh`,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON()),this.morphTexture!==null&&(r.morphTexture=this.morphTexture.toJSON(e))),this.isBatchedMesh&&(r.type=`BatchedMesh`,r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(e=>({...e,boundingBox:e.boundingBox?e.boundingBox.toJSON():void 0,boundingSphere:e.boundingSphere?e.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(e=>({...e})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function i(t,n){return t[n.uuid]===void 0&&(t[n.uuid]=n.toJSON(e)),n.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=i(e.geometries,this.geometry);let t=this.geometry.parameters;if(t!==void 0&&t.shapes!==void 0){let n=t.shapes;if(Array.isArray(n))for(let t=0,r=n.length;t<r;t++){let r=n[t];i(e.shapes,r)}else i(e.shapes,n)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(i(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0){if(Array.isArray(this.material)){let t=[];for(let n=0,r=this.material.length;n<r;n++)t.push(i(e.materials,this.material[n]));r.material=t}else r.material=i(e.materials,this.material)}if(this.children.length>0){r.children=[];for(let t=0;t<this.children.length;t++)r.children.push(this.children[t].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let t=0;t<this.animations.length;t++){let n=this.animations[t];r.animations.push(i(e.animations,n))}}if(t){let t=a(e.geometries),r=a(e.materials),i=a(e.textures),o=a(e.images),s=a(e.shapes),c=a(e.skeletons),l=a(e.animations),u=a(e.nodes);t.length>0&&(n.geometries=t),r.length>0&&(n.materials=r),i.length>0&&(n.textures=i),o.length>0&&(n.images=o),s.length>0&&(n.shapes=s),c.length>0&&(n.skeletons=c),l.length>0&&(n.animations=l),u.length>0&&(n.nodes=u)}return n.object=r,n;function a(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot===null?null:e.pivot.clone(),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let t=0;t<e.children.length;t++){let n=e.children[t];this.add(n.clone())}return this}dispose(){this.dispatchEvent({type:`dispose`})}static get DEFAULT_MATRIX_AUTO_UPDATE(){return b2(`Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.`),o6}static set DEFAULT_MATRIX_AUTO_UPDATE(e){b2(`Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.`),o6=e}static get DEFAULT_MATRIX_WORLD_AUTO_UPDATE(){return b2(`Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.`),s6}static set DEFAULT_MATRIX_WORLD_AUTO_UPDATE(e){b2(`Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.`),s6=e}};c6.DEFAULT_UP=new Q(0,1,0);var l6=class extends c6{constructor(){super(),this.isGroup=!0,this.type=`Group`}},u6={type:`move`},d6=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new l6,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new l6,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new Q,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new Q),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new l6,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new Q,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new Q,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:`connected`,data:e}),this}disconnect(e){return this.dispatchEvent({type:`disconnected`,data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,i=null,a=null,o=this._targetRay,s=this._grip,c=this._hand;if(e&&t.session.visibilityState!==`visible-blurred`){if(c&&e.hand){a=!0;for(let r of e.hand.values()){let e=t.getJointPose(r,n),i=this._getHandJoint(c,r);e!==null&&(i.matrix.fromArray(e.transform.matrix),i.matrix.decompose(i.position,i.quaternion,i.scale),i.matrixWorldNeedsUpdate=!0,i.jointRadius=e.radius),i.visible=e!==null}let r=c.joints[`index-finger-tip`],i=c.joints[`thumb-tip`],o=r.position.distanceTo(i.position);c.inputState.pinching&&o>.025?(c.inputState.pinching=!1,this.dispatchEvent({type:`pinchend`,handedness:e.handedness,target:this})):!c.inputState.pinching&&o<=.015&&(c.inputState.pinching=!0,this.dispatchEvent({type:`pinchstart`,handedness:e.handedness,target:this}))}else s!==null&&e.gripSpace&&(i=t.getPose(e.gripSpace,n))!==null&&(s.matrix.fromArray(i.transform.matrix),s.matrix.decompose(s.position,s.quaternion,s.scale),s.matrixWorldNeedsUpdate=!0,i.linearVelocity?(s.hasLinearVelocity=!0,s.linearVelocity.copy(i.linearVelocity)):s.hasLinearVelocity=!1,i.angularVelocity?(s.hasAngularVelocity=!0,s.angularVelocity.copy(i.angularVelocity)):s.hasAngularVelocity=!1,s.eventsEnabled&&s.dispatchEvent({type:`gripUpdated`,data:e,target:this}));o!==null&&((r=t.getPose(e.targetRaySpace,n))===null&&i!==null&&(r=i),r!==null&&(o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.matrixWorldNeedsUpdate=!0,r.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(r.linearVelocity)):o.hasLinearVelocity=!1,r.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(r.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(u6)))}return o!==null&&(o.visible=r!==null),s!==null&&(s.visible=i!==null),c!==null&&(c.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new l6;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},f6={aliceblue:0xf0f8ff,antiquewhite:0xfaebd7,aqua:65535,aquamarine:8388564,azure:0xf0ffff,beige:0xf5f5dc,bisque:0xffe4c4,black:0,blanchedalmond:0xffebcd,blue:255,blueviolet:9055202,brown:0xa52a2a,burlywood:0xdeb887,cadetblue:6266528,chartreuse:8388352,chocolate:0xd2691e,coral:0xff7f50,cornflowerblue:6591981,cornsilk:0xfff8dc,crimson:0xdc143c,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:0xb8860b,darkgray:0xa9a9a9,darkgreen:25600,darkgrey:0xa9a9a9,darkkhaki:0xbdb76b,darkmagenta:9109643,darkolivegreen:5597999,darkorange:0xff8c00,darkorchid:0x9932cc,darkred:9109504,darksalmon:0xe9967a,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:0xff1493,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:0xb22222,floralwhite:0xfffaf0,forestgreen:2263842,fuchsia:0xff00ff,gainsboro:0xdcdcdc,ghostwhite:0xf8f8ff,gold:0xffd700,goldenrod:0xdaa520,gray:8421504,green:32768,greenyellow:0xadff2f,grey:8421504,honeydew:0xf0fff0,hotpink:0xff69b4,indianred:0xcd5c5c,indigo:4915330,ivory:0xfffff0,khaki:0xf0e68c,lavender:0xe6e6fa,lavenderblush:0xfff0f5,lawngreen:8190976,lemonchiffon:0xfffacd,lightblue:0xadd8e6,lightcoral:0xf08080,lightcyan:0xe0ffff,lightgoldenrodyellow:0xfafad2,lightgray:0xd3d3d3,lightgreen:9498256,lightgrey:0xd3d3d3,lightpink:0xffb6c1,lightsalmon:0xffa07a,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:0xb0c4de,lightyellow:0xffffe0,lime:65280,limegreen:3329330,linen:0xfaf0e6,magenta:0xff00ff,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:0xba55d3,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:0xc71585,midnightblue:1644912,mintcream:0xf5fffa,mistyrose:0xffe4e1,moccasin:0xffe4b5,navajowhite:0xffdead,navy:128,oldlace:0xfdf5e6,olive:8421376,olivedrab:7048739,orange:0xffa500,orangered:0xff4500,orchid:0xda70d6,palegoldenrod:0xeee8aa,palegreen:0x98fb98,paleturquoise:0xafeeee,palevioletred:0xdb7093,papayawhip:0xffefd5,peachpuff:0xffdab9,peru:0xcd853f,pink:0xffc0cb,plum:0xdda0dd,powderblue:0xb0e0e6,purple:8388736,rebeccapurple:6697881,red:0xff0000,rosybrown:0xbc8f8f,royalblue:4286945,saddlebrown:9127187,salmon:0xfa8072,sandybrown:0xf4a460,seagreen:3050327,seashell:0xfff5ee,sienna:0xa0522d,silver:0xc0c0c0,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:0xfffafa,springgreen:65407,steelblue:4620980,tan:0xd2b48c,teal:32896,thistle:0xd8bfd8,tomato:0xff6347,turquoise:4251856,violet:0xee82ee,wheat:0xf5deb3,white:0xffffff,whitesmoke:0xf5f5f5,yellow:0xffff00,yellowgreen:0x9acd32},p6={h:0,s:0,l:0},m6={h:0,s:0,l:0};function h6(e,t,n){return n<0&&(n+=1),n>1&&--n,n<1/6?e+(t-e)*6*n:n<.5?t:n<2/3?e+(t-e)*6*(2/3-n):e}var g6=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let t=e;t&&t.isColor?this.copy(t):typeof t==`number`?this.setHex(t):typeof t==`string`&&this.setStyle(t)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=i2){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,_4.colorSpaceToWorking(this,t),this}setRGB(e,t,n,r=_4.workingColorSpace){return this.r=e,this.g=t,this.b=n,_4.colorSpaceToWorking(this,r),this}setHSL(e,t,n,r=_4.workingColorSpace){if(e=r4(e,1),t=n4(t,0,1),n=n4(n,0,1),t===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+t):n+t-n*t,i=2*n-r;this.r=h6(i,r,e+1/3),this.g=h6(i,r,e),this.b=h6(i,r,e-1/3)}return _4.colorSpaceToWorking(this,r),this}setStyle(e,t=i2){function n(t){t!==void 0&&parseFloat(t)<1&&v2(`Color: Alpha component of `+e+` will be ignored.`)}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let i,a=r[1],o=r[2];switch(a){case`rgb`:case`rgba`:if(i=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(255,parseInt(i[1],10))/255,Math.min(255,parseInt(i[2],10))/255,Math.min(255,parseInt(i[3],10))/255,t);if(i=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(100,parseFloat(i[1]))/100,Math.min(100,parseFloat(i[2]))/100,Math.min(100,parseFloat(i[3]))/100,t);break;case`hsl`:case`hsla`:if(i=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setHSL(parseFloat(i[1])/360,parseFloat(i[2])/100,parseFloat(i[3])/100,t);break;default:v2(`Color: Unknown color model `+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let n=r[1],i=n.length;if(i===3)return this.setRGB(parseInt(n.charAt(0),16)/15,parseInt(n.charAt(1),16)/15,parseInt(n.charAt(2),16)/15,t);if(i===6)return this.setHex(parseInt(n,16),t);v2(`Color: Invalid hex color `+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=i2){let n=f6[e.toLowerCase()];return n===void 0?v2(`Color: Unknown color `+e):this.setHex(n,t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=v4(e.r),this.g=v4(e.g),this.b=v4(e.b),this}copyLinearToSRGB(e){return this.r=y4(e.r),this.g=y4(e.g),this.b=y4(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=i2){return _4.workingToColorSpace(_6.copy(this),e),Math.round(n4(_6.r*255,0,255))*65536+Math.round(n4(_6.g*255,0,255))*256+Math.round(n4(_6.b*255,0,255))}getHexString(e=i2){return(`000000`+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=_4.workingColorSpace){_4.workingToColorSpace(_6.copy(this),t);let n=_6.r,r=_6.g,i=_6.b,a=Math.max(n,r,i),o=Math.min(n,r,i),s,c,l=(o+a)/2;if(o===a)c=s=0;else{let e=a-o;switch(c=l<=.5?e/(a+o):e/(2-a-o),a){case n:s=(r-i)/e+(r<i?6:0);break;case r:s=(i-n)/e+2;break;case i:s=(n-r)/e+4}s/=6}return e.h=s,e.s=c,e.l=l,e}getRGB(e,t=_4.workingColorSpace){return _4.workingToColorSpace(_6.copy(this),t),e.r=_6.r,e.g=_6.g,e.b=_6.b,e}getStyle(e=i2){_4.workingToColorSpace(_6.copy(this),e);let t=_6.r,n=_6.g,r=_6.b;return e===`srgb`?`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`:`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`}offsetHSL(e,t,n){return this.getHSL(p6),this.setHSL(p6.h+e,p6.s+t,p6.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(p6),e.getHSL(m6),p6.s===0&&(p6.h=m6.h),m6.s===0&&(m6.h=p6.h);let n=i4(p6.h,m6.h,t),r=i4(p6.s,m6.s,t),i=i4(p6.l,m6.l,t);return this.setHSL(n,r,i),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,r=this.b,i=e.elements;return this.r=i[0]*t+i[3]*n+i[6]*r,this.g=i[1]*t+i[4]*n+i[7]*r,this.b=i[2]*t+i[5]*n+i[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},_6=new g6;g6.NAMES=f6;var v6=class extends c6{constructor(){super(),this.isScene=!0,this.type=`Scene`,this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new g3,this.environmentIntensity=1,this.environmentRotation=new g3,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background===null?null:e.background.clone(),this.environment=e.environment===null?null:e.environment.clone(),this.fog=e.fog===null?null:e.fog.clone(),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial===null?null:e.overrideMaterial.clone(),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},y6=new Q,b6=new Q,x6=new Q,S6=new Q,C6=new Q,w6=new Q,T6=new Q,E6=new Q,eb=new Q,tb=new Q,nb=new t3,rb=new t3,ib=new t3,ab=class e{constructor(e=new Q,t=new Q,n=new Q){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),y6.subVectors(e,t),r.cross(y6);let i=r.lengthSq();return i>0?r.multiplyScalar(1/Math.sqrt(i)):r.set(0,0,0)}static getBarycoord(e,t,n,r,i){y6.subVectors(r,t),b6.subVectors(n,t),x6.subVectors(e,t);let a=y6.dot(y6),o=y6.dot(b6),s=y6.dot(x6),c=b6.dot(b6),l=b6.dot(x6),u=a*c-o*o;if(u===0)return i.set(0,0,0),null;let d=1/u,f=(c*s-o*l)*d,p=(a*l-o*s)*d;return i.set(1-f-p,p,f)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,S6)!==null&&S6.x>=0&&S6.y>=0&&S6.x+S6.y<=1}static getInterpolation(e,t,n,r,i,a,o,s){return this.getBarycoord(e,t,n,r,S6)===null?(s.x=0,s.y=0,`z`in s&&(s.z=0),`w`in s&&(s.w=0),null):(s.setScalar(0),s.addScaledVector(i,S6.x),s.addScaledVector(a,S6.y),s.addScaledVector(o,S6.z),s)}static getInterpolatedAttribute(e,t,n,r,i,a){return nb.setScalar(0),rb.setScalar(0),ib.setScalar(0),nb.fromBufferAttribute(e,t),rb.fromBufferAttribute(e,n),ib.fromBufferAttribute(e,r),a.setScalar(0),a.addScaledVector(nb,i.x),a.addScaledVector(rb,i.y),a.addScaledVector(ib,i.z),a}static isFrontFacing(e,t,n,r){return y6.subVectors(n,t),b6.subVectors(e,t),y6.cross(b6).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return y6.subVectors(this.c,this.b),b6.subVectors(this.a,this.b),y6.cross(b6).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return e.getNormal(this.a,this.b,this.c,t)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,n){return e.getBarycoord(t,this.a,this.b,this.c,n)}getInterpolation(t,n,r,i,a){return e.getInterpolation(t,this.a,this.b,this.c,n,r,i,a)}containsPoint(t){return e.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return e.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,r=this.b,i=this.c,a,o;C6.subVectors(r,n),w6.subVectors(i,n),E6.subVectors(e,n);let s=C6.dot(E6),c=w6.dot(E6);if(s<=0&&c<=0)return t.copy(n);eb.subVectors(e,r);let l=C6.dot(eb),u=w6.dot(eb);if(l>=0&&u<=l)return t.copy(r);let d=s*u-l*c;if(d<=0&&s>=0&&l<=0&&s-l>0)return a=s/(s-l),t.copy(n).addScaledVector(C6,a);tb.subVectors(e,i);let f=C6.dot(tb),p=w6.dot(tb);if(p>=0&&f<=p)return t.copy(i);let m=f*c-s*p;if(m<=0&&c>=0&&p<=0)return o=c/(c-p),t.copy(n).addScaledVector(w6,o);let h=l*p-f*u;if(h<=0&&u-l>=0&&f-p>=0)return T6.subVectors(i,r),o=(u-l)/(u-l+(f-p)),t.copy(r).addScaledVector(T6,o);let g=1/(h+m+d);return a=m*g,o=d*g,t.copy(n).addScaledVector(C6,a).addScaledVector(w6,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},ob=class{constructor(e=new Q(1/0,1/0,1/0),t=new Q(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(cb.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(cb.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=cb.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let r=n.getAttribute(`position`);if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let t=0,n=r.count;t<n;t++)e.isMesh===!0?e.getVertexPosition(t,cb):cb.fromBufferAttribute(r,t),cb.applyMatrix4(e.matrixWorld),this.expandByPoint(cb);else e.boundingBox===void 0?(n.boundingBox===null&&n.computeBoundingBox(),lb.copy(n.boundingBox)):(e.boundingBox===null&&e.computeBoundingBox(),lb.copy(e.boundingBox)),lb.applyMatrix4(e.matrixWorld),this.union(lb)}let r=e.children;for(let e=0,n=r.length;e<n;e++)this.expandByObject(r[e],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return!e.isEmpty()&&(this.clampPoint(e.center,cb),cb.distanceToSquared(e.center)<=e.radius*e.radius)}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty()||(this.getCenter(gb),_b.subVectors(this.max,gb),ub.subVectors(e.a,gb),db.subVectors(e.b,gb),fb.subVectors(e.c,gb),!xb(bb,ub,db,fb,_b)))return!1;pb.subVectors(db,ub),mb.subVectors(fb,db),hb.subVectors(ub,fb);let t=[0,-pb.z,pb.y,0,-mb.z,mb.y,0,-hb.z,hb.y,pb.z,0,-pb.x,mb.z,0,-mb.x,hb.z,0,-hb.x,-pb.y,pb.x,0,-mb.y,mb.x,0,-hb.y,hb.x,0];return xb(t,ub,db,fb,_b)?(vb.crossVectors(pb,mb),t=[vb.x,vb.y,vb.z],xb(t,ub,db,fb,_b)):!1}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,cb).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(cb).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()||(sb[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),sb[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),sb[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),sb[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),sb[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),sb[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),sb[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),sb[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(sb)),this}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},sb=[new Q,new Q,new Q,new Q,new Q,new Q,new Q,new Q],cb=new Q,lb=new ob,ub=new Q,db=new Q,fb=new Q,pb=new Q,mb=new Q,hb=new Q,gb=new Q,_b=new Q,vb=new Q,yb=new Q,bb=[1,0,0,0,1,0,0,0,1];function xb(e,t,n,r,i){for(let a=0,o=e.length-3;a<=o;a+=3){yb.fromArray(e,a);let o=i.x*Math.abs(yb.x)+i.y*Math.abs(yb.y)+i.z*Math.abs(yb.z),s=t.dot(yb),c=n.dot(yb),l=r.dot(yb);if(Math.max(-Math.max(s,c,l),Math.min(s,c,l))>o)return!1}return!0}var Sb=new Q,Cb=new Z,wb=0,Tb=class extends C2{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw TypeError(`THREE.BufferAttribute: array should be a Typed Array.`);this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:wb++}),this.name=``,this.array=e,this.itemSize=t,this.count=e===void 0?0:e.length/t,this.normalized=n,this.usage=l2,this.updateRanges=[],this.gpuType=w0,this.version=0,this._normalizationScale=e===void 0?void 0:o4(e)}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,i=this.itemSize;r<i;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)Cb.fromBufferAttribute(this,t),Cb.applyMatrix3(e),this.setXY(t,Cb.x,Cb.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)Sb.fromBufferAttribute(this,t),Sb.applyMatrix3(e),this.setXYZ(t,Sb.x,Sb.y,Sb.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)Sb.fromBufferAttribute(this,t),Sb.applyMatrix4(e),this.setXYZ(t,Sb.x,Sb.y,Sb.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Sb.fromBufferAttribute(this,t),Sb.applyNormalMatrix(e),this.setXYZ(t,Sb.x,Sb.y,Sb.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Sb.fromBufferAttribute(this,t),Sb.transformDirection(e),this.setXYZ(t,Sb.x,Sb.y,Sb.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=i,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:`dispose`})}_denormalize(e){let t=this._normalizationScale;return t===void 0?s4(e,this.array):Math.max(e/t,-1)}_normalize(e){let t=this._normalizationScale;return t===void 0?c4(e,this.array):Math.round(e*t)}},Eb=class extends Tb{constructor(e,t,n){super(new Uint16Array(e),t,n)}},e8=class extends Tb{constructor(e,t,n){super(new Uint32Array(e),t,n)}},t8=class extends Tb{constructor(e,t,n){super(new Float32Array(e),t,n)}},n8=new ob,r8=new Q,i8=new Q,a8=class{constructor(e=new Q,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t===void 0?n8.setFromPoints(e).getCenter(n):n.copy(t);let r=0;for(let t=0,i=e.length;t<i;t++)r=Math.max(r,n.distanceToSquared(e[t]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return this.radius>=0&&e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){if(this.isEmpty()||e.isEmpty())return!1;let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius*=e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;r8.subVectors(e,this.center);let t=r8.lengthSq();if(t>this.radius*this.radius){let e=Math.sqrt(t),n=(e-this.radius)*.5;this.center.addScaledVector(r8,n/e),this.radius+=n}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(i8.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(r8.copy(e.center).add(i8)),this.expandByPoint(r8.copy(e.center).sub(i8))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},o8=0,s8=new o3,c8=new c6,l8=new Q,u8=new ob,d8=new ob,f8=new Q,p8=new Q,m8=new Q,h8=class e extends C2{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:o8++}),this.uuid=t4(),this.name=``,this.type=`BufferGeometry`,this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return this.index=Array.isArray(e)?new(d2(e)?e8:Eb)(e,1):e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let t=new p4().getNormalMatrix(e);n.applyNormalMatrix(t),n.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return s8.makeRotationFromQuaternion(e),this.applyMatrix4(s8),this}rotateX(e){return s8.makeRotationX(e),this.applyMatrix4(s8),this}rotateY(e){return s8.makeRotationY(e),this.applyMatrix4(s8),this}rotateZ(e){return s8.makeRotationZ(e),this.applyMatrix4(s8),this}translate(e,t,n){return s8.makeTranslation(e,t,n),this.applyMatrix4(s8),this}scale(e,t,n){return s8.makeScale(e,t,n),this.applyMatrix4(s8),this}lookAt(e){return c8.lookAt(e),c8.updateMatrix(),this.applyMatrix4(c8.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(l8).negate(),this.translate(l8.x,l8.y,l8.z),this}setFromPoints(e){let t=this.getAttribute(`position`);if(t===void 0){let t=[];for(let n=0,r=e.length;n<r;n++){let r=e[n];t.push(r.x,r.y,r.z||0)}this.setAttribute(`position`,new t8(t,3))}else{let n=Math.min(e.length,t.count);for(let r=0;r<n;r++){let n=e[r];t.setXYZ(r,n.x,n.y,n.z||0)}e.length>t.count&&v2(`BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry.`),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ob);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)y2(`BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.`,this),this.boundingBox.set(new Q(-1/0,-1/0,-1/0),new Q(1/0,1/0,1/0));else{if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];u8.setFromBufferAttribute(n),this.morphTargetsRelative?(p8.addVectors(this.boundingBox.min,u8.min),m8.addVectors(this.boundingBox.max,u8.max),this.boundingBox.expandByPoint(p8),this.boundingBox.expandByPoint(m8)):(this.boundingBox.expandByPoint(u8.min),this.boundingBox.expandByPoint(u8.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&y2(`BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.`,this)}}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new a8);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)y2(`BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.`,this),this.boundingSphere.set(new Q,1/0);else if(e){let n=this.boundingSphere.center;if(u8.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];d8.setFromBufferAttribute(n),this.morphTargetsRelative?(p8.addVectors(u8.min,d8.min),m8.addVectors(u8.max,d8.max),u8.expandByPoint(p8),u8.expandByPoint(m8)):(u8.expandByPoint(d8.min),u8.expandByPoint(d8.max))}u8.getCenter(n);let r=0;for(let t=0,i=e.count;t<i;t++)f8.fromBufferAttribute(e,t),r=Math.max(r,n.distanceToSquared(f8));if(t)for(let i=0,a=t.length;i<a;i++){let a=t[i],o=this.morphTargetsRelative;for(let t=0,i=a.count;t<i;t++)f8.fromBufferAttribute(a,t),o&&(l8.fromBufferAttribute(e,t),f8.add(l8)),r=Math.max(r,n.distanceToSquared(f8))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&y2(`BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.`,this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){y2(`BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)`);return}let n=t.position,r=t.normal,i=t.uv,a=this.getAttribute(`tangent`);(a===void 0||a.count!==n.count)&&(a=new Tb(new Float32Array(4*n.count),4),this.setAttribute(`tangent`,a));let o=[],s=[],c=new Uint8Array(n.count);for(let e=0;e<n.count;e++)o[e]=new Q,s[e]=new Q;let l=new Q,u=new Q,d=new Q,f=new Z,p=new Z,m=new Z,h=new Q,g=new Q;function _(e,t,r){c[e]=c[t]=c[r]=1,l.fromBufferAttribute(n,e),u.fromBufferAttribute(n,t),d.fromBufferAttribute(n,r),f.fromBufferAttribute(i,e),p.fromBufferAttribute(i,t),m.fromBufferAttribute(i,r),u.sub(l),d.sub(l),p.sub(f),m.sub(f);let a=1/(p.x*m.y-m.x*p.y);isFinite(a)&&(h.copy(u).multiplyScalar(m.y).addScaledVector(d,-p.y).multiplyScalar(a),g.copy(d).multiplyScalar(p.x).addScaledVector(u,-m.x).multiplyScalar(a),o[e].add(h),o[t].add(h),o[r].add(h),s[e].add(g),s[t].add(g),s[r].add(g))}let v=this.groups;v.length===0&&(v=[{start:0,count:e.count}]);for(let t=0,n=v.length;t<n;++t){let n=v[t],r=n.start,i=n.count;for(let t=r,n=Math.min(e.count,r+i);t<n;t+=3)_(e.getX(t+0),e.getX(t+1),e.getX(t+2))}let y=new Q,b=new Q,x=new Q,S=new Q;function C(e){x.fromBufferAttribute(r,e),S.copy(x);let t=o[e];y.copy(t),y.sub(x.multiplyScalar(x.dot(t))).normalize(),y.lengthSq()===0&&(Math.abs(S.x)<.9?y.set(1,0,0):y.set(0,1,0),y.crossVectors(S,y).normalize()),b.crossVectors(S,t);let n=b.dot(s[e])<0?-1:1;a.setXYZW(e,y.x,y.y,y.z,n)}for(let e=0,t=n.count;e<t;++e)c[e]&&C(e);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute(`position`);if(t!==void 0){let n=this.getAttribute(`normal`);if(n===void 0||n.count!==t.count)n=new Tb(new Float32Array(t.count*3),3),this.setAttribute(`normal`,n);else for(let e=0,t=n.count;e<t;e++)n.setXYZ(e,0,0,0);let r=new Q,i=new Q,a=new Q,o=new Q,s=new Q,c=new Q,l=new Q,u=new Q;if(e)for(let d=0,f=e.count;d<f;d+=3){let f=e.getX(d+0),p=e.getX(d+1),m=e.getX(d+2);r.fromBufferAttribute(t,f),i.fromBufferAttribute(t,p),a.fromBufferAttribute(t,m),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),o.fromBufferAttribute(n,f),s.fromBufferAttribute(n,p),c.fromBufferAttribute(n,m),o.add(l),s.add(l),c.add(l),n.setXYZ(f,o.x,o.y,o.z),n.setXYZ(p,s.x,s.y,s.z),n.setXYZ(m,c.x,c.y,c.z)}else for(let e=0,o=t.count;e<o;e+=3)r.fromBufferAttribute(t,e+0),i.fromBufferAttribute(t,e+1),a.fromBufferAttribute(t,e+2),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),n.setXYZ(e+0,l.x,l.y,l.z),n.setXYZ(e+1,l.x,l.y,l.z),n.setXYZ(e+2,l.x,l.y,l.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)f8.fromBufferAttribute(e,t),f8.normalize(),e.setXYZ(t,f8.x,f8.y,f8.z)}toNonIndexed(){function t(e,t){let n=e.array,r=e.itemSize,i=e.normalized,a=new n.constructor(t.length*r),o=0,s=0;for(let i=0,c=t.length;i<c;i++){o=e.isInterleavedBufferAttribute?t[i]*e.data.stride+e.offset:t[i]*r;for(let e=0;e<r;e++)a[s++]=n[o++]}return new Tb(a,r,i)}if(this.index===null)return v2(`BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.`),this;let n=new e,r=this.index.array,i=this.attributes;for(let e in i){let a=t(i[e],r);n.setAttribute(e,a)}let a=this.morphAttributes;for(let e in a){let i=[],o=a[e];for(let e=0,n=o.length;e<n;e++){let n=t(o[e],r);i.push(n)}n.morphAttributes[e]=i}n.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let e=0,t=o.length;e<t;e++){let t=o[e];n.addGroup(t.start,t.count,t.materialIndex)}return n}toJSON(){let e={metadata:{version:4.7,type:`BufferGeometry`,generator:`BufferGeometry.toJSON`}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?`BufferGeometry`:this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let t=this.parameters;for(let n in t)t[n]!==void 0&&(e[n]=t[n]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let t in n){let r=n[t];e.data.attributes[t]=r.toJSON(e.data)}let r={},i=!1;for(let t in this.morphAttributes){let n=this.morphAttributes[t],a=[];for(let t=0,r=n.length;t<r;t++){let r=n[t];a.push(r.toJSON(e.data))}a.length>0&&(r[t]=a,i=!0)}i&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let r=e.attributes;for(let e in r){let n=r[e];this.setAttribute(e,n.clone(t))}let i=e.morphAttributes;for(let e in i){let n=[],r=i[e];for(let e=0,i=r.length;e<i;e++)n.push(r[e].clone(t));this.morphAttributes[e]=n}this.morphTargetsRelative=e.morphTargetsRelative;let a=e.groups;for(let e=0,t=a.length;e<t;e++){let t=a[e];this.addGroup(t.start,t.count,t.materialIndex)}let o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());let s=e.boundingSphere;return s!==null&&(this.boundingSphere=s.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:`dispose`})}},g8=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e===void 0?0:e.length/t,this.usage=l2,this.updateRanges=[],this.version=0,this.uuid=t4()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let r=0,i=this.stride;r<i;r++)this.array[e+r]=t.array[n+r];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=_8(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=this.array.slice(0).buffer);let n=new this.array.constructor(e.arrayBuffers[t]),r=new this.constructor(n,this.stride);return r.setUsage(this.usage),r}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=_8(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=Array.from(new Uint32Array(this.array.slice(0).buffer)));let n={uuid:this.uuid,buffer:t,type:this.array.constructor.name,stride:this.stride};return n.usage=this.usage,n}};function _8(e){return e.buffer._uuid===void 0&&(e.buffer._uuid=t4()),e.byteOffset===0&&e.byteLength===e.buffer.byteLength?e.buffer._uuid:e.buffer._uuid+`:`+e.byteOffset+`:`+e.byteLength}var v8=new Q,y8=class e{constructor(e,t,n,r=!1){this.isInterleavedBufferAttribute=!0,this.name=``,this.data=e,this.itemSize=t,this.offset=n,this.normalized=r,this._normalizationScale=e===void 0?void 0:o4(e.array)}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)v8.fromBufferAttribute(this,t),v8.applyMatrix4(e),this.setXYZ(t,v8.x,v8.y,v8.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)v8.fromBufferAttribute(this,t),v8.applyNormalMatrix(e),this.setXYZ(t,v8.x,v8.y,v8.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)v8.fromBufferAttribute(this,t),v8.transformDirection(e),this.setXYZ(t,v8.x,v8.y,v8.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=this._denormalize(t)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=this._denormalize(t)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=this._denormalize(t)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=this._denormalize(t)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this}setXYZW(e,t,n,r,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r),i=this._normalize(i)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this.data.array[e+3]=i,this}clone(t){if(t===void 0){g2(`InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.`);let e=[];for(let t=0;t<this.count;t++){let n=t*this.data.stride+this.offset;for(let t=0;t<this.itemSize;t++)e.push(this.data.array[n+t])}return new Tb(new this.array.constructor(e),this.itemSize,this.normalized)}return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new e(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){g2(`InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.`);let e=[];for(let t=0;t<this.count;t++){let n=t*this.data.stride+this.offset;for(let t=0;t<this.itemSize;t++)e.push(this.data.array[n+t])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}_denormalize(e){let t=this._normalizationScale;return t===void 0?s4(e,this.data.array):Math.max(e/t,-1)}_normalize(e){let t=this._normalizationScale;return t===void 0?c4(e,this.data.array):Math.round(e*t)}},b8=new Q,x8=new Q,S8=new p4,C8=class{constructor(e=new Q(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let r=b8.subVectors(n,t).cross(x8.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let r=e.delta(b8),i=this.normal.dot(r);if(i===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let a=-(e.start.dot(this.normal)+this.constant)/i;return n===!0&&(a<0||a>1)?null:t.copy(e.start).addScaledVector(r,a)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||S8.getNormalMatrix(e),r=this.coplanarPoint(b8).applyMatrix4(e),i=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(i),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},w8=0,T8=class extends C2{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:w8++}),this.uuid=t4(),this.name=``,this.type=`Material`,this.blending=1,this.side=0,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=204,this.blendDst=205,this.blendEquation=100,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new g6(0,0,0),this.blendAlpha=0,this.depthFunc=3,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=519,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=c2,this.stencilZFail=c2,this.stencilZPass=c2,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){v2(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?v2(`Material: '${t}' is not a property of THREE.${this.type}.`):r&&r.isColor?r.set(n):r&&r.isVector2&&n&&n.isVector2||r&&r.isEuler&&n&&n.isEuler||r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:`Material`,generator:`Material.toJSON`}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(e=>e.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}if(t){let t=r(e.textures),i=r(e.images);t.length>0&&(n.textures=t),i.length>0&&(n.images=i)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new g6().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance===null?1/0:e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(e=>new C8().fromJSON(e))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(this.vertexColors=typeof e.vertexColors==`number`?e.vertexColors>0:e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let t=e.normalScale;Array.isArray(t)===!1&&(t=[t,t]),this.normalScale=new Z().fromArray(t)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new Z().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let e=t.length;n=Array(e);for(let r=0;r!==e;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:`dispose`})}set needsUpdate(e){e===!0&&this.version++}},E8=new Q,ex=new Q,tx=new Q,nx=new Q,rx=class{constructor(e=new Q,t=new Q(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,E8)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=E8.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(E8.copy(this.origin).addScaledVector(this.direction,t),E8.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){ex.copy(e).add(t).multiplyScalar(.5),tx.copy(t).sub(e).normalize(),nx.copy(this.origin).sub(ex);let i=e.distanceTo(t)*.5,a=-this.direction.dot(tx),o=nx.dot(this.direction),s=-nx.dot(tx),c=nx.lengthSq(),l=Math.abs(1-a*a),u,d,f,p;if(l>0){if(u=a*s-o,d=a*o-s,p=i*l,u>=0){if(d>=-p){if(d<=p){let e=1/l;u*=e,d*=e,f=u*(u+a*d+2*o)+d*(a*u+d+2*s)+c}else d=i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d=-i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d<=-p?(u=Math.max(0,-(-a*i+o)),d=u>0?-i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c):d<=p?(u=0,d=Math.min(Math.max(-i,-s),i),f=d*(d+2*s)+c):(u=Math.max(0,-(a*i+o)),d=u>0?i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c)}else d=a>0?-i:i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,u),r&&r.copy(ex).addScaledVector(tx,d),f}intersectSphere(e,t){if(e.radius<0)return null;E8.subVectors(e.center,this.origin);let n=E8.dot(this.direction),r=E8.dot(E8)-n*n,i=e.radius*e.radius;if(r>i)return null;let a=Math.sqrt(i-r),o=n-a,s=n+a;return s<0?null:o<0?this.at(s,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,i,a,o,s,c=1/this.direction.x,l=1/this.direction.y,u=1/this.direction.z,d=this.origin;return c>=0?(n=(e.min.x-d.x)*c,r=(e.max.x-d.x)*c):(n=(e.max.x-d.x)*c,r=(e.min.x-d.x)*c),l>=0?(i=(e.min.y-d.y)*l,a=(e.max.y-d.y)*l):(i=(e.max.y-d.y)*l,a=(e.min.y-d.y)*l),n>a||i>r||((i>n||isNaN(n))&&(n=i),(a<r||isNaN(r))&&(r=a),u>=0?(o=(e.min.z-d.z)*u,s=(e.max.z-d.z)*u):(o=(e.max.z-d.z)*u,s=(e.min.z-d.z)*u),n>s||o>r)||((o>n||n!==n)&&(n=o),(s<r||r!==r)&&(r=s),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,E8)!==null}intersectTriangle(e,t,n,r,i){let a=this.origin,o=this.direction,s=o.x,c=o.y,l=o.z,u=e.x-a.x,d=e.y-a.y,f=e.z-a.z,p=t.x-a.x,m=t.y-a.y,h=t.z-a.z,g=n.x-a.x,_=n.y-a.y,v=n.z-a.z,y=Math.abs(s),b=Math.abs(c),x=Math.abs(l),S,C,w,T,E,D,O,k,A,j,ee,M;if(y>=b&&y>=x?(w=s,D=u,A=p,M=g,s>=0?(S=c,C=l,T=d,E=f,O=m,k=h,j=_,ee=v):(S=l,C=c,T=f,E=d,O=h,k=m,j=v,ee=_)):b>=x?(w=c,D=d,A=m,M=_,c>=0?(S=l,C=s,T=f,E=u,O=h,k=p,j=v,ee=g):(S=s,C=l,T=u,E=f,O=p,k=h,j=g,ee=v)):(w=l,D=f,A=h,M=v,l>=0?(S=s,C=c,T=u,E=d,O=p,k=m,j=g,ee=_):(S=c,C=s,T=d,E=u,O=m,k=p,j=_,ee=g)),w===0)return null;let te=S/w,ne=C/w,re=1/w,ie=T-te*D,ae=E-ne*D,oe=O-te*A,se=k-ne*A,ce=j-te*M,le=ee-ne*M,ue=ce*se-le*oe,N=ie*le-ae*ce,de=oe*ae-se*ie;if(r){if(ue<0||N<0||de<0)return null}else if((ue<0||N<0||de<0)&&(ue>0||N>0||de>0))return null;let fe=ue+N+de;if(fe===0)return null;let pe=re*(ue*D+N*A+de*M);return(fe>0?pe<0:pe>0)?null:this.at(pe/fe,i)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},ix=class extends T8{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type=`MeshBasicMaterial`,this.color=new g6(0xffffff),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new g3,this.combine=0,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},ax=new o3,ox=new rx,sx=new a8,cx=new Q,lx=new Q,ux=new Q,dx=new Q,fx=new Q,px=new Q,mx=new Q,hx=new Z,gx=new Z,_x=new Z,vx=new t3,yx=new t3,bx=new Q,xx=new Q,Sx=class extends c6{constructor(e=new h8,t=new ix){super(),this.isMesh=!0,this.type=`Mesh`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this.count=e.count,this}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}getVertexPosition(e,t){return this.getVertexAttribute(`position`,e,t)}getVertexAttribute(e,t,n){let r=this.geometry,i=r.attributes[e],a=r.morphAttributes[e],o=r.morphTargetsRelative;n.fromBufferAttribute(i,t);let s=this.morphTargetInfluences;if(a&&s){yx.setScalar(0);for(let e=0,r=a.length;e<r;e++){let r=s[e];r!==0&&(vx.fromBufferAttribute(a[e],t),o?yx.addScaledVector(vx,r):yx.addScaledVector(vx.sub(n),r))}n.add(yx)}return n}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.material,i=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),sx.copy(n.boundingSphere),sx.applyMatrix4(i),ox.copy(e.ray).recast(e.near),sx.containsPoint(ox.origin)===!1&&(ox.intersectSphere(sx,cx)===null||ox.origin.distanceToSquared(cx)>(e.far-e.near)**2)||(ax.copy(i).invert(),ox.copy(e.ray).applyMatrix4(ax),(n.boundingBox===null||ox.intersectsBox(n.boundingBox)!==!1)&&this._computeIntersections(e,t,ox)))}_computeIntersections(e,t,n){let r,i=this.geometry,a=this.material,o=i.index,s=i.attributes.position,c=i.attributes.uv,l=i.attributes.uv1,u=i.attributes.normal,d=i.groups,f=i.drawRange;if(o!==null){if(Array.isArray(a))for(let i=0,s=d.length;i<s;i++){let s=d[i],p=a[s.materialIndex],m=Math.max(s.start,f.start),h=Math.min(o.count,Math.min(s.start+s.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=o.getX(i),d=o.getX(i+1),f=o.getX(i+2);(r=wx(this,p,e,n,c,l,u,a,d,f))&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=s.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),s=Math.min(o.count,f.start+f.count);for(let d=i,f=s;d<f;d+=3){let i=o.getX(d),s=o.getX(d+1),f=o.getX(d+2);(r=wx(this,a,e,n,c,l,u,i,s,f))&&(r.faceIndex=Math.floor(d/3),t.push(r))}}}else if(s!==void 0){if(Array.isArray(a))for(let i=0,o=d.length;i<o;i++){let o=d[i],p=a[o.materialIndex],m=Math.max(o.start,f.start),h=Math.min(s.count,Math.min(o.start+o.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=i,s=i+1,d=i+2;(r=wx(this,p,e,n,c,l,u,a,s,d))&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=o.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),o=Math.min(s.count,f.start+f.count);for(let s=i,d=o;s<d;s+=3){let i=s,o=s+1,d=s+2;(r=wx(this,a,e,n,c,l,u,i,o,d))&&(r.faceIndex=Math.floor(s/3),t.push(r))}}}}};function Cx(e,t,n,r,i,a,o,s){if((t.side===1?r.intersectTriangle(o,a,i,!0,s):r.intersectTriangle(i,a,o,t.side===0,s))===null)return null;xx.copy(s),xx.applyMatrix4(e.matrixWorld);let c=n.ray.origin.distanceTo(xx);return c<n.near||c>n.far?null:{distance:c,point:xx.clone(),object:e}}function wx(e,t,n,r,i,a,o,s,c,l){e.getVertexAttribute(`position`,s,lx),e.getVertexAttribute(`position`,c,ux),e.getVertexAttribute(`position`,l,dx);let u=Cx(e,t,n,r,lx,ux,dx,bx);if(u){let t=new Q;ab.getBarycoord(bx,lx,ux,dx,t),i&&(e.getVertexAttribute(`uv`,s,hx),e.getVertexAttribute(`uv`,c,gx),e.getVertexAttribute(`uv`,l,_x),u.uv=new Z().addScaledVector(hx,t.x).addScaledVector(gx,t.y).addScaledVector(_x,t.z)),a&&(e.getVertexAttribute(`uv1`,s,hx),e.getVertexAttribute(`uv1`,c,gx),e.getVertexAttribute(`uv1`,l,_x),u.uv1=new Z().addScaledVector(hx,t.x).addScaledVector(gx,t.y).addScaledVector(_x,t.z)),o&&(e.getVertexAttribute(`normal`,s,fx),e.getVertexAttribute(`normal`,c,px),e.getVertexAttribute(`normal`,l,mx),u.normal=new Q().addScaledVector(fx,t.x).addScaledVector(px,t.y).addScaledVector(mx,t.z),u.normal.dot(r.direction)>0&&u.normal.multiplyScalar(-1));let n={a:s,b:c,c:l,normal:new Q,materialIndex:0};ab.getNormal(lx,ux,dx,n.normal),u.face=n,u.barycoord=t}return u}var Tx=class extends e3{constructor(e=null,t=1,n=1,r,i,a,o,s,c=f0,l=f0,u,d){super(null,a,o,s,c,l,r,i,u,d),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},Ex=new a8,e5=new Z(.5,.5),t5=new Q,n5=class{constructor(e=new C8,t=new C8,n=new C8,r=new C8,i=new C8,a=new C8){this.planes=[e,t,n,r,i,a]}set(e,t,n,r,i,a){let o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(r),o[4].copy(i),o[5].copy(a),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=u2,n=!1){let r=this.planes,i=e.elements,a=i[0],o=i[1],s=i[2],c=i[3],l=i[4],u=i[5],d=i[6],f=i[7],p=i[8],m=i[9],h=i[10],g=i[11],_=i[12],v=i[13],y=i[14],b=i[15];if(r[0].setComponents(c-a,f-l,g-p,b-_).normalize(),r[1].setComponents(c+a,f+l,g+p,b+_).normalize(),r[2].setComponents(c+o,f+u,g+m,b+v).normalize(),r[3].setComponents(c-o,f-u,g-m,b-v).normalize(),n)r[4].setComponents(s,d,h,y).normalize(),r[5].setComponents(c-s,f-d,g-h,b-y).normalize();else if(r[4].setComponents(c-s,f-d,g-h,b-y).normalize(),t===2e3)r[5].setComponents(c+s,f+d,g+h,b+y).normalize();else if(t===2001)r[5].setComponents(s,d,h,y).normalize();else throw Error(`THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: `+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Ex.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Ex.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Ex)}intersectsSprite(e){return Ex.center.set(0,0,0),Ex.radius=.7071067811865476+e5.distanceTo(e.center),Ex.applyMatrix4(e.matrixWorld),this.intersectsSphere(Ex)}intersectsSphere(e){let t=this.planes,n=e.center,r=-e.radius;for(let e=0;e<6;e++)if(t[e].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let r=t[n];if(t5.x=r.normal.x>0?e.max.x:e.min.x,t5.y=r.normal.y>0?e.max.y:e.min.y,t5.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(t5)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},r5=new o3,i5=class e{constructor(){this.coordinateSystem=u2,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,n=this._frustums;for(let e=0;e<t.length;e++){let r=t[e];r5.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[e]===void 0&&(n[e]=new n5),n[e].setFromProjectionMatrix(r5,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,n=e._frustums;for(let r=0;r<e._count;r++)t[r]===void 0&&(t[r]=new n5),t[r].copy(n[r]);return this._count=e._count,this}clone(){return new e().copy(this)}},a5=class extends T8{constructor(e){super(),this.isLineBasicMaterial=!0,this.type=`LineBasicMaterial`,this.color=new g6(0xffffff),this.map=null,this.linewidth=1,this.linecap=`round`,this.linejoin=`round`,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},o5=new Q,s5=new Q,c5=new o3,l5=new rx,u5=new a8,d5=new Q,f5=new Q,p5=class extends c6{constructor(e=new h8,t=new a5){super(),this.isLine=!0,this.type=`Line`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let e=1,r=t.count;e<r;e++)o5.fromBufferAttribute(t,e-1),s5.fromBufferAttribute(t,e),n[e]=n[e-1],n[e]+=o5.distanceTo(s5);e.setAttribute(`lineDistance`,new t8(n,1))}else v2(`Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.`);return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,i=e.params.Line.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),u5.copy(n.boundingSphere),u5.applyMatrix4(r),u5.radius+=i,e.ray.intersectsSphere(u5)===!1)return;c5.copy(r).invert(),l5.copy(e.ray).applyMatrix4(c5);let o=i/r.getMaxScaleOnAxis(),s=o*o,c=this.isLineSegments?2:1,l=n.index,u=n.attributes.position;if(l!==null){let n=Math.max(0,a.start),r=Math.min(l.count,a.start+a.count);for(let i=n,a=r-1;i<a;i+=c){let n=l.getX(i),r=l.getX(i+1),a=m5(this,e,l5,s,n,r,i);a&&t.push(a)}if(this.isLineLoop){let i=l.getX(r-1),a=l.getX(n),o=m5(this,e,l5,s,i,a,r-1);o&&t.push(o)}}else{let n=Math.max(0,a.start),r=Math.min(u.count,a.start+a.count);for(let i=n,a=r-1;i<a;i+=c){let n=m5(this,e,l5,s,i,i+1,i);n&&t.push(n)}if(this.isLineLoop){let i=m5(this,e,l5,s,r-1,n,r-1);i&&t.push(i)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}};function m5(e,t,n,r,i,a,o){let s=e.geometry.attributes.position;if(o5.fromBufferAttribute(s,i),s5.fromBufferAttribute(s,a),n.distanceSqToSegment(o5,s5,d5,f5)>r)return;d5.applyMatrix4(e.matrixWorld);let c=t.ray.origin.distanceTo(d5);if(!(c<t.near||c>t.far))return{distance:c,point:f5.clone().applyMatrix4(e.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:e}}var h5=new Q,g5=new Q,_5=class extends p5{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type=`LineSegments`}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let e=0,r=t.count;e<r;e+=2)h5.fromBufferAttribute(t,e),g5.fromBufferAttribute(t,e+1),n[e]=e===0?0:n[e-1],n[e+1]=n[e]+h5.distanceTo(g5);e.setAttribute(`lineDistance`,new t8(n,1))}else v2(`LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.`);return this}},v5=class extends e3{constructor(e=[],t=301,n,r,i,a,o,s,c,l){super(e,t,n,r,i,a,o,s,c,l),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},y5=class extends e3{constructor(e,t,n=C0,r,i,a,o=f0,s=f0,c,l=sv,u=1){if(l!==1026&&l!==1027)throw Error(`THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat`);super({width:e,height:t,depth:u},r,i,a,o,s,l,n,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new C4(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},b5=class extends y5{constructor(e,t=C0,n=301,r,i,a=f0,o=f0,s,c=sv){let l={width:e,height:e,depth:1},u=[l,l,l,l,l,l];super(e,e,t,n,r,i,a,o,s,c),this.image=u,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},x5=class extends e3{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},S5=class e extends h8{constructor(e=1,t=1,n=1,r=1,i=1,a=1){super(),this.type=`BoxGeometry`,this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:i,depthSegments:a};let o=this;r=Math.floor(r),i=Math.floor(i),a=Math.floor(a);let s=[],c=[],l=[],u=[],d=0,f=0;p(`z`,`y`,`x`,-1,-1,n,t,e,a,i,0),p(`z`,`y`,`x`,1,-1,n,t,-e,a,i,1),p(`x`,`z`,`y`,1,1,e,n,t,r,a,2),p(`x`,`z`,`y`,1,-1,e,n,-t,r,a,3),p(`x`,`y`,`z`,1,-1,e,t,n,r,i,4),p(`x`,`y`,`z`,-1,-1,e,t,-n,r,i,5),this.setIndex(s),this.setAttribute(`position`,new t8(c,3)),this.setAttribute(`normal`,new t8(l,3)),this.setAttribute(`uv`,new t8(u,2));function p(e,t,n,r,i,a,p,m,h,g,_){let v=a/h,y=p/g,b=a/2,x=p/2,S=m/2,C=h+1,w=g+1,T=0,E=0,D=new Q;for(let a=0;a<w;a++){let o=a*y-x;for(let s=0;s<C;s++)D[e]=(s*v-b)*r,D[t]=o*i,D[n]=S,c.push(D.x,D.y,D.z),D[e]=0,D[t]=0,D[n]=m>0?1:-1,l.push(D.x,D.y,D.z),u.push(s/h),u.push(1-a/g),T+=1}for(let e=0;e<g;e++)for(let t=0;t<h;t++){let n=d+t+C*e,r=d+t+C*(e+1),i=d+(t+1)+C*(e+1),a=d+(t+1)+C*e;s.push(n,r,a),s.push(r,i,a),E+=6}o.addGroup(f,E,_),f+=E,d+=T}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}},C5=class{constructor(){this.type=`Curve`,this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){v2(`Curve: .getPoint() not implemented.`)}getPointAt(e,t){let n=this.getUtoTmapping(e);return this.getPoint(n,t)}getPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return t}getSpacedPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPointAt(n/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],n,r=this.getPoint(0),i=0;t.push(0);for(let a=1;a<=e;a++)n=this.getPoint(a/e),i+=n.distanceTo(r),t.push(i),r=n;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){let n=this.getLengths(),r=0,i=n.length,a;a=t||e*n[i-1];let o=0,s=i-1,c;for(;o<=s;)if(r=Math.floor(o+(s-o)/2),(c=n[r]-a)<0)o=r+1;else if(c>0)s=r-1;else{s=r;break}if(r=s,n[r]===a)return r/(i-1);let l=n[r],u=n[r+1]-l,d=(a-l)/u;return(r+d)/(i-1)}getTangent(e,t){let n=1e-4,r=e-n,i=e+n;r<0&&(r=0),i>1&&(i=1);let a=this.getPoint(r),o=this.getPoint(i),s=t||(a.isVector2?new Z:new Q);return s.copy(o).sub(a).normalize(),s}getTangentAt(e,t){let n=this.getUtoTmapping(e);return this.getTangent(n,t)}computeFrenetFrames(e,t=!1){let n=new Q,r=[],i=[],a=[],o=new Q,s=new o3;for(let t=0;t<=e;t++){let n=t/e;r[t]=this.getTangentAt(n,new Q)}i[0]=new Q,a[0]=new Q;let c=Number.MAX_VALUE,l=Math.abs(r[0].x),u=Math.abs(r[0].y),d=Math.abs(r[0].z);l<=c&&(c=l,n.set(1,0,0)),u<=c&&(c=u,n.set(0,1,0)),d<=c&&n.set(0,0,1),o.crossVectors(r[0],n).normalize(),i[0].crossVectors(r[0],o),a[0].crossVectors(r[0],i[0]);for(let t=1;t<=e;t++){if(i[t]=i[t-1].clone(),a[t]=a[t-1].clone(),o.crossVectors(r[t-1],r[t]),o.length()>2**-52){o.normalize();let e=Math.acos(n4(r[t-1].dot(r[t]),-1,1));i[t].applyMatrix4(s.makeRotationAxis(o,e))}a[t].crossVectors(r[t],i[t])}if(t===!0){let t=Math.acos(n4(i[0].dot(i[e]),-1,1));t/=e,r[0].dot(o.crossVectors(i[0],i[e]))>0&&(t=-t);for(let n=1;n<=e;n++)i[n].applyMatrix4(s.makeRotationAxis(r[n],t*n)),a[n].crossVectors(r[n],i[n])}return{tangents:r,normals:i,binormals:a}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let e={metadata:{version:4.7,type:`Curve`,generator:`Curve.toJSON`}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}},w5=class extends C5{constructor(e=0,t=0,n=1,r=1,i=0,a=Math.PI*2,o=!1,s=0){super(),this.isEllipseCurve=!0,this.type=`EllipseCurve`,this.aX=e,this.aY=t,this.xRadius=n,this.yRadius=r,this.aStartAngle=i,this.aEndAngle=a,this.aClockwise=o,this.aRotation=s}getPoint(e,t=new Z){let n=t,r=Math.PI*2,i=this.aEndAngle-this.aStartAngle,a=Math.abs(i)<2**-52;for(;i<0;)i+=r;for(;i>r;)i-=r;i<2**-52&&(i=a?0:r),this.aClockwise===!0&&!a&&(i===r?i=-r:i-=r);let o=this.aStartAngle+e*i,s=this.aX+this.xRadius*Math.cos(o),c=this.aY+this.yRadius*Math.sin(o);if(this.aRotation!==0){let e=Math.cos(this.aRotation),t=Math.sin(this.aRotation),n=s-this.aX,r=c-this.aY;s=n*e-r*t+this.aX,c=n*t+r*e+this.aY}return n.set(s,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},T5=class extends w5{constructor(e,t,n,r,i,a){super(e,t,n,n,r,i,a),this.isArcCurve=!0,this.type=`ArcCurve`}};function E5(){let e=0,t=0,n=0,r=0;function i(i,a,o,s){e=i,t=o,n=-3*i+3*a-2*o-s,r=2*i-2*a+o+s}return{initCatmullRom:function(e,t,n,r,a){i(t,n,a*(n-e),a*(r-t))},initNonuniformCatmullRom:function(e,t,n,r,a,o,s){let c=(t-e)/a-(n-e)/(a+o)+(n-t)/o,l=(n-t)/o-(r-t)/(o+s)+(r-n)/s;c*=o,l*=o,i(t,n,c,l)},calc:function(i){let a=i*i,o=a*i;return e+t*i+n*a+r*o}}}var e7=new Q,t7=new Q,n7=new E5,r7=new E5,i7=new E5,a7=class extends C5{constructor(e=[],t=!1,n=`centripetal`,r=.5){super(),this.isCatmullRomCurve3=!0,this.type=`CatmullRomCurve3`,this.points=e,this.closed=t,this.curveType=n,this.tension=r}getPoint(e,t=new Q){let n=t,r=this.points,i=r.length,a=(i-+!this.closed)*e,o=Math.floor(a),s=a-o,c,l;this.closed?o+=o>0?0:(Math.floor(Math.abs(o)/i)+1)*i:s===0&&o===i-1&&(o=i-2,s=1),this.closed||o>0?c=r[(o-1)%i]:(t7.subVectors(r[0],r[1]).add(r[0]),c=t7);let u=r[o%i],d=r[(o+1)%i];if(this.closed||o+2<i?l=r[(o+2)%i]:(e7.subVectors(r[i-1],r[i-2]).add(r[i-1]),l=e7),this.curveType===`centripetal`||this.curveType===`chordal`){let e=this.curveType===`chordal`?.5:.25,t=c.distanceToSquared(u)**+e,n=u.distanceToSquared(d)**+e,r=d.distanceToSquared(l)**+e;n<1e-4&&(n=1),t<1e-4&&(t=n),r<1e-4&&(r=n),n7.initNonuniformCatmullRom(c.x,u.x,d.x,l.x,t,n,r),r7.initNonuniformCatmullRom(c.y,u.y,d.y,l.y,t,n,r),i7.initNonuniformCatmullRom(c.z,u.z,d.z,l.z,t,n,r)}else this.curveType===`catmullrom`&&(n7.initCatmullRom(c.x,u.x,d.x,l.x,this.tension),r7.initCatmullRom(c.y,u.y,d.y,l.y,this.tension),i7.initCatmullRom(c.z,u.z,d.z,l.z,this.tension));return n.set(n7.calc(s),r7.calc(s),i7.calc(s)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(n.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let n=this.points[t];e.points.push(n.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(new Q().fromArray(n))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function o7(e,t,n,r,i){let a=(r-t)*.5,o=(i-n)*.5,s=e*e,c=e*s;return(2*n-2*r+a+o)*c+(-3*n+3*r-2*a-o)*s+a*e+n}function s7(e,t,n,r){return function(e,t){let n=1-e;return n*n*t}(e,t)+function(e,t){return 2*(1-e)*e*t}(e,n)+function(e,t){return e*e*t}(e,r)}function c7(e,t,n,r,i){return function(e,t){let n=1-e;return n*n*n*t}(e,t)+function(e,t){let n=1-e;return 3*n*n*e*t}(e,n)+function(e,t){return 3*(1-e)*e*e*t}(e,r)+function(e,t){return e*e*e*t}(e,i)}var l7=class extends C5{constructor(e=new Z,t=new Z,n=new Z,r=new Z){super(),this.isCubicBezierCurve=!0,this.type=`CubicBezierCurve`,this.v0=e,this.v1=t,this.v2=n,this.v3=r}getPoint(e,t=new Z){let n=t,r=this.v0,i=this.v1,a=this.v2,o=this.v3;return n.set(c7(e,r.x,i.x,a.x,o.x),c7(e,r.y,i.y,a.y,o.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},u7=class extends C5{constructor(e=new Q,t=new Q,n=new Q,r=new Q){super(),this.isCubicBezierCurve3=!0,this.type=`CubicBezierCurve3`,this.v0=e,this.v1=t,this.v2=n,this.v3=r}getPoint(e,t=new Q){let n=t,r=this.v0,i=this.v1,a=this.v2,o=this.v3;return n.set(c7(e,r.x,i.x,a.x,o.x),c7(e,r.y,i.y,a.y,o.y),c7(e,r.z,i.z,a.z,o.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},d7=class extends C5{constructor(e=new Z,t=new Z){super(),this.isLineCurve=!0,this.type=`LineCurve`,this.v1=e,this.v2=t}getPoint(e,t=new Z){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new Z){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},f7=class extends C5{constructor(e=new Q,t=new Q){super(),this.isLineCurve3=!0,this.type=`LineCurve3`,this.v1=e,this.v2=t}getPoint(e,t=new Q){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new Q){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},p7=class extends C5{constructor(e=new Z,t=new Z,n=new Z){super(),this.isQuadraticBezierCurve=!0,this.type=`QuadraticBezierCurve`,this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new Z){let n=t,r=this.v0,i=this.v1,a=this.v2;return n.set(s7(e,r.x,i.x,a.x),s7(e,r.y,i.y,a.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},m7=class extends C5{constructor(e=new Q,t=new Q,n=new Q){super(),this.isQuadraticBezierCurve3=!0,this.type=`QuadraticBezierCurve3`,this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new Q){let n=t,r=this.v0,i=this.v1,a=this.v2;return n.set(s7(e,r.x,i.x,a.x),s7(e,r.y,i.y,a.y),s7(e,r.z,i.z,a.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},h7=class extends C5{constructor(e=[]){super(),this.isSplineCurve=!0,this.type=`SplineCurve`,this.points=e}getPoint(e,t=new Z){let n=t,r=this.points,i=(r.length-1)*e,a=Math.floor(i),o=i-a,s=r[a===0?a:a-1],c=r[a],l=r[a>r.length-2?r.length-1:a+1],u=r[a>r.length-3?r.length-1:a+2];return n.set(o7(o,s.x,c.x,l.x,u.x),o7(o,s.y,c.y,l.y,u.y)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(n.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let n=this.points[t];e.points.push(n.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(new Z().fromArray(n))}return this}},g7=Object.freeze({__proto__:null,ArcCurve:T5,CatmullRomCurve3:a7,CubicBezierCurve:l7,CubicBezierCurve3:u7,EllipseCurve:w5,LineCurve:d7,LineCurve3:f7,QuadraticBezierCurve:p7,QuadraticBezierCurve3:m7,SplineCurve:h7}),_7=class extends C5{constructor(){super(),this.type=`CurvePath`,this.curves=[],this.autoClose=!1,this.cacheLengths=null}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let n=e.isVector2===!0?`LineCurve`:`LineCurve3`;this.curves.push(new g7[n](t,e))}return this}getPoint(e,t){let n=e*this.getLength(),r=this.getCurveLengths(),i=0;for(;i<r.length;){if(r[i]>=n){let e=r[i]-n,a=this.curves[i],o=a.getLength(),s=o===0?0:1-e/o;return a.getPointAt(s,t)}i++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let n=0,r=this.curves.length;n<r;n++)t+=this.curves[n].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],n;for(let r=0,i=this.curves;r<i.length;r++){let a=i[r],o=a.isEllipseCurve?e*2:a.isLineCurve||a.isLineCurve3?1:a.isSplineCurve?e*a.points.length:e,s=a.getPoints(o);for(let e=0;e<s.length;e++){let r=s[e];n&&n.equals(r)||(t.push(r),n=r)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,n=e.curves.length;t<n;t++){let n=e.curves[t];this.curves.push(n.clone())}return this.autoClose=e.autoClose,this.cacheLengths=null,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,n=this.curves.length;t<n;t++){let n=this.curves[t];e.curves.push(n.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,n=e.curves.length;t<n;t++){let n=e.curves[t];this.curves.push(new g7[n.type]().fromJSON(n))}return this.cacheLengths=null,this}},v7=class extends _7{constructor(e){super(),this.type=`Path`,this.currentPoint=new Z,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,n=e.length;t<n;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let n=new d7(this.currentPoint.clone(),new Z(e,t));return this.curves.push(n),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,n,r){let i=new p7(this.currentPoint.clone(),new Z(e,t),new Z(n,r));return this.curves.push(i),this.currentPoint.set(n,r),this}bezierCurveTo(e,t,n,r,i,a){let o=new l7(this.currentPoint.clone(),new Z(e,t),new Z(n,r),new Z(i,a));return this.curves.push(o),this.currentPoint.set(i,a),this}splineThru(e){let t=new h7([this.currentPoint.clone()].concat(e));return this.curves.push(t),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,n,r,i,a){let o=this.currentPoint.x,s=this.currentPoint.y;return this.absarc(e+o,t+s,n,r,i,a),this}absarc(e,t,n,r,i,a){return this.absellipse(e,t,n,n,r,i,a),this}ellipse(e,t,n,r,i,a,o,s){let c=this.currentPoint.x,l=this.currentPoint.y;return this.absellipse(e+c,t+l,n,r,i,a,o,s),this}absellipse(e,t,n,r,i,a,o,s){let c=new w5(e,t,n,r,i,a,o,s);if(this.curves.length>0){let e=c.getPoint(0);e.equals(this.currentPoint)||this.lineTo(e.x,e.y)}this.curves.push(c);let l=c.getPoint(1);return this.currentPoint.copy(l),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},y7=class extends v7{constructor(e){super(e),this.uuid=t4(),this.type=`Shape`,this.holes=[]}getPointsHoles(e){let t=[];for(let n=0,r=this.holes.length;n<r;n++)t[n]=this.holes[n].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,n=e.holes.length;t<n;t++){let n=e.holes[t];this.holes.push(n.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,n=this.holes.length;t<n;t++){let n=this.holes[t];e.holes.push(n.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,n=e.holes.length;t<n;t++){let n=e.holes[t];this.holes.push(new v7().fromJSON(n))}return this}};function b7(e,t,n=2){let r=t&&t.length,i=r?t[0]*n:e.length,a=x7(e,0,i,n,!0),o=[],s,c,l;if(!a||a.next===a.prev)return o;if(r&&(a=t9(e,t,a,n)),e.length>80*n){s=e[0],c=e[1];let t=s,r=c;for(let a=n;a<i;a+=n){let n=e[a],i=e[a+1];n<s&&(s=n),i<c&&(c=i),n>t&&(t=n),i>r&&(r=i)}l=Math.max(t-s,r-c),l=l===0?0:32767/l}return C7(a,o,n,s,c,l,0),o}function x7(e,t,n,r,i){let a;if(i===T9(e,t,n,r)>0)for(let i=t;i<n;i+=r)a=S9(i/r|0,e[i],e[i+1],a);else for(let i=n-r;i>=t;i-=r)a=S9(i/r|0,e[i],e[i+1],a);return a&&m9(a,a.next)&&(C9(a),a=a.next),a}function S7(e,t){if(!e)return e;t||=e;let n=e,r;do if(r=!1,!n.steiner&&(m9(n,n.next)||p9(n.prev,n,n.next)===0)){if(C9(n),(n=t=n.prev)===n.next)break;r=!0}else n=n.next;while(r||n!==t);return t}function C7(e,t,n,r,i,a,o){if(!e)return;!o&&a&&o9(e,r,i,a);let s=e;for(;e.prev!==e.next;){let c=e.prev,l=e.next;if(a?T7(e,r,i,a):w7(e))t.push(c.i,e.i,l.i),C9(e),e=l.next,s=l.next;else if((e=l)===s){o?o===1?(e=E7(S7(e),t),C7(e,t,n,r,i,a,2)):o===2&&e9(e,t,n,r,i,a):C7(S7(e),t,n,r,i,a,1);break}}}function w7(e){let t=e.prev,n=e,r=e.next;if(p9(t,n,r)>=0)return!1;let i=t.x,a=n.x,o=r.x,s=t.y,c=n.y,l=r.y,u=Math.min(i,a,o),d=Math.min(s,c,l),f=Math.max(i,a,o),p=Math.max(s,c,l),m=r.next;for(;m!==t;){if(m.x>=u&&m.x<=f&&m.y>=d&&m.y<=p&&d9(i,s,a,c,o,l,m.x,m.y)&&p9(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function T7(e,t,n,r){let i=e.prev,a=e,o=e.next;if(p9(i,a,o)>=0)return!1;let s=i.x,c=a.x,l=o.x,u=i.y,d=a.y,f=o.y,p=Math.min(s,c,l),m=Math.min(u,d,f),h=Math.max(s,c,l),g=Math.max(u,d,f),_=c9(p,m,t,n,r),v=c9(h,g,t,n,r),y=e.prevZ,b=e.nextZ;for(;y&&y.z>=_&&b&&b.z<=v;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&d9(s,u,c,d,l,f,y.x,y.y)&&p9(y.prev,y,y.next)>=0||(y=y.prevZ,b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&d9(s,u,c,d,l,f,b.x,b.y)&&p9(b.prev,b,b.next)>=0))return!1;b=b.nextZ}for(;y&&y.z>=_;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&d9(s,u,c,d,l,f,y.x,y.y)&&p9(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;b&&b.z<=v;){if(b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&d9(s,u,c,d,l,f,b.x,b.y)&&p9(b.prev,b,b.next)>=0)return!1;b=b.nextZ}return!0}function E7(e,t){let n=e;do{let r=n.prev,i=n.next.next;!m9(r,i)&&h9(r,n,n.next,i)&&y9(r,i)&&y9(i,r)&&(t.push(r.i,n.i,i.i),C9(n),C9(n.next),n=e=i),n=n.next}while(n!==e);return S7(n)}function e9(e,t,n,r,i,a){let o=e;do{let e=o.next.next;for(;e!==o.prev;){if(o.i!==e.i&&f9(o,e)){let s=x9(o,e);o=S7(o,o.next),s=S7(s,s.next),C7(o,t,n,r,i,a,0),C7(s,t,n,r,i,a,0);return}e=e.next}o=o.next}while(o!==e)}function t9(e,t,n,r){let i=[];for(let n=0,a=t.length;n<a;n++){let o=x7(e,t[n]*r,n<a-1?t[n+1]*r:e.length,r,!1);o===o.next&&(o.steiner=!0),i.push(l9(o))}i.sort(n9);for(let e=0;e<i.length;e++)n=r9(i[e],n);return n}function n9(e,t){let n=e.x-t.x;return n===0&&(n=e.y-t.y)===0&&(n=(e.next.y-e.y)/(e.next.x-e.x)-(t.next.y-t.y)/(t.next.x-t.x)),n}function r9(e,t){let n=i9(e,t);if(!n)return t;let r=x9(n,e);return S7(r,r.next),S7(n,n.next)}function i9(e,t){let n=t,r=e.x,i=e.y,a=-1/0,o;if(m9(e,n))return n;do{if(m9(e,n.next))return n.next;if(i<=n.y&&i>=n.next.y&&n.next.y!==n.y){let e=n.x+(i-n.y)*(n.next.x-n.x)/(n.next.y-n.y);if(e<=r&&e>a&&(a=e,o=n.x<n.next.x?n:n.next,e===r))return o}n=n.next}while(n!==t);if(!o)return null;let s=o,c=o.x,l=o.y,u=1/0;n=o;do{if(r>=n.x&&n.x>=c&&r!==n.x&&u9(i<l?r:a,i,c,l,i<l?a:r,i,n.x,n.y)){let t=Math.abs(i-n.y)/(r-n.x);y9(n,e)&&(t<u||t===u&&(n.x>o.x||n.x===o.x&&a9(o,n)))&&(o=n,u=t)}n=n.next}while(n!==s);return o}function a9(e,t){return p9(e.prev,e,t.prev)<0&&p9(t.next,e,e.next)<0}function o9(e,t,n,r){let i=e;do i.z===0&&(i.z=c9(i.x,i.y,t,n,r)),i.prevZ=i.prev,i.nextZ=i.next,i=i.next;while(i!==e);i.prevZ.nextZ=null,i.prevZ=null,s9(i)}function s9(e){let t,n=1;do{let r=e,i;e=null;let a=null;for(t=0;r;){t++;let o=r,s=0;for(let e=0;e<n&&(s++,o=o.nextZ);e++);let c=n;for(;s>0||c>0&&o;)s!==0&&(c===0||!o||r.z<=o.z)?(i=r,r=r.nextZ,s--):(i=o,o=o.nextZ,c--),a?a.nextZ=i:e=i,i.prevZ=a,a=i;r=o}a.nextZ=null,n*=2}while(t>1);return e}function c9(e,t,n,r,i){return e=(e-n)*i|0,t=(t-r)*i|0,e=(e|e<<8)&0xff00ff,e=(e|e<<4)&0xf0f0f0f,e=(e|e<<2)&858993459,e=(e|e<<1)&0x55555555,t=(t|t<<8)&0xff00ff,t=(t|t<<4)&0xf0f0f0f,t=(t|t<<2)&858993459,t=(t|t<<1)&0x55555555,e|t<<1}function l9(e){let t=e,n=e;do(t.x<n.x||t.x===n.x&&t.y<n.y)&&(n=t),t=t.next;while(t!==e);return n}function u9(e,t,n,r,i,a,o,s){return(i-o)*(t-s)>=(e-o)*(a-s)&&(e-o)*(r-s)>=(n-o)*(t-s)&&(n-o)*(a-s)>=(i-o)*(r-s)}function d9(e,t,n,r,i,a,o,s){return(e!==o||t!==s)&&u9(e,t,n,r,i,a,o,s)}function f9(e,t){return e.next.i!==t.i&&e.prev.i!==t.i&&!v9(e,t)&&(y9(e,t)&&y9(t,e)&&b9(e,t)&&(p9(e.prev,e,t.prev)||p9(e,t.prev,t))||m9(e,t)&&p9(e.prev,e,e.next)>0&&p9(t.prev,t,t.next)>0)}function p9(e,t,n){return(t.y-e.y)*(n.x-t.x)-(t.x-e.x)*(n.y-t.y)}function m9(e,t){return e.x===t.x&&e.y===t.y}function h9(e,t,n,r){let i=_9(p9(e,t,n)),a=_9(p9(e,t,r)),o=_9(p9(n,r,e)),s=_9(p9(n,r,t));return!!(i!==a&&o!==s||i===0&&g9(e,n,t)||a===0&&g9(e,r,t)||o===0&&g9(n,e,r)||s===0&&g9(n,t,r))}function g9(e,t,n){return t.x<=Math.max(e.x,n.x)&&t.x>=Math.min(e.x,n.x)&&t.y<=Math.max(e.y,n.y)&&t.y>=Math.min(e.y,n.y)}function _9(e){return e>0?1:e<0?-1:0}function v9(e,t){let n=e;do{if(n.i!==e.i&&n.next.i!==e.i&&n.i!==t.i&&n.next.i!==t.i&&h9(n,n.next,e,t))return!0;n=n.next}while(n!==e);return!1}function y9(e,t){return p9(e.prev,e,e.next)<0?p9(e,t,e.next)>=0&&p9(e,e.prev,t)>=0:p9(e,t,e.prev)<0||p9(e,e.next,t)<0}function b9(e,t){let n=e,r=!1,i=(e.x+t.x)/2,a=(e.y+t.y)/2;do n.y>a!=n.next.y>a&&n.next.y!==n.y&&i<(n.next.x-n.x)*(a-n.y)/(n.next.y-n.y)+n.x&&(r=!r),n=n.next;while(n!==e);return r}function x9(e,t){let n=w9(e.i,e.x,e.y),r=w9(t.i,t.x,t.y),i=e.next,a=t.prev;return e.next=t,t.prev=e,n.next=i,i.prev=n,r.next=n,n.prev=r,a.next=r,r.prev=a,r}function S9(e,t,n,r){let i=w9(e,t,n);return r?(i.next=r.next,i.prev=r,r.next.prev=i,r.next=i):(i.prev=i,i.next=i),i}function C9(e){e.next.prev=e.prev,e.prev.next=e.next,e.prevZ&&(e.prevZ.nextZ=e.nextZ),e.nextZ&&(e.nextZ.prevZ=e.prevZ)}function w9(e,t,n){return{i:e,x:t,y:n,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function T9(e,t,n,r){let i=0;for(let a=t,o=n-r;a<n;a+=r)i+=(e[o]-e[a])*(e[a+1]+e[o+1]),o=a;return i}var E9=class{static triangulate(e,t,n=2){return b7(e,t,n)}},eS=class e{static area(e){let t=e.length,n=0;for(let r=t-1,i=0;i<t;r=i++)n+=e[r].x*e[i].y-e[i].x*e[r].y;return n*.5}static isClockWise(t){return e.area(t)<0}static triangulateShape(e,t){let n=[],r=[],i=[];tS(e),nS(n,e);let a=e.length;t.forEach(tS);for(let e=0;e<t.length;e++)r.push(a),a+=t[e].length,nS(n,t[e]);let o=E9.triangulate(n,r);for(let e=0;e<o.length;e+=3)i.push(o.slice(e,e+3));return i}};function tS(e){let t=e.length;t>2&&e[t-1].equals(e[0])&&e.pop()}function nS(e,t){for(let n=0;n<t.length;n++)e.push(t[n].x),e.push(t[n].y)}var rS=class e extends h8{constructor(e=1,t=1,n=1,r=1){super(),this.type=`PlaneGeometry`,this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};let i=e/2,a=t/2,o=Math.floor(n),s=Math.floor(r),c=o+1,l=s+1,u=e/o,d=t/s,f=[],p=[],m=[],h=[];for(let e=0;e<l;e++){let t=e*d-a;for(let n=0;n<c;n++){let r=n*u-i;p.push(r,-t,0),m.push(0,0,1),h.push(n/o),h.push(1-e/s)}}for(let e=0;e<s;e++)for(let t=0;t<o;t++){let n=t+c*e,r=t+c*(e+1),i=t+1+c*(e+1),a=t+1+c*e;f.push(n,r,a),f.push(r,i,a)}this.setIndex(f),this.setAttribute(`position`,new t8(p,3)),this.setAttribute(`normal`,new t8(m,3)),this.setAttribute(`uv`,new t8(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.widthSegments,t.heightSegments)}},iS=class e extends h8{constructor(e=new y7([new Z(0,.5),new Z(-.5,-.5),new Z(.5,-.5)]),t=12){super(),this.type=`ShapeGeometry`,this.parameters={shapes:e,curveSegments:t};let n=[],r=[],i=[],a=[],o=0,s=0;if(Array.isArray(e)===!1)c(e);else for(let t=0;t<e.length;t++)c(e[t]),this.addGroup(o,s,t),o+=s,s=0;this.setIndex(n),this.setAttribute(`position`,new t8(r,3)),this.setAttribute(`normal`,new t8(i,3)),this.setAttribute(`uv`,new t8(a,2));function c(e){let o=r.length/3,c=e.extractPoints(t),l=c.shape,u=c.holes;eS.isClockWise(l)===!1&&(l=l.reverse());for(let e=0,t=u.length;e<t;e++){let t=u[e];eS.isClockWise(t)===!0&&(u[e]=t.reverse())}let d=eS.triangulateShape(l,u);for(let e=0,t=u.length;e<t;e++){let t=u[e];l=l.concat(t)}for(let e=0,t=l.length;e<t;e++){let t=l[e];r.push(t.x,t.y,0),i.push(0,0,1),a.push(t.x,t.y)}for(let e=0,t=d.length;e<t;e++){let t=d[e],r=t[0]+o,i=t[1]+o,a=t[2]+o;n.push(r,i,a),s+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return aS(this.parameters.shapes,e)}static fromJSON(t,n){let r=[];for(let e=0,i=t.shapes.length;e<i;e++){let i=n[t.shapes[e]];r.push(i)}return new e(r,t.curveSegments)}};function aS(e,t){if(t.shapes=[],Array.isArray(e))for(let n=0,r=e.length;n<r;n++){let r=e[n];t.shapes.push(r.uuid)}else t.shapes.push(e.uuid);return t}var oS=class e extends h8{constructor(e=1,t=32,n=16,r=0,i=Math.PI*2,a=0,o=Math.PI){super(),this.type=`SphereGeometry`,this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:r,phiLength:i,thetaStart:a,thetaLength:o},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));let s=Math.min(a+o,Math.PI),c=0,l=[],u=new Q,d=new Q,f=[],p=[],m=[],h=[];for(let f=0;f<=n;f++){let g=[],_=f/n,v=a+_*o,y=e*Math.cos(v),b=Math.sqrt(e*e-y*y),x=0;f===0&&a===0?x=.5/t:f===n&&s===Math.PI&&(x=-.5/t);for(let e=0;e<=t;e++){let n=e/t,a=r+n*i;u.x=-b*Math.cos(a),u.y=y,u.z=b*Math.sin(a),p.push(u.x,u.y,u.z),d.copy(u).normalize(),m.push(d.x,d.y,d.z),h.push(n+x,1-_),g.push(c++)}l.push(g)}for(let e=0;e<n;e++)for(let r=0;r<t;r++){let t=l[e][r+1],i=l[e][r],o=l[e+1][r],c=l[e+1][r+1];(e!==0||a>0)&&f.push(t,i,c),(e!==n-1||s<Math.PI)&&f.push(i,o,c)}this.setIndex(f),this.setAttribute(`position`,new t8(p,3)),this.setAttribute(`normal`,new t8(m,3)),this.setAttribute(`uv`,new t8(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}},sS=class extends h8{constructor(e=null){if(super(),this.type=`WireframeGeometry`,this.parameters={geometry:e},e!==null){let t=[],n=new Set,r=new Q,i=new Q;if(e.index!==null){let a=e.attributes.position,o=e.index,s=e.groups;s.length===0&&(s=[{start:0,count:o.count,materialIndex:0}]);for(let e=0,c=s.length;e<c;++e){let c=s[e],l=c.start,u=c.count;for(let e=l,s=Math.min(o.count,l+u);e<s;e+=3)for(let s=0;s<3;s++){let c=o.getX(e+s),l=o.getX(e+(s+1)%3);r.fromBufferAttribute(a,c),i.fromBufferAttribute(a,l),cS(r,i,n)===!0&&(t.push(r.x,r.y,r.z),t.push(i.x,i.y,i.z))}}}else{let a=e.attributes.position;for(let e=0,o=a.count/3;e<o;e++)for(let o=0;o<3;o++){let s=3*e+o,c=3*e+(o+1)%3;r.fromBufferAttribute(a,s),i.fromBufferAttribute(a,c),cS(r,i,n)===!0&&(t.push(r.x,r.y,r.z),t.push(i.x,i.y,i.z))}}this.setAttribute(`position`,new t8(t,3))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}};function cS(e,t,n){let r=`${e.x},${e.y},${e.z}-${t.x},${t.y},${t.z}`,i=`${t.x},${t.y},${t.z}-${e.x},${e.y},${e.z}`;return n.has(r)===!0||n.has(i)===!0?!1:(n.add(r),n.add(i),!0)}function lS(e){let t={};for(let n in e){t[n]={};for(let r in e[n]){let i=e[n][r];if(dS(i))i.isRenderTargetTexture?(v2(`UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms().`),t[n][r]=null):t[n][r]=i.clone();else if(Array.isArray(i)){if(dS(i[0])){let e=[];for(let t=0,n=i.length;t<n;t++)e[t]=i[t].clone();t[n][r]=e}else t[n][r]=i.slice()}else t[n][r]=i}}return t}function uS(e){let t={};for(let n=0;n<e.length;n++){let r=lS(e[n]);for(let e in r)t[e]=r[e]}return t}function dS(e){return e&&(e.isColor||e.isMatrix3||e.isMatrix4||e.isVector2||e.isVector3||e.isVector4||e.isTexture||e.isQuaternion)}function fS(e){let t=[];for(let n=0;n<e.length;n++)t.push(e[n].clone());return t}function pS(e){let t=e.getRenderTarget();return t===null?e.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:_4.workingColorSpace}var mS={clone:lS,merge:uS},hS=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,gS=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,_S=class extends T8{constructor(e){super(),this.isShaderMaterial=!0,this.type=`ShaderMaterial`,this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=hS,this.fragmentShader=gS,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=lS(e.uniforms),this.uniformsGroups=fS(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.linewidth=e.linewidth,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let n in this.uniforms){let r=this.uniforms[n].value;r&&r.isTexture?t.uniforms[n]={type:`t`,value:r.toJSON(e).uuid}:r&&r.isColor?t.uniforms[n]={type:`c`,value:r.getHex()}:r&&r.isVector2?t.uniforms[n]={type:`v2`,value:r.toArray()}:r&&r.isVector3?t.uniforms[n]={type:`v3`,value:r.toArray()}:r&&r.isVector4?t.uniforms[n]={type:`v4`,value:r.toArray()}:r&&r.isMatrix3?t.uniforms[n]={type:`m3`,value:r.toArray()}:r&&r.isMatrix4?t.uniforms[n]={type:`m4`,value:r.toArray()}:t.uniforms[n]={value:r}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let e in this.extensions)this.extensions[e]===!0&&(n[e]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let r=e.uniforms[n];switch(this.uniforms[n]={},r.type){case`t`:this.uniforms[n].value=t[r.value]||null;break;case`c`:this.uniforms[n].value=new g6().setHex(r.value);break;case`v2`:this.uniforms[n].value=new Z().fromArray(r.value);break;case`v3`:this.uniforms[n].value=new Q().fromArray(r.value);break;case`v4`:this.uniforms[n].value=new t3().fromArray(r.value);break;case`m3`:this.uniforms[n].value=new p4().fromArray(r.value);break;case`m4`:this.uniforms[n].value=new o3().fromArray(r.value);break;default:this.uniforms[n].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let t in e.extensions)this.extensions[t]=e.extensions[t];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},vS=class extends _S{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type=`RawShaderMaterial`}},yS=class extends T8{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type=`MeshStandardMaterial`,this.defines={STANDARD:``},this.color=new g6(0xffffff),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new g6(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new Z(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new g3,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:``},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},bS=class extends T8{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type=`MeshDepthMaterial`,this.depthPacking=r2,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},xS=class extends T8{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type=`MeshDistanceMaterial`,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function SS(e,t){return!e||e.constructor===t?e:typeof t.BYTES_PER_ELEMENT==`number`?new t(e):Array.prototype.slice.call(e)}function CS(e){return e!==void 0&&e.inTangents!==void 0&&e.outTangents!==void 0}var wS=class{constructor(e,t,n,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r===void 0?new t.constructor(n):r,this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,r=t[n],i=t[n-1];e:{t:{let a;n:{r:if(!(e<r)){for(let a=n+2;;){if(r===void 0){if(e<i)break r;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(i=r,r=t[++n],e<r)break t}a=t.length;break n}if(!(e>=i)){let o=t[1];e<o&&(n=2,i=o);for(let a=n-2;;){if(i===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===a)break;if(r=i,i=t[--n-1],e>=i)break t}a=n,n=0;break n}break e}for(;n<a;){let r=n+a>>>1;e<t[r]?a=r:n=r+1}if(r=t[n],(i=t[n-1])===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,i,r)}return this.interpolate_(n,i,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r;for(let e=0;e!==r;++e)t[e]=n[i+e];return t}interpolate_(){throw Error(`THREE.Interpolant: Call to abstract method.`)}intervalChanged_(){}},TS=class extends wS{constructor(e,t,n,r){super(e,t,n,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:e2,endingEnd:e2}}intervalChanged_(e,t,n){let r=this.parameterPositions,i=e-2,a=e+1,o=r[i],s=r[a];if(o===void 0)switch(this.getSettings_().endingStart){case t2:i=e,o=2*t-n;break;case n2:i=r.length-2,o=t+r[i]-r[i+1];break;default:i=e,o=n}if(s===void 0)switch(this.getSettings_().endingEnd){case t2:a=e,s=2*n-t;break;case n2:a=1,s=n+r[1]-r[0];break;default:a=e-1,s=t}let c=(n-t)*.5,l=this.valueSize;this._weightPrev=c/(t-o),this._weightNext=c/(s-n),this._offsetPrev=i*l,this._offsetNext=a*l}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this._offsetPrev,u=this._offsetNext,d=this._weightPrev,f=this._weightNext,p=(n-t)/(r-t),m=p*p,h=m*p,g=-d*h+2*d*m-d*p,_=(1+d)*h+(-1.5-2*d)*m+(-.5+d)*p+1,v=(-1-f)*h+(1.5+f)*m+.5*p,y=f*h-f*m;for(let e=0;e!==o;++e)i[e]=g*a[l+e]+_*a[c+e]+v*a[s+e]+y*a[u+e];return i}},ES=class extends wS{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=(n-t)/(r-t),u=1-l;for(let e=0;e!==o;++e)i[e]=a[c+e]*u+a[s+e]*l;return i}},eC=class extends wS{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e){return this.copySampleValue_(e-1)}},tC=class extends wS{interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this.inTangents,u=this.outTangents;if(!l||!u){let e=(n-t)/(r-t),l=1-e;for(let t=0;t!==o;++t)i[t]=a[c+t]*l+a[s+t]*e;return i}let d=o*2,f=e-1;for(let p=0;p!==o;++p){let o=a[c+p],m=a[s+p],h=f*d+p*2,g=u[h],_=u[h+1],v=e*d+p*2,y=l[v],b=l[v+1],x=iC(n,t,g,y,r);i[p]=nC(x,o,_,b,m)}return i}};function nC(e,t,n,r,i){let a=1-e;return a*a*a*t+3*a*a*e*n+3*a*e*e*r+e*e*e*i}function rC(e,t,n,r,i){let a=1-e;return 3*a*a*(n-t)+6*a*e*(r-n)+3*e*e*(i-r)}function iC(e,t,n,r,i){let a=(e-t)/(i-t);for(let o=0;o<8;o++){let o=nC(a,t,n,r,i)-e;if(Math.abs(o)<1e-10)break;let s=rC(a,t,n,r,i);if(Math.abs(s)<1e-10)break;a=Math.max(0,Math.min(1,a-o/s))}return a}var aC=class{constructor(e,t,n,r){if(e===void 0)throw Error(`THREE.KeyframeTrack: track name is undefined`);if(t===void 0||t.length===0)throw Error(`THREE.KeyframeTrack: no keyframes in track named `+e);this.name=e,this.times=SS(t,this.TimeBufferType),this.values=SS(n,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:SS(e.times,Array),values:SS(e.values,Array)};let t=e.getInterpolation();t!==e.DefaultInterpolation&&(n.interpolation=t),CS(e.settings)&&(n.settings={inTangents:SS(e.settings.inTangents,Array),outTangents:SS(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new eC(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new ES(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new TS(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new tC(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Cy:t=this.InterpolantFactoryMethodDiscrete;break;case wy:t=this.InterpolantFactoryMethodLinear;break;case Ty:t=this.InterpolantFactoryMethodSmooth;break;case Ey:t=this.InterpolantFactoryMethodBezier}if(t===void 0){let t=`unsupported interpolation for `+this.ValueTypeName+` keyframe track named `+this.name;if(this.createInterpolant===void 0){if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw Error(t)}return v2(`KeyframeTrack:`,t),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Cy;case this.InterpolantFactoryMethodLinear:return wy;case this.InterpolantFactoryMethodSmooth:return Ty;case this.InterpolantFactoryMethodBezier:return Ey}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]+=e;CS(this.settings)&&(oC(this.settings.inTangents,e),oC(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]*=e;CS(this.settings)&&(sC(this.settings.inTangents,e),sC(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,r=n.length,i=0,a=r-1;for(;i!==r&&n[i]<e;)++i;for(;a!==-1&&n[a]>t;)--a;if(++a,i!==0||a!==r){i>=a&&(a=Math.max(a,1),i=a-1);let e=this.getValueSize();this.times=n.slice(i,a),this.values=this.values.slice(i*e,a*e)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(y2(`KeyframeTrack: Invalid value size in track.`,this),e=!1);let n=this.times,r=this.values,i=n.length;i===0&&(y2(`KeyframeTrack: Track is empty.`,this),e=!1);let a=null;for(let t=0;t!==i;t++){let r=n[t];if(typeof r==`number`&&isNaN(r)){y2(`KeyframeTrack: Time is not a valid number.`,this,t,r),e=!1;break}if(a!==null&&a>r){y2(`KeyframeTrack: Out of order keys.`,this,t,r,a),e=!1;break}a=r}if(r!==void 0&&f2(r))for(let t=0,n=r.length;t!==n;++t){let n=r[t];if(isNaN(n)){y2(`KeyframeTrack: Value is not a valid number.`,this,t,n),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),r=this.getInterpolation()===Ty,i=e.length-1,a=1;for(let o=1;o<i;++o){let i=!1,s=e[o];if(s!==e[o+1]&&(o!==1||s!==e[0])){if(r)i=!0;else{let e=o*n,r=e-n,a=e+n;for(let o=0;o!==n;++o){let n=t[e+o];if(n!==t[r+o]||n!==t[a+o]){i=!0;break}}}}if(i){if(o!==a){e[a]=e[o];let r=o*n,i=a*n;for(let e=0;e!==n;++e)t[i+e]=t[r+e]}++a}}if(i>0){e[a]=e[i];for(let e=i*n,r=a*n,o=0;o!==n;++o)t[r+o]=t[e+o];++a}return a===e.length?(this.times=e,this.values=t):(this.times=e.slice(0,a),this.values=t.slice(0,a*n)),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=new this.constructor(this.name,e,t);return n.createInterpolant=this.createInterpolant,CS(this.settings)&&(n.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),n}};function oC(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]+=t}function sC(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]*=t}aC.prototype.ValueTypeName=``,aC.prototype.TimeBufferType=Float32Array,aC.prototype.ValueBufferType=Float32Array,aC.prototype.DefaultInterpolation=wy;var cC=class extends aC{constructor(e,t,n){super(e,t,n)}};cC.prototype.ValueTypeName=`bool`,cC.prototype.ValueBufferType=Array,cC.prototype.DefaultInterpolation=Cy,cC.prototype.InterpolantFactoryMethodLinear=void 0,cC.prototype.InterpolantFactoryMethodSmooth=void 0;var lC=class extends aC{constructor(e,t,n,r){super(e,t,n,r)}};lC.prototype.ValueTypeName=`color`;var uC=class extends aC{constructor(e,t,n,r){super(e,t,n,r)}};uC.prototype.ValueTypeName=`number`;var dC=class extends wS{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=(n-t)/(r-t),c=e*o;for(let e=c+o;c!==e;c+=4)u4.slerpFlat(i,0,a,c-o,a,c,s);return i}},fC=class extends aC{constructor(e,t,n,r){super(e,t,n,r)}InterpolantFactoryMethodLinear(e){return new dC(this.times,this.values,this.getValueSize(),e)}};fC.prototype.ValueTypeName=`quaternion`,fC.prototype.InterpolantFactoryMethodSmooth=void 0;var pC=class extends aC{constructor(e,t,n){super(e,t,n)}};pC.prototype.ValueTypeName=`string`,pC.prototype.ValueBufferType=Array,pC.prototype.DefaultInterpolation=Cy,pC.prototype.InterpolantFactoryMethodLinear=void 0,pC.prototype.InterpolantFactoryMethodSmooth=void 0;var mC=class extends aC{constructor(e,t,n,r){super(e,t,n,r)}};mC.prototype.ValueTypeName=`vector`;var hC=class extends c6{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type=`Light`,this.color=new g6(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},gC=class extends hC{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type=`HemisphereLight`,this.position.copy(c6.DEFAULT_UP),this.updateMatrix(),this.groundColor=new g6(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},_C=new o3,vC=new Q,yC=new Q,bC=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.filterNode=null,this.shadowNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Z(512,512),this.mapType=v0,this.map=null,this.mapPass=null,this.matrix=new o3,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new n5,this._frameExtents=new Z(1,1),this._viewportCount=1,this._viewports=[new t3(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;vC.setFromMatrixPosition(e.matrixWorld),t.position.copy(vC),yC.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(yC),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,n,r){_C.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),n.setFromProjectionMatrix(_C,e.coordinateSystem,e.reversedDepth);let i=this._frameExtents,a=r?r.z/i.x:1,o=r?r.w/i.y:1,s=r?r.x/i.x:0,c=r?r.y/i.y:0;e.coordinateSystem===2001||e.reversedDepth?t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,1,0,0,0,0,1):t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,.5,.5,0,0,0,1),t.multiply(_C)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this.filterNode=e.filterNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.autoUpdate=this.autoUpdate,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},xC=new Q,SC=new u4,CC=new Q,wC=class extends c6{constructor(){super(),this.isCamera=!0,this.type=`Camera`,this.matrixWorldInverse=new o3,this.projectionMatrix=new o3,this.projectionMatrixInverse=new o3,this.coordinateSystem=u2,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(xC,SC,CC),CC.x===1&&CC.y===1&&CC.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(xC,SC,CC.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){let r=super.updateWorldMatrix(e,t,n);return this.matrixWorld.decompose(xC,SC,CC),CC.x===1&&CC.y===1&&CC.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(xC,SC,CC.set(1,1,1)).invert(),r}clone(){return new this.constructor().copy(this)}},TC=new Q,EC=new Z,ew=new Z,tw=class extends wC{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type=`PerspectiveCamera`,this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=e4*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(E2*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return e4*2*Math.atan(Math.tan(E2*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){TC.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(TC.x,TC.y).multiplyScalar(-e/TC.z),TC.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(TC.x,TC.y).multiplyScalar(-e/TC.z)}getViewSize(e,t){return this.getViewBounds(e,EC,ew),t.subVectors(ew,EC)}setViewOffset(e,t,n,r,i,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(E2*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,i=-.5*r,a=this.view;if(this.view!==null&&this.view.enabled){let e=a.fullWidth,o=a.fullHeight;i+=a.offsetX*r/e,t-=a.offsetY*n/o,r*=a.width/e,n*=a.height/o}let o=this.filmOffset;o!==0&&(i+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(i,i+r,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},nw=class extends wC{constructor(e=-1,t=1,n=1,r=-1,i=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type=`OrthographicCamera`,this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=i,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,i,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2,i=n-e,a=n+e,o=r+t,s=r-t;if(this.view!==null&&this.view.enabled){let e=(this.right-this.left)/this.view.fullWidth/this.zoom,t=(this.top-this.bottom)/this.view.fullHeight/this.zoom;i+=e*this.view.offsetX,a=i+e*this.view.width,o-=t*this.view.offsetY,s=o-t*this.view.height}this.projectionMatrix.makeOrthographic(i,a,o,s,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},rw=class extends bC{constructor(){super(new nw(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},iw=class extends hC{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type=`DirectionalLight`,this.position.copy(c6.DEFAULT_UP),this.updateMatrix(),this.target=new c6,this.shadow=new rw}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}},aw=class extends h8{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type=`InstancedBufferGeometry`,this.instanceCount=1/0}copy(e){return super.copy(e),this.instanceCount=e.instanceCount,this}toJSON(){let e=super.toJSON();return e.instanceCount=this.instanceCount,e.isInstancedBufferGeometry=!0,e}},ow=class extends g8{constructor(e,t,n=1){super(e,t),this.isInstancedInterleavedBuffer=!0,this.meshPerAttribute=n}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}clone(e){let t=super.clone(e);return t.meshPerAttribute=this.meshPerAttribute,t}toJSON(e){let t=super.toJSON(e);return t.isInstancedInterleavedBuffer=!0,t.meshPerAttribute=this.meshPerAttribute,t}},sw=-90,cw=1,lw=class extends c6{constructor(e,t,n){super(),this.type=`CubeCamera`,this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new tw(sw,cw,e,t);r.layers=this.layers,this.add(r);let i=new tw(sw,cw,e,t);i.layers=this.layers,this.add(i);let a=new tw(sw,cw,e,t);a.layers=this.layers,this.add(a);let o=new tw(sw,cw,e,t);o.layers=this.layers,this.add(o);let s=new tw(sw,cw,e,t);s.layers=this.layers,this.add(s);let c=new tw(sw,cw,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,r,i,a,o,s]=t;for(let e of t)this.remove(e);if(e===2e3)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),i.up.set(0,0,-1),i.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),s.up.set(0,1,0),s.lookAt(0,0,-1);else if(e===2001)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),i.up.set(0,0,1),i.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),s.up.set(0,-1,0),s.lookAt(0,0,-1);else throw Error(`THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: `+e);for(let e of t)this.add(e),e.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[i,a,o,s,c,l]=this.children,u=e.getRenderTarget(),d=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),p=e.xr.enabled;e.xr.enabled=!1;let m=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let h=!1;h=e.isWebGLRenderer===!0?e.state.buffers.depth.getReversed():e.reversedDepthBuffer,e.setRenderTarget(n,0,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,i),e.setRenderTarget(n,1,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,2,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,3,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(n,4,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),n.texture.mipmapsAutoUpdate=m,e.setRenderTarget(n,5,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(u,d,f),e.xr.enabled=p,n.texture.needsPMREMUpdate=!0}},uw=class extends tw{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}},dw=RegExp(`[\\[\\]\\.:\\/]`,`g`),fw=`[^\\[\\]\\.:\\/]`,pw=`((?:WC+[\\/:])*)`.replace(`WC`,fw),mw=`(?:\\.(WC+)(?:\\[(.+)\\])?)?`.replace(`WC`,fw),hw=`\\.(WC+)(?:\\[(.+)\\])?`.replace(`WC`,fw),gw=RegExp(`^`+pw+`([^\\[\\]:\\/]+)?`+mw+hw+`$`),_w=[`material`,`materials`,`bones`,`map`],vw=[`__proto__`,`constructor`,`prototype`],yw=class{constructor(e,t,n){let r=n||bw.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,r=this._bindings[n];r!==void 0&&r.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let r=this._targetGroup.nCachedObjects_,i=n.length;r!==i;++r)n[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},bw=class e{constructor(t,n,r){this.path=n,this.parsedPath=r||e.parseTrackName(n),this.node=e.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,n,r){return t&&t.isAnimationObjectGroup?new e.Composite(t,n,r):new e(t,n,r)}static sanitizeNodeName(e){return e.replace(/\s/g,`_`).replace(dw,``)}static parseTrackName(e){let t=gw.exec(e);if(t===null)throw Error(`THREE.PropertyBinding: Cannot parse trackName: `+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=n.nodeName&&n.nodeName.lastIndexOf(`.`);if(r!==void 0&&r!==-1){let e=n.nodeName.substring(r+1);_w.indexOf(e)!==-1&&(n.nodeName=n.nodeName.substring(0,r),n.objectName=e)}if(n.propertyName===null||n.propertyName.length===0)throw Error(`THREE.PropertyBinding: can not parse propertyName from trackName: `+e);return n}static findNode(e,t){if(t===void 0||t===``||t===`.`||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(e){for(let r=0;r<e.length;r++){let i=e[r];if(i.name===t||i.uuid===t)return i;let a=n(i.children);if(a)return a}return null},r=n(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)e[t++]=n[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let t=this.node,n=this.parsedPath,r=n.objectName,i=n.propertyName,a=n.propertyIndex;if(t||(t=e.findNode(this.rootNode,n.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){v2(`PropertyBinding: No target node found for track: `+this.path+`.`);return}if(vw.includes(r)||vw.includes(n.objectIndex)||vw.includes(i)||vw.includes(a)){y2(`PropertyBinding: Can not bind to unsafe property for track: `+this.path+`.`);return}if(r){let e=n.objectIndex;switch(r){case`materials`:if(!t.material){y2(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.materials){y2(`PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.`,this);return}t=t.material.materials;break;case`bones`:if(!t.skeleton){y2(`PropertyBinding: Can not bind to bones as node does not have a skeleton.`,this);return}t=t.skeleton.bones;for(let n=0;n<t.length;n++)if(t[n].name===e){e=n;break}break;case`map`:if(`map`in t){t=t.map;break}if(!t.material){y2(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.map){y2(`PropertyBinding: Can not bind to material.map as node.material does not have a map.`,this);return}t=t.material.map;break;default:if(t[r]===void 0){y2(`PropertyBinding: Can not bind to objectName of node undefined.`,this);return}t=t[r]}if(e!==void 0){if(t[e]===void 0){y2(`PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.`,this,t);return}t=t[e]}}let o=t[i];if(o===void 0){y2(`PropertyBinding: Trying to update property for track: `+n.nodeName+`.`+i+` but it wasn't found.`,t);return}let s=this.Versioning.None;this.targetObject=t,t.isMaterial===!0?s=this.Versioning.NeedsUpdate:t.isObject3D===!0&&(s=this.Versioning.MatrixWorldNeedsUpdate);let c=this.BindingType.Direct;if(a!==void 0){if(i===`morphTargetInfluences`){if(!t.geometry){y2(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.`,this);return}if(!t.geometry.morphAttributes){y2(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.`,this);return}t.morphTargetDictionary[a]!==void 0&&(a=t.morphTargetDictionary[a])}if(o[a]===void 0){y2(`PropertyBinding: Trying to update property index for track: `+this.path+` but it wasn't found.`,t);return}c=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=a}else o.fromArray!==void 0&&o.toArray!==void 0?(c=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(c=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=i;this.getValue=this.GetterByBindingType[c],this.setValue=this.SetterByBindingTypeAndVersioning[c][s]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};bw.Composite=yw,bw.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3},bw.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2},bw.prototype.GetterByBindingType=[bw.prototype._getValue_direct,bw.prototype._getValue_array,bw.prototype._getValue_arrayElement,bw.prototype._getValue_toArray],bw.prototype.SetterByBindingTypeAndVersioning=[[bw.prototype._setValue_direct,bw.prototype._setValue_direct_setNeedsUpdate,bw.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[bw.prototype._setValue_array,bw.prototype._setValue_array_setNeedsUpdate,bw.prototype._setValue_array_setMatrixWorldNeedsUpdate],[bw.prototype._setValue_arrayElement,bw.prototype._setValue_arrayElement_setNeedsUpdate,bw.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[bw.prototype._setValue_fromArray,bw.prototype._setValue_fromArray_setNeedsUpdate,bw.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var xw=new o3,Sw=class{constructor(e,t,n=0,r=1/0){this.ray=new rx(e,t),this.near=n,this.far=r,this.camera=null,this.layers=new _3,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):y2(`Raycaster: Unsupported camera type: `+t.type)}setFromXRController(e){return xw.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(xw),this}intersectObject(e,t=!0,n=[]){return ww(e,this,n,t),n.sort(Cw),n}intersectObjects(e,t=!0,n=[]){for(let r=0,i=e.length;r<i;r++)ww(e[r],this,n,t);return n.sort(Cw),n}};function Cw(e,t){return e.distance-t.distance}function ww(e,t,n,r){let i=!0;if(e.layers.test(t.layers)&&e.raycast(t,n)===!1&&(i=!1),i===!0&&r===!0){let r=e.children;for(let e=0,i=r.length;e<i;e++)ww(r[e],t,n,!0)}}var Tw=class{constructor(e=1,t=0,n=0){this.radius=e,this.phi=t,this.theta=n}set(e,t,n){return this.radius=e,this.phi=t,this.theta=n,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){let e=1e-6;return this.phi=n4(this.phi,e,Math.PI-e),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,n){return this.radius=Math.sqrt(e*e+t*t+n*n),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,n),this.phi=Math.acos(n4(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};(class{static{this.prototype.isMatrix2=!0}constructor(e,t,n,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,r){let i=this.elements;return i[0]=e,i[2]=t,i[1]=n,i[3]=r,this}});var Ew=new Q,eT=new Q,tT=new Q,nT=new Q,rT=new Q,iT=new Q,aT=new Q,oT=class{constructor(e=new Q,t=new Q){this.start=e,this.end=t}set(e,t){return this.start.copy(e),this.end.copy(t),this}copy(e){return this.start.copy(e.start),this.end.copy(e.end),this}getCenter(e){return e.addVectors(this.start,this.end).multiplyScalar(.5)}delta(e){return e.subVectors(this.end,this.start)}distanceSq(){return this.start.distanceToSquared(this.end)}distance(){return this.start.distanceTo(this.end)}at(e,t){return this.delta(t).multiplyScalar(e).add(this.start)}closestPointToPointParameter(e,t){Ew.subVectors(e,this.start),eT.subVectors(this.end,this.start);let n=eT.dot(eT);if(n===0)return 0;let r=eT.dot(Ew)/n;return t&&(r=n4(r,0,1)),r}closestPointToPoint(e,t,n){let r=this.closestPointToPointParameter(e,t);return this.delta(n).multiplyScalar(r).add(this.start)}distanceSqToLine3(e,t=iT,n=aT){let r=1e-8*1e-8,i,a,o=this.start,s=e.start,c=this.end,l=e.end;tT.subVectors(c,o),nT.subVectors(l,s),rT.subVectors(o,s);let u=tT.dot(tT),d=nT.dot(nT),f=nT.dot(rT);if(u<=r&&d<=r)return t.copy(o),n.copy(s),t.distanceToSquared(n);if(u<=r)i=0,a=f/d,a=n4(a,0,1);else{let e=tT.dot(rT);if(d<=r)a=0,i=n4(-e/u,0,1);else{let t=tT.dot(nT),n=u*d-t*t;i=n===0?0:n4((t*f-e*d)/n,0,1),(a=(t*i+f)/d)<0?(a=0,i=n4(-e/u,0,1)):a>1&&(a=1,i=n4((t-e)/u,0,1))}}return t.copy(o).addScaledVector(tT,i),n.copy(s).addScaledVector(nT,a),t.distanceToSquared(n)}applyMatrix4(e){return this.start.applyMatrix4(e),this.end.applyMatrix4(e),this}equals(e){return e.start.equals(this.start)&&e.end.equals(this.end)}clone(){return new this.constructor().copy(this)}},sT=class extends _5{constructor(e=10,t=10,n=4473924,r=8947848){n=new g6(n),r=new g6(r);let i=t/2,a=e/t,o=e/2,s=[],c=[];for(let e=0,l=0,u=-o;e<=t;e++,u+=a){s.push(-o,0,u,o,0,u),s.push(u,0,-o,u,0,o);let t=e===i?n:r;t.toArray(c,l),l+=3,t.toArray(c,l),l+=3,t.toArray(c,l),l+=3,t.toArray(c,l),l+=3}let l=new h8;l.setAttribute(`position`,new t8(s,3)),l.setAttribute(`color`,new t8(c,3));let u=new a5({vertexColors:!0,toneMapped:!1});super(l,u),this.type=`GridHelper`}dispose(){super.dispose(),this.geometry.dispose(),this.material.dispose()}},cT=class extends C2{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function lT(e,t,n,r){let i=uT(r);switch(n){case iv:return e*t;case lv:case uv:return e*t/i.components*i.byteLength;case dv:case fv:return e*t*2/i.components*i.byteLength;case av:return e*t*3/i.components*i.byteLength;case ov:case pv:return e*t*4/i.components*i.byteLength;case mv:case hv:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case gv:case _v:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case yv:case xv:return Math.max(e,16)*Math.max(t,8)/4;case vv:case bv:return Math.max(e,8)*Math.max(t,8)/2;case Sv:case Cv:case Tv:case Ev:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case wv:case ey:case ty:case ny:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case ry:return Math.floor((e+4)/5)*Math.floor((t+3)/4)*16;case iy:return Math.floor((e+4)/5)*Math.floor((t+4)/5)*16;case ay:return Math.floor((e+5)/6)*Math.floor((t+4)/5)*16;case oy:return Math.floor((e+5)/6)*Math.floor((t+5)/6)*16;case sy:return Math.floor((e+7)/8)*Math.floor((t+4)/5)*16;case cy:return Math.floor((e+7)/8)*Math.floor((t+5)/6)*16;case ly:return Math.floor((e+7)/8)*Math.floor((t+7)/8)*16;case uy:return Math.floor((e+9)/10)*Math.floor((t+4)/5)*16;case dy:return Math.floor((e+9)/10)*Math.floor((t+5)/6)*16;case fy:return Math.floor((e+9)/10)*Math.floor((t+7)/8)*16;case py:return Math.floor((e+9)/10)*Math.floor((t+9)/10)*16;case my:return Math.floor((e+11)/12)*Math.floor((t+9)/10)*16;case hy:return Math.floor((e+11)/12)*Math.floor((t+11)/12)*16;case gy:case _y:case vy:return Math.ceil(e/4)*Math.ceil(t/4)*16;case yy:case by:return Math.ceil(e/4)*Math.ceil(t/4)*8;case xy:case Sy:return Math.ceil(e/4)*Math.ceil(t/4)*16}throw Error(`Unable to determine texture byte length for ${n} format.`)}function uT(e){switch(e){case v0:case y0:return{byteLength:1,components:1};case x0:case b0:case T0:return{byteLength:2,components:1};case E0:case ev:return{byteLength:2,components:4};case C0:case S0:case w0:return{byteLength:4,components:1};case nv:case rv:return{byteLength:4,components:3}}throw Error(`THREE.TextureUtils: Unknown texture type ${e}.`)}typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`register`,{detail:{revision:`188`}})),typeof window<`u`&&(window.__THREE__?v2(`WARNING: Multiple instances of Three.js being imported.`):window.__THREE__=`188`);function dT(){let e=null,t=!1,n=null,r=null;function i(t,a){r=e.requestAnimationFrame(i),n(t,a)}return{start:function(){t!==!0&&n!==null&&e!==null&&(r=e.requestAnimationFrame(i),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(r),t=!1},setAnimationLoop:function(e){n=e},setContext:function(t){e=t}}}function fT(e){let t=new WeakMap;function n(t,n){let r=t.array,i=t.usage,a=r.byteLength,o=e.createBuffer(),s;if(e.bindBuffer(n,o),e.bufferData(n,r,i),t.onUploadCallback(),r instanceof Float32Array)s=e.FLOAT;else if(typeof Float16Array<`u`&&r instanceof Float16Array)s=e.HALF_FLOAT;else if(r instanceof Uint16Array)s=e.UNSIGNED_SHORT;else if(r instanceof Int16Array)s=e.SHORT;else if(r instanceof Uint32Array)s=e.UNSIGNED_INT;else if(r instanceof Int32Array)s=e.INT;else if(r instanceof Int8Array)s=e.BYTE;else if(r instanceof Uint8Array)s=e.UNSIGNED_BYTE;else if(r instanceof Uint8ClampedArray)s=e.UNSIGNED_BYTE;else throw Error(`THREE.WebGLAttributes: Unsupported buffer data format: `+r);return{buffer:o,type:s,bytesPerElement:r.BYTES_PER_ELEMENT,version:t.version,size:a}}function r(t,n,r){let a=n.array,o=n.updateRanges;if(e.bindBuffer(r,t),o.length===0)e.bufferSubData(r,0,a);else{o.sort(i);let t=0;for(let e=1;e<o.length;e++){let n=o[t],r=o[e];r.start<=n.start+n.count+1?n.count=Math.max(n.count,r.start+r.count-n.start):(++t,o[t]=r)}o.length=t+1;for(let t=0,n=o.length;t<n;t++){let n=o[t];e.bufferSubData(r,n.start*a.BYTES_PER_ELEMENT,a,n.start,n.count)}n.clearUpdateRanges()}n.onUploadCallback()}function i(e,t){return e.start-t.start}return{get:function(e){return e.isInterleavedBufferAttribute&&(e=e.data),t.get(e)},remove:function(n){n.isInterleavedBufferAttribute&&(n=n.data);let r=t.get(n);r&&(e.deleteBuffer(r.buffer),t.delete(n))},update:function(e,i){if(e.isInterleavedBufferAttribute&&(e=e.data),e.isGLBufferAttribute){let n=t.get(e);(!n||n.version<e.version)&&t.set(e,{buffer:e.buffer,type:e.type,bytesPerElement:e.elementSize,version:e.version});return}let a=t.get(e);if(a===void 0)t.set(e,n(e,i));else if(a.version<e.version){if(a.size!==e.array.byteLength)throw Error(`THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.`);r(a.buffer,e,i),a.version=e.version}}}}var pT={alphahash_fragment:`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,alphahash_pars_fragment:`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,alphamap_fragment:`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,alphamap_pars_fragment:`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,alphatest_fragment:`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,alphatest_pars_fragment:`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,aomap_fragment:`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	#if defined( STANDARD )
		reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
	#else
		reflectedLight.indirectDiffuse *= ambientOcclusion;
	#endif
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ambientOcclusion, material.clearcoatRoughness );
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		float specularOcclusion = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
		reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( specularOcclusion, material.specularColorBlended );
	#endif
#endif`,aomap_pars_fragment:`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,batching_pars_vertex:`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,batching_vertex:`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,begin_vertex:`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,beginnormal_vertex:`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bsdfs:`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,iridescence_fragment:`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bumpmap_pars_fragment:`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,clipping_planes_fragment:`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,clipping_planes_pars_fragment:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,clipping_planes_pars_vertex:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,clipping_planes_vertex:`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,color_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,color_pars_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,color_pars_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,color_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,common:`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,defaultnormal_vertex:`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,displacementmap_pars_vertex:`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,displacementmap_vertex:`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,emissivemap_fragment:`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,emissivemap_pars_fragment:`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,colorspace_fragment:`gl_FragColor = linearToOutputTexel( gl_FragColor );`,colorspace_pars_fragment:`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,envmap_fragment:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,envmap_common_pars_fragment:`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,envmap_pars_fragment:`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,envmap_pars_vertex:`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,envmap_physical_pars_fragment:`#ifdef USE_ANISOTROPY
	vec3 getAnisotropyBentNormal( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
		vec3 bentNormal = cross( bitangent, viewDir );
		bentNormal = normalize( cross( bentNormal, bitangent ) );
		return normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
	}
#endif
#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				return getIBLRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					return getIBLRetroRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,envmap_vertex:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,fog_vertex:`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fog_pars_vertex:`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,fog_fragment:`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,fog_pars_fragment:`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,gradientmap_pars_fragment:`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( textureLod( gradientMap, coord, 0.0 ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,lightmap_pars_fragment:`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,lights_lambert_fragment:`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,lights_lambert_pars_fragment:`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,lights_pars_begin:`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
	vec3 getHemisphereLightRadiance( const in HemisphereLight hemiLight, const in vec3 radianceVec, const in float roughness ) {
		float alpha = pow2( roughness );
		float t = 2.0 * alpha / ( 1.0 + alpha );
		float dotRL = dot( radianceVec, hemiLight.direction );
		float pixelHalfWidth = 0.5 * length( vec2( dFdx( dotRL ), dFdy( dotRL ) ) );
		float lobeWidth2 = pow2( t ) * ( 1.0 - pow2( dotRL ) );
		float upper = sqrt( pow2( dotRL + pixelHalfWidth ) + lobeWidth2 );
		float lower = sqrt( pow2( dotRL - pixelHalfWidth ) + lobeWidth2 );
		float hemiSpecularWeight = saturate( dotRL / max( upper + lower, 2e-4 ) + 0.5 );
		return mix( hemiLight.groundColor, hemiLight.skyColor, hemiSpecularWeight ) * RECIPROCAL_PI;
	}
#endif
vec3 getIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {
	vec3 radiance = getAmbientLightIrradiance( ambientLightColor ) * RECIPROCAL_PI;
	#if ( NUM_HEMI_LIGHTS > 0 )
		vec3 radianceVec = normalize( mix( lookupVec, lookupNormal, pow4( roughness ) ) );
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			radiance += getHemisphereLightRadiance( hemisphereLights[ i ], radianceVec, roughness );
		}
		#pragma unroll_loop_end
	#endif
	return radiance;
}
#include <lightprobes_pars_fragment>`,lights_toon_fragment:`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lights_toon_pars_fragment:`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,lights_phong_fragment:`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,lights_phong_pars_fragment:`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lights_physical_fragment:`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,lights_physical_pars_fragment:`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = textureLod( dfgLUT, vec2( roughness, dotNV ), 0.0 ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = textureLod( ltc_1, uv, 0.0 );
		vec4 t2 = textureLod( ltc_2, uv, 0.0 );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = textureLod( ltc_1, uvClearcoat, 0.0 );
			vec4 t2Clearcoat = textureLod( ltc_2, uvClearcoat, 0.0 );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 indirectSpecular = radiance * ( singleScattering + multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}
vec3 computeMultiBounceOcclusion( const in float visibility, const in vec3 albedo ) {
	vec3 a = 2.0404 * albedo - 0.3324;
	vec3 b = - 4.7951 * albedo + 0.6417;
	vec3 c = 2.7552 * albedo + 0.6903;
	return max( vec3( visibility ), ( ( visibility * a + b ) * visibility + c ) * visibility );
}`,lights_fragment_begin:`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal ) * probesIntensity[ i ];
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 radianceNormal = getAnisotropyBentNormal( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 radianceNormal = geometryNormal;
	#endif
	vec3 radiance = getIndirectLightRadiance( reflect( - geometryViewDir, radianceNormal ), radianceNormal, material.roughness );
	#ifdef USE_RETROREFLECTION
		radiance = mix( radiance, getIndirectLightRadiance( geometryViewDir, radianceNormal, material.roughness ), saturate( material.retroreflectivity ) );
	#endif
	vec3 clearcoatRadiance = vec3( 0.0 );
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIndirectLightRadiance( reflect( - geometryViewDir, geometryClearcoatNormal ), geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_maps:`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			irradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_end:`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,lightprobes_pars_fragment:`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5 * step( 1.5, probesResolution );
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ), 0.0 );
	vec4 s1 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s2 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s3 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s4 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s5 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s6 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,logdepthbuf_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,logdepthbuf_pars_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_pars_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,map_fragment:`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,map_pars_fragment:`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,map_particle_fragment:`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,map_particle_pars_fragment:`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,metalnessmap_fragment:`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,metalnessmap_pars_fragment:`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,morphinstance_vertex:`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,morphcolor_vertex:`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,morphnormal_vertex:`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,morphtarget_pars_vertex:`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,morphtarget_vertex:`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,normal_fragment_begin:`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,normal_fragment_maps:`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,normal_pars_fragment:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_pars_vertex:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_vertex:`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,normalmap_pars_fragment:`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,clearcoat_normal_fragment_begin:`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,clearcoat_normal_fragment_maps:`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,clearcoat_pars_fragment:`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,iridescence_pars_fragment:`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,opaque_fragment:`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,packing:`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,premultiplied_alpha_fragment:`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,project_vertex:`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,dithering_fragment:`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,dithering_pars_fragment:`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,roughnessmap_fragment:`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,roughnessmap_pars_fragment:`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,shadowmap_pars_fragment:`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = textureLod( shadowMap, shadowCoord.xy, 0.0 ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureLod( shadowMap, bd3D, 0.0 ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,shadowmap_pars_vertex:`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,shadowmap_vertex:`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,shadowmask_pars_fragment:`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,skinbase_vertex:`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,skinning_pars_vertex:`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,skinning_vertex:`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,skinnormal_vertex:`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,specularmap_fragment:`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,specularmap_pars_fragment:`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,tonemapping_fragment:`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,tonemapping_pars_fragment:`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,transmission_fragment:`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,transmission_pars_fragment:`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,uv_pars_fragment:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_pars_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,worldpos_vertex:`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,background_vert:`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,background_frag:`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,backgroundCube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,backgroundCube_frag:`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
#ifndef ENVMAP_TYPE_PMREM
vec3 cubeDirection( int axis, float side, vec2 uv ) {
	vec3 d = vec3( 2.0 * uv - 1.0, side );
	return axis == 0 ? d.zxy : axis == 1 ? d.yzx : d;
}
vec4 sampleBlurred( vec3 direction ) {
	vec3 a = abs( direction );
	int axis = a.x > a.z && a.x > a.y ? 0 : a.z > a.y ? 2 : 1;
	vec3 d = direction / max( max( a.x, a.y ), a.z );
	float side = d[ axis ];
	vec2 uv = 0.5 * ( axis == 0 ? d.yz : axis == 1 ? d.zx : d.xy ) + 0.5;
	float size = float( textureSize( envMap, 0 ).x );
	vec2 p = uv * size - 0.5;
	vec2 i = floor( p );
	vec2 f = p - i;
	vec2 s1 = ( 1.0 + f * ( 3.0 + f * ( 3.0 - 2.0 * f ) ) ) / 6.0;
	vec2 s0 = 1.0 - s1;
	vec2 q = 1.0 - f;
	vec2 t0 = ( i + 0.5 - q * q * q / ( 6.0 * s0 ) ) / size;
	vec2 t1 = ( i + 1.5 + f * f * f / ( 6.0 * s1 ) ) / size;
	return mix(
		mix( textureCube( envMap, cubeDirection( axis, side, t0 ) ), textureCube( envMap, cubeDirection( axis, side, vec2( t1.x, t0.y ) ) ), s1.x ),
		mix( textureCube( envMap, cubeDirection( axis, side, vec2( t0.x, t1.y ) ) ), textureCube( envMap, cubeDirection( axis, side, t1 ) ), s1.x ),
		s1.y
	);
}
#endif
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec3 direction = backgroundRotation * vWorldDirection;
		vec4 texColor;
		if ( backgroundBlurriness > 0.0 ) {
			texColor = sampleBlurred( direction );
		} else {
			texColor = textureCube( envMap, direction );
		}
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,cube_frag:`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,depth_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,depth_frag:`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,distance_vert:`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,distance_frag:`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,equirect_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,equirect_frag:`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,linedashed_vert:`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,linedashed_frag:`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,meshbasic_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,meshbasic_frag:`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshlambert_vert:`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshlambert_frag:`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshmatcap_vert:`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,meshmatcap_frag:`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshnormal_vert:`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,meshnormal_frag:`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,meshphong_vert:`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshphong_frag:`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshphysical_vert:`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,meshphysical_frag:`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshtoon_vert:`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshtoon_frag:`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,points_vert:`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,points_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,shadow_vert:`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,shadow_frag:`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,sprite_vert:`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,sprite_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`},mT=class extends r3{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new v5(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new S5(5,5,5),i=new _S({name:`CubemapFromEquirect`,uniforms:lS(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:1,blending:0});i.uniforms.tEquirect.value=t;let a=new Sx(r,i),o=t.minFilter;return t.minFilter===1008&&(t.minFilter=h0),new lw(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let i=e.getRenderTarget();for(let i=0;i<6;i++)e.setRenderTarget(this,i),e.clear(t,n,r);e.setRenderTarget(i)}},hT=class{constructor(e,t){this._renderer=e,this._name=t,this._cubeCamera=new lw(1,10,null),this._boxMesh=new Sx(new S5(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null}fromTexture(e,t){let n;return e.mapping===301||e.mapping===302?(this._cubemapMaterial===null&&(this._cubemapMaterial=yT(this._name)),n=this._cubemapMaterial,n.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=vT(this._name)),n=this._equirectMaterial),n.uniforms.envMap.value=e,this.render(t,0,n),t}render(e,t,n){let r=this._boxMesh,i=this._cubeCamera;r.material=n,i.renderTarget=e,i.activeMipmapLevel=t;let a=e.width>>t;e.viewport.set(0,0,a,a),i.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=yT(this._name),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=vT(this._name),this._compileMaterial(this._equirectMaterial))}dispose(){this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._boxMesh.geometry.dispose()}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}};function gT(e,t,n){return new mT(e,{minFilter:_0,generateMipmaps:t,type:T0,colorSpace:a2,depthBuffer:n})}function _T(e,t,n){return new _S({name:e,uniforms:t,vertexShader:pT.cube_vert,fragmentShader:n,side:1,blending:0,depthTest:!1,depthWrite:!1})}function vT(e){return _T(e+`EquirectangularToCubemap`,{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function yT(e){return _T(e+`CubemapToCubemap`,{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureLod( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ), 0.0 ).rgb, 1.0 );

		}
	`)}var bT=256,xT=256,ST=512,CT=class{constructor(e){this._cubeMapGenerator=new hT(e,`BackgroundBlur`),this._sourceTarget=null,this._blurMaterial=null}fromTexture(e,t,n=null){let r=t*9-1,i=(r<0?Math.max(r+1,0):2**r)/64,a=Math.min(Math.max(a4(6/i),16),bT),o=Math.min(2*a,xT),s=2/o,c=2/a,l=Math.max(Math.sqrt(Math.max(i*i-c*c/3-s*s/6,0)),.25*c);n!==null&&n.width!==a&&(n.dispose(),n=null),n===null&&(n=gT(a,!1,!1),n.texture.minFilter=h0);let u=this._getSourceTarget(e);this._blurMaterial===null&&(this._blurMaterial=wT());let d=this._blurMaterial.uniforms;return d.envMap.value=u.texture,d.falloff.value=-.5/(l*l),d.level.value=Math.log2(u.width/o),d.sourceSize.value=o,d.radius.value=a>16?Math.ceil(4*l/s):0,this._cubeMapGenerator.render(n,0,this._blurMaterial),n}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._cubeMapGenerator.dispose()}_getSourceTarget(e){let t=e.image,n=e.mapping===301||e.mapping===302?t[0].width||t[0].image.width:t.width/8,r=Math.min(Math.max(a4(n),xT),ST);return this._sourceTarget!==null&&this._sourceTarget.width!==r&&(this._sourceTarget.dispose(),this._sourceTarget=null),this._sourceTarget===null&&(this._sourceTarget=gT(r,!0,!1)),this._cubeMapGenerator.fromTexture(e,this._sourceTarget),this._sourceTarget}};function wT(){return _T(`BackgroundBlur`,{envMap:{value:null},falloff:{value:0},level:{value:0},sourceSize:{value:0},radius:{value:0}},`

		#include <common>

		uniform samplerCube envMap;
		uniform float falloff;
		uniform float level;
		uniform int sourceSize;
		uniform int radius;

		varying vec3 vWorldDirection;

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		vec3 sampleSource( vec3 tap ) {

			vec3 a = abs( tap );

			float m = max( a.x, max( a.y, a.z ) );

			return textureLod( envMap, tap, m < 1.0 ? level - 2.0 * log2( m ) : level ).rgb;

		}

		void main() {

			vec3 direction = normalize( vWorldDirection );
			float spacing = 2.0 / float( sourceSize );
			vec3 color = vec3( 0.0 );
			float weightSum = 0.0;

			if ( radius > 0 ) {

				vec3 up = abs( direction.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, direction ) );
				vec3 bitangent = cross( direction, tangent );

				// Weight tangent-plane taps by angular Gaussian and solid angle.
				// Uniform bounds prevent loop unrolling.
				int radius2 = radius * radius;

				for ( int i = - radius; i <= radius; i ++ ) {

					int jMax = int( sqrt( float( radius2 - i * i ) + 0.5 ) );
					float ox = float( i ) * spacing;
					vec3 row = direction + ox * tangent;

					for ( int j = 0; j <= jMax; j ++ ) {

						float oy = float( j ) * spacing;
						float r2 = ox * ox + oy * oy;
						float theta = atan( sqrt( r2 ) );
						float invR = inversesqrt( 1.0 + r2 );
						float weight = exp( falloff * theta * theta ) * invR * invR * invR;
						vec3 dy = oy * bitangent;

						color += weight * sampleSource( row + dy );
						weightSum += weight;

						// Mirrored taps share Gaussian and solid angle weights.
						if ( j > 0 ) {

							color += weight * sampleSource( row - dy );
							weightSum += weight;

						}

					}

				}

			} else {

				// Wide blurs pair every texel of the source with its antipode.
				for ( int axis = 0; axis < 3; axis ++ ) {

					for ( int y = 0; y < sourceSize; y ++ ) {

						for ( int x = 0; x < sourceSize; x ++ ) {

							vec2 st = ( vec2( float( x ), float( y ) ) + 0.5 ) * spacing - 1.0;

							vec3 d = axis == 0 ? vec3( 1.0, st ) : axis == 1 ? vec3( st.x, 1.0, st.y ) : vec3( st, 1.0 );
							float r2 = dot( d, d );
							float solidAngle = inversesqrt( r2 * r2 * r2 );
							float theta = acos( clamp( dot( direction, d * inversesqrt( r2 ) ), - 1.0, 1.0 ) );
							float weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, d, level ).rgb;
							weightSum += weight;

							theta = PI - theta;
							weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, - d, level ).rgb;
							weightSum += weight;

						}

					}

				}

			}

			gl_FragColor = vec4( color / weightSum, 1.0 );

		}
	`)}var $={common:{diffuse:{value:new g6(0xffffff)},opacity:{value:1},map:{value:null},mapTransform:{value:new p4},alphaMap:{value:null},alphaMapTransform:{value:new p4},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new p4}},envmap:{envMap:{value:null},envMapRotation:{value:new p4},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new p4}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new p4}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new p4},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new p4},normalScale:{value:new Z(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new p4},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new p4}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new p4}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new p4}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new g6(0xffffff)}},lights:{ambientLightColor:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]},probesIntensity:{value:[]}},points:{diffuse:{value:new g6(0xffffff)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new p4},alphaTest:{value:0},uvTransform:{value:new p4}},sprite:{diffuse:{value:new g6(0xffffff)},opacity:{value:1},center:{value:new Z(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new p4},alphaMap:{value:null},alphaMapTransform:{value:new p4},alphaTest:{value:0}}},TT={basic:{uniforms:uS([$.common,$.specularmap,$.envmap,$.aomap,$.lightmap,$.fog]),vertexShader:pT.meshbasic_vert,fragmentShader:pT.meshbasic_frag},lambert:{uniforms:uS([$.common,$.specularmap,$.envmap,$.aomap,$.lightmap,$.emissivemap,$.bumpmap,$.normalmap,$.displacementmap,$.fog,$.lights,{emissive:{value:new g6(0)},envMapIntensity:{value:1}}]),vertexShader:pT.meshlambert_vert,fragmentShader:pT.meshlambert_frag},phong:{uniforms:uS([$.common,$.specularmap,$.envmap,$.aomap,$.lightmap,$.emissivemap,$.bumpmap,$.normalmap,$.displacementmap,$.fog,$.lights,{emissive:{value:new g6(0)},specular:{value:new g6(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:pT.meshphong_vert,fragmentShader:pT.meshphong_frag},standard:{uniforms:uS([$.common,$.envmap,$.aomap,$.lightmap,$.emissivemap,$.bumpmap,$.normalmap,$.displacementmap,$.roughnessmap,$.metalnessmap,$.fog,$.lights,{emissive:{value:new g6(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:pT.meshphysical_vert,fragmentShader:pT.meshphysical_frag},toon:{uniforms:uS([$.common,$.aomap,$.lightmap,$.emissivemap,$.bumpmap,$.normalmap,$.displacementmap,$.gradientmap,$.fog,$.lights,{emissive:{value:new g6(0)}}]),vertexShader:pT.meshtoon_vert,fragmentShader:pT.meshtoon_frag},matcap:{uniforms:uS([$.common,$.bumpmap,$.normalmap,$.displacementmap,$.fog,{matcap:{value:null}}]),vertexShader:pT.meshmatcap_vert,fragmentShader:pT.meshmatcap_frag},points:{uniforms:uS([$.points,$.fog]),vertexShader:pT.points_vert,fragmentShader:pT.points_frag},dashed:{uniforms:uS([$.common,$.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:pT.linedashed_vert,fragmentShader:pT.linedashed_frag},depth:{uniforms:uS([$.common,$.displacementmap]),vertexShader:pT.depth_vert,fragmentShader:pT.depth_frag},normal:{uniforms:uS([$.common,$.bumpmap,$.normalmap,$.displacementmap,{opacity:{value:1}}]),vertexShader:pT.meshnormal_vert,fragmentShader:pT.meshnormal_frag},sprite:{uniforms:uS([$.sprite,$.fog]),vertexShader:pT.sprite_vert,fragmentShader:pT.sprite_frag},background:{uniforms:{uvTransform:{value:new p4},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:pT.background_vert,fragmentShader:pT.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new p4}},vertexShader:pT.backgroundCube_vert,fragmentShader:pT.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:pT.cube_vert,fragmentShader:pT.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:pT.equirect_vert,fragmentShader:pT.equirect_frag},distance:{uniforms:uS([$.common,$.displacementmap,{referencePosition:{value:new Q},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:pT.distance_vert,fragmentShader:pT.distance_frag},shadow:{uniforms:uS([$.lights,$.fog,{color:{value:new g6(0)},opacity:{value:1}}]),vertexShader:pT.shadow_vert,fragmentShader:pT.shadow_frag}};TT.physical={uniforms:uS([TT.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new p4},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new p4},clearcoatNormalScale:{value:new Z(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new p4},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new p4},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new p4},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new p4},sheen:{value:0},sheenColor:{value:new g6(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new p4},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new p4},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new p4},transmissionSamplerSize:{value:new Z},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new p4},attenuationDistance:{value:0},attenuationColor:{value:new g6(0)},specularColor:{value:new g6(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new p4},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new p4},anisotropyVector:{value:new Z},anisotropyMap:{value:null},anisotropyMapTransform:{value:new p4}}]),vertexShader:pT.meshphysical_vert,fragmentShader:pT.meshphysical_frag};var ET={r:0,b:0,g:0},eE=new o3,tE=new p4;tE.set(-1,0,0,0,1,0,0,0,1);function nE(e,t,n,r,i,a){let o=new g6(0),s=i===!0?0:1,c,l,u=null,d=0,f=null,p=new WeakMap,m=null;function h(e){let n=e.isScene===!0?e.background:null;if(n&&n.isTexture){let r=n.mapping;n=(r===301||r===302||r===303||r===304)&&e.backgroundBlurriness>0&&n.isPMREMTexture===!1?g(e):t.get(n)}return n}function g(t){let n=t.background,r=p.get(t);r===void 0&&(r={texture:null,version:0,blurriness:0,renderTarget:null,onTextureDispose:function(){r.texture.removeEventListener(`dispose`,r.onTextureDispose),r.texture=null,r.renderTarget.dispose(),r.renderTarget=null}},p.set(t,r));let i=t.backgroundBlurriness;if(r.texture!==n||r.version!==n.pmremVersion||r.blurriness!==i){let t=n.image;if(!(t&&(n.isCubeTexture===!0?t.length===6&&t.includes(void 0)===!1:t.height>0)))return null;m===null&&(m=new CT(e)),r.renderTarget=m.fromTexture(n,i,r.renderTarget),r.texture!==n&&(r.texture!==null&&r.texture.removeEventListener(`dispose`,r.onTextureDispose),n.addEventListener(`dispose`,r.onTextureDispose),r.texture=n),r.version=n.pmremVersion,r.blurriness=i}return r.renderTarget.texture}function _(t,r){t.getRGB(ET,pS(e)),n.buffers.color.setClear(ET.r,ET.g,ET.b,r,a)}return{getClearColor:function(){return o},setClearColor:function(e,t=1){o.set(e),s=t,_(o,s)},getClearAlpha:function(){return s},setClearAlpha:function(e){s=e,_(o,s)},render:function(t){let r=!1,i=h(t);i===null?_(o,s):i&&i.isColor&&(_(i,1),r=!0);let c=e.xr.getEnvironmentBlendMode();c===`additive`?n.buffers.color.setClear(0,0,0,1,a):c===`alpha-blend`&&n.buffers.color.setClear(0,0,0,0,a),(e.autoClear||r)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))},addToRenderList:function(t,n){let i=h(n);i&&i.isCubeTexture?(l===void 0&&(l=new Sx(new S5(1,1,1),new _S({name:`BackgroundCubeMaterial`,uniforms:lS(TT.backgroundCube.uniforms),vertexShader:TT.backgroundCube.vertexShader,fragmentShader:TT.backgroundCube.fragmentShader,side:1,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute(`normal`),l.geometry.deleteAttribute(`uv`),l.onBeforeRender=function(e,t,n){this.matrixWorld.copyPosition(n.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(l)),l.material.uniforms.envMap.value=i,l.material.uniforms.backgroundBlurriness.value=n.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(eE.makeRotationFromEuler(n.backgroundRotation)).transpose(),i.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(tE),l.material.toneMapped=_4.getTransfer(i.colorSpace)!==s2,(u!==i||d!==i.version||f!==e.toneMapping)&&(l.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),l.layers.enableAll(),t.unshift(l,l.geometry,l.material,0,0,null)):i&&i.isTexture&&(c===void 0&&(c=new Sx(new rS(2,2),new _S({name:`BackgroundMaterial`,uniforms:lS(TT.background.uniforms),vertexShader:TT.background.vertexShader,fragmentShader:TT.background.fragmentShader,side:0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute(`normal`),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(c)),c.material.uniforms.t2D.value=i,c.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,c.material.toneMapped=_4.getTransfer(i.colorSpace)!==s2,i.matrixAutoUpdate===!0&&i.updateMatrix(),c.material.uniforms.uvTransform.value.copy(i.matrix),(u!==i||d!==i.version||f!==e.toneMapping)&&(c.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),c.layers.enableAll(),t.unshift(c,c.geometry,c.material,0,0,null))},dispose:function(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),p=new WeakMap,m!==null&&(m.dispose(),m=null)}}}function rE(e,t){let n=e.getParameter(e.MAX_VERTEX_ATTRIBS),r={},i=u(null),a=i,o=!1;function s(t){return e.bindVertexArray(t)}function c(t){return e.deleteVertexArray(t)}function l(t,n,i,a){let o=a.wireframe===!0,s=r[n.id];s===void 0&&(s={},r[n.id]=s);let c=t.isInstancedMesh===!0?t.id:0,l=s[c];l===void 0&&(l={},s[c]=l);let d=l[i.id];d===void 0&&(d={},l[i.id]=d);let f=d[o];return f===void 0&&(f=u(e.createVertexArray()),d[o]=f),f}function u(e){let t=[],r=[],i=[];for(let e=0;e<n;e++)t[e]=0,r[e]=0,i[e]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:t,enabledAttributes:r,attributeDivisors:i,object:e,attributes:{},index:null}}function d(e,t,n,r){let i=a.attributes,o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=i[t],r=o[t];if(r===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(r=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(r=e.instanceColor)),n===void 0||n.attribute!==r||r&&n.data!==r.data)return!0;s++}return a.attributesNum!==s||a.index!==r}function f(e,t,n,r){let i={},o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=o[t];n===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(n=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(n=e.instanceColor));let r={};r.attribute=n,n&&n.data&&(r.data=n.data),i[t]=r,s++}a.attributes=i,a.attributesNum=s,a.index=r}function p(){let e=a.newAttributes;for(let t=0,n=e.length;t<n;t++)e[t]=0}function m(e){h(e,0)}function h(t,n){let r=a.newAttributes,i=a.enabledAttributes,o=a.attributeDivisors;r[t]=1,i[t]===0&&(e.enableVertexAttribArray(t),i[t]=1),o[t]!==n&&(e.vertexAttribDivisor(t,n),o[t]=n)}function g(){let t=a.newAttributes,n=a.enabledAttributes;for(let r=0,i=n.length;r<i;r++)n[r]!==t[r]&&(e.disableVertexAttribArray(r),n[r]=0)}function _(t,n,r,i,a,o,s){s===!0?e.vertexAttribIPointer(t,n,r,a,o):e.vertexAttribPointer(t,n,r,i,a,o)}function v(n,r,i,a){p();let o=a.attributes,s=i.getAttributes(),c=r.defaultAttributeValues;for(let r in s){let i=s[r];if(i.location>=0){let s=o[r];if(s===void 0&&(r===`instanceMatrix`&&n.instanceMatrix&&(s=n.instanceMatrix),r===`instanceColor`&&n.instanceColor&&(s=n.instanceColor)),s!==void 0){let r=s.normalized,o=s.itemSize,c=t.get(s);if(c===void 0)continue;let l=c.buffer,u=c.type,d=c.bytesPerElement,f=u===e.INT||u===e.UNSIGNED_INT||s.gpuType===1013;if(s.isInterleavedBufferAttribute){let t=s.data,c=t.isInterleavedBuffer===!0?t.stride:t.itemSize,p=s.offset;if(t.isInstancedInterleavedBuffer||t.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)h(i.location+e,t.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=t.meshPerAttribute*t.count)}else for(let e=0;e<i.locationSize;e++)m(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)_(i.location+e,o/i.locationSize,u,r,c*d,(p+o/i.locationSize*e)*d,f)}else{if(s.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)h(i.location+e,s.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=s.meshPerAttribute*s.count)}else for(let e=0;e<i.locationSize;e++)m(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)_(i.location+e,o/i.locationSize,u,r,o*d,o/i.locationSize*e*d,f)}}else if(c!==void 0){let t=c[r];if(t!==void 0)switch(t.length){case 2:e.vertexAttrib2fv(i.location,t);break;case 3:e.vertexAttrib3fv(i.location,t);break;case 4:e.vertexAttrib4fv(i.location,t);break;default:e.vertexAttrib1fv(i.location,t)}}}}g()}function y(){b(),o=!0,a!==i&&(a=i,s(a.object))}function b(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:function(n,r,i,c,u){let p=!1,m=l(n,c,i,r);a!==m&&(a=m,s(a.object)),(p=d(n,c,i,u))&&f(n,c,i,u),u!==null&&t.update(u,e.ELEMENT_ARRAY_BUFFER),(p||o)&&(o=!1,v(n,r,i,c),u!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(u).buffer))},reset:y,resetDefaultState:b,dispose:function(){y();for(let e in r){let t=r[e];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)c(t[e].object),delete t[e];delete n[e]}}delete r[e]}},releaseStatesOfGeometry:function(e){if(r[e.id]===void 0)return;let t=r[e.id];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)c(t[e].object),delete t[e];delete n[e]}}delete r[e.id]},releaseStatesOfObject:function(e){for(let t in r){let n=r[t],i=e.isInstancedMesh===!0?e.id:0,a=n[i];if(a!==void 0){for(let e in a){let t=a[e];for(let e in t)c(t[e].object),delete t[e];delete a[e]}delete n[i],Object.keys(n).length===0&&delete r[t]}}},releaseStatesOfProgram:function(e){for(let t in r){let n=r[t];for(let t in n){let r=n[t];if(r[e.id]===void 0)continue;let i=r[e.id];for(let e in i)c(i[e].object),delete i[e];delete r[e.id]}}},initAttributes:p,enableAttribute:m,disableUnusedAttributes:g}}function iE(e,t,n){let r;this.setMode=function(e){r=e},this.render=function(t,i){e.drawArrays(r,t,i),n.update(i,r,1)},this.renderInstances=function(t,i,a){a!==0&&(e.drawArraysInstanced(r,t,i,a),n.update(i,r,a))},this.renderMultiDraw=function(e,i,a){if(a===0)return;t.get(`WEBGL_multi_draw`).multiDrawArraysWEBGL(r,e,0,i,0,a);let o=0;for(let e=0;e<a;e++)o+=i[e];n.update(o,r,1)}}function aE(e,t,n,r){let i;function a(t){if(t===`highp`){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return`highp`;t=`mediump`}return t===`mediump`&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?`mediump`:`lowp`}let o=n.precision===void 0?`highp`:n.precision,s=a(o);s!==o&&(v2(`WebGLRenderer:`,o,`not supported, using`,s,`instead.`),o=s);let c=n.reversedDepthBuffer===!0&&t.has(`EXT_clip_control`),l=n.logarithmicDepthBuffer===!0&&c===!1;n.reversedDepthBuffer===!0&&c===!1&&v2(`WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.`),n.logarithmicDepthBuffer===!0&&c===!0&&v2(`WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.`);let u=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),d=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),f=e.getParameter(e.MAX_TEXTURE_SIZE),p=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),m=e.getParameter(e.MAX_VERTEX_ATTRIBS),h=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),g=e.getParameter(e.MAX_VARYING_VECTORS),_=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),v=e.getParameter(e.MAX_SAMPLES),y=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:function(){if(i!==void 0)return i;if(t.has(`EXT_texture_filter_anisotropic`)===!0){let n=t.get(`EXT_texture_filter_anisotropic`);i=e.getParameter(n.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i},getMaxPrecision:a,textureFormatReadable:function(t){return t===1023||r.convert(t)===e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT)},textureTypeReadable:function(n){let i=n===1016&&(t.has(`EXT_color_buffer_half_float`)||t.has(`EXT_color_buffer_float`));return!(n!==1009&&n!==1015&&!i&&r.convert(n)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))},precision:o,logarithmicDepthBuffer:l,reversedDepthBuffer:c,maxTextures:u,maxVertexTextures:d,maxTextureSize:f,maxCubemapSize:p,maxAttributes:m,maxVertexUniforms:h,maxVaryings:g,maxFragmentUniforms:_,maxSamples:v,samples:y}}function oE(e){let t=this,n=null,r=0,i=!1,a=!1,o=new C8,s=new p4,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(e,t){let n=e.length!==0||t||r!==0||i;return i=t,r=e.length,n},this.beginShadows=function(){a=!0,l(null)},this.endShadows=function(){a=!1},this.setGlobalState=function(e,t){n=l(e,t,0)},this.setState=function(o,s,u){let d=o.clippingPlanes,f=o.clipIntersection,p=o.clipShadows,m=e.get(o);if(!i||d===null||d.length===0||a&&!p)a?l(null):(c.value!==n&&(c.value=n,c.needsUpdate=r>0),t.numPlanes=r,t.numIntersection=0);else{let e=a?0:r,t=e*4,i=m.clippingState||null;c.value=i,i=l(d,s,t,u);for(let e=0;e!==t;++e)i[e]=n[e];m.clippingState=i,this.numIntersection=f?this.numPlanes:0,this.numPlanes+=e}};function l(e,n,r,i){let a=e===null?0:e.length,l=null;if(a!==0){if(l=c.value,i!==!0||l===null){let t=r+a*4,i=n.matrixWorldInverse;s.getNormalMatrix(i),(l===null||l.length<t)&&(l=new Float32Array(t));for(let t=0,n=r;t!==a;++t,n+=4)o.copy(e[t]).applyMatrix4(i,s),o.normal.toArray(l,n),l[n+3]=o.constant}c.value=l,c.needsUpdate=!0}return t.numPlanes=a,t.numIntersection=0,l}}var sE=256,cE=3,lE=20,uE=256,dE=16,fE=3,pE=new Q,mE=new g6,hE=class e{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeMapGenerator=new hT(e,`PMREM`),this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,r=100,i={}){let{size:a=256,position:o=pE}=i,s=this._renderer;this._setSize(a);let c=this._allocateTarget(),l=this._getSourceTarget(!0);t>0&&(l.texture.mipmapsAutoUpdate=!1);let u=s.autoClear,d=s.autoClearColor,f=s.autoClearDepth,p=s.autoClearStencil,m=e.background;s.autoClear=!0,s.autoClearColor=!0,s.autoClearDepth=!0,s.autoClearStencil=!0,m===null&&(e.background=s.getClearColor(mE));let h=new lw(n,r,l);return h.position.copy(o),h.update(s,e),s.autoClear=u,s.autoClearColor=d,s.autoClearDepth=f,s.autoClearStencil=p,e.background=m,t>0&&(l.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubeMapGenerator.compileCubemapShader()}compileEquirectangularShader(){this._cubeMapGenerator.compileEquirectangularShader()}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._cubeMapGenerator.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(sE,a4(e))}_fromTexture(e,t){e.mapping===301||e.mapping===302?this._setSize(e.image.length===0?sE:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._cubeMapGenerator.fromTexture(e,this._getSourceTarget()),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=gT(e,!1,!1),n=Math.log2(e)-cE;for(let r=0;r<=n;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name=`PMREM`,t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=gT(t,!0,e)),this._sourceTarget}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=gE(),this._integrationMaterial=_E());let n=this._cubeSize,r=t.texture.mipmaps.length-1,i=this._ggxMaterial.uniforms;i.envMap.value=this._sourceTarget.texture;let a=this._integrationMaterial.uniforms;a.envMap.value=this._sourceTarget.texture,a.sourceLod.value=Math.log2(n/dE);for(let o=0;o<=r;o++){let s=e.lodToRoughness(o,r);if(o>r-fE)a.roughness.value=s,this._cubeMapGenerator.render(t,o,this._integrationMaterial);else{let e=s>0?Math.log2(n)+.5*Math.log2(6/(uE*s**4))+.5:0;i.roughness.value=s,i.lodBias.value=e,this._cubeMapGenerator.render(t,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=vE());let n=this._blurMaterial,r=n.uniforms,i=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=i.texture,this._cubeMapGenerator.render(e,0,n),r.envMap.value=e.texture,this._cubeMapGenerator.render(i,0,n)}};function gE(){return _T(`PMREMGGXConvolution`,{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${uE}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function _E(){return _T(`PMREMGGXIntegration`,{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:dE}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function vE(){return _T(`PMREMSphericalGaussianBlur`,{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${lE}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function yE(e){let t=new WeakMap,n=new WeakMap,r=null;function i(n){if(n&&n.isTexture){let r=n.mapping;if(r===303||r===304){if(t.has(n))return o(t.get(n).texture,n.mapping);{let r=n.image;if(r&&r.height>0){let i=new mT(r.height);return i.fromEquirectangularTexture(e,n),t.set(n,i),n.addEventListener(`dispose`,c),o(i.texture,n.mapping)}return null}}}return n}function a(t){if(t&&t.isTexture&&t.isPMREMTexture!==!0){let i=t.mapping,a=i===303||i===304,o=i===301||i===302;if(a||o){let i=n.get(t),c=i===void 0?0:i.texture.pmremVersion;if(t.isRenderTargetTexture&&t.pmremVersion!==c)return r===null&&(r=new hE(e)),i=a?r.fromEquirectangular(t,i):r.fromCubemap(t,i),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),i.texture;if(i!==void 0)return i.texture;{let c=t.image;return a&&c&&c.height>0||o&&c&&s(c)?(r===null&&(r=new hE(e)),i=a?r.fromEquirectangular(t):r.fromCubemap(t),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),t.addEventListener(`dispose`,l),i.texture):null}}}return t}function o(e,t){return t===303?e.mapping=301:t===304&&(e.mapping=302),e}function s(e){let t=0;for(let n=0;n<6;n++)e[n]!==void 0&&t++;return t===6}function c(e){let n=e.target;n.removeEventListener(`dispose`,c);let r=t.get(n);r!==void 0&&(t.delete(n),r.dispose())}function l(e){let t=e.target;t.removeEventListener(`dispose`,l);let r=n.get(t);r!==void 0&&(n.delete(t),r.dispose())}return{get:function(e,t=!1){return e==null?null:t?a(e):i(e)},dispose:function(){t=new WeakMap,n=new WeakMap,r!==null&&(r.dispose(),r=null)}}}function bE(e){let t={};function n(n){if(t[n]!==void 0)return t[n];let r=e.getExtension(n);return t[n]=r,r}return{has:function(e){return n(e)!==null},init:function(){n(`EXT_color_buffer_float`),n(`WEBGL_clip_cull_distance`),n(`OES_texture_float_linear`),n(`EXT_color_buffer_half_float`),n(`WEBGL_multisampled_render_to_texture`),n(`WEBGL_render_shared_exponent`)},get:function(e){let t=n(e);return t===null&&b2(`WebGLRenderer: `+e+` extension not supported.`),t}}}function xE(e,t,n,r){let i={},a=new WeakMap,o=new FinalizationRegistry(e=>delete i[e]);function s(e){c(e.target)}function c(e){e.index!==null&&t.remove(e.index);for(let n in e.attributes)t.remove(e.attributes[n]);e.removeEventListener(`dispose`,s),delete i[e.id],o.unregister(e);let c=a.get(e);c&&(t.remove(c),a.delete(e)),r.releaseStatesOfGeometry(e),e.isInstancedBufferGeometry===!0&&delete e._maxInstanceCount,n.memory.geometries--}function l(e){let n=e.index,r=e.attributes.position,i=0;if(r===void 0)return;let o=n===null?r.count-1:n.count,s=new(r.count>=65535?e8:Eb)(Math.ceil(o/3)*6,1),c=s.array;if(n!==null){let e=n.array;i=n.version;for(let t=0,n=0;t<o;t+=3){let r=e[t+0],i=e[t+1],a=e[t+2];c[n++]=r,c[n++]=i,c[n++]=i,c[n++]=a,c[n++]=a,c[n++]=r}}else{i=r.version;for(let e=0,t=0;e<o;e+=3){let n=e+0,r=e+1,i=e+2;c[t++]=n,c[t++]=r,c[t++]=r,c[t++]=i,c[t++]=i,c[t++]=n}}s.version=i;let l=a.get(e);l&&t.remove(l),a.set(e,s)}return{get:function(e,t){return i[t.id]===void 0&&(t.addEventListener(`dispose`,s),i[t.id]=new WeakRef(t),o.register(t,t.id,t),n.memory.geometries++),t},update:function(n){let r=n.attributes;for(let n in r)t.update(r[n],e.ARRAY_BUFFER)},getWireframeAttribute:function(e){let t=a.get(e);if(t){let n=e.index;n!==null&&t.version<n.version&&l(e)}else l(e);return a.get(e)},dispose:function(){for(let e in i){let t=i[e].deref();t!==void 0&&c(t)}}}}function SE(e,t,n){let r,i,a;this.setMode=function(e){r=e},this.setIndex=function(e){i=e.type,a=e.bytesPerElement},this.render=function(t,o){e.drawElements(r,o,i,t*a),n.update(o,r,1)},this.renderInstances=function(t,o,s){s!==0&&(e.drawElementsInstanced(r,o,i,t*a,s),n.update(o,r,s))},this.renderMultiDraw=function(e,a,o){if(o===0)return;t.get(`WEBGL_multi_draw`).multiDrawElementsWEBGL(r,a,0,i,e,0,o);let s=0;for(let e=0;e<o;e++)s+=a[e];n.update(s,r,1)}}function CE(e){let t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};return{memory:t,render:n,programs:null,autoReset:!0,reset:function(){n.calls=0,n.triangles=0,n.points=0,n.lines=0},update:function(t,r,i){switch(n.calls++,r){case e.TRIANGLES:n.triangles+=t/3*i;break;case e.LINES:n.lines+=t/2*i;break;case e.LINE_STRIP:n.lines+=i*(t-1);break;case e.LINE_LOOP:n.lines+=i*t;break;case e.POINTS:n.points+=i*t;break;default:y2(`WebGLInfo: Unknown draw mode:`,r)}}}}function wE(e,t,n){let r=new WeakMap,i=new t3;return{update:function(a,o,s){let c=a.morphTargetInfluences,l=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,u=l===void 0?0:l.length,d=r.get(o);if(d===void 0||d.count!==u){d!==void 0&&d.texture.dispose();let e=o.morphAttributes.position!==void 0,n=o.morphAttributes.normal!==void 0,a=o.morphAttributes.color!==void 0,s=o.morphAttributes.position||[],c=o.morphAttributes.normal||[],l=o.morphAttributes.color||[],f=0;e===!0&&(f=1),n===!0&&(f=2),a===!0&&(f=3);let p=o.attributes.position.count*f,m=1;p>t.maxTextureSize&&(m=Math.ceil(p/t.maxTextureSize),p=t.maxTextureSize);let h=new Float32Array(p*m*4*u),g=new i3(h,p,m,u);g.type=w0,g.needsUpdate=!0;let _=f*4;for(let t=0;t<u;t++){let r=s[t],o=c[t],u=l[t],d=p*m*4*t;for(let t=0;t<r.count;t++){let s=t*_;e===!0&&(i.fromBufferAttribute(r,t),h[d+s+0]=i.x,h[d+s+1]=i.y,h[d+s+2]=i.z,h[d+s+3]=0),n===!0&&(i.fromBufferAttribute(o,t),h[d+s+4]=i.x,h[d+s+5]=i.y,h[d+s+6]=i.z,h[d+s+7]=0),a===!0&&(i.fromBufferAttribute(u,t),h[d+s+8]=i.x,h[d+s+9]=i.y,h[d+s+10]=i.z,h[d+s+11]=u.itemSize===4?i.w:1)}}d={count:u,texture:g,size:new Z(p,m)},r.set(o,d);function v(){g.dispose(),r.delete(o),o.removeEventListener(`dispose`,v)}o.addEventListener(`dispose`,v)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)s.getUniforms().setValue(e,`morphTexture`,a.morphTexture,n);else{let t=0;for(let e=0;e<c.length;e++)t+=c[e];let n=o.morphTargetsRelative?1:1-t;s.getUniforms().setValue(e,`morphTargetBaseInfluence`,n),s.getUniforms().setValue(e,`morphTargetInfluences`,c)}s.getUniforms().setValue(e,`morphTargetsTexture`,d.texture,n),s.getUniforms().setValue(e,`morphTargetsTextureSize`,d.size)}}}function TE(e,t,n,r,i){let a=new WeakMap;function o(e){let t=e.target;t.removeEventListener(`dispose`,o),r.releaseStatesOfObject(t),n.remove(t.instanceMatrix),t.instanceColor!==null&&n.remove(t.instanceColor)}return{update:function(r){let s=i.render.frame,c=r.geometry,l=t.get(r,c);if(a.get(l)!==s&&(t.update(l),a.set(l,s)),r.isInstancedMesh&&(r.hasEventListener(`dispose`,o)===!1&&r.addEventListener(`dispose`,o),a.get(r)!==s&&(n.update(r.instanceMatrix,e.ARRAY_BUFFER),r.instanceColor!==null&&n.update(r.instanceColor,e.ARRAY_BUFFER),a.set(r,s))),r.isSkinnedMesh){let e=r.skeleton;a.get(e)!==s&&(e.update(),a.set(e,s))}return l},dispose:function(){a=new WeakMap}}}var EE={1:`LINEAR_TONE_MAPPING`,2:`REINHARD_TONE_MAPPING`,3:`CINEON_TONE_MAPPING`,4:`ACES_FILMIC_TONE_MAPPING`,6:`AGX_TONE_MAPPING`,7:`NEUTRAL_TONE_MAPPING`,5:`CUSTOM_TONE_MAPPING`};function eD(e,t,n,r,i,a){let o=new r3(t,n,{type:e,depthBuffer:i,stencilBuffer:a,samples:r?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),s=null,c=null,l=null,u=new h8;u.setAttribute(`position`,new t8([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute(`uv`,new t8([0,2,0,0,2,0],2));let d=new vS({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),f=new Sx(u,d),p=new nw(-1,1,1,-1,0,1),m=null,h=null,g=!1,_,v=null,y=[],b=!1,x=performance.now();this.setSize=function(e,t){o.setSize(e,t),s!==null&&s.setSize(e,t),c!==null&&c.setSize(e,t);for(let n=0;n<y.length;n++){let r=y[n];r.setSize&&r.setSize(e,t)}},this.setEffects=function(e){y=e,b=y.length>0&&y[0].isRenderPass===!0;let t=o.width,n=o.height;y.length>0&&s===null&&(s=new r3(t,n,{type:T0,depthBuffer:!1,stencilBuffer:!1}),c=new r3(t,n,{type:T0,depthBuffer:!1,stencilBuffer:!1}));let r=i===!0&&y.some(e=>e.needsDepthTexture===!0);r!==(o.depthTexture!==null)&&(r===!0&&l===null&&(l=new y5(t,n),a===!0&&(l.format=cv,l.type=tv)),o.dispose(),o.depthTexture=r?l:null,o.resolveDepthBuffer=r,o.storeMultisampledDepthBuffer=r);for(let e=0;e<y.length;e++){let i=y[e];i.setSize&&i.setSize(t,n),r&&i.needsDepthTexture===!0&&i.setDepthTexture&&i.setDepthTexture(l)}},this.begin=function(e,t){if(g||e.toneMapping===0&&y.length===0)return!1;if(v=t,t!==null){let e=t.width,n=t.height;(o.width!==e||o.height!==n)&&this.setSize(e,n)}return b===!1&&e.setRenderTarget(o),_=e.toneMapping,e.toneMapping=0,!0},this.hasRenderPass=function(){return b},this.end=function(e){e.toneMapping=_,g=!0;let t=performance.now(),n=(t-x)/1e3;x=t;let r=o,i=s;for(let t=0;t<y.length;t++){let a=y[t];a.enabled!==!1&&(a.render(e,i,r,n),a.needsSwap!==!1&&(r=i,i=i===s?c:s))}if(m!==e.outputColorSpace||h!==e.toneMapping){m=e.outputColorSpace,h=e.toneMapping,d.defines={},_4.getTransfer(m)===`srgb`&&(d.defines.SRGB_TRANSFER=``);let t=EE[h];t&&(d.defines[t]=``),d.needsUpdate=!0}d.uniforms.tDiffuse.value=r.texture,e.setRenderTarget(v),e.render(f,p),v=null,g=!1},this.isCompositing=function(){return g},this.dispose=function(){o.dispose(),s!==null&&s.dispose(),c!==null&&c.dispose(),l!==null&&l.dispose(),u.dispose(),d.dispose()}}var tD=new e3,nD=new y5(1,1),rD=new b5(1),iD=new i3,aD=new a3,oD=new v5,sD=[],cD=[],lD=new Float32Array(16),uD=new Float32Array(9),dD=new Float32Array(4);function fD(e,t,n){let r=e[0];if(r<=0||r>0)return e;let i=t*n,a=sD[i];if(a===void 0&&(a=new Float32Array(i),sD[i]=a),t!==0){r.toArray(a,0);for(let r=1,i=0;r!==t;++r)i+=n,e[r].toArray(a,i)}return a}function pD(e,t){if(e.length!==t.length)return!1;for(let n=0,r=e.length;n<r;n++)if(e[n]!==t[n])return!1;return!0}function mD(e,t){for(let n=0,r=t.length;n<r;n++)e[n]=t[n]}function hD(e,t){let n=cD[t];n===void 0&&(n=new Int32Array(t),cD[t]=n);for(let r=0;r!==t;++r)n[r]=e.allocateTextureUnit();return n}function gD(e,t){let n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function _D(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(pD(n,t))return;e.uniform2fv(this.addr,t),mD(n,t)}}function vD(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(pD(n,t))return;e.uniform3fv(this.addr,t),mD(n,t)}}function yD(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(pD(n,t))return;e.uniform4fv(this.addr,t),mD(n,t)}}function bD(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(pD(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),mD(n,t)}else{if(pD(n,r))return;dD.set(r),e.uniformMatrix2fv(this.addr,!1,dD),mD(n,r)}}function xD(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(pD(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),mD(n,t)}else{if(pD(n,r))return;uD.set(r),e.uniformMatrix3fv(this.addr,!1,uD),mD(n,r)}}function SD(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(pD(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),mD(n,t)}else{if(pD(n,r))return;lD.set(r),e.uniformMatrix4fv(this.addr,!1,lD),mD(n,r)}}function CD(e,t){let n=this.cache;t=Number(t),n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function wD(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(pD(n,t))return;e.uniform2iv(this.addr,t),mD(n,t)}}function TD(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(pD(n,t))return;e.uniform3iv(this.addr,t),mD(n,t)}}function ED(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(pD(n,t))return;e.uniform4iv(this.addr,t),mD(n,t)}}function eO(e,t){let n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function tO(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(pD(n,t))return;e.uniform2uiv(this.addr,t),mD(n,t)}}function nO(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(pD(n,t))return;e.uniform3uiv(this.addr,t),mD(n,t)}}function rO(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(pD(n,t))return;e.uniform4uiv(this.addr,t),mD(n,t)}}function iO(e){return e.version===0&&(e.compareFunction=519,e.needsUpdate=!0),e}function aO(e,t,n){let r=this.cache,i=n.allocateTextureUnit(),a;r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),a=this.type===e.SAMPLER_2D_SHADOW?iO(nD):tD,n.setTexture2D(t||a,i)}function oO(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture3D(t||aD,i)}function sO(e,t,n){let r=this.cache,i=n.allocateTextureUnit(),a;r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),a=this.type===e.SAMPLER_CUBE_SHADOW?iO(rD):oD,n.setTextureCube(t||a,i)}function cO(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture2DArray(t||iD,i)}function lO(e){switch(e){case 5126:return gD;case 35664:return _D;case 35665:return vD;case 35666:return yD;case 35674:return bD;case 35675:return xD;case 35676:return SD;case 5124:case 35670:return CD;case 35667:case 35671:return wD;case 35668:case 35672:return TD;case 35669:case 35673:return ED;case 5125:return eO;case 36294:return tO;case 36295:return nO;case 36296:return rO;case 35678:case 36198:case 36298:case 36306:case 35682:return aO;case 35679:case 36299:case 36307:return oO;case 35680:case 36300:case 36308:case 36293:return sO;case 36289:case 36303:case 36311:case 36292:return cO}}function uO(e,t){e.uniform1fv(this.addr,t)}function dO(e,t){let n=fD(t,this.size,2);e.uniform2fv(this.addr,n)}function fO(e,t){let n=fD(t,this.size,3);e.uniform3fv(this.addr,n)}function pO(e,t){let n=fD(t,this.size,4);e.uniform4fv(this.addr,n)}function mO(e,t){let n=fD(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function hO(e,t){let n=fD(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function gO(e,t){let n=fD(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function _O(e,t){e.uniform1iv(this.addr,t)}function vO(e,t){e.uniform2iv(this.addr,t)}function yO(e,t){e.uniform3iv(this.addr,t)}function bO(e,t){e.uniform4iv(this.addr,t)}function xO(e,t){e.uniform1uiv(this.addr,t)}function SO(e,t){e.uniform2uiv(this.addr,t)}function CO(e,t){e.uniform3uiv(this.addr,t)}function wO(e,t){e.uniform4uiv(this.addr,t)}function TO(e,t,n){let r=this.cache,i=t.length,a=hD(n,i),o;pD(r,a)||(e.uniform1iv(this.addr,a),mD(r,a)),o=this.type===e.SAMPLER_2D_SHADOW?iO(nD):tD;for(let e=0;e!==i;++e)n.setTexture2D(t[e]||o,a[e])}function EO(e,t,n){let r=this.cache,i=t.length,a=hD(n,i);pD(r,a)||(e.uniform1iv(this.addr,a),mD(r,a));for(let e=0;e!==i;++e)n.setTexture3D(t[e]||aD,a[e])}function ek(e,t,n){let r=this.cache,i=t.length,a=hD(n,i),o;pD(r,a)||(e.uniform1iv(this.addr,a),mD(r,a)),o=this.type===e.SAMPLER_CUBE_SHADOW?iO(rD):oD;for(let e=0;e!==i;++e)n.setTextureCube(t[e]||o,a[e])}function tk(e,t,n){let r=this.cache,i=t.length,a=hD(n,i);pD(r,a)||(e.uniform1iv(this.addr,a),mD(r,a));for(let e=0;e!==i;++e)n.setTexture2DArray(t[e]||iD,a[e])}function nk(e){switch(e){case 5126:return uO;case 35664:return dO;case 35665:return fO;case 35666:return pO;case 35674:return mO;case 35675:return hO;case 35676:return gO;case 5124:case 35670:return _O;case 35667:case 35671:return vO;case 35668:case 35672:return yO;case 35669:case 35673:return bO;case 5125:return xO;case 36294:return SO;case 36295:return CO;case 36296:return wO;case 35678:case 36198:case 36298:case 36306:case 35682:return TO;case 35679:case 36299:case 36307:return EO;case 35680:case 36300:case 36308:case 36293:return ek;case 36289:case 36303:case 36311:case 36292:return tk}}var rk=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=lO(t.type)}},ik=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=nk(t.type)}},ak=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let i=0,a=r.length;i!==a;++i){let a=r[i];a.setValue(e,t[a.id],n)}}},ok=/(\w+)(\])?(\[|\.)?/g;function sk(e,t){e.seq.push(t),e.map[t.id]=t}function ck(e,t,n){let r=e.name,i=r.length;for(ok.lastIndex=0;;){let a=ok.exec(r),o=ok.lastIndex,s=a[1],c=a[2]===`]`,l=a[3];if(c&&(s|=0),l===void 0||l===`[`&&o+2===i){sk(n,l===void 0?new rk(s,e,t):new ik(s,e,t));break}{let e=n.map[s];e===void 0&&(e=new ak(s),sk(n,e)),n=e}}}var lk=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){let n=e.getActiveUniform(t,r);ck(n,e.getUniformLocation(t,n.name),this)}let r=[],i=[];for(let t of this.seq)t.type===e.SAMPLER_2D_SHADOW||t.type===e.SAMPLER_CUBE_SHADOW||t.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(t):i.push(t);r.length>0&&(this.seq=r.concat(i))}setValue(e,t,n,r){let i=this.map[t];i!==void 0&&i.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let i=0,a=t.length;i!==a;++i){let a=t[i],o=n[a.id];o.needsUpdate!==!1&&a.setValue(e,o.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,i=e.length;r!==i;++r){let i=e[r];i.id in t&&n.push(i)}return n}};function uk(e,t,n){let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),r}var dk=37297,fk=0;function pk(e,t){let n=e.split(`
`),r=[],i=Math.max(t-6,0),a=Math.min(t+6,n.length);for(let e=i;e<a;e++){let i=e+1;r.push(`${i===t?`>`:` `} ${i}: ${n[e]}`)}return r.join(`
`)}var mk=new p4;function hk(e){_4._getMatrix(mk,_4.workingColorSpace,e);let t=`mat3( ${mk.elements.map(e=>e.toFixed(4))} )`;switch(_4.getTransfer(e)){case o2:return[t,`LinearTransferOETF`];case s2:return[t,`sRGBTransferOETF`];default:return v2(`WebGLProgram: Unsupported color space: `,e),[t,`LinearTransferOETF`]}}function gk(e,t,n){let r=e.getShaderParameter(t,e.COMPILE_STATUS),i=(e.getShaderInfoLog(t)||``).trim();if(r&&i===``)return``;let a=/ERROR: 0:(\d+)/.exec(i);if(a){let r=parseInt(a[1]);return n.toUpperCase()+`

`+i+`

`+pk(e.getShaderSource(t),r)}return i}var _k={1:`Linear`,2:`Reinhard`,3:`Cineon`,4:`ACESFilmic`,6:`AgX`,7:`Neutral`,5:`Custom`},vk=new Q;function yk(e){let t=[];for(let n in e){let r=e[n];r!==!1&&t.push(`#define `+n+` `+r)}return t.join(`
`)}function bk(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let r=e.getActiveAttrib(t,i),a=r.name,o=1;r.type===e.FLOAT_MAT2&&(o=2),r.type===e.FLOAT_MAT3&&(o=3),r.type===e.FLOAT_MAT4&&(o=4),n[a]={type:r.type,location:e.getAttribLocation(t,a),locationSize:o}}return n}function xk(e){return e!==``}function Sk(e,t){let n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function Ck(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var wk=/^[ \t]*#include +<([\w\d./]+)>/gm;function Tk(e){return e.replace(wk,Ek)}function Ek(e,t){let n=pT[t];if(n===void 0)throw Error(`THREE.WebGLProgram: Can not resolve #include <`+t+`>`);return Tk(n)}var eA=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function tA(e){return e.replace(eA,nA)}function nA(e,t,n,r){let i=``;for(let e=parseInt(t);e<parseInt(n);e++)i+=r.replace(/\[\s*i\s*\]/g,`[ `+e+` ]`).replace(/UNROLLED_LOOP_INDEX/g,e);return i}function rA(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision===`highp`?t+=`
#define HIGH_PRECISION`:e.precision===`mediump`?t+=`
#define MEDIUM_PRECISION`:e.precision===`lowp`&&(t+=`
#define LOW_PRECISION`),t}var iA={1:`SHADOWMAP_TYPE_PCF`,3:`SHADOWMAP_TYPE_VSM`},aA={302:`ENVMAP_MODE_REFRACTION`},oA={0:`ENVMAP_BLENDING_MULTIPLY`,1:`ENVMAP_BLENDING_MIX`,2:`ENVMAP_BLENDING_ADD`};function sA(e,t,n,r){let i=e.getContext(),a=n.defines,o=n.vertexShader,s=n.fragmentShader,c=function(e){return iA[e.shadowMapType]||`SHADOWMAP_TYPE_BASIC`}(n),l=n.envMapPMREM===!0?`ENVMAP_TYPE_PMREM`:`ENVMAP_TYPE_CUBE`,u=n.envMap===!1?`ENVMAP_MODE_REFLECTION`:aA[n.envMapMode]||`ENVMAP_MODE_REFLECTION`,d=n.envMap===!1?`ENVMAP_BLENDING_NONE`:oA[n.combine]||`ENVMAP_BLENDING_NONE`,f=[n.extensionClipCullDistance?`#extension GL_ANGLE_clip_cull_distance : require`:``,n.extensionMultiDraw?`#extension GL_ANGLE_multi_draw : require`:``].filter(xk).join(`
`),p=yk(a),m=i.createProgram(),h,g,_=n.glslVersion?`#version `+n.glslVersion+`
`:``;n.isRawShaderMaterial?((h=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(xk).join(`
`)).length>0&&(h+=`
`),(g=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(xk).join(`
`)).length>0&&(g+=`
`)):(h=[rA(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.extensionClipCullDistance?`#define USE_CLIP_DISTANCE`:``,n.batching?`#define USE_BATCHING`:``,n.batchingColor?`#define USE_BATCHING_COLOR`:``,n.instancing?`#define USE_INSTANCING`:``,n.instancingColor?`#define USE_INSTANCING_COLOR`:``,n.instancingMorph?`#define USE_INSTANCING_MORPH`:``,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.map?`#define USE_MAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+u:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.displacementMap?`#define USE_DISPLACEMENTMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.mapUv?`#define MAP_UV `+n.mapUv:``,n.alphaMapUv?`#define ALPHAMAP_UV `+n.alphaMapUv:``,n.lightMapUv?`#define LIGHTMAP_UV `+n.lightMapUv:``,n.aoMapUv?`#define AOMAP_UV `+n.aoMapUv:``,n.emissiveMapUv?`#define EMISSIVEMAP_UV `+n.emissiveMapUv:``,n.bumpMapUv?`#define BUMPMAP_UV `+n.bumpMapUv:``,n.normalMapUv?`#define NORMALMAP_UV `+n.normalMapUv:``,n.displacementMapUv?`#define DISPLACEMENTMAP_UV `+n.displacementMapUv:``,n.metalnessMapUv?`#define METALNESSMAP_UV `+n.metalnessMapUv:``,n.roughnessMapUv?`#define ROUGHNESSMAP_UV `+n.roughnessMapUv:``,n.anisotropyMapUv?`#define ANISOTROPYMAP_UV `+n.anisotropyMapUv:``,n.clearcoatMapUv?`#define CLEARCOATMAP_UV `+n.clearcoatMapUv:``,n.clearcoatNormalMapUv?`#define CLEARCOAT_NORMALMAP_UV `+n.clearcoatNormalMapUv:``,n.clearcoatRoughnessMapUv?`#define CLEARCOAT_ROUGHNESSMAP_UV `+n.clearcoatRoughnessMapUv:``,n.diffuseRoughnessMapUv?`#define DIFFUSE_ROUGHNESSMAP_UV `+n.diffuseRoughnessMapUv:``,n.iridescenceMapUv?`#define IRIDESCENCEMAP_UV `+n.iridescenceMapUv:``,n.iridescenceThicknessMapUv?`#define IRIDESCENCE_THICKNESSMAP_UV `+n.iridescenceThicknessMapUv:``,n.sheenColorMapUv?`#define SHEEN_COLORMAP_UV `+n.sheenColorMapUv:``,n.sheenRoughnessMapUv?`#define SHEEN_ROUGHNESSMAP_UV `+n.sheenRoughnessMapUv:``,n.specularMapUv?`#define SPECULARMAP_UV `+n.specularMapUv:``,n.specularColorMapUv?`#define SPECULAR_COLORMAP_UV `+n.specularColorMapUv:``,n.specularIntensityMapUv?`#define SPECULAR_INTENSITYMAP_UV `+n.specularIntensityMapUv:``,n.transmissionMapUv?`#define TRANSMISSIONMAP_UV `+n.transmissionMapUv:``,n.thicknessMapUv?`#define THICKNESSMAP_UV `+n.thicknessMapUv:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexNormals?`#define HAS_NORMAL`:``,n.vertexColors?`#define USE_COLOR`:``,n.vertexAlphas?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.flatShading?`#define FLAT_SHADED`:``,n.skinning?`#define USE_SKINNING`:``,n.morphTargets?`#define USE_MORPHTARGETS`:``,n.morphNormals&&n.flatShading===!1?`#define USE_MORPHNORMALS`:``,n.morphColors?`#define USE_MORPHCOLORS`:``,n.morphTargetsCount>0?`#define MORPHTARGETS_TEXTURE_STRIDE `+n.morphTextureStride:``,n.morphTargetsCount>0?`#define MORPHTARGETS_COUNT `+n.morphTargetsCount:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.sizeAttenuation?`#define USE_SIZEATTENUATION`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 modelMatrix;`,`uniform mat4 modelViewMatrix;`,`uniform mat4 projectionMatrix;`,`uniform mat4 viewMatrix;`,`uniform mat3 normalMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,`#ifdef USE_INSTANCING`,`	attribute mat4 instanceMatrix;`,`#endif`,`#ifdef USE_INSTANCING_COLOR`,`	attribute vec3 instanceColor;`,`#endif`,`#ifdef USE_INSTANCING_MORPH`,`	uniform sampler2D morphTexture;`,`#endif`,`attribute vec3 position;`,`attribute vec3 normal;`,`attribute vec2 uv;`,`#ifdef USE_UV1`,`	attribute vec2 uv1;`,`#endif`,`#ifdef USE_UV2`,`	attribute vec2 uv2;`,`#endif`,`#ifdef USE_UV3`,`	attribute vec2 uv3;`,`#endif`,`#ifdef USE_TANGENT`,`	attribute vec4 tangent;`,`#endif`,`#if defined( USE_COLOR_ALPHA )`,`	attribute vec4 color;`,`#elif defined( USE_COLOR )`,`	attribute vec3 color;`,`#endif`,`#ifdef USE_SKINNING`,`	attribute vec4 skinIndex;`,`	attribute vec4 skinWeight;`,`#endif`,`
`].filter(xk).join(`
`),g=[rA(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.alphaToCoverage?`#define ALPHA_TO_COVERAGE`:``,n.map?`#define USE_MAP`:``,n.matcap?`#define USE_MATCAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+l:``,n.envMap?`#define `+u:``,n.envMap?`#define `+d:``,n.envMapPMREM?`#define ENVMAP_MAX_LOD `+n.envMapMaxLod+`.0`:``,n.envMapPMREM?`#define ENVMAP_SIZE `+n.envMapSize+`.0`:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.packedNormalMap?`#define USE_PACKED_NORMALMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoat?`#define USE_CLEARCOAT`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughness?`#define USE_DIFFUSE_ROUGHNESS`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.dispersion?`#define USE_DISPERSION`:``,n.retroreflection?`#define USE_RETROREFLECTION`:``,n.iridescence?`#define USE_IRIDESCENCE`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaTest?`#define USE_ALPHATEST`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.sheen?`#define USE_SHEEN`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexColors||n.instancingColor?`#define USE_COLOR`:``,n.vertexAlphas||n.batchingColor?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.gradientMap?`#define USE_GRADIENTMAP`:``,n.flatShading?`#define FLAT_SHADED`:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.premultipliedAlpha?`#define PREMULTIPLIED_ALPHA`:``,n.decodeVideoTexture?`#define DECODE_VIDEO_TEXTURE`:``,n.decodeVideoTextureEmissive?`#define DECODE_VIDEO_TEXTURE_EMISSIVE`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 viewMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,n.toneMapping===0?``:`#define TONE_MAPPING`,n.toneMapping===0?``:pT.tonemapping_pars_fragment,n.toneMapping===0?``:function(e,t){let n=_k[t];return n===void 0?(v2(`WebGLProgram: Unsupported toneMapping:`,t),`vec3 toneMapping( vec3 color ) { return LinearToneMapping( color ); }`):`vec3 toneMapping( vec3 color ) { return `+n+`ToneMapping( color ); }`}(`toneMapping`,n.toneMapping),n.dithering?`#define DITHERING`:``,n.opaque?`#define OPAQUE`:``,pT.colorspace_pars_fragment,function(e,t){let n=hk(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,`}`].join(`
`)}(`linearToOutputTexel`,n.outputColorSpace),(_4.getLuminanceCoefficients(vk),[`float luminance( const in vec3 rgb ) {`,`	const vec3 weights = vec3( ${vk.x.toFixed(4)}, ${vk.y.toFixed(4)}, ${vk.z.toFixed(4)} );`,`	return dot( weights, rgb );`,`}`].join(`
`)),n.useDepthPacking?`#define DEPTH_PACKING `+n.depthPacking:``,`
`].filter(xk).join(`
`)),o=Tk(o),o=Sk(o,n),o=Ck(o,n),s=Tk(s),s=Sk(s,n),s=Ck(s,n),o=tA(o),s=tA(s),n.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,h=[f,`#define attribute in`,`#define varying out`,`#define texture2D texture`].join(`
`)+`
`+h,g=[`#define varying in`,n.glslVersion===`300 es`?``:`layout(location = 0) out highp vec4 pc_fragColor;`,n.glslVersion===`300 es`?``:`#define gl_FragColor pc_fragColor`,`#define gl_FragDepthEXT gl_FragDepth`,`#define texture2D texture`,`#define textureCube texture`,`#define texture2DProj textureProj`,`#define texture2DLodEXT textureLod`,`#define texture2DProjLodEXT textureProjLod`,`#define textureCubeLodEXT textureLod`,`#define texture2DGradEXT textureGrad`,`#define texture2DProjGradEXT textureProjGrad`,`#define textureCubeGradEXT textureGrad`].join(`
`)+`
`+g);let v=_+h+o,y=_+g+s,b=uk(i,i.VERTEX_SHADER,v),x=uk(i,i.FRAGMENT_SHADER,y);i.attachShader(m,b),i.attachShader(m,x),n.index0AttributeName===void 0?n.hasPositionAttribute===!0&&i.bindAttribLocation(m,0,`position`):i.bindAttribLocation(m,0,n.index0AttributeName),i.linkProgram(m);function S(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)||``,r=i.getShaderInfoLog(b)||``,a=i.getShaderInfoLog(x)||``,o=n.trim(),s=r.trim(),c=a.trim(),l=!0,u=!0;if(i.getProgramParameter(m,i.LINK_STATUS)===!1){if(l=!1,typeof e.debug.onShaderError==`function`)e.debug.onShaderError(i,m,b,x);else{let e=gk(i,b,`vertex`),n=gk(i,x,`fragment`);y2(`WebGLProgram: Shader Error `+i.getError()+` - VALIDATE_STATUS `+i.getProgramParameter(m,i.VALIDATE_STATUS)+`

Material Name: `+t.name+`
Material Type: `+t.type+`

Program Info Log: `+o+`
`+e+`
`+n)}}else o===``?(s===``||c===``)&&(u=!1):v2(`WebGLProgram: Program Info Log:`,o);u&&(t.diagnostics={runnable:l,programLog:o,vertexShader:{log:s,prefix:h},fragmentShader:{log:c,prefix:g}})}i.deleteShader(b),i.deleteShader(x),C=new lk(i,m),w=bk(i,m)}let C;this.getUniforms=function(){return C===void 0&&S(this),C};let w;this.getAttributes=function(){return w===void 0&&S(this),w};let T=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return T===!1&&(T=i.getProgramParameter(m,dk)),T},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(m),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=fk++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=b,this.fragmentShader=x,this}var cA=0,lA=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let e of t)e.usedTimes--,e.usedTimes===0&&this.shaderCache.delete(e.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new uA(e),t.set(e,n)),n}},uA=class{constructor(e){this.id=cA++,this.code=e,this.usedTimes=0}};function dA(e,t,n,r,i,a){let o=new _3,s=new lA,c=new Set,l=[],u=new Map,d=r.logarithmicDepthBuffer,f={MeshDepthMaterial:`depth`,MeshDistanceMaterial:`distance`,MeshNormalMaterial:`normal`,MeshBasicMaterial:`basic`,MeshLambertMaterial:`lambert`,MeshPhongMaterial:`phong`,MeshToonMaterial:`toon`,MeshStandardMaterial:`physical`,MeshPhysicalMaterial:`physical`,MeshMatcapMaterial:`matcap`,LineBasicMaterial:`basic`,LineDashedMaterial:`dashed`,PointsMaterial:`points`,ShadowMaterial:`shadow`,SpriteMaterial:`sprite`};function p(e){return c.add(e),e===0?`uv`:`uv${e}`}function m(e,t){e.push(t.precision),e.push(t.outputColorSpace),e.push(t.envMapMode),e.push(t.envMapPMREM),e.push(t.envMapMaxLod),e.push(t.envMapSize),e.push(t.mapUv),e.push(t.alphaMapUv),e.push(t.lightMapUv),e.push(t.aoMapUv),e.push(t.bumpMapUv),e.push(t.normalMapUv),e.push(t.displacementMapUv),e.push(t.emissiveMapUv),e.push(t.metalnessMapUv),e.push(t.roughnessMapUv),e.push(t.anisotropyMapUv),e.push(t.clearcoatMapUv),e.push(t.clearcoatNormalMapUv),e.push(t.clearcoatRoughnessMapUv),e.push(t.diffuseRoughnessMapUv),e.push(t.iridescenceMapUv),e.push(t.iridescenceThicknessMapUv),e.push(t.sheenColorMapUv),e.push(t.sheenRoughnessMapUv),e.push(t.specularMapUv),e.push(t.specularColorMapUv),e.push(t.specularIntensityMapUv),e.push(t.transmissionMapUv),e.push(t.thicknessMapUv),e.push(t.combine),e.push(t.fogExp2),e.push(t.sizeAttenuation),e.push(t.morphTargetsCount),e.push(t.numSunLights),e.push(t.numDirLights),e.push(t.numPointLights),e.push(t.numSpotLights),e.push(t.numSpotLightMaps),e.push(t.numHemiLights),e.push(t.numRectAreaLights),e.push(t.numSunLightShadows),e.push(t.numDirLightShadows),e.push(t.numPointLightShadows),e.push(t.numSpotLightShadows),e.push(t.numSpotLightShadowsWithMaps),e.push(t.numLightProbeGrids),e.push(t.shadowMapType),e.push(t.toneMapping),e.push(t.numClippingPlanes),e.push(t.numClipIntersection),e.push(t.depthPacking)}function h(e,t){o.disableAll(),t.instancing&&o.enable(0),t.instancingColor&&o.enable(1),t.instancingMorph&&o.enable(2),t.matcap&&o.enable(3),t.envMap&&o.enable(4),t.normalMapObjectSpace&&o.enable(5),t.normalMapTangentSpace&&o.enable(6),t.clearcoat&&o.enable(7),t.iridescence&&o.enable(8),t.alphaTest&&o.enable(9),t.vertexColors&&o.enable(10),t.vertexAlphas&&o.enable(11),t.vertexUv1s&&o.enable(12),t.vertexUv2s&&o.enable(13),t.vertexUv3s&&o.enable(14),t.vertexTangents&&o.enable(15),t.anisotropy&&o.enable(16),t.alphaHash&&o.enable(17),t.batching&&o.enable(18),t.dispersion&&o.enable(19),t.retroreflection&&o.enable(24),t.diffuseRoughness&&o.enable(25),t.batchingColor&&o.enable(20),t.gradientMap&&o.enable(21),t.packedNormalMap&&o.enable(22),t.vertexNormals&&o.enable(23),e.push(o.mask),o.disableAll(),t.fog&&o.enable(0),t.useFog&&o.enable(1),t.flatShading&&o.enable(2),t.logarithmicDepthBuffer&&o.enable(3),t.reversedDepthBuffer&&o.enable(4),t.skinning&&o.enable(5),t.morphTargets&&o.enable(6),t.morphNormals&&o.enable(7),t.morphColors&&o.enable(8),t.premultipliedAlpha&&o.enable(9),t.shadowMapEnabled&&o.enable(10),t.doubleSided&&o.enable(11),t.flipSided&&o.enable(12),t.useDepthPacking&&o.enable(13),t.dithering&&o.enable(14),t.transmission&&o.enable(15),t.sheen&&o.enable(16),t.opaque&&o.enable(17),t.pointsUvs&&o.enable(18),t.decodeVideoTexture&&o.enable(19),t.decodeVideoTextureEmissive&&o.enable(20),t.alphaToCoverage&&o.enable(21),t.numLightProbeGrids>0&&o.enable(22),t.hasPositionAttribute&&o.enable(23),e.push(o.mask)}return{getParameters:function(i,o,l,u,m,h){var g;let _=u.fog,v=m.geometry,y=i.isMeshStandardMaterial||i.isMeshLambertMaterial||i.isMeshPhongMaterial?u.environment:null,b=i.isMeshStandardMaterial||i.isMeshLambertMaterial&&!i.envMap||i.isMeshPhongMaterial&&!i.envMap,x=t.get(i.envMap||y,b),S=f[i.type],C=r.precision;i.precision!==null&&(C=r.getMaxPrecision(i.precision))!==i.precision&&v2(`WebGLProgram.getParameters:`,i.precision,`not supported, using`,C,`instead.`);let w=v.morphAttributes.position||v.morphAttributes.normal||v.morphAttributes.color,T=w===void 0?0:w.length,E=0,D,O,k,A;if(v.morphAttributes.position!==void 0&&(E=1),v.morphAttributes.normal!==void 0&&(E=2),v.morphAttributes.color!==void 0&&(E=3),S){let e=TT[S];D=e.vertexShader,O=e.fragmentShader}else{D=i.vertexShader,O=i.fragmentShader;let e=s.getVertexShaderStage(i),t=s.getFragmentShaderStage(i);s.update(i,e,t),k=e.id,A=t.id}let j=e.getRenderTarget(),ee=e.state.buffers.depth.getReversed(),M=m.isInstancedMesh===!0,te=m.isBatchedMesh===!0,ne=!!i.map,re=!!i.matcap,ie=!!x,ae=ie&&x.isPMREMTexture===!0,oe=!!i.aoMap,se=!!i.lightMap,ce=!!i.bumpMap&&i.wireframe===!1,le=!!i.normalMap,ue=!!i.displacementMap,N=!!i.emissiveMap,de=!!i.metalnessMap,fe=!!i.roughnessMap,pe=i.anisotropy>0,me=i.clearcoat>0,he=i.diffuseRoughness>0,ge=i.dispersion>0,P=i.retroreflectivity>0,F=i.iridescence>0,_e=i.sheen>0,ve=i.transmission>0,ye=pe&&!!i.anisotropyMap,be=me&&!!i.clearcoatMap,xe=me&&!!i.clearcoatNormalMap,Se=me&&!!i.clearcoatRoughnessMap,I=he&&!!i.diffuseRoughnessMap,Ce=F&&!!i.iridescenceMap,we=F&&!!i.iridescenceThicknessMap,Te=_e&&!!i.sheenColorMap,L=_e&&!!i.sheenRoughnessMap,Ee=!!i.specularMap,R=!!i.specularColorMap,et=!!i.specularIntensityMap,tt=ve&&!!i.transmissionMap,nt=ve&&!!i.thicknessMap,rt=!!i.gradientMap,it=!!i.alphaMap,at=i.alphaTest>0,ot=!!i.alphaHash,st=!!i.extensions,ct=0;i.toneMapped&&(j===null||j.isXRRenderTarget===!0)&&(ct=e.toneMapping);let lt=ae?x.isCompressedCubeTexture?x.image[0].mipmaps:x.mipmaps:null,z={shaderID:S,shaderType:i.type,shaderName:i.name,vertexShader:D,fragmentShader:O,defines:i.defines,customVertexShaderID:k,customFragmentShaderID:A,isRawShaderMaterial:i.isRawShaderMaterial===!0,glslVersion:i.glslVersion,precision:C,batching:te,batchingColor:te&&m._colorsTexture!==null,instancing:M,instancingColor:M&&m.instanceColor!==null,instancingMorph:M&&m.morphTexture!==null,outputColorSpace:j===null?e.outputColorSpace:j.isXRRenderTarget===!0?j.texture.colorSpace:_4.workingColorSpace,alphaToCoverage:!!i.alphaToCoverage,map:ne,matcap:re,envMap:ie,envMapMode:ie&&x.mapping,envMapPMREM:ae,envMapMaxLod:ae?lt.length-1:null,envMapSize:ae?lt[0].width:null,aoMap:oe,lightMap:se,bumpMap:ce,normalMap:le,displacementMap:ue,emissiveMap:N,normalMapObjectSpace:le&&i.normalMapType===1,normalMapTangentSpace:le&&i.normalMapType===0,packedNormalMap:le&&i.normalMapType===0&&((g=i.normalMap.format)===1030||g===37490||g===36285),metalnessMap:de,roughnessMap:fe,anisotropy:pe,anisotropyMap:ye,clearcoat:me,clearcoatMap:be,clearcoatNormalMap:xe,clearcoatRoughnessMap:Se,diffuseRoughness:he,diffuseRoughnessMap:I,dispersion:ge,retroreflection:P,iridescence:F,iridescenceMap:Ce,iridescenceThicknessMap:we,sheen:_e,sheenColorMap:Te,sheenRoughnessMap:L,specularMap:Ee,specularColorMap:R,specularIntensityMap:et,transmission:ve,transmissionMap:tt,thicknessMap:nt,gradientMap:rt,opaque:i.transparent===!1&&i.blending===1&&i.alphaToCoverage===!1,alphaMap:it,alphaTest:at,alphaHash:ot,combine:i.combine,mapUv:ne&&p(i.map.channel),aoMapUv:oe&&p(i.aoMap.channel),lightMapUv:se&&p(i.lightMap.channel),bumpMapUv:ce&&p(i.bumpMap.channel),normalMapUv:le&&p(i.normalMap.channel),displacementMapUv:ue&&p(i.displacementMap.channel),emissiveMapUv:N&&p(i.emissiveMap.channel),metalnessMapUv:de&&p(i.metalnessMap.channel),roughnessMapUv:fe&&p(i.roughnessMap.channel),anisotropyMapUv:ye&&p(i.anisotropyMap.channel),clearcoatMapUv:be&&p(i.clearcoatMap.channel),clearcoatNormalMapUv:xe&&p(i.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Se&&p(i.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:I&&p(i.diffuseRoughnessMap.channel),iridescenceMapUv:Ce&&p(i.iridescenceMap.channel),iridescenceThicknessMapUv:we&&p(i.iridescenceThicknessMap.channel),sheenColorMapUv:Te&&p(i.sheenColorMap.channel),sheenRoughnessMapUv:L&&p(i.sheenRoughnessMap.channel),specularMapUv:Ee&&p(i.specularMap.channel),specularColorMapUv:R&&p(i.specularColorMap.channel),specularIntensityMapUv:et&&p(i.specularIntensityMap.channel),transmissionMapUv:tt&&p(i.transmissionMap.channel),thicknessMapUv:nt&&p(i.thicknessMap.channel),alphaMapUv:it&&p(i.alphaMap.channel),vertexTangents:!!v.attributes.tangent&&(le||pe),vertexNormals:!!v.attributes.normal,vertexColors:i.vertexColors,vertexAlphas:i.vertexColors===!0&&!!v.attributes.color&&v.attributes.color.itemSize===4,pointsUvs:m.isPoints===!0&&!!v.attributes.uv&&(ne||it),fog:!!_,useFog:i.fog===!0,fogExp2:!!_&&_.isFogExp2,flatShading:i.wireframe===!1&&(i.flatShading===!0||v.attributes.normal===void 0&&le===!1&&(i.isMeshLambertMaterial||i.isMeshPhongMaterial||i.isMeshStandardMaterial||i.isMeshPhysicalMaterial)),sizeAttenuation:i.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:ee,skinning:m.isSkinnedMesh===!0,hasPositionAttribute:v.attributes.position!==void 0,morphTargets:v.morphAttributes.position!==void 0,morphNormals:v.morphAttributes.normal!==void 0,morphColors:v.morphAttributes.color!==void 0,morphTargetsCount:T,morphTextureStride:E,numSunLights:o.sun.length,numDirLights:o.directional.length,numPointLights:o.point.length,numSpotLights:o.spot.length,numSpotLightMaps:o.spotLightMap.length,numRectAreaLights:o.rectArea.length,numHemiLights:o.hemi.length,numSunLightShadows:o.sunShadowMap.length,numDirLightShadows:o.directionalShadowMap.length,numPointLightShadows:o.pointShadowMap.length,numSpotLightShadows:o.spotShadowMap.length,numSpotLightShadowsWithMaps:o.numSpotLightShadowsWithMaps,numLightProbeGrids:h.filter(e=>e.texture!==null).length,numClippingPlanes:a.numPlanes,numClipIntersection:a.numIntersection,dithering:i.dithering,shadowMapEnabled:e.shadowMap.enabled&&l.length>0,shadowMapType:e.shadowMap.type,toneMapping:ct,decodeVideoTexture:ne&&i.map.isVideoTexture===!0&&_4.getTransfer(i.map.colorSpace)===`srgb`,decodeVideoTextureEmissive:N&&i.emissiveMap.isVideoTexture===!0&&_4.getTransfer(i.emissiveMap.colorSpace)===`srgb`,premultipliedAlpha:i.premultipliedAlpha,doubleSided:i.side===2,flipSided:i.side===1,useDepthPacking:i.depthPacking>=0,depthPacking:i.depthPacking||0,index0AttributeName:i.index0AttributeName,extensionClipCullDistance:st&&i.extensions.clipCullDistance===!0&&n.has(`WEBGL_clip_cull_distance`),extensionMultiDraw:(st&&i.extensions.multiDraw===!0||te)&&n.has(`WEBGL_multi_draw`),rendererExtensionParallelShaderCompile:n.has(`KHR_parallel_shader_compile`),customProgramCacheKey:i.customProgramCacheKey()};return z.vertexUv1s=c.has(1),z.vertexUv2s=c.has(2),z.vertexUv3s=c.has(3),c.clear(),z},getProgramCacheKey:function(e){let t=[];if(e.shaderID?t.push(e.shaderID):(t.push(e.customVertexShaderID),t.push(e.customFragmentShaderID)),e.defines!==void 0)for(let n in e.defines)t.push(n),t.push(e.defines[n]);return e.isRawShaderMaterial===!1&&(m(t,e),h(t,e)),t.push(e.customProgramCacheKey),t.join()},getUniforms:function(e){let t=f[e.type],n;if(t){let e=TT[t];n=mS.clone(e.uniforms)}else n=e.uniforms;return n},acquireProgram:function(t,n){let r=u.get(n);return r===void 0?(r=new sA(e,n,t,i),l.push(r),u.set(n,r)):++r.usedTimes,r},releaseProgram:function(e){if(--e.usedTimes===0){let t=l.indexOf(e);l[t]=l[l.length-1],l.pop(),u.delete(e.cacheKey),e.destroy()}},releaseShaderCache:function(e){s.remove(e)},programs:l,dispose:function(){s.dispose()}}}function fA(){let e=new WeakMap;return{has:function(t){return e.has(t)},get:function(t){let n=e.get(t);return n===void 0&&(n={},e.set(t,n)),n},remove:function(t){e.delete(t)},update:function(t,n,r){e.get(t)[n]=r},dispose:function(){e=new WeakMap}}}function pA(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z-t.z:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function mA(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:t.z-e.z:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function hA(){let e=[],t=0,n=[],r=[],i=[];function a(e){let t=0;return e.isInstancedMesh&&(t+=2),e.isSkinnedMesh&&(t+=1),t}function o(n,r,i,o,s,c){let l=e[t];return l===void 0?(l={id:n.id,object:n,geometry:r,material:i,materialVariant:a(n),groupOrder:o,renderOrder:n.renderOrder,z:s,group:c},e[t]=l):(l.id=n.id,l.object=n,l.geometry=r,l.material=i,l.materialVariant=a(n),l.groupOrder=o,l.renderOrder=n.renderOrder,l.z=s,l.group=c),t++,l}return{opaque:n,transmissive:r,transparent:i,init:function(){t=0,n.length=0,r.length=0,i.length=0},push:function(e,t,a,s,c,l,u){u.reversedDepth===!0&&(c=-c);let d=o(e,t,a,s,c,l);a.transmission>0?r.push(d):a.transparent===!0?i.push(d):n.push(d)},unshift:function(e,t,a,s,c,l){let u=o(e,t,a,s,c,l);a.transmission>0?r.unshift(u):a.transparent===!0?i.unshift(u):n.unshift(u)},finish:function(){for(let n=t,r=e.length;n<r;n++){let t=e[n];if(t.id===null)break;t.id=null,t.object=null,t.geometry=null,t.material=null,t.group=null}},sort:function(e,t){n.length>1&&n.sort(e||pA),r.length>1&&r.sort(t||mA),i.length>1&&i.sort(t||mA)}}}function gA(){let e=new WeakMap;return{get:function(t,n){let r=e.get(t),i;return r===void 0?(i=new hA,e.set(t,[i])):n>=r.length?(i=new hA,r.push(i)):i=r[n],i},dispose:function(){e=new WeakMap}}}function _A(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={direction:new Q,color:new g6};break;case`SpotLight`:n={position:new Q,direction:new Q,color:new g6,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case`PointLight`:n={position:new Q,color:new g6,distance:0,decay:0};break;case`HemisphereLight`:n={direction:new Q,skyColor:new g6,groundColor:new g6};break;case`RectAreaLight`:n={color:new g6,position:new Q,halfWidth:new Q,halfHeight:new Q}}return e[t.id]=n,n}}}function vA(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:case`SpotLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Z};break;case`PointLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Z,shadowCameraNear:1,shadowCameraFar:1e3}}return e[t.id]=n,n}}}var yA=0;function bA(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+ +!!t.map-!!e.map}function xA(e){let t=new _A,n=vA(),r={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1},ambient:[0,0,0],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0},i=new Q,a=new o3,o=new o3;return{setup:function(i){let a=0,o=0,s=0,c=0,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=0,_=0,v=0,y=0,b=0;i.sort(bA);for(let e=0,x=i.length;e<x;e++){let x=i[e],S=x.color,C=x.intensity,w=x.distance,T=null;if(x.shadow&&x.shadow.map&&(T=x.shadow.map.texture.format===1030?x.shadow.map.texture:x.shadow.map.depthTexture||x.shadow.map.texture),x.isAmbientLight)a+=S.r*C,o+=S.g*C,s+=S.b*C;else if(x.isSunLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize.copy(e.mapSize).multiply(e.getFrameExtents()),r.sunShadow[l]=t,r.sunShadowMap[l]=T;let i=e.getViewportCount();for(let t=0;t<i;t++)r.sunShadowMatrix[u+t]=e.getMatrix(t),r.sunShadowCascade[u+t]=e._cascadeData[t];u+=i,l++}r.sun[c]=e,c++}else if(x.isDirectionalLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,r.directionalShadow[d]=t,r.directionalShadowMap[d]=T,r.directionalShadowMatrix[d]=x.shadow.matrix,g++}r.directional[d]=e,d++}else if(x.isSpotLight){let e=t.get(x);e.position.setFromMatrixPosition(x.matrixWorld),e.color.copy(S).multiplyScalar(C),e.distance=w,e.coneCos=Math.cos(x.angle),e.penumbraCos=Math.cos(x.angle*(1-x.penumbra)),e.decay=x.decay,r.spot[p]=e;let i=x.shadow;if(x.map&&(r.spotLightMap[y]=x.map,y++,i.updateMatrices(x),x.castShadow&&b++),r.spotLightMatrix[p]=i.matrix,x.castShadow){let e=n.get(x);e.shadowIntensity=i.intensity,e.shadowBias=i.bias,e.shadowNormalBias=i.normalBias,e.shadowRadius=i.radius,e.shadowMapSize=i.mapSize,r.spotShadow[p]=e,r.spotShadowMap[p]=T,v++}p++}else if(x.isRectAreaLight){let e=t.get(x);e.color.copy(S).multiplyScalar(C),e.halfWidth.set(x.width*.5,0,0),e.halfHeight.set(0,x.height*.5,0),r.rectArea[m]=e,m++}else if(x.isPointLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),e.distance=x.distance,e.decay=x.decay,x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,t.shadowCameraNear=e.camera.near,t.shadowCameraFar=e.camera.far,r.pointShadow[f]=t,r.pointShadowMap[f]=T,r.pointShadowMatrix[f]=x.shadow.matrix,_++}r.point[f]=e,f++}else if(x.isHemisphereLight){let e=t.get(x);e.skyColor.copy(x.color).multiplyScalar(C),e.groundColor.copy(x.groundColor).multiplyScalar(C),r.hemi[h]=e,h++}}m>0&&(e.has(`OES_texture_float_linear`)===!0?(r.rectAreaLTC1=$.LTC_FLOAT_1,r.rectAreaLTC2=$.LTC_FLOAT_2):(r.rectAreaLTC1=$.LTC_HALF_1,r.rectAreaLTC2=$.LTC_HALF_2)),r.ambient[0]=a,r.ambient[1]=o,r.ambient[2]=s;let x=r.hash;(x.sunLength!==c||x.directionalLength!==d||x.pointLength!==f||x.spotLength!==p||x.rectAreaLength!==m||x.hemiLength!==h||x.numSunShadows!==l||x.numDirectionalShadows!==g||x.numPointShadows!==_||x.numSpotShadows!==v||x.numSpotMaps!==y)&&(r.sun.length=c,r.directional.length=d,r.spot.length=p,r.rectArea.length=m,r.point.length=f,r.hemi.length=h,r.sunShadow.length=l,r.sunShadowMap.length=l,r.sunShadowMatrix.length=u,r.sunShadowCascade.length=u,r.directionalShadow.length=g,r.directionalShadowMap.length=g,r.directionalShadowMatrix.length=g,r.pointShadow.length=_,r.pointShadowMap.length=_,r.pointShadowMatrix.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.spotLightMatrix.length=v+y-b,r.spotLightMap.length=y,r.numSpotLightShadowsWithMaps=b,x.sunLength=c,x.directionalLength=d,x.pointLength=f,x.spotLength=p,x.rectAreaLength=m,x.hemiLength=h,x.numSunShadows=l,x.numDirectionalShadows=g,x.numPointShadows=_,x.numSpotShadows=v,x.numSpotMaps=y,r.version=yA++)},setupView:function(e,t){let n=0,s=0,c=0,l=0,u=0,d=0,f=t.matrixWorldInverse;for(let t=0,p=e.length;t<p;t++){let p=e[t];if(p.isSunLight){let e=r.sun[n];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),n++}else if(p.isDirectionalLight){let e=r.directional[s];e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),s++}else if(p.isSpotLight){let e=r.spot[l];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),l++}else if(p.isRectAreaLight){let e=r.rectArea[u];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),o.identity(),a.copy(p.matrixWorld),a.premultiply(f),o.extractRotation(a),e.halfWidth.set(p.width*.5,0,0),e.halfHeight.set(0,p.height*.5,0),e.halfWidth.applyMatrix4(o),e.halfHeight.applyMatrix4(o),u++}else if(p.isPointLight){let e=r.point[c];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),c++}else if(p.isHemisphereLight){let e=r.hemi[d];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),d++}}},state:r}}function SA(e){let t=new xA(e),n=[],r=[],i=[],a={lightsArray:n,shadowsArray:r,lightProbeGridArray:i,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:function(e){a.camera=e,n.length=0,r.length=0,i.length=0},state:a,setupLights:function(){t.setup(n),i.sort((e,t)=>e.priority-t.priority||e.id-t.id)},setupLightsView:function(e){t.setupView(n,e)},pushLight:function(e){e.isLightProbeGrid?i.push(e):n.push(e)},pushShadow:function(e){r.push(e)}}}function CA(e){let t=new WeakMap;return{get:function(n,r=0){let i=t.get(n),a;return i===void 0?(a=new SA(e),t.set(n,[a])):r>=i.length?(a=new SA(e),i.push(a)):a=i[r],a},dispose:function(){t=new WeakMap}}}var wA=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,TA=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution, 0.0 ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution, 0.0 ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,EA=[new Q(1,0,0),new Q(-1,0,0),new Q(0,1,0),new Q(0,-1,0),new Q(0,0,1),new Q(0,0,-1)],ej=[new Q(0,-1,0),new Q(0,-1,0),new Q(0,0,1),new Q(0,0,-1),new Q(0,-1,0),new Q(0,-1,0)],tj=new o3,nj=new Q,rj=new Q;function ij(e,t,n){let r=new n5,i=new Z,a=new Z,o=new t3,s=new bS,c=new xS,l={},u=n.maxTextureSize,d={0:1,1:0,2:2},f=new _S({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Z},radius:{value:4}},vertexShader:wA,fragmentShader:TA}),p=f.clone();p.defines.HORIZONTAL_PASS=1;let m=new h8;m.setAttribute(`position`,new Tb(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let h=new Sx(m,f),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=1;let _=this.type;this.render=function(t,n,s){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||t.length===0)return;this.type===2&&(v2(`WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`),this.type=1);let c=e.getRenderTarget(),l=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),f=e.state;f.setBlending(0),f.buffers.depth.getReversed()===!0?f.buffers.color.setClear(0,0,0,0):f.buffers.color.setClear(1,1,1,1),f.buffers.depth.setTest(!0),f.setScissorTest(!1);let p=_!==this.type;p&&n.traverse(function(e){e.material&&(Array.isArray(e.material)?e.material.forEach(e=>e.needsUpdate=!0):e.material.needsUpdate=!0)});for(let c=0,l=t.length;c<l;c++){let l=t[c],d=l.shadow;if(d===void 0){v2(`WebGLShadowMap:`,l,`has no shadow.`);continue}if(d.autoUpdate===!1&&d.needsUpdate===!1)continue;i.copy(d.mapSize);let m=d.getFrameExtents();i.multiply(m),a.copy(d.mapSize),(i.x>u||i.y>u)&&(i.x>u&&(a.x=Math.floor(u/m.x),i.x=a.x*m.x,d.mapSize.x=a.x),i.y>u&&(a.y=Math.floor(u/m.y),i.y=a.y*m.y,d.mapSize.y=a.y));let h=e.state.buffers.depth.getReversed();if(d.camera._reversedDepth=h,d.map===null||p===!0){if(d.map!==null&&(d.map.depthTexture!==null&&(d.map.depthTexture.dispose(),d.map.depthTexture=null),d.map.dispose()),this.type===3){if(l.isPointLight){v2(`WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.`);continue}d.map=new r3(i.x,i.y,{format:dv,type:T0,minFilter:h0,magFilter:h0,generateMipmaps:!1}),d.map.texture.name=l.name+`.shadowMap`,d.map.depthTexture=new y5(i.x,i.y,w0),d.map.depthTexture.name=l.name+`.shadowMapDepth`,d.map.depthTexture.format=sv,d.map.depthTexture.compareFunction=null,d.map.depthTexture.minFilter=f0,d.map.depthTexture.magFilter=f0}else l.isPointLight?(d.map=new mT(i.x),d.map.depthTexture=new b5(i.x,C0)):(d.map=new r3(i.x,i.y),d.map.depthTexture=new y5(i.x,i.y,C0)),d.map.depthTexture.name=l.name+`.shadowMap`,d.map.depthTexture.format=sv,this.type===1?(d.map.depthTexture.compareFunction=h?518:515,d.map.depthTexture.minFilter=h0,d.map.depthTexture.magFilter=h0):(d.map.depthTexture.compareFunction=null,d.map.depthTexture.minFilter=f0,d.map.depthTexture.magFilter=f0);d.camera.updateProjectionMatrix()}d.map.isWebGLCubeRenderTarget!==!0&&(d.map.width!==i.x||d.map.height!==i.y)&&d.map.setSize(i.x,i.y);let g=d.map.isWebGLCubeRenderTarget?6:d.getViewportCount();l.isPointLight!==!0&&d.updateMatrices(l,s);let _=d.camera.layers.mask&0xfffffffe?d.camera.layers:s.layers;for(let t=0;t<g;t++){let i=d.getCamera(t);if(l.isPointLight){let e=d.camera,n=d.matrix,r=l.distance||e.far;r!==e.far&&(e.far=r,e.updateProjectionMatrix()),nj.setFromMatrixPosition(l.matrixWorld),e.position.copy(nj),rj.copy(e.position),rj.add(EA[t]),e.up.copy(ej[t]),e.lookAt(rj),e.updateMatrixWorld(),n.makeTranslation(-nj.x,-nj.y,-nj.z),tj.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),d._frustum.setFromProjectionMatrix(tj,e.coordinateSystem,e.reversedDepth)}if(d.map.isWebGLCubeRenderTarget)e.setRenderTarget(d.map,t),e.clear();else{t===0&&(e.setRenderTarget(d.map),e.clear());let n=d.getViewport(t);o.set(a.x*n.x,a.y*n.y,a.x*n.z,a.y*n.w),f.viewport(o)}r=d.getFrustum(t),b(n,s,i,l,_,this.type)}d.isPointLightShadow!==!0&&this.type===3&&v(d,s),d.needsUpdate=!1}_=this.type,g.needsUpdate=!1,e.setRenderTarget(c,l,d)};function v(n,r){let a=t.update(h);f.defines.VSM_SAMPLES!==n.blurSamples&&(f.defines.VSM_SAMPLES=n.blurSamples,p.defines.VSM_SAMPLES=n.blurSamples,f.needsUpdate=!0,p.needsUpdate=!0),n.mapPass===null?n.mapPass=new r3(i.x,i.y,{format:dv,type:T0}):(n.mapPass.width!==n.map.width||n.mapPass.height!==n.map.height)&&n.mapPass.setSize(n.map.width,n.map.height),f.uniforms.shadow_pass.value=n.map.depthTexture,f.uniforms.resolution.value.set(n.map.width,n.map.height),f.uniforms.radius.value=n.radius,e.setRenderTarget(n.mapPass),e.clear(),e.renderBufferDirect(r,null,a,f,h,null),p.uniforms.shadow_pass.value=n.mapPass.texture,p.uniforms.resolution.value.set(n.map.width,n.map.height),p.uniforms.radius.value=n.radius,e.setRenderTarget(n.map),e.clear(),e.renderBufferDirect(r,null,a,p,h,null)}function y(t,n,r,i){let a=null,o=r.isPointLight===!0?t.customDistanceMaterial:t.customDepthMaterial;if(o!==void 0)a=o;else if(a=r.isPointLight===!0?c:s,e.localClippingEnabled&&n.clipShadows===!0&&Array.isArray(n.clippingPlanes)&&n.clippingPlanes.length!==0||n.displacementMap&&n.displacementScale!==0||n.alphaMap&&n.alphaTest>0||n.map&&n.alphaTest>0||n.alphaToCoverage===!0){let e=a.uuid,t=n.uuid,r=l[e];r===void 0&&(r={},l[e]=r);let i=r[t];i===void 0&&(i=a.clone(),r[t]=i,n.addEventListener(`dispose`,x)),a=i}if(a.visible=n.visible,a.wireframe=n.wireframe,i===3?a.side=n.shadowSide===null?n.side:n.shadowSide:a.side=n.shadowSide===null?d[n.side]:n.shadowSide,a.alphaMap=n.alphaMap,a.alphaTest=n.alphaToCoverage===!0?.5:n.alphaTest,a.map=n.map,a.clipShadows=n.clipShadows,a.clippingPlanes=n.clippingPlanes,a.clipIntersection=n.clipIntersection,a.displacementMap=n.displacementMap,a.displacementScale=n.displacementScale,a.displacementBias=n.displacementBias,a.wireframeLinewidth=n.wireframeLinewidth,a.linewidth=n.linewidth,r.isPointLight===!0&&a.isMeshDistanceMaterial===!0){let t=e.properties.get(a);t.light=r}return a}function b(n,i,a,o,s,c){if(n.visible===!1)return;if(n.layers.test(s)&&(n.isMesh||n.isLine||n.isPoints)&&(n.castShadow||n.receiveShadow&&c===3)&&(!n.frustumCulled||n.intersectsFrustum(r))){n.modelViewMatrix.multiplyMatrices(a.matrixWorldInverse,n.matrixWorld);let r=t.update(n),s=n.material;if(Array.isArray(s)){let t=r.groups;for(let l=0,u=t.length;l<u;l++){let u=t[l],d=s[u.materialIndex];if(d&&d.visible){let t=y(n,d,o,c);n.onBeforeShadow(e,n,i,a,r,t,u),e.renderBufferDirect(a,null,r,t,n,u),n.onAfterShadow(e,n,i,a,r,t,u)}}}else if(s.visible){let t=y(n,s,o,c);n.onBeforeShadow(e,n,i,a,r,t,null),e.renderBufferDirect(a,null,r,t,n,null),n.onAfterShadow(e,n,i,a,r,t,null)}}let l=n.children;for(let e=0,t=l.length;e<t;e++)b(l[e],i,a,o,s,c)}function x(e){e.target.removeEventListener(`dispose`,x);for(let t in l){let n=l[t],r=e.target.uuid;r in n&&(n[r].dispose(),delete n[r])}}}function aj(e,t){let n=new function(){let t=!1,n=new t3,r=null,i=new t3(0,0,0,0);return{setMask:function(n){r!==n&&!t&&(e.colorMask(n,n,n,n),r=n)},setLocked:function(e){t=e},setClear:function(t,r,a,o,s){s===!0&&(t*=o,r*=o,a*=o),n.set(t,r,a,o),i.equals(n)===!1&&(e.clearColor(t,r,a,o),i.copy(n))},reset:function(){t=!1,r=null,i.set(-1,0,0,0)}}},r=new function(){let n=!1,r=!1,i=null,a=null,o=null;return{setReversed:function(e){if(r!==e){let n=t.get(`EXT_clip_control`);e?n.clipControlEXT(n.LOWER_LEFT_EXT,n.ZERO_TO_ONE_EXT):n.clipControlEXT(n.LOWER_LEFT_EXT,n.NEGATIVE_ONE_TO_ONE_EXT),r=e;let i=o;o=null,this.setClear(i)}},getReversed:function(){return r},setTest:function(t){t?ce(e.DEPTH_TEST):le(e.DEPTH_TEST)},setMask:function(t){i!==t&&!n&&(e.depthMask(t),i=t)},setFunc:function(t){if(r&&(t=S2[t]),a!==t){switch(t){case 0:e.depthFunc(e.NEVER);break;case 1:e.depthFunc(e.ALWAYS);break;case 2:e.depthFunc(e.LESS);break;case 3:e.depthFunc(e.LEQUAL);break;case 4:e.depthFunc(e.EQUAL);break;case 5:e.depthFunc(e.GEQUAL);break;case 6:e.depthFunc(e.GREATER);break;case 7:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}a=t}},setLocked:function(e){n=e},setClear:function(t){o!==t&&(o=t,r&&(t=1-t),e.clearDepth(t))},reset:function(){n=!1,i=null,a=null,o=null,r=!1}}},i=new function(){let t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null;return{setTest:function(n){t||(n?ce(e.STENCIL_TEST):le(e.STENCIL_TEST))},setMask:function(r){n!==r&&!t&&(e.stencilMask(r),n=r)},setFunc:function(t,n,o){(r!==t||i!==n||a!==o)&&(e.stencilFunc(t,n,o),r=t,i=n,a=o)},setOp:function(t,n,r){(o!==t||s!==n||c!==r)&&(e.stencilOp(t,n,r),o=t,s=n,c=r)},setLocked:function(e){t=e},setClear:function(t){l!==t&&(e.clearStencil(t),l=t)},reset:function(){t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null}}},a={},o=new WeakMap,s={},c={},l={},u=new WeakMap,d=[],f=null,p=!1,m=null,h=null,g=null,_=null,v=null,y=null,b=null,x=new g6(0,0,0),S=0,C=!1,w=null,T=null,E=null,D=null,O=null,k=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS),A=!1,j=0,ee=e.getParameter(e.VERSION);ee.indexOf(`WebGL`)===-1?ee.indexOf(`OpenGL ES`)!==-1&&(j=parseFloat(/^OpenGL ES (\d)/.exec(ee)[1]),A=j>=2):(j=parseFloat(/^WebGL (\d)/.exec(ee)[1]),A=j>=1);let M=null,te={},ne=e.getParameter(e.SCISSOR_BOX),re=e.getParameter(e.VIEWPORT),ie=new t3().fromArray(ne),ae=new t3().fromArray(re);function oe(t,n,r,i){let a=new Uint8Array(4),o=e.createTexture();e.bindTexture(t,o),e.texParameteri(t,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(t,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let o=0;o<r;o++)t===e.TEXTURE_3D||t===e.TEXTURE_2D_ARRAY?e.texImage3D(n,0,e.RGBA,1,1,i,0,e.RGBA,e.UNSIGNED_BYTE,a):e.texImage2D(n+o,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,a);return o}let se={};se[e.TEXTURE_2D]=oe(e.TEXTURE_2D,e.TEXTURE_2D,1),se[e.TEXTURE_CUBE_MAP]=oe(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),se[e.TEXTURE_2D_ARRAY]=oe(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),se[e.TEXTURE_3D]=oe(e.TEXTURE_3D,e.TEXTURE_3D,1,1),n.setClear(0,0,0,1),r.setClear(1),i.setClear(0),ce(e.DEPTH_TEST),r.setFunc(3),fe(!1),pe(1),ce(e.CULL_FACE),de(0);function ce(t){s[t]!==!0&&(e.enable(t),s[t]=!0)}function le(t){s[t]!==!1&&(e.disable(t),s[t]=!1)}let ue={100:e.FUNC_ADD,101:e.FUNC_SUBTRACT,102:e.FUNC_REVERSE_SUBTRACT};ue[103]=e.MIN,ue[104]=e.MAX;let N={200:e.ZERO,201:e.ONE,202:e.SRC_COLOR,204:e.SRC_ALPHA,210:e.SRC_ALPHA_SATURATE,208:e.DST_COLOR,206:e.DST_ALPHA,203:e.ONE_MINUS_SRC_COLOR,205:e.ONE_MINUS_SRC_ALPHA,209:e.ONE_MINUS_DST_COLOR,207:e.ONE_MINUS_DST_ALPHA,211:e.CONSTANT_COLOR,212:e.ONE_MINUS_CONSTANT_COLOR,213:e.CONSTANT_ALPHA,214:e.ONE_MINUS_CONSTANT_ALPHA};function de(t,n,r,i,a,o,s,c,l,u){if(t===0)p===!0&&(le(e.BLEND),p=!1);else if(p===!1&&(ce(e.BLEND),p=!0),t!==5){if(t!==m||u!==C){if((h!==100||v!==100)&&(e.blendEquation(e.FUNC_ADD),h=100,v=100),u)switch(t){case 1:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFunc(e.ONE,e.ONE);break;case 3:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case 4:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:y2(`WebGLState: Invalid blending: `,t)}else switch(t){case 1:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case 3:y2(`WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true`);break;case 4:y2(`WebGLState: MultiplyBlending requires material.premultipliedAlpha = true`);break;default:y2(`WebGLState: Invalid blending: `,t)}g=null,_=null,y=null,b=null,x.set(0,0,0),S=0,m=t,C=u}}else a||=n,o||=r,s||=i,(n!==h||a!==v)&&(e.blendEquationSeparate(ue[n],ue[a]),h=n,v=a),(r!==g||i!==_||o!==y||s!==b)&&(e.blendFuncSeparate(N[r],N[i],N[o],N[s]),g=r,_=i,y=o,b=s),(c.equals(x)===!1||l!==S)&&(e.blendColor(c.r,c.g,c.b,l),x.copy(c),S=l),m=t,C=!1}function fe(t){w!==t&&(t?e.frontFace(e.CW):e.frontFace(e.CCW),w=t)}function pe(t){t===0?le(e.CULL_FACE):(ce(e.CULL_FACE),t!==T&&(t===1?e.cullFace(e.BACK):t===2?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))),T=t}function me(t,n,i){t?(ce(e.POLYGON_OFFSET_FILL),(D!==n||O!==i)&&(D=n,O=i,r.getReversed()&&(n=-n,i=-i),e.polygonOffset(n,i))):le(e.POLYGON_OFFSET_FILL)}return{buffers:{color:n,depth:r,stencil:i},enable:ce,disable:le,bindFramebuffer:function(t,n){return t===e.FRAMEBUFFER?l[e.DRAW_FRAMEBUFFER]===n&&l[e.READ_FRAMEBUFFER]===n?!1:(e.bindFramebuffer(e.FRAMEBUFFER,n),l[e.DRAW_FRAMEBUFFER]=n,l[e.READ_FRAMEBUFFER]=n,!0):l[t]!==n&&(e.bindFramebuffer(t,n),l[t]=n,!0)},getBoundFramebuffer:function(t){return t===e.FRAMEBUFFER&&(t=e.DRAW_FRAMEBUFFER),l[t]||null},drawBuffers:function(t,n){let r=d,i=!1;if(t){(r=u.get(n))===void 0&&(r=[],u.set(n,r));let a=t.textures;if(r.length!==a.length||r[0]!==e.COLOR_ATTACHMENT0){for(let t=0,n=a.length;t<n;t++)r[t]=e.COLOR_ATTACHMENT0+t;r.length=a.length,i=!0}}else r[0]!==e.BACK&&(r[0]=e.BACK,i=!0);i&&e.drawBuffers(r)},useProgram:function(t){return f!==t&&(e.useProgram(t),f=t,!0)},setBlending:de,setMaterial:function(t,a){t.side===2?le(e.CULL_FACE):ce(e.CULL_FACE);let o=t.side===1;a&&(o=!o),fe(o),t.blending===1&&t.transparent===!1?de(0):de(t.blending,t.blendEquation,t.blendSrc,t.blendDst,t.blendEquationAlpha,t.blendSrcAlpha,t.blendDstAlpha,t.blendColor,t.blendAlpha,t.premultipliedAlpha),r.setFunc(t.depthFunc),r.setTest(t.depthTest),r.setMask(t.depthWrite),n.setMask(t.colorWrite);let s=t.stencilWrite;i.setTest(s),s&&(i.setMask(t.stencilWriteMask),i.setFunc(t.stencilFunc,t.stencilRef,t.stencilFuncMask),i.setOp(t.stencilFail,t.stencilZFail,t.stencilZPass)),me(t.polygonOffset,t.polygonOffsetFactor,t.polygonOffsetUnits),t.alphaToCoverage===!0?ce(e.SAMPLE_ALPHA_TO_COVERAGE):le(e.SAMPLE_ALPHA_TO_COVERAGE)},setFlipSided:fe,setCullFace:pe,setLineWidth:function(t){t!==E&&(A&&e.lineWidth(t),E=t)},setPolygonOffset:me,setScissorTest:function(t){t?ce(e.SCISSOR_TEST):le(e.SCISSOR_TEST)},activeTexture:function(t){t===void 0&&(t=e.TEXTURE0+k-1),M!==t&&(e.activeTexture(t),M=t)},bindTexture:function(t,n,r){r===void 0&&(r=M===null?e.TEXTURE0+k-1:M);let i=te[r];i===void 0&&(i={type:void 0,texture:void 0},te[r]=i),(i.type!==t||i.texture!==n)&&(M!==r&&(e.activeTexture(r),M=r),e.bindTexture(t,n||se[t]),i.type=t,i.texture=n)},unbindTexture:function(){let t=te[M];t!==void 0&&t.type!==void 0&&(e.bindTexture(t.type,null),t.type=void 0,t.texture=void 0)},compressedTexImage2D:function(){try{e.compressedTexImage2D(...arguments)}catch(e){y2(`WebGLState:`,e)}},compressedTexImage3D:function(){try{e.compressedTexImage3D(...arguments)}catch(e){y2(`WebGLState:`,e)}},texImage2D:function(){try{e.texImage2D(...arguments)}catch(e){y2(`WebGLState:`,e)}},texImage3D:function(){try{e.texImage3D(...arguments)}catch(e){y2(`WebGLState:`,e)}},pixelStorei:function(t,n){c[t]!==n&&(e.pixelStorei(t,n),c[t]=n)},getParameter:function(t){return c[t]===void 0?e.getParameter(t):c[t]},updateUBOMapping:function(t,n){let r=o.get(n);r===void 0&&(r=new WeakMap,o.set(n,r));let i=r.get(t);i===void 0&&(i=e.getUniformBlockIndex(n,t.name),e.uniformBlockBinding(n,i,i),r.set(t,i))},uniformBlockBinding:function(t,n,r){let i=o.get(n).get(t);a[i]!==r&&(e.bindBufferBase(e.UNIFORM_BUFFER,i,r),a[i]=r)},texStorage2D:function(){try{e.texStorage2D(...arguments)}catch(e){y2(`WebGLState:`,e)}},texStorage3D:function(){try{e.texStorage3D(...arguments)}catch(e){y2(`WebGLState:`,e)}},texSubImage2D:function(){try{e.texSubImage2D(...arguments)}catch(e){y2(`WebGLState:`,e)}},texSubImage3D:function(){try{e.texSubImage3D(...arguments)}catch(e){y2(`WebGLState:`,e)}},compressedTexSubImage2D:function(){try{e.compressedTexSubImage2D(...arguments)}catch(e){y2(`WebGLState:`,e)}},compressedTexSubImage3D:function(){try{e.compressedTexSubImage3D(...arguments)}catch(e){y2(`WebGLState:`,e)}},scissor:function(t){ie.equals(t)===!1&&(e.scissor(t.x,t.y,t.z,t.w),ie.copy(t))},viewport:function(t){ae.equals(t)===!1&&(e.viewport(t.x,t.y,t.z,t.w),ae.copy(t))},reset:function(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),r.setReversed(!1),e.clearDepth(1),e.stencilMask(0xffffffff),e.stencilFunc(e.ALWAYS,0,0xffffffff),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),s={},c={},M=null,te={},l={},a={},u=new WeakMap,d=[],f=null,p=!1,m=null,h=null,g=null,_=null,v=null,y=null,b=null,x=new g6(0,0,0),S=0,C=!1,w=null,T=null,E=null,D=null,O=null,ie.set(0,0,e.canvas.width,e.canvas.height),ae.set(0,0,e.canvas.width,e.canvas.height),n.reset(),r.reset(),i.reset()}}}function oj(e,t,n,r,i,a,o){let s=t.has(`WEBGL_multisampled_render_to_texture`)?t.get(`WEBGL_multisampled_render_to_texture`):null,c=typeof navigator>`u`?!1:/OculusBrowser/g.test(navigator.userAgent),l=new Z,u=new WeakMap,d=new Set,f,p=new WeakMap,m=new Set,h=new FinalizationRegistry(e=>m.delete(e)),g=!1;try{g=typeof OffscreenCanvas<`u`&&new OffscreenCanvas(1,1).getContext(`2d`)!==null}catch{}function _(e,t){return g?new OffscreenCanvas(e,t):p2(`canvas`)}function v(e,t,n){let r=1,i=ye(e);if((i.width>n||i.height>n)&&(r=n/Math.max(i.width,i.height)),r<1){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap||typeof VideoFrame<`u`&&e instanceof VideoFrame){let n=Math.floor(r*i.width),a=Math.floor(r*i.height);f===void 0&&(f=_(n,a));let o=t?_(n,a):f;return o.width=n,o.height=a,o.getContext(`2d`).drawImage(e,0,0,n,a),v2(`WebGLRenderer: Texture has been resized from (`+i.width+`x`+i.height+`) to (`+n+`x`+a+`).`),o}return`data`in e&&v2(`WebGLRenderer: Image in DataTexture is too big (`+i.width+`x`+i.height+`).`),e}return e}function y(e){return e.type===1015&&(t.has(`OES_texture_float_linear`)===!1||t.has(`EXT_color_buffer_float`)===!1)?!1:e.generateMipmaps}function b(t){e.generateMipmap(t)}function x(t){return t.isWebGLCubeRenderTarget?e.TEXTURE_CUBE_MAP:t.isWebGL3DRenderTarget?e.TEXTURE_3D:t.isWebGLArrayRenderTarget||t.isCompressedArrayTexture?e.TEXTURE_2D_ARRAY:e.TEXTURE_2D}function S(n,r,i,a,o,s=!1){if(n!==null){if(e[n]!==void 0)return e[n];v2(`WebGLRenderer: Attempt to use non-existing WebGL internal format '`+n+`'`)}let c;a&&((c=t.get(`EXT_texture_norm16`))||v2(`WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension`));let l=r;if(r===e.RED&&(i===e.FLOAT&&(l=e.R32F),i===e.HALF_FLOAT&&(l=e.R16F),i===e.UNSIGNED_BYTE&&(l=e.R8),i===e.UNSIGNED_SHORT&&c&&(l=c.R16_EXT),i===e.SHORT&&c&&(l=c.R16_SNORM_EXT)),r===e.RED_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.R8UI),i===e.UNSIGNED_SHORT&&(l=e.R16UI),i===e.UNSIGNED_INT&&(l=e.R32UI),i===e.BYTE&&(l=e.R8I),i===e.SHORT&&(l=e.R16I),i===e.INT&&(l=e.R32I)),r===e.RG&&(i===e.FLOAT&&(l=e.RG32F),i===e.HALF_FLOAT&&(l=e.RG16F),i===e.UNSIGNED_BYTE&&(l=e.RG8),i===e.UNSIGNED_SHORT&&c&&(l=c.RG16_EXT),i===e.SHORT&&c&&(l=c.RG16_SNORM_EXT)),r===e.RG_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RG8UI),i===e.UNSIGNED_SHORT&&(l=e.RG16UI),i===e.UNSIGNED_INT&&(l=e.RG32UI),i===e.BYTE&&(l=e.RG8I),i===e.SHORT&&(l=e.RG16I),i===e.INT&&(l=e.RG32I)),r===e.RGB_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RGB8UI),i===e.UNSIGNED_SHORT&&(l=e.RGB16UI),i===e.UNSIGNED_INT&&(l=e.RGB32UI),i===e.BYTE&&(l=e.RGB8I),i===e.SHORT&&(l=e.RGB16I),i===e.INT&&(l=e.RGB32I)),r===e.RGBA_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RGBA8UI),i===e.UNSIGNED_SHORT&&(l=e.RGBA16UI),i===e.UNSIGNED_INT&&(l=e.RGBA32UI),i===e.BYTE&&(l=e.RGBA8I),i===e.SHORT&&(l=e.RGBA16I),i===e.INT&&(l=e.RGBA32I)),r===e.RGB&&(i===e.UNSIGNED_SHORT&&c&&(l=c.RGB16_EXT),i===e.SHORT&&c&&(l=c.RGB16_SNORM_EXT),i===e.UNSIGNED_INT_5_9_9_9_REV&&(l=e.RGB9_E5),i===e.UNSIGNED_INT_10F_11F_11F_REV&&(l=e.R11F_G11F_B10F)),r===e.RGBA){let t=s?o2:_4.getTransfer(o);i===e.FLOAT&&(l=e.RGBA32F),i===e.HALF_FLOAT&&(l=e.RGBA16F),i===e.UNSIGNED_BYTE&&(l=t===`srgb`?e.SRGB8_ALPHA8:e.RGBA8),i===e.UNSIGNED_SHORT&&c&&(l=c.RGBA16_EXT),i===e.SHORT&&c&&(l=c.RGBA16_SNORM_EXT),i===e.UNSIGNED_SHORT_4_4_4_4&&(l=e.RGBA4),i===e.UNSIGNED_SHORT_5_5_5_1&&(l=e.RGB5_A1)}return(l===e.R16F||l===e.R32F||l===e.RG16F||l===e.RG32F||l===e.RGBA16F||l===e.RGBA32F)&&t.get(`EXT_color_buffer_float`),l}function C(t,n){let r;return t?n===null||n===1014||n===1020?r=e.DEPTH24_STENCIL8:n===1015?r=e.DEPTH32F_STENCIL8:n===1012&&(r=e.DEPTH24_STENCIL8,v2(`DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.`)):n===null||n===1014||n===1020?r=e.DEPTH_COMPONENT24:n===1015?r=e.DEPTH_COMPONENT32F:n===1012&&(r=e.DEPTH_COMPONENT16),r}function w(e,t){return y(e)===!0||e.isFramebufferTexture&&e.minFilter!==1003&&e.minFilter!==1006?Math.log2(Math.max(t.width,t.height))+1:e.mipmaps.length>0?e.mipmaps.length:e.isCompressedTexture&&Array.isArray(e.image)?t.mipmaps.length:1}function T(e){let t=new WeakRef(e);r.get(e).__ref=t,m.add(t),h.register(e,t,t)}function E(e){let t=r.get(e).__ref;t!==void 0&&(m.delete(t),h.unregister(t))}function D(e){k(e.target)}function O(e){A(e.target)}function k(e){e.removeEventListener(`dispose`,D),E(e),j(e),e.isVideoTexture&&u.delete(e),e.isHTMLTexture&&d.delete(e)}function A(e){e.removeEventListener(`dispose`,O),E(e),M(e)}function j(e){let t=r.get(e);if(t.__webglInit===void 0)return;let n=e.source,i=p.get(n);if(i){let r=i[t.__cacheKey];r.usedTimes--,r.usedTimes===0&&ee(e),Object.keys(i).length===0&&p.delete(n)}r.remove(e)}function ee(t){let n=r.get(t);e.deleteTexture(n.__webglTexture);let i=t.source,a=p.get(i);delete a[n.__cacheKey],o.memory.textures--}function M(t){let n=r.get(t);n.__depthDisposeCallback&&n.__depthDisposeCallback();let i=t.depthTexture;if(i&&i.renderTarget===t&&k(i),t.isWebGLCubeRenderTarget)for(let t=0;t<6;t++){if(Array.isArray(n.__webglFramebuffer[t]))for(let r=0;r<n.__webglFramebuffer[t].length;r++)e.deleteFramebuffer(n.__webglFramebuffer[t][r]);else e.deleteFramebuffer(n.__webglFramebuffer[t]);n.__webglDepthbuffer&&e.deleteRenderbuffer(n.__webglDepthbuffer[t])}else{if(Array.isArray(n.__webglFramebuffer))for(let t=0;t<n.__webglFramebuffer.length;t++)e.deleteFramebuffer(n.__webglFramebuffer[t]);else e.deleteFramebuffer(n.__webglFramebuffer);if(n.__webglDepthbuffer&&e.deleteRenderbuffer(n.__webglDepthbuffer),n.__webglMultisampledFramebuffer&&e.deleteFramebuffer(n.__webglMultisampledFramebuffer),n.__webglColorRenderbuffer)for(let t=0;t<n.__webglColorRenderbuffer.length;t++)n.__webglColorRenderbuffer[t]&&e.deleteRenderbuffer(n.__webglColorRenderbuffer[t]);n.__webglDepthRenderbuffer&&e.deleteRenderbuffer(n.__webglDepthRenderbuffer)}let a=t.textures;for(let t=0,n=a.length;t<n;t++){let n=r.get(a[t]);n.__webglTexture&&(e.deleteTexture(n.__webglTexture),o.memory.textures--),r.remove(a[t])}r.remove(t)}let te=0;function ne(e){let t=[];return t.push(e.wrapS),t.push(e.wrapT),t.push(e.wrapR||0),t.push(e.magFilter),t.push(e.minFilter),t.push(e.anisotropy),t.push(e.internalFormat),t.push(e.format),t.push(e.type),t.push(e.generateMipmaps),t.push(e.mipmapsAutoUpdate),t.push(e.premultiplyAlpha),t.push(e.flipY),t.push(e.unpackAlignment),t.push(e.colorSpace),t.join()}function re(t,i){let a=r.get(t);if(t.isVideoTexture&&function(e){let t=o.render.frame;u.get(e)!==t&&(u.set(e,t),e.update())}(t),t.isRenderTargetTexture===!1&&t.isExternalTexture!==!0&&t.version>0&&a.__version!==t.version){let e=t.image;if(e===null)v2(`WebGLRenderer: Texture marked for update but no image data found.`);else if(e.complete===!1)v2(`WebGLRenderer: Texture marked for update but image is incomplete`);else{de(a,t,i);return}}else t.isExternalTexture&&(a.__webglTexture=t.sourceTexture?t.sourceTexture:null);n.bindTexture(e.TEXTURE_2D,a.__webglTexture,e.TEXTURE0+i)}function ie(t,i){let a=r.get(t);t.version>0&&a.__version!==t.version?fe(a,t,i):n.bindTexture(e.TEXTURE_CUBE_MAP,a.__webglTexture,e.TEXTURE0+i)}let ae={[l0]:e.REPEAT,[u0]:e.CLAMP_TO_EDGE,[d0]:e.MIRRORED_REPEAT},oe={[f0]:e.NEAREST,[p0]:e.NEAREST_MIPMAP_NEAREST,[m0]:e.NEAREST_MIPMAP_LINEAR,[h0]:e.LINEAR,[g0]:e.LINEAR_MIPMAP_NEAREST,[_0]:e.LINEAR_MIPMAP_LINEAR},se={512:e.NEVER,519:e.ALWAYS,513:e.LESS,515:e.LEQUAL,514:e.EQUAL,518:e.GEQUAL,516:e.GREATER,517:e.NOTEQUAL};function ce(n,a){let o=a.magFilter,s=a.minFilter;if(a.type===1015&&a.format!==1026&&a.format!==1027&&t.has(`OES_texture_float_linear`)===!1&&((o!==1003||s!==1003&&s!==1004)&&b2(`WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device. Falling back to nearest filtering.`),o=f0,s=s!==1003&&s!==1006&&a.mipmaps.length>0?p0:f0),e.texParameteri(n,e.TEXTURE_WRAP_S,ae[a.wrapS]),e.texParameteri(n,e.TEXTURE_WRAP_T,ae[a.wrapT]),(n===e.TEXTURE_3D||n===e.TEXTURE_2D_ARRAY)&&e.texParameteri(n,e.TEXTURE_WRAP_R,ae[a.wrapR]),e.texParameteri(n,e.TEXTURE_MAG_FILTER,oe[o]),e.texParameteri(n,e.TEXTURE_MIN_FILTER,oe[s]),a.compareFunction&&(e.texParameteri(n,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(n,e.TEXTURE_COMPARE_FUNC,se[a.compareFunction])),t.has(`EXT_texture_filter_anisotropic`)===!0){if(a.magFilter===1003||a.minFilter!==1005&&a.minFilter!==1008||a.type===1015&&t.has(`OES_texture_float_linear`)===!1)return;if(a.anisotropy>1||r.get(a).__currentAnisotropy){let o=t.get(`EXT_texture_filter_anisotropic`);e.texParameterf(n,o.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(a.anisotropy,i.getMaxAnisotropy())),r.get(a).__currentAnisotropy=a.anisotropy}}}function le(t,n){let r=!1;t.__webglInit===void 0&&(t.__webglInit=!0,n.addEventListener(`dispose`,D),T(n));let i=n.source,a=p.get(i);a===void 0&&(a={},p.set(i,a));let s=ne(n);if(s!==t.__cacheKey){a[s]===void 0&&(a[s]={texture:e.createTexture(),usedTimes:0},o.memory.textures++,r=!0),a[s].usedTimes++;let i=a[t.__cacheKey];i!==void 0&&(a[t.__cacheKey].usedTimes--,i.usedTimes===0&&ee(n)),t.__cacheKey=s,t.__webglTexture=a[s].texture}return r}function ue(e,t,n){return Math.floor(Math.floor(e/n)/t)}function N(t,r,i,a){let o=t.updateRanges;if(o.length===0)n.texSubImage2D(e.TEXTURE_2D,0,0,0,r.width,r.height,i,a,r.data);else{o.sort((e,t)=>e.start-t.start);let s=0;for(let e=1;e<o.length;e++){let t=o[s],n=o[e],i=t.start+t.count,a=ue(n.start,r.width,4),c=ue(t.start,r.width,4);n.start<=i+1&&a===c&&ue(n.start+n.count-1,r.width,4)===a?t.count=Math.max(t.count,n.start+n.count-t.start):(++s,o[s]=n)}o.length=s+1;let c=n.getParameter(e.UNPACK_ROW_LENGTH),l=n.getParameter(e.UNPACK_SKIP_PIXELS),u=n.getParameter(e.UNPACK_SKIP_ROWS);n.pixelStorei(e.UNPACK_ROW_LENGTH,r.width);for(let t=0,s=o.length;t<s;t++){let s=o[t],c=Math.floor(s.start/4),l=Math.ceil(s.count/4),u=c%r.width,d=Math.floor(c/r.width),f=l;n.pixelStorei(e.UNPACK_SKIP_PIXELS,u),n.pixelStorei(e.UNPACK_SKIP_ROWS,d),n.texSubImage2D(e.TEXTURE_2D,0,u,d,f,1,i,a,r.data)}t.clearUpdateRanges(),n.pixelStorei(e.UNPACK_ROW_LENGTH,c),n.pixelStorei(e.UNPACK_SKIP_PIXELS,l),n.pixelStorei(e.UNPACK_SKIP_ROWS,u)}}function de(t,o,s){let c=e.TEXTURE_2D;(o.isDataArrayTexture||o.isCompressedArrayTexture)&&(c=e.TEXTURE_2D_ARRAY),o.isData3DTexture&&(c=e.TEXTURE_3D);let l=le(t,o),u=o.source;n.bindTexture(c,t.__webglTexture,e.TEXTURE0+s);let f=r.get(u);if(u.version!==f.__version||l===!0){if(n.activeTexture(e.TEXTURE0+s),!(typeof ImageBitmap<`u`&&o.image instanceof ImageBitmap)){let t=_4.getPrimaries(_4.workingColorSpace),r=o.colorSpace===``?null:_4.getPrimaries(o.colorSpace),i=o.colorSpace===``||t===r?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,o.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,o.premultiplyAlpha),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,i)}n.pixelStorei(e.UNPACK_ALIGNMENT,o.unpackAlignment);let r=v(o.image,!1,i.maxTextureSize);r=ve(o,r);let p=a.convert(o.format,o.colorSpace),m=a.convert(o.type),h=S(o.internalFormat,p,m,o.normalized,o.colorSpace,o.isVideoTexture);ce(c,o);let g,_=o.mipmaps,x=o.isVideoTexture!==!0,T=f.__version===void 0||l===!0,E=u.dataReady,D=w(o,r);if(o.isDepthTexture)h=C(o.format===cv,o.type),T&&(x?n.texStorage2D(e.TEXTURE_2D,1,h,r.width,r.height):n.texImage2D(e.TEXTURE_2D,0,h,r.width,r.height,0,p,m,null));else if(o.isDataTexture){if(_.length>0){x&&T&&n.texStorage2D(e.TEXTURE_2D,D,h,_[0].width,_[0].height);for(let t=0,r=_.length;t<r;t++)g=_[t],x?E&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,p,m,g.data):n.texImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,p,m,g.data);o.generateMipmaps=!1}else x?(T&&n.texStorage2D(e.TEXTURE_2D,D,h,r.width,r.height),E&&N(o,r,p,m)):n.texImage2D(e.TEXTURE_2D,0,h,r.width,r.height,0,p,m,r.data)}else if(o.isCompressedTexture){if(o.isCompressedArrayTexture){x&&T&&n.texStorage3D(e.TEXTURE_2D_ARRAY,D,h,_[0].width,_[0].height,r.depth);for(let t=0,i=_.length;t<i;t++)if(g=_[t],o.format!==1023){if(p!==null){if(x){if(E){if(o.layerUpdates.size>0){let r=lT(g.width,g.height,o.format,o.type);for(let i of o.layerUpdates){let a=g.data.subarray(i*r/g.data.BYTES_PER_ELEMENT,(i+1)*r/g.data.BYTES_PER_ELEMENT);n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,t,0,0,i,g.width,g.height,1,p,a)}}else n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,t,0,0,0,g.width,g.height,r.depth,p,g.data)}}else n.compressedTexImage3D(e.TEXTURE_2D_ARRAY,t,h,g.width,g.height,r.depth,0,g.data,0,0)}else v2(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`)}else x?E&&n.texSubImage3D(e.TEXTURE_2D_ARRAY,t,0,0,0,g.width,g.height,r.depth,p,m,g.data):n.texImage3D(e.TEXTURE_2D_ARRAY,t,h,g.width,g.height,r.depth,0,p,m,g.data);o.layerUpdates.size>0&&o.clearLayerUpdates()}else{x&&T&&n.texStorage2D(e.TEXTURE_2D,D,h,_[0].width,_[0].height);for(let t=0,r=_.length;t<r;t++)g=_[t],o.format===1023?x?E&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,p,m,g.data):n.texImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,p,m,g.data):p===null?v2(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`):x?E&&n.compressedTexSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,p,g.data):n.compressedTexImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,g.data)}}else if(o.isDataArrayTexture){if(x){if(T&&n.texStorage3D(e.TEXTURE_2D_ARRAY,D,h,r.width,r.height,r.depth),E){if(o.layerUpdates.size>0){let t=lT(r.width,r.height,o.format,o.type);for(let i of o.layerUpdates){let a=r.data.subarray(i*t/r.data.BYTES_PER_ELEMENT,(i+1)*t/r.data.BYTES_PER_ELEMENT);n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,i,r.width,r.height,1,p,m,a)}o.clearLayerUpdates()}else n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,0,r.width,r.height,r.depth,p,m,r.data)}}else n.texImage3D(e.TEXTURE_2D_ARRAY,0,h,r.width,r.height,r.depth,0,p,m,r.data)}else if(o.isData3DTexture)x?(T&&n.texStorage3D(e.TEXTURE_3D,D,h,r.width,r.height,r.depth),E&&n.texSubImage3D(e.TEXTURE_3D,0,0,0,0,r.width,r.height,r.depth,p,m,r.data)):n.texImage3D(e.TEXTURE_3D,0,h,r.width,r.height,r.depth,0,p,m,r.data);else if(o.isFramebufferTexture){if(T){if(x)n.texStorage2D(e.TEXTURE_2D,D,h,r.width,r.height);else{let t=r.width,i=r.height;for(let r=0;r<D;r++)n.texImage2D(e.TEXTURE_2D,r,h,t,i,0,p,m,null),t>>=1,i>>=1}}}else if(o.isHTMLTexture){if(typeof e.texElementSubImage2D==`function`){let i=e.canvas,a;if(i.getAttribute(`content`)!==`drawable`&&i.setAttribute(`content`,`drawable`),r.hasAttribute(`drawable`)||r.setAttribute(`drawable`,``),r.parentNode!==i){i.appendChild(r),d.add(o),i.onpaint=e=>{let t=e.changedElements;for(let e of d)t.includes(e.image)&&(e.needsUpdate=!0)},i.requestPaint();return}try{a=i.getElementImageDefaultSize(r)}catch(e){if(e.name!==`InvalidStateError`)throw e;i.requestPaint();return}let s=Math.ceil(a.width),c=Math.ceil(a.height);if(s===0||c===0)return;(T||t.__width!==s||t.__height!==c)&&(n.texImage2D(e.TEXTURE_2D,0,e.RGBA8,s,c,0,e.RGBA,e.UNSIGNED_BYTE,null),t.__width=s,t.__height=c),e.texElementSubImage2D(e.TEXTURE_2D,0,0,0,r,{width:s,height:c}),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}}else if(_.length>0){if(x&&T){let t=ye(_[0]);n.texStorage2D(e.TEXTURE_2D,D,h,t.width,t.height)}for(let t=0,r=_.length;t<r;t++)g=_[t],x?E&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,p,m,g):n.texImage2D(e.TEXTURE_2D,t,h,p,m,g);o.generateMipmaps=!1}else if(x){if(T){let t=ye(r);n.texStorage2D(e.TEXTURE_2D,D,h,t.width,t.height)}E&&n.texSubImage2D(e.TEXTURE_2D,0,0,0,p,m,r)}else n.texImage2D(e.TEXTURE_2D,0,h,p,m,r);y(o)&&o.mipmapsAutoUpdate===!0&&b(c),f.__version=u.version,o.onUpdate&&o.onUpdate(o)}t.__version=o.version}function fe(t,o,s){if(o.image.length!==6)return;let c=le(t,o),l=o.source;n.bindTexture(e.TEXTURE_CUBE_MAP,t.__webglTexture,e.TEXTURE0+s);let u=r.get(l);if(l.version!==u.__version||c===!0){n.activeTexture(e.TEXTURE0+s);let t=_4.getPrimaries(_4.workingColorSpace),r=o.colorSpace===``?null:_4.getPrimaries(o.colorSpace),d=o.colorSpace===``||t===r?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,o.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,o.premultiplyAlpha),n.pixelStorei(e.UNPACK_ALIGNMENT,o.unpackAlignment),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,d);let f=o.isCompressedTexture||o.image[0].isCompressedTexture,p=o.image[0]&&o.image[0].isDataTexture,m=[];for(let e=0;e<6;e++)!f&&!p?m[e]=v(o.image[e],!0,i.maxCubemapSize):m[e]=p?o.image[e].image:o.image[e],m[e]=ve(o,m[e]);let h=m[0],g=a.convert(o.format,o.colorSpace),_=a.convert(o.type),x=S(o.internalFormat,g,_,o.normalized,o.colorSpace),T=o.isVideoTexture!==!0,E=u.__version===void 0||c===!0,D=l.dataReady,O=w(o,h),k;if(ce(e.TEXTURE_CUBE_MAP,o),o.isDepthTexture){if(x=C(o.format===cv,o.type),E){if(T)n.texStorage2D(e.TEXTURE_CUBE_MAP,1,x,h.width,h.height);else for(let t=0;t<6;t++)n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,x,h.width,h.height,0,g,_,null)}}else if(f){T&&E&&n.texStorage2D(e.TEXTURE_CUBE_MAP,O,x,h.width,h.height);for(let t=0;t<6;t++){k=m[t].mipmaps;for(let r=0;r<k.length;r++){let i=k[r];o.format===1023?T?D&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,0,0,i.width,i.height,g,_,i.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,x,i.width,i.height,0,g,_,i.data):g===null?v2(`WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()`):T?D&&n.compressedTexSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,0,0,i.width,i.height,g,i.data):n.compressedTexImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,x,i.width,i.height,0,i.data)}}}else{if(k=o.mipmaps,T&&E){k.length>0&&O++;let t=ye(m[0]);n.texStorage2D(e.TEXTURE_CUBE_MAP,O,x,t.width,t.height)}for(let t=0;t<6;t++)if(p){T?D&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,0,0,m[t].width,m[t].height,g,_,m[t].data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,x,m[t].width,m[t].height,0,g,_,m[t].data);for(let r=0;r<k.length;r++){let i=k[r].image[t].image;T?D&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,0,0,i.width,i.height,g,_,i.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,x,i.width,i.height,0,g,_,i.data)}}else{T?D&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,0,0,g,_,m[t]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,x,g,_,m[t]);for(let r=0;r<k.length;r++){let i=k[r];T?D&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,0,0,g,_,i.image[t]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,x,g,_,i.image[t])}}}y(o)&&o.mipmapsAutoUpdate===!0&&b(e.TEXTURE_CUBE_MAP),u.__version=l.version,o.onUpdate&&o.onUpdate(o)}t.__version=o.version}function pe(t,i,o,c,l,u){let d=a.convert(o.format,o.colorSpace),f=a.convert(o.type),p=S(o.internalFormat,d,f,o.normalized,o.colorSpace),m=r.get(i),h=r.get(o);if(h.__renderTarget=i,!m.__hasExternalTextures){let t=Math.max(1,i.width>>u),r=Math.max(1,i.height>>u);l===e.TEXTURE_3D||l===e.TEXTURE_2D_ARRAY?n.texImage3D(l,u,p,t,r,i.depth,0,d,f,null):n.texImage2D(l,u,p,t,r,0,d,f,null)}n.bindFramebuffer(e.FRAMEBUFFER,t),_e(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,c,l,h.__webglTexture,0,F(i)):(l===e.TEXTURE_2D||l>=e.TEXTURE_CUBE_MAP_POSITIVE_X&&l<=e.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&e.framebufferTexture2D(e.FRAMEBUFFER,c,l,h.__webglTexture,u),n.bindFramebuffer(e.FRAMEBUFFER,null)}function me(t,n,r){if(e.bindRenderbuffer(e.RENDERBUFFER,t),n.depthBuffer){let i=n.depthTexture,a=i&&i.isDepthTexture?i.type:null,o=C(n.stencilBuffer,a),c=n.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;_e(n)?s.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,F(n),o,n.width,n.height):r?e.renderbufferStorageMultisample(e.RENDERBUFFER,F(n),o,n.width,n.height):e.renderbufferStorage(e.RENDERBUFFER,o,n.width,n.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,c,e.RENDERBUFFER,t)}else{let t=n.textures;for(let i=0;i<t.length;i++){let o=t[i],c=a.convert(o.format,o.colorSpace),l=a.convert(o.type),u=S(o.internalFormat,c,l,o.normalized,o.colorSpace);_e(n)?s.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,F(n),u,n.width,n.height):r?e.renderbufferStorageMultisample(e.RENDERBUFFER,F(n),u,n.width,n.height):e.renderbufferStorage(e.RENDERBUFFER,u,n.width,n.height)}}e.bindRenderbuffer(e.RENDERBUFFER,null)}function he(t,i,a){let o=i.isWebGLCubeRenderTarget===!0;if(n.bindFramebuffer(e.FRAMEBUFFER,t),!(i.depthTexture&&i.depthTexture.isDepthTexture))throw Error(`THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.`);let c=r.get(i.depthTexture);c.__renderTarget=i;let l=o?i.depthTexture.image[0]:i.depthTexture.image;c.__webglTexture&&l.width===i.width&&l.height===i.height||(l.width=i.width,l.height=i.height,i.depthTexture.needsUpdate=!0),o?ie(i.depthTexture,0):re(i.depthTexture,0);let u=c.__webglTexture,d=F(i),f=o?e.TEXTURE_CUBE_MAP_POSITIVE_X+a:e.TEXTURE_2D,p=i.depthTexture.format===1027?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;if(i.depthTexture.format===1026)_e(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,p,f,u,0,d):e.framebufferTexture2D(e.FRAMEBUFFER,p,f,u,0);else if(i.depthTexture.format===1027)_e(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,p,f,u,0,d):e.framebufferTexture2D(e.FRAMEBUFFER,p,f,u,0);else throw Error(`THREE.WebGLTextures: Unknown depthTexture format.`)}function ge(t){let i=r.get(t),a=t.isWebGLCubeRenderTarget===!0;if(i.__boundDepthTexture!==t.depthTexture){let e=t.depthTexture;if(i.__depthDisposeCallback&&i.__depthDisposeCallback(),e){let t=()=>{delete i.__boundDepthTexture,delete i.__depthDisposeCallback,e.removeEventListener(`dispose`,t)};e.addEventListener(`dispose`,t),i.__depthDisposeCallback=t}i.__boundDepthTexture=e}if(t.depthTexture&&!i.__autoAllocateDepthBuffer){if(a)for(let e=0;e<6;e++)he(i.__webglFramebuffer[e],t,e);else t.texture.mipmaps.length>0?he(i.__webglFramebuffer[0],t,0):he(i.__webglFramebuffer,t,0)}else if(a){i.__webglDepthbuffer=[];for(let r=0;r<6;r++)if(n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer[r]),i.__webglDepthbuffer[r]===void 0)i.__webglDepthbuffer[r]=e.createRenderbuffer(),me(i.__webglDepthbuffer[r],t,!1);else{let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,a=i.__webglDepthbuffer[r];e.bindRenderbuffer(e.RENDERBUFFER,a),e.framebufferRenderbuffer(e.FRAMEBUFFER,n,e.RENDERBUFFER,a)}}else if(t.texture.mipmaps.length>0?n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer[0]):n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer),i.__webglDepthbuffer===void 0)i.__webglDepthbuffer=e.createRenderbuffer(),me(i.__webglDepthbuffer,t,!1);else{let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,r=i.__webglDepthbuffer;e.bindRenderbuffer(e.RENDERBUFFER,r),e.framebufferRenderbuffer(e.FRAMEBUFFER,n,e.RENDERBUFFER,r)}n.bindFramebuffer(e.FRAMEBUFFER,null)}let P=[];function F(e){return Math.min(i.maxSamples,e.samples)}function _e(e){let n=r.get(e);return e.samples>0&&t.has(`WEBGL_multisampled_render_to_texture`)===!0&&n.__useRenderToTexture!==!1}function ve(e,t){let n=e.colorSpace,r=e.format,i=e.type;return e.isCompressedTexture===!0||e.isVideoTexture===!0||n!==`srgb-linear`&&n!==``&&(_4.getTransfer(n)===`srgb`?(r!==1023||i!==1009)&&v2(`WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.`):y2(`WebGLTextures: Unsupported texture color space:`,n)),t}function ye(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement?(l.width=e.naturalWidth||e.width,l.height=e.naturalHeight||e.height):typeof VideoFrame<`u`&&e instanceof VideoFrame?(l.width=e.displayWidth,l.height=e.displayHeight):(l.width=e.width,l.height=e.height),l}this.allocateTextureUnit=function(){let e=te;return e>=i.maxTextures&&v2(`WebGLTextures: Trying to use `+(e+1)+` texture units while this GPU supports only `+i.maxTextures),te+=1,e},this.resetTextureUnits=function(){te=0},this.getTextureUnits=function(){return te},this.setTextureUnits=function(e){te=e},this.setTexture2D=re,this.setTexture2DArray=function(t,i){let a=r.get(t);t.isRenderTargetTexture===!1&&t.version>0&&a.__version!==t.version?de(a,t,i):(t.isExternalTexture&&(a.__webglTexture=t.sourceTexture?t.sourceTexture:null),n.bindTexture(e.TEXTURE_2D_ARRAY,a.__webglTexture,e.TEXTURE0+i))},this.setTexture3D=function(t,i){let a=r.get(t);t.isRenderTargetTexture===!1&&t.version>0&&a.__version!==t.version?de(a,t,i):n.bindTexture(e.TEXTURE_3D,a.__webglTexture,e.TEXTURE0+i)},this.setTextureCube=ie,this.rebindTextures=function(t,n,i){let a=r.get(t);n!==void 0&&pe(a.__webglFramebuffer,t,t.texture,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,0),i!==void 0&&ge(t)},this.setupRenderTarget=function(t){let i=t.texture,s=r.get(t),c=r.get(i);t.addEventListener(`dispose`,O),T(t);let l=t.textures,u=t.isWebGLCubeRenderTarget===!0,d=l.length>1;if(d||(c.__webglTexture===void 0&&(c.__webglTexture=e.createTexture()),c.__version=i.version,o.memory.textures++),u){s.__webglFramebuffer=[];for(let t=0;t<6;t++)if(i.mipmaps.length>0){s.__webglFramebuffer[t]=[];for(let n=0;n<i.mipmaps.length;n++)s.__webglFramebuffer[t][n]=e.createFramebuffer()}else s.__webglFramebuffer[t]=e.createFramebuffer()}else{if(i.mipmaps.length>0){s.__webglFramebuffer=[];for(let t=0;t<i.mipmaps.length;t++)s.__webglFramebuffer[t]=e.createFramebuffer()}else s.__webglFramebuffer=e.createFramebuffer();if(d)for(let t=0,n=l.length;t<n;t++){let n=r.get(l[t]);n.__webglTexture===void 0&&(n.__webglTexture=e.createTexture(),o.memory.textures++)}if(t.samples>0&&_e(t)===!1){s.__webglMultisampledFramebuffer=e.createFramebuffer(),s.__webglColorRenderbuffer=[],n.bindFramebuffer(e.FRAMEBUFFER,s.__webglMultisampledFramebuffer);for(let n=0;n<l.length;n++){let r=l[n];s.__webglColorRenderbuffer[n]=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,s.__webglColorRenderbuffer[n]);let i=a.convert(r.format,r.colorSpace),o=a.convert(r.type),c=S(r.internalFormat,i,o,r.normalized,r.colorSpace,t.isXRRenderTarget===!0),u=F(t);e.renderbufferStorageMultisample(e.RENDERBUFFER,u,c,t.width,t.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+n,e.RENDERBUFFER,s.__webglColorRenderbuffer[n])}e.bindRenderbuffer(e.RENDERBUFFER,null),t.depthBuffer&&(s.__webglDepthRenderbuffer=e.createRenderbuffer(),me(s.__webglDepthRenderbuffer,t,!0)),n.bindFramebuffer(e.FRAMEBUFFER,null)}}if(u){n.bindTexture(e.TEXTURE_CUBE_MAP,c.__webglTexture),ce(e.TEXTURE_CUBE_MAP,i);for(let n=0;n<6;n++)if(i.mipmaps.length>0)for(let r=0;r<i.mipmaps.length;r++)pe(s.__webglFramebuffer[n][r],t,i,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+n,r);else pe(s.__webglFramebuffer[n],t,i,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+n,0);y(i)?b(e.TEXTURE_CUBE_MAP):i.mipmaps.length>0&&e.texParameteri(e.TEXTURE_CUBE_MAP,e.TEXTURE_MAX_LEVEL,i.mipmaps.length-1),n.unbindTexture()}else if(d){for(let i=0,a=l.length;i<a;i++){let a=l[i],o=r.get(a),c=e.TEXTURE_2D;(t.isWebGL3DRenderTarget||t.isWebGLArrayRenderTarget)&&(c=t.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(c,o.__webglTexture),ce(c,a),pe(s.__webglFramebuffer,t,a,e.COLOR_ATTACHMENT0+i,c,0),y(a)&&b(c)}n.unbindTexture()}else{let r=e.TEXTURE_2D;if((t.isWebGL3DRenderTarget||t.isWebGLArrayRenderTarget)&&(r=t.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(r,c.__webglTexture),ce(r,i),i.mipmaps.length>0)for(let n=0;n<i.mipmaps.length;n++)pe(s.__webglFramebuffer[n],t,i,e.COLOR_ATTACHMENT0,r,n);else pe(s.__webglFramebuffer,t,i,e.COLOR_ATTACHMENT0,r,0);y(i)?b(r):i.mipmaps.length>0&&e.texParameteri(r,e.TEXTURE_MAX_LEVEL,i.mipmaps.length-1),n.unbindTexture()}t.depthBuffer&&ge(t)},this.updateRenderTargetMipmap=function(e){let t=e.textures;for(let i=0,a=t.length;i<a;i++){let a=t[i];if(y(a)&&a.mipmapsAutoUpdate===!0){let t=x(e),i=r.get(a).__webglTexture;n.bindTexture(t,i),b(t),n.unbindTexture()}}},this.updateMultisampleRenderTarget=function(t){if(t.samples>0){if(_e(t)===!1){let i=t.textures,a=t.width,o=t.height,s=e.COLOR_BUFFER_BIT,l=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,u=r.get(t),d=i.length>1;if(d)for(let t=0;t<i.length;t++)n.bindFramebuffer(e.FRAMEBUFFER,u.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.RENDERBUFFER,null),n.bindFramebuffer(e.FRAMEBUFFER,u.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.TEXTURE_2D,null,0);n.bindFramebuffer(e.READ_FRAMEBUFFER,u.__webglMultisampledFramebuffer),t.texture.mipmaps.length>0?n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglFramebuffer[0]):n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglFramebuffer);for(let n=0;n<i.length;n++){if(t.resolveDepthBuffer&&(t.depthBuffer&&(s|=e.DEPTH_BUFFER_BIT),t.stencilBuffer&&t.resolveStencilBuffer&&(s|=e.STENCIL_BUFFER_BIT)),d){e.framebufferRenderbuffer(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,u.__webglColorRenderbuffer[n]);let t=r.get(i[n]).__webglTexture;e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0)}e.blitFramebuffer(0,0,a,o,0,0,a,o,s,e.NEAREST),c===!0&&(P.length=0,P.push(e.COLOR_ATTACHMENT0+n),t.depthBuffer&&t.storeMultisampledDepthBuffer===!1&&P.push(l),e.invalidateFramebuffer(e.READ_FRAMEBUFFER,P))}if(n.bindFramebuffer(e.READ_FRAMEBUFFER,null),n.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),d)for(let t=0;t<i.length;t++){n.bindFramebuffer(e.FRAMEBUFFER,u.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.RENDERBUFFER,u.__webglColorRenderbuffer[t]);let a=r.get(i[t]).__webglTexture;n.bindFramebuffer(e.FRAMEBUFFER,u.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.TEXTURE_2D,a,0)}n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglMultisampledFramebuffer)}else if(t.depthBuffer&&t.storeMultisampledDepthBuffer===!1&&c){let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,[n])}}},this.setupDepthRenderbuffer=ge,this.setupFrameBufferTexture=pe,this.useMultisampledRTT=_e,this.dispose=function(){for(let e of m){let t=e.deref();t!==void 0&&(t.isRenderTarget===!0?A(t):k(t))}m.clear(),d.clear()}}function sj(e,t){return{convert:function(n,r=``){let i,a=_4.getTransfer(r);if(n===1009)return e.UNSIGNED_BYTE;if(n===1017)return e.UNSIGNED_SHORT_4_4_4_4;if(n===1018)return e.UNSIGNED_SHORT_5_5_5_1;if(n===35902)return e.UNSIGNED_INT_5_9_9_9_REV;if(n===35899)return e.UNSIGNED_INT_10F_11F_11F_REV;if(n===1010)return e.BYTE;if(n===1011)return e.SHORT;if(n===1012)return e.UNSIGNED_SHORT;if(n===1013)return e.INT;if(n===1014)return e.UNSIGNED_INT;if(n===1015)return e.FLOAT;if(n===1016)return e.HALF_FLOAT;if(n===1021)return e.ALPHA;if(n===1022)return e.RGB;if(n===1023)return e.RGBA;if(n===1026)return e.DEPTH_COMPONENT;if(n===1027)return e.DEPTH_STENCIL;if(n===1028)return e.RED;if(n===1029)return e.RED_INTEGER;if(n===1030)return e.RG;if(n===1031)return e.RG_INTEGER;if(n===1033)return e.RGBA_INTEGER;if(n===33776||n===33777||n===33778||n===33779){if(a===`srgb`){if((i=t.get(`WEBGL_compressed_texture_s3tc_srgb`))!==null){if(n===33776)return i.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null}else if((i=t.get(`WEBGL_compressed_texture_s3tc`))!==null){if(n===33776)return i.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null}if(n===35840||n===35841||n===35842||n===35843){if((i=t.get(`WEBGL_compressed_texture_pvrtc`))!==null){if(n===35840)return i.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===35841)return i.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===35842)return i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===35843)return i.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null}if(n===36196||n===37492||n===37496||n===37488||n===37489||n===37490||n===37491){if((i=t.get(`WEBGL_compressed_texture_etc`))!==null){if(n===36196||n===37492)return a===`srgb`?i.COMPRESSED_SRGB8_ETC2:i.COMPRESSED_RGB8_ETC2;if(n===37496)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:i.COMPRESSED_RGBA8_ETC2_EAC;if(n===37488)return i.COMPRESSED_R11_EAC;if(n===37489)return i.COMPRESSED_SIGNED_R11_EAC;if(n===37490)return i.COMPRESSED_RG11_EAC;if(n===37491)return i.COMPRESSED_SIGNED_RG11_EAC}else return null}if(n===37808||n===37809||n===37810||n===37811||n===37812||n===37813||n===37814||n===37815||n===37816||n===37817||n===37818||n===37819||n===37820||n===37821){if((i=t.get(`WEBGL_compressed_texture_astc`))!==null){if(n===37808)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:i.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===37809)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:i.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===37810)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:i.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===37811)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:i.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===37812)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:i.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===37813)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:i.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===37814)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:i.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===37815)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:i.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===37816)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:i.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===37817)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:i.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===37818)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:i.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===37819)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:i.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===37820)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:i.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===37821)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:i.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null}if(n===36492||n===36494||n===36495){if((i=t.get(`EXT_texture_compression_bptc`))!==null){if(n===36492)return a===`srgb`?i.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:i.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===36494)return i.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===36495)return i.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null}if(n===36283||n===36284||n===36285||n===36286){if((i=t.get(`EXT_texture_compression_rgtc`))!==null){if(n===36283)return i.COMPRESSED_RED_RGTC1_EXT;if(n===36284)return i.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===36285)return i.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===36286)return i.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null}return n===1020?e.UNSIGNED_INT_24_8:e[n]===void 0?null:e[n]}}}var cj=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,lj=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,uj=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new x5(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new _S({vertexShader:cj,fragmentShader:lj,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Sx(new rS(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},dj=class extends C2{constructor(e,t){super();let n=this,r=null,i=1,a=null,o=`local-floor`,s=1,c=null,l=null,u=null,d=null,f=null,p=null,m=typeof XRWebGLBinding<`u`,h=new uj,g={},_=t.getContextAttributes(),v=null,y=null,b=[],x=[],S=new Z,C=null,w=null,T=new tw;T.viewport=new t3;let E=new tw;E.viewport=new t3;let D=[T,E],O=new uw,k=null,A=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(e){let t=b[e];return t===void 0&&(t=new d6,b[e]=t),t.getTargetRaySpace()},this.getControllerGrip=function(e){let t=b[e];return t===void 0&&(t=new d6,b[e]=t),t.getGripSpace()},this.getHand=function(e){let t=b[e];return t===void 0&&(t=new d6,b[e]=t),t.getHandSpace()};function j(e){let t=x.indexOf(e.inputSource);if(t===-1)return;let n=b[t];n!==void 0&&(n.update(e.inputSource,e.frame,c||a),n.dispatchEvent({type:e.type,data:e.inputSource}))}function ee(){r.removeEventListener(`select`,j),r.removeEventListener(`selectstart`,j),r.removeEventListener(`selectend`,j),r.removeEventListener(`squeeze`,j),r.removeEventListener(`squeezestart`,j),r.removeEventListener(`squeezeend`,j),r.removeEventListener(`end`,ee),r.removeEventListener(`inputsourceschange`,M);for(let e=0;e<b.length;e++){let t=x[e];t!==null&&(x[e]=null,b[e].disconnect(t))}k=null,A=null,h.reset();for(let e in g)delete g[e];if(e.setRenderTarget(v),f=null,d=null,u=null,r=null,y=null,ie.stop(),n.isPresenting=!1,e.setPixelRatio(C),e.setSize(S.width,S.height,!1),w!==null){let e=w.camera;e.fov=w.fov,e.zoom=w.zoom,e.updateProjectionMatrix(),w=null}n.dispatchEvent({type:`sessionend`})}this.setFramebufferScaleFactor=function(e){i=e,n.isPresenting===!0&&v2(`WebXRManager: Cannot change framebuffer scale while presenting.`)},this.setReferenceSpaceType=function(e){o=e,n.isPresenting===!0&&v2(`WebXRManager: Cannot change reference space type while presenting.`)},this.getReferenceSpace=function(){return c||a},this.setReferenceSpace=function(e){c=e},this.getBaseLayer=function(){return d===null?f:d},this.getBinding=function(){return u===null&&m&&(u=new XRWebGLBinding(r,t)),u},this.getFrame=function(){return p},this.getSession=function(){return r},this.setSession=async function(l){if((r=l)!==null){if(v=e.getRenderTarget(),r.addEventListener(`select`,j),r.addEventListener(`selectstart`,j),r.addEventListener(`selectend`,j),r.addEventListener(`squeeze`,j),r.addEventListener(`squeezestart`,j),r.addEventListener(`squeezeend`,j),r.addEventListener(`end`,ee),r.addEventListener(`inputsourceschange`,M),_.xrCompatible!==!0&&await t.makeXRCompatible(),C=e.getPixelRatio(),e.getSize(S),m&&`createProjectionLayer`in XRWebGLBinding.prototype){let n=null,a=null,o=null;_.depth&&(o=_.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,n=_.stencil?cv:sv,a=_.stencil?tv:C0);let s={colorFormat:t.RGBA8,depthFormat:o,scaleFactor:i};u=this.getBinding(),d=u.createProjectionLayer(s),r.updateRenderState({layers:[d]}),e.setPixelRatio(1),e.setSize(d.textureWidth,d.textureHeight,!1),y=new r3(d.textureWidth,d.textureHeight,{format:ov,type:v0,depthTexture:new y5(d.textureWidth,d.textureHeight,a,void 0,void 0,void 0,void 0,void 0,void 0,n),stencilBuffer:_.stencil,colorSpace:e.outputColorSpace,samples:_.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1,storeMultisampledDepthBuffer:d.ignoreDepthValues===!1,storeMultisampledStencilBuffer:d.ignoreDepthValues===!1})}else{let n={antialias:_.antialias,alpha:!0,depth:_.depth,stencil:_.stencil,framebufferScaleFactor:i};f=new XRWebGLLayer(r,t,n),r.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),y=new r3(f.framebufferWidth,f.framebufferHeight,{format:ov,type:v0,colorSpace:e.outputColorSpace,stencilBuffer:_.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}y.isXRRenderTarget=!0,this.setFoveation(s),c=null,a=await r.requestReferenceSpace(o),ie.setContext(r),ie.start(),n.isPresenting=!0,n.dispatchEvent({type:`sessionstart`})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return h.getDepthTexture()};function M(e){for(let t=0;t<e.removed.length;t++){let n=e.removed[t],r=x.indexOf(n);r>=0&&(x[r]=null,b[r].disconnect(n))}for(let t=0;t<e.added.length;t++){let n=e.added[t],r=x.indexOf(n);if(r===-1){for(let e=0;e<b.length;e++)if(e>=x.length){x.push(n),r=e;break}else if(x[e]===null){x[e]=n,r=e;break}if(r===-1)break}let i=b[r];i&&i.connect(n)}}function te(e,t){t===null?e.matrixWorld.copy(e.matrix):e.matrixWorld.multiplyMatrices(t.matrixWorld,e.matrix),e.matrixWorldInverse.copy(e.matrixWorld).invert()}this.updateCamera=function(e){if(r===null)return;let t=e.near,n=e.far;h.texture!==null&&(h.depthNear>0&&(t=h.depthNear),h.depthFar>0&&(n=h.depthFar)),O.near=E.near=T.near=t,O.far=E.far=T.far=n,(k!==O.near||A!==O.far)&&(r.updateRenderState({depthNear:O.near,depthFar:O.far}),k=O.near,A=O.far),O.layers.mask=e.layers.mask|6,T.layers.mask=O.layers.mask&-5,E.layers.mask=O.layers.mask&-3;let i=e.parent,a=O.cameras;te(O,i);for(let e=0;e<a.length;e++)te(a[e],i);O.projectionMatrix.copy(T.projectionMatrix),O.projectionMatrixInverse.copy(T.projectionMatrixInverse),w===null&&e.isPerspectiveCamera&&(w={camera:e,fov:e.fov,zoom:e.zoom}),ne(e,O,i)};function ne(e,t,n){n===null?e.matrix.copy(t.matrixWorld):(e.matrix.copy(n.matrixWorld),e.matrix.invert(),e.matrix.multiply(t.matrixWorld)),e.matrix.decompose(e.position,e.quaternion,e.scale),e.updateMatrixWorld(!0),e.projectionMatrix.copy(t.projectionMatrix),e.projectionMatrixInverse.copy(t.projectionMatrixInverse),e.isPerspectiveCamera&&(e.fov=e4*2*Math.atan(1/e.projectionMatrix.elements[5]),e.zoom=1)}this.getCamera=function(){return O},this.getFoveation=function(){if(d!==null||f!==null)return s},this.setFoveation=function(e){s=e,d!==null&&(d.fixedFoveation=e),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=e)},this.hasDepthSensing=function(){return h.texture!==null},this.getDepthSensingMesh=function(){return h.getMesh(O)},this.getCameraTexture=function(e){return g[e]};let re=null,ie=new dT;ie.setAnimationLoop(function(t,i){if(l=i.getViewerPose(c||a),p=i,l!==null){let t=l.views;f!==null&&(e.setRenderTargetFramebuffer(y,f.framebuffer),e.setRenderTarget(y));let i=!1;t.length!==O.cameras.length&&(O.cameras.length=0,i=!0);for(let n=0;n<t.length;n++){let r=t[n],a=null;if(f!==null)a=f.getViewport(r);else{let t=u.getViewSubImage(d,r);a=t.viewport,n===0&&(e.setRenderTargetTextures(y,t.colorTexture,t.depthStencilTexture),e.setRenderTarget(y))}let o=D[n];o===void 0&&(o=new tw,o.layers.enable(n),o.viewport=new t3,D[n]=o),o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.projectionMatrix.fromArray(r.projectionMatrix),o.projectionMatrixInverse.copy(o.projectionMatrix).invert(),o.viewport.set(a.x,a.y,a.width,a.height),n===0&&(O.matrix.copy(o.matrix),O.matrix.decompose(O.position,O.quaternion,O.scale)),i===!0&&O.cameras.push(o)}let a=r.enabledFeatures;if(a&&a.includes(`depth-sensing`)&&r.depthUsage==`gpu-optimized`&&m){u=n.getBinding();let e=u.getDepthInformation(t[0]);e&&e.isValid&&e.texture&&h.init(e,r.renderState)}if(a&&a.includes(`camera-access`)&&m){e.state.unbindTexture(),u=n.getBinding();for(let e=0;e<t.length;e++){let n=t[e].camera;if(n){let e=g[n];e||(e=new x5,g[n]=e);let t=u.getCameraImage(n);e.sourceTexture=t}}}}for(let e=0;e<b.length;e++){let t=x[e],n=b[e];t!==null&&n!==void 0&&n.update(t,i,c||a)}re&&re(t,i),i.detectedPlanes&&n.dispatchEvent({type:`planesdetected`,data:i}),p=null}),this.setAnimationLoop=function(e){re=e},this.dispose=function(){}}},fj=new o3,pj=new p4;pj.set(-1,0,0,0,1,0,0,0,1);function mj(e,t){function n(e,t){e.matrixAutoUpdate===!0&&e.updateMatrix(),t.value.copy(e.matrix)}function r(e,r){e.opacity.value=r.opacity,r.color&&e.diffuse.value.copy(r.color),r.emissive&&e.emissive.value.copy(r.emissive).multiplyScalar(r.emissiveIntensity),r.map&&(e.map.value=r.map,n(r.map,e.mapTransform)),r.alphaMap&&(e.alphaMap.value=r.alphaMap,n(r.alphaMap,e.alphaMapTransform)),r.bumpMap&&(e.bumpMap.value=r.bumpMap,n(r.bumpMap,e.bumpMapTransform),e.bumpScale.value=r.bumpScale,r.side===1&&(e.bumpScale.value*=-1)),r.normalMap&&(e.normalMap.value=r.normalMap,n(r.normalMap,e.normalMapTransform),e.normalScale.value.copy(r.normalScale),r.side===1&&e.normalScale.value.negate()),r.displacementMap&&(e.displacementMap.value=r.displacementMap,n(r.displacementMap,e.displacementMapTransform),e.displacementScale.value=r.displacementScale,e.displacementBias.value=r.displacementBias),r.emissiveMap&&(e.emissiveMap.value=r.emissiveMap,n(r.emissiveMap,e.emissiveMapTransform)),r.specularMap&&(e.specularMap.value=r.specularMap,n(r.specularMap,e.specularMapTransform)),r.alphaTest>0&&(e.alphaTest.value=r.alphaTest);let i=t.get(r),a=i.envMap,o=i.envMapRotation;a&&(e.envMap.value=a,e.envMapRotation.value.setFromMatrix4(fj.makeRotationFromEuler(o)).transpose(),a.isCubeTexture&&a.isRenderTargetTexture===!1&&e.envMapRotation.value.premultiply(pj),e.reflectivity.value=r.reflectivity,e.ior.value=r.ior,e.refractionRatio.value=r.refractionRatio),r.lightMap&&(e.lightMap.value=r.lightMap,e.lightMapIntensity.value=r.lightMapIntensity,n(r.lightMap,e.lightMapTransform)),r.aoMap&&(e.aoMap.value=r.aoMap,e.aoMapIntensity.value=r.aoMapIntensity,n(r.aoMap,e.aoMapTransform))}function i(e,t,r,i){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.size.value=t.size*r,e.scale.value=i*.5,t.map&&(e.map.value=t.map,n(t.map,e.uvTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function a(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.rotation.value=t.rotation,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function o(e,t){e.metalness.value=t.metalness,t.metalnessMap&&(e.metalnessMap.value=t.metalnessMap,n(t.metalnessMap,e.metalnessMapTransform)),e.roughness.value=t.roughness,t.roughnessMap&&(e.roughnessMap.value=t.roughnessMap,n(t.roughnessMap,e.roughnessMapTransform)),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)}function s(e,t,r){e.ior.value=t.ior,t.diffuseRoughness>0&&(e.diffuseRoughness.value=t.diffuseRoughness,t.diffuseRoughnessMap&&(e.diffuseRoughnessMap.value=t.diffuseRoughnessMap,n(t.diffuseRoughnessMap,e.diffuseRoughnessMapTransform))),t.sheen>0&&(e.sheenColor.value.copy(t.sheenColor).multiplyScalar(t.sheen),e.sheenRoughness.value=t.sheenRoughness,t.sheenColorMap&&(e.sheenColorMap.value=t.sheenColorMap,n(t.sheenColorMap,e.sheenColorMapTransform)),t.sheenRoughnessMap&&(e.sheenRoughnessMap.value=t.sheenRoughnessMap,n(t.sheenRoughnessMap,e.sheenRoughnessMapTransform))),t.clearcoat>0&&(e.clearcoat.value=t.clearcoat,e.clearcoatRoughness.value=t.clearcoatRoughness,t.clearcoatMap&&(e.clearcoatMap.value=t.clearcoatMap,n(t.clearcoatMap,e.clearcoatMapTransform)),t.clearcoatRoughnessMap&&(e.clearcoatRoughnessMap.value=t.clearcoatRoughnessMap,n(t.clearcoatRoughnessMap,e.clearcoatRoughnessMapTransform)),t.clearcoatNormalMap&&(e.clearcoatNormalMap.value=t.clearcoatNormalMap,n(t.clearcoatNormalMap,e.clearcoatNormalMapTransform),e.clearcoatNormalScale.value.copy(t.clearcoatNormalScale),t.side===1&&e.clearcoatNormalScale.value.negate())),t.dispersion>0&&(e.dispersion.value=t.dispersion),t.retroreflectivity>0&&(e.retroreflectivity.value=t.retroreflectivity),t.iridescence>0&&(e.iridescence.value=t.iridescence,e.iridescenceIOR.value=t.iridescenceIOR,e.iridescenceThicknessMinimum.value=t.iridescenceThicknessMinimum,e.iridescenceThicknessMaximum.value=t.iridescenceThicknessMaximum,t.iridescenceMap&&(e.iridescenceMap.value=t.iridescenceMap,n(t.iridescenceMap,e.iridescenceMapTransform)),t.iridescenceThicknessMap&&(e.iridescenceThicknessMap.value=t.iridescenceThicknessMap,n(t.iridescenceThicknessMap,e.iridescenceThicknessMapTransform))),t.transmission>0&&(e.transmission.value=t.transmission,e.transmissionSamplerMap.value=r.texture,e.transmissionSamplerSize.value.set(r.width,r.height),t.transmissionMap&&(e.transmissionMap.value=t.transmissionMap,n(t.transmissionMap,e.transmissionMapTransform)),e.thickness.value=t.thickness,t.thicknessMap&&(e.thicknessMap.value=t.thicknessMap,n(t.thicknessMap,e.thicknessMapTransform)),e.attenuationDistance.value=t.attenuationDistance,e.attenuationColor.value.copy(t.attenuationColor)),t.anisotropy>0&&(e.anisotropyVector.value.set(t.anisotropy*Math.cos(t.anisotropyRotation),t.anisotropy*Math.sin(t.anisotropyRotation)),t.anisotropyMap&&(e.anisotropyMap.value=t.anisotropyMap,n(t.anisotropyMap,e.anisotropyMapTransform))),e.specularIntensity.value=t.specularIntensity,e.specularColor.value.copy(t.specularColor),t.specularColorMap&&(e.specularColorMap.value=t.specularColorMap,n(t.specularColorMap,e.specularColorMapTransform)),t.specularIntensityMap&&(e.specularIntensityMap.value=t.specularIntensityMap,n(t.specularIntensityMap,e.specularIntensityMapTransform))}return{refreshFogUniforms:function(t,n){n.color.getRGB(t.fogColor.value,pS(e)),n.isFog?(t.fogNear.value=n.near,t.fogFar.value=n.far):n.isFogExp2&&(t.fogDensity.value=n.density)},refreshMaterialUniforms:function(e,c,l,u,d){c.isNodeMaterial?c.uniformsNeedUpdate=!1:c.isMeshBasicMaterial?r(e,c):c.isMeshLambertMaterial?(r(e,c),c.envMap&&(e.envMapIntensity.value=c.envMapIntensity)):c.isMeshToonMaterial?(r(e,c),function(e,t){t.gradientMap&&(e.gradientMap.value=t.gradientMap)}(e,c)):c.isMeshPhongMaterial?(r(e,c),function(e,t){e.specular.value.copy(t.specular),e.shininess.value=Math.max(t.shininess,1e-4)}(e,c),c.envMap&&(e.envMapIntensity.value=c.envMapIntensity)):c.isMeshStandardMaterial?(r(e,c),o(e,c),c.isMeshPhysicalMaterial&&s(e,c,d)):c.isMeshMatcapMaterial?(r(e,c),function(e,t){t.matcap&&(e.matcap.value=t.matcap)}(e,c)):c.isMeshDepthMaterial?r(e,c):c.isMeshDistanceMaterial?(r(e,c),function(e,n){let r=t.get(n).light;e.referencePosition.value.setFromMatrixPosition(r.matrixWorld),e.nearDistance.value=r.shadow.camera.near,e.farDistance.value=r.shadow.camera.far}(e,c)):c.isMeshNormalMaterial?r(e,c):c.isLineBasicMaterial?(function(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform))}(e,c),c.isLineDashedMaterial&&function(e,t){e.dashSize.value=t.dashSize,e.totalSize.value=t.dashSize+t.gapSize,e.scale.value=t.scale}(e,c)):c.isPointsMaterial?i(e,c,l,u):c.isSpriteMaterial?a(e,c):c.isShadowMaterial?(e.color.value.copy(c.color),e.opacity.value=c.opacity):c.isShaderMaterial&&(c.uniformsNeedUpdate=!1)}}}function hj(e,t,n,r){let i={},a={};function o(t){let n=i[t.id],r=t.uniforms,a=t.__cache;e.bindBuffer(e.UNIFORM_BUFFER,n);for(let e=0,t=r.length;e<t;e++){let t=r[e];if(Array.isArray(t))for(let n=0,r=t.length;n<r;n++)s(t[n],e,n,a);else s(t,e,0,a)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function s(t,n,r,i){if(l(t,n,r,i)===!0){let n=t.__offset,r=t.value;if(Array.isArray(r)){let e=0;for(let n=0;n<r.length;n++){let i=r[n],a=f(i,!0);c(i,t.__data,e),e+=a.storage/Float32Array.BYTES_PER_ELEMENT}}else c(r,t.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,n,t.__data)}}function c(e,t,n){typeof e==`number`||typeof e==`boolean`?t[n]=e:e.isMatrix3?(t[n]=e.elements[0],t[n+1]=e.elements[1],t[n+2]=e.elements[2],t[n+3]=0,t[n+4]=e.elements[3],t[n+5]=e.elements[4],t[n+6]=e.elements[5],t[n+7]=0,t[n+8]=e.elements[6],t[n+9]=e.elements[7],t[n+10]=e.elements[8],t[n+11]=0):ArrayBuffer.isView(e)?t.set(e.subarray(0,t.length-n),n):e.toArray(t,n)}function l(e,t,n,r){let i=e.value,a=t+`_`+n;if(Array.isArray(i)){r[a]===void 0&&(r[a]=[]);let e=r[a],t=!1;for(let n=0;n<i.length;n++)u(i[n],e,n)===!0&&(t=!0);return t}return u(i,r,a)}function u(e,t,n){if(t[n]===void 0)return t[n]=typeof e==`number`||typeof e==`boolean`?e:ArrayBuffer.isView(e)?e.slice():e.clone(),!0;{let r=t[n];if(typeof e==`number`||typeof e==`boolean`){if(r!==e)return t[n]=e,!0}else if(ArrayBuffer.isView(e))return!0;else if(r.equals(e)===!1)return r.copy(e),!0}return!1}function d(e){let t=e.uniforms,n=0;for(let e=0,r=t.length;e<r;e++){let r=Array.isArray(t[e])?t[e]:[t[e]];for(let i=0,a=r.length;i<a;i++){let a=r[i],o=Array.isArray(a.value)?a.value:[a.value],s=Array.isArray(t[e])||Array.isArray(a.value),c=n;for(let e=0,t=o.length;e<t;e++){let t=f(o[e],s),r=n%16,i=r%t.boundary,a=r+i;n+=i,a!==0&&16-a<t.storage&&(n+=16-a),e===0&&(c=n),n+=t.storage}a.__data=new(a.type===`int`?Int32Array:a.type===`uint`?Uint32Array:Float32Array)((n-c)/Float32Array.BYTES_PER_ELEMENT),a.__offset=c}}let r=n%16;return r>0&&(n+=16-r),e.__size=n,e.__cache={},this}function f(e,t){let n={boundary:0,storage:0};return typeof e==`number`||typeof e==`boolean`?(n.boundary=4,n.storage=4):e.isVector2?(n.boundary=8,n.storage=8):e.isVector3||e.isColor?(n.boundary=16,n.storage=12):e.isVector4?(n.boundary=16,n.storage=16):e.isMatrix3?(n.boundary=16,n.storage=48):e.isMatrix4?(n.boundary=16,n.storage=64):e.isTexture?v2(`WebGLRenderer: Texture samplers can not be part of an uniforms group.`):ArrayBuffer.isView(e)?(n.boundary=16,n.storage=e.byteLength):v2(`WebGLRenderer: Unsupported uniform value type.`,e),t===!0&&(n.boundary=16,n.storage=Math.ceil(n.storage/16)*16),n}function p(t){let n=t.target;n.removeEventListener(`dispose`,p),e.deleteBuffer(i[n.id]),delete i[n.id],delete a[n.id]}return{bind:function(e,t){let n=t.program;r.uniformBlockBinding(e,n,i[e.id])},update:function(n,s){let c=i[n.id];c===void 0&&(d(n),c=function(t){let n=e.createBuffer(),r=t.__size,i=t.usage;return e.bindBuffer(e.UNIFORM_BUFFER,n),e.bufferData(e.UNIFORM_BUFFER,r,i),e.bindBuffer(e.UNIFORM_BUFFER,null),n}(n),i[n.id]=c,n.addEventListener(`dispose`,p));let l=s.program;r.updateUBOMapping(n,l);let u=t.render.frame;a[n.id]!==u&&(o(n),a[n.id]=u)},dispose:function(){for(let t in i)e.deleteBuffer(i[t]);i={},a={}}}}var gj=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),_j=null;function vj(){return _j===null&&(_j=new Tx(gj,16,16,dv,T0),_j.name=`DFG_LUT`,_j.minFilter=h0,_j.magFilter=h0,_j.wrapS=u0,_j.wrapT=u0,_j.generateMipmaps=!1,_j.needsUpdate=!0),_j}var yj=class{constructor(e={}){let{canvas:t=m2(),context:n=null,depth:r=!0,stencil:i=!1,alpha:a=!1,antialias:o=!1,premultipliedAlpha:s=!0,preserveDrawingBuffer:c=!1,powerPreference:l=`default`,failIfMajorPerformanceCaveat:u=!1,reversedDepthBuffer:d=!1,outputBufferType:f=v0}=e;this.isWebGLRenderer=!0;let p;if(n!==null){if(typeof WebGLRenderingContext<`u`&&n instanceof WebGLRenderingContext)throw Error(`THREE.WebGLRenderer: WebGL 1 is not supported since r163.`);p=n.getContextAttributes().alpha}else p=a;let m=f,h=new Set([pv,fv,uv]),g=new Set([v0,C0,x0,tv,E0,ev]),_=new Uint32Array(4),v=new Int32Array(4),y={textures:[],min:[],max:[],resolution:[],intensity:[]},b=null,x=null,S=[],C=[],w=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=0,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let T=this,E=!1,D=null,O=null,k=null,A=null;this._outputColorSpace=i2;let j=0,ee=0,M=null,te=-1,ne=null,re=new t3,ie=new t3,ae=null,oe=new g6(0),se=0,ce=t.width,le=t.height,ue=1,N=null,de=null,fe=new t3(0,0,ce,le),pe=new t3(0,0,ce,le),me=!1,he=new n5,ge=new i5,P=!1,F=!1,_e=new o3,ve=new Q,ye=new t3,be={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},xe=!1;function Se(){return M===null?ue:1}let I=n;function Ce(e,n){return t.getContext(e,n)}let we,Te,L,Ee,R,et,tt,nt,rt,it,at,ot,st,ct,lt,z,ut,dt,ft,pt,mt,ht,gt;try{let e={alpha:!0,depth:r,stencil:i,antialias:o,premultipliedAlpha:s,preserveDrawingBuffer:c,powerPreference:l,failIfMajorPerformanceCaveat:u};if(`setAttribute`in t&&t.setAttribute(`data-engine`,`three.js r188`),t.addEventListener(`webglcontextlost`,yt,!1),t.addEventListener(`webglcontextrestored`,bt,!1),t.addEventListener(`webglcontextcreationerror`,xt,!1),I===null){let t=`webgl2`;if((I=Ce(t,e))===null)throw Ce(t)?Error(`THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.`):Error(`THREE.WebGLRenderer: Error creating WebGL context.`)}_t()}catch(e){throw t.removeEventListener(`webglcontextlost`,yt,!1),t.removeEventListener(`webglcontextrestored`,bt,!1),t.removeEventListener(`webglcontextcreationerror`,xt,!1),y2(`WebGLRenderer: `+e.message),e}function _t(){we=new bE(I),we.init(),mt=new sj(I,we),Te=new aE(I,we,e,mt),L=new aj(I,we),Te.reversedDepthBuffer&&d&&L.buffers.depth.setReversed(!0),O=I.createFramebuffer(),k=I.createFramebuffer(),A=I.createFramebuffer(),Ee=new CE(I),R=new fA,et=new oj(I,we,L,R,Te,mt,Ee),tt=new yE(T),nt=new fT(I),ht=new rE(I,nt),rt=new xE(I,nt,Ee,ht),it=new TE(I,rt,nt,ht,Ee),dt=new wE(I,Te,et),lt=new oE(R),at=new dA(T,tt,we,Te,ht,lt),ot=new mj(T,R),st=new gA,ct=new CA(we),ut=new nE(T,tt,L,it,p,s),z=new ij(T,it,Te),gt=new hj(I,Ee,Te,L),ft=new iE(I,we,Ee),pt=new SE(I,we,Ee),Ee.programs=at.programs,T.capabilities=Te,T.extensions=we,T.properties=R,T.renderLists=st,T.shadowMap=z,T.state=L,T.info=Ee}m!==1009&&(w=new eD(m,t.width,t.height,o,r,i));let vt=new dj(T,I);this.xr=vt,this.getContext=function(){return I},this.getContextAttributes=function(){return I.getContextAttributes()},this.forceContextLoss=function(){let e=we.get(`WEBGL_lose_context`);e&&e.loseContext()},this.forceContextRestore=function(){let e=we.get(`WEBGL_lose_context`);e&&e.restoreContext()},this.getPixelRatio=function(){return ue},this.setPixelRatio=function(e){e!==void 0&&e!==ue&&(ue=e,this.setSize(ce,le,!1))},this.getSize=function(e){return e.set(ce,le)},this.setSize=function(e,n,r=!0){vt.isPresenting?v2(`WebGLRenderer: Can't change size while VR device is presenting.`):(ce=e,le=n,t.width=Math.floor(e*ue),t.height=Math.floor(n*ue),r===!0&&(t.style.width=e+`px`,t.style.height=n+`px`),w!==null&&w.setSize(t.width,t.height),this.setViewport(0,0,e,n))},this.getDrawingBufferSize=function(e){return e.set(ce*ue,le*ue).floor()},this.setDrawingBufferSize=function(e,n,r){ce=e,le=n,ue=r,t.width=Math.floor(e*r),t.height=Math.floor(n*r),w!==null&&w.setSize(t.width,t.height),this.setViewport(0,0,e,n)},this.setEffects=function(e){if(m===1009)y2(`WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.`);else{if(e){for(let t=0;t<e.length;t++)if(e[t].isOutputPass===!0){v2(`WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.`);break}}w.setEffects(e||[])}},this.getCurrentViewport=function(e){return e.copy(re)},this.getViewport=function(e){return e.copy(fe)},this.setViewport=function(e,t,n,r){e.isVector4?fe.set(e.x,e.y,e.z,e.w):fe.set(e,t,n,r),L.viewport(re.copy(fe).multiplyScalar(Se()).round())},this.getScissor=function(e){return e.copy(pe)},this.setScissor=function(e,t,n,r){e.isVector4?pe.set(e.x,e.y,e.z,e.w):pe.set(e,t,n,r),L.scissor(ie.copy(pe).multiplyScalar(Se()).round())},this.getScissorTest=function(){return me},this.setScissorTest=function(e){L.setScissorTest(me=e)},this.setOpaqueSort=function(e){N=e},this.setTransparentSort=function(e){de=e},this.getClearColor=function(e){return e.copy(ut.getClearColor())},this.setClearColor=function(){ut.setClearColor(...arguments)},this.getClearAlpha=function(){return ut.getClearAlpha()},this.setClearAlpha=function(){ut.setClearAlpha(...arguments)},this.clear=function(e=!0,t=!0,n=!0){let r=0;if(e){let e=!1;if(M!==null){let t=M.texture.format;e=h.has(t)}if(e){let e=M.texture.type,t=g.has(e),n=ut.getClearColor(),r=ut.getClearAlpha(),i=n.r,a=n.g,o=n.b;t?(_[0]=i,_[1]=a,_[2]=o,_[3]=r,I.clearBufferuiv(I.COLOR,0,_)):(v[0]=i,v[1]=a,v[2]=o,v[3]=r,I.clearBufferiv(I.COLOR,0,v))}else r|=I.COLOR_BUFFER_BIT}t&&(r|=I.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),n&&(r|=I.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(0xffffffff)),r!==0&&I.clear(r)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(e){e.setRenderer(this),D=e},this.dispose=function(){t.removeEventListener(`webglcontextlost`,yt,!1),t.removeEventListener(`webglcontextrestored`,bt,!1),t.removeEventListener(`webglcontextcreationerror`,xt,!1),w!==null&&w.dispose(),ut.dispose(),st.dispose(),ct.dispose(),et.dispose(),R.dispose(),tt.dispose(),it.dispose(),rt.dispose(),ht.dispose(),gt.dispose(),at.dispose(),vt.dispose(),vt.removeEventListener(`sessionstart`,Tt),vt.removeEventListener(`sessionend`,Et),en.stop()};function yt(e){e.preventDefault(),g2(`WebGLRenderer: Context Lost.`),E=!0}function bt(){g2(`WebGLRenderer: Context Restored.`),E=!1;let e=Ee.autoReset,t=z.enabled,n=z.autoUpdate,r=z.needsUpdate,i=z.type;_t(),Ee.autoReset=e,z.enabled=t,z.autoUpdate=n,z.needsUpdate=r,z.type=i}function xt(e){y2(`WebGLRenderer: A WebGL context could not be created. Reason: `,e.statusMessage)}function St(e){let t=e.target;t.removeEventListener(`dispose`,St),function(e){(function(e){let t=R.get(e).programs;t!==void 0&&(t.forEach(function(e){at.releaseProgram(e)}),e.isShaderMaterial||e.isNodeMaterial)&&at.releaseShaderCache(e)})(e),R.remove(e)}(t)}this.renderBufferDirect=function(e,t,n,r,i,a){t===null&&(t=be);let o=i.isMesh&&i.matrixWorld.determinantAffine()<0,s=fn(e,t,n,r,i);L.setMaterial(r,o);let c=n.index,l=1;if(r.wireframe===!0){if((c=rt.getWireframeAttribute(n))===void 0)return;l=2}let u=n.drawRange,d=n.attributes.position,f=u.start*l,p=(u.start+u.count)*l;a!==null&&(f=Math.max(f,a.start*l),p=Math.min(p,(a.start+a.count)*l)),c===null?d!=null&&(f=Math.max(f,0),p=Math.min(p,d.count)):(f=Math.max(f,0),p=Math.min(p,c.count));let m=p-f;if(m<0||m===1/0)return;ht.setup(i,r,s,n,c);let h,g=ft;if(c!==null&&(h=nt.get(c),(g=pt).setIndex(h)),i.isMesh)r.wireframe===!0?(L.setLineWidth(r.wireframeLinewidth*Se()),g.setMode(I.LINES)):g.setMode(I.TRIANGLES);else if(i.isLine){let e=r.linewidth;e===void 0&&(e=1),L.setLineWidth(e*Se()),i.isLineSegments?g.setMode(I.LINES):i.isLineLoop?g.setMode(I.LINE_LOOP):g.setMode(I.LINE_STRIP)}else i.isPoints?g.setMode(I.POINTS):i.isSprite&&g.setMode(I.TRIANGLES);if(i.isBatchedMesh){if(we.get(`WEBGL_multi_draw`))g.renderMultiDraw(i._multiDrawStarts,i._multiDrawCounts,i._multiDrawCount);else{let e=i._multiDrawStarts,t=i._multiDrawCounts,n=i._multiDrawCount,a=c?nt.get(c).bytesPerElement:1,o=R.get(r).currentProgram.getUniforms();for(let r=0;r<n;r++)o.setValue(I,`_gl_DrawID`,r),g.render(e[r]/a,t[r])}}else if(i.isInstancedMesh)g.renderInstances(f,m,i.count);else if(n.isInstancedBufferGeometry){let e=n._maxInstanceCount===void 0?1/0:n._maxInstanceCount,t=Math.min(n.instanceCount,e);g.renderInstances(f,m,t)}else g.render(f,m)};function Ct(e,t,n,r){D!==null&&e.isNodeMaterial&&D.setObject(r,e),P===!0&&lt.setState(e,n,!1),e.transparent===!0&&e.side===2&&e.forceSinglePass===!1?(e.side=1,e.needsUpdate=!0,cn(e,t,r),e.side=0,e.needsUpdate=!0,cn(e,t,r),e.side=2):cn(e,t,r)}this.compile=function(e,t,n=null){n===null&&(n=e),D!==null&&D.renderStart(e,t,n),x=ct.get(n),x.init(t),C.push(x),n.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(x.pushLight(e),e.castShadow&&x.pushShadow(e))}),e!==n&&e.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(x.pushLight(e),e.castShadow&&x.pushShadow(e))}),x.setupLights(),D!==null&&D.updateLights(x.state.lightsArray),F=this.localClippingEnabled,(P=lt.init(this.clippingPlanes,F))===!0&&lt.setGlobalState(this.clippingPlanes,t),D!==null&&z.render(x.state.shadowsArray,n,t);let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))return;let i=e.material;if(i){if(Array.isArray(i))for(let a=0;a<i.length;a++){let o=i[a];Ct(o,n,t,e),r.add(o)}else Ct(i,n,t,e),r.add(i)}}),x=C.pop(),D!==null&&D.renderEnd(),r},this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){r.forEach(function(e){let t=R.get(e).currentProgram;(t===void 0||t.isReady())&&r.delete(e)}),r.size===0?t(e):setTimeout(n,10)}we.get(`KHR_parallel_shader_compile`)===null?setTimeout(n,10):n()})};let wt=null;function Tt(){en.stop()}function Et(){en.start()}let en=new dT;en.setAnimationLoop(function(e){wt&&wt(e)}),typeof self<`u`&&en.setContext(self),this.setAnimationLoop=function(e){wt=e,vt.setAnimationLoop(e),e===null?en.stop():en.start()},vt.addEventListener(`sessionstart`,Tt),vt.addEventListener(`sessionend`,Et),this.render=function(e,t){if(t!==void 0&&t.isCamera!==!0){y2(`WebGLRenderer.render: camera is not an instance of THREE.Camera.`);return}if(E===!0)return;D!==null&&D.renderStart(e,t);let n=vt.enabled===!0&&vt.isPresenting===!0,r=w!==null&&(M===null||n)&&w.begin(T,M);if(e.matrixWorldAutoUpdate===!0&&e.updateMatrixWorld(),t.parent===null&&t.matrixWorldAutoUpdate===!0&&t.updateMatrixWorld(),vt.enabled===!0&&vt.isPresenting===!0&&(w===null||w.isCompositing()===!1)&&(vt.cameraAutoUpdate===!0&&vt.updateCamera(t),t=vt.getCamera()),e.isScene===!0&&e.onBeforeRender(T,e,t,M),x=ct.get(e,C.length),x.init(t),x.state.textureUnits=et.getTextureUnits(),C.push(x),_e.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),t.isArrayCamera?ge.setFromArrayCamera(t):he.setFromProjectionMatrix(_e,u2,t.reversedDepth),F=this.localClippingEnabled,P=lt.init(this.clippingPlanes,F),b=st.get(e,S.length),b.init(),S.push(b),this.info.render.frame++,vt.enabled===!0&&vt.isPresenting===!0){let e=T.xr.getDepthSensingMesh();e!==null&&tn(e,t,-1/0,T.sortObjects)}tn(e,t,0,T.sortObjects),b.finish(),D!==null&&D.updateLights(x.state.lightsArray),T.sortObjects===!0&&b.sort(N,de),(xe=vt.enabled===!1||vt.isPresenting===!1||vt.hasDepthSensing()===!1)&&ut.addToRenderList(b,e),this.info.autoReset===!0&&this.info.reset(),P===!0&&lt.beginShadows();let i=x.state.shadowsArray;if(z.render(i,e,t),P===!0&&lt.endShadows(),(r&&w.hasRenderPass())===!1){let n=b.opaque,r=b.transmissive;if(x.setupLights(),t.isArrayCamera){let i=t.cameras;if(r.length>0)for(let t=0,a=i.length;t<a;t++)rn(n,r,e,i[t]);xe&&ut.render(e);for(let t=0,n=i.length;t<n;t++){let n=i[t];nn(b,e,n,n.viewport)}}else r.length>0&&rn(n,r,e,t),xe&&ut.render(e),nn(b,e,t)}M!==null&&ee===0&&(et.updateMultisampleRenderTarget(M),et.updateRenderTargetMipmap(M)),r&&w.end(T),e.isScene===!0&&e.onAfterRender(T,e,t),ht.resetDefaultState(),te=-1,ne=null,C.pop(),C.length>0?(x=C[C.length-1],et.setTextureUnits(x.state.textureUnits),P===!0&&lt.setGlobalState(T.clippingPlanes,x.state.camera)):x=null,S.pop(),b=S.length>0?S[S.length-1]:null,D!==null&&D.renderEnd()};function tn(e,t,n,r){if(e.visible===!1)return;if(e.layers.test(t.layers)){if(e.isGroup)n=e.renderOrder;else if(e.isLOD)e.autoUpdate===!0&&e.update(t);else if(e.isLight)x.pushLight(e),e.castShadow&&x.pushShadow(e);else if(e.isSprite){let i=t.isArrayCamera?ge:he;if(!e.frustumCulled||e.intersectsFrustum(i)){r&&ye.setFromMatrixPosition(e.matrixWorld).applyMatrix4(_e);let i=it.update(e),a=e.material;a.visible&&b.push(e,i,a,n,ye.z,null,t)}}else if(e.isMesh||e.isLine||e.isPoints){let i=t.isArrayCamera?ge:he;if(!e.frustumCulled||e.intersectsFrustum(i)){let i=it.update(e),a=e.material;if(r&&(e.boundingSphere===void 0?(i.boundingSphere===null&&i.computeBoundingSphere(),ye.copy(i.boundingSphere.center)):(e.boundingSphere===null&&e.computeBoundingSphere(),ye.copy(e.boundingSphere.center)),ye.applyMatrix4(e.matrixWorld).applyMatrix4(_e)),Array.isArray(a)){let r=i.groups;for(let o=0,s=r.length;o<s;o++){let s=r[o],c=a[s.materialIndex];c&&c.visible&&b.push(e,i,c,n,ye.z,s,t)}}else a.visible&&b.push(e,i,a,n,ye.z,null,t)}}}let i=e.children;for(let e=0,a=i.length;e<a;e++)tn(i[e],t,n,r)}function nn(e,t,n,r){let{opaque:i,transmissive:a,transparent:o}=e;x.setupLightsView(n),P===!0&&lt.setGlobalState(T.clippingPlanes,n),r&&L.viewport(re.copy(r)),i.length>0&&an(i,t,n),a.length>0&&an(a,t,n),o.length>0&&an(o,t,n),L.buffers.depth.setTest(!0),L.buffers.depth.setMask(!0),L.buffers.color.setMask(!0),L.setPolygonOffset(!1)}function rn(e,t,n,r){if((n.isScene===!0?n.overrideMaterial:null)!==null)return;if(x.state.transmissionRenderTarget[r.id]===void 0){let e=we.has(`EXT_color_buffer_half_float`)||we.has(`EXT_color_buffer_float`);x.state.transmissionRenderTarget[r.id]=new r3(1,1,{generateMipmaps:!0,type:e?T0:v0,minFilter:_0,samples:Math.max(4,Te.samples),stencilBuffer:i,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:_4.workingColorSpace})}let a=x.state.transmissionRenderTarget[r.id],o=r.viewport||re;a.setSize(o.z*T.transmissionResolutionScale,o.w*T.transmissionResolutionScale);let s=T.getRenderTarget(),c=T.getActiveCubeFace(),l=T.getActiveMipmapLevel();T.setRenderTarget(a),T.getClearColor(oe),(se=T.getClearAlpha())<1&&T.setClearColor(0xffffff,.5),T.clear(),xe&&ut.render(n);let u=T.toneMapping;T.toneMapping=0;let d=r.viewport;if(r.viewport!==void 0&&(r.viewport=void 0),x.setupLightsView(r),P===!0&&lt.setGlobalState(T.clippingPlanes,r),an(e,n,r),et.updateMultisampleRenderTarget(a),et.updateRenderTargetMipmap(a),we.has(`WEBGL_multisampled_render_to_texture`)===!1){let e=!1;for(let i=0,a=t.length;i<a;i++){let{object:a,geometry:o,material:s,group:c}=t[i];if(s.side===2&&a.layers.test(r.layers)){let t=s.side;s.side=1,s.needsUpdate=!0,on(a,n,r,o,s,c),s.side=t,s.needsUpdate=!0,e=!0}}e===!0&&(et.updateMultisampleRenderTarget(a),et.updateRenderTargetMipmap(a))}T.setRenderTarget(s,c,l),T.setClearColor(oe,se),d!==void 0&&(r.viewport=d),T.toneMapping=u}function an(e,t,n){let r=t.isScene===!0?t.overrideMaterial:null;for(let i=0,a=e.length;i<a;i++){let a=e[i],{object:o,geometry:s,group:c}=a,l=a.material;l.allowOverride===!0&&r!==null&&(l=r),o.layers.test(n.layers)&&on(o,t,n,s,l,c)}}function on(e,t,n,r,i,a){D!==null&&i.isNodeMaterial&&D.setObject(e,i),e.onBeforeRender(T,t,n,r,i,a),e.modelViewMatrix.multiplyMatrices(n.matrixWorldInverse,e.matrixWorld),e.normalMatrix.getNormalMatrix(e.modelViewMatrix),i.onBeforeRender(T,t,n,r,e,a),i.transparent===!0&&i.side===2&&i.forceSinglePass===!1?(i.side=1,i.needsUpdate=!0,T.renderBufferDirect(n,t,r,i,e,a),i.side=0,i.needsUpdate=!0,T.renderBufferDirect(n,t,r,i,e,a),i.side=2):T.renderBufferDirect(n,t,r,i,e,a),e.onAfterRender(T,t,n,r,i,a)}function sn(e){let t=0;for(let n of e)n.texture!==null&&t++;return t}function cn(e,t,n){t.isScene!==!0&&(t=be);let r=R.get(e),i=x.state.lights,a=x.state.shadowsArray,o=i.state.version,s=at.getParameters(e,i.state,a,t,n,x.state.lightProbeGridArray),c=at.getProgramCacheKey(s),l=r.programs;r.environment=e.isMeshStandardMaterial||e.isMeshLambertMaterial||e.isMeshPhongMaterial?t.environment:null,r.fog=t.fog;let u=e.isMeshStandardMaterial||e.isMeshLambertMaterial&&!e.envMap||e.isMeshPhongMaterial&&!e.envMap;r.envMap=tt.get(e.envMap||r.environment,u),r.envMapRotation=r.environment!==null&&e.envMap===null?t.environmentRotation:e.envMapRotation,l===void 0&&(e.addEventListener(`dispose`,St),l=new Map,r.programs=l,r.programVariants=new Map);let d=l.get(c);if(d!==void 0){if(r.currentProgram===d&&r.lightsStateVersion===o)return dn(e,s),d}else s.uniforms=at.getUniforms(e),D!==null&&e.isNodeMaterial&&D.build(e,n,s),e.onBeforeCompile(s,T),d=at.acquireProgram(s,c),l.set(c,d),r.uniforms=s.uniforms;let f=r.uniforms;return(!e.isShaderMaterial&&!e.isRawShaderMaterial||e.clipping===!0)&&(f.clippingPlanes=lt.uniform),dn(e,s),r.needsLights=e.isMeshLambertMaterial||e.isMeshToonMaterial||e.isMeshPhongMaterial||e.isMeshStandardMaterial||e.isShadowMaterial||e.isShaderMaterial&&e.lights===!0,r.lightsStateVersion=o,r.needsLights&&(f.ambientLightColor.value=i.state.ambient,f.sunLights.value=i.state.sun,f.sunLightShadows.value=i.state.sunShadow,f.directionalLights.value=i.state.directional,f.directionalLightShadows.value=i.state.directionalShadow,f.spotLights.value=i.state.spot,f.spotLightShadows.value=i.state.spotShadow,f.rectAreaLights.value=i.state.rectArea,f.ltc_1.value=i.state.rectAreaLTC1,f.ltc_2.value=i.state.rectAreaLTC2,f.pointLights.value=i.state.point,f.pointLightShadows.value=i.state.pointShadow,f.hemisphereLights.value=i.state.hemi,f.sunShadowMatrix.value=i.state.sunShadowMatrix,f.sunShadowCascade.value=i.state.sunShadowCascade,f.directionalShadowMatrix.value=i.state.directionalShadowMatrix,f.spotLightMatrix.value=i.state.spotLightMatrix,f.spotLightMap.value=i.state.spotLightMap,f.pointShadowMatrix.value=i.state.pointShadowMatrix),r.numLightProbeGrids=sn(x.state.lightProbeGridArray),r.currentProgram=d,r.uniformsList=null,d}function ln(e,t,n,r,i){let a=R.get(e),o=a.currentProgram.id+`,`+r+`,`+i,s=a.programVariants.get(o);return s===void 0?(s=cn(e,t,n),a.programVariants.set(o,s)):(a.currentProgram=s,a.uniformsList=null,a.outputColorSpace=r,a.toneMapping=i),s}function un(e){if(e.uniformsList===null){let t=e.currentProgram.getUniforms();e.uniformsList=lk.seqWithValue(t.seq,e.uniforms)}return e.uniformsList}function dn(e,t){let n=R.get(e);n.outputColorSpace=t.outputColorSpace,n.batching=t.batching,n.batchingColor=t.batchingColor,n.instancing=t.instancing,n.instancingColor=t.instancingColor,n.instancingMorph=t.instancingMorph,n.skinning=t.skinning,n.morphTargets=t.morphTargets,n.morphNormals=t.morphNormals,n.morphColors=t.morphColors,n.morphTargetsCount=t.morphTargetsCount,n.numClippingPlanes=t.numClippingPlanes,n.numIntersection=t.numClipIntersection,n.vertexAlphas=t.vertexAlphas,n.vertexTangents=t.vertexTangents,n.toneMapping=t.toneMapping}function fn(e,t,n,r,i){t.isScene!==!0&&(t=be),et.resetTextureUnits();let a=t.fog,o=r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial?t.environment:null,s=M===null?T.outputColorSpace:M.isXRRenderTarget===!0?M.texture.colorSpace:_4.workingColorSpace,c=r.isMeshStandardMaterial||r.isMeshLambertMaterial&&!r.envMap||r.isMeshPhongMaterial&&!r.envMap,l=tt.get(r.envMap||o,c),u=r.vertexColors===!0&&!!n.attributes.color&&n.attributes.color.itemSize===4,d=!!n.attributes.tangent&&(!!r.normalMap||r.anisotropy>0),f=!!n.morphAttributes.position,p=!!n.morphAttributes.normal,m=!!n.morphAttributes.color,h=0;r.toneMapped&&(M===null||M.isXRRenderTarget===!0)&&(h=T.toneMapping);let g=n.morphAttributes.position||n.morphAttributes.normal||n.morphAttributes.color,_=g===void 0?0:g.length,v=R.get(r),b=x.state.lights;if(P===!0&&(F===!0||e!==ne)){let t=e===ne&&r.id===te;lt.setState(r,e,t)}let S=!1,C=!1;r.version===v.__version?v.needsLights&&v.lightsStateVersion!==b.state.version||i.isBatchedMesh&&v.batching===!1||!i.isBatchedMesh&&v.batching===!0||i.isBatchedMesh&&v.batchingColor===!0&&i._colorsTexture===null||i.isBatchedMesh&&v.batchingColor===!1&&i._colorsTexture!==null||i.isInstancedMesh&&v.instancing===!1||!i.isInstancedMesh&&v.instancing===!0||i.isSkinnedMesh&&v.skinning===!1||!i.isSkinnedMesh&&v.skinning===!0||i.isInstancedMesh&&v.instancingColor===!0&&i.instanceColor===null||i.isInstancedMesh&&v.instancingColor===!1&&i.instanceColor!==null||i.isInstancedMesh&&v.instancingMorph===!0&&i.morphTexture===null||i.isInstancedMesh&&v.instancingMorph===!1&&i.morphTexture!==null?S=!0:v.envMap===l?r.fog===!0&&v.fog!==a||v.numClippingPlanes!==void 0&&(v.numClippingPlanes!==lt.numPlanes||v.numIntersection!==lt.numIntersection)?S=!0:v.vertexAlphas===u&&v.vertexTangents===d&&v.morphTargets===f&&v.morphNormals===p&&v.morphColors===m&&v.morphTargetsCount===_&&v.numLightProbeGrids===sn(x.state.lightProbeGridArray)?(v.outputColorSpace!==s||v.toneMapping!==h)&&(C=!0):S=!0:S=!0:(S=!0,v.__version=r.version);let w=v.currentProgram;(S===!0||C===!0)&&(w=C===!0?ln(r,t,i,s,h):cn(r,t,i),D&&r.isNodeMaterial&&D.onUpdateProgram(r,w,v));let E=!1,O=!1,k=!1,A=w.getUniforms(),j=v.uniforms;if(L.useProgram(w.program)&&(k=O=E=!0),r.id!==te&&(te=r.id,O=!0),E||ne!==e){L.buffers.depth.getReversed()&&e.reversedDepth!==!0&&(e._reversedDepth=!0,e.updateProjectionMatrix()),A.setValue(I,`projectionMatrix`,e.projectionMatrix),A.setValue(I,`viewMatrix`,e.matrixWorldInverse);let t=A.map.cameraPosition;t!==void 0&&t.setValue(I,ve.setFromMatrixPosition(e.matrixWorld)),Te.logarithmicDepthBuffer&&A.setValue(I,`logDepthBufFC`,2/(Math.log(e.far+1)/Math.LN2)),(r.isMeshPhongMaterial||r.isMeshToonMaterial||r.isMeshLambertMaterial||r.isMeshBasicMaterial||r.isMeshStandardMaterial||r.isShaderMaterial)&&A.setValue(I,`isOrthographic`,e.isOrthographicCamera===!0),ne!==e&&(ne=e,k=O=!0)}if(v.needsLights&&(b.state.sunShadowMap.length>0&&A.setValue(I,`sunShadowMap`,b.state.sunShadowMap,et),b.state.directionalShadowMap.length>0&&A.setValue(I,`directionalShadowMap`,b.state.directionalShadowMap,et),b.state.spotShadowMap.length>0&&A.setValue(I,`spotShadowMap`,b.state.spotShadowMap,et),b.state.pointShadowMap.length>0&&A.setValue(I,`pointShadowMap`,b.state.pointShadowMap,et)),i.isSkinnedMesh){A.setOptional(I,i,`bindMatrix`),A.setOptional(I,i,`bindMatrixInverse`);let e=i.skeleton;e&&(e.boneTexture===null&&e.computeBoneTexture(),A.setValue(I,`boneTexture`,e.boneTexture,et))}i.isBatchedMesh&&(A.setOptional(I,i,`batchingTexture`),A.setValue(I,`batchingTexture`,i._matricesTexture,et),A.setOptional(I,i,`batchingIdTexture`),A.setValue(I,`batchingIdTexture`,i._indirectTexture,et),A.setOptional(I,i,`batchingColorTexture`),i._colorsTexture!==null&&A.setValue(I,`batchingColorTexture`,i._colorsTexture,et));let ee=n.morphAttributes;if((ee.position!==void 0||ee.normal!==void 0||ee.color!==void 0)&&dt.update(i,n,w),(O||v.receiveShadow!==i.receiveShadow)&&(v.receiveShadow=i.receiveShadow,A.setValue(I,`receiveShadow`,i.receiveShadow)),(r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial)&&r.envMap===null&&t.environment!==null&&(j.envMapIntensity.value=t.environmentIntensity),j.dfgLUT!==void 0&&(j.dfgLUT.value=vj()),O){if(A.setValue(I,`toneMappingExposure`,T.toneMappingExposure),v.needsLights&&pn(j,k),a&&r.fog===!0&&ot.refreshFogUniforms(j,a),ot.refreshMaterialUniforms(j,r,ue,le,x.state.transmissionRenderTarget[e.id]),v.needsLights&&v.numLightProbeGrids>0){let e=y,t=0;for(let n of x.state.lightProbeGridArray)n.texture!==null&&(e.textures[t]=n.texture,e.min[t]=n.boundingBox.min,e.max[t]=n.boundingBox.max,e.resolution[t]=n.resolution,e.intensity[t]=n.intensity,t++);for(let n in e)e[n].length=t;j.probesSH.value=e.textures,j.probesMin.value=e.min,j.probesMax.value=e.max,j.probesResolution.value=e.resolution,j.probesIntensity.value=e.intensity}lk.upload(I,un(v),j,et)}if(r.isShaderMaterial&&r.uniformsNeedUpdate===!0&&(lk.upload(I,un(v),j,et),r.uniformsNeedUpdate=!1),r.isSpriteMaterial&&A.setValue(I,`center`,i.center),A.setValue(I,`modelViewMatrix`,i.modelViewMatrix),A.setValue(I,`normalMatrix`,i.normalMatrix),A.setValue(I,`modelMatrix`,i.matrixWorld),r.uniformsGroups!==void 0){let e=r.uniformsGroups;for(let t=0,n=e.length;t<n;t++){let n=e[t];gt.update(n,w),gt.bind(n,w)}}return w}function pn(e,t){e.ambientLightColor.needsUpdate=t,e.sunLights.needsUpdate=t,e.sunLightShadows.needsUpdate=t,e.directionalLights.needsUpdate=t,e.directionalLightShadows.needsUpdate=t,e.pointLights.needsUpdate=t,e.pointLightShadows.needsUpdate=t,e.spotLights.needsUpdate=t,e.spotLightShadows.needsUpdate=t,e.rectAreaLights.needsUpdate=t,e.hemisphereLights.needsUpdate=t}this.getActiveCubeFace=function(){return j},this.getActiveMipmapLevel=function(){return ee},this.getRenderTarget=function(){return M},this.setRenderTargetTextures=function(e,t,n){let r=R.get(e);r.__autoAllocateDepthBuffer=e.resolveDepthBuffer===!1,r.__autoAllocateDepthBuffer===!1&&(r.__useRenderToTexture=!1),R.get(e.texture).__webglTexture=t,R.get(e.depthTexture).__webglTexture=r.__autoAllocateDepthBuffer?void 0:n,r.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(e,t){let n=R.get(e);n.__webglFramebuffer=t,n.__useDefaultFramebuffer=t===void 0},this.setRenderTarget=function(e,t=0,n=0){M=e,j=t,ee=n;let r=null,i=!1,a=!1;if(e){let o=R.get(e);if(o.__useDefaultFramebuffer!==void 0){L.bindFramebuffer(I.FRAMEBUFFER,o.__webglFramebuffer),re.copy(e.viewport),ie.copy(e.scissor),ae=e.scissorTest,L.viewport(re),L.scissor(ie),L.setScissorTest(ae),te=-1;return}if(o.__webglFramebuffer===void 0)et.setupRenderTarget(e);else if(o.__hasExternalTextures)et.rebindTextures(e,R.get(e.texture).__webglTexture,R.get(e.depthTexture).__webglTexture);else if(e.depthBuffer){let t=e.depthTexture;if(o.__boundDepthTexture!==t){if(t!==null&&R.has(t)&&(e.width!==t.image.width||e.height!==t.image.height))throw Error(`THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.`);et.setupDepthRenderbuffer(e)}}let s=e.texture;(s.isData3DTexture||s.isDataArrayTexture||s.isCompressedArrayTexture)&&(a=!0);let c=R.get(e).__webglFramebuffer;e.isWebGLCubeRenderTarget?(r=Array.isArray(c[t])?c[t][n]:c[t],i=!0):r=e.samples>0&&et.useMultisampledRTT(e)===!1?R.get(e).__webglMultisampledFramebuffer:Array.isArray(c)?c[n]:c,re.copy(e.viewport),ie.copy(e.scissor),ae=e.scissorTest}else re.copy(fe).multiplyScalar(ue).round(),ie.copy(pe).multiplyScalar(ue).round(),ae=me;if(n!==0&&(r=O),L.bindFramebuffer(I.FRAMEBUFFER,r)&&L.drawBuffers(e,r),L.viewport(re),L.scissor(ie),L.setScissorTest(ae),i){let r=R.get(e.texture);I.framebufferTexture2D(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_CUBE_MAP_POSITIVE_X+t,r.__webglTexture,n)}else if(a){let r=t;for(let t=0;t<e.textures.length;t++){let i=R.get(e.textures[t]);I.framebufferTextureLayer(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0+t,i.__webglTexture,n,r)}}else if(e!==null&&n!==0){let t=R.get(e.texture);I.framebufferTexture2D(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,t.__webglTexture,n)}te=-1};function mn(e){let t=R.get(e);return(t.__readFormat!==e.format||t.__readType!==e.type)&&(t.__readFormat=e.format,t.__readType=e.type,t.__formatReadable=Te.textureFormatReadable(e.format),t.__typeReadable=Te.textureTypeReadable(e.type)),t}this.readRenderTargetPixels=function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget)){y2(`WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);return}let c=R.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o]),Array.isArray(c)&&(c=c[0]),c){let o=L.getBoundFramebuffer(I.READ_FRAMEBUFFER);L.bindFramebuffer(I.READ_FRAMEBUFFER,c);try{let o=e.textures[s],c=o.format,l=o.type;e.textures.length>1&&I.readBuffer(I.COLOR_ATTACHMENT0+s);let u=mn(o);if(u.__formatReadable===!1){y2(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.`);return}if(u.__typeReadable===!1){y2(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.`);return}t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i&&I.readPixels(t,n,r,i,mt.convert(c),mt.convert(l),a)}finally{L.bindFramebuffer(I.READ_FRAMEBUFFER,o)}}},this.readRenderTargetPixelsAsync=async function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget))throw Error(`THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);let c=R.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o]),Array.isArray(c)&&(c=c[0]),c){if(t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i){let o=L.getBoundFramebuffer(I.READ_FRAMEBUFFER);L.bindFramebuffer(I.READ_FRAMEBUFFER,c);let l=e.textures[s],u=l.format,d=l.type;e.textures.length>1&&I.readBuffer(I.COLOR_ATTACHMENT0+s);let f=mn(l);if(f.__formatReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.`);if(f.__typeReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.`);let p=I.createBuffer();I.bindBuffer(I.PIXEL_PACK_BUFFER,p),I.bufferData(I.PIXEL_PACK_BUFFER,a.byteLength,I.STREAM_READ),I.readPixels(t,n,r,i,mt.convert(u),mt.convert(d),0),I.bindBuffer(I.PIXEL_PACK_BUFFER,null),L.bindFramebuffer(I.READ_FRAMEBUFFER,o);let m=I.fenceSync(I.SYNC_GPU_COMMANDS_COMPLETE,0);return I.flush(),await x2(I,m,4),I.bindBuffer(I.PIXEL_PACK_BUFFER,p),I.getBufferSubData(I.PIXEL_PACK_BUFFER,0,a),I.bindBuffer(I.PIXEL_PACK_BUFFER,null),I.deleteBuffer(p),I.deleteSync(m),a}throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.`)}},this.copyFramebufferToTexture=function(e,t=null,n=0){let r=2**-n,i=Math.floor(e.image.width*r),a=Math.floor(e.image.height*r),o=t===null?0:t.x,s=t===null?0:t.y;et.setTexture2D(e,0),L.activeTexture(I.TEXTURE0),I.copyTexSubImage2D(I.TEXTURE_2D,n,0,0,o,s,i,a),L.unbindTexture()},this.copyTextureToTexture=function(e,t,n=null,r=null,i=0,a=0){let o,s,c,l,u,d,f,p,m,h=e.isCompressedTexture?e.mipmaps[a]:e.image;if(n!==null)o=n.max.x-n.min.x,s=n.max.y-n.min.y,c=n.isBox3?n.max.z-n.min.z:1,l=n.min.x,u=n.min.y,d=n.isBox3?n.min.z:0;else{let t=2**-i;o=Math.floor(e.width*t),s=Math.floor(e.height*t),c=e.isDataArrayTexture?h.depth:e.isData3DTexture?Math.floor(h.depth*t):1,d=u=l=0}r===null?m=p=f=0:(f=r.x,p=r.y,m=r.z);let g=mt.convert(t.format),_=mt.convert(t.type),v;t.isData3DTexture?(et.setTexture3D(t,0),v=I.TEXTURE_3D):t.isDataArrayTexture||t.isCompressedArrayTexture?(et.setTexture2DArray(t,0),v=I.TEXTURE_2D_ARRAY):(et.setTexture2D(t,0),v=I.TEXTURE_2D),L.activeTexture(I.TEXTURE0),L.pixelStorei(I.UNPACK_FLIP_Y_WEBGL,t.flipY),L.pixelStorei(I.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),L.pixelStorei(I.UNPACK_ALIGNMENT,t.unpackAlignment);let y=L.getParameter(I.UNPACK_ROW_LENGTH),b=L.getParameter(I.UNPACK_IMAGE_HEIGHT),x=L.getParameter(I.UNPACK_SKIP_PIXELS),S=L.getParameter(I.UNPACK_SKIP_ROWS),C=L.getParameter(I.UNPACK_SKIP_IMAGES);L.pixelStorei(I.UNPACK_ROW_LENGTH,h.width),L.pixelStorei(I.UNPACK_IMAGE_HEIGHT,h.height),L.pixelStorei(I.UNPACK_SKIP_PIXELS,l),L.pixelStorei(I.UNPACK_SKIP_ROWS,u),L.pixelStorei(I.UNPACK_SKIP_IMAGES,d);let w=e.isDataArrayTexture||e.isData3DTexture,T=t.isDataArrayTexture||t.isData3DTexture;if(e.isDepthTexture){let n=R.get(e),r=R.get(t),h=R.get(n.__renderTarget),g=R.get(r.__renderTarget);L.bindFramebuffer(I.READ_FRAMEBUFFER,h.__webglFramebuffer),L.bindFramebuffer(I.DRAW_FRAMEBUFFER,g.__webglFramebuffer);for(let n=0;n<c;n++)w&&(I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,R.get(e).__webglTexture,i,d+n),I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,R.get(t).__webglTexture,a,m+n)),I.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,I.DEPTH_BUFFER_BIT,I.NEAREST);L.bindFramebuffer(I.READ_FRAMEBUFFER,null),L.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else if(i!==0||e.isRenderTargetTexture||R.has(e)){let n=R.get(e),r=R.get(t);L.bindFramebuffer(I.READ_FRAMEBUFFER,k),L.bindFramebuffer(I.DRAW_FRAMEBUFFER,A);for(let e=0;e<c;e++)w?I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,n.__webglTexture,i,d+e):I.framebufferTexture2D(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,n.__webglTexture,i),T?I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,r.__webglTexture,a,m+e):I.framebufferTexture2D(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,r.__webglTexture,a),i===0?T?I.copyTexSubImage3D(v,a,f,p,m+e,l,u,o,s):I.copyTexSubImage2D(v,a,f,p,l,u,o,s):I.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,I.COLOR_BUFFER_BIT,I.NEAREST);L.bindFramebuffer(I.READ_FRAMEBUFFER,null),L.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else T?e.isDataTexture||e.isData3DTexture?I.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h.data):t.isCompressedArrayTexture?I.compressedTexSubImage3D(v,a,f,p,m,h.width,h.height,c,g,h.data):I.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h):e.isDataTexture?I.texSubImage2D(I.TEXTURE_2D,a,f,p,o,s,g,_,h.data):e.isCompressedTexture?I.compressedTexSubImage2D(I.TEXTURE_2D,a,f,p,h.width,h.height,g,h.data):I.texSubImage2D(I.TEXTURE_2D,a,f,p,o,s,g,_,h);L.pixelStorei(I.UNPACK_ROW_LENGTH,y),L.pixelStorei(I.UNPACK_IMAGE_HEIGHT,b),L.pixelStorei(I.UNPACK_SKIP_PIXELS,x),L.pixelStorei(I.UNPACK_SKIP_ROWS,S),L.pixelStorei(I.UNPACK_SKIP_IMAGES,C),a===0&&t.generateMipmaps===!0&&t.mipmapsAutoUpdate===!0&&I.generateMipmap(v),L.unbindTexture()},this.initRenderTarget=function(e){R.get(e).__webglFramebuffer===void 0&&et.setupRenderTarget(e)},this.initTexture=function(e){e.isCubeTexture?et.setTextureCube(e,0):e.isData3DTexture?et.setTexture3D(e,0):e.isDataArrayTexture||e.isCompressedArrayTexture?et.setTexture2DArray(e,0):et.setTexture2D(e,0),L.unbindTexture()},this.resetState=function(){j=0,ee=0,M=null,L.reset(),ht.reset()},typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}get coordinateSystem(){return u2}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=_4._getDrawingBufferColorSpace(e),t.unpackColorSpace=_4._getUnpackColorSpace()}},bj={type:`change`},xj={type:`start`},Sj={type:`end`},Cj=new rx,wj=new C8,Tj=Math.cos(70*l4.DEG2RAD),Ej=new Q,eM=2*Math.PI,tM={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},nM=1e-6,rM=class extends cT{constructor(e,t=null){super(e,t),this.state=tM.NONE,this.target=new Q,this.cursor=new Q,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:`ArrowLeft`,UP:`ArrowUp`,RIGHT:`ArrowRight`,BOTTOM:`ArrowDown`},this.mouseButtons={LEFT:s0.ROTATE,MIDDLE:s0.DOLLY,RIGHT:s0.PAN},this.touches={ONE:c0.ROTATE,TWO:c0.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle=``,this._domElementKeyEvents=null,this._lastPosition=new Q,this._lastQuaternion=new u4,this._lastTargetPosition=new Q,this._quat=new u4().setFromUnitVectors(e.up,new Q(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new Tw,this._sphericalDelta=new Tw,this._scale=1,this._panOffset=new Q,this._rotateStart=new Z,this._rotateEnd=new Z,this._rotateDelta=new Z,this._panStart=new Z,this._panEnd=new Z,this._panDelta=new Z,this._dollyStart=new Z,this._dollyEnd=new Z,this._dollyDelta=new Z,this._dollyDirection=new Q,this._mouse=new Z,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=aM.bind(this),this._onPointerDown=iM.bind(this),this._onPointerUp=oM.bind(this),this._onContextMenu=pM.bind(this),this._onMouseWheel=lM.bind(this),this._onKeyDown=uM.bind(this),this._onTouchStart=dM.bind(this),this._onTouchMove=fM.bind(this),this._onMouseDown=sM.bind(this),this._onMouseMove=cM.bind(this),this._interceptControlDown=mM.bind(this),this._interceptControlUp=hM.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e===`grab`?this.domElement.style.cursor=`grab`:this.domElement.style.cursor=``}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener(`pointerdown`,this._onPointerDown),this.domElement.addEventListener(`pointercancel`,this._onPointerUp),this.domElement.addEventListener(`contextmenu`,this._onContextMenu),this.domElement.addEventListener(`wheel`,this._onMouseWheel,{passive:!1}),this.domElement.ownerDocument.addEventListener(`keydown`,this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction=`none`}disconnect(){this.state=tM.NONE,this.domElement.removeEventListener(`pointerdown`,this._onPointerDown),this.domElement.ownerDocument.removeEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.removeEventListener(`pointerup`,this._onPointerUp),this.domElement.removeEventListener(`pointercancel`,this._onPointerUp),this.domElement.removeEventListener(`wheel`,this._onMouseWheel),this.domElement.removeEventListener(`contextmenu`,this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.ownerDocument.removeEventListener(`keydown`,this._interceptControlDown,{capture:!0}),this.domElement.ownerDocument.removeEventListener(`keyup`,this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction=``,this._cursorStyle===`grab`&&(this.domElement.style.cursor=``)}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener(`keydown`,this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener(`keydown`,this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0),this.object.updateProjectionMatrix(),this.dispatchEvent(bj),this.update(),this.state=tM.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;Ej.copy(t).sub(this.target),Ej.applyQuaternion(this._quat),this._spherical.setFromVector3(Ej),this.autoRotate&&this.state===tM.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let n=this.minAzimuthAngle,r=this.maxAzimuthAngle;isFinite(n)&&isFinite(r)&&(n<-Math.PI?n+=eM:n>Math.PI&&(n-=eM),r<-Math.PI?r+=eM:r>Math.PI&&(r-=eM),n<=r?this._spherical.theta=Math.max(n,Math.min(r,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(n+r)/2?Math.max(n,this._spherical.theta):Math.min(r,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let i=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let e=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),i=e!=this._spherical.radius}if(Ej.setFromSpherical(this._spherical),Ej.applyQuaternion(this._quatInverse),t.copy(this.target).add(Ej),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let e=null;if(this.object.isPerspectiveCamera){let t=Ej.length();e=this._clampDistance(t*this._scale);let n=t-e;this.object.position.addScaledVector(this._dollyDirection,n),this.object.updateMatrixWorld(),i=!!n}else if(this.object.isOrthographicCamera){let t=new Q(this._mouse.x,this._mouse.y,0);t.unproject(this.object);let n=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),i=n!==this.object.zoom;let r=new Q(this._mouse.x,this._mouse.y,0);r.unproject(this.object),this.object.position.sub(r).add(t),this.object.updateMatrixWorld(),e=Ej.length()}else console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled.`),this.zoomToCursor=!1;e!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(e).add(this.object.position):(Cj.origin.copy(this.object.position),Cj.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Cj.direction))<Tj?this.object.lookAt(this.target):(wj.setFromNormalAndCoplanarPoint(this.object.up,this.target),Cj.intersectPlane(wj,this.target))))}else if(this.object.isOrthographicCamera){let e=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),e!==this.object.zoom&&(this.object.updateProjectionMatrix(),i=!0)}return this._scale=1,this._performCursorZoom=!1,i||this._lastPosition.distanceToSquared(this.object.position)>nM||8*(1-this._lastQuaternion.dot(this.object.quaternion))>nM||this._lastTargetPosition.distanceToSquared(this.target)>nM?(this.dispatchEvent(bj),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e===null?eM/60/60*this.autoRotateSpeed:eM/60*this.autoRotateSpeed*e}_getZoomScale(e){let t=Math.abs(e*.01);return .95**(this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){Ej.setFromMatrixColumn(t,0),Ej.multiplyScalar(-e),this._panOffset.add(Ej)}_panUp(e,t){this.screenSpacePanning===!0?Ej.setFromMatrixColumn(t,1):(Ej.setFromMatrixColumn(t,0),Ej.crossVectors(this.object.up,Ej)),Ej.multiplyScalar(e),this._panOffset.add(Ej)}_pan(e,t){let n=this.domElement;if(this.object.isPerspectiveCamera){let r=this.object.position;Ej.copy(r).sub(this.target);let i=Ej.length();i*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*i/n.clientHeight,this.object.matrix),this._panUp(2*t*i/n.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/n.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/n.clientHeight,this.object.matrix)):(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - pan disabled.`),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled.`),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled.`),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let n=this.domElement.getBoundingClientRect(),r=e-n.left,i=t-n.top,a=n.width,o=n.height;this._mouse.x=r/a*2-1,this._mouse.y=-(i/o)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientY),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(eM*this._rotateDelta.x/t.clientHeight),this._rotateUp(eM*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.zoomToCursor&&(this._performCursorZoom=!0,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(eM*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-eM*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(eM*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-eM*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._rotateStart.set(n,r)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._panStart.set(n,r)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,r=e.pageY-t.y,i=Math.sqrt(n*n+r*r);this._dollyStart.set(0,i)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._rotateEnd.set(n,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(eM*this._rotateDelta.x/t.clientHeight),this._rotateUp(eM*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._panEnd.set(n,r)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,r=e.pageY-t.y,i=Math.sqrt(n*n+r*r);this._dollyEnd.set(0,i),this._dollyDelta.set(0,(this._dollyEnd.y/this._dollyStart.y)**+this.zoomSpeed),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let a=(e.pageX+t.x)*.5,o=(e.pageY+t.y)*.5;this._updateZoomParameters(a,o)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new Z,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,n={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:n.deltaY*=16;break;case 2:n.deltaY*=100}return e.ctrlKey&&!this._controlActive&&(n.deltaY*=10),n}};function iM(e){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(e.pointerId),this.domElement.ownerDocument.addEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.addEventListener(`pointerup`,this._onPointerUp)),this._isTrackingPointer(e)||(this._addPointer(e),e.pointerType===`touch`?this._onTouchStart(e):this._onMouseDown(e),this._cursorStyle===`grab`&&(this.domElement.style.cursor=`grabbing`)))}function aM(e){this.enabled!==!1&&(e.pointerType===`touch`?this._onTouchMove(e):this._onMouseMove(e))}function oM(e){switch(this._removePointer(e),this._pointers.length){case 0:this.domElement.releasePointerCapture(e.pointerId),this.domElement.ownerDocument.removeEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.removeEventListener(`pointerup`,this._onPointerUp),this.dispatchEvent(Sj),this.state=tM.NONE,this._cursorStyle===`grab`&&(this.domElement.style.cursor=`grab`);break;case 1:let t=this._pointers[0],n=this._pointerPositions[t];this._onTouchStart({pointerId:t,pageX:n.x,pageY:n.y})}}function sM(e){let t;switch(e.button){case 0:t=this.mouseButtons.LEFT;break;case 1:t=this.mouseButtons.MIDDLE;break;case 2:t=this.mouseButtons.RIGHT;break;default:t=-1}switch(t){case s0.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(e),this.state=tM.DOLLY;break;case s0.ROTATE:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=tM.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=tM.ROTATE}break;case s0.PAN:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=tM.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=tM.PAN}break;default:this.state=tM.NONE}this.state!==tM.NONE&&this.dispatchEvent(xj)}function cM(e){switch(this.state){case tM.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(e);break;case tM.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(e);break;case tM.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(e)}}function lM(e){this.enabled!==!1&&this.enableZoom!==!1&&this.state===tM.NONE&&(e.preventDefault(),this.dispatchEvent(xj),this._handleMouseWheel(this._customWheelEvent(e)),this.dispatchEvent(Sj))}function uM(e){this.enabled!==!1&&this._handleKeyDown(e)}function dM(e){switch(this._trackPointer(e),this._pointers.length){case 1:switch(this.touches.ONE){case c0.ROTATE:if(this.enableRotate===!1){this.state=tM.NONE;break}this._handleTouchStartRotate(e),this.state=tM.TOUCH_ROTATE;break;case c0.PAN:if(this.enablePan===!1){this.state=tM.NONE;break}this._handleTouchStartPan(e),this.state=tM.TOUCH_PAN;break;default:this.state=tM.NONE}break;case 2:switch(this.touches.TWO){case c0.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(e),this.state=tM.TOUCH_DOLLY_PAN;break;case c0.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(e),this.state=tM.TOUCH_DOLLY_ROTATE;break;default:this.state=tM.NONE}break;default:this.state=tM.NONE}this.state!==tM.NONE&&this.dispatchEvent(xj)}function fM(e){switch(this._trackPointer(e),this.state){case tM.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(e),this.update();break;case tM.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(e),this.update();break;case tM.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(e),this.update();break;case tM.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(e),this.update();break;default:this.state=tM.NONE}}function pM(e){this.enabled!==!1&&e.preventDefault()}function mM(e){e.key===`Control`&&(this._controlActive=!0,this.domElement.ownerDocument.addEventListener(`keyup`,this._interceptControlUp,{passive:!0,capture:!0}))}function hM(e){e.key===`Control`&&(this._controlActive=!1,this.domElement.ownerDocument.removeEventListener(`keyup`,this._interceptControlUp,{passive:!0,capture:!0}))}var gM=new ob,_M=new Q,vM=class extends aw{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new t8([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new t8([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=this.attributes.instanceStart;if(n!==void 0&&n.count===t.length/6)n.data.array=t,n.data.needsUpdate=!0;else{let e=new ow(t,6,1);this.setAttribute(`instanceStart`,new y8(e,3,0)),this.setAttribute(`instanceEnd`,new y8(e,3,3))}return this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=this.attributes.instanceColorStart;if(n!==void 0&&n.count===t.length/6)n.data.array=t,n.data.needsUpdate=!0;else{let e=new ow(t,6,1);this.setAttribute(`instanceColorStart`,new y8(e,3,0)),this.setAttribute(`instanceColorEnd`,new y8(e,3,3))}return this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new sS(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ob);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),gM.setFromBufferAttribute(t),this.boundingBox.union(gM))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new a8),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)_M.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(_M)),_M.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(_M));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}};$.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new Z},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},TT.line={uniforms:mS.merge([$.common,$.fog,$.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = perspective ? normalize( mix( start.xyz, end.xyz, 0.5 ) ) : vec3( 0.0, 0.0, - 1.0 );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;

				// only shift the depth of vertices in front of the camera (#35137)
				if ( clip.w > 0.0 ) clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				float len;

				if ( isOrthographic ) {

					// View rays are parallel to the z axis so the distance reduces to camera-space XY
					vec2 lineDir = worldEnd.xy - worldStart.xy;
					float t = clamp( dot( worldPos.xy - worldStart.xy, lineDir ) / dot( lineDir, lineDir ), 0.0, 1.0 );
					len = length( worldStart.xy + lineDir * t - worldPos.xy );

				} else {

					// Find the closest points on the view ray and the line segment
					vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
					vec3 lineDir = worldEnd - worldStart;
					vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

					vec3 p1 = worldStart + lineDir * params.x;
					vec3 p2 = rayEnd * params.y;
					vec3 delta = p1 - p2;
					len = length( delta );

				}

				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};var yM=class extends _S{constructor(e){super({type:`LineMaterial`,uniforms:mS.clone(TT.line.uniforms),vertexShader:TT.line.vertexShader,fragmentShader:TT.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},bM=new t3,xM=new Q,SM=new Q,CM=new t3,wM=new t3,TM=new t3,EM=new Q,eN=new o3,tN=new oT,nN=new Q,rN=new ob,iN=new a8,aN=new t3,oN,sN;function cN(e,t,n){return aN.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),aN.multiplyScalar(1/aN.w),aN.x=sN/n.width,aN.y=sN/n.height,aN.applyMatrix4(e.projectionMatrixInverse),aN.multiplyScalar(1/aN.w),Math.abs(Math.max(aN.x,aN.y))}function lN(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){tN.start.fromBufferAttribute(i,r),tN.end.fromBufferAttribute(a,r),tN.applyMatrix4(n);let o=new Q,s=new Q;oN.distanceSqToSegment(tN.start,tN.end,s,o),s.distanceTo(o)<sN*.5&&t.push({point:s,pointOnLine:o,distance:oN.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function uN(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,o=e.geometry,s=o.attributes.instanceStart,c=o.attributes.instanceEnd,l=Math.min(o.instanceCount,s.count),u=-t.near;oN.at(1,TM),TM.w=1,TM.applyMatrix4(t.matrixWorldInverse),TM.applyMatrix4(r),TM.multiplyScalar(1/TM.w),TM.x*=i.x/2,TM.y*=i.y/2,TM.z=0,EM.copy(TM),eN.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,o=l;t<o;t++){if(CM.fromBufferAttribute(s,t),wM.fromBufferAttribute(c,t),CM.w=1,wM.w=1,CM.applyMatrix4(eN),wM.applyMatrix4(eN),CM.z>u&&wM.z>u)continue;if(CM.z>u){let e=CM.z-wM.z,t=(CM.z-u)/e;CM.lerp(wM,t)}else if(wM.z>u){let e=wM.z-CM.z,t=(wM.z-u)/e;wM.lerp(CM,t)}CM.applyMatrix4(r),wM.applyMatrix4(r),CM.multiplyScalar(1/CM.w),wM.multiplyScalar(1/wM.w),CM.x*=i.x/2,CM.y*=i.y/2,wM.x*=i.x/2,wM.y*=i.y/2,tN.start.copy(CM),tN.start.z=0,tN.end.copy(wM),tN.end.z=0;let o=tN.closestPointToPointParameter(EM,!0);tN.at(o,nN);let l=l4.lerp(CM.z,wM.z,o),d=l>=-1&&l<=1,f=EM.distanceTo(nN)<sN*.5;if(d&&f){tN.start.fromBufferAttribute(s,t),tN.end.fromBufferAttribute(c,t),tN.start.applyMatrix4(a),tN.end.applyMatrix4(a);let r=new Q,i=new Q;oN.distanceSqToSegment(tN.start,tN.end,i,r),n.push({point:i,pointOnLine:r,distance:oN.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var dN=class extends Sx{constructor(e=new vM,t=new yM({color:Math.random()*0xffffff})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)xM.fromBufferAttribute(t,e),SM.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+xM.distanceTo(SM);let i=e.attributes.instanceDistanceStart;if(i!==void 0&&i.count===t.count)i.data.array=r,i.data.needsUpdate=!0;else{let t=new ow(r,2,1);e.setAttribute(`instanceDistanceStart`,new y8(t,1,0)),e.setAttribute(`instanceDistanceEnd`,new y8(t,1,1))}return this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;oN=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material,c,l;sN=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),iN.copy(o.boundingSphere).applyMatrix4(a),c=n?sN*.5:cN(r,Math.max(r.near,iN.distanceToPoint(oN.origin)),s.resolution),iN.radius+=c,oN.intersectsSphere(iN)!==!1&&(o.boundingBox===null&&o.computeBoundingBox(),rN.copy(o.boundingBox).applyMatrix4(a),l=n?sN*.5:cN(r,Math.max(r.near,rN.distanceToPoint(oN.origin)),s.resolution),rN.expandByScalar(l),oN.intersectsBox(rN)!==!1&&(n?lN(this,t):uN(this,r,t)))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(bM),this.material.uniforms.resolution.value.set(bM.z,bM.w))}},fN=bc(`<line x1="50" y1="50" stroke-width="2.5"></line>`),pN=bc(`<g class="pt svelte-xksj7c" role="button" tabindex="0"><circle stroke-width="1.5" class="svelte-xksj7c"></circle><text text-anchor="middle" font-weight="700"> </text></g>`),mN=q(`<div class="gizmo svelte-xksj7c" aria-label="View orientation gizmo"><svg viewBox="0 0 100 100" width="100" height="100" class="svelte-xksj7c"><circle cx="50" cy="50" r="46" fill="#0f1a2466" stroke="#3f5a7366"></circle><!><!></svg></div>`);function hN(e,t){rt(t,!0);function n(e,t){let[n,r,i,a]=[-t[0],-t[1],-t[2],t[3]],[o,s,c]=e,l=2*(r*c-i*s),u=2*(i*o-n*c),d=2*(n*s-r*o);return[o+a*l+(r*d-i*u),s+a*u+(i*l-n*d),c+a*d+(n*u-r*l)]}let r=[{n:`X`,v:[1,0,0],c:`#e5484d`,view:`right`},{n:`-X`,v:[-1,0,0],c:`#e5484d`,view:`left`,neg:!0},{n:`Y`,v:[0,1,0],c:`#46c36b`,view:`back`},{n:`-Y`,v:[0,-1,0],c:`#46c36b`,view:`front`,neg:!0},{n:`Z`,v:[0,0,1],c:`#4c8dff`,view:`top`},{n:`-Z`,v:[0,0,-1],c:`#4c8dff`,view:`bottom`,neg:!0}],i=z(()=>r.map(e=>{let r=n(e.v,t.quat);return{...e,x:50+r[0]*32,y:50-r[1]*32,z:r[2]}}).sort((e,t)=>e.z-t.z));var a=mN(),o=V(a),s=U(V(o));yl(s,17,()=>G(i),e=>e.n,(e,t)=>{var n=Sc(),r=Cr(n),i=e=>{var n=fN();W(()=>{hu(n,`x2`,G(t).x),hu(n,`y2`,G(t).y),hu(n,`stroke`,G(t).c)}),J(e,n)};nl(r,e=>{G(t).neg||e(i)}),J(e,n)}),yl(U(s),17,()=>G(i),e=>e.n,(e,t)=>{var n=pN(),r=V(n),i=U(r),a=H(i,!0);P(n),W(e=>{hu(n,`aria-label`,`View `+G(t).view),hu(r,`cx`,G(t).x),hu(r,`cy`,G(t).y),hu(r,`r`,G(t).neg?8:10),hu(r,`fill`,G(t).neg?`#14212d`:G(t).c),hu(r,`fill-opacity`,G(t).neg?.85:1),hu(r,`stroke`,G(t).c),hu(i,`x`,G(t).x),hu(i,`y`,G(t).y+3.5),hu(i,`font-size`,G(t).neg?8:10),hu(i,`fill`,G(t).neg?G(t).c:`#fff`),Y(a,e)},[()=>G(t).n.replace(`-`,`–`)]),K(`click`,n,()=>X.view(G(t).view)),K(`keydown`,n,e=>e.key===`Enter`&&X.view(G(t).view)),J(e,n)}),P(o),P(a),J(e,a),it()}uc([`click`,`keydown`]);var gN=q(`<div class="glerr svelte-1ljcsz2"><b>3D view unavailable</b><p> </p></div>`),_N=q(`<div class="mlabel svelte-1ljcsz2"> </div>`),vN=q(`<button>Point–point</button> <button>Edge / Ø</button>`,1),yN=q(`<div class="pickbar svelte-1ljcsz2"><span> </span> <!> <button class="svelte-1ljcsz2"> </button></div>`),bN=q(`<div class="hover svelte-1ljcsz2"> </div>`),xN=q(`<div><canvas data-testid="viewport-canvas" class="svelte-1ljcsz2"></canvas> <!> <!> <!> <!> <!></div>`);function SN(e,t){rt(t,!0);let n,r,i=ar(``),a=ar(``),o=ar([]),s=ar([0,0,0,1]),c,l,u,d,f,p,m=0,h=!0,g=new l6,_=new l6,v=new l6,y=new l6,b=new l6,x=new l6,S=[],C=new ob(new Q(-50,-50,0),new Q(50,50,50)),w=null,T=null,E=[],D={w:800,h:600},O=new Sw,k=[],A=()=>{h=!0};function j(){try{c=new yj({canvas:r,antialias:!0,alpha:!0,preserveDrawingBuffer:!0})}catch(e){return B(i,`WebGL is not available in this browser, so the 3D view cannot be shown. (`+(e.message||e)+`) Sketching, parameters and exports that do not need rendering still work.`),!1}c.setClearColor(0,0),c.localClippingEnabled=!0,l=new v6,u=new tw(35,1,.5,2e4),u.up.set(0,0,1),d=new nw(-100,100,100,-100,-2e4,2e4),d.up.set(0,0,1),f=u,u.position.set(140,-170,120),p=new rM(u,r),p.enableDamping=!1,p.mouseButtons={LEFT:s0.ROTATE,MIDDLE:s0.PAN,RIGHT:s0.PAN},p.screenSpacePanning=!0,p.addEventListener(`change`,A),l.add(new gC(0xe8f1ff,3752527,1.15));let e=new iw(0xffffff,1.6);e.position.set(.6,-1,1.3),e.name=`key`,l.add(e);let t=new iw(0x9fc4ff,.5);return t.position.set(-1,.8,.3),l.add(t),l.add(y,g,v,_,b,x),ee(100),!0}function ee(e){y.clear();let t=Math.max(100,Math.ceil(e/50)*100),n=t>=400?20:10,r=new sT(t*2,t*2/n,4942469,2834258);r.rotation.x=Math.PI/2,r.material.transparent=!0,r.material.opacity=.5,r.position.z=-.02,y.add(r);let i=(e,t,n)=>new p5(new h8().setFromPoints([new Q(...e),new Q(...t)]),new a5({color:n}));y.add(i([0,0,0],[t*.35,0,0],0xe5484d),i([0,0,0],[0,t*.35,0],4637547),i([0,0,0],[0,0,t*.35],5017087)),y.visible=X.viewOpts.grid}function M(e,t){let n=new h8;if(!t)return n.setAttribute(`position`,new Tb(e.flatPositions,3)),n.setAttribute(`normal`,new Tb(e.smoothNormals,3)),{g:n,triMap:null};let r=[];for(let n=0;n<e.nTri;n++)t(n)&&r.push(n);let i=new Float32Array(r.length*9),a=new Float32Array(r.length*9);return r.forEach((t,n)=>{i.set(e.flatPositions.subarray(t*9,t*9+9),n*9),a.set(e.smoothNormals.subarray(t*9,t*9+9),n*9)}),n.setAttribute(`position`,new Tb(i,3)),n.setAttribute(`normal`,new Tb(a,3)),{g:n,triMap:r}}function te(e){for(let t of[...e.children])t.traverse?.(e=>{e.geometry?.dispose?.(),e.material&&(Array.isArray(e.material)?e.material:[e.material]).forEach(e=>e.dispose?.())}),e.remove(t)}function ne(){te(g),S=[],E=[];let e=X.result;if(!e)return A();let t=X.mode===`sketch`,n=new ob,r=X.section.on&&!t?function(){let e=X.section,t=e.axis===`X`?[1,0,0]:e.axis===`Y`?[0,1,0]:[0,0,1],n=e.flip?-1:1;return{n:t.map(e=>e*n),d:e.offset*n}}():null;for(let i of e.bodies){i.m;let e=null,a;if(r)try{if(e=i.m.trimByPlane([-r.n[0],-r.n[1],-r.n[2]],-r.d),e.isEmpty()){e.delete();continue}let t=lm(e);a=gp(t.positions,t.indices)}catch(e){console.warn(`section failed`,e),a=um(i.m).an}else a=um(i.m).an;let o=i.m.boundingBox();n.expandByPoint(new Q(...o.min)),n.expandByPoint(new Q(...o.max));let s=new yS({color:new g6(i.color),roughness:.48,metalness:.12,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1,transparent:t,opacity:t?.38:1,depthWrite:!t,side:0,wireframe:X.viewOpts.wire}),c=null;if(r){c=new Set;for(let e of a.faces)e.normal[0]*r.n[0]+e.normal[1]*r.n[1]+e.normal[2]*r.n[2]>.999&&Math.abs(e.d-r.d)<.001&&e.tris.forEach(e=>c.add(e))}let{g:l,triMap:u}=M(a,c&&c.size?e=>!c.has(e):null),d=new Sx(l,s);if(d.userData={bodyId:i.id},g.add(d),S.push({id:i.id,mesh:d,an:a,triMap:u}),c&&c.size){let e=new Sx(M(a,e=>c.has(e)).g,new yS({color:0xff9a3c,roughness:.9,metalness:0,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1}));g.add(e)}if(X.viewOpts.edges&&a.edgeLines.length){let e=new h8;e.setAttribute(`position`,new Tb(a.edgeLines,3)),g.add(new _5(e,new a5({color:t?6126227:791579,transparent:!0,opacity:t?.6:.85})))}for(let e of a.chains)E.push({chain:e,bodyId:i.id});e&&e.delete()}if(!n.isEmpty()){C=n;let e=Math.max(n.max.x,n.max.y,-n.min.x,-n.min.y);(!ne.lastExt||Math.abs(ne.lastExt-e)>e*.5)&&(ee(e),ne.lastExt=e)}ie(),se(),A()}function re(e){let t=new o3;return t.makeBasis(new Q(...e.x),new Q(...e.y),new Q(...e.n)),t.setPosition(e.o[0],e.o[1],e.o[2]),t}function ie(){te(v);let e=X.result;if(!e||!X.viewOpts.sketches)return A();let t=new Set(X.project.features.filter(e=>e.sketch).map(e=>e.sketch));for(let n of X.project.features){if(n.type!==`sketch`||n.hidden)continue;let r=e.sk[n.id];if(!r||X.mode===`sketch`&&n.id===X.sketchId)continue;let i=X.selId===n.id;if(t.has(n.id)&&!i)continue;let a=re(r.frame),o=new l6;o.applyMatrix4(a);let s=[],c=(e,t)=>{for(let n=0;n<e.length-+!t;n++){let t=e[n],r=e[(n+1)%e.length];s.push(t[0],t[1],.05,r[0],r[1],.05)}};for(let e of rp(n,{construction:!1}))if(e.kind===`line`)s.push(e.x1,e.y1,.05,e.x2,e.y2,.05);else if(e.kind===`circle`){let t=[];for(let n=0;n<64;n++)t.push([e.cx+e.r*Math.cos(n/64*Math.PI*2),e.cy+e.r*Math.sin(n/64*Math.PI*2)]);c(t,!0)}else if(e.kind===`arc`){let t=[];for(let n=0;n<=32;n++){let r=e.a0+(e.a1-e.a0)*n/32;t.push([e.cx+e.r*Math.cos(r),e.cy+e.r*Math.sin(r)])}c(t,!1)}else e.kind===`poly`&&c(e.pts,e.closed);if(s.length){let e=new h8;e.setAttribute(`position`,new t8(s,3)),o.add(new _5(e,new a5({color:i?0xffb74d:5227511,depthTest:!1,transparent:!0,opacity:.95})))}if(i||!t.has(n.id))for(let e of r.regions){let t=new y7(e.outer.map(e=>new Z(e[0],e[1])));for(let n of e.holes)t.holes.push(new v7(n.map(e=>new Z(e[0],e[1]))));let n=new iS(t);o.add(new Sx(n,new ix({color:5227511,transparent:!0,opacity:.16,side:2,depthWrite:!1})))}o.renderOrder=5,v.add(o)}A()}function ae(e,t,n){let r=new vM;r.setPositions(e);let i=new yM({color:t,linewidth:n,depthTest:!1,transparent:!0});i.resolution.set(D.w,D.h),k.push(i);let a=new dN(r,i);return a.renderOrder=20,a}function oe(e){let t=[],n=e.pts.length;for(let r=0;r<(e.closed?n:n-1);r++)t.push(...e.pts[r],...e.pts[(r+1)%n]);return t}function se(){te(b),k=k.filter(()=>!1);let e=X.pick;if(e&&e.kind===`edges`){let t=X.featureById(e.featId),n=[];for(let{chain:e,bodyId:r}of E)t?.edges?.some(t=>vp([e],t))&&n.push(...oe(e));let r=[];for(let{chain:e}of E)r.push(...oe(e));r.length&&b.add(ae(r,8177919,2)),n.length&&b.add(ae(n,0xff8f1f,5)),T&&b.add(ae(oe(T),0xffe27a,5))}if(e&&e.kind===`measure`&&e.mode===`edge`&&T&&b.add(ae(oe(T),0xffe27a,5)),w&&e&&e.kind===`face`){let e=S.find(e=>e.id===w.bodyId);if(e){let t=new h8,n=new Float32Array(w.face.tris.length*9);w.face.tris.forEach((t,r)=>n.set(e.an.flatPositions.subarray(t*9,t*9+9),r*9)),t.setAttribute(`position`,new Tb(n,3));let r=new Sx(t,new ix({color:0xffa726,transparent:!0,opacity:.55,depthTest:!0,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));b.add(r)}}A()}function ce(){te(x);let e=X.measure.pts;if(!e.length)return B(o,[]),A();let t=new oS(Math.max(.6,C.getSize(new Q).length()/220),12,8);for(let n of e){let e=new Sx(t,new ix({color:0xffd54f,depthTest:!1}));e.position.set(...n),e.renderOrder=30,x.add(e)}if(e.length>=2){let t=ae([...e[0],...e[1]],0xffd54f,2.5);x.add(t)}A()}function le(e){f=e,p.object=e,A()}function ue(e){let t=C.clone(),n=t.getCenter(new Q),r=Math.max(t.getSize(new Q).length(),20),i=(e||f.position.clone().sub(p.target)).clone().normalize();i.lengthSq()<1e-6&&i.set(1,-1,.8).normalize();let a=r/2/Math.tan(u.fov*Math.PI/360)*1.55;p.target.copy(n),u.position.copy(n).addScaledVector(i,a),d.position.copy(u.position),u.up.set(0,+(Math.abs(i.z)>.999),Math.abs(i.z)>.999?0:1),d.up.copy(u.up),Math.abs(i.z)>.999&&u.up.set(0,i.z>0?1:-1,0),d.up.copy(u.up),u.lookAt(n),d.lookAt(n),N(),p.update(),A()}function N(){let e=u.position.distanceTo(p.target)*Math.tan(u.fov*Math.PI/360),t=D.w/Math.max(1,D.h);d.left=-e*t,d.right=e*t,d.top=e,d.bottom=-e,d.zoom=1,d.updateProjectionMatrix()}let de={front:[0,-1,0],back:[0,1,0],left:[-1,0,0],right:[1,0,0],top:[0,0,1],bottom:[0,0,-1],iso:[1,-1.15,.95]};function fe(e){c&&e&&X.mode!==`sketch`&&(e.name===`fit`?ue(null):de[e.name]?ue(new Q(...de[e.name])):e.name===`ortho`&&pe())}function pe(){c&&X.mode!==`sketch`&&(X.viewOpts.ortho&&f!==d?(d.position.copy(u.position),d.up.copy(u.up),d.quaternion.copy(u.quaternion),N(),le(d)):!X.viewOpts.ortho&&f!==u&&(u.position.copy(d.position),u.quaternion.copy(d.quaternion),le(u)),p.update())}function me(){let e=X.sketchInfo(X.sketchId);if(!e||!c)return;let t=e.frame,n=X.sketchView,r=new Q(...t.x),i=new Q(...t.y),a=new Q(...t.n),o=new Q(...t.o).clone().addScaledVector(r,n.cx).addScaledVector(i,n.cy);d.position.copy(o).addScaledVector(a,3e3),d.up.copy(i),d.lookAt(o),d.left=-n.w/2/n.scale,d.right=n.w/2/n.scale,d.top=n.h/2/n.scale,d.bottom=-n.h/2/n.scale,d.zoom=1,d.near=-1e4,d.far=1e4,d.updateProjectionMatrix(),d.updateMatrixWorld(),f!==d&&le(d),A()}function he(){if(!c||!n)return;let e=n.getBoundingClientRect();if(D={w:Math.max(50,Math.floor(e.width)),h:Math.max(50,Math.floor(e.height))},c.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),c.setSize(D.w,D.h,!1),r.style.width=D.w+`px`,r.style.height=D.h+`px`,u.aspect=D.w/D.h,u.updateProjectionMatrix(),N(),k.forEach(e=>e.resolution.set(D.w,D.h)),X.mode===`sketch`){let e=X.sketchView;(e.w!==D.w||e.h!==D.h)&&(X.sketchView={...e,w:D.w,h:D.h})}A()}function ge(){if(m=requestAnimationFrame(ge),!h||!c)return;h=!1;let e=l.getObjectByName(`key`);e&&(e.position.copy(f.position).sub(p.target).normalize().add(new Q(.3,-.2,.5)),e.target.position.copy(p.target)),c.render(l,f);let t=f.quaternion;B(s,[t.x,t.y,t.z,t.w]),X.measure.pts.length?B(o,F()):G(o).length&&B(o,[])}function F(){let e=X.measure.pts,t;if(!e.length||!X.measure.text)return[];t=e.length>=2?e[0].map((t,n)=>(t+e[1][n])/2):e[0];let n=new Q(...t).project(f);return[{x:(n.x+1)/2*D.w,y:(1-n.y)/2*D.h,text:X.measure.text}]}function _e(e){let t=r.getBoundingClientRect();return{x:(e.clientX-t.left)/t.width*2-1,y:-((e.clientY-t.top)/t.height)*2+1,px:e.clientX-t.left,py:e.clientY-t.top}}function ve(e){let t=_e(e);O.setFromCamera({x:t.x,y:t.y},f);let n=O.intersectObjects(S.map(e=>e.mesh),!1);if(!n.length)return null;let r=n[0],i=S.find(e=>e.mesh===r.object),a=i.triMap?i.triMap[r.faceIndex]:r.faceIndex;return{point:r.point,body:i,tri:a,face:i.an.faces[i.an.triFace[a]]}}function ye(e){let t=new Q(e[0],e[1],e[2]).project(f);return{x:(t.x+1)/2*D.w,y:(1-t.y)/2*D.h,z:t.z}}function be(e,t,n=9){let r=null,i=n;for(let n of E){let a=n.chain,o=a.pts.length;for(let s=0;s<(a.closed?o:o-1);s++){let c=ye(a.pts[s]),l=ye(a.pts[(s+1)%o]),u=l.x-c.x,d=l.y-c.y,f=u*u+d*d||1,p=Math.max(0,Math.min(1,((e-c.x)*u+(t-c.y)*d)/f)),m=Math.hypot(e-(c.x+p*u),t-(c.y+p*d));m<i&&(i=m,r=n)}}return r}function xe(e,t,n=12){let r=null,i=n;for(let n of E)for(let a of n.chain.pts){let n=ye(a),o=Math.hypot(n.x-e,n.y-t);o<i&&(i=o,r=a)}return r}let Se=null;function I(e){Se={x:e.clientX,y:e.clientY,t:performance.now(),b:e.button}}function Ce(e){if(!Se||e.button!==0){Se=null;return}let t=Math.hypot(e.clientX-Se.x,e.clientY-Se.y);Se=null,t>4||X.mode===`sketch`||we(e)}function we(e){let t=X.pick,n=_e(e);if(t&&t.kind===`face`){let n=ve(e);n?t.cb({normal:n.face.normal,centroid:n.face.centroid,area:n.face.area,bodyId:n.body.id}):X.toast(`No face there. Click on the solid.`,`info`,2e3)}else if(t&&t.kind===`edges`){let e=be(n.px,n.py);e&&X.toggleEdge(t.featId,function(e){return{p:e.p.map(e=>+e.toFixed(4)),q:e.q.map(e=>+e.toFixed(4)),len:+e.len.toFixed(4)}}(e.chain))}else if(t&&t.kind===`measure`){if(t.mode===`edge`){let e=be(n.px,n.py);if(!e){X.toast(`Click on an edge of the model.`,`info`,2e3);return}let t=e.chain,r;if(t.closed){let e=t.p,n=t.pts.map(t=>Math.hypot(t[0]-e[0],t[1]-e[1],t[2]-e[2])),i=n.reduce((e,t)=>e+t,0)/n.length;r=Math.max(...n.map(e=>Math.abs(e-i)))/i<.02?`⌀ ${(2*i).toFixed(3)}  R ${i.toFixed(3)}  (loop length ${t.len.toFixed(3)})`:`closed edge loop, length ${t.len.toFixed(3)}`}else r=t.straight?`edge length ${t.len.toFixed(3)} mm`:`edge chain length ${t.len.toFixed(3)} mm`;X.measure={pts:[t.pts[0],t.pts[t.pts.length-1]],text:r};return}let r=xe(n.px,n.py);if(!r){let t=ve(e);t&&(r=[t.point.x,t.point.y,t.point.z])}if(!r)return;let i=X.measure.pts.length>=2?[]:X.measure.pts.slice();i.push(r);let a=`Click the second point`;if(i.length===2){let e=i[1].map((e,t)=>e-i[0][t]);a=`d ${Math.hypot(...e).toFixed(3)} mm   Δx ${e[0].toFixed(2)}  Δy ${e[1].toFixed(2)}  Δz ${e[2].toFixed(2)}`}X.measure={pts:i,text:a}}}function Te(e){if(X.mode===`sketch`)return;let t=X.pick,n=_e(e);if(!t)B(a,``);else if(t.kind===`face`){let t=ve(e),n=t?{bodyId:t.body.id,face:t.face}:null;(n&&n.face)!==(w&&w.face)&&(w=n,se()),B(a,t?`Face · area ${t.face.area.toFixed(1)} mm²`:``,!0)}else if(t.kind===`edges`||t.kind===`measure`&&t.mode===`edge`){let e=be(n.px,n.py),t=e?e.chain:null;t!==T&&(T=t,se()),B(a,t?`${t.convex?`Convex`:`Concave`} edge · length ${t.len.toFixed(2)} mm${t.closed?` (loop)`:``}`:``,!0)}else B(a,``)}td(()=>{if(!j())return;he();let e=new ResizeObserver(he);return e.observe(n),ge(),r.addEventListener(`pointerdown`,I),r.addEventListener(`pointerup`,Ce),r.addEventListener(`pointermove`,Te),r.addEventListener(`wheel`,A),window.__vp={fit:()=>ue(null),get bodies(){return S},get camera(){return f}},()=>{cancelAnimationFrame(m),e.disconnect(),c.dispose()}}),Ti(()=>{X.resultRev,X.section.on,X.section.axis,X.section.offset,X.section.flip,X.viewOpts.edges,X.viewOpts.wire,X.mode,tc(()=>{c&&ne()})}),Ti(()=>{X.rev,X.viewOpts.sketches,X.selId,X.resultRev,tc(()=>{c&&ie()})}),Ti(()=>{X.pick,X.rev,tc(()=>{w=null,T=null,B(a,``),c&&se()})}),Ti(()=>{X.measure,tc(()=>{c&&ce()})}),Ti(()=>{let e=X.viewCmd;tc(()=>fe(e))}),Ti(()=>{X.viewOpts.ortho,X.mode,tc(()=>{c&&X.mode!==`sketch`&&pe()})}),Ti(()=>{X.viewOpts.grid,tc(()=>{y.visible=X.viewOpts.grid,A()})}),Ti(()=>{X.sketchView,X.mode,X.resultRev,tc(()=>{c&&X.mode===`sketch`&&me()})});let L=`model`;Ti(()=>{let e=X.mode;tc(()=>{c&&(p.enabled=e!==`sketch`,e===`model`&&L===`sketch`&&(pe(),f===u&&(u.up.set(0,0,1),u.lookAt(p.target)),ue(null)),L=e)})});let Ee=!1;Ti(()=>{X.resultRev,tc(()=>{c&&!Ee&&X.result&&X.result.bodies.length&&(Ee=!0,setTimeout(()=>ue(new Q(...de.iso)),0))})});var R={bbox:function(){return C}},et=xN(),tt=V(et);wu(tt,e=>r=e,()=>r);var nt=U(tt,2),at=e=>{var t=gN(),n=H(U(V(t)),!0);P(t),W(()=>Y(n,G(i))),J(e,t)};nl(nt,e=>{G(i)&&e(at)});var ot=U(nt,2);yl(ot,17,()=>G(o),dl,(e,t)=>{var n=_N(),r=H(n,!0);W(()=>{tu(n,`left:${G(t).x??``}px;top:${G(t).y??``}px`),Y(r,G(t).text)}),J(e,n)});var st=U(ot,2),ct=e=>{hN(e,{get quat(){return G(s)}})};nl(st,e=>{X.mode!==`sketch`&&e(ct)});var lt=U(st,2),z=e=>{var t=yN(),n=V(t),r=H(n,!0),i=U(n,2),a=e=>{var t=vN(),n=Cr(t),r=U(n,2);W(()=>{El(n,1,rl([{on:X.pick.mode!==`edge`}]),`svelte-1ljcsz2`),El(r,1,rl([{on:X.pick.mode===`edge`}]),`svelte-1ljcsz2`)}),K(`click`,n,()=>{X.pick={...X.pick,mode:`point`,hint:`Click two points (vertices snap) to measure`},X.measure={pts:[],text:``}}),K(`click`,r,()=>{X.pick={...X.pick,mode:`edge`,hint:`Click an edge to get its length, diameter or radius`},X.measure={pts:[],text:``}}),J(e,t)};nl(i,e=>{X.pick.kind===`measure`&&e(a)});var o=U(i,2),s=H(o,!0);P(t),W(()=>{Y(r,X.pick.hint),Y(s,X.pick.kind===`edges`?`Done`:`Cancel`)}),K(`click`,o,()=>{X.cancelPick(),X.measure={pts:[],text:``}}),J(e,t)};nl(lt,e=>{X.pick&&X.mode!==`sketch`&&e(z)});var ut=U(lt,2),dt=e=>{var t=bN(),n=H(t,!0);W(()=>Y(n,G(a))),J(e,t)};return nl(ut,e=>{G(a)&&X.mode!==`sketch`&&e(dt)}),P(et),wu(et,e=>n=e,()=>n),W(()=>El(et,1,rl([`vp`,{sketching:X.mode===`sketch`}]),`svelte-1ljcsz2`)),J(e,et),it(R)}uc([`click`]);var CN=q(`<form class="dimedit svelte-1h58w8n"><input aria-label="Dimension value or expression" spellcheck="false" class="svelte-1h58w8n"/> <button type="submit" class="svelte-1h58w8n">OK</button></form>`),wN=q(`<div class="sk svelte-1h58w8n"><canvas data-testid="sketch-canvas" class="svelte-1h58w8n"></canvas> <!> <div class="hint svelte-1h58w8n"> </div></div>`);function TN(e,t){rt(t,!0);let n,r,i,a=ar({w:800,h:600}),o=ar(pr({x:0,y:0,sx:0,sy:0})),s=null,c=null,l=null,u=null,d=null,f=!1,p=null,m=[],h=[],g=ar(null),_=null,v=ar(``),y=ar(void 0),b=()=>X.sketch,x=()=>X.sketchView,S=(e,t)=>{let n=x();return[G(a).w/2+(e-n.cx)*n.scale,G(a).h/2-(t-n.cy)*n.scale]},C=(e,t)=>{let n=x();return[n.cx+(e-G(a).w/2)/n.scale,n.cy-(t-G(a).h/2)/n.scale]};function w(){let e=12/x().scale,t=10**Math.floor(Math.log10(e));for(let n of[1,2,5,10])if(t*n>=e)return t*n;return t*10}function T(e){let t=Ef(e),n=[];for(let r of e.entities)if(!(r.ref&&r.id!==`AX`&&r.id!==`AY`)){if(r.type===`line`){let e=t.get(r.a),i=t.get(r.b);e&&i&&n.push({e:r,kind:`line`,a:e,b:i})}else if(r.type===`circle`){let e=t.get(r.c);e&&n.push({e:r,kind:`circle`,c:e,r:r.r})}else if(r.type===`arc`)t.get(r.c)&&t.get(r.a)&&t.get(r.b)&&n.push({e:r,kind:`arc`,...ep(t,r)});else if(r.type===`spline`){let e=r.pts.map(e=>t.get(e)).filter(Boolean).map(e=>[e.x,e.y]);e.length>=2&&n.push({e:r,kind:`poly`,pts:tp(e,!!r.closed),closed:!!r.closed})}else if(r.type===`gear`){let e=t.get(r.c);e&&r._poly&&n.push({e:r,kind:`poly`,pts:r._poly.map(t=>[t[0]+e.x,t[1]+e.y]),closed:!0})}}return n}function E(e,t,n){if(e.kind===`line`)return lp(t,n,e.a.x,e.a.y,e.b.x,e.b.y);if(e.kind===`circle`)return Math.abs(Math.hypot(t-e.c.x,n-e.c.y)-e.r);if(e.kind===`arc`){let r=Math.atan2(n-e.cy,t-e.cx);for(;r<e.a0;)r+=Tf;return r<=e.a1?Math.abs(Math.hypot(t-e.cx,n-e.cy)-e.r):Math.min(Math.hypot(t-(e.cx+e.r*Math.cos(e.a0)),n-(e.cy+e.r*Math.sin(e.a0))),Math.hypot(t-(e.cx+e.r*Math.cos(e.a1)),n-(e.cy+e.r*Math.sin(e.a1))))}let r=1/0,i=e.pts.length;for(let a=0;a<(e.closed?i:i-1);a++){let o=e.pts[a],s=e.pts[(a+1)%i];r=Math.min(r,lp(t,n,o[0],o[1],s[0],s[1]))}return r}function D(e,t,n){if(e.kind===`line`){let r=e.b.x-e.a.x,i=e.b.y-e.a.y,a=r*r+i*i||1,o=((t-e.a.x)*r+(n-e.a.y)*i)/a;return[e.a.x+r*o,e.a.y+i*o]}if(e.kind===`circle`||e.kind===`arc`){let r=e.kind===`circle`?e.c.x:e.cx,i=e.kind===`circle`?e.c.y:e.cy,a=Math.hypot(t-r,n-i)||1e-9;return[r+(t-r)/a*e.r,i+(n-i)/a*e.r]}return[t,n]}function O(e,t,{points:n=!0,curves:r=!0,exclude:i=[]}={}){let a=b();if(!a)return null;let o=x(),[s,c]=C(e,t),l=10/o.scale,u=7/o.scale;if(n){let e=null,t=l;for(let n of a.entities){if(n.type!==`point`||i.includes(n.id)||n.ref&&n.id!==`O`)continue;let r=Math.hypot(n.x-s,n.y-c);r<t&&(t=r,e=n)}if(e)return{kind:`point`,id:e.id,e}}if(r){let e=null,t=u;for(let n of T(a)){if(i.includes(n.e.id))continue;let r=E(n,s,c)+(n.e.ref?4/o.scale:0);r<t&&(t=r,e=n)}if(e)return{kind:`curve`,id:e.e.id,e:e.e,cu:e}}return null}function k(e,t,n={}){let{exclude:r=[],allowCurve:i=!0}=n,[a,o]=C(e,t),s=O(e,t,{points:!0,curves:i,exclude:r});if(s&&s.kind===`point`)return{x:s.e.x,y:s.e.y,pt:s.id,kind:`point`};if(s&&s.kind===`curve`&&s.e.type!==`spline`&&s.e.type!==`gear`){let[e,t]=D(s.cu,a,o);return{x:e,y:t,curve:s.id,kind:`curve`}}if(X.snapOn){let e=w();return{x:Math.round(a/e)*e,y:Math.round(o/e)*e,kind:`grid`}}return{x:a,y:o,kind:`free`}}function A(e,t,n){if(t.pt)return t.pt;let r=lg(e,t.x,t.y);return t.curve&&n.push([`pointOn`,[r,t.curve]]),r}function j(e,t){X.sketchApply(t=>e(t)),t&&B(v,t,!0)}let ee={line:`#e8f1fb`,fixed:`#7ddc96`,free:`#e8f1fb`,constr:`#8a9bab`,sel:`#ff9f1c`,hover:`#ffe066`,dim:`#ffb74d`,bad:`#ff5c5c`,pt:`#bcd3e8`};function M(e){return Math.abs(e)<1e-9?`0`:(Math.round(e*1e3)/1e3).toString()}function te(e,t,n){let r={lines:[],label:null,arrows:[],text:``},i=e=>n.get(e),a=t.value??0,o=t.off,s=(e,t,n,i)=>r.arrows.push([e,t,n,i]);if(t.type===`distance`||t.type===`hdist`||t.type===`vdist`){let e,n;if(t.refs.length===1){let r=i(t.refs[0]);e=i(r?.a),n=i(r?.b)}else if(i(t.refs[1])?.type===`line`){let r=i(t.refs[0]),a=i(t.refs[1]),o=i(a.a),s=i(a.b),c=s.x-o.x,l=s.y-o.y,u=((r.x-o.x)*c+(r.y-o.y)*l)/(c*c+l*l||1);e=r,n={x:o.x+c*u,y:o.y+l*u}}else e=i(t.refs[0]),n=i(t.refs[1]);if(!e||!n)return null;if(t.type===`hdist`){let t=Math.max(e.y,n.y)+(o??10/x().scale);r.lines.push([e.x,e.y,e.x,t],[n.x,n.y,n.x,t],[e.x,t,n.x,t]);let i=Math.sign(n.x-e.x)||1;s(e.x,t,i,0),s(n.x,t,-i,0),r.label=[(e.x+n.x)/2,t]}else if(t.type===`vdist`){let t=Math.max(e.x,n.x)+(o??10/x().scale);r.lines.push([e.x,e.y,t,e.y],[n.x,n.y,t,n.y],[t,e.y,t,n.y]);let i=Math.sign(n.y-e.y)||1;s(t,e.y,0,i),s(t,n.y,0,-i),r.label=[t,(e.y+n.y)/2]}else{let t=n.x-e.x,i=n.y-e.y,a=Math.hypot(t,i)||1e-9,c=t/a,l=i/a,u=-l,d=c,f=o??10/x().scale,p=[e.x+u*f,e.y+d*f],m=[n.x+u*f,n.y+d*f];r.lines.push([e.x,e.y,p[0],p[1]],[n.x,n.y,m[0],m[1]],[p[0],p[1],m[0],m[1]]),s(p[0],p[1],c,l),s(m[0],m[1],-c,-l),r.label=[(p[0]+m[0])/2,(p[1]+m[1])/2]}r.text=M(a)}else if(t.type===`radius`||t.type===`diameter`){let e=i(t.refs[0]),c,l,u;if(!e)return null;if(e.type===`circle`){let t=i(e.c);c=t.x,l=t.y,u=e.r}else{let t=ep(n,e);c=t.cx,l=t.cy,u=t.r}let d=o??.8,f=Math.cos(d),p=Math.sin(d),m=c+f*u,h=l+p*u;t.type===`radius`?(r.lines.push([c,l,m,h]),s(m,h,-f,-p)):(r.lines.push([c-f*u,l-p*u,m,h]),s(m,h,-f,-p),s(c-f*u,l-p*u,f,p));let g=14/x().scale;r.lines.push([m,h,m+f*g,h+p*g]),r.label=[m+f*(g+6/x().scale),h+p*(g+6/x().scale)],r.text=(t.type===`radius`?`R`:`⌀`)+M(a)}else if(t.type===`angle`){let e=i(t.refs[0]),n=i(t.refs[1]),s=i(e?.a),c=i(e?.b),l=i(n?.a),u=i(n?.b);if(!s||!c||!l||!u)return null;let d=[c.x-s.x,c.y-s.y],f=[u.x-l.x,u.y-l.y],p=d[0]*f[1]-d[1]*f[0],m,h;if(Math.abs(p)<1e-9)m=l.x,h=l.y;else{let e=((l.x-s.x)*f[1]-(l.y-s.y)*f[0])/p;m=s.x+d[0]*e,h=s.y+d[1]*e}let g=Math.atan2(d[1],d[0]),_=Math.atan2(f[1],f[0]),v=o??30/x().scale,y=_-g;for(;y>Math.PI;)y-=Tf;for(;y<-Math.PI;)y+=Tf;r.arc=[m,h,v,g,g+y],r.lines.push([m,h,m+Math.cos(g)*v*1.2,h+Math.sin(g)*v*1.2],[m,h,m+Math.cos(g+y)*v*1.2,h+Math.sin(g+y)*v*1.2]);let b=g+y/2;r.label=[m+Math.cos(b)*v,h+Math.sin(b)*v],r.text=M(a)+`°`}else return null;return r}function ne(e){return{horizontal:`H`,vertical:`V`,parallel:`∥`,perpendicular:`⊥`,equal:`=`,tangent:`T`,coincident:`●`,pointOn:`⊙`,collinear:`∕∕`,symmetric:`⇋`,midpoint:`M`,concentric:`◎`,fixed:`⚓`}[e]||`?`}function re(e,t,n){let r=t.get(n.refs[0]);if(!r)return null;let i=e=>{if(e.type===`point`)return[e.x,e.y];if(e.type===`line`){let n=t.get(e.a),r=t.get(e.b);return[(n.x+r.x)/2,(n.y+r.y)/2]}if(e.type===`circle`){let n=t.get(e.c);return[n.x+e.r*.7071,n.y+e.r*.7071]}if(e.type===`arc`){let n=ep(t,e),r=(n.a0+n.a1)/2;return[n.cx+n.r*Math.cos(r),n.cy+n.r*Math.sin(r)]}return null};if(n.type===`tangent`||n.type===`perpendicular`||n.type===`parallel`||n.type===`equal`){let e=i(r),a=t.get(n.refs[1])?i(t.get(n.refs[1])):null;return e&&a&&n.type!==`tangent`?[(e[0]+a[0])/2,(e[1]+a[1])/2]:e}return i(r)}function ie(){if(!i)return;let e=b(),t=window.devicePixelRatio||1;if(i.setTransform(t,0,0,t,0,0),i.clearRect(0,0,G(a).w,G(a).h),!e)return;let n=x(),r=Ef(e);m=[],h=[];let o=w(),[s,l]=C(0,G(a).h),[u,f]=C(G(a).w,0);i.lineWidth=1;for(let e=Math.floor(s/o);e<=Math.ceil(u/o);e++){let t=e%5==0;i.strokeStyle=t?`rgba(140,175,205,0.22)`:`rgba(140,175,205,0.09)`;let[n]=S(e*o,0);i.beginPath(),i.moveTo(Math.round(n)+.5,0),i.lineTo(Math.round(n)+.5,G(a).h),i.stroke()}for(let e=Math.floor(l/o);e<=Math.ceil(f/o);e++){let t=e%5==0;i.strokeStyle=t?`rgba(140,175,205,0.22)`:`rgba(140,175,205,0.09)`;let[,n]=S(0,e*o);i.beginPath(),i.moveTo(0,Math.round(n)+.5),i.lineTo(G(a).w,Math.round(n)+.5),i.stroke()}let[g,v]=S(0,0);i.lineWidth=1.5,i.strokeStyle=`rgba(229,72,77,0.8)`,i.beginPath(),i.moveTo(0,v),i.lineTo(G(a).w,v),i.stroke(),i.strokeStyle=`rgba(70,195,107,0.8)`,i.beginPath(),i.moveTo(g,0),i.lineTo(g,G(a).h),i.stroke(),i.lineWidth=1.2,i.strokeStyle=`rgba(160,200,255,0.55)`,i.fillStyle=`rgba(120,170,230,0.10)`,i.setLineDash([5,3]),i.beginPath();for(let e of X.sketchRef)e.forEach((e,t)=>{let[n,r]=S(e[0],e[1]);t?i.lineTo(n,r):i.moveTo(n,r)}),i.closePath();i.fill(`evenodd`),i.stroke(),i.setLineDash([]);let y=X.sketchInfo(e.id);if(y){i.fillStyle=`rgba(79,195,247,0.13)`,i.beginPath();for(let e of y.regions)for(let t of[e.outer,...e.holes])t.forEach((e,t)=>{let[n,r]=S(e[0],e[1]);t?i.lineTo(n,r):i.moveTo(n,r)}),i.closePath();i.fill(`evenodd`)}let E=new Set(X.solveInfo?.free||[]),D=new Set(X.solveInfo?.conflicts||[]),O=new Set;for(let t of e.constraints)D.has(t.id)&&t.refs.forEach(e=>O.add(e));let k=new Set(X.sketchSel),A=e=>{if(k.has(e.id))return ee.sel;if(c===e.id)return ee.hover;if(O.has(e.id))return ee.bad;if(e.construction)return ee.constr;let t=wg(e);return t.length&&t.every(e=>!E.has(e))&&(e.type!==`circle`||!E.has(e.id))?ee.fixed:ee.free};for(let t of T(e)){let e=t.e;if(i.lineWidth=k.has(e.id)?3:e.ref?1:2,i.strokeStyle=e.ref?`rgba(0,0,0,0)`:A(e),i.setLineDash(e.construction?[6,4]:[]),i.beginPath(),t.kind===`line`){let e=S(t.a.x,t.a.y),n=S(t.b.x,t.b.y);i.moveTo(...e),i.lineTo(...n)}else if(t.kind===`circle`){let[e,r]=S(t.c.x,t.c.y);i.arc(e,r,t.r*n.scale,0,Tf)}else if(t.kind===`arc`){let[e,r]=S(t.cx,t.cy);i.arc(e,r,t.r*n.scale,-t.a1,-t.a0)}else t.pts.forEach((e,t)=>{let[n,r]=S(e[0],e[1]);t?i.lineTo(n,r):i.moveTo(n,r)}),t.closed&&i.closePath();i.stroke(),i.setLineDash([])}for(let t of e.entities)t.type===`spline`&&k.has(t.id)&&(i.strokeStyle=`rgba(255,159,28,0.5)`,i.setLineDash([3,3]),i.beginPath(),t.pts.forEach((e,t)=>{let n=r.get(e);if(!n)return;let[a,o]=S(n.x,n.y);t?i.lineTo(a,o):i.moveTo(a,o)}),i.stroke(),i.setLineDash([]));for(let t of e.entities){if(t.type!==`point`||t.ref&&t.id!==`O`)continue;let[e,n]=S(t.x,t.y),r=k.has(t.id)?ee.sel:c===t.id?ee.hover:t.id===`O`?`#ff6b6b`:E.has(t.id)?ee.pt:ee.fixed;i.fillStyle=r,i.beginPath(),i.arc(e,n,k.has(t.id)||c===t.id?4.5:3.2,0,Tf),i.fill(),t.fixed&&t.id!==`O`&&(i.strokeStyle=`#7ddc96`,i.lineWidth=1.5,i.strokeRect(e-5,n-5,10,10))}i.font=`600 12px system-ui, sans-serif`,i.textBaseline=`middle`,i.textAlign=`center`,X.scope;for(let t of e.constraints){if(!sm(t))continue;let a=te(e,t,r);if(!a)continue;let o=k.has(t.id),s=D.has(t.id)?ee.bad:o?ee.sel:ee.dim;i.strokeStyle=s,i.fillStyle=s,i.lineWidth=1;for(let e of a.lines){let t=S(e[0],e[1]),n=S(e[2],e[3]);i.beginPath(),i.moveTo(...t),i.lineTo(...n),i.stroke()}if(a.arc){let[e,t]=S(a.arc[0],a.arc[1]);i.beginPath(),i.arc(e,t,a.arc[2]*n.scale,-a.arc[4],-a.arc[3],a.arc[4]<a.arc[3]),i.stroke()}for(let e of a.arrows){let[t,n]=S(e[0],e[1]),r=e[2],a=-e[3];i.beginPath(),i.moveTo(t,n),i.lineTo(t+r*9-a*3.5,n+a*9+r*3.5),i.lineTo(t+r*9+a*3.5,n+a*9-r*3.5),i.closePath(),i.fill()}let c=a.text;t.expr&&!/^[-+]?\d*\.?\d+$/.test(t.expr.trim())&&t.expr.length<=14&&(c=`${c}  (${t.expr})`);let[l,u]=S(a.label[0],a.label[1]),d=i.measureText(c).width+10;i.fillStyle=`rgba(15,26,36,0.92)`,i.fillRect(l-d/2,u-10,d,20),i.strokeStyle=s,i.strokeRect(l-d/2+.5,u-10+.5,d,20),i.fillStyle=s,i.fillText(c,l,u),m.push({id:t.id,x:l-d/2,y:u-10,w:d,h:20})}if(_&&_.preview){let t=te(e,_.preview,r);if(t){i.strokeStyle=ee.hover,i.fillStyle=ee.hover,i.lineWidth=1;for(let e of t.lines){let t=S(e[0],e[1]),n=S(e[2],e[3]);i.beginPath(),i.moveTo(...t),i.lineTo(...n),i.stroke()}let[e,n]=S(t.label[0],t.label[1]);i.fillText(t.text,e,n)}}if(X.showConstraints){let t=new Map;i.font=`700 11px system-ui, sans-serif`;for(let n of e.constraints){if(sm(n))continue;let a=re(e,r,n);if(!a)continue;let o=Math.round(a[0]*10)+`,`+Math.round(a[1]*10),s=t.get(o)||0;t.set(o,s+1);let[c,l]=S(a[0],a[1]),u=c+10+s*17,d=l-12,f=D.has(n.id),p=k.has(n.id);i.fillStyle=f?`rgba(120,20,20,0.9)`:p?`rgba(255,159,28,0.95)`:`rgba(16,36,52,0.88)`,i.strokeStyle=f?ee.bad:p?`#fff`:`rgba(125,220,150,0.8)`,i.lineWidth=1,i.beginPath(),i.roundRect(u-8,d-8,16,16,4),i.fill(),i.stroke(),i.fillStyle=p?`#201000`:f?`#ffd0d0`:`#a8f0bd`,i.fillText(ne(n.type),u,d+.5),h.push({id:n.id,x:u-8,y:d-8,w:16,h:16})}}if(ae(e,r),p&&X.sketchTool!==`select`){let[e,t]=S(p.x,p.y);i.strokeStyle=p.kind===`point`?`#7dff9a`:p.kind===`curve`?`#ffd84d`:`rgba(255,255,255,0.35)`,i.lineWidth=1.5,p.kind===`point`?i.strokeRect(e-6,t-6,12,12):p.kind===`curve`?(i.beginPath(),i.moveTo(e-6,t),i.lineTo(e+6,t),i.moveTo(e,t-6),i.lineTo(e,t+6),i.stroke()):(i.beginPath(),i.arc(e,t,3,0,Tf),i.stroke())}if(d){i.strokeStyle=`rgba(255,159,28,0.9)`,i.fillStyle=`rgba(255,159,28,0.1)`,i.lineWidth=1;let e=Math.min(d.x0,d.x1),t=Math.min(d.y0,d.y1),n=Math.abs(d.x1-d.x0),r=Math.abs(d.y1-d.y0);i.fillRect(e,t,n,r),i.strokeRect(e,t,n,r)}p&&(i.font=`12px ui-monospace, monospace`,i.textAlign=`left`,i.fillStyle=`rgba(207,227,243,0.9)`,i.fillText(`x ${M(p.x)}  y ${M(p.y)}`,12,G(a).h-14))}function ae(e,t){let n=X.sketchTool;if(!s||!p)return;i.strokeStyle=`rgba(255,224,102,0.95)`,i.lineWidth=1.5,i.setLineDash([5,3]);let r=(e,t)=>S(e,t),[a,o]=r(p.x,p.y);i.beginPath();let c=[];if(n===`line`&&s.start){let[e,t]=r(s.start.x,s.start.y);i.moveTo(e,t),i.lineTo(a,o),c.push(`L ${M(Math.hypot(p.x-s.start.x,p.y-s.start.y))}  ∠ ${M(Math.atan2(p.y-s.start.y,p.x-s.start.x)*180/Math.PI)}°`)}else if((n===`rect`||n===`rrect`)&&s.start){let[e,t]=r(s.start.x,s.start.y);i.rect(e,t,a-e,o-t),c.push(`${M(Math.abs(p.x-s.start.x))} × ${M(Math.abs(p.y-s.start.y))}`)}else if(n===`rectc`&&s.start){let e=p.x-s.start.x,t=p.y-s.start.y,[n,a]=r(s.start.x-e,s.start.y-t),[o,l]=r(s.start.x+e,s.start.y+t);i.rect(n,a,o-n,l-a),c.push(`${M(Math.abs(e)*2)} × ${M(Math.abs(t)*2)}`)}else if((n===`circle`||n===`polygon`)&&s.start){let e=Math.hypot(p.x-s.start.x,p.y-s.start.y),[t,l]=r(s.start.x,s.start.y);if(n===`circle`)i.arc(t,l,e*x().scale,0,Tf);else{let t=X.polySides,n=Math.atan2(p.y-s.start.y,p.x-s.start.x);for(let a=0;a<=t;a++){let[o,c]=r(s.start.x+e*Math.cos(n+Tf*a/t),s.start.y+e*Math.sin(n+Tf*a/t));a?i.lineTo(o,c):i.moveTo(o,c)}}i.moveTo(t,l),i.lineTo(a,o),c.push(`R ${M(e)}  ⌀ ${M(2*e)}`)}else if(n===`slot`&&s.start){let[e,t]=r(s.start.x,s.start.y);if(!s.end)i.moveTo(e,t),i.lineTo(a,o);else{let[n,a]=r(s.end.x,s.end.y),o=lp(p.x,p.y,s.start.x,s.start.y,s.end.x,s.end.y);i.moveTo(e,t),i.lineTo(n,a),i.moveTo(e+o*x().scale,t),i.arc(e,t,o*x().scale,0,Tf),i.moveTo(n+o*x().scale,a),i.arc(n,a,o*x().scale,0,Tf),c.push(`width ${M(2*o)}`)}}else if(n===`arc`&&s.start){let[e,t]=r(s.start.x,s.start.y);if(!s.end)i.moveTo(e,t),i.lineTo(a,o);else{let e=vg([s.start.x,s.start.y],[p.x,p.y],[s.end.x,s.end.y]);if(e){let t=(s.end.x-s.start.x)*(p.y-s.start.y)-(s.end.y-s.start.y)*(p.x-s.start.x)<0,n=Math.atan2(s.start.y-e.cy,s.start.x-e.cx),a=Math.atan2(s.end.y-e.cy,s.end.x-e.cx),[o,l]=r(e.cx,e.cy);i.arc(o,l,e.r*x().scale,-n,-a,!t),c.push(`R ${M(e.r)}`)}}}else if(n===`spline`&&s.pts?.length){let e=s.pts.map(e=>[e.x,e.y]).concat([[p.x,p.y]]);(e.length>=3?tp(e,!1):e).forEach((e,t)=>{let[n,a]=r(e[0],e[1]);t?i.lineTo(n,a):i.moveTo(n,a)})}i.stroke(),i.setLineDash([]),c.length&&(i.font=`12px ui-monospace, monospace`,i.textAlign=`left`,i.fillStyle=`#ffe066`,i.fillText(c[0],a+12,o-12))}let oe=0;function se(){cancelAnimationFrame(oe),oe=requestAnimationFrame(ie)}function ce(){if(!n||!r)return;let e=n.getBoundingClientRect();B(a,{w:Math.max(50,Math.floor(e.width)),h:Math.max(50,Math.floor(e.height))});let t=window.devicePixelRatio||1;r.width=G(a).w*t,r.height=G(a).h*t,r.style.width=G(a).w+`px`,r.style.height=G(a).h+`px`;let i=X.sketchView;(i.w!==G(a).w||i.h!==G(a).h)&&(X.sketchView={...i,w:G(a).w,h:G(a).h}),se()}td(()=>{i=r.getContext(`2d`);let e=new ResizeObserver(ce);return e.observe(n),ce(),le(),()=>{e.disconnect(),cancelAnimationFrame(oe)}});function le(){let e=b();if(!e)return;let t=1e9,n=1e9,r=-1e9,i=-1e9;for(let a of e.entities)a.type===`point`&&!a.ref&&(t=Math.min(t,a.x),r=Math.max(r,a.x),n=Math.min(n,a.y),i=Math.max(i,a.y));for(let a of e.entities)if(a.type===`circle`){let o=Ef(e).get(a.c);o&&(t=Math.min(t,o.x-a.r),r=Math.max(r,o.x+a.r),n=Math.min(n,o.y-a.r),i=Math.max(i,o.y+a.r))}for(let e of X.sketchRef)for(let a of e)t=Math.min(t,a[0]),r=Math.max(r,a[0]),n=Math.min(n,a[1]),i=Math.max(i,a[1]);t>r&&(t=-50,r=50,n=-35,i=35);let o=Math.max(r-t,20),s=Math.max(i-n,20),c=Math.min(G(a).w/(o*1.5),G(a).h/(s*1.5));X.sketchView={cx:(t+r)/2,cy:(n+i)/2,scale:c,w:G(a).w,h:G(a).h}}let ue=null;Ti(()=>{let e=X.sketchId;e!==ue&&(ue=e,tc(()=>{s=null,_=null,B(g,null),setTimeout(le,30)}))}),Ti(()=>{X.rev,X.resultRev,X.sketchView,X.sketchSel,X.showConstraints,X.sketchTool,X.solveInfo,se()}),Ti(()=>{let e=X.sketchTool;tc(()=>{s=null,_=null,B(g,null),B(v,N(e),!0),e===`fit`&&(X.sketchTool=`select`,le())})});function N(e){return{select:`Click to select (Shift = add), drag points/curves to move them, double-click a dimension to edit. Del removes.`,line:`Click start point, then each next point. Double-click / right-click / Esc to finish. Snaps to points, curves and grid.`,rect:`Click one corner, then the opposite corner.`,rectc:`Click the centre, then a corner.`,rrect:`Click one corner, then the opposite corner (rounded rectangle).`,circle:`Click the centre, then click a point on the circle.`,arc:`Click the start point, the end point, then a point on the arc.`,spline:`Click fit points. Enter / double-click / right-click to finish. Click the first point to close.`,point:`Click to place a point.`,polygon:`Click the centre, then a vertex (${X.polySides} sides).`,slot:`Click the two slot centres, then set the width.`,dim:`Click geometry to dimension: a line, a circle/arc, two points, or two lines (angle). Click to place, type a value or a parameter name.`,fillet:`Click a corner where two lines meet to round it (radius set in the toolbar).`}[e]||``}function de(e,t){if(!e){t||(X.sketchSel=[]);return}let n=X.sketchSel;X.sketchSel=t?n.includes(e)?n.filter(t=>t!==e):[...n,e]:[e]}function fe(e){let t=r.getBoundingClientRect();return[e.clientX-t.left,e.clientY-t.top]}function pe(e,t,n){b();for(let r of m)if(t>=r.x&&t<=r.x+r.w&&n>=r.y&&n<=r.y+r.h){de(r.id,e.shiftKey),u={kind:`label`,id:r.id,moved:!1,dbl:!1};return}for(let r of h)if(t>=r.x&&t<=r.x+r.w&&n>=r.y&&n<=r.y+r.h){de(r.id,e.shiftKey);return}let r=O(t,n);if(!r){d={x0:t,y0:n,x1:t,y1:n,add:e.shiftKey},e.shiftKey||(X.sketchSel=[]);return}if(de(r.id,e.shiftKey),r.e.ref&&r.id!==`O`)return;X.pushUndo();let[i,a]=C(t,n);u=r.kind===`point`?{kind:`point`,id:r.id,moved:!1}:{kind:`curve`,id:r.id,moved:!1,last:[i,a],start:[i,a]},B(v,`Dragging… constraints are solved live.`)}function me(e,t,n,r){b();let i=k(t,n,{allowCurve:e!==`dim`});if(p=i,e===`point`)j(e=>{let t=[];A(e,i,t),t.forEach(([t,n])=>pg(e,t,n))});else if(e===`line`){if(!s||!s.start){s={start:i,first:i,count:0},B(v,`Click the next point (double-click or Esc to finish).`),se();return}if(Math.hypot(i.x-s.start.x,i.y-s.start.y)<1e-6&&!(i.pt&&i.pt!==s.start.pt))return;let t=s.start,n=null,a=null;j(e=>{let r=[];if(a=t.id||A(e,t,r),n=A(e,i,r),a===n)return;let o=ug(e,a,n);if(r.forEach(([t,n])=>pg(e,t,n)),X.autoCon&&(!t.curve||t.curve!==i.curve||t.curve!==`AX`&&t.curve!==`AY`)){let t=e.entities.find(e=>e.id===a),r=e.entities.find(e=>e.id===n),i=Math.abs(Math.atan2(r.y-t.y,r.x-t.x)*180/Math.PI);Math.min(i,Math.abs(180-i))<2.5&&Math.abs(r.x-t.x)>1e-6?pg(e,`horizontal`,[o]):Math.abs(i-90)<2.5&&pg(e,`vertical`,[o])}}),s.first&&i.pt&&(i.pt===s.first.id||i.pt===s.first.pt)&&s.count>=1||r?.detail===2?(s=null,B(v,N(e),!0)):(s={start:{x:i.x,y:i.y,id:n},first:s.first.id?s.first:{...s.first,id:a},count:s.count+1},s.first.id||(s.first.id=a))}else if(e===`rect`||e===`rectc`||e===`rrect`){if(!s){s={start:i};return}let t=s.start,n=t.x,r=t.y,a=i.x,o=i.y;if(e===`rectc`&&(n=t.x-(i.x-t.x),r=t.y-(i.y-t.y)),Math.abs(a-n)<1e-6||Math.abs(o-r)<1e-6)return;j(s=>{if(e===`rrect`)hg(s,n,r,a,o,Math.min(X.cornerR,Math.min(Math.abs(a-n),Math.abs(o-r))/2.5));else{let c=mg(s,n,r,a,o);s.entities.find(e=>e.id===`O`);let l=e===`rectc`?[]:[[t,c.p[0]],[i,c.p[2]]];for(let[e,t]of l)e.pt&&e.pt!==t&&pg(s,`coincident`,[e.pt,t])}}),s=null,B(v,N(e),!0)}else if(e===`circle`||e===`polygon`){if(!s){s={start:i};return}let t=s.start,n=Math.hypot(i.x-t.x,i.y-t.y);if(n<1e-6)return;j(r=>{let a=[],o=t.pt||A(r,t,a);if(e===`circle`)dg(r,o,n);else{let e=_g(r,t.x,t.y,i.x,i.y,X.polySides);t.pt&&pg(r,`coincident`,[t.pt,e.center])}a.forEach(([e,t])=>pg(r,e,t))}),s=null}else if(e===`slot`){if(!s){s={start:i};return}if(!s.end){if(Math.hypot(i.x-s.start.x,i.y-s.start.y)<1e-6)return;s.end=i,B(v,`Click to set the slot width.`);return}let t=Math.max(lp(i.x,i.y,s.start.x,s.start.y,s.end.x,s.end.y),.1),n=s;j(e=>gg(e,n.start.x,n.start.y,n.end.x,n.end.y,t)),s=null,B(v,N(e),!0)}else if(e===`arc`){if(!s){s={start:i};return}if(!s.end){s.end=i,B(v,`Click a point on the arc.`);return}let t=s.start,n=s.end,r=vg([t.x,t.y],[i.x,i.y],[n.x,n.y]);if(!r){X.toast(`Those three points are in a line.`,`info`,2500),s=null;return}let a=(n.x-t.x)*(i.y-t.y)-(n.y-t.y)*(i.x-t.x),o=s;j(e=>{let t=[],n=A(e,o.start,t),i=A(e,o.end,t),s=lg(e,r.cx,r.cy);a<0?fg(e,s,n,i):fg(e,s,i,n),t.forEach(([t,n])=>pg(e,t,n))}),s=null,B(v,N(e),!0)}else if(e===`spline`){s||={pts:[]};let e=s.pts[0];if(e&&s.pts.length>=3&&Math.hypot(e.x-i.x,e.y-i.y)<8/x().scale){he(!0);return}if(r?.detail===2&&s.pts.length>=2){he(!1);return}s.pts.push(i)}else if(e===`fillet`){let e=O(t,n,{curves:!1});if(!e){X.toast(`Click on a corner point.`,`info`,2e3);return}let r=null;j(t=>{r=yg(t,e.id,X.filletR)}),r&&(X.toast(r,`error`),X.undo())}else if(e===`dim`)return ge(t,n,i)}function he(e){let t=s;!t||t.pts.length<2?s=null:(j(n=>{let r=[];(function(e,t,n){let r=og(e,`s`);return e.entities.push({id:r,type:`spline`,pts:t,closed:!!n}),r})(n,t.pts.map(e=>A(n,e,r)),e),r.forEach(([e,t])=>pg(n,e,t))}),s=null,B(v,N(`spline`),!0))}function ge(e,t,n){let r=b(),i=Ef(r),[a,o]=C(e,t);for(let n of m)if(e>=n.x&&e<=n.x+n.w&&t>=n.y&&t<=n.y+n.h){xe(r.constraints.find(e=>e.id===n.id));return}if(_&&_.stage===`place`){let n=O(e,t);if(n&&!n.e.ref&&_.picks.length===1){let e=_.picks[0];if(e.type===`line`&&n.e.type===`line`&&n.id!==e.id){_.picks.push(n.e),_e(),_.stage=`place`;return}if(e.type===`line`&&n.e.type===`point`){_.picks.push(n.e),_e();return}}ye(a,o);let s=_.preview;_.stage=`edit`;let c=te(r,s,i),[l,u]=S(c.label[0],c.label[1]);B(g,{x:l,y:u,value:M(s.value??0),c:null,draft:s},!0),be();return}let s=O(e,t);if(!s)return;let c=s.e;if(c.ref&&c.type===`line`){X.toast(`Axes cannot be dimensioned. Dimension from the origin point instead.`,`info`,2500);return}_||={picks:[],stage:`pick`};let l=_.picks;l.push(c),l.length===1?c.type===`line`||c.type===`circle`||c.type===`arc`?(_e(),_.stage=`place`):c.type!==`point`&&(_=null,X.toast(`Splines cannot be dimensioned; dimension their fit points instead.`,`info`,2500)):l[0].type===`point`&&(c.type===`point`||c.type===`line`)?(_e(),_.stage=`place`):_=null}function _e(){let e=_.picks,t=X.dimMode,n=null;if(e.length===1){let r=e[0];r.type===`line`?n={type:t===`h`?`hdist`:t===`v`?`vdist`:`distance`,refs:t===`h`||t===`v`?[r.a,r.b]:[r.id]}:r.type===`circle`?n={type:t===`r`?`radius`:`diameter`,refs:[r.id]}:r.type===`arc`&&(n={type:t===`d`?`diameter`:`radius`,refs:[r.id]})}else if(e.length===2){if(e[0].type===`point`&&e[1].type===`point`)n={type:`distance`,refs:[e[0].id,e[1].id],auto:t===`auto`};else if(e[0].type===`line`&&e[1].type===`line`)n={type:`angle`,refs:[e[0].id,e[1].id]};else{let t=e.find(e=>e.type===`point`),r=e.find(e=>e.type===`line`);t&&r&&(n={type:`distance`,refs:[t.id,r.id]})}}n&&(e.length===2&&e[0].type===`point`&&e[1].type===`point`&&(t===`h`||t===`v`)&&(n.type=t===`h`?`hdist`:`vdist`),_.base=n,_.preview={id:`_preview`,...n},ve(_.preview))}function ve(e){let t=Ef(b()),n=e=>t.get(e);if(e.type===`distance`){if(e.refs.length===1){let t=n(e.refs[0]),r=n(t.a),i=n(t.b);e.value=Math.hypot(i.x-r.x,i.y-r.y)}else if(n(e.refs[1]).type===`line`){let t=n(e.refs[0]),r=n(e.refs[1]),i=n(r.a),a=n(r.b);e.value=Math.abs(((a.x-i.x)*(t.y-i.y)-(a.y-i.y)*(t.x-i.x))/(Math.hypot(a.x-i.x,a.y-i.y)||1))}else{let t=n(e.refs[0]),r=n(e.refs[1]);e.value=Math.hypot(r.x-t.x,r.y-t.y)}}else if(e.type===`hdist`){let t=n(e.refs[0]);e.value=n(e.refs[1]).x-t.x}else if(e.type===`vdist`){let t=n(e.refs[0]);e.value=n(e.refs[1]).y-t.y}else if(e.type===`radius`||e.type===`diameter`){let r=n(e.refs[0]),i=r.type===`circle`?r.r:ep(t,r).r;e.value=e.type===`radius`?i:2*i}else if(e.type===`angle`){let t=n(e.refs[0]),r=n(e.refs[1]),i=n(t.a),a=n(t.b),o=n(r.a),s=n(r.b),c=Math.atan2(a.y-i.y,a.x-i.x),l=(Math.atan2(s.y-o.y,s.x-o.x)-c)*180/Math.PI;for(;l>180;)l-=360;for(;l<=-180;)l+=360;e.value=l}}function ye(e,t){let n=_.preview;if(!n)return;let r=Ef(b()),i=e=>r.get(e);if(_.base.auto&&n.refs.length===2&&i(n.refs[0])?.type===`point`&&i(n.refs[1])?.type===`point`){let r=i(n.refs[0]),a=i(n.refs[1]),o=Math.min(r.x,a.x),s=Math.max(r.x,a.x),c=Math.min(r.y,a.y),l=Math.max(r.y,a.y),u=4/x().scale;n.type=(t>l+u||t<c-u)&&e>=o-u&&e<=s+u?`hdist`:(e>s+u||e<o-u)&&t>=c-u&&t<=l+u?`vdist`:`distance`,ve(n)}if(n.type===`distance`){let r,a;if(n.refs.length===1){let e=i(n.refs[0]);r=i(e.a),a=i(e.b)}else if(i(n.refs[1]).type===`line`){let e=i(n.refs[0]),t=i(n.refs[1]),o=i(t.a),s=i(t.b),c=s.x-o.x,l=s.y-o.y,u=((e.x-o.x)*c+(e.y-o.y)*l)/(c*c+l*l||1);r=e,a={x:o.x+c*u,y:o.y+l*u}}else r=i(n.refs[0]),a=i(n.refs[1]);let o=a.x-r.x,s=a.y-r.y,c=Math.hypot(o,s)||1;n.off=((e-r.x)*-s+(t-r.y)*o)/c}else if(n.type===`hdist`){let e=i(n.refs.length===2?n.refs[0]:null)||i(i(n.refs[0]).a),r=i(n.refs[1])||i(i(n.refs[0]).b);n.off=t-Math.max(e.y,r.y)}else if(n.type===`vdist`){let t=i(n.refs[0]),r=i(n.refs[1]);n.off=e-Math.max(t.x,r.x)}else if(n.type===`radius`||n.type===`diameter`){let a=i(n.refs[0]),o=a.type===`circle`?i(a.c):(()=>{let e=ep(r,a);return{x:e.cx,y:e.cy}})();n.off=Math.atan2(t-o.y,e-o.x)}else if(n.type===`angle`){let r=i(n.refs[0]),a=i(n.refs[1]),o=i(r.a),s=i(r.b),c=i(a.a),l=i(a.b),u=[s.x-o.x,s.y-o.y],d=[l.x-c.x,l.y-c.y],f=u[0]*d[1]-u[1]*d[0];if(Math.abs(f)>1e-9){let r=((c.x-o.x)*d[1]-(c.y-o.y)*d[0])/f;n.off=Math.hypot(e-(o.x+u[0]*r),t-(o.y+u[1]*r))}}}function be(){setTimeout(()=>{G(y)?.focus(),G(y)?.select()},20)}function xe(e){if(!e)return;let t=b(),n=te(t,e,Ef(t));if(!n)return;let[r,i]=S(n.label[0],n.label[1]);B(g,{x:r,y:i,value:e.expr??M(e.value??0),c:e,draft:null},!0),be()}function Se(){let e=G(g);if(!e)return;let t=String(e.value).trim();try{let n=hd(t,X.scope);if(e.c)X.sketchApply(r=>{let i=r.constraints.find(t=>t.id===e.c.id);i&&(i.expr=t,i.value=n)});else if(e.draft){let r=e.draft;X.sketchApply(e=>{let i={id:og(e,`d`),type:r.type,refs:r.refs.slice(),expr:t,value:n,off:r.off};r.type===`distance`&&n<0&&(i.expr=String(Math.abs(n))),e.constraints.push(i)})}let r=X.solveInfo;r&&r.status===`conflict`&&X.toast(`That dimension conflicts with existing constraints. Undo (Ctrl+Z) or change the value.`,`error`)}catch(e){X.toast(`Invalid value: `+e.message,`error`);return}B(g,null),_=null}function I(){B(g,null),_=null,se()}function Ce(e,t){let n=u,[r,i]=C(e,t);if(n.kind===`label`){let e=b(),t=e.constraints.find(e=>e.id===n.id);if(!t)return;let a=Ef(e),o=e=>a.get(e);n.moved=!0;let s=t.off;if(t.type===`distance`){let e,n;if(t.refs.length===1){let r=o(t.refs[0]);e=o(r.a),n=o(r.b)}else e=o(t.refs[0]),n=o(t.refs[1]);if(e&&n&&n.x!==void 0){let t=n.x-e.x,a=n.y-e.y,o=Math.hypot(t,a)||1;s=((r-e.x)*-a+(i-e.y)*t)/o}}else if(t.type===`hdist`)s=i-Math.max(o(t.refs[0]).y,o(t.refs[1]).y);else if(t.type===`vdist`)s=r-Math.max(o(t.refs[0]).x,o(t.refs[1]).x);else if(t.type===`radius`||t.type===`diameter`){let e=o(t.refs[0]),n=e.type===`circle`?o(e.c):(()=>{let t=ep(a,e);return{x:t.cx,y:t.cy}})();s=Math.atan2(i-n.y,r-n.x)}t.off=s,X.touch({rebuild:!1})}else n.moved=!0,X.sketchLive(a=>{let o=Ef(a);if(n.kind===`point`){let a=o.get(n.id);if(a.fixed||a.ref)return null;let s=r,c=i;if(X.snapOn){let e=w();s=Math.round(r/e)*e,c=Math.round(i/e)*e}let l=O(e,t,{curves:!1,exclude:[n.id]});return l&&l.kind===`point`?(s=l.e.x,c=l.e.y,n.mergeTo=l.id):n.mergeTo=null,{drag:{id:n.id,x:s,y:c}}}let s=o.get(n.id),c=r-n.last[0],l=i-n.last[1];if(n.last=[r,i],s.type===`circle`){let e=o.get(s.c),t=Math.hypot(r-e.x,i-e.y);return n.mode===void 0&&(n.mode=Math.abs(Math.hypot(n.start[0]-e.x,n.start[1]-e.y)-s.r)<12/x().scale?`resize`:`move`),n.mode===`resize`?s.r=Math.max(.01,t):(e.x+=c,e.y+=l),{}}for(let e of wg(s)){let t=o.get(e);t&&!t.fixed&&!t.ref&&(t.x+=c,t.y+=l)}return{}}),se()}function we(){let e=X.sketchTool;e===`spline`&&s?.pts?.length>=2?he(!1):s||_?(s=null,_=null,B(v,N(e),!0),se()):e!==`select`&&(X.sketchTool=`select`)}function Te(e){if(X.mode!==`sketch`)return;let t=(e.target?.tagName||``).toLowerCase();if(t===`input`||t===`textarea`||t===`select`)return;if(e.key===` `){f=e.type===`keydown`;return}if(e.type!==`keydown`||e.ctrlKey||e.metaKey||e.altKey)return;let n=e.key;if(n===`Escape`){if(G(g)){I();return}s||_?(X.sketchTool===`spline`&&s?.pts?.length>=2?he(!1):(s=null,_=null,B(v,N(X.sketchTool),!0)),se()):X.sketchTool===`select`?X.sketchSel=[]:X.sketchTool=`select`,e.preventDefault();return}if(n===`Enter`&&X.sketchTool===`spline`&&s?.pts?.length>=2){he(!1),e.preventDefault();return}if(n===`Delete`||n===`Backspace`){L(),e.preventDefault();return}let r={l:`line`,r:`rect`,c:`circle`,a:`arc`,s:`spline`,p:`point`,d:`dim`,o:`slot`,g:`polygon`,f:`fillet`,v:`select`};r[n.toLowerCase()]&&(X.sketchTool=r[n.toLowerCase()],e.preventDefault())}function L(){let e=X.sketchSel;e.length&&(X.sketchApply(t=>{let n=e.filter(e=>t.constraints.some(t=>t.id===e));t.constraints=t.constraints.filter(e=>!n.includes(e.id)),bg(t,e.filter(e=>!n.includes(e)))}),X.sketchSel=[])}td(()=>(window.addEventListener(`keydown`,Te),window.addEventListener(`keyup`,Te),window.__sketchDelete=L,()=>{window.removeEventListener(`keydown`,Te),window.removeEventListener(`keyup`,Te)}));var Ee=wN(),R=V(Ee);wu(R,e=>r=e,()=>r);var et=U(R,2),tt=e=>{var t=CN(),n=V(t);fu(n),wu(n,e=>B(y,e),()=>G(y)),F(2),P(t),W((e,n)=>tu(t,`left:${e??``}px;top:${n??``}px`),[()=>Math.min(G(a).w-190,Math.max(4,G(g).x-80)),()=>Math.min(G(a).h-40,Math.max(4,G(g).y+16))]),lc(`submit`,t,e=>{e.preventDefault(),Se()}),K(`keydown`,n,e=>{e.key===`Escape`&&(e.stopPropagation(),I())}),yu(n,()=>G(g).value,e=>G(g).value=e),J(e,t)};nl(et,e=>{G(g)&&e(tt)});var nt=H(U(et,2),!0);P(Ee),wu(Ee,e=>n=e,()=>n),W(()=>Y(nt,G(v))),K(`pointerdown`,R,function(e){r.setPointerCapture?.(e.pointerId);let[t,n]=fe(e);if(e.button===1||e.button===2||f){l={x:e.clientX,y:e.clientY,cx:x().cx,cy:x().cy,moved:0,right:e.button===2};return}if(e.button!==0||G(g))return;let i=X.sketchTool;if(b()){if(i===`select`)return pe(e,t,n);me(i,t,n,e)}}),K(`pointermove`,R,function(e){let[t,n]=fe(e);if(B(o,{x:t,y:n,sx:0,sy:0},!0),l){let t=x(),n=e.clientX-l.x,r=e.clientY-l.y;l.moved=Math.max(l.moved,Math.abs(n)+Math.abs(r)),X.sketchView={...t,cx:l.cx-n/t.scale,cy:l.cy+r/t.scale};return}let i=X.sketchTool;if(u)return Ce(t,n);if(d){d.x1=t,d.y1=n,se();return}if(_&&_.stage===`place`){let[e,r]=C(t,n);ye(e,r)}if(i!==`select`)p=k(t,n,{allowCurve:i!==`dim`});else{let[e,r]=C(t,n);p={x:e,y:r,kind:`free`}}let a=i===`select`||i===`dim`||i===`fillet`?O(t,n,{curves:i!==`fillet`}):null,s=a?a.id:null;s!==c&&(c=s),r.style.cursor=i===`select`?a?`pointer`:`default`:`crosshair`,se()}),K(`pointerup`,R,function(e){if(r.releasePointerCapture?.(e.pointerId),l){let e=l;l=null,e.right&&e.moved<4&&we()}else if(u){let e=u;if(u=null,e.kind===`label`){e.moved&&X.touch({rebuild:!1});return}if(e.moved){if(e.mergeTo){let t=e.mergeTo;X.sketchApply(n=>pg(n,`coincident`,[e.id,t]))}else X.touch()}B(v,N(`select`),!0)}else if(d){let e=d;if(d=null,Math.abs(e.x1-e.x0)>4||Math.abs(e.y1-e.y0)>4){let t=b(),n=Ef(t),[r,i]=C(Math.min(e.x0,e.x1),Math.max(e.y0,e.y1)),[a,o]=C(Math.max(e.x0,e.x1),Math.min(e.y0,e.y1)),s=e=>e&&e.x>=r&&e.x<=a&&e.y>=i&&e.y<=o,c=[];for(let e of t.entities)if(!e.ref){if(e.type===`point`)s(e)&&c.push(e.id);else{let t=wg(e).map(e=>n.get(e));t.length&&t.every(s)&&c.push(e.id)}}X.sketchSel=e.add?[...new Set([...X.sketchSel,...c])]:c}se()}}),K(`dblclick`,R,function(e){let[t,n]=fe(e);if(X.sketchTool===`select`){for(let e of m)if(t>=e.x&&t<=e.x+e.w&&n>=e.y&&n<=e.y+e.h){xe(b().constraints.find(t=>t.id===e.id));return}}X.sketchTool===`spline`&&s&&s.pts.length>=2&&(s.pts.pop(),s.pts.length>=2&&he(!1))}),lc(`wheel`,R,function(e){e.preventDefault();let[t,n]=fe(e),r=x(),[i,o]=C(t,n),s=Math.exp(-e.deltaY*.0015),c=Math.max(.05,Math.min(500,r.scale*s));X.sketchView={...r,scale:c,cx:i-(t-G(a).w/2)/c,cy:o+(n-G(a).h/2)/c}}),K(`contextmenu`,R,e=>e.preventDefault()),J(e,Ee),it()}uc([`pointerdown`,`pointermove`,`pointerup`,`dblclick`,`contextmenu`,`keydown`]);async function EN(e,t){let n;try{n=new yj({canvas:document.createElement(`canvas`),antialias:!0,alpha:!0,preserveDrawingBuffer:!0})}catch{return}n.setSize(360,220,!1),n.setPixelRatio(1),n.setClearColor(0,0);for(let r of e){try{let e=fm(xm(r)),i=new v6;i.add(new gC(0xe8f1ff,3752527,1.2));let a=new iw(0xffffff,1.7);a.position.set(1,-1.4,1.8),i.add(a);let o=new ob;for(let t of e.bodies){let e=um(t.m).an,n=new h8;n.setAttribute(`position`,new Tb(e.flatPositions,3)),n.setAttribute(`normal`,new Tb(e.smoothNormals,3)),i.add(new Sx(n,new yS({color:t.color,roughness:.5,metalness:.12,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1})));let r=new h8;r.setAttribute(`position`,new Tb(e.edgeLines,3)),i.add(new _5(r,new a5({color:791579,transparent:!0,opacity:.8})));let a=t.m.boundingBox();o.expandByPoint(new Q(...a.min)),o.expandByPoint(new Q(...a.max))}let s=new tw(32,360/220,1,5e3);s.up.set(0,0,1);let c=o.getCenter(new Q),l=o.getSize(new Q).length();s.position.copy(c).add(new Q(1,-1.15,.9).normalize().multiplyScalar(l/2/Math.tan(32*Math.PI/360)*1.18)),s.lookAt(c),n.render(i,s),t(r,n.domElement.toDataURL(`image/png`),e.bodies.length),i.traverse(e=>{e.geometry?.dispose?.(),e.material?.dispose?.()}),pm(e)}catch(e){console.warn(`thumb failed`,r,e)}await new Promise(e=>setTimeout(e,20))}n.dispose(),n.forceContextLoss?.()}var eP=q(`<button data-testid="start-continue" class="svelte-14erc7o">Continue last session</button>`),tP=q(`<button class="svelte-14erc7o">Back to the model</button>`),nP=q(`<p class="loading svelte-14erc7o"> </p>`),rP=q(`<img class="svelte-14erc7o"/>`),iP=q(`<div class="ph svelte-14erc7o"><!></div>`),aP=q(`<button class="demo svelte-14erc7o"><div class="th svelte-14erc7o"><!></div> <b class="svelte-14erc7o"> </b> <span class="svelte-14erc7o"> </span></button>`),oP=q(`<br/><span class="warn svelte-14erc7o"> </span>`,1),sP=q(`<div role="dialog" aria-label="Start screen" tabindex="-1" data-testid="start-screen"><div class="card svelte-14erc7o"><div class="hero svelte-14erc7o"><!> <div><h1 class="svelte-14erc7o">Penguin CAD</h1> <p class="svelte-14erc7o">Parametric solid modelling in your browser. Sketch with live constraints, build features, change a parameter and watch the model rebuild.</p></div> <a class="suite svelte-14erc7o" href="../../">← Penguin Suite</a></div> <div class="actions svelte-14erc7o"><button class="primary svelte-14erc7o" data-testid="start-new"><!> New empty project</button> <button data-testid="start-open" class="svelte-14erc7o"><!> Open file…</button> <!> <!></div> <h2 class="svelte-14erc7o">Try a demo</h2> <!> <div class="grid svelte-14erc7o"></div> <p class="foot svelte-14erc7o">Tip: drop a <code class="svelte-14erc7o">.pcad</code> file anywhere on this page to open it. Press <kbd class="svelte-14erc7o">?</kbd> for keyboard shortcuts. <!></p></div></div>`);function cP(e,t){rt(t,!0);let n=pr({});td(()=>{let e=!0,t=setTimeout(()=>{X.ready&&e&&EN(X.demos.map(e=>e.id),(t,r)=>{e&&(n[t]=r)})},150);return()=>{e=!1,clearTimeout(t)}});let r=ar(!1);var i=sP(),a=V(i),o=V(a);Th(V(o),{size:64}),F(4),P(o);var s=U(o,2),c=V(s);Ch(V(c),{name:`sketch`,size:16}),F(),P(c);var l=U(c,2);Ch(V(l),{name:`folder`,size:16}),F(),P(l);var u=U(l,2),d=e=>{var t=eP();K(`click`,t,()=>X.continueAutosave()),J(e,t)};nl(u,e=>{X.hasAutosave&&e(d)});var f=U(u,2),p=e=>{var t=tP();K(`click`,t,()=>X.showStart=!1),J(e,t)};nl(f,e=>{(X.result||X.features.length)&&e(p)}),P(s);var m=U(s,4),h=e=>{var t=nP(),n=H(t,!0);W(()=>Y(n,X.kernelError?`The solid kernel failed to load: `+X.kernelError:`Loading the solid kernel (WebAssembly)…`)),J(e,t)};nl(m,e=>{X.ready||e(h)});var g=U(m,2);yl(g,21,()=>X.demos,dl,(e,t)=>{var r=aP(),i=V(r),a=V(i),o=e=>{var r=rP();W(()=>{hu(r,`src`,n[G(t).id]),hu(r,`alt`,G(t).title+` preview`)}),J(e,r)},s=e=>{var t=iP();Ch(V(t),{name:`body`,size:36}),P(t),J(e,t)};nl(a,e=>{n[G(t).id]?e(o):e(s,-1)}),P(i);var c=U(i,2),l=H(c,!0),u=H(U(c,2),!0);P(r),W(()=>{r.disabled=!X.ready,hu(r,`data-demo`,G(t).id),Y(l,G(t).title),Y(u,G(t).blurb)}),K(`click`,r,()=>X.loadDemo(G(t).id)),J(e,r)}),P(g);var _=U(g,2),v=U(V(_),5),y=e=>{var t=oP(),n=H(U(Cr(t)));W(()=>Y(n,`File access: ${X.fsa.reason??``}`)),J(e,t)};nl(v,e=>{X.fsa.ok||e(y)}),P(_),P(a),P(i),W(()=>El(i,1,rl([`start`,{over:G(r)}]),`svelte-14erc7o`)),lc(`dragover`,i,e=>{e.preventDefault(),B(r,!0)}),lc(`dragleave`,i,()=>B(r,!1)),lc(`drop`,i,async function(e){e.preventDefault(),B(r,!1);let t=e.dataTransfer?.files?.[0];t&&X.loadFromText(await t.text(),t.name)}),K(`click`,c,()=>X.newProject()),K(`click`,l,()=>X.openProject()),J(e,i),it()}uc([`click`]);var lP=q(`<div class="r svelte-1hcf2dd"><kbd class="svelte-1hcf2dd"> </kbd><span> </span></div>`),uP=q(`<section><h3 class="svelte-1hcf2dd"> </h3> <!></section>`),dP=q(`<h2 class="svelte-1hcf2dd">Keyboard shortcuts</h2> <div class="cols svelte-1hcf2dd"></div>`,1),fP=q(`This browser context supports the File System Access API: <b>Save</b> writes straight to the file you pick.`,1),pP=q(`<h2 class="svelte-1hcf2dd">About Penguin CAD</h2> <p class="svelte-1hcf2dd">Penguin CAD is a parametric solid modeller that runs entirely in your browser. Geometry is computed by the <b>manifold</b> kernel (WebAssembly, bundled with the app) and drawn with three.js. Nothing is uploaded anywhere.</p> <h3 class="svelte-1hcf2dd">Where your files go</h3> <p class="svelte-1hcf2dd"><!></p> <p class="svelte-1hcf2dd">Your work is also autosaved in this browser (localStorage) so you can use <b>Continue last session</b> on the start screen. Projects are plain JSON (<code class="svelte-1hcf2dd">.pcad</code>).</p> <h3 class="svelte-1hcf2dd">Exports</h3> <p class="svelte-1hcf2dd">STL, OBJ and STEP (faceted B-rep — the kernel is mesh-based, so STEP carries triangulated/merged planar faces, not analytic surfaces) for the solid; SVG and DXF for sketches.</p> <h3 class="svelte-1hcf2dd">Fillets &amp; chamfers</h3> <p class="svelte-1hcf2dd">Applied to sharp edges between flat or smoothly curved faces by sweeping a cutter along the selected edge chain. Edges are stored by position, so they follow parametric changes.</p>`,1),mP=q(`<div class="back svelte-1hcf2dd" role="presentation"><div class="dlg svelte-1hcf2dd" role="dialog" aria-modal="true" tabindex="-1"><button class="close svelte-1hcf2dd" aria-label="Close">✕</button> <!></div></div>`);function hP(e,t){rt(t,!0);let n=[[`General`,[[`Ctrl+Z`,`Undo`],[`Ctrl+Shift+Z / Ctrl+Y`,`Redo`],[`Ctrl+S`,`Save project`],[`Ctrl+Shift+S`,`Save as…`],[`Ctrl+O`,`Open project`],[`Ctrl+N`,`New project`],[`?`,`This help`],[`Esc`,`Cancel tool / pick / close`]]],[`Model`,[[`E`,`Extrude`],[`C`,`Cut-extrude`],[`R`,`Revolve`],[`F / H`,`Fillet / Chamfer`],[`P`,`Linear pattern`],[`M`,`Measure`],[`X`,`Section plane on/off`],[`Del`,`Delete selected feature`],[`Enter`,`Edit selected sketch`]]],[`Views`,[[`1 2 3`,`Front · Back · Left`],[`4 5 6`,`Right · Top · Bottom`],[`7`,`Isometric`],[`Z`,`Fit all`],[`O`,`Orthographic ⇄ perspective`],[`Left drag / right drag`,`Orbit / pan (wheel zooms)`]]],[`Sketch`,[[`L R C A S`,`Line · Rectangle · Circle · Arc · Spline`],[`O G P F`,`Slot · Polygon · Point · Corner fillet`],[`D`,`Dimension (click geometry, click to place, type value)`],[`V / Esc`,`Select tool`],[`Del`,`Delete selection`],[`Shift+click`,`Add to selection`],[`Space or middle drag`,`Pan`],[`Ctrl+Enter`,`Finish sketch`]]]];var r=Sc(),i=Cr(r),a=e=>{var t=mP(),r=V(t),i=V(r),a=U(i,2),o=e=>{var t=dP(),r=U(Cr(t),2);yl(r,21,()=>n,dl,(e,t)=>{let n=ut(()=>h(G(t),2)),r=()=>G(n)[0],i=()=>G(n)[1];var a=uP(),o=V(a),s=H(o,!0);yl(U(o,2),17,i,dl,(e,t)=>{let n=ut(()=>h(G(t),2)),r=()=>G(n)[0],i=()=>G(n)[1];var a=lP(),o=V(a),s=H(o,!0),c=H(U(o),!0);P(a),W(()=>{Y(s,r()),Y(c,i())}),J(e,a)}),P(a),W(()=>Y(s,r())),J(e,a)}),P(r),J(e,t)},s=e=>{var t=pP(),n=U(Cr(t),6),r=V(n),i=e=>{var t=fP();F(2),J(e,t)},a=e=>{var t=xc();W(()=>Y(t,X.fsa.reason)),J(e,t)};nl(r,e=>{X.fsa.ok?e(i):e(a,-1)}),P(n),F(10),J(e,t)};nl(a,e=>{X.dialog===`shortcuts`?e(o):e(s,-1)}),P(r),P(t),W(()=>hu(r,`aria-label`,X.dialog===`shortcuts`?`Keyboard shortcuts`:`About`)),K(`click`,t,()=>X.dialog=null),K(`click`,r,e=>e.stopPropagation()),K(`keydown`,r,e=>{e.key===`Escape`&&(X.dialog=null)}),K(`click`,i,()=>X.dialog=null),J(e,t)};nl(i,e=>{X.dialog&&e(a)}),J(e,r),it()}uc([`click`,`keydown`]);var gP=q(`<button> </button>`),_P=q(`<div class="section svelte-1n46o8q" data-testid="section-panel"><b class="svelte-1n46o8q">Section plane</b> <div class="axes svelte-1n46o8q"><!> <button title="Flip the kept side">Flip</button></div> <input type="range" aria-label="Section offset" step="0.1" class="svelte-1n46o8q"/> <span class="val svelte-1n46o8q"> </span> <button class="x svelte-1n46o8q" aria-label="Close section">✕</button></div>`),vP=q(`<div class="busy svelte-1n46o8q">rebuilding…</div>`),yP=q(`<div class="modebadge svelte-1n46o8q"> </div>`),bP=q(`<span> </span>`),xP=q(`<span class="fsa svelte-1n46o8q">files: download mode</span>`),SP=q(`<span class="fsa ok svelte-1n46o8q">files: direct save</span>`),CP=q(`<div role="status"> </div>`),wP=q(`<div class="app svelte-1n46o8q"><!> <!> <div class="main svelte-1n46o8q"><aside class="left svelte-1n46o8q"><!></aside> <section class="center svelte-1n46o8q" data-testid="center"><!> <!> <!> <!> <!></section> <aside class="right svelte-1n46o8q"><!></aside></div> <footer class="status svelte-1n46o8q"><span> </span> <!> <!> <span class="grow svelte-1n46o8q"></span> <!> <span> </span></footer></div> <!> <!> <div class="toasts svelte-1n46o8q" aria-live="polite" data-testid="toasts"></div>`,1);uc([`click`,`input`]),function(e,t){return Tc(e,t)}(function(e,t){rt(t,!0),td(()=>{X.init()});function n(e){let t=(e.target?.tagName||``).toLowerCase();return t===`input`||t===`textarea`||t===`select`||e.target?.isContentEditable}let r=z(()=>{let e=X.stats,t={X:0,Y:1,Z:2}[X.section.axis];return e?[Math.floor(e.min[t]-1),Math.ceil(e.max[t]+1)]:[-50,50]}),i=e=>(Math.round(e*10)/10).toLocaleString(),a=z(()=>{X.resultRev;let e=X.result;if(!e)return X.kernelError?`Kernel failed to load`:`Loading kernel…`;let t=Object.values(e.status).filter(e=>e.state===`error`).length;return`${e.bodies.length} bod${e.bodies.length===1?`y`:`ies`} · rebuilt in ${Math.round(X.buildMs)} ms${t?` · ${t} feature error${t>1?`s`:``}`:``}`});var o=wP();lc(`keydown`,gr,function(e){let t=e.ctrlKey||e.metaKey,r=e.key;if(t&&!e.altKey){let t=r.toLowerCase();if(t===`z`){n(e)&&e.target.type!==`checkbox`&&e.target.dataset?.global,e.preventDefault(),e.shiftKey?X.redo():X.undo();return}if(t===`y`){e.preventDefault(),X.redo();return}if(t===`s`){e.preventDefault(),X.saveProject(e.shiftKey);return}if(t===`o`){e.preventDefault(),X.openProject();return}if(t===`n`){e.preventDefault(),X.newProject();return}r===`Enter`&&X.mode===`sketch`&&(e.preventDefault(),X.exitSketch());return}if(n(e)||X.showStart)return;if(r===`Escape`){if(X.dialog){X.dialog=null;return}X.pick&&(X.cancelPick(),X.measure={pts:[],text:``});return}if(r===`?`){X.dialog=`shortcuts`;return}if(X.mode===`sketch`)return;let i=r.toLowerCase(),a={1:`front`,2:`back`,3:`left`,4:`right`,5:`top`,6:`bottom`,7:`iso`};if(a[r])X.view(a[r]);else{switch(i){case`e`:X.addExtrude();break;case`c`:X.addExtrude(`cut`);break;case`r`:X.addRevolve();break;case`f`:X.addFillet(`fillet`);break;case`h`:X.addFillet(`chamfer`);break;case`p`:X.addPattern(`linear`);break;case`m`:X.toggleMeasure();break;case`x`:X.toggleSection();break;case`z`:X.view(`fit`);break;case`o`:X.viewOpts.ortho=!X.viewOpts.ortho;break;case`delete`:case`backspace`:X.selId&&X.deleteFeature(X.selId);break;case`enter`:{let e=X.selected;e&&e.type===`sketch`&&X.enterSketch(e.id);break}default:return}e.preventDefault()}});var s=Cr(o),c=V(s);ag(c,{});var l=U(c,2);s_(l,{});var u=U(l,2),d=V(u);i1(V(d),{}),P(d);var f=U(d,2),p=V(f);SN(p,{});var m=U(p,2),h=e=>{TN(e,{})};nl(m,e=>{X.mode===`sketch`&&e(h)});var g=U(m,2),_=e=>{var t=_P(),n=U(V(t),2),a=V(n);yl(a,16,()=>[`X`,`Y`,`Z`],dl,(e,t)=>{var n=gP(),r=H(n,!0);W(()=>{El(n,1,rl([{on:X.section.axis===t}]),`svelte-1n46o8q`),Y(r,t)}),K(`click`,n,()=>function(e){let t=X.stats,n={X:0,Y:1,Z:2}[e];X.section={...X.section,axis:e,offset:t?+((t.min[n]+t.max[n])/2).toFixed(2):0}}(t)),J(e,n)});var o=U(a,2);P(n);var s=U(n,2);fu(s);var c=U(s,2),l=H(c),u=U(c,2);P(t),W(e=>{El(o,1,rl([{on:X.section.flip}]),`svelte-1n46o8q`),hu(s,`min`,G(r)[0]),hu(s,`max`,G(r)[1]),pu(s,X.section.offset),Y(l,`${X.section.axis??``} = ${e??``} mm`)},[()=>i(X.section.offset)]),K(`click`,o,()=>X.section={...X.section,flip:!X.section.flip}),K(`input`,s,e=>X.section={...X.section,offset:+e.currentTarget.value}),K(`click`,u,()=>X.section={...X.section,on:!1}),J(e,t)};nl(g,e=>{X.section.on&&X.mode!==`sketch`&&e(_)});var v=U(g,2),y=e=>{J(e,vP())};nl(v,e=>{X.building&&e(y)});var b=U(v,2),x=e=>{var t=yP(),n=H(t);W(()=>Y(n,`Sketch mode · ${X.sketch?.name??``}`)),J(e,t)};nl(b,e=>{X.mode===`sketch`&&e(x)}),P(f);var S=U(f,2),C=V(S),w=e=>{o0(e,{})},T=e=>{E1(e,{})};nl(C,e=>{X.mode===`sketch`?e(w):e(T,-1)}),P(S),P(u);var E=U(u,2),D=V(E),O=H(D,!0),k=U(D,2),A=e=>{var t=bP(),n=H(t);W((e,t)=>Y(n,`V ${e??``} cm³ · A ${t??``} cm²`),[()=>i(X.stats.vol/1e3),()=>i(X.stats.area/100)]),J(e,t)};nl(k,e=>{X.stats&&X.mode!==`sketch`&&e(A)});var j=U(k,2),ee=e=>{var t=bP(),n=H(t);W(()=>Y(n,`📄 ${X.fileName??``}`)),J(e,t)};nl(j,e=>{X.fileName&&e(ee)});var M=U(j,4),te=e=>{var t=xP();W(()=>hu(t,`title`,X.fsa.reason)),J(e,t)},ne=e=>{J(e,SP())};nl(M,e=>{X.fsa.ok?e(ne,-1):e(te)});var re=H(U(M,2));P(E),P(s);var ie=U(s,2),ae=e=>{cP(e,{})};nl(ie,e=>{X.showStart&&e(ae)});var oe=U(ie,2);hP(oe,{});var se=U(oe,2);yl(se,21,()=>X.toasts,e=>e.id,(e,t)=>{var n=CP(),r=H(n,!0);W(()=>{El(n,1,`toast ${G(t).kind??``}`,`svelte-1n46o8q`),Y(r,G(t).msg)}),J(e,n)}),P(se),W(()=>{hu(s,`data-mode`,X.mode),Y(O,G(a)),Y(re,`Undo ${X.undoN??``} · Redo ${X.redoN??``}`)}),J(e,o),it()},{target:document.getElementById(`app`)});export{cd as t};