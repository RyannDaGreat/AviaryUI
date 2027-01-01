(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n)}})();var e=Array.isArray,t=Array.prototype.indexOf,n=Array.prototype.includes,r=Array.from,i=Object.defineProperty,a=Object.getOwnPropertyDescriptor,o=Object.getOwnPropertyDescriptors,s=Object.prototype,c=Array.prototype,l=Object.getPrototypeOf,u=Object.isExtensible,d=Object.prototype.hasOwnProperty,f=()=>{};function p(e){return e()}function m(e){for(var t=0;t<e.length;t++)e[t]()}function h(){var e,t;return{promise:new Promise((n,r)=>{e=n,t=r}),resolve:e,reject:t}}function g(e,t){if(Array.isArray(e))return e;if(t===void 0)return Array.from(e);if(!(Symbol.iterator in Object(e))){let n=Math.min(t,e.length);return Array.from({length:n},(t,n)=>e[n])}let n=[];for(let r of e)if(n.push(r),n.length===t)break;return n}var _=1<<24,v=2048,y=4096,b=8192,x=16384,S=32768,C=1<<25,ee=65536,te=1<<19,ne=1<<28,re=1<<21,ie=1<<22,ae=1<<23,oe=1<<26,se=Symbol(`$state`),ce=Symbol(`component`),le=Symbol(`legacy props`),ue=Symbol(`attributes`),de=Symbol(`class`),fe=Symbol(`style`),pe=Symbol(`text`),me=Symbol(`form reset`),he=!!globalThis.document?.contentType&&globalThis.document.contentType.includes(`xml`),ge={},_e=Symbol(`uninitialized`),et=`http://www.w3.org/2000/svg`,tt=`http://www.w3.org/1998/Math/MathML`;function nt(e){console.warn(`https://svelte.dev/e/hydration_mismatch`)}function rt(e){console.warn(`https://svelte.dev/e/svelte_boundary_reset_noop`)}var w=!1;function it(e){w=e}var at=!1;function ot(e){at=e}var T;function st(e){if(e===null)throw nt(),ge;return T=e}function ct(){return st(co(T))}function E(e){if(w){if(co(T)!==null)throw nt(),ge;T=e}}function lt(e=1){if(w){for(var t=e,n=T;t--;)n=co(n);T=n}}function ut(e=!0){for(var t=0,n=T;;){if(_o(n)===8){var r=os(n)??``;if(r===`]`){if(t===0)return n;--t}else(r===`[`||r===`[!`||r.startsWith(`[?`)||r[0]===`[`&&!isNaN(Number(r.slice(1))))&&(t+=1)}var i=co(n);e&&as(n),n=i}}function dt(e){if(!e||_o(e)!==8)throw nt(),ge;return os(e)??``}function ft(e){return e===this.v}function pt(e){return!function(e,t){return e==e?e!==t||typeof e==`object`&&!!e||typeof e==`function`:t==t}(e,this.v)}function mt(e){throw Error(`https://svelte.dev/e/effect_update_depth_exceeded`)}function ht(e){throw Error(`https://svelte.dev/e/invalid_bundler_config`)}function gt(e){throw Error(`https://svelte.dev/e/svelte_boundary_reset_onerror`)}var _t=!1,en=[];function tn(){var e=en;en=[],m(e)}function nn(e){if(en.length===0&&!hr){var t=en;queueMicrotask(()=>{t===en&&tn()})}en.push(e)}function rn(){for(;en.length>0;)tn()}var an=~(v|y);function on(e,t){e.f=e.f&an|t}function sn(e){e.f&512||e.edges===null?on(e,0):on(e,y)}var D=null;function cn(e){D=e}function ln(e,t=!1,n){D={p:D,i:!1,c:null,e:null,s:e,x:null,r:R,l:_t&&!t?{s:null,u:null,$:[]}:null}}function un(e){var t=D,n=t.e;if(n!==null){t.e=null;for(var r of n)ic(r)}return e!==void 0&&(t.x=e),t.i=!0,D=t.p,dn(e)}function dn(e={}){return i(e,ce,{value:!0}),e}function fn(){return!_t||D!==null&&D.l===null}var pn=null;function mn(e){for(;e.merged!==null;)e=e.merged;return e}function hn(e){var t=2|v;return R!==null&&(R.f|=te),{ctx:D,deps:null,dv:null,edges:null,effects:null,equals:ft,f:t,fn:e,reactions:null,mv:0,rv:0,v:_e,wv:0,parent:R,ac:null}}function gn(e){let t=hn(e);return au(t),t}function _n(e){let t=hn(e);return t.equals=pt,t}function er(e){var t=e.effects;if(t!==null){e.effects=null;for(var n=0;n<t.length;n+=1)gc(t[n])}}function tr(e){var t=R,n=e.parent;if(!ml&&n!==null&&e.v!==_e&&n.f&24576)return console.warn(`https://svelte.dev/e/derived_inert`),sn(e),e.v;ru(n);try{return er(e),md(e)}finally{ru(t)}}function nr(e){var t=e;if(dd(t)){var n=pr?.records,r=n?.get(t),i=r===void 0?null:ld(t);if(r!==void 0&&od(r.deps,r.dv,i)){if(ud(i))return;n.delete(t),nf(t,r)}else tr(t)}}function rr(e){return e}function ir(e){if(e.effects!==null)for(let t of e.effects)t.teardown&&t.fn!==null&&lf(t)}var ar=null,or=null,O=null,sr=null,k=null;function cr(e){k=e}function lr(e){var t=k={reverted_values:new Map(k?.reverted_values),derived_cache:null,parent:k};for(let[n,r]of e??[])t.reverted_values.set(n,r);return t}function ur(e,t){for(var n=k;n!==null;n=n.parent){var r=n.reverted_values;if(t!==void 0){var i=r.get(e);if(i===void 0||i.v===dr(e))continue;r.set(t,{v:t.v,wv:id(),e:!1,assigned:!1})}r.delete(e),n.derived_cache?.clear()}}var A=null;function dr(e){return(A?.get(e)??e).v}var fr=null,pr=null,mr=null,hr=!1,gr=null,_r=null,ei=0,ti=0;function ni(){return++ti}var ri=1,ii=null,ai=0,oi=[],si=[],ci=class e{id=ri++;started=!1;linked=!0;prev=null;next=null;async_deriveds=null;current=new Map;previous=new Map;records=null;folded=[];#e=null;#t=null;#n=null;#r=[];#i=null;#a=null;#o=[];#s=null;#c=null;is_fork=!1;merged=null;merge_requests=null;constructor(){or===null?ar=or=this:(or.next=this,this.prev=or),or=this}#l(){return!1}#u(e){if(this.#s?.has(e))return!0;if(this.#c?.has(e))return!1;if(e.f&268435456)return!0;for(var t=this.folded.length-1;t>=0;t--){var n=this.folded[t];if(n.#s?.has(e))return!0;if(n.#c?.has(e))return!1}return!1}is_skipped(e){for(var t=e;t!==null;t=t.parent)if(this.#u(t))return!0;return!1}is_blocked_by(e,t=null){return!1}is_boundary_ready(e){return!0}skip_effect(e){(this.#s??=new Set).add(e),this.#c?.delete(e)}unskip_effect(e){(this.#s?.delete(e)||!this.#c?.has(e)&&e.f&268435456)&&this.revalidate_branch(e),(this.#c??=new Set).add(e)}get has_skipped_branches(){return this.#s!==null&&this.#s.size>0}unskip_new_effect(e){(this.#c??=new Set).add(e)}revalidate_branch(e){for(var t=e.first;t!==null;t=t.next){var n=t.f;!(n&24576)&&!this.#u(t)&&(!(n&131168)&&t.fn!==null&&this.schedule(t,y),this.revalidate_branch(t))}}#d(e){var t=[];for(let i of this.#o)if(!(i.f&24576||!(i.f&6144))){for(var n=i,r=!1;n.parent!==null;)if((n=n.parent).f&96){if(n.wv===e){r=!0;break}n.wv=e}r||t.push(n)}return this.#o=[],t}#f(){for(var e=this;e!==null;)e=e.#p()}#p(){if(O=sr=this,this.#n!==null&&this.#r.length>0){for(let e of this.#r){var t=this.#n.get(e)??0;t<=1?this.#n.delete(e):this.#n.set(e,t-1)}this.#r.length=0}if(k?.derived_cache?.clear(),this.started=!0,ii=this.id,this.#a!==null){for(let[e,t]of this.#a)this.#x(e,t);this.#a.clear()}this.activate();var n=gr=[],r=[],i=_r=[];for(ai+1;this.#o.length>0;){ei++>1e3&&(this.#C(),di());var a=++ai,o=this.#d(a);oi.push(o),si.push(a);try{for(let e=0;e<o.length;e++){var s=o[e];s.f&16384||this.#m(s,n,r,a)}}catch(e){let t=this.#l();if(t)this.#y(r),this.#y(n),this.#y(this.#o),this.#y(i);else{for(let e of this.#o)on(e,0);for(let e of i)on(e,0)}this.#o=[];for(let e of o)oa(e,0);throw t||this.discard(),e}finally{oi.pop(),si.pop()}if(this.#o.length>0){for(let e of r)this.#o.push(e);for(let e of n)this.#o.push(e);r.length=0,n.length=0}}if(O=null,i.length>0){var c=e.ensure();for(let e of i)e.f&6144&&c.schedule(e,y)}if(_r=gr=null,this.merge_requests!==null&&this.merge_requests.size>0){let e=Array.from(this.merge_requests,mn).filter(e=>e!==this&&e.linked&&!e.is_fork).sort((e,t)=>e.id-t.id);if(this.merge_requests.clear(),e.length>0){this.#y(r),this.#y(n);for(var l=this,u=e.length;u--;){var d=e[u];d!==l&&(d.#_(l),l=d)}return l}}let f=this.#h();if(f)return this.#y(r),this.#y(n),f.#_(this),f;this.#S(!0),this.#b(this.#e);var p=fi,m=pi;try{fi=!0,_i(n,_i(r))}finally{fi=p,pi=m}this.#i?.resolve();var h=O;if(this.#n?.size||this.#o.length!==0&&h===null||this.#C(),h!==null&&k!==null)for(let[e,t]of k.reverted_values)h.previous.get(e)?.wv!==t.wv&&k.reverted_values.delete(e);return h}#m(e,t,n,r){e.wv=r-1;for(var i=e.first;i!==null;){var a=i.f,o=!!(a&96);if(!(o&&i.wv<r||a&139264||this.#u(i))&&i.fn!==null){o?a&64&&(i.wv=r-1):a&4?t.push(i):a&1048576?n.push(i):dd(i)&&lf(i);var s=i.first;if(s!==null){i=s;continue}}for(;i!==null;){var c=i.next;if(c!==null){i=c;break}i=i.parent}}}#h(){for(var e=this.prev;e!==null;e=e.prev)if(!e.is_fork&&this.#g(e))return e;return null}#g(e){for(let t of this.current.keys())if(e.current.has(t))return!0;return!1}#_(e){if(e.merge_requests!==null){for(let t of e.merge_requests)(this.merge_requests??=new Set).add(t);e.merge_requests.clear()}for(let[t,n]of e.current){if(!this.previous.has(t)){let n=e.previous.get(t);n&&this.previous.set(t,n)}this.current.set(t,n)}for(let[t,n]of e.records??[])t.f&16||(this.records?.get(t),(this.records??=new Map).set(t,n),e.records?.delete(t));if(e.#r.length>0){for(let t of e.#r)this.#r.push(t);e.#r.length=0}if(e.#a!==null){for(let[t,n]of e.#a)this.#v(t,n);e.#a.clear()}let t=()=>e.discard();this.oncommit(t),this.ondiscard(t),e.merged=this,e.#C()}#v(e,t){(t===2048||this.#a?.get(e)!==2048)&&(this.#a??=new Map).set(e,t)}#y(e){for(var t=0;t<e.length;t+=1){var n=e[t],r=n.f&(v|y);r!==0&&(this.#v(n,n.dv===null?y:r),on(n,0))}}capture(e,t,n,r=!1,i=null){var a=this.previous.get(e),o=ea(this,e);a===void 0&&((a=o?.previous.get(e))!==void 0||e.v===_e&&e.f&4194306||(a={v:e.v,wv:e.wv,e:(e.f&ae)!==0,assigned:(e.f&oe)!==0}),a!==void 0&&this.previous.set(e,a)),ml?ur(e):a!==void 0&&(k?.reverted_values.set(e,a),k?.derived_cache?.clear());var s={v:t,wv:n?e.wv:id(),e:r,assigned:!!(e.f&2),async:(e.f&ie)!==0};this.current.set(e,s),fi&&(pi??=new Set).add(e),A?.set(e,s),n&&nd(),fr?.delete(e),!this.is_fork&&o!==null&&o.previous.set(e,s),!this.is_fork&&!n&&o===null&&ta(e,s),n||(ti++,this.mark(e,v,i))}deactivate(){O=sr=pr=null}flush(){var e=lr(this.previous);try{this.#f()}finally{ei=0,_r=gr=mr=null,k=e.parent,this.deactivate()}}discard(){this.#b(this.#t),this.#C(),this.#i?.resolve()}commit_writes(){}increment(e){}decrement(e){}oncommit(e){(this.#e??=new Map).set(e,hi?.size?hi:null)}ondiscard(e){(this.#t??=new Map).set(e,hi?.size?hi:null)}#b(e){e!==null&&e.size!==0&&(hf(()=>{for(let[n,r]of e)if(r===null)n(this);else{var t=lr();for(let[e,n]of r)t.reverted_values.has(e)&&t.reverted_values.set(e,n);try{n(this)}finally{k=t.parent}}}),e.clear())}settled(){return(this.#i??=h()).promise}static ensure(){if(O===null){let t=O=new e;sr===null&&!hr&&nn(()=>{t.started||t.flush()})}return O}activate(){O=this,pr=this,ii!==this.id&&(ii=null)}with_view(e){return pr===this?e():aa(()=>(this.activate(),e()))}get_record(e){return this.records?.get(e)}mark(e,t,n=null){var r=e.reactions;if(r!==null)for(var i=fn(),a=r.length,o=0;o<a;o++){var s=r[o],c=s.f;if(i||s!==R){var l=(c&v)===0;if(ac&&c&131072){if(!this.is_fork){l&&on(s,t);var u=s;na.size===0&&nn(ra),na.set(u,this)}}else if(c&2){l&&on(s,t);var d=s;fr?.delete(d),d.mv!==ti&&(d.mv=ti,this.mark(d,y,n))}else if(l){var f=s;c&16&&mi!==null&&(on(f,t),mi.add(f)),n===null?this.schedule(f,t):(on(f,t),n.push(f))}}}}schedule(e,t){mr=e,sr===this||!this.started&&!this.is_fork&&e===L||!this.started&&!this.is_fork&&this.prev===null&&this.next===null&&pr===null?this.#x(e,t):(e.f&2097152||(t=y),this.#v(e,t))}#x(e,t){e.f&2048||on(e,t),this.#o.push(e)}#S(e=!1){var t=this.records;if(t!==null){this.records=null;for(let[n,r]of t)n.f&16386||(e&&nf(n,r),af(n))}}#C(){if(this.linked){var e=this.prev,t=this.next;e===null?ar=t:e.next=t,t===null?or=e:t.prev=e,this.linked=!1,this.#S()}}};function li(e){return ui(e)}function ui(e){var t=hr,n=pr===O?null:pr;hr=!0;try{var r;for(e&&(ui(),r=e());;){if(rn(),O===null)return r;O.flush()}}finally{hr=t,pr=n}}function di(){try{mt()}catch(e){_s(e,mr)}}var fi=!1,pi=null,mi=null,hi=null;function gi(e){if((e.f&32772)!=4)return!1;for(var t=e.b;t!==null;t=t.parent)if(t.is_pending)return t.defer_effect(e),!0;return!1}function _i(e,t=null){var n=e.length;if(n===0)return t;for(var r=0;r<n;){var i=e[r++];if(!(i.f&24576)&&!O?.is_skipped(i)&&!gi(i)&&dd(i)){mi=new Set;var a=cu;if(lf(i),i.edges===null&&i.first===null&&i.nodes===null&&i.teardown===null&&i.ac===null&&el(i),mi?.size>0){var o=k;t!==null&&lr(t);var s=hi;hi=new Map(t);try{for(let e of mi){if(e.f&24576||O?.is_skipped(e))continue;let t=[e],n=e.parent;for(;n!==null;)mi.has(n)&&(mi.delete(n),t.push(n)),n=n.parent;for(let e=t.length-1;e>=0;e--){let n=t[e];n.f&24576||O?.is_skipped(n)||lf(n)}}}finally{hi=s,mi?.clear(),k=o}}if(cu!==a&&O!==null&&pi!==null)for(let e of pi){var c=O.current.get(e);c!==void 0&&c.wv>a&&(t??=new Map).set(e,c)}}pi?.clear()}return mi=null,t}function ea(e,t){for(var n=e.next;n!==null&&(n.is_fork||!n.current.has(t));)n=n.next;return n}function ta(e,t){nd(),e.v=t.v,e.wv=t.wv,e.f=t.e?e.f|ae:e.f&~ae,e.f&2&&(e.f|=oe,sn(e))}var na=new Map;function ra(){li(()=>{let e=na;na=new Map;for(let[t,n]of e){let e=ia.get(t);t.f&16384||!(t.f&10240)&&(t.f&4096||on(t,y),dd(t)===!1)||ma(e)}})}var ia=new WeakMap;function aa(e){var t=pr;pr=null;try{return e()}finally{pr=t}}function oa(e,t){if(!(t!==0&&e.f&32&&e.wv<t)){on(e,0);for(var n=e.first;n!==null;)oa(n,t),n=n.next}}function sa(e,t){return{f:0,v:e,reactions:null,equals:ft,rv:0,wv:0}}function j(e,t){let n=sa(e,t);return au(n),n}function ca(e,t=!1,n=!0){let r=sa(e);return t||(r.equals=pt),_t&&n&&D!==null&&D.l!==null&&(D.l.s??=[]).push(r),r}function la(e){if(L!==null){var t=L.f;(t&131072||!tu&&t&4194322)&&fn()&&(iu===null||!iu.has(e))&&function(e){throw Error(`https://svelte.dev/e/state_unsafe_mutation`)}()}}function M(e,t,n=!1){return la(e),ua(e,t,n)}function ua(e,t,n=!1){return fa(e,n?_a(t):t,_r)}function da(e,t){return la(e),fa(e,t,_r)}function fa(e,t,n=null){var r=e.equals(t)&&!(e.f&8388608),i=A?.get(e);if(!r||i!==void 0&&(i.e||!e.equals.call(i,t))){var a=ci.ensure();(e.f&67110914)==2050&&tr(e),a.capture(e,t,r,!1,n),fn()&&R!==null&&!(R.f&6240)&&function(e){eu!==null&&(su??=[]).push(e)}(e)}else ml&&ur(e);return t}function pa(e,t=1){var n=B(e),r=t===1?n++:n--;return da(e,n),r}function ma(e){da(e,e.v+1)}function ha(e){ua(e,e.v+1)}function ga(e){return((ml&&e.wv<=hl?k?.reverted_values.get(e):void 0)??A?.get(e)??e).v}function _a(t){if(typeof t!=`object`||!t||se in t||ce in t)return t;let n=l(t);if(n!==s&&n!==c)return t;var r=new Map,i=e(t),o=j(0),f=null,p=mu,m=e=>{if(mu===p)return e();var t=L,n=mu;nu(null),hu(p);var r=e();return nu(t),hu(n),r},h=t;i&&r.set(`length`,j(t.length,f));var g=(e,t)=>m(()=>{var e=t?.writable?t.value:_e,n=j(e,f);try{n.v=_a(e)}catch{}return n});return new Proxy(h,{defineProperty(e,t,n){`value`in n&&n.configurable!==!1&&n.enumerable!==!1&&n.writable!==!1||function(e){throw Error(`https://svelte.dev/e/state_descriptors_fixed`)}(),la(o);var i=r.get(t);return i===void 0?m(()=>{var e=j(n.value,f);return r.set(t,e),e}):ua(i,n.value,!0),!0},deleteProperty(e,t){la(o);var n=r.get(t);if(n===void 0){var i=a(e,t);if(i===void 0)return!0;n=g(t,i),r.set(t,n)}else if(dr(n)===_e)return ml&&ur(n,o),!0;return ua(n,_e),ha(o),!0},get(e,i,o){if(i===se)return t;var s=r.get(i);if(s===void 0){var c=i in e,l=c?a(e,i):void 0;(!c||l?.writable||!l&&L!==null)&&(s=m(()=>j(l?_a(e[i]):_e,f)),r.set(i,s))}if(s!==void 0){var u=B(s);return u===_e?Reflect.get(n,i,o):u}return Reflect.get(e,i,o)},getOwnPropertyDescriptor(e,t){this.has?.(e,t);var n=Reflect.getOwnPropertyDescriptor(e,t),i=r.get(t);if(i===void 0&&n===void 0&&L!==null&&(i=g(t,n),r.set(t,i)),i!==void 0){var a=B(i);if(a===_e)return;if(n&&`value`in n)n.value=a;else return{enumerable:!0,configurable:!0,value:a,writable:!0}}return n},has(e,t){if(t===se)return!0;var i=r.get(t),o=i===void 0&&Reflect.has(e,t);return i!==void 0||(R!==null||L!==null)&&(!o||a(e,t)?.writable)?(i===void 0&&(i=m(()=>j(o?_a(e[t]):_e,f)),r.set(t,i)),B(i)!==_e||t in n):o},set(e,t,c,l){la(o);var d=r.get(t),f=a(e,t),p=d===void 0?f!==void 0:dr(d)!==_e;if(!p&&f===void 0&&t in e&&(!(a(n,t)??a(s,t))?.writable||!u(e)))return!0;if(i&&t===`length`)for(var h=c;h<dr(d);h+=1){var _=r.get(h+``);_===void 0&&h in e&&(_=g(h+``,a(e,h)),r.set(h+``,_)),_!==void 0&&ua(_,_e)}if(d===void 0)(!p||f?.writable)&&(d=g(t,f),ua(d,_a(c)),r.set(t,d));else{var v=m(()=>_a(c));ua(d,v)}if(f?.set&&f.set.call(l,c),!p){if(i&&typeof t==`string`){var y=r.get(`length`),b=Number(t);Number.isInteger(b)&&b>=dr(y)&&ua(y,b+1)}ha(o)}return!0},ownKeys(e){B(o);var t=Reflect.ownKeys(e).filter(e=>{var t=r.get(e);return t===void 0||ga(t)!==_e});for(var[n,i]of r)ga(i)!==_e&&!d.call(e,n)&&t.push(n);return t},setPrototypeOf(){(function(e){throw Error(`https://svelte.dev/e/state_prototype_fixed`)})()}})}function eo(e){try{if(typeof e==`object`&&e&&se in e)return e[se]}catch{}return e}function to(e,t){return Object.is(eo(e),eo(t))}var no,ro=ht,io=ht;function ao(){return document.createTextNode(``)}function oo(){return document.createTextNode(``)}function so(e){return ro.call(e)}function co(e){return io.call(e)}function N(e,t){if(!w)return so(e);var n=so(T);if(n===null)n=rs(T,ao());else if(t&&_o(n)!==3){var r=ao();return is(n,r),st(r),r}return t&&go(n),st(n),n}function lo(e,t=!1){if(!w){var n=so(e);return n instanceof Comment&&os(n)===``?co(n):n}if(t){if(_o(T)!==3){var r=ao();return T&&is(T,r),st(r),r}go(T)}return T}function P(e,t=!1){if(!w)return so(e);var n=N(e,t);return E(e),n}function F(e,t=1,n=!1){let r=w?T:e;for(var i;t--;)i=r,r=co(r);if(!w)return r;if(n){if(_o(r)!==3){var a=ao();return r===null?i&&function(e,t){e.after(t)}(i,a):is(r,a),st(a),a}go(r)}return st(r),r}function uo(){return hi!==null&&(R.f&S)!==0}function fo(e,t,n){return t==null||t===`http://www.w3.org/1999/xhtml`?n?document.createElement(e,{is:n}):document.createElement(e):n?document.createElementNS(t,e,{is:n}):document.createElementNS(t,e)}function po(){return document.createDocumentFragment()}function mo(e=``){return document.createComment(e)}function ho(e,t,n=``){if(t.startsWith(`xlink:`))e.setAttributeNS(`http://www.w3.org/1999/xlink`,t,n);else return e.setAttribute(t,n)}function go(e){if(e.nodeValue.length<65536)return;let t=e.nextSibling;for(;t!==null&&_o(t)===3;)t.remove(),e.nodeValue+=t.nodeValue,t=e.nextSibling}function _o(e){if(e!=null)return e.nodeType}function es(e){return e.nodeName}function ts(e){return e.lastChild}function ns(e){return e.parentNode}function rs(e,t){return e.appendChild(t)}function is(e,t){e.before(t)}function as(e){e.remove()}function os(e){return e.nodeValue}function ss(e,t){return e.getAttribute(t)}function cs(e,t){e.removeAttribute(t)}function ls(e,t){return e.hasAttribute(t)}function us(e,t){e.innerHTML=t}function ds(e,t){return document.importNode(e,t)}function fs(e,t,n,r){e.addEventListener(t,n,r)}function ps(e,t,n,r){e.style.setProperty(t,n,r)}function ms(e,t){e.style.removeProperty(t)}function hs(e,t,n){e.classList.toggle(t,n)}function gs(e){var t=R;if(t===null)return e;if(!(t.f&32768)&&!(t.f&4))throw e;_s(e,t)}function _s(e,t){if(e===ge)throw e;if(!(t!==null&&t.f&16384)){for(;t!==null;){if(t.f&128&&!(t.f&33570816)){if(!(t.f&32768))throw e;try{t.b.error(e);return}catch(t){e=t}}t=t.parent}throw e}}function ec(e){R===null&&(L===null&&function(e){throw Error(`https://svelte.dev/e/effect_orphan`)}({rune:e}),function(e){throw Error(`https://svelte.dev/e/effect_in_unowned_derived`)}()),ml&&function(e){throw Error(`https://svelte.dev/e/effect_in_teardown`)}({rune:e})}function tc(e,t){var n=R;n!==null&&n.f&8192&&(e|=b);var r={ctx:D,deps:null,dv:null,edges:null,nodes:null,f:e|v|512,first:null,fn:t,last:null,next:null,parent:n,b:n&&n.b,prev:null,teardown:null,wv:0,ac:null,r:pn},i=r;if(e&4)gr===null?ci.ensure().schedule(r,v):gr.push(r);else if(t!==null){try{lf(r)}catch(e){throw gc(r),e}i.edges===null&&i.teardown===null&&i.nodes===null&&i.first===i.last&&!(i.f&524288)&&(i=i.first,e&16&&e&65536&&i!==null&&(i.f|=ee))}if(i!==null&&(i.parent=n,n!==null&&function(e,t){var n=t.last;n===null?t.last=t.first=e:(n.next=e,e.prev=n,t.last=e)}(i,n),L!==null&&L.f&2&&!(e&64))){var a=L;(a.effects??=[]).push(i)}return r}function nc(e){let t=tc(0,null);return on(t,0),t.teardown=e,t}function rc(e){ec(`$effect`);var t=R.f;if(!L&&t&32&&D!==null&&!D.i){var n=D;(n.e??=[]).push(e)}else return ic(e)}function ic(e){return tc(4,e)}var ac=!1;function oc(e){ci.ensure();let t=tc(64|te,e);return(e={})=>new Promise(n=>{e.outro?tl(t,()=>{gc(t),n(void 0)}):(gc(t),n(void 0))})}function sc(e){return tc(4,e)}function cc(e,t=0){return tc(t,e)}function I(e,t=[],n=[],r=[]){(function(e,t,n,r){r(t.map(fn()?hn:_n))})(r,t,n,t=>{tc(0,()=>{e(...t.map(B))})})}function lc(e,t=0){return tc(16|t,e)}function uc(e,t=0){return tc(_|t,e)}function dc(e){return tc(32|te,e)}function fc(e){var t=e.teardown;if(t!==null){e.teardown=null;let n=ml,r=hl,i=k,a=L;gl(!0),nu(null);try{t.call(null)}catch(t){_s(t,e.parent)}finally{gl(n,r),cr(i),nu(a)}}}function pc(e,t=!1,n=null){var r=n===null?e.first:n.next;for(n===null&&(e.first=e.last=null);r!==null;){var i=r.next;r.f&64?(n!==null&&el(r),hc(r)):gc(r,t),r=i}}function mc(e){for(var t=e.first;t!==null;){var n=t.next;t.f&64?(el(t),hc(t)):t.f&32||gc(t),t=n}}function hc(e){e.parent=e.prev=e.next=null,function(e){for(let t=si.length-1;t>=0;t--)e.wv>=si[t]&&oi[t].push(e)}(e)}function gc(e,t=!0){var n=!1;try{t&&e.nodes!==null&&e.nodes.end!==null&&(_c(e.nodes.start,e.nodes.end),n=!0),e.f|=C,pc(e,t&&!n),cf(e);var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)e.stop();fc(e)}finally{}e.f^=C,e.f|=x;var i=e.parent;i!==null&&i.first!==null&&el(e),e.next=e.prev=e.teardown=e.ctx=e.deps=e.dv=e.edges=e.fn=e.nodes=e.ac=e.b=e.r=null}function _c(e,t){for(;e!==null;){var n=e===t?null:co(e);as(e),e=n}}function el(e){var t=e.parent,n=e.prev,r=e.next;n!==null&&(n.next=r),r!==null&&(r.prev=n),t!==null&&(t.first===e&&(t.first=r),t.last===e&&(t.last=n))}function tl(e,t,n=!0){var r=[];e.f|=256,nl(e,r,!0);var i=()=>{n&&gc(e),t&&t()},a=r.length;if(a>0){var o=k,s=()=>{if(!--a){var e=k;try{o&&(o.derived_cache?.clear(),cr(o)),i()}finally{o&&cr(e)}}};for(var c of r)c.out(s)}else i()}function nl(e,t,n){if(!(e.f&8192)){e.f^=b;var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)(e.is_global||n)&&t.push(e);for(var i=e.first;i!==null;){var a=i.next;if(!(i.f&268435520)){var o=!!(i.f&65536)||!!(i.f&32)&&!!(e.f&16);nl(i,t,o?n:!1)}i=a}}}function rl(e){if(e.f&8448){var t=(e.f&ne)===0;t&&(e.f&=-257),il(e,!0,t)}}function il(e,t,n){e.f&=~b,e.f&6144&&ci.ensure().schedule(e,y);for(var r=e.first;r!==null;){var i=r.next,a=!!(r.f&65536)||!!(r.f&32);r.f&268435776||il(r,a?t:!1,n),r=i}var o=e.nodes&&e.nodes.t;if(n&&o!==null)for(let e of o)(e.is_global||t)&&e.in()}function al(e,t){if(e.nodes)try{for(var n=e.nodes.start,r=e.nodes.end;n!==null;){var i=n===r?null:co(n);rs(t,n),n=i}}finally{}}var ol=null,sl=!1;function cl(){sl||(sl=!0,fs(document,`reset`,e=>{if(!(e.target instanceof HTMLFormElement))return;let t=e.target;Promise.resolve().then(function n(){if(e.eventPhase!==Event.NONE)setTimeout(n);else if(!e.defaultPrevented){var r=Reflect.get(HTMLFormElement.prototype,`elements`,t);for(let e of r)e[me]?.()}})},{capture:!0}))}function ll(e,t,n,r=!0){r&&n();for(var i of t)e.addEventListener(i,n);nc(()=>{for(var r of t)e.removeEventListener(r,n)})}function ul(e){var t=L,n=R;nu(null),ru(null);try{return e()}finally{nu(t),ru(n)}}function dl(e,t,n,r=n){e.addEventListener(t,()=>ul(n));let i=e[me];e[me]=i?()=>{i(),r(!0)}:()=>r(!0),cl()}function fl(e,t){return typeof t==`object`&&t?e.some(e=>e===t||eo(e)===t):e.includes(t)}function pl(t,n){if(e(t)&&n.some(e=>typeof e==`object`&&!!e)){var r=new Map;for(var i of t){var a=eo(i);a!==i&&r.set(a,i)}for(var o=0;o<n.length;o++)n[o]=r.get(n[o])??n[o]}return _a(n)}var ml=!1,hl=0;function gl(e,t=cu){ml=e,hl=t}var _l={v:void 0,wv:0,e:!1,assigned:!1},L=null,eu=null,tu=!1;function nu(e){L=e}var R=null;function ru(e){R=e}var iu=null;function au(e){L!==null&&(L.f&2097152||L.f&2)&&(iu??=new Set).add(e)}var z=null,ou=null,su=null,cu=1,lu=[],uu=1,du=1;function fu(){return du-uu-(z===null?0:z.length)}var pu=0,mu=0;function hu(e){mu=e}var gu=0,_u=null,ed=0,td=0;function nd(){(gu!==0||A!==null)&&(_u?.clear(),td++,ed=ni())}function rd(){gu=0,_u=null}function id(e=!1){return e||nd(),++cu}function ad(e){return A===null?(nr(e),e.wv):e.f&2?rr(e).wv:(A.get(e)??e).wv}function od(e,t,n=null){if(e!==null){gu!==0&&A!==null&&(gu+=t.length)>1e5&&(_u??=new Map);for(var r=0;r<t.length;r++){var i=ad(e[r]);if(ud(n))return!0;if(i!==t[r])return!1}}return!0}function sd(e,t,n=null,r=null){if(e!==null)for(var i=0;i<e.length;i++){if(ud(n))return!1;var a=e[i];if(a.f&2){var o=a;if(A===null?nr(a):o=rr(a),ud(n))return!1;if(o.wv>t){if(o===a?a.f&67108864:!(`dv`in o))return!0;if(r===null)r=new Set;else if(r.has(o))continue;if(sd(o.deps,t,n,r))return!0;r.add(o)}}else if(ad(a)>t)return!0}return!1}function cd(e){return!!(e.f&4194320)&&pr?.get_record(e)||e}function ld(e){var t=e.f&2?e.parent:e;return ud(t)?null:t}function ud(e){return e!==null&&!!(e.f&16384)}function dd(e){var t=e.f;if(!(t&6144))return!1;if((t&67110912)==2048)return!0;var n=ld(e);if(t&67108864){if(sd(e.deps,e.wv,n))return!0}else{var r=cd(e),i=r.deps,a=r.dv;if(a===null)return!0;if(gu!==0&&(t&514)==2&&A===null){var o=e,s=ed;if(o.mv===s)return!1;if(!od(i,a,n))return!0;s===ed&&!ud(n)&&(o.mv=s)}else if(!od(i,a,n))return!0}return ud(n)||t&512&&on(e,0),!1}function fd(e,t,n,r=v){var i=e.reactions;if(i!==null&&!(iu!==null&&iu.has(e)))for(var a=0;a<i.length;a++){var o=i[a];if(o.f&2){var s=o;if(s.mv===n)continue;s.mv=n,fd(s,t,n,y)}else t===o&&ci.ensure().schedule(t,r)}}var pd=null;function md(e){var t=z,n=uu,r=ou,i=su,a=L,o=eu,s=iu,c=D,l=tu,u=mu,d=e.f,f=e.deps;uu=du,su=ou=z=null,L=d&96?null:e,iu=null,eu=e,cn(e.ctx),tu=!1,mu=++pu;var p=pd;pd=null;try{e.f|=re;var m=(0,e.fn)();if(e.f|=S,gd(e,d,m,!1),su!==null&&fn()&&!tu&&du>uu&&!(e.f&6146))for(var h=ni(),g=0;g<su.length;g++)fd(su[g],e,h);return su!==null&&a!==null&&a===o&&a!==e&&(i===null?i=su:i.push(...su)),m}catch(t){var _=t;try{_=gs(t)}finally{gd(e,d,_,_===t)}return _}finally{pd?.signal,z!==null&&hd(z,z.length),f!==null&&hd(f,fu()),e.f^=re,du=uu,uu=n,z=t,ou=r,su=i,L=a,eu=o,iu=s,cn(c),tu=l,mu=u,pd=p}}function hd(e,t){if(uu===1)for(let n=0;n<t;n++)e[n].rv=0;else for(let n=t-1;n>=0;n--)e[n].rv=lu.pop()}function gd(e,t,n,r){var i=e.deps,a=du-uu,o=e.dv;if(!(e.f&16384)){if(t&2&&ml)ff(i,a,t,n,r);else if(t&2&&A===null&&ar!==null&&ar.next!==null&&tf(e,t),z===null&&A===null&&o!==null&&a===i?.length&&e.edges===i&&!(t&4194320)){for(var s=0;s<a;s++)o[s]=i[s].wv;o.length!==a&&(o.length=a),t&2&&_d(e,n,r)}else ef(e,t,a,n,r)}}function _d(e,t,n){var r=e.f&~oe;(n||r&8388608||!e.equals(t))&&(e.v=t,e.wv=id(!0),r=n?r|ae:r&~ae),e.f=r,sn(e)}function ef(e,t,r,i,a){var o=!(t&4194304)&&(t&32784)!=32784?!1:pr!==null&&pr===O,s=e.deps,c=s,l=fu();(z!==null||l!==s?.length)&&(c=l===0?z:s.slice(0,l).concat(z??[]));var u=(!o&&A===null?e.dv:ou)??[];if(A===null)for(var d=0;d<r;d++)u[d]=c[d].wv;else for(d=0;d<r;d++){var f=c[d];f.f&2?u[d]??=-1:u[d]=(A.get(f)??f).wv}if(A!==null&&t&2){var p=e,m=A.get(p);for(o=m!==void 0&&m.wv!==p.wv,d=0;!o&&d<r;d++)f=c[d],o=u[d]!==f.wv||!!(f.f&6144);o||tf(p,t)}u.length!==r&&(u.length=r);var h=o||rf(e),g=L!==null&&!tu&&!!(e.f&512),_=e.edges;if(o&&_!==null){if(z!==null){e.edges=_=_.slice();for(f of z)n.call(_,f)||(_.push(f),g&&(f.reactions??=[]).push(e))}}else if(!h&&_===s){if(_!==null)for(d=l;d<_.length;d++)sf(e,_[d]);if(g&&z!==null)for(f of z)(f.reactions??=[]).push(e);e.edges=c}else{var v=new Set(c);if(h)for(var y=ar;y!==null;y=y.next)for(f of y.records?.get(e)?.deps??[])v.add(f);var b=h?Array.from(v):c;for(f of _??[])v.delete(f)||sf(e,f);if(g)for(f of v)(f.reactions??=[]).push(e);e.edges=b}if(o){var x=pr;(x.records??=new Map).set(e,t&2?{deps:c,dv:u,v:i,e:a,wv:function(e,t,n,r){return e.wv}(e,x,i,a),ac:pd}:{deps:c,dv:u,ac:pd})}else e.deps=c,e.dv=u,t&2&&(_d(e,i,a),pr?.records?.delete(e))}function tf(e,t){var n=e.dv;if(!(n===null||n.length===0||t&67108864))for(var r,i=ar;i!==null;i=i.next)i!==pr&&!i.records?.has(e)&&(r??={deps:e.deps,dv:n.slice(),v:e.v,wv:e.wv,e:(t&ae)!==0},(i.records??=new Map).set(e,r))}function nf(e,t){if(e.deps=t.deps,e.dv=e.f&2?t.dv.slice():t.dv,e.f&2){var n=e;n.v=t.v,n.wv=t.wv,n.f=(t.e?n.f|ae:n.f&~ae)&~oe,sn(n)}e.ac=t.ac??null,t.ac=null}function rf(e){for(var t=ar;t!==null;t=t.next)if(t.records?.has(e))return!0;return!1}function af(e){var t=e.edges,r=e.deps;if(!(t===r||rf(e))){for(var i of t)r!==null&&n.call(r,i)||sf(e,i);e.edges=r}}function of(e,t){var r=e.reactions??=[];n.call(r,t)||r.push(t)}function sf(e,r){let i=r.reactions;if(i!==null){var a=t.call(i,e);if(a!==-1){var o=i.length-1;o===0?i=r.reactions=null:(i[a]=i[o],i.pop())}}if(i===null&&r.f&2&&(z===null||!n.call(z,r))){var s=r;s.f&512&&(s.f^=512,fr?.delete(s)),s.v!==_e&&sn(s),function(e){if(e.effects!==null)for(let t of e.effects)(t.teardown||t.f&0x8000000)&&(t.teardown?.(),t.fn!==null&&(t.teardown=f),cf(t),pc(t))}(s),cf(s)}}function cf(e){var t=e.edges;if(t!==null)for(var n=0;n<t.length;n++)sf(e,t[n])}function lf(e){var t=e.f;if(!(t&16384)){on(e,0);var n=R;R=e;try{if(t&16777232?mc(e):pc(e),fc(e),e.f&16384)return;var r=md(e);e.teardown=typeof r==`function`?r:null,t&96||(e.wv=cu)}finally{R=n}}}async function uf(){await Promise.resolve(),li()}function B(e){var t=e.f,r=!!(t&2),i=!1;ol?.add(e);var a=null,o=!1;if(L!==null&&!tu&&!(R!==null&&R.f&16384)&&(iu===null||!iu.has(e))){i=r&&!(e.f&512)&&!!(L.f&512);var s=L.deps;if(L.f&2097152)e.rv<uu&&(uu!==1&&lu.push(e.rv),e.rv=du++,z===null?(s===null||s[e.rv-uu]!==e)&&(z=[e]):z.push(e)),o=!0;else{a=L;var c=L.edges;c!==null&&n.call(c,e)||(L.edges=c===null?[e]:[...c,e]),of(e,L)}}if(ml){var l=pf(e);if(l!==void 0){if(l.e)throw l.v;return l.v}}var u;if(r){var d=e,f=!(t&32768)&&d.edges===null;if(i&&(d.f|=512),!(t&512)&&!f){var p=gu===0;p&&(gu=1,ed=ni());try{A===null?nr(d):u=rr(d)}finally{p&&rd(),i&&(ir(d),df(d))}}else A===null?nr(d):u=rr(d);if(u!==void 0&&o){var m=e.rv-uu,h=ou??=Array(m+1),g=h[m];g===void 0?h[m]=u.wv:g!==u.wv&&(h[m]=-1)}}else A!==null&&(u=A.get(e));if(a!==null&&function(e,t,r){var i=cd(e),a=i.deps;i.dv===null||a!==null&&n.call(a,t)||(i.deps=a===null?[t]:[...a,t],i.dv.push(r))}(a,e,u===void 0?e.wv:u.wv),u!==void 0&&u!==e){if(u.e)throw u.v;return u.v}if(e.f&8388608)throw e.v;return e.v}function df(e){if(e.f|=512,e.edges!==null)for(let t of e.edges)of(t,e),t.f&2&&!(t.f&512)&&(ir(t),df(t))}function ff(e,t,n,r,i){for(var a=0,o=fu(),s=0;s<t;s++){var c=s<o?e[s]:z[s-o];a=Math.max(a,mf(c))}_l={v:r,wv:a,e:i,assigned:(n&oe)!==0}}function pf(e){var t=e.wv>hl?void 0:k?.reverted_values.get(e);if(!(e.f&2))return t;var n=e,r=(k??lr()).derived_cache??=new Map,i=r.get(n);if(i!==void 0)return i;var a=t??A?.get(n),o=a===void 0?(n.f&oe)!==0:a.assigned,s=a===void 0&&!o?n.dv:null,c=n.deps??[],l=o||s!==null,u=s?.length??c.length;a??={v:n.v,wv:n.wv,e:(n.f&ae)!==0,assigned:(n.f&oe)!==0};for(var d=0;l&&d<u;d++){var f=mf(c[d]);l=s===null?f<=a.wv:f===s[d]}return l?i=a:(tr(n),i=_l,a.wv<i.wv&&!a.e&&!i.e&&n.equals.call(a,i.v)&&(i.wv=a.wv)),r.set(n,i),i}function mf(e){return(pf(e)??A?.get(e)??e).wv}function hf(e){var t=tu;try{return tu=!0,e()}finally{tu=t}}function gf(e){if(!(typeof e!=`object`||!e||e instanceof EventTarget)){if(se in e)_f(e);else if(!Array.isArray(e))for(let t in e){let n=e[t];typeof n==`object`&&n&&se in n&&_f(n)}}}function _f(e,t=new Set){if(typeof e==`object`&&e&&!(e instanceof EventTarget)&&!t.has(e)){t.add(e),e instanceof Date&&e.getTime();for(let n in e)try{_f(e[n],t)}catch{}let n=l(e);if(n!==Object.prototype&&n!==Array.prototype&&n!==Map.prototype&&n!==Set.prototype&&n!==Date.prototype){let t=o(n);for(let n in t){let r=t[n].get;if(r)try{r.call(e)}catch{}}}}}[...`allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback`.split(`.`)];var ep=[`touchstart`,`touchmove`];function tp(e){return ep.includes(e)}var np=Symbol(`events`),rp=Symbol(`propagation stopped at`),ip=new Set,ap=new Set;function op(e,t,n,r={}){var i=pn!=null;function a(...e){if(i)return ul(()=>n?.apply(this,e));var a=e[0];if(r.capture||pp.call(t,a),r.capture||a[rp]!==t)return ul(()=>n?.call(this,a))}return fs(t,e,a,r),a}function sp(e,t,n,r,i){var a={capture:r,passive:i},o=op(e,t,n,a);pn==null&&(t===document.body||t===window||t===document||t instanceof HTMLMediaElement)&&nc(()=>{{let n=t,r=e,i=o,s=a;n.removeEventListener(r,i,s)}})}function V(e,t,n){(t[np]??={})[e]=n}function cp(e){for(var t=0;t<e.length;t++)ip.add(e[t]);for(var n of ap)n(e)}var lp=new Map;function up(e){var t=new Set,n=n=>{for(var r=0;r<n.length;r++){var i=n[r];if(!t.has(i)){t.add(i);var a=tp(i);for(let t of[e,document]){var o=lp.get(t);o===void 0&&(o=new Map,lp.set(t,o));var s=o.get(i);s===void 0?(t.addEventListener(i,pp,{passive:a}),o.set(i,1)):o.set(i,s+1)}}}};return n(r(ip)),ap.add(n),()=>{for(var r of t)for(let t of[e,document]){var i=lp.get(t),a=i.get(r);--a==0?(t.removeEventListener(r,pp),i.delete(r),i.size===0&&lp.delete(t)):i.set(r,a)}ap.delete(n)}}var dp=null,fp=!1;function pp(e){var t=this,n=e.cancelBubble;if(!(n&&e[rp]===t)){n||delete e[rp];var r=t.ownerDocument,a=e.type,o=e.composedPath?.()||[],s=o[0]||e.target;dp=e,fp||(fp=!0,setTimeout(()=>{fp=!1,dp=null}));var c=0,l=dp===e&&e[np];if(l){var u=o.indexOf(l);if(u!==-1&&(t===document||t===window)){e[np]=t;return}var d=o.indexOf(t);if(d===-1)return;u<=d&&(c=u)}if((s=o[c]||e.target)!==t){i(e,`currentTarget`,{configurable:!0,get(){return s||r}});var f=L,p=R;nu(null),ru(null);try{for(var m,h=[];s!==null&&s!==t;){try{var g=s[np]?.[a];g==null||s.disabled&&e.target!==s||g.call(s,e)}catch(e){m?h.push(e):m=e}if(e.cancelBubble){n||(e[rp]=t);break}c++,s=c<o.length?o[c]:null}if(m){for(let e of h)queueMicrotask(()=>{throw e});throw m}}finally{s=null,e[np]=t,delete e.currentTarget,nu(f),ru(p)}}}}var mp=globalThis?.window?.trustedTypes&&globalThis.window.trustedTypes.createPolicy(`svelte-trusted-html`,{createHTML:e=>e});function hp(e){var t,n=fo(`template`);return us(n,(t=e.replaceAll(`<!>`,`<!---->`),mp?.createHTML(t)??t)),n.content}function gp(e,t){var n=R;n.nodes===null&&(n.nodes={start:e,end:t,a:null,t:null})}function H(e,t){var n=!!(t&1),r,i=!e.startsWith(`<!>`);return()=>{if(w)return gp(T,null),T;r===void 0&&(r=hp(i?e:`<!>`+e),n||(r=so(r)));var t=ds(r,!0);return n?gp(so(t),ts(t)):gp(t,t),t}}function _p(e,t,n=`svg`){var r=!e.startsWith(`<!>`),i=!!(t&1),a=`<${n}>${r?e:`<!>`+e}</${n}>`,o;return()=>{if(w)return gp(T,null),T;if(!o){var e=so(hp(a));if(i)for(o=po();so(e);)rs(o,so(e));else o=so(e)}var t=ds(o,!0);return i?gp(so(t),ts(t)):gp(t,t),t}}function em(e=``){if(!w){var t=function(e){return document.createTextNode(e)}(e+``);return gp(t,t),t}var n=T;return _o(n)===3?go(n):(is(n,n=ao()),st(n)),gp(n,n),n}function tm(){if(w)return gp(T,null),T;var e=po(),t=mo(``),n=oo();return rs(e,t),rs(e,n),gp(t,n),e}function U(e,t){if(w){var n=R;n.f&32768&&n.nodes.end!==null||(n.nodes.end=T),ct()}else e!==null&&is(e,t)}var nm=ee|te,rm=class{parent;is_pending=!1;transform_error;#e;#t=w?T:null;#n;#r;#i;#a=null;#o=null;#s=null;#c=null;local_pending_count=0;#l=[];effect_pending=null;effect_pending_subscriber=null;constructor(e,t,n,r){this.#e=e,this.#n=t,this.#r=e=>{var t=R;t.b=this,t.f|=128,n(e)},this.parent=R.b,this.transform_error=r??this.parent?.transform_error??(e=>e),this.#i=lc(()=>{if(w){let e=dt(this.#t);if(ct(),e.startsWith(`[?`)){let t=JSON.parse(e.slice(2));this.#d(t)}else this.#u()}else this.#m()},nm),w&&(this.#e=T)}#u(){var e=w;try{this.#a=dc(()=>this.#r(this.#e))}catch(t){e&&it(!0),this.error(t)}}#d(e){let t=this.#n.failed,{reset:n,invoke_onerror:r}=this.#f(e);nn(r),t&&(this.#s=dc(()=>{t(this.#e,()=>e,()=>n)}))}#f(e){var t=!1,n=!1;let r=()=>{this.#p()||(t?rt():(t=!0,n&&gt(),this.#s!==null&&tl(this.#s,()=>{this.#s=null}),this.#h(()=>{this.#m()})))};return{reset:r,invoke_onerror:()=>{if(!this.#p())try{n=!0,this.#n.onerror?.(e,r),n=!1}catch(e){_s(e,this.#i&&this.#i.parent)}}}}#p(){return(this.#i.f&(x|C))!==0}#m(){try{this.local_pending_count=0,this.#a=dc(()=>{this.#r(this.#e)}),ci.ensure()}catch(e){this.error(e)}}defer_effect(e){this.#l.push(e)}#h(e){var t=R,n=L,r=D;ru(this.#i),nu(this.#i),cn(this.#i.ctx);try{return ci.ensure().with_view(e)}finally{ru(t),nu(n),cn(r)}}is_ready(e){return e.is_boundary_ready(this.#a)}reveal(){if(this.is_pending=!1,this.#o&&tl(this.#o,()=>{this.#o=null}),this.#c)try{is(this.#e,this.#c),this.#c=null}finally{}}queue_effects(e){for(let t of this.#l)on(t,v),e.push(t);this.#l.length=0}update_effect_pending(e){}error(e){throw e}};function W(e,t){var n=t==null?``:typeof t==`object`?`${t}`:t;n!==(e[pe]??=os(e))&&(e[pe]=n,function(e,t){e.nodeValue=t}(e,`${n}`))}function im(e,t){var n=at;ot(!1);try{return am(e,t)}finally{ot(n)}}function am(e,{target:t,anchor:n,props:r={},events:i,context:a,intro:o=!0,transformError:s,renderer:c}){var l=void 0,u=oc(()=>{var o=n??rs(t,oo());new rm(o,{pending:()=>{}},t=>{ln({});var n=D;if(a&&(n.c=a),i&&(r.$$events=i),w&&gp(t,null),l=e(t,r)||dn(),w&&(R.nodes.end=T,T===null||_o(T)!==8||os(T)!==`]`))throw nt(),ge;un()},s);var u=c?null:up(t);return()=>{if(u?.(),o!==n){var e=ns(o);e&&function(e,t){return e.removeChild(t)}(e,o)}}});return om.set(l,u),l}var om=new WeakMap,sm=class{anchor;#e=new Map;#t=new Map;#n=new Map;#r=new Set;#i=!0;#a=null;#o=null;constructor(e,t=!0){this.anchor=e,this.#i=t,this.#a=pn}#s(e,t){if(this.#e.has(t)){if(e&&t.is_skipped(e))on(e,v),this.#c(t);else try{var n=this.#e.get(t),r=this.#t.get(n);if(r)rl(r),this.#r.delete(n);else{var i=this.#n.get(n);i&&(this.#t.set(n,i.effect),this.#n.delete(n),as(ts(i.fragment)),is(this.anchor,i.fragment),r=i.effect,r.f&=~ne,rl(r))}this.#c(t);for(let[e,t]of this.#t){if(e===n||this.#r.has(e))continue;let i=()=>{if(Array.from(this.#e.values()).includes(e)){var n=po();al(t,n),t.f|=ne,rl(t),rs(n,oo()),this.#n.set(e,{effect:t,fragment:n})}else gc(t);this.#r.delete(e),this.#t.delete(e)};this.#i||!r?(this.#r.add(e),tl(t,i,!1)):i()}}finally{}}}#c=e=>{for(let t of this.#e.keys())t!==e&&t.linked||this.#e.delete(t);let t=Array.from(this.#e.values());for(let[e,n]of this.#n)t.includes(e)||(gc(n.effect),this.#n.delete(e))};ensure(e,t){var n=O,r=uo();if(t&&!this.#t.has(e)&&!this.#n.has(e)){if(r){var i=po(),a=oo();rs(i,a);var o=dc(()=>t(a));o.f|=ne,n.unskip_new_effect(o),this.#n.set(e,{effect:o,fragment:i})}else this.#t.set(e,dc(()=>t(this.anchor)))}if(this.#e.set(n,e),w&&(this.anchor=T),r){for(let[t,r]of this.#t)t===e?n.unskip_effect(r):n.skip_effect(r);for(let[t,r]of this.#n)t===e?n.unskip_effect(r.effect):n.skip_effect(r.effect);this.#o??=this.#s.bind(this,R),n.oncommit(this.#o),n.ondiscard(this.#c)}else if(this.#s(null,n),n!==null&&n.has_skipped_branches){var s=this.#t.get(e);s!==void 0&&n.unskip_effect(s)}}};function cm(e,t,n=!1){var r;w&&(r=T,ct());var i=new sm(e);function a(e,t){if(w){var n=dt(r);if(e!==parseInt(n.substring(1))){var a=ut();st(a),i.anchor=a,it(!1),i.ensure(e,t),it(!0);return}}i.ensure(e,t)}lc(()=>{var e=!1;t((t,n=0)=>{e=!0,a(n,t)}),e||a(-1,null)},n?ee:0)}function lm(e){return typeof e==`object`?dm(e):e??``}var um=/[ \t\n\r\f\v\u00a0\ufeff]+/;function dm(t){var n=[],r=new Map;function i(e){var t=n.length;if(n.push(e),!um.test(e)){var i=r.get(e);i?i.push(t):r.set(e,[t])}}function a(){for(n.pop();n[n.length-1]===``;)n.pop()}function o(t){if(t){if(typeof t==`string`||typeof t==`number`){n.length&&i(` `);for(var s of(``+t).match(/[^ \t\n\r\f\v\u00a0\ufeff]+|[ \t\n\r\f\v\u00a0\ufeff]/g)||[])i(s)}else if(e(t))for(var c=0;c<t.length;c++)o(t[c]);else if(typeof t==`object`)for(var l in t){var u=t[l];if(u&&l)o(l);else if(u===!1)for(var d of l.split(um)){var f=r.get(d);if(f){r.delete(d);for(var p of f)p<n.length-2?n[p]=n[p+1]=``:(a(),a())}}}}}return o(t),n.join(``)}function fm(e,t){for(var n=0;(n=e.indexOf(t,n))>=0;){var r=n+t.length;if((n===0||um.test(e[n-1]))&&(r===e.length||um.test(e[r]))){if(r===e.length)return e.substring(0,n-1);e=e.substring(0,n)+e.substring(r+1)}else n=r}return e}function pm(e,t,n){var r=e==null?``:``+e;if(t&&(r=r?r+` `+t:t),n)for(var i of Object.keys(n))n[i]?r=r?r+` `+i:i:r.length&&(r=fm(r,i));return r===``?null:r}function mm(e,t=!1){var n=t?` !important;`:`;`,r=``;for(var i of Object.keys(e)){var a=e[i];a!=null&&a!==``&&(r+=` `+i+`: `+a+n)}return r}function hm(e){return e[0]!==`-`||e[1]!==`-`?e.toLowerCase():e}function gm(e,t){if(t){var n=``,r,i;if(Array.isArray(t)?(r=t[0],i=t[1]):r=t,e){e=String(e).trim();var a=!1,o=0,s=[];r&&s.push(...Object.keys(r).map(hm)),i&&s.push(...Object.keys(i).map(hm));var c=0,l=``,u=null;let t=e.length;for(var d=0;d<=t;d++){var f=e[d];if(a)a===f&&(a=!1);else if(f===`/`&&e[d+1]===`*`){var p=e.indexOf(`*/`,d+2);if(p===-1)break;l+=e.slice(c,d),d=p+1,c=d+1}else f===`"`||f===`'`?a=f:f===`(`?o++:f===`)`?o--:o===0&&(f===`:`&&u===null?u=hm((l+e.slice(c,d)).trim()):(f===`;`||d===t)&&(u!==null&&!s.includes(u)&&(l+=e.slice(c,d),n+=` `+l.trim()+`;`),c=d+1,l=``,u=null))}}return r&&(n+=mm(r)),i&&(n+=mm(i,!0)),(n=n.trim())===``?null:n}return e==null?null:String(e)}function _m(e,t){return t}function eh(e,t,n){for(var i=[],a=t.length,o,s=0;s<a;s++){let n=t[s];tl(n,()=>{if(o){if(o.pending.delete(n),o.done.add(n),o.pending.size===0){var t=e.outrogroups;nh(e,r(o.done)),t.delete(o),t.size===0&&(e.outrogroups=null)}}else i.push(n)},!1)}if(i.length===a){var c=n!==null&&e.pending.size===0;if(c){var l=n,u=ns(l);(function(e){e.textContent=``})(u),rs(u,l),e.items.clear()}nh(e,t,!c)}else{o={pending:new Set(t),done:new Set(i)};for(let e of i)o.pending.delete(e);(e.outrogroups??=new Set).add(o)}}function th(e){var t=new Set;for(let n of e.pending.values())for(let r of n)t.add(e.items.get(r).e);return t}function nh(e,t,n=!0){for(var r=e.pending.size>0?th(e):void 0,i=0;i<t.length;i++){var a=t[i];r?.has(a)?(a.f|=ne,al(a,po()),rl(a),a!==e.effect.last&&(fh(e,a.prev,a.next),fh(e,e.effect.last,a),fh(e,a,null))):gc(t[i],n)}}function rh(e,t){if(e.outrogroups!==null){for(let n of e.outrogroups)if(n.pending.has(t)||n.done.has(t))return!0}return!1}var ih=new WeakMap,ah={};function oh(){var e=ih.get(pn??ah);if(e)return e;var t=oo();return ih.set(pn??ah,t),t}function sh(t,n,i,a,o,s=null){var c=t,l=new Map;if(n&4){var u=t;c=w?st(so(u)):rs(u,oo())}w&&ct();var d=null,f=_n(()=>{var t=i();return e(t)?t:t==null?[]:r(t)}),p=new Map,m=0;function h(e){if(!(v.effect.f&16384)){try{if(v.pending.delete(e),m===1)return;var t=B(f);v.fallback=d,lh(v,t,c,n,a),d!==null&&(t.length===0?d.f&268435456?(d.f^=ne,dh(d,null,c)):rl(d):tl(d,()=>{d=null}))}finally{}_()}}function g(e){v.pending.delete(e),v.effect.f&16384||_()}function _(){for(var e,t=v.effect.last;t!==null;){var n=t.prev;if(t.f&32&&t!==d){if(!(t.f&268435456))break;!(e??=th(v)).has(t)&&!rh(v,t)&&gc(t)}t=n}}var v={effect:lc(()=>{var e=++m===1,t=B(f),r=t.length;let u=!1;w&&dt(c)===`[!`!=(r===0)&&(c=ut(),st(c),it(!1),u=!0);for(var _=new Set,v=O,y=uo()||!1,b=0;b<r;b+=1){w&&_o(T)===8&&os(T)===`]`&&(c=T,u=!0,it(!1));var x=t[b],S=a(x,b),C=e?null:l.get(S);C?(C.v&&fa(C.v,x),C.i&&fa(C.i,b),y&&v.unskip_effect(C.e)):(C=uh(l,e?c:oh(),x,S,b,o,n,i),e||(C.e.f|=ne),y&&v.unskip_new_effect(C.e),l.set(S,C)),_.add(S)}if(r===0&&s&&!d&&(e?d=dc(()=>s(c)):(d=dc(()=>s(oh())),d.f|=ne,y&&v.unskip_new_effect(d))),y&&d!==null&&(r===0?v.unskip_effect(d):v.skip_effect(d)),r>_.size&&function(e){throw Error(`https://svelte.dev/e/each_key_duplicate`)}({a:``,b:``,value:``}),w&&r>0&&st(ut()),!e||y){if(p.set(v,_),y){if(l.size!==_.size)for(let[e,t]of l)_.has(e)||v.skip_effect(t.e);v.oncommit(h),v.ondiscard(g)}else if(h(v),v!==null&&v.has_skipped_branches){for(let e of _){var ee=l.get(e);ee!==void 0&&v.unskip_effect(ee.e)}r===0&&d!==null&&v.unskip_effect(d)}}u&&it(!0),B(f)}),flags:n,items:l,pending:p,outrogroups:null,fallback:d};w&&(c=T)}function ch(e){for(;e!==null&&!(e.f&32);)e=e.next;return e}function lh(e,t,n,i,a){var o=!!(i&8),s=t.length,c=e.items,l=ch(e.effect.first),u,d=null,f,p=[],m=[],h,g,_,v;if(o)for(v=0;v<s;v+=1)h=t[v],g=a(h,v),(_=c.get(g).e).f&268435456||(_.nodes?.a?.measure(),(f??=new Set).add(_));for(v=0;v<s;v+=1){if(h=t[v],g=a(h,v),_=c.get(g).e,e.outrogroups!==null)for(let t of e.outrogroups)t.pending.delete(_),t.done.delete(_);if(_.f&8192&&(rl(_),o&&(_.nodes?.a?.unfix(),(f??=new Set).delete(_))),_.f&268435456){if(_.f^=ne,o&&_.nodes?.a?.unfix(),_===l)dh(_,null,n),rl(_);else{var y=d?d.next:l;_===e.effect.last&&(e.effect.last=_.prev),_.prev&&(_.prev.next=_.next),_.next&&(_.next.prev=_.prev),fh(e,d,_),fh(e,_,y),dh(_,y,n),rl(_),d=_,p=[],m=[],l=ch(d.next);continue}}if(_!==l){if(u!==void 0&&u.has(_)){if(p.length<m.length){var b=m[0],x;d=b.prev;var S=p[0],C=p[p.length-1];for(x=0;x<p.length;x+=1)dh(p[x],b,n);for(x=0;x<m.length;x+=1)u.delete(m[x]);fh(e,S.prev,C.next),fh(e,d,S),fh(e,C,b),l=b,d=C,--v,p=[],m=[]}else u.delete(_),dh(_,l,n),fh(e,_.prev,_.next),fh(e,_,d===null?e.effect.first:d.next),fh(e,d,_),d=_;continue}for(p=[],m=[];l!==null&&l!==_;)(u??=new Set).add(l),m.push(l),l=ch(l.next);if(l===null)continue}_.f&268435456||p.push(_),d=_,l=ch(_.next)}if(e.outrogroups!==null){for(let t of e.outrogroups)t.pending.size===0&&(nh(e,r(t.done)),e.outrogroups?.delete(t));e.outrogroups.size===0&&(e.outrogroups=null)}if(l!==null||u!==void 0){var ee=[];if(u!==void 0)for(_ of u)_.f&8192||ee.push(_);for(;l!==null;)!(l.f&268443648)&&l!==e.fallback&&ee.push(l),l=ch(l.next);var te=ee.length;if(te>0){var re=i&4&&s===0?n:null;if(o){for(v=0;v<te;v+=1){var ie=ee[v].nodes?.a;ie?.measure(),ie?.capture_size()}for(v=0;v<te;v+=1)ee[v].nodes?.a?.set_position();for(v=0;v<te;v+=1)ee[v].nodes?.a?.set_transform()}eh(e,ee,re)}}o&&nn(()=>{if(f!==void 0)for(_ of f)_.nodes?.a?.apply()})}function uh(e,t,n,r,i,a,o,s){var c=o&1?o&16?sa(n):ca(n,!1,!1):null,l=o&2?sa(i):null;return{v:c,i:l,e:dc(()=>(a(t,c??n,l??i,s),()=>{e.delete(r)}))}}function dh(e,t,n){if(e.nodes)for(var r=e.nodes.start,i=e.nodes.end,a=t&&!(t.f&268435456)?t.nodes.start:n;r!==null;){var o=co(r);if(is(a,r),r===i)return;r=o}}function fh(e,t,n){t===null?e.effect.first=n:t.next=n,n===null?e.effect.last=t:n.prev=t}function ph(e,t,n=!1,r=!1,i=!1,a=!1,o){var s=e,c=``;if(n){var l=e;w&&(s=st(so(l)))}I(()=>{var e=R;if(c===(c=t()??``))w&&ct();else if(n&&!w)e.nodes=null,us(l,c),c!==``&&gp(so(l),ts(l));else if(e.nodes!==null&&(_c(e.nodes.start,e.nodes.end),e.nodes=null),c!==``){if(w){os(T);for(var a=ct(),o=a;a!==null&&(_o(a)!==8||os(a)!==``);)o=a,a=co(a);if(a===null)throw nt(),ge;gp(T,o),s=st(a)}else{var u=fo(r?`svg`:i?`math`:`template`,r?et:i?tt:void 0);us(u,c);var d=r||i?u:u.content;if(gp(so(d),ts(d)),r||i)for(;so(d);)is(s,so(d));else is(s,d)}}})}function mh(e,t){var n=void 0,r;uc(()=>{n!==(n=t())&&(r&&=(gc(r),null),n&&(r=dc(()=>{sc(()=>n(e))})))})}function hh(e,t,n,r,i,a){var o=e[de];if(w||o!==n||o===void 0){var s=pm(n,r,a);w&&s===ss(e,`class`)||(s==null?cs(e,`class`):t?e.className=s:ho(e,`class`,s)),e[de]=n}else if(a&&i!==a)for(var c in a){var l=!!a[c];(i==null||l!==!!i[c])&&hs(e,c,l)}return a}function gh(e,t={},n,r){for(var i in n){var a=n[i];t[i]!==a&&(n[i]==null?ms(e,i):ps(e,i,a,r))}}function _h(e,t,n,r){var i=e[fe];if(w||i!==t){var a=gm(t,r);w&&a===ss(e,`style`)||(a==null?cs(e,`style`):function(e,t){e.style.cssText=t}(e,a)),e[fe]=t}else r&&(Array.isArray(r)?(gh(e,n?.[0],r[0]),gh(e,n?.[1],r[1],`important`)):gh(e,n,r));return r}function eg(e,t){t?ls(e,`selected`)||ho(e,`selected`,``):cs(e,`selected`)}function tg(t,n){var r=t.__defaultValue,i=t.multiple,a=i?r??[]:null;if(!i||e(a)){var o=t.selectedIndex,s=n&&i?new Set(t.selectedOptions):null;for(var c of t.options){var l=ag(c);eg(c,i?fl(a,l):to(l,r))}if(n){if(s!==null)for(c of t.options){var u=s.has(c);c.selected!==u&&(c.selected=u)}else t.selectedIndex!==o&&(t.selectedIndex=o)}}}function ng(t,n,r=!1){if(t.multiple){if(n==null)return;if(!e(n))return console.warn(`https://svelte.dev/e/select_multiple_invalid_value`),void 0;for(var i of t.options)i.selected=fl(n,ag(i))}else{for(i of t.options)if(to(ag(i),n)){t.size>1&&!i.selected?t.selectedIndex=i.index:i.selected=!0;return}r&&n===void 0||(t.selectedIndex=-1)}}function rg(e){var t=new MutationObserver(t=>{t.every(og)||(`__defaultValue`in e&&tg(e,!1),`__value`in e&&ng(e,e.__value))});t.observe(e,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[`value`]}),nc(()=>{t.disconnect()})}function ig(t,n,r=n){var i=new WeakSet,a=!0;dl(t,`change`,e=>{var n=e?`[selected]`:`:checked`,a;if(t.multiple)a=[].map.call(t.querySelectorAll(n),ag);else{var o=t.querySelector(n)??t.querySelector(`option:not([disabled])`);a=o&&ag(o)}r(a),t.__value=a,O!==null&&i.add(O)}),sc(()=>{var o=n();if(t===document.activeElement&&i.has(pr)){if(t.multiple&&e(o))for(let e=0;e<o.length;e++)o[e]}else{if(ng(t,o,a),a&&o===void 0){var s=t.querySelector(`:checked`);s!==null&&(o=ag(s),r(o))}t.__value=o,a=!1}})}function ag(e){return`__value`in e?e.__value:e.value}function og(e){if(e.target.closest(`selectedcontent`)!==null)return!0;if(e.type===`childList`){var t=[...e.addedNodes,...e.removedNodes];return t.length>0&&t.every(e=>e.nodeName===`SELECTEDCONTENT`)}return!1}var sg=Symbol(`is custom element`),cg=Symbol(`is html`),lg=he?`link`:`LINK`;function ug(e){if(w){var t=!1,n=()=>{if(!t){if(t=!0,ls(e,`value`)){var n=e.value;G(e,`value`,null),e.value=n}if(ls(e,`checked`)){var r=e.checked;G(e,`checked`,null),e.checked=r}}};e[me]=n,nn(n),cl()}}function G(e,t,n,r){var i=dg(e);if(!(w&&(i[t]=ss(e,t),t===`src`||t===`srcset`||t===`href`&&es(e)===lg))){var a=i[t];a!==(i[t]=n)&&(n==null?cs(e,t):typeof n!=`string`&&pg(e).has(t)?e[t]=n:(!w||typeof n!=`number`&&typeof n!=`boolean`||a!==String(n))&&ho(e,t,n))}}function dg(e){return e[ue]??={[sg]:es(e).includes(`-`),[cg]:pn==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`}}var fg=new Map;function pg(e){var t=ss(e,`is`),n=t||es(e),r=fg.get(n);if(r)return r;r=new Set,customElements&&(t||n.includes(`-`))&&!customElements.get(t||n.toLowerCase())||fg.set(n,r);for(var i,a=e,s=Element.prototype;s!==a;){for(var c in i=o(a))i[c].set&&c!==`innerHTML`&&c!==`textContent`&&c!==`innerText`&&r.add(c);a=l(a)}return r}function mg(e,t,n=t){var r=new WeakSet;dl(e,`input`,async i=>{var a=i?e.defaultValue:e.value;if(a=hg(e)?gg(a):a,n(a),O!==null&&r.add(O),await uf(),a!==(a=t())){var o=e.selectionStart,s=e.selectionEnd,c=e.value.length;if(e.value=a??``,s!==null){var l=e.value.length;o===s&&s===c&&l>c?(e.selectionStart=l,e.selectionEnd=l):(e.selectionStart=o,e.selectionEnd=Math.min(s,l))}}}),(w&&e.defaultValue!==e.value||hf(t)==null&&e.value)&&(n(hg(e)?gg(e.value):e.value),O!==null&&r.add(O)),cc(()=>{var n=t();e===document.activeElement&&r.has(pr)||hg(e)&&n===gg(e.value)||(e.type!==`date`||n||e.value)&&n!==e.value&&(e.value=n??``)})}function hg(e){var t=e.type;return t===`number`||t===`range`}function gg(e){return e===``?null:+e}function _g(e,t){return e===t||e?.[se]===t}function e_(e=dn(),t,n,r){var i=D.r,a=R;return sc(()=>{var o,s;return cc(()=>{o=s,s=r?.()||[],hf(()=>{_g(n(...s),e)||(t(e,...s),o&&_g(n(...o),e)&&t(null,...o))})}),()=>{let r=a;for(;r!==i&&r.parent!==null&&r.parent.f&33554432;)r=r.parent;let o=()=>{s&&_g(n(...s),e)&&t(null,...s)},c=r.teardown;r.teardown=()=>{o(),c?.()}}}),e}function t_(e=!1){let t=D,n=t.l.u;if(!n)return;let r=()=>gf(t.s);if(e){let e=0,n={},i=hn(()=>{let r=!1,i=t.s;for(let e in i)i[e]!==n[e]&&(n[e]=i[e],r=!0);return r&&e++,e});r=()=>B(i)}n.b.length&&function(e){return ec(`$effect.pre`),tc(0,e)}(()=>{n_(t,r),m(n.b)}),rc(()=>{let e=hf(()=>n.m.map(p));return()=>{for(let t of e)typeof t==`function`&&t()}}),n.a.length&&rc(()=>{n_(t,r),m(n.a)})}function n_(e,t){if(e.l.s)for(let t of e.l.s)B(t);t()}var r_=!1;function i_(e){var t=r_;try{return r_=!1,[e(),r_]}finally{r_=t}}function a_(e,t,n,r){var i=!_t||!!(n&2),o=!!(n&8),s=!!(n&16),c=r,l=!0,u=void 0,d=()=>s&&i?(u??=hn(r),B(u)):(l&&(l=!1,c=s?hf(r):r),c);let f;if(o){var p=se in e||le in e;f=a(e,t)?.set??(p&&t in e?n=>e[t]=n:void 0)}var m,h=!1;o?[m,h]=i_(()=>e[t]):m=e[t],m===void 0&&r!==void 0&&(m=d(),f&&(i&&function(e){throw Error(`https://svelte.dev/e/props_invalid_value`)}({key:t}),f(m)));var g=i?()=>{var n=e[t];return n===void 0?d():(l=!0,n)}:()=>{var n=e[t];return n!==void 0&&(c=void 0),n===void 0?c:n};if(i&&!(n&4))return g;if(f){var _=e.$$legacy;return(function(e,t){return arguments.length>0?((!i||!t||_||h)&&f(t?g():e),e):g()})}var v=(n&1?hn:_n)(g);o&&B(v);var y=R;return(function(e,t){if(arguments.length>0){let n=t?B(v):i&&o?_a(e):e;return M(v,n),c!==void 0&&(c=n),e}return y.f&16384?v.v:B(v)})}function o_(e){D===null&&function(e){throw Error(`https://svelte.dev/e/lifecycle_outside_component`)}({name:`onMount`}),_t&&D.l!==null?function(e){var t=e.l;return t.u??={a:[],b:[],m:[]}}(D).m.push(e):rc(()=>{let t=hf(e);if(typeof t==`function`)return t})}(function(){if(no===void 0){no=window;var e=Element.prototype,t=Node.prototype,n=Text.prototype;ro=a(t,`firstChild`).get,io=a(t,`nextSibling`).get,u(e)&&(e[de]=void 0,e[ue]=null,e[fe]=void 0,e.__e=void 0),u(n)&&(n[pe]=void 0)}})(),typeof window<`u`&&((globalThis.__svelte??={}).v??=new Set).add(`5`);var s_=`penguin-code.draft.v1`,c_=`penguin-code.settings.v1`,K=_a({name:`untitled`,files:[{name:`index.html`,content:`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Hello</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>Hello, ice!</h1>
    <script src="script.js"><\/script>
  </body>
</html>
`},{name:`style.css`,content:`body {
  font-family: system-ui, sans-serif;
  display: grid;
  place-items: center;
  min-height: 100vh;
  margin: 0;
  background: #e8f6ff;
  color: #0b2a4a;
}
`},{name:`script.js`,content:`console.log('Hello from Penguin Code');
`}],active:`index.html`}),q=_a({dirty:!1,rev:0,fileLabel:``,lastSaved:``,cursor:{line:1,col:1,sel:0}}),J=_a({theme:`dark`,fontSize:14,layout:`side`,autoRun:!0,consoleOpen:!0,wrapPreview:!1,splitPct:52}),Y=_a({start:!1,palette:!1,menu:null,find:!1,replace:!1,dialog:null,toasts:[],notice:``,help:!1,runNonce:0,storageOk:!0}),l_=_a({canUndo:!1,canRedo:!1}),X={getSel:null,setSel:null,focus:null,el:null},u_={handle:null};function d_(){return K.files.find(e=>e.name===K.active)||K.files[0]}var f_=1;function Z(e,t=`info`,n=4200){let r=f_++;return Y.toasts.push({id:r,msg:e,kind:t}),n>0&&setTimeout(()=>p_(r),n),r}function p_(e){let t=Y.toasts.findIndex(t=>t.id===e);t>=0&&Y.toasts.splice(t,1)}function m_(e){return new Promise(t=>{Y.dialog={input:!1,confirmText:`OK`,cancelText:`Cancel`,value:``,...e,resolve:t}})}function h_(e){let t=Y.dialog;Y.dialog=null,t?.resolve(e)}function g_(e,t){try{return localStorage.setItem(e,t),Y.storageOk=!0,!0}catch{return Y.storageOk&&(Y.storageOk=!1,Z(`Browser storage is unavailable, so the automatic draft will not be kept. Use File → Save to keep your work.`,`warn`,7e3)),!1}}function __(e){try{return localStorage.getItem(e)}catch{return null}}var e1=0;function t1(){clearTimeout(e1),e1=setTimeout(n1,500)}function n1(){g_(s_,JSON.stringify(o1()))}function r1(){let e=__(c_);if(!e)return!1;try{let t=JSON.parse(e);for(let e of Object.keys(J))e in t&&typeof t[e]==typeof J[e]&&(J[e]=t[e]);return J.fontSize=Math.min(28,Math.max(9,J.fontSize)),J.splitPct=Math.min(80,Math.max(20,J.splitPct)),!0}catch{return!1}}function i1(){g_(c_,JSON.stringify({...J}))}function a1(){let e=__(s_);if(!e)return!1;try{return c1(s1(JSON.parse(e))),!0}catch{return!1}}function o1(){return{format:`penguin-code-project`,version:1,name:K.name,active:K.active,files:K.files.map(e=>({name:e.name,content:e.content}))}}function s1(e){if(!e||typeof e!=`object`||!Array.isArray(e.files))throw Error(`This file is not a Penguin Code project (no "files" list).`);let t=[],n=new Set;for(let r of e.files){if(!r||typeof r.name!=`string`||typeof r.content!=`string`)throw Error(`A file entry in the project is malformed.`);n.has(r.name)||(n.add(r.name),t.push({name:r.name,content:r.content}))}if(!t.length)throw Error(`The project contains no files.`);let r=t.some(t=>t.name===e.active)?e.active:t[0].name;return{name:typeof e.name==`string`&&e.name?e.name:`untitled`,files:t,active:r}}function c1(e){K.name=e.name,K.files=e.files.map(e=>({...e})),K.active=e.active}var l1=[],u1=[],d1=null,f1=0;function p1(){return{name:K.name,files:K.files.map(e=>({name:e.name,content:e.content})),active:K.active,sel:X.getSel?X.getSel():null}}function m1(){l_.canUndo=l1.length>0,l_.canRedo=u1.length>0}function h1(e){let t=performance.now();e&&e===d1&&t-f1<1200?f1=t:(l1.push(p1()),l1.length>300&&l1.shift(),u1=[],d1=e||null,f1=t,m1())}function g1(){q.dirty=!0,q.rev++,t1()}async function _1(e){c1(e),g1(),await uf(),e.sel&&X.setSel&&X.setSel(e.sel)}function e0(){if(!l1.length){Z(`Nothing to undo`,`info`,1500);return}u1.push(p1());let e=l1.pop();d1=null,m1(),_1(e)}function t0(){if(!u1.length){Z(`Nothing to redo`,`info`,1500);return}l1.push(p1());let e=u1.pop();d1=null,m1(),_1(e)}function n0(e,{handle:t=null,fileLabel:n=``,clean:r=!1,undoable:i=!0}={}){i?h1(`load-`+Math.random()):(l1=[],u1=[],d1=null,m1()),c1(e),u_.handle=t,q.fileLabel=n,g1(),r&&(q.dirty=!1),Y.runNonce++,uf().then(()=>X.setSel?X.setSel({start:0,end:0}):X.focus?.())}function r0(e){let t=d_();t&&t.content!==e&&(t.content=e,g1())}function i0(e){K.files.some(t=>t.name===e)&&(K.active=e,t1(),uf().then(()=>X.focus?.()))}function a0(e,t){let n=e.trim();return n?n.length>64?`File names can be at most 64 characters.`:/[\\/:*?"<>|]/.test(n)?`File names cannot contain \\ / : * ? " < > |`:K.files.some(e=>e.name.toLowerCase()===n.toLowerCase()&&e.name!==t)?`A file named "${n}" already exists.`:null:`Please enter a file name.`}function o0(e,t=``){return a0(e)||(h1(`addfile`),K.files.push({name:e.trim(),content:t}),K.active=e.trim(),g1(),uf().then(()=>X.focus?.()),null)}function s0(e,t){let n=a0(t,e);if(n)return n;let r=K.files.find(t=>t.name===e);return r?(h1(`rename`),r.name=t.trim(),K.active===e&&(K.active=r.name),g1(),null):`File not found.`}function c0(e){if(K.files.length<=1)return`A project needs at least one file.`;let t=K.files.findIndex(t=>t.name===e);return t<0?`File not found.`:(h1(`delete`),K.files.splice(t,1),K.active===e&&(K.active=K.files[Math.max(0,t-1)].name),g1(),null)}var l0=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`),Q=(e,t)=>t?`<span class="t-${e}">${l0(t)}</span>`:``,u0=new Set(`break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return super switch this throw try typeof var void while with yield async await static get set`.split(` `)),d0=new Set([`true`,`false`,`null`,`undefined`,`NaN`,`Infinity`]);function f0(e){let t=/\.([a-z0-9]+)$/i.exec(e||``),n=t?t[1].toLowerCase():``;return n===`html`||n===`htm`?`html`:n===`css`?`css`:n===`js`||n===`mjs`?`js`:n===`json`?`json`:n===`md`?`md`:`text`}var p0=/(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\[\s\S])*`?)|(\b0[xX][0-9a-fA-F]+\b|\b\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)|([\s\S])/g;function m0(e){let t=``,n=``,r;for(p0.lastIndex=0;r=p0.exec(e);)if(r[1]!==void 0)t+=Q(`comment`,r[1]);else if(r[2]!==void 0)t+=Q(`string`,r[2]),n=`"`;else if(r[3]!==void 0)t+=Q(`number`,r[3]),n=`0`;else if(r[4]!==void 0){let i=r[4],a=e.charAt(p0.lastIndex);u0.has(i)?t+=Q(`keyword`,i):d0.has(i)?t+=Q(`literal`,i):a===`(`?t+=Q(`func`,i):/^[A-Z]/.test(i)?t+=Q(`type`,i):t+=l0(i),n=i}else{let i=r[5];if(i===`/`&&/^(|[({,=:[!&|?;+\-*%<>~^]|return|typeof)$/.test(n)){let r=e.slice(p0.lastIndex),i=/^(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/.exec(r);if(i){t+=Q(`regex`,`/`+i[0]),p0.lastIndex+=i[0].length,n=`0`;continue}}/[{}()[\];,.<>+\-*/%=!&|?:^~]/.test(i)?t+=Q(`punct`,i):t+=l0(i),/\s/.test(i)||(n=i)}return t}function h0(e){let t=``,n=0,r=!1,i=/(\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b)|(-?\d*\.?\d+(?:px|em|rem|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch|turn)?\b)|([A-Za-z_-][\w-]*)|([\s\S])/g,a;for(;a=i.exec(e);)if(a[1]!==void 0)t+=Q(`comment`,a[1]);else if(a[2]!==void 0)t+=Q(`string`,a[2]);else if(a[3]!==void 0)t+=Q(`keyword`,a[3]);else if(a[4]!==void 0)t+=Q(n>0?`number`:`type`,a[4]);else if(a[5]!==void 0)t+=n>0&&r?Q(`number`,a[5]):l0(a[5]);else if(a[6]!==void 0){let o=a[6],s=e.slice(i.lastIndex).match(/^\s*(.)/);n>0&&!r&&s&&s[1]===`:`?t+=Q(`prop`,o):t+=n>0&&r?s&&s[1]===`(`?Q(`func`,o):Q(`literal`,o):Q(`type`,o)}else{let e=a[7];e===`{`?(n++,r=!1):e===`}`?(n=Math.max(0,n-1),r=!1):e===`:`&&n>0&&!r?r=!0:e===`;`&&(r=!1),t+=/[{}();:,]/.test(e)?Q(`punct`,e):l0(e)}return t}function g0(e){let t=/^(<\/?)([A-Za-z][\w:-]*)([\s\S]*?)(\/?>?)$/.exec(e);if(!t)return l0(e);let n=Q(`punct`,t[1])+Q(`tag`,t[2]),r=/(\s+)|([^\s=/>"']+)|(=)|("[^"]*"?|'[^']*'?)|([\s\S])/g,i,a=!1;for(;i=r.exec(t[3]);)i[1]===void 0?i[2]===void 0?i[3]===void 0?i[4]===void 0?n+=l0(i[5]):(n+=Q(`string`,i[4]),a=!1):(n+=Q(`punct`,`=`),a=!0):(n+=Q(a?`string`:`attr`,i[2]),a=!1):n+=l0(i[1]);return n+Q(`punct`,t[4])}function _0(e){let t=``,n=0,r=e.length;for(;n<r;){let i=e.indexOf(`<`,n);if(i===-1){t+=l0(e.slice(n));break}if(t+=l0(e.slice(n,i)),e.startsWith(`<!--`,i)){let a=e.indexOf(`-->`,i+4);a=a===-1?r:a+3,t+=Q(`comment`,e.slice(i,a)),n=a;continue}let a=i+1,o=``;for(;a<r;){let t=e[a];if(o)t===o&&(o=``);else if(t===`"`||t===`'`)o=t;else if(t===`>`)break;a++}let s=Math.min(r,a+1),c=e.slice(i,s);if(!/^<[!/]?[A-Za-z]/.test(c)){t+=l0(`<`),n=i+1;continue}c.startsWith(`<!`)?t+=Q(`comment`,c):t+=g0(c),n=s;let l=/^<(script|style)\b/i.exec(c);if(l&&!c.endsWith(`/>`)){let i=RegExp(`</`+l[1]+`\\s*>`,`i`),a=e.slice(n),o=i.exec(a),s=o?n+o.index:r,c=e.slice(n,s);t+=l[1].toLowerCase()===`script`?m0(c):h0(c),n=s}}return t}function ev(e){return e.replace(/("(?:[^"\\\n]|\\.)*"?)(\s*:)?|(-?\d+\.?\d*(?:[eE][+-]?\d+)?)|(\btrue\b|\bfalse\b|\bnull\b)|([\s\S])/g,(e,t,n,r,i,a)=>t===void 0?r===void 0?i===void 0?l0(a):Q(`literal`,i):Q(`number`,r):Q(n?`prop`:`string`,t)+l0(n||``))}function tv(e,t){switch(e){case`js`:return m0(t);case`css`:return h0(t);case`html`:return _0(t);case`json`:return ev(t);default:return l0(t)}}var nv=5242880;function rv(){return typeof window<`u`&&window.isSecureContext===!0&&typeof window.showSaveFilePicker==`function`&&typeof window.showOpenFilePicker==`function`}function iv(){return rv()?{direct:!0,label:`Direct file access`,detail:`Files are saved straight to the location you choose.`}:typeof window<`u`&&window.isSecureContext===!1?{direct:!1,label:`Download mode (insecure http)`,detail:`This page is served over plain http from a non-local address, which browsers treat as not secure, so the File System Access API is disabled. Save downloads a file and Open uses a file picker. Use https:// or http://localhost to enable direct saving.`}:{direct:!1,label:`Download mode`,detail:`This browser does not support the File System Access API, so Save downloads a file and Open uses a file picker.`}}function av(e){return(e||`untitled`).replace(/[\\/:*?"<>|]+/g,`-`).trim()||`untitled`}function ov(e,t,n){let r=new Blob([e],{type:n||`text/plain`}),i=URL.createObjectURL(r),a=document.createElement(`a`);a.href=i,a.download=t,a.rel=`noopener`,a.style.display=`none`,document.body.appendChild(a),a.click(),setTimeout(()=>{a.remove(),URL.revokeObjectURL(i)},2e3)}function sv(e){return e&&(e.name===`AbortError`||e.code===20)}async function cv({text:e,suggestedName:t,mime:n,ext:r,desc:i,handle:a,forcePicker:o}){if(rv())try{let s=o?null:a;if(s)try{let t=await s.createWritable();return await t.write(e),await t.close(),{ok:!0,handle:s,label:s.name}}catch(e){if(sv(e))return{ok:!1,cancelled:!0};s=null}s=await window.showSaveFilePicker({suggestedName:t,types:[{description:i,accept:{[n]:[r]}}]});let c=await s.createWritable();return await c.write(e),await c.close(),{ok:!0,handle:s,label:s.name}}catch(e){if(sv(e))return{ok:!1,cancelled:!0};Z(`Direct save failed (${e.message||e.name}). Downloading a copy instead.`,`warn`,6e3)}try{return ov(e,t,n),{ok:!0,handle:null,label:t,downloaded:!0}}catch(e){return Z(`Could not create the download: `+(e.message||e),`error`,7e3),{ok:!1}}}async function lv({as:e=!1}={}){let t=av(K.name),n=await cv({text:JSON.stringify(o1(),null,2),suggestedName:t+`.penguin.json`,mime:`application/json`,ext:`.json`,desc:`Penguin Code project`,handle:u_.handle,forcePicker:e});return n.cancelled?(Z(`Save cancelled`,`info`,1800),!1):n.ok?(u_.handle=n.handle,function(e){q.dirty=!1,q.lastSaved=new Date().toLocaleTimeString([],{hour:`2-digit`,minute:`2-digit`,second:`2-digit`}),e&&(q.fileLabel=e),n1()}(n.label),n.downloaded?Z(`Saved “${n.label}” to your browser's download folder. Use File → Open project to load it again.`,`ok`,5500):Z(`Saved to ${n.label}`,`ok`,2500),!0):!1}async function uv(e){let t=await cv({text:e,suggestedName:av(K.name)+`.html`,mime:`text/html`,ext:`.html`,desc:`Web page`,handle:null,forcePicker:!0});t.cancelled?Z(`Export cancelled`,`info`,1800):t.ok&&Z(`Exported single-file page “${t.label}”`,`ok`,3e3)}async function dv(e){let t=await cv({text:e.content,suggestedName:e.name,mime:`text/plain`,ext:`.`+(e.name.split(`.`).pop()||`txt`),desc:`Source file`,handle:null,forcePicker:!0});t.cancelled?Z(`Cancelled`,`info`,1800):t.ok&&Z(`Saved “${t.label}”`,`ok`,2500)}async function fv(e){if(e.size>nv)throw Error(`“${e.name}” is larger than 5 MB.`);return{name:e.name,text:await e.text()}}function pv(e,t){return new Promise(n=>{let r=document.createElement(`input`);r.type=`file`,r.accept=e,r.multiple=t,r.style.display=`none`,r.setAttribute(`data-testid`,`file-input`),r.id=`pc-file-input`,document.body.appendChild(r);let i=e=>{r.remove(),n(e)};r.addEventListener(`change`,()=>i(Array.from(r.files||[]))),r.addEventListener(`cancel`,()=>i([])),r.click()})}async function mv(e){let t=e===`project`?`.json,application/json`:`.html,.htm,.css,.js,.mjs,.json,.md,.txt,.svg`,n=[],r=null;try{if(rv()){let t=await window.showOpenFilePicker({multiple:e!==`project`,types:[e===`project`?{description:`Penguin Code project`,accept:{"application/json":[`.json`]}}:{description:`Source files`,accept:{"text/plain":[`.html`,`.htm`,`.css`,`.js`,`.mjs`,`.json`,`.md`,`.txt`,`.svg`]}}]});for(let e of t)n.push(await e.getFile());r=t.length===1?t[0]:null}else n=await pv(t,e!==`project`)}catch(e){if(sv(e))return;Z(`Could not open the file: `+(e.message||e),`error`,6e3);return}n.length&&await hv(n,e,r)}async function hv(e,t=`auto`,n=null){let r=[];for(let t of e)try{r.push(await fv(t))}catch(e){Z(e.message||String(e),`error`,6e3)}if(r.length){if(r.length===1&&(t===`project`||t===`auto`)&&/\.json$/i.test(r[0].name))try{let e=s1(JSON.parse(r[0].text));n0(e,{handle:n,fileLabel:r[0].name,clean:!0}),Z(`Opened project “${e.name}” from ${r[0].name}`,`ok`,3e3),Y.start=!1;return}catch(e){if(t===`project`){Z(`“${r[0].name}” is not a valid Penguin Code project: ${e.message}`,`error`,7e3);return}}gv(r)}}function gv(e){let t=0,n=``;for(let r of e){let e=r.name;if(f0(e)===`text`&&!/\.(txt|svg|md)$/i.test(e)){Z(`Skipped “${e}”: unsupported file type.`,`warn`,5e3);continue}if(r.text.includes(`\0`)){Z(`Skipped “${e}”: it looks like a binary file.`,`warn`,5e3);continue}let i=2,a=e.lastIndexOf(`.`),o=a>0?e.slice(0,a):e,s=a>0?e.slice(a):``;for(;a0(e)&&!(i>99);)e=`${o}-${i++}${s}`;o0(e,r.text)||(t++,n=e)}t?(Z(`Imported ${t} file${t>1?`s`:``}${n?` (now editing `+n+`)`:``}`,`ok`,3500),Y.start=!1):e.length||Z(`Nothing was imported.`,`warn`)}var _v=`(function(){
  var P = window.parent;
  function fmt(v, depth){
    depth = depth || 0;
    try {
      if (v === null) return 'null';
      if (v === undefined) return 'undefined';
      var t = typeof v;
      if (t === 'string') return depth ? JSON.stringify(v) : v;
      if (t === 'function') return 'ƒ ' + (v.name || 'anonymous') + '()';
      if (t === 'symbol' || t === 'bigint') return String(v) + (t === 'bigint' ? 'n' : '');
      if (t !== 'object') return String(v);
      if (v instanceof Error) return (v.stack || (v.name + ': ' + v.message));
      if (typeof Node !== 'undefined' && v instanceof Node) return '<' + (v.nodeName || 'node').toLowerCase() + (v.id ? '#' + v.id : '') + '>';
      if (depth > 2) return Array.isArray(v) ? '[…]' : '{…}';
      if (Array.isArray(v)) {
        var a = v.slice(0, 40).map(function(x){ return fmt(x, depth + 1); });
        if (v.length > 40) a.push('… ' + (v.length - 40) + ' more');
        return '[' + a.join(', ') + ']';
      }
      var keys = Object.keys(v).slice(0, 30);
      var ctor = v.constructor && v.constructor.name && v.constructor.name !== 'Object' ? v.constructor.name + ' ' : '';
      return ctor + '{' + keys.map(function(k){ return k + ': ' + fmt(v[k], depth + 1); }).join(', ') + '}';
    } catch (e) { return '[unprintable]'; }
  }
  function send(level, args){
    try { P.postMessage({ __pc: true, type: 'log', level: level, text: Array.prototype.map.call(args, function(x){ return fmt(x, 0); }).join(' ') }, '*'); } catch (e) {}
  }
  ['log','info','warn','error','debug'].forEach(function(l){
    var orig = console[l];
    console[l] = function(){ send(l, arguments); try { orig.apply(console, arguments); } catch (e) {} };
  });
  window.addEventListener('error', function(e){
    var where = e.filename ? ' (' + String(e.filename).replace(/^.*\\//, '') + (e.lineno ? ':' + e.lineno : '') + ')' : '';
    send('error', [(e.message || 'Script error') + where]);
  });
  window.addEventListener('unhandledrejection', function(e){
    send('error', ['Unhandled promise rejection: ' + fmt(e.reason, 1)]);
  });
  window.addEventListener('message', function(e){
    var d = e.data;
    if (!d || !d.__pc || d.type !== 'eval') return;
    try {
      var r = (0, eval)(d.code);
      P.postMessage({ __pc: true, type: 'log', level: 'result', text: fmt(r, 1) }, '*');
    } catch (err) { send('error', [err && err.message ? err.message : String(err)]); }
  });
  P.postMessage({ __pc: true, type: 'ready' }, '*');
})();`;function ey(e){let t=e.find(e=>e.name.toLowerCase()===`index.html`);if(t)return t.name;let n=e.find(e=>/\.html?$/i.test(e.name));return n?n.name:null}function ty(e,{instrument:t=!0}={}){let n=ey(e),r=new Map(e.map(e=>[e.name,e])),i=e=>{let t=e.split(/[?#]/)[0].replace(/^\.\//,``).replace(/^\//,``);return r.get(t)},a;if(a=n?r.get(n).content:`<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:2rem;color:#456"><h3>No HTML file</h3><p>Add an <code>index.html</code> file to see a preview.</p></body>`,a=a.replace(/<link\b[^>]*>/gi,e=>{if(!/rel\s*=\s*["']?stylesheet/i.test(e))return e;let t=/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(e);if(!t)return e;let n=t[1]??t[2]??t[3];if(/^(https?:)?\/\//i.test(n)||/^data:/i.test(n))return e;let r=i(n);return r?`<style data-file="${r.name}">
${r.content.replace(/<\/(style)/gi,`<\\/$1`)}
</style>`:`<script>console.warn(${JSON.stringify(`Penguin Code: stylesheet not found: `+n)})<\/script>`}),a=a.replace(/<script\b([^>]*)>\s*<\/script\s*>/gi,(e,t)=>{let n=/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(t);if(!n)return e;let r=n[1]??n[2]??n[3];if(/^(https?:)?\/\//i.test(r)||/^data:/i.test(r))return e;let a=i(r);return a?`<script${t.replace(n[0],``).replace(/\s+/g,` `)} data-file="${a.name}">
${a.content.replace(/<\/(script)/gi,`<\\/$1`)}
//# sourceURL=${a.name}
<\/script>`:`<script>console.warn(${JSON.stringify(`Penguin Code: script not found: `+r)})<\/script>`}),t){let e=`<script>${_v}<\/script>`;a=/<head[^>]*>/i.test(a)?a.replace(/<head[^>]*>/i,t=>t+e):/<html[^>]*>/i.test(a)?a.replace(/<html[^>]*>/i,t=>t+`<head>`+e+`</head>`):e+a}return a}var ny=Object.assign({"./aurora/index.html":`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Aurora Flow</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <canvas id="sky" aria-label="Animated aurora flow field"></canvas>
    <aside class="panel">
      <h1>Aurora Flow</h1>
      <p class="hint">Thousands of particles ride an invisible noise field. Move the mouse to stir it.</p>

      <label>Particles <output id="o-count">1500</output>
        <input id="count" type="range" min="100" max="4000" step="100" value="1500" />
      </label>
      <label>Speed <output id="o-speed">1.2</output>
        <input id="speed" type="range" min="0.2" max="4" step="0.1" value="1.2" />
      </label>
      <label>Turbulence <output id="o-turb">1.0</output>
        <input id="turb" type="range" min="0.2" max="3" step="0.1" value="1" />
      </label>
      <label>Hue <output id="o-hue">150</output>
        <input id="hue" type="range" min="0" max="360" step="1" value="150" />
      </label>
      <label>Trail fade <output id="o-fade">0.06</output>
        <input id="fade" type="range" min="0.01" max="0.3" step="0.01" value="0.06" />
      </label>

      <div class="buttons">
        <button id="pause">Pause</button>
        <button id="clear">Clear sky</button>
        <button id="reseed">New field</button>
      </div>
      <p class="stats" id="stats"></p>
    </aside>
    <script src="script.js"><\/script>
  </body>
</html>
`,"./aurora/script.js":`/*
 * Aurora Flow — a particle flow field drawn on <canvas>.
 *
 * Every particle samples a smooth value-noise field to pick its heading.
 * Instead of clearing the canvas each frame we paint a translucent
 * dark rectangle, which leaves glowing trails behind the particles.
 * Try the sliders, then edit the code: change \`fieldAngle()\` for a new look!
 */

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const params = { count: 1500, speed: 1.2, turb: 1, hue: 150, fade: 0.06 };
let particles = [];
let paused = false;
let seed = 7;
let time = 0;
const mouse = { x: -9999, y: -9999 };

// ---------- tiny seeded value noise ----------
function hash(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fieldAngle(x, y) {
  const scale = 0.0028 * params.turb;
  const n = noise(x * scale, y * scale + time * 0.05) + 0.5 * noise(x * scale * 2.3 + 40, y * scale * 2.3 - time * 0.08);
  return n * Math.PI * 3.2;
}

// ---------- particles ----------
function spawn(p = {}) {
  p.x = Math.random() * canvas.width;
  p.y = Math.random() * canvas.height;
  p.life = 80 + Math.random() * 220;
  p.shade = Math.random();
  return p;
}
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.fillStyle = '#040b1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
function syncCount() {
  while (particles.length < params.count) particles.push(spawn());
  particles.length = params.count;
}

function step() {
  if (!paused) {
    time += 0.016 * params.speed;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = \`rgba(4, 11, 26, \${params.fade})\`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    const dpr = canvas.width / window.innerWidth;
    for (const p of particles) {
      let a = fieldAngle(p.x / dpr, p.y / dpr);
      // gentle push away from the mouse
      const dx = p.x / dpr - mouse.x;
      const dy = p.y / dpr - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 14000) a = Math.atan2(dy, dx) + (1 - d2 / 14000) * 0.6;
      const v = params.speed * (0.8 + p.shade * 0.9) * dpr;
      const nx = p.x + Math.cos(a) * v;
      const ny = p.y + Math.sin(a) * v;
      const hue = params.hue + p.shade * 70 - 20 + Math.sin(time + p.x * 0.002) * 20;
      ctx.strokeStyle = \`hsla(\${hue}, 90%, \${55 + p.shade * 20}%, 0.55)\`;
      ctx.lineWidth = dpr * (0.6 + p.shade * 0.8);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      p.x = nx;
      p.y = ny;
      if (--p.life < 0 || nx < 0 || ny < 0 || nx > canvas.width || ny > canvas.height) spawn(p);
    }
  }
  requestAnimationFrame(step);
}

// ---------- controls ----------
function bind(id, key, fmt = (v) => v) {
  const el = $(id);
  const out = $('o-' + (id === 'turb' ? 'turb' : id));
  const apply = () => {
    params[key] = parseFloat(el.value);
    out.textContent = fmt(params[key]);
    if (key === 'count') syncCount();
  };
  el.addEventListener('input', apply);
  apply();
}
bind('count', 'count');
bind('speed', 'speed', (v) => v.toFixed(1));
bind('turb', 'turb', (v) => v.toFixed(1));
bind('hue', 'hue');
bind('fade', 'fade', (v) => v.toFixed(2));

$('pause').addEventListener('click', (e) => {
  paused = !paused;
  e.target.textContent = paused ? 'Resume' : 'Pause';
});
$('clear').addEventListener('click', resize);
$('reseed').addEventListener('click', () => {
  seed = Math.floor(Math.random() * 100000);
  resize();
  console.log('New noise field, seed', seed);
});
window.addEventListener('resize', resize);
window.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

setInterval(() => {
  $('stats').textContent = \`\${particles.length} particles · t=\${time.toFixed(1)}s · seed \${seed}\`;
}, 500);

resize();
syncCount();
step();
console.log('Aurora Flow running with', particles.length, 'particles');
`,"./aurora/style.css":`* {
  box-sizing: border-box;
}
html,
body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: #040b1a;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #dff3ff;
}
#sky {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.panel {
  position: fixed;
  top: 12px;
  left: 12px;
  width: 230px;
  padding: 14px 16px 12px;
  border-radius: 14px;
  background: rgba(8, 24, 48, 0.62);
  border: 1px solid rgba(150, 220, 255, 0.22);
  backdrop-filter: blur(8px);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
}
h1 {
  margin: 0 0 4px;
  font-size: 18px;
  letter-spacing: 0.04em;
  background: linear-gradient(90deg, #6bffc8, #7fb8ff);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hint {
  margin: 0 0 10px;
  font-size: 11.5px;
  line-height: 1.4;
  color: #9db9d0;
}
label {
  display: block;
  font-size: 12px;
  margin: 8px 0;
}
output {
  float: right;
  color: #6bffc8;
  font-variant-numeric: tabular-nums;
}
input[type="range"] {
  width: 100%;
  margin: 4px 0 0;
  accent-color: #52e3b0;
}
.buttons {
  display: flex;
  gap: 6px;
  margin-top: 12px;
}
button {
  flex: 1;
  padding: 6px 4px;
  font: inherit;
  font-size: 12px;
  color: #dff3ff;
  background: rgba(120, 190, 255, 0.14);
  border: 1px solid rgba(150, 220, 255, 0.3);
  border-radius: 8px;
  cursor: pointer;
}
button:hover {
  background: rgba(120, 190, 255, 0.28);
}
.stats {
  margin: 10px 0 0;
  font-size: 11px;
  color: #7e9bb3;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 520px) {
  .panel {
    width: 180px;
    padding: 10px;
  }
  .hint {
    display: none;
  }
}
`,"./charts/data.js":`// Dataset generator for Chart Studio.
// Everything is deterministic: the same (dataset, seed, noise) always yields the same numbers.

// mulberry32: a tiny, fast seeded PRNG returning floats in [0, 1)
function makePrng(seed) {
  var a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Each dataset describes labels, number format, and one base() curve per series.
// base(i, n) returns the noise-free value at point i of n; noise is applied by generateDataset().
var DATASET_DEFS = {
  sales: {
    title: 'Monthly sales',
    subtitle: 'Revenue per product line across one year (thousands of dollars).',
    unit: { prefix: '$', suffix: 'k', decimals: 0 },
    labels: MONTHS,
    series: [
      { name: 'Hardware', color: '#2f80ed', base: function (i) { return 80 + 22 * Math.sin((i - 8) / 12 * 2 * Math.PI) + i * 2; } },
      { name: 'Software', color: '#14b8a6', base: function (i) { return 55 + i * 6.5; } },
      { name: 'Services', color: '#f59e0b', base: function (i) { return 42 + 14 * Math.sin(i / 12 * 4 * Math.PI) + i * 1.5; } }
    ]
  },
  penguins: {
    title: 'Penguin colony counts',
    subtitle: 'Breeding pairs counted at three survey sites, 2012 to 2023.',
    unit: { prefix: '', suffix: '', decimals: 0 },
    labels: ['2012', '2013', '2014', '2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023'],
    series: [
      { name: 'Emperor', color: '#38bdf8', base: function (i) { return 5200 - i * 90 + 300 * Math.sin(i / 2); } },
      { name: 'Adelie', color: '#6366f1', base: function (i) { return 3100 + i * 210; } },
      { name: 'Chinstrap', color: '#ec4899', base: function (i) { return 2400 + 700 * Math.sin(i / 3.2) - i * 40; } },
      { name: 'Gentoo', color: '#22c55e', base: function (i) { return 1500 + i * 120 + 120 * Math.cos(i); } }
    ]
  },
  temperature: {
    title: 'Average temperature',
    subtitle: 'Mean monthly temperature in degrees Celsius for three cities.',
    unit: { prefix: '', suffix: '\\u00B0C', decimals: 1 },
    labels: MONTHS,
    series: [
      { name: 'Reykjavik', color: '#60a5fa', base: function (i) { return 4.5 - 8 * Math.cos(i / 12 * 2 * Math.PI) - 0.5; } },
      { name: 'Oslo', color: '#a78bfa', base: function (i) { return 7.5 - 14 * Math.cos(i / 12 * 2 * Math.PI); } },
      { name: 'Cape Town', color: '#fb923c', base: function (i) { return 17.5 + 5 * Math.cos(i / 12 * 2 * Math.PI); } }
    ]
  }
};

// generateDataset(key, seed, noise) -> { key, title, subtitle, unit, labels, series: [{name, color, values}] }
// noise is 0..1: the amount of random wobble relative to each series' own scale.
function generateDataset(key, seed, noise) {
  var def = DATASET_DEFS[key];
  var n = def.labels.length;
  var series = def.series.map(function (s, si) {
    var rand = makePrng(seed * 7919 + si * 104729 + 17); // independent stream per series
    var raw = [];
    var lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < n; i++) {
      var b = s.base(i, n);
      raw.push(b);
      lo = Math.min(lo, b); hi = Math.max(hi, b);
    }
    var scale = Math.max(hi - lo, Math.abs(hi) * 0.25, 1);
    var dec = Math.pow(10, def.unit.decimals);
    var values = raw.map(function (b) {
      var wobble = (rand() + rand() + rand() - 1.5) / 1.5; // roughly -1..1, bell-shaped
      var v = b + wobble * noise * scale * 0.6;
      return Math.round(v * dec) / dec;
    });
    return { name: s.name, color: s.color, values: values };
  });
  return { key: key, title: def.title, subtitle: def.subtitle, unit: def.unit, labels: def.labels.slice(), series: series };
}
`,"./charts/index.html":`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Chart Studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="app">
    <header class="head">
      <div>
        <h1>Chart Studio</h1>
        <p class="sub" id="subtitle"></p>
      </div>
      <div class="controls">
        <label class="ctl">Dataset
          <select id="dataset"></select>
        </label>
        <div class="ctl">Chart
          <div class="seg" id="type" role="group" aria-label="Chart type">
            <button type="button" data-type="bar" class="on">Bar</button>
            <button type="button" data-type="line">Line</button>
            <button type="button" data-type="donut">Donut</button>
          </div>
        </div>
        <label class="ctl">Noise <output id="noise-o">30%</output>
          <input type="range" id="noise" min="0" max="100" value="30">
        </label>
        <label class="ctl seed">Seed
          <input type="number" id="seed" min="1" max="999999" value="2024">
        </label>
        <button type="button" id="randomize" class="primary">Randomize</button>
      </div>
    </header>

    <section class="stats" id="stats" aria-live="polite"></section>

    <section class="card chart-card">
      <div class="chart-head">
        <h2 id="chart-title"></h2>
        <div class="legend" id="legend" role="group" aria-label="Series (click to toggle)"></div>
      </div>
      <div class="chart-wrap" id="chart-wrap">
        <svg id="chart" viewBox="0 0 900 400" role="img" aria-label="Chart"></svg>
        <div class="tooltip" id="tooltip" hidden></div>
      </div>
    </section>

    <section class="card">
      <h2>Data table <small>(click a header to sort)</small></h2>
      <div class="table-wrap"><table id="table"></table></div>
    </section>
  </div>
  <script src="data.js"><\/script>
  <script src="script.js"><\/script>
</body>
</html>
`,"./charts/script.js":`/*
 * Chart Studio - a tiny dashboard drawn with hand-written inline SVG (no libraries).
 *
 *  - Datasets come from generateDataset() in data.js: deterministic per (dataset, seed, noise)
 *    thanks to a seeded PRNG, so "Randomize" just picks a new seed.
 *  - Three chart types: grouped bars, smooth line + area, donut (one slice per visible series).
 *  - Animated transitions: displayed values (\`disp\`) are tweened towards the target data with
 *    requestAnimationFrame and the SVG markup is rebuilt each frame. Switching chart type or dataset
 *    grows the chart in from zero; changing noise / seed morphs the current values.
 *  - Hover tooltips, legend chips that toggle series, summary stats (min / max / mean / total)
 *    and a sortable table that mirrors the data and highlights the hovered row.
 */
(function () {
  'use strict';

  var W = 900, H = 400;
  var M = { l: 58, r: 20, t: 16, b: 34 };
  var PW = W - M.l - M.r, PH = H - M.t - M.b;
  var TYPE_NAMES = { bar: 'bar chart', line: 'line chart', donut: 'donut chart' };

  var $ = function (id) { return document.getElementById(id); };
  var svg = $('chart'), tip = $('tooltip'), wrap = $('chart-wrap');

  var state = { key: 'sales', seed: 2024, noise: 0.3, type: 'bar', hidden: {}, sort: { col: 'label', dir: 1 }, data: null };
  var disp = { vals: [], vis: [] };   // currently displayed (animated) numbers
  var scale = { min: 0, max: 1, step: 0.2 };
  var hover = { i: -1, s: -1 };
  var anim = null;

  // ---------- helpers ----------
  function r1(n) { return Math.round(n * 10) / 10; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function niceNum(x) {
    var e = Math.floor(Math.log(x) / Math.LN10), f = x / Math.pow(10, e);
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * Math.pow(10, e);
  }
  function fmt(v, extra) {
    var u = state.data.unit, d = u.decimals + (extra || 0);
    var s = Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
    return (v < 0 && Math.round(Math.abs(v) * Math.pow(10, d)) > 0 ? '\\u2212' : '') + u.prefix + s + u.suffix;
  }
  function axisFmt(v) {
    var u = state.data.unit, a = Math.abs(v), s;
    s = a >= 1000 ? (Math.round(a / 100) / 10) + 'k' : String(parseFloat(a.toFixed(2)));
    return (v < 0 ? '\\u2212' : '') + u.prefix + s + (a >= 1000 ? '' : u.suffix);
  }
  function visibleIdx() {
    var out = [];
    state.data.series.forEach(function (s, i) { if (!state.hidden[s.name]) out.push(i); });
    return out;
  }
  function X(i) { return M.l + PW * (i + 0.5) / state.data.labels.length; }
  function Y(v) { return M.t + PH * (1 - (v - scale.min) / (scale.max - scale.min)); }

  function computeScale() {
    var lo = 0, hi = 0;
    visibleIdx().forEach(function (s) {
      state.data.series[s].values.forEach(function (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    });
    if (hi === lo) hi = lo + 1;
    var step = niceNum((hi - lo) / 5);
    scale = { min: Math.floor(lo / step + 1e-9) * step, max: Math.ceil(hi / step - 1e-9) * step, step: step };
  }

  // ---------- animation ----------
  function startAnim(fromZero) {
    var d = state.data;
    var target = {
      vals: d.series.map(function (s) { return s.values.slice(); }),
      vis: d.series.map(function (s) { return state.hidden[s.name] ? 0 : 1; })
    };
    var same = disp.vals.length === target.vals.length && disp.vals[0] && disp.vals[0].length === d.labels.length;
    var from;
    if (fromZero || !same) {
      from = { vals: target.vals.map(function (r) { return r.map(function () { return 0; }); }), vis: target.vis.slice() };
    } else {
      from = { vals: disp.vals.map(function (r) { return r.slice(); }), vis: disp.vis.slice() };
    }
    computeScale();
    if (anim) cancelAnimationFrame(anim.raf);
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var dur = reduce ? 0 : (fromZero || !same ? 700 : 450), t0 = performance.now();
    anim = { raf: 0, target: target };
    (function step(now) {
      var t = dur ? Math.min(1, (now - t0) / dur) : 1, e = ease(t);
      disp = {
        vals: target.vals.map(function (row, s) { return row.map(function (v, i) { return from.vals[s][i] + (v - from.vals[s][i]) * e; }); }),
        vis: target.vis.map(function (v, s) { return from.vis[s] + (v - from.vis[s]) * e; })
      };
      render();
      if (t < 1) anim.raf = requestAnimationFrame(step); else anim = null;
    })(t0);
  }

  // ---------- chart rendering ----------
  function axes() {
    var out = '', n = Math.round((scale.max - scale.min) / scale.step), k, v;
    for (k = 0; k <= n; k++) {
      v = parseFloat((scale.min + k * scale.step).toFixed(6));
      var y = r1(Y(v));
      out += '<line x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + y + '" y2="' + y + '" stroke="' + (v === 0 ? '#9fb0c8' : '#e6ecf4') + '"/>';
      out += '<text x="' + (M.l - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + axisFmt(v) + '</text>';
    }
    state.data.labels.forEach(function (l, i) {
      out += '<text x="' + r1(X(i)) + '" y="' + (H - 12) + '" text-anchor="middle">' + l + '</text>';
    });
    return out;
  }

  function renderBars() {
    var d = state.data, n = d.labels.length, gw = PW / n, vs = visibleIdx(), k = Math.max(vs.length, 1);
    var bw = Math.min(gw * 0.74 / k, 44), y0 = Y(0), out = axes();
    if (hover.i >= 0) out += '<rect x="' + r1(M.l + hover.i * gw) + '" y="' + M.t + '" width="' + r1(gw) + '" height="' + PH + '" fill="#2f80ed" opacity=".07" rx="6"/>';
    d.series.forEach(function (s, si) {
      if (disp.vis[si] < 0.01) return;
      var slot = Math.max(vs.indexOf(si), 0);
      for (var i = 0; i < n; i++) {
        var v = disp.vals[si][i] * disp.vis[si], yv = Y(v);
        var x = X(i) - bw * k / 2 + slot * bw;
        out += '<rect x="' + r1(x + 1) + '" y="' + r1(Math.min(y0, yv)) + '" width="' + r1(Math.max(bw - 2, 1)) + '" height="' + r1(Math.abs(y0 - yv)) +
          '" rx="3" fill="' + s.color + '" opacity="' + (hover.i < 0 || hover.i === i ? 1 : 0.55) + '"/>';
      }
    });
    return out;
  }

  function curve(p) {
    var d = 'M' + r1(p[0][0]) + ',' + r1(p[0][1]);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += 'C' + r1(p1[0] + (p2[0] - p0[0]) / 6) + ',' + r1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        r1(p2[0] - (p3[0] - p1[0]) / 6) + ',' + r1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + r1(p2[0]) + ',' + r1(p2[1]);
    }
    return d;
  }

  function renderLines() {
    var d = state.data, n = d.labels.length, y0 = Y(0), defs = '', areas = '', lines = '', dots = '';
    var out = axes();
    d.series.forEach(function (s, si) {
      var vis = disp.vis[si];
      if (vis < 0.01) return;
      var pts = disp.vals[si].map(function (v, i) { return [X(i), Y(v * vis)]; });
      var c = curve(pts);
      defs += '<linearGradient id="ag' + si + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s.color + '" stop-opacity=".32"/><stop offset="1" stop-color="' + s.color + '" stop-opacity="0"/></linearGradient>';
      areas += '<path d="' + c + 'L' + r1(pts[n - 1][0]) + ',' + r1(y0) + 'L' + r1(pts[0][0]) + ',' + r1(y0) + 'Z" fill="url(#ag' + si + ')" opacity="' + vis + '"/>';
      lines += '<path d="' + c + '" fill="none" stroke="' + s.color + '" stroke-width="2.5" stroke-linecap="round" opacity="' + vis + '"/>';
      pts.forEach(function (p, i) {
        dots += '<circle cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="' + (i === hover.i ? 6 : 3.5) + '" fill="#fff" stroke="' + s.color + '" stroke-width="2.2" opacity="' + vis + '"/>';
      });
    });
    var guide = hover.i >= 0 ? '<line x1="' + r1(X(hover.i)) + '" x2="' + r1(X(hover.i)) + '" y1="' + M.t + '" y2="' + (M.t + PH) + '" stroke="#9fb0c8" stroke-dasharray="4 4"/>' : '';
    return '<defs>' + defs + '</defs>' + out + guide + areas + lines + dots;
  }

  function arc(cx, cy, R, r, a0, a1) {
    if (a1 - a0 > Math.PI * 2 - 0.0001) a1 = a0 + Math.PI * 2 - 0.0001;
    var lg = a1 - a0 > Math.PI ? 1 : 0;
    function p(rad, a) { return r1(cx + rad * Math.cos(a)) + ',' + r1(cy + rad * Math.sin(a)); }
    return 'M' + p(R, a0) + 'A' + R + ',' + R + ' 0 ' + lg + ' 1 ' + p(R, a1) + 'L' + p(r, a1) + 'A' + r + ',' + r + ' 0 ' + lg + ' 0 ' + p(r, a0) + 'Z';
  }

  function seriesTotals(vals, vis) {
    return vals.map(function (row, s) { return Math.max(0, row.reduce(function (a, b) { return a + b; }, 0) * vis[s]); });
  }

  function renderDonut() {
    var d = state.data, cx = 300, cy = 200, R = 160, r = 100, out = '';
    var cur = seriesTotals(disp.vals, disp.vis);
    var tgt = anim ? seriesTotals(anim.target.vals, anim.target.vis) : cur;
    var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
    var denom = Math.max(sum(cur), sum(tgt));
    var full = seriesTotals(d.series.map(function (s) { return s.values; }), d.series.map(function (s) { return state.hidden[s.name] ? 0 : 1; }));
    var fullSum = sum(full), a = -Math.PI / 2;
    if (denom <= 0) return '<text x="' + cx + '" y="' + cy + '" text-anchor="middle">No series selected</text>';
    d.series.forEach(function (s, si) {
      if (cur[si] <= 0) return;
      var sweep = cur[si] / denom * Math.PI * 2, mid = a + sweep / 2, off = hover.s === si ? 8 : 0;
      out += '<path data-s="' + si + '" d="' + arc(cx, cy, R, r, a, a + sweep) + '" fill="' + s.color + '" stroke="#fff" stroke-width="2" transform="translate(' +
        r1(Math.cos(mid) * off) + ',' + r1(Math.sin(mid) * off) + ')" opacity="' + (hover.s < 0 || hover.s === si ? 1 : 0.5) + '"/>';
      a += sweep;
    });
    var hs = hover.s >= 0 && fullSum > 0 ? hover.s : -1;
    out += '<text class="center-v" x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle">' + (hs >= 0 ? Math.round(full[hs] / fullSum * 100) + '%' : fmt(fullSum)) + '</text>';
    out += '<text class="center-k" x="' + cx + '" y="' + (cy + 26) + '" text-anchor="middle">' + (hs >= 0 ? d.series[hs].name : 'total') + '</text>';
    d.series.forEach(function (s, si) {
      var y = 130 + si * 36, off = state.hidden[s.name];
      out += '<g opacity="' + (off ? 0.4 : 1) + '"><circle cx="560" cy="' + y + '" r="6" fill="' + (off ? '#cbd5e1' : s.color) + '"/>' +
        '<text class="ink" x="576" y="' + (y + 5) + '">' + s.name + '</text>' +
        '<text x="' + (W - 30) + '" y="' + (y + 5) + '" text-anchor="end">' + (off ? 'hidden' : fmt(full[si]) + '  \\u00B7  ' + Math.round(full[si] / fullSum * 100) + '%') + '</text></g>';
    });
    return out;
  }

  function render() {
    svg.innerHTML = state.type === 'bar' ? renderBars() : state.type === 'line' ? renderLines() : renderDonut();
  }

  // ---------- tooltip & hover ----------
  function rowsFor(i) {
    var d = state.data;
    return visibleIdx().map(function (s) {
      return '<div><span class="l"><i style="background:' + d.series[s].color + '"></i>' + d.series[s].name + '</span><em>' + fmt(d.series[s].values[i]) + '</em></div>';
    }).join('');
  }
  function placeTip(e) {
    var wr = wrap.getBoundingClientRect(), x = e.clientX - wr.left, y = e.clientY - wr.top;
    tip.hidden = false;
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(0, x + 16 + tw > wr.width ? x - tw - 16 : x + 16) + 'px';
    tip.style.top = Math.max(0, Math.min(y - th / 2, wr.height - th)) + 'px';
  }
  function setHover(i, s) {
    if (i === hover.i && s === hover.s) return;
    hover.i = i; hover.s = s;
    render();
    highlightRow();
  }
  svg.addEventListener('mousemove', function (e) {
    var d = state.data;
    if (state.type === 'donut') {
      var el = e.target.closest ? e.target.closest('[data-s]') : null;
      var s = el ? Number(el.dataset.s) : -1;
      setHover(-1, s);
      if (s < 0) { tip.hidden = true; return; }
      var total = seriesTotals(d.series.map(function (x) { return x.values; }), d.series.map(function (x) { return state.hidden[x.name] ? 0 : 1; }));
      var tsum = total.reduce(function (a, b) { return a + b; }, 0);
      tip.innerHTML = '<b>' + d.series[s].name + '</b><div><span class="l"><i style="background:' + d.series[s].color + '"></i>Total</span><em>' + fmt(total[s]) +
        '</em></div><div><span class="l">Share</span><em>' + Math.round(total[s] / tsum * 100) + '%</em></div>';
    } else {
      var rect = svg.getBoundingClientRect(), sx = (e.clientX - rect.left) * W / rect.width;
      var i = Math.floor((sx - M.l) / (PW / d.labels.length));
      if (i < 0 || i >= d.labels.length) { setHover(-1, -1); tip.hidden = true; return; }
      setHover(i, -1);
      tip.innerHTML = '<b>' + d.labels[i] + '</b>' + rowsFor(i);
    }
    placeTip(e);
  });
  svg.addEventListener('mouseleave', function () { tip.hidden = true; setHover(-1, -1); });

  // ---------- legend, stats, table ----------
  function renderLegend() {
    var box = $('legend');
    box.innerHTML = '';
    state.data.series.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.hidden[s.name] ? ' off' : '');
      b.style.setProperty('--c', s.color);
      b.setAttribute('aria-pressed', !state.hidden[s.name]);
      b.innerHTML = '<i></i>' + s.name;
      b.addEventListener('click', function () {
        if (!state.hidden[s.name] && visibleIdx().length === 1) return; // keep at least one series
        state.hidden[s.name] = !state.hidden[s.name];
        refresh(false);
      });
      box.appendChild(b);
    });
  }

  function renderStats() {
    var d = state.data, min = null, max = null, total = 0, count = 0;
    visibleIdx().forEach(function (s) {
      d.series[s].values.forEach(function (v, i) {
        var at = d.series[s].name + ', ' + d.labels[i];
        if (!min || v < min.v) min = { v: v, at: at };
        if (!max || v > max.v) max = { v: v, at: at };
        total += v; count++;
      });
    });
    function card(k, v, n) { return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>'; }
    $('stats').innerHTML =
      card('Minimum', fmt(min.v), min.at) + card('Maximum', fmt(max.v), max.at) +
      card('Mean', fmt(total / count, 1), count + ' values') + card('Total', fmt(total), visibleIdx().length + ' series');
  }

  function renderTable() {
    var d = state.data, srt = state.sort, idx = d.labels.map(function (_, i) { return i; });
    idx.sort(function (a, b) {
      var va = srt.col === 'label' ? a : d.series[srt.col].values[a];
      var vb = srt.col === 'label' ? b : d.series[srt.col].values[b];
      return (va - vb) * srt.dir || a - b;
    });
    function th(col, text, color, dim) {
      var on = srt.col === col;
      return '<th class="' + (dim ? 'dim' : '') + '" aria-sort="' + (on ? (srt.dir > 0 ? 'ascending' : 'descending') : 'none') + '"' + (color ? ' style="--c:' + color + '"' : '') + '>' +
        '<button type="button" class="th-btn" data-col="' + col + '">' + (color ? '<span class="sw"></span>' : '') + text +
        ' <span class="arrow">' + (on ? (srt.dir > 0 ? '\\u25B2' : '\\u25BC') : '') + '</span></button></th>';
    }
    var html = '<thead><tr>' + th('label', 'Period') + d.series.map(function (s, i) { return th(i, s.name, s.color, state.hidden[s.name]); }).join('') + '</tr></thead><tbody>';
    idx.forEach(function (i) {
      html += '<tr data-i="' + i + '"><td>' + d.labels[i] + '</td>' + d.series.map(function (s) {
        return '<td class="' + (state.hidden[s.name] ? 'dim' : '') + '">' + fmt(s.values[i]) + '</td>';
      }).join('') + '</tr>';
    });
    html += '</tbody><tfoot><tr><td>Mean</td>' + d.series.map(function (s) {
      var m = s.values.reduce(function (a, b) { return a + b; }, 0) / s.values.length;
      return '<td class="' + (state.hidden[s.name] ? 'dim' : '') + '">' + fmt(m, 1) + '</td>';
    }).join('') + '</tr></tfoot>';
    $('table').innerHTML = html;
    highlightRow();
  }
  $('table').addEventListener('click', function (e) {
    var b = e.target.closest('.th-btn');
    if (!b) return;
    var col = b.dataset.col === 'label' ? 'label' : Number(b.dataset.col);
    if (state.sort.col === col) state.sort.dir *= -1; else state.sort = { col: col, dir: col === 'label' ? 1 : -1 };
    renderTable();
  });
  function highlightRow() {
    var rows = $('table').querySelectorAll('tbody tr');
    for (var k = 0; k < rows.length; k++) rows[k].classList.toggle('hl', Number(rows[k].dataset.i) === hover.i);
  }
  $('table').addEventListener('mouseover', function (e) {
    var tr = e.target.closest('tbody tr');
    if (tr && state.type !== 'donut') setHover(Number(tr.dataset.i), -1);
  });
  $('table').addEventListener('mouseleave', function () { setHover(-1, -1); });

  // ---------- wiring ----------
  function regenerate() { state.data = generateDataset(state.key, state.seed, state.noise); }

  function refresh(fromZero) {
    $('subtitle').textContent = state.data.subtitle;
    $('chart-title').textContent = state.data.title + ' \\u2013 ' + TYPE_NAMES[state.type];
    svg.setAttribute('aria-label', state.data.title + ' ' + TYPE_NAMES[state.type]);
    renderLegend();
    renderStats();
    renderTable();
    startAnim(fromZero);
  }

  var sel = $('dataset');
  Object.keys(DATASET_DEFS).forEach(function (k) {
    var o = document.createElement('option');
    o.value = k; o.textContent = DATASET_DEFS[k].title;
    sel.appendChild(o);
  });
  sel.addEventListener('change', function () {
    state.key = sel.value; state.hidden = {}; state.sort = { col: 'label', dir: 1 };
    regenerate(); setHover(-1, -1); tip.hidden = true; refresh(true);
  });
  var typeBtns = $('type').querySelectorAll('button');
  Array.prototype.forEach.call(typeBtns, function (b) {
    b.addEventListener('click', function () {
      state.type = b.dataset.type;
      Array.prototype.forEach.call(typeBtns, function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); });
      hover.i = -1; hover.s = -1; tip.hidden = true;
      refresh(true);
    });
  });
  $('noise').addEventListener('input', function (e) {
    state.noise = e.target.value / 100;
    $('noise-o').textContent = e.target.value + '%';
    regenerate(); refresh(false);
  });
  function setSeed(v) {
    state.seed = Math.max(1, Math.min(999999, Math.floor(v) || 1));
    $('seed').value = state.seed;
    regenerate(); refresh(false);
  }
  $('seed').addEventListener('change', function (e) { setSeed(Number(e.target.value)); });
  $('randomize').addEventListener('click', function () { setSeed(1 + Math.random() * 99998); });

  regenerate();
  Array.prototype.forEach.call(typeBtns, function (o) { o.setAttribute('aria-pressed', o.classList.contains('on')); });
  refresh(true);
})();
`,"./charts/style.css":`:root {
  --bg: #f3f6fb;
  --card: #ffffff;
  --ink: #16233a;
  --muted: #6a7a94;
  --line: #e1e8f2;
  --accent: #2f80ed;
  --accent-soft: #e6f0fd;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--ink); min-height: 100vh;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}
.app { max-width: 1020px; margin: 0 auto; padding: 22px 16px 40px; }
.head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; align-items: flex-end; margin-bottom: 16px; }
.head h1 { margin: 0; font-size: 26px; letter-spacing: -.3px; }
.sub { margin: 4px 0 0; color: var(--muted); font-size: 14px; max-width: 420px; }
.controls { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
.ctl { display: flex; flex-direction: column; gap: 5px; font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); font-weight: 600; }
.ctl output { color: var(--accent); }
select, input[type=number], button { font: inherit; font-size: 14px; color: var(--ink); }
select, input[type=number] { padding: 7px 10px; border: 1px solid var(--line); border-radius: 9px; background: #fff; text-transform: none; letter-spacing: 0; }
input[type=number] { width: 90px; }
input[type=range] { width: 130px; accent-color: var(--accent); }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button { cursor: pointer; }
.seg { display: inline-flex; background: #e8eef7; border-radius: 10px; padding: 3px; }
.seg button { border: 0; background: transparent; padding: 6px 14px; border-radius: 8px; font-weight: 600; color: var(--muted); }
.seg button.on { background: #fff; color: var(--accent); box-shadow: 0 1px 3px rgba(22, 35, 58, .15); }
.primary { background: var(--accent); color: #fff; border: 0; border-radius: 9px; padding: 8px 16px; font-weight: 600; box-shadow: 0 2px 6px rgba(47,128,237,.35); }
.primary:hover { background: #1f6dd6; }

.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 14px; }
.stat { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(22,35,58,.04); }
.stat .k { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 600; }
.stat .v { font-size: 22px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
.stat .n { font-size: 12px; color: var(--muted); margin-top: 1px; }

.card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; margin-bottom: 14px; box-shadow: 0 2px 8px rgba(22,35,58,.05); }
.card h2 { margin: 0 0 10px; font-size: 16px; }
.card h2 small { font-weight: 400; color: var(--muted); font-size: 12px; margin-left: 6px; }
.chart-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px; }
.chart-head h2 { margin: 0; }
.legend { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 7px; border: 1px solid var(--line); background: #fff; border-radius: 99px; padding: 4px 11px 4px 8px; font-size: 13px; font-weight: 600; transition: opacity .2s, background .2s; }
.chip:hover { background: var(--accent-soft); }
.chip i { width: 11px; height: 11px; border-radius: 50%; background: var(--c); display: inline-block; }
.chip.off { opacity: .45; text-decoration: line-through; }
.chip.off i { background: #cbd5e1; }

.chart-wrap { position: relative; }
#chart { width: 100%; height: auto; display: block; }
#chart text { font-family: inherit; fill: var(--muted); font-size: 12px; }
#chart .center-v { fill: var(--ink); font-size: 26px; font-weight: 700; }
#chart .center-k { font-size: 12px; }
.tooltip {
  position: absolute; pointer-events: none; z-index: 5; min-width: 130px;
  background: rgba(22, 35, 58, .94); color: #fff; padding: 8px 11px; border-radius: 10px; font-size: 12.5px;
  box-shadow: 0 6px 18px rgba(0,0,0,.25); left: 0; top: 0;
}
#chart .ink { fill: var(--ink); font-weight: 600; font-size: 14px; }
.th-btn { all: unset; cursor: pointer; text-transform: inherit; letter-spacing: inherit; }
.th-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.tooltip[hidden] { display: none; }
.tooltip b { display: block; margin-bottom: 4px; font-size: 13px; }
.tooltip div { display: flex; align-items: center; gap: 6px; justify-content: space-between; }
.tooltip span.l { display: inline-flex; align-items: center; gap: 6px; }
.tooltip i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.tooltip em { font-style: normal; font-weight: 700; font-variant-numeric: tabular-nums; margin-left: 12px; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
th, td { padding: 8px 12px; text-align: right; border-bottom: 1px solid var(--line); white-space: nowrap; }
th:first-child, td:first-child { text-align: left; }
th { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); cursor: pointer; user-select: none; position: sticky; top: 0; background: #fff; }
th:hover { color: var(--accent); }
th .arrow { display: inline-block; width: 10px; color: var(--accent); }
th .sw { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; background: var(--c); }
tbody tr:hover { background: #f5f9ff; }
tbody tr.hl { background: var(--accent-soft); }
td.dim, th.dim { opacity: .35; }
tfoot td { font-weight: 700; border-bottom: 0; }
`,"./fishdash/index.html":`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Fish Dash</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <main>
      <div class="hud">
        <span>Score <b id="score">0</b></span>
        <span>Best <b id="best">0</b></span>
        <span id="lives" aria-label="Lives">♥♥♥</span>
        <span>Level <b id="level">1</b></span>
      </div>
      <div class="frame">
        <canvas id="game" width="480" height="560" tabindex="0" aria-label="Fish Dash game"></canvas>
        <div id="overlay" class="overlay">
          <h1>Fish Dash</h1>
          <p>Slide across the ice and catch the fish.<br />Dodge the spiky icicles!</p>
          <p class="keys"><kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> to move · <kbd>P</kbd> pause</p>
          <button id="start">Start game</button>
        </div>
      </div>
      <div class="touch">
        <button id="left" aria-label="Move left">◀</button>
        <button id="right" aria-label="Move right">▶</button>
      </div>
    </main>
    <script src="script.js"><\/script>
  </body>
</html>
`,"./fishdash/script.js":`/*
 * Fish Dash — a tiny arcade game on <canvas>.
 *
 * You are a penguin sliding on the ice. Catch falling fish (+10), grab golden
 * fish for a bonus (+50), and dodge icicles. Every 100 points raises the level.
 * Everything is drawn with canvas paths — no images. Tweak the CONFIG object
 * below to change the feel of the game.
 */

const CONFIG = {
  lives: 3,
  accel: 0.9, // how quickly the penguin speeds up
  friction: 0.9, // 1 = frictionless ice
  maxSpeed: 9,
  spawnEvery: 38, // frames between spawns (shrinks with level)
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const $ = (id) => document.getElementById(id);

const keys = { left: false, right: false };
let state = 'menu'; // menu | play | paused | over
let player, items, particles, score, best, lives, level, frame, shake, flash;
best = 0;

function reset() {
  player = { x: W / 2, y: H - 70, vx: 0, dir: 1, squash: 0 };
  items = [];
  particles = [];
  score = 0;
  lives = CONFIG.lives;
  level = 1;
  frame = 0;
  shake = 0;
  flash = 0;
  updateHud();
}

function updateHud() {
  $('score').textContent = score;
  $('best').textContent = best;
  $('level').textContent = level;
  $('lives').textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, CONFIG.lives - lives));
}

function spawn() {
  const r = Math.random();
  const kind = r < 0.2 + level * 0.02 ? 'icicle' : r > 0.93 ? 'gold' : 'fish';
  items.push({
    kind,
    x: 30 + Math.random() * (W - 60),
    y: -30,
    vy: 2 + Math.random() * 1.5 + level * 0.35,
    rot: Math.random() * 6,
    spin: (Math.random() - 0.5) * 0.08,
  });
}

function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1 + Math.random() * 4;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, life: 30 + Math.random() * 20, color });
  }
}

function update() {
  frame++;
  // movement with inertia
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  player.vx += dir * CONFIG.accel;
  player.vx *= CONFIG.friction;
  player.vx = Math.max(-CONFIG.maxSpeed, Math.min(CONFIG.maxSpeed, player.vx));
  player.x += player.vx;
  if (Math.abs(player.vx) > 0.4) player.dir = Math.sign(player.vx);
  if (player.x < 28 || player.x > W - 28) {
    player.x = Math.max(28, Math.min(W - 28, player.x));
    player.vx *= -0.4;
  }
  player.squash *= 0.85;

  if (frame % Math.max(14, CONFIG.spawnEvery - level * 3) === 0) spawn();

  for (const it of items) {
    it.y += it.vy;
    it.rot += it.spin;
    const dx = it.x - player.x;
    const dy = it.y - (player.y - 6);
    if (!it.dead && Math.abs(dx) < 30 && Math.abs(dy) < 34) {
      it.dead = true;
      if (it.kind === 'icicle') {
        lives--;
        shake = 14;
        flash = 10;
        burst(it.x, it.y, '#cfefff', 20);
        if (lives <= 0) gameOver();
      } else {
        const pts = it.kind === 'gold' ? 50 : 10;
        score += pts;
        player.squash = 1;
        burst(it.x, it.y, it.kind === 'gold' ? '#ffd166' : '#ff9a76');
        const nl = 1 + Math.floor(score / 100);
        if (nl > level) {
          level = nl;
          console.log('Level up! Now level', level);
        }
      }
      updateHud();
    }
    if (it.y > H + 40) it.dead = true;
  }
  items = items.filter((i) => !i.dead);

  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.15;
    p.life--;
  }
  particles = particles.filter((p) => p.life > 0);
  if (shake > 0) shake--;
  if (flash > 0) flash--;
}

function gameOver() {
  state = 'over';
  best = Math.max(best, score);
  updateHud();
  const o = $('overlay');
  o.classList.remove('hidden');
  o.querySelector('h1').textContent = 'Game over';
  o.querySelector('p').innerHTML = \`You scored <b>\${score}</b> and reached level <b>\${level}</b>.<br />Best: <b>\${best}</b>\`;
  $('start').textContent = 'Play again';
  console.log('Game over, score', score);
}

// ---------- drawing ----------
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7cc4f5');
  g.addColorStop(0.62, '#d7f0ff');
  g.addColorStop(1, '#f5fcff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // drifting snow
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 97 + frame * (0.3 + (i % 5) * 0.1)) % W;
    const y = (i * 53 + frame * (0.6 + (i % 4) * 0.25)) % (H - 80);
    ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
  }
  // ice floor
  ctx.fillStyle = '#e9f8ff';
  ctx.fillRect(0, H - 50, W, 50);
  ctx.strokeStyle = 'rgba(120,180,220,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - 50);
  ctx.lineTo(W, H - 50);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 85, H - 40);
    ctx.lineTo(70 + i * 85, H - 14);
    ctx.stroke();
  }
}

function drawFish(it) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate(it.rot * 0.2);
  const gold = it.kind === 'gold';
  ctx.fillStyle = gold ? '#ffc933' : '#ff7a59';
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(28, -9);
  ctx.lineTo(28, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = gold ? '#fff2b3' : '#ffd0c0';
  ctx.beginPath();
  ctx.ellipse(-2, 3, 11, 4, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#10243a';
  ctx.beginPath();
  ctx.arc(-9, -2, 2, 0, Math.PI * 2);
  ctx.fill();
  if (gold) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -16);
    ctx.lineTo(-4, -22);
    ctx.moveTo(-7, -19);
    ctx.lineTo(-1, -19);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIcicle(it) {
  ctx.save();
  ctx.translate(it.x, it.y);
  const g = ctx.createLinearGradient(0, -22, 0, 22);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#6fb7e8');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#3d86b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, -22);
  ctx.lineTo(11, -22);
  ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPenguin() {
  const { x, y, dir, squash, vx } = player;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(vx * 0.02);
  ctx.scale(dir * (1 + squash * 0.15), 1 - squash * 0.12);
  // shadow
  ctx.fillStyle = 'rgba(40,80,120,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 34, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // feet
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.ellipse(-10, 33, 9, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(10, 33, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = '#14233a';
  ctx.beginPath();
  ctx.ellipse(0, 6, 24, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // flippers
  ctx.beginPath();
  ctx.ellipse(-24, 8 + Math.sin(frame * 0.3) * Math.min(3, Math.abs(vx)), 6, 15, 0.35, 0, Math.PI * 2);
  ctx.ellipse(24, 8 + Math.sin(frame * 0.3) * Math.min(3, Math.abs(vx)), 6, 15, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // belly
  ctx.fillStyle = '#f7fcff';
  ctx.beginPath();
  ctx.ellipse(2, 12, 15, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(2, -12, 6, 0, Math.PI * 2);
  ctx.arc(14, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10243a';
  ctx.beginPath();
  ctx.arc(4, -12, 2.6, 0, Math.PI * 2);
  ctx.arc(16, -12, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // beak
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.moveTo(6, -6);
  ctx.lineTo(22, -3);
  ctx.lineTo(6, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawBackground();
  for (const it of items) it.kind === 'icicle' ? drawIcicle(it) : drawFish(it);
  drawPenguin();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 50);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = \`rgba(255,60,80,\${flash / 30})\`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(6,22,44,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
  }
}

function loop() {
  if (state === 'play') update();
  draw();
  requestAnimationFrame(loop);
}

// ---------- input ----------
function setKey(e, down) {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.left = down;
  else if (k === 'arrowright' || k === 'd') keys.right = down;
  else return false;
  return true;
}
window.addEventListener('keydown', (e) => {
  if (setKey(e, true)) e.preventDefault();
  if (e.key.toLowerCase() === 'p') {
    if (state === 'play') state = 'paused';
    else if (state === 'paused') state = 'play';
  }
  if ((e.key === 'Enter' || e.key === ' ') && (state === 'menu' || state === 'over') && document.activeElement !== $('start')) startGame();
});
window.addEventListener('keyup', (e) => setKey(e, false));
for (const [id, k] of [['left', 'left'], ['right', 'right']]) {
  const b = $(id);
  const on = (v) => (ev) => {
    ev.preventDefault();
    keys[k] = v;
  };
  b.addEventListener('pointerdown', on(true));
  b.addEventListener('pointerup', on(false));
  b.addEventListener('pointerleave', on(false));
}

function startGame() {
  reset();
  state = 'play';
  $('overlay').classList.add('hidden');
  canvas.focus();
}
$('start').addEventListener('click', startGame);

reset();
loop();
`,"./fishdash/style.css":`* {
  box-sizing: border-box;
}
html,
body {
  margin: 0;
  min-height: 100%;
  background: radial-gradient(circle at 50% 0%, #1b4b7a, #08182e 70%);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #e8f6ff;
}
main {
  max-width: 480px;
  margin: 0 auto;
  padding: 8px;
}
.hud {
  display: flex;
  justify-content: space-between;
  padding: 4px 8px 8px;
  font-size: 14px;
}
.hud b {
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}
#lives {
  color: #ff6b81;
  letter-spacing: 2px;
}
.frame {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  border: 2px solid #9fd8ff;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
  line-height: 0;
}
canvas {
  width: 100%;
  height: auto;
  display: block;
  outline: none;
  background: #bfe6ff;
}
.overlay {
  position: absolute;
  inset: 0;
  line-height: 1.4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  background: rgba(6, 22, 44, 0.78);
  padding: 20px;
}
.overlay.hidden {
  display: none;
}
.overlay h1 {
  margin: 0 0 6px;
  font-size: 40px;
  letter-spacing: 0.03em;
  color: #ffd166;
  text-shadow: 0 3px 0 #b5651d;
}
.overlay p {
  margin: 6px 0;
  color: #cfe8fb;
}
kbd {
  background: #1f4670;
  border: 1px solid #6aa6d8;
  border-bottom-width: 3px;
  border-radius: 5px;
  padding: 1px 6px;
  font-size: 12px;
}
button {
  font: inherit;
  cursor: pointer;
}
#start {
  margin-top: 14px;
  padding: 10px 26px;
  font-size: 16px;
  font-weight: 700;
  color: #3a2200;
  background: linear-gradient(#ffd166, #ff9f1c);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 4px 0 #b5651d;
}
#start:active {
  transform: translateY(2px);
  box-shadow: 0 2px 0 #b5651d;
}
.touch {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}
.touch button {
  flex: 1;
  padding: 12px;
  font-size: 20px;
  color: #e8f6ff;
  background: #1f4670;
  border: 1px solid #6aa6d8;
  border-radius: 12px;
  user-select: none;
  touch-action: none;
}
`,"./synth/index.html":`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Synth Keys</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="app">
    <header class="head">
      <h1><span class="logo">&#9835;</span> Synth Keys</h1>
      <p class="sub">Play with the mouse, touch, or your keyboard (white: A S D F G H J K L ; ' &mdash; black: W E T Y U O P).</p>
    </header>

    <div id="unsupported" class="notice" hidden>
      Sorry, your browser does not support the Web Audio API, so Synth Keys cannot make sound here.
      Try a recent version of Firefox, Chrome, Edge or Safari.
    </div>
    <div id="start-hint" class="notice info">Click a key or press a letter key to start the audio engine.</div>

    <section class="panel controls">
      <div class="group">
        <label for="wave">Waveform</label>
        <select id="wave">
          <option value="sine">Sine</option>
          <option value="square">Square</option>
          <option value="sawtooth" selected>Saw</option>
          <option value="triangle">Triangle</option>
        </select>
      </div>
      <div class="group">
        <label>Octave</label>
        <div class="oct">
          <button type="button" id="oct-down" aria-label="Octave down">&minus;</button>
          <output id="oct-val">4</output>
          <button type="button" id="oct-up" aria-label="Octave up">+</button>
        </div>
      </div>
      <div class="group slider"><label for="attack">Attack <output id="attack-o"></output></label><input id="attack" type="range" min="0.005" max="1.5" step="0.005" value="0.02"></div>
      <div class="group slider"><label for="decay">Decay <output id="decay-o"></output></label><input id="decay" type="range" min="0.01" max="1.5" step="0.01" value="0.25"></div>
      <div class="group slider"><label for="sustain">Sustain <output id="sustain-o"></output></label><input id="sustain" type="range" min="0" max="1" step="0.01" value="0.6"></div>
      <div class="group slider"><label for="release">Release <output id="release-o"></output></label><input id="release" type="range" min="0.02" max="3" step="0.01" value="0.5"></div>
      <div class="group slider"><label for="volume">Volume <output id="volume-o"></output></label><input id="volume" type="range" min="0" max="1" step="0.01" value="0.6"></div>
    </section>

    <section class="panel scope-panel">
      <canvas id="scope" width="900" height="140" aria-label="Oscilloscope"></canvas>
    </section>

    <section class="panel">
      <div class="piano" id="piano" role="group" aria-label="Piano keyboard"></div>
    </section>

    <section class="panel seq-panel">
      <div class="seq-head">
        <h2>Drum machine</h2>
        <button type="button" id="play" class="play">&#9654; Play</button>
        <div class="group slider bpm">
          <label for="bpm">Tempo <output id="bpm-o"></output></label>
          <input id="bpm" type="range" min="60" max="200" step="1" value="110">
        </div>
        <button type="button" id="clear" class="ghost">Clear</button>
      </div>
      <div id="grid" class="grid"></div>
    </section>
  </div>
  <script src="script.js"><\/script>
</body>
</html>
`,"./synth/script.js":`/*
 * Synth Keys - a small WebAudio instrument (plain JS, no libraries, no samples).
 *
 * Signal path:  voices (oscillator -> ADSR gain) -> master gain -> compressor -> analyser -> speakers
 *               drum machine (oscillators + noise)  ->  the same master gain
 *
 *  - 2-octave piano (25 keys) rendered as DOM buttons; playable with mouse/touch (glide while dragging)
 *    and the computer keyboard: A S D F G H J K L ; '  = white keys, W E T Y U O P = black keys.
 *  - Waveform select, ADSR sliders, volume and octave shift (also Z / X keys).
 *  - Live oscilloscope drawn on a canvas from an AnalyserNode (time-domain data).
 *  - 16-step drum sequencer (kick / snare / hat). Steps are scheduled ahead of time on the
 *    audio clock (lookahead scheduler), so timing stays tight even when the UI thread is busy.
 *  - The AudioContext is created / resumed lazily on the first user gesture; a friendly message is
 *    shown when the Web Audio API is not available.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var AC = window.AudioContext || window.webkitAudioContext;

  // ---------- state ----------
  var ctx = null, master = null, analyser = null, noiseBuf = null;
  var octave = 4;
  var voices = {};            // keyId -> { osc, gain, release(), }
  var settings = { wave: 'sawtooth', attack: 0.02, decay: 0.25, sustain: 0.6, release: 0.5, volume: 0.6 };

  // ---------- keyboard layout ----------
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
  var NUM_KEYS = 25; // C .. C two octaves up
  // computer key -> semitone offset from the lowest C
  var KEYMAP = {
    a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
    k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17
  };
  var keyLabel = {};
  Object.keys(KEYMAP).forEach(function (k) { keyLabel[KEYMAP[k]] = k.toUpperCase(); });

  var piano = $('piano');
  var keyEls = [];

  function buildPiano() {
    var whiteCount = 0, i;
    for (i = 0; i < NUM_KEYS; i++) if (!BLACK[i % 12]) whiteCount++;
    var wPct = 100 / whiteCount;
    var wIndex = 0;
    for (i = 0; i < NUM_KEYS; i++) {
      var isBlack = !!BLACK[i % 12];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'key ' + (isBlack ? 'black' : 'white');
      b.dataset.index = i;
      b.setAttribute('aria-label', NOTE_NAMES[i % 12]);
      b.tabIndex = -1;
      b.textContent = keyLabel[i] || '';
      if (isBlack) {
        b.style.width = (wPct * 0.6) + '%';
        b.style.left = (wIndex * wPct - wPct * 0.3) + '%';
      } else {
        b.style.width = wPct + '%';
        b.style.left = (wIndex * wPct) + '%';
        wIndex++;
      }
      piano.appendChild(b);
      keyEls.push(b);
    }
  }

  // ---------- audio engine ----------
  function showUnsupported() {
    $('unsupported').hidden = false;
    $('start-hint').hidden = true;
  }

  function ensureAudio() {
    if (!AC) { showUnsupported(); return false; }
    if (!ctx) {
      try {
        ctx = new AC();
      } catch (err) { showUnsupported(); return false; }
      master = ctx.createGain();
      master.gain.value = settings.volume;
      var comp = ctx.createDynamicsCompressor();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      master.connect(comp);
      comp.connect(analyser);
      analyser.connect(ctx.destination);
      // one second of white noise, reused by snare and hat
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    $('start-hint').hidden = true;
    return true;
  }

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function baseMidi() { return 12 * (octave + 1); } // C4 = 60

  function noteOn(id) {
    if (!ensureAudio() || voices[id]) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = settings.wave;
    osc.frequency.value = midiToFreq(baseMidi() + id);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.8, t + settings.attack);
    g.gain.setTargetAtTime(0.8 * settings.sustain, t + settings.attack, Math.max(settings.decay / 3, 0.005));
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    voices[id] = { osc: osc, gain: g };
    keyEls[id].classList.add('active');
  }

  function noteOff(id) {
    var v = voices[id];
    if (!v) return;
    delete voices[id];
    keyEls[id].classList.remove('active');
    var t = ctx.currentTime;
    var rel = settings.release;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(Math.max(v.gain.gain.value, 0.0001), t);
    v.gain.gain.setTargetAtTime(0, t, rel / 4);
    v.osc.stop(t + rel + 0.1);
    v.osc.onended = function () { v.osc.disconnect(); v.gain.disconnect(); };
  }

  function allOff() { Object.keys(voices).forEach(function (k) { noteOff(Number(k)); }); }

  // ---------- piano input ----------
  var pointerNote = {}; // pointerId -> key index
  piano.addEventListener('pointerdown', function (e) {
    var k = e.target.closest('.key');
    if (!k) return;
    e.preventDefault();
    var id = Number(k.dataset.index);
    pointerNote[e.pointerId] = id;
    noteOn(id);
    try { piano.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  piano.addEventListener('pointermove', function (e) {
    if (pointerNote[e.pointerId] == null) return;
    var under = document.elementFromPoint(e.clientX, e.clientY);
    var k = under && under.closest ? under.closest('.key') : null;
    if (!k) return;
    var id = Number(k.dataset.index);
    if (id !== pointerNote[e.pointerId]) {
      noteOff(pointerNote[e.pointerId]);
      pointerNote[e.pointerId] = id;
      noteOn(id);
    }
  });
  function pointerEnd(e) {
    if (pointerNote[e.pointerId] == null) return;
    noteOff(pointerNote[e.pointerId]);
    delete pointerNote[e.pointerId];
  }
  piano.addEventListener('pointerup', pointerEnd);
  piano.addEventListener('pointercancel', pointerEnd);

  var heldKeys = {};
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    var key = e.key.toLowerCase();
    if (key === 'z' || key === 'x') { if (!e.repeat) shiftOctave(key === 'z' ? -1 : 1); return; }
    if (!(key in KEYMAP) || e.repeat) return;
    e.preventDefault();
    heldKeys[key] = true;
    noteOn(KEYMAP[key]);
  });
  window.addEventListener('keyup', function (e) {
    var key = e.key.toLowerCase();
    if (heldKeys[key]) { delete heldKeys[key]; noteOff(KEYMAP[key]); }
  });
  window.addEventListener('blur', function () { heldKeys = {}; if (ctx) allOff(); });

  // ---------- controls ----------
  function shiftOctave(d) {
    octave = Math.max(1, Math.min(7, octave + d));
    $('oct-val').textContent = octave;
    if (ctx) allOff();
  }
  $('oct-down').addEventListener('click', function () { shiftOctave(-1); });
  $('oct-up').addEventListener('click', function () { shiftOctave(1); });

  $('wave').addEventListener('change', function (e) { settings.wave = e.target.value; });

  var fmt = {
    attack: function (v) { return v.toFixed(2) + 's'; },
    decay: function (v) { return v.toFixed(2) + 's'; },
    sustain: function (v) { return Math.round(v * 100) + '%'; },
    release: function (v) { return v.toFixed(2) + 's'; },
    volume: function (v) { return Math.round(v * 100) + '%'; }
  };
  Object.keys(fmt).forEach(function (name) {
    var input = $(name);
    function update() {
      var v = parseFloat(input.value);
      settings[name] = v;
      $(name + '-o').textContent = fmt[name](v);
      if (name === 'volume' && master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
    }
    input.addEventListener('input', update);
    update();
  });

  // ---------- oscilloscope ----------
  var canvas = $('scope');
  var g2 = canvas.getContext('2d');
  var scopeData = null;

  function drawScope() {
    requestAnimationFrame(drawScope);
    var w = canvas.width, h = canvas.height;
    g2.fillStyle = '#090b14';
    g2.fillRect(0, 0, w, h);
    g2.strokeStyle = 'rgba(124, 92, 255, .18)';
    g2.lineWidth = 1;
    g2.beginPath();
    for (var x = 0; x <= w; x += w / 10) { g2.moveTo(x, 0); g2.lineTo(x, h); }
    for (var y = 0; y <= h; y += h / 4) { g2.moveTo(0, y); g2.lineTo(w, y); }
    g2.stroke();

    g2.lineWidth = 2;
    g2.strokeStyle = '#ff4fa3';
    g2.shadowColor = '#ff4fa3';
    g2.shadowBlur = 8;
    g2.beginPath();
    if (!analyser) {
      g2.moveTo(0, h / 2); g2.lineTo(w, h / 2);
    } else {
      if (!scopeData) scopeData = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(scopeData);
      // trigger on a rising zero crossing for a steadier picture
      var start = 0;
      for (var i = 1; i < scopeData.length / 2; i++) {
        if (scopeData[i - 1] < 128 && scopeData[i] >= 128) { start = i; break; }
      }
      var n = scopeData.length / 2;
      for (var j = 0; j < n; j++) {
        var px = j / (n - 1) * w;
        var py = (scopeData[start + j] / 255) * h;
        if (j === 0) g2.moveTo(px, py); else g2.lineTo(px, py);
      }
    }
    g2.stroke();
    g2.shadowBlur = 0;
  }

  // ---------- drum machine ----------
  var ROWS = [
    { name: 'Kick', pattern: '1000100010001001' },
    { name: 'Snare', pattern: '0000100000001000' },
    { name: 'Hat', pattern: '1010101010101011' }
  ];
  var steps = ROWS.map(function (r) { return r.pattern.split('').map(function (c) { return c === '1'; }); });
  var stepEls = [];
  var playing = false, current = 0, nextTime = 0, timer = null, drawQueue = [], lastShown = -1;

  function buildGrid() {
    var grid = $('grid');
    ROWS.forEach(function (row, r) {
      var lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = row.name;
      grid.appendChild(lbl);
      stepEls[r] = [];
      for (var s = 0; s < 16; s++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'step' + (s % 4 === 0 ? ' beat' : '') + (steps[r][s] ? ' on' : '');
        b.setAttribute('aria-label', row.name + ' step ' + (s + 1));
        b.setAttribute('aria-pressed', steps[r][s]);
        b.dataset.row = r; b.dataset.step = s;
        grid.appendChild(b);
        stepEls[r][s] = b;
      }
    });
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('.step');
      if (!b) return;
      var r = +b.dataset.row, s = +b.dataset.step;
      steps[r][s] = !steps[r][s];
      b.classList.toggle('on', steps[r][s]);
      b.setAttribute('aria-pressed', steps[r][s]);
      if (steps[r][s] && ensureAudio() && !playing) playDrum(r, ctx.currentTime + 0.01); // audition
    });
  }

  function playDrum(row, t) {
    if (row === 0) kick(t); else if (row === 1) snare(t); else hat(t);
  }
  function noiseSource(t, dur) {
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    n.start(t, Math.random() * 0.5, dur);
    return n;
  }
  function kick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.4);
  }
  function snare(t) {
    var n = noiseSource(t, 0.25), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1500;
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    n.connect(hp); hp.connect(g); g.connect(master);
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(og); og.connect(master);
    o.start(t); o.stop(t + 0.15);
  }
  function hat(t) {
    var n = noiseSource(t, 0.08), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 7500;
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    n.connect(hp); hp.connect(g); g.connect(master);
  }

  function scheduler() {
    var bpm = parseFloat($('bpm').value);
    var stepDur = 60 / bpm / 4; // sixteenth notes
    while (nextTime < ctx.currentTime + 0.12) {
      for (var r = 0; r < ROWS.length; r++) if (steps[r][current]) playDrum(r, nextTime);
      drawQueue.push({ step: current, time: nextTime });
      nextTime += stepDur;
      current = (current + 1) % 16;
    }
  }

  function showPlayhead() {
    requestAnimationFrame(showPlayhead);
    var shown = lastShown;
    if (ctx) {
      while (drawQueue.length && drawQueue[0].time <= ctx.currentTime) shown = drawQueue.shift().step;
    }
    if (shown !== lastShown || !playing) {
      for (var r = 0; r < stepEls.length; r++) {
        if (lastShown >= 0) stepEls[r][lastShown].classList.remove('now');
        if (playing && shown >= 0) stepEls[r][shown].classList.add('now');
      }
      lastShown = playing ? shown : -1;
    }
  }

  function setPlaying(on) {
    if (on && !ensureAudio()) return;
    playing = on;
    var btn = $('play');
    btn.innerHTML = on ? '&#9632; Stop' : '&#9654; Play';
    btn.classList.toggle('on', on);
    if (on) {
      current = 0;
      nextTime = ctx.currentTime + 0.06;
      drawQueue = [];
      scheduler();
      timer = setInterval(scheduler, 25);
    } else {
      clearInterval(timer);
      drawQueue = [];
    }
  }

  $('play').addEventListener('click', function () { setPlaying(!playing); });
  $('clear').addEventListener('click', function () {
    steps.forEach(function (row, r) {
      for (var s = 0; s < 16; s++) { row[s] = false; stepEls[r][s].classList.remove('on'); stepEls[r][s].setAttribute('aria-pressed', false); }
    });
  });
  $('bpm').addEventListener('input', function (e) { $('bpm-o').textContent = e.target.value + ' BPM'; });
  $('bpm-o').textContent = $('bpm').value + ' BPM';

  // ---------- init ----------
  buildPiano();
  buildGrid();
  if (!AC) showUnsupported();
  drawScope();
  showPlayhead();
})();
`,"./synth/style.css":`:root {
  --bg: #0d0f1a;
  --panel: #161a2b;
  --panel2: #1d2238;
  --line: #2a3050;
  --ink: #e8eaf6;
  --muted: #8d94b8;
  --accent: #ff4fa3;
  --accent2: #7c5cff;
}
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; color: var(--ink);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  background: radial-gradient(1200px 500px at 50% -10%, #25194d 0%, var(--bg) 60%);
}
.app { max-width: 960px; margin: 0 auto; padding: 18px 14px 36px; }
.head h1 { margin: 0; font-size: 24px; letter-spacing: .5px; }
.logo { color: var(--accent); }
.sub { margin: 4px 0 14px; color: var(--muted); font-size: 13px; }
.notice { padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 14px; background: #3b1a2c; border: 1px solid #7a2e55; }
.notice.info { background: #1b2140; border-color: var(--line); color: var(--muted); }
.notice[hidden] { display: none; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 14px; margin-bottom: 12px; box-shadow: 0 6px 20px rgba(0,0,0,.3); }

.controls { display: flex; flex-wrap: wrap; gap: 14px 20px; align-items: flex-end; }
.group { display: flex; flex-direction: column; gap: 5px; }
.group label { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
.group output { color: var(--accent); margin-left: 4px; font-variant-numeric: tabular-nums; }
.group.slider { min-width: 120px; flex: 1 1 120px; }
select, button { font: inherit; color: var(--ink); background: var(--panel2); border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; cursor: pointer; }
select:hover, button:hover { border-color: var(--accent2); }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
input[type=range] { width: 100%; accent-color: var(--accent); }
.oct { display: flex; align-items: center; gap: 8px; }
.oct button { width: 32px; padding: 6px 0; font-weight: 700; }
.oct output { min-width: 18px; text-align: center; font-weight: 700; color: var(--ink); margin: 0; }

.scope-panel { padding: 8px; }
#scope { display: block; width: 100%; height: 140px; border-radius: 8px; background: #090b14; }

.piano { position: relative; height: 190px; user-select: none; touch-action: none; margin: 0 auto; }
.key { position: absolute; top: 0; cursor: pointer; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 8px; font-size: 11px; font-weight: 700; transition: background .06s, transform .06s; }
.key.white { background: linear-gradient(#f6f7ff, #d9dcf0); color: #5c6288; border: 1px solid #9097b8; border-radius: 0 0 7px 7px; height: 100%; z-index: 1; }
.key.black { background: linear-gradient(#2b2f4a, #0b0d18); color: #9aa0c6; height: 62%; border-radius: 0 0 5px 5px; z-index: 2; border: 1px solid #000; padding-bottom: 6px; }
.key.white.active { background: linear-gradient(#ffd1e8, var(--accent)); color: #fff; transform: translateY(1px); }
.key.black.active { background: linear-gradient(#a98bff, var(--accent2)); color: #fff; }

.seq-head { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px; margin-bottom: 12px; }
.seq-head h2 { margin: 0 auto 0 0; font-size: 16px; align-self: center; }
.play { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; min-width: 92px; }
.play.on { background: #3a1730; color: var(--accent); }
.bpm { min-width: 180px; flex: 0 1 220px; }
.ghost { background: transparent; }
.grid { display: grid; grid-template-columns: 52px repeat(16, 1fr); gap: 5px; align-items: center; }
.grid .lbl { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.step { height: 34px; padding: 0; border-radius: 6px; background: var(--panel2); border: 1px solid var(--line); }
.step.beat { border-color: #3d4573; }
.step.on { background: var(--accent2); border-color: #a38fff; box-shadow: 0 0 10px rgba(124, 92, 255, .55); }
.step.now { outline: 2px solid #fff; outline-offset: -2px; }
.step.on.now { background: var(--accent); border-color: #ffb3d8; box-shadow: 0 0 12px rgba(255, 79, 163, .7); }
@media (max-width: 640px) { .grid { grid-template-columns: 38px repeat(16, 1fr); gap: 3px; } .step { height: 28px; } .key { font-size: 9px; } }
`,"./taskboard/data.js":`// Seed tasks for the Task Board demo.
// status: "todo" | "doing" | "done"; tag: design | dev | bug | docs; priority: low | med | high
var SEED_TASKS = [
  { id: 1,  title: "Sketch onboarding flow",        tag: "design", priority: "med",  status: "todo" },
  { id: 2,  title: "Fix off-by-one in pagination",  tag: "bug",    priority: "high", status: "todo" },
  { id: 3,  title: "Write API usage guide",         tag: "docs",   priority: "low",  status: "todo" },
  { id: 4,  title: "Add dark mode toggle",          tag: "dev",    priority: "med",  status: "todo" },
  { id: 5,  title: "Implement search suggestions",  tag: "dev",    priority: "high", status: "doing" },
  { id: 6,  title: "Polish empty-state icons",      tag: "design", priority: "low",  status: "doing" },
  { id: 7,  title: "Crash when saving empty form",  tag: "bug",    priority: "high", status: "doing" },
  { id: 8,  title: "Set up project skeleton",       tag: "dev",    priority: "med",  status: "done" },
  { id: 9,  title: "Choose icy color palette",      tag: "design", priority: "low",  status: "done" },
  { id: 10, title: "Document keyboard shortcuts",   tag: "docs",   priority: "med",  status: "done" }
];
`,"./taskboard/index.html":`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Task Board</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect x="2" y="3" width="8" height="26" rx="2" fill="#7dd3fc"/>
        <rect x="12" y="3" width="8" height="17" rx="2" fill="#38bdf8"/>
        <rect x="22" y="3" width="8" height="11" rx="2" fill="#0ea5e9"/>
      </svg>
      <h1>Task Board</h1>
    </div>
    <div class="progress-wrap" title="Share of tasks completed">
      <div class="progress-label"><span>Progress</span><strong id="progress-text">0%</strong></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="progress">
        <div class="progress-fill" id="progress-fill"></div>
      </div>
    </div>
  </header>

  <main class="layout">
    <section class="toolbar">
      <form id="add-form" class="add-form" autocomplete="off">
        <input id="new-title" type="text" placeholder="What needs doing?" maxlength="80" required aria-label="Task title">
        <select id="new-tag" aria-label="Tag">
          <option value="design">Design</option>
          <option value="dev" selected>Dev</option>
          <option value="bug">Bug</option>
          <option value="docs">Docs</option>
        </select>
        <select id="new-priority" aria-label="Priority">
          <option value="low">Low</option>
          <option value="med" selected>Medium</option>
          <option value="high">High</option>
        </select>
        <button type="submit" class="btn primary">Add task</button>
      </form>
      <div class="filters">
        <input id="search" type="search" placeholder="Search tasks..." aria-label="Search tasks">
        <select id="filter-tag" aria-label="Filter by tag">
          <option value="all">All tags</option>
          <option value="design">Design</option>
          <option value="dev">Dev</option>
          <option value="bug">Bug</option>
          <option value="docs">Docs</option>
        </select>
        <button type="button" class="btn ghost" id="clear-done">Clear done</button>
      </div>
    </section>

    <section class="board" id="board">
      <div class="column" data-status="todo">
        <h2><span class="dot todo"></span>To do <span class="count" id="count-todo">0</span></h2>
        <div class="dropzone" data-status="todo" id="list-todo" aria-label="To do tasks"></div>
      </div>
      <div class="column" data-status="doing">
        <h2><span class="dot doing"></span>Doing <span class="count" id="count-doing">0</span></h2>
        <div class="dropzone" data-status="doing" id="list-doing" aria-label="Doing tasks"></div>
      </div>
      <div class="column" data-status="done">
        <h2><span class="dot done"></span>Done <span class="count" id="count-done">0</span></h2>
        <div class="dropzone" data-status="done" id="list-done" aria-label="Done tasks"></div>
      </div>
    </section>
    <p class="hint">Tip: drag cards between columns, use the arrow buttons, or double-click a title to edit it (Enter saves, Esc cancels).</p>
  </main>

  <script src="data.js"><\/script>
  <script src="script.js"><\/script>
</body>
</html>
`,"./taskboard/script.js":`/*
 * Task Board - a Kanban demo (plain JS, no dependencies).
 *
 * Features:
 *  - Add tasks (title + tag + priority) through a form
 *  - Move cards between To do / Doing / Done with HTML5 drag & drop,
 *    or with keyboard-accessible arrow buttons (also Alt+Left / Alt+Right on a focused card)
 *  - Delete tasks, inline-edit titles via double click (Enter saves, Esc cancels)
 *  - Filter by tag and free-text search
 *  - Per-column counts, done-percentage progress bar, empty states, "Clear done"
 *
 * State lives in the \`tasks\` array (seeded from SEED_TASKS in data.js). The array order
 * is the display order within each column. Persistence is intentionally omitted because the
 * sandboxed iframe has no storage access.
 */
(function () {
  'use strict';

  var STATUSES = ['todo', 'doing', 'done'];
  var LABELS = { todo: 'To do', doing: 'Doing', done: 'Done' };
  var PRIO_LABEL = { low: 'Low', med: 'Medium', high: 'High' };
  var EMPTY_MSG = {
    todo: 'Nothing queued. Add a task above!',
    doing: 'Nothing in progress. Drag a card here.',
    done: 'No finished tasks yet.'
  };

  var tasks = SEED_TASKS.map(function (t) { return Object.assign({}, t); });
  var nextId = tasks.reduce(function (m, t) { return Math.max(m, t.id); }, 0) + 1;
  var filters = { tag: 'all', text: '' };
  var dragId = null;
  var editingId = null;
  var focusRestore = null; // { id, action } to restore focus after re-render

  var lists = {};
  var counts = {};
  STATUSES.forEach(function (s) {
    lists[s] = document.getElementById('list-' + s);
    counts[s] = document.getElementById('count-' + s);
  });
  var progressFill = document.getElementById('progress-fill');
  var progressText = document.getElementById('progress-text');
  var progressBar = document.getElementById('progress');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function matches(t) {
    if (filters.tag !== 'all' && t.tag !== filters.tag) return false;
    if (filters.text && t.title.toLowerCase().indexOf(filters.text) === -1) return false;
    return true;
  }

  function findTask(id) {
    for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id) return tasks[i];
    return null;
  }

  function iconButton(label, glyph, action, disabled, extra) {
    var b = el('button', 'icon-btn' + (extra ? ' ' + extra : ''), glyph);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.dataset.action = action;
    b.disabled = !!disabled;
    return b;
  }

  function buildCard(t) {
    var idx = STATUSES.indexOf(t.status);
    var card = el('article', 'card' + (t.status === 'done' ? ' is-done' : ''));
    card.draggable = editingId !== t.id;
    card.tabIndex = 0;
    card.dataset.id = t.id;
    card.dataset.priority = t.priority;

    if (editingId === t.id) {
      var input = el('input', 'edit-input');
      input.type = 'text';
      input.value = t.title;
      input.maxLength = 80;
      input.setAttribute('aria-label', 'Edit title');
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { commitEdit(t.id, input.value); }
        else if (e.key === 'Escape') { editingId = null; render(); }
        e.stopPropagation();
      });
      input.addEventListener('blur', function () {
        if (editingId === t.id) commitEdit(t.id, input.value);
      });
      card.appendChild(input);
      setTimeout(function () { input.focus(); input.select(); }, 0);
    } else {
      var title = el('div', 'title', t.title);
      title.title = 'Double-click to edit';
      title.addEventListener('dblclick', function () { editingId = t.id; render(); });
      card.appendChild(title);
    }

    var meta = el('div', 'meta');
    meta.appendChild(el('span', 'chip ' + t.tag, t.tag));
    meta.appendChild(el('span', 'prio-label', PRIO_LABEL[t.priority] + ' priority'));
    var actions = el('div', 'actions');
    actions.appendChild(iconButton('Move to ' + (LABELS[STATUSES[idx - 1]] || ''), '\\u2190', 'left', idx === 0));
    actions.appendChild(iconButton('Move to ' + (LABELS[STATUSES[idx + 1]] || ''), '\\u2192', 'right', idx === STATUSES.length - 1));
    actions.appendChild(iconButton('Delete task', '\\u00d7', 'delete', false, 'del'));
    meta.appendChild(actions);
    card.appendChild(meta);

    card.addEventListener('dragstart', function (e) {
      dragId = t.id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(t.id)); } catch (err) { /* ignore */ }
    });
    card.addEventListener('dragend', function () {
      dragId = null;
      card.classList.remove('dragging');
      clearOver();
    });
    card.addEventListener('keydown', function (e) {
      if (e.target !== card || !e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); moveTask(t.id, -1, 'card'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); moveTask(t.id, 1, 'card'); }
    });
    return card;
  }

  function render() {
    var total = tasks.length;
    var done = tasks.filter(function (t) { return t.status === 'done'; }).length;

    STATUSES.forEach(function (s) {
      var list = lists[s];
      list.textContent = '';
      var inStatus = tasks.filter(function (t) { return t.status === s; });
      var visible = inStatus.filter(matches);
      visible.forEach(function (t) { list.appendChild(buildCard(t)); });
      if (!visible.length) {
        var hidden = inStatus.length > 0;
        list.appendChild(el('div', 'empty', hidden ?'No tasks match your filters.' : EMPTY_MSG[s]));
      }
      counts[s].textContent = countLabel(inStatus, visible);
    });

    var pct = total ? Math.round(done / total * 100) : 0;
    progressFill.style.width = pct + '%';
    progressText.textContent = pct + '% (' + done + '/' + total + ')';
    progressBar.setAttribute('aria-valuenow', pct);

    if (focusRestore) {
      var sel = '.card[data-id="' + focusRestore.id + '"]';
      var card = document.querySelector(sel);
      if (card) {
        var target = focusRestore.action === 'card' ? card : card.querySelector('[data-action="' + focusRestore.action + '"]:not(:disabled)');
        (target || card).focus();
      }
      focusRestore = null;
    }
  }

  // Show "visible/total" in the count badge only while a filter hides cards.
  function countLabel(all, visible) {
    return all.length === visible.length ? String(all.length) : visible.length + '/' + all.length;
  }

  function commitEdit(id, value) {
    var t = findTask(id);
    var v = value.trim();
    editingId = null;
    if (t && v) t.title = v;
    focusRestore = { id: id, action: 'card' };
    render();
  }

  function setStatus(id, status, beforeId) {
    var t = findTask(id);
    if (!t) return;
    tasks.splice(tasks.indexOf(t), 1);
    t.status = status;
    var at = beforeId != null ? tasks.indexOf(findTask(beforeId)) : -1;
    if (at === -1) tasks.push(t); else tasks.splice(at, 0, t);
  }

  function moveTask(id, dir, focusAction) {
    var t = findTask(id);
    var next = STATUSES[STATUSES.indexOf(t.status) + dir];
    if (!next) return;
    setStatus(id, next);
    focusRestore = { id: id, action: focusAction };
    render();
  }

  // --- drag & drop on the columns ---
  function clearOver() {
    STATUSES.forEach(function (s) { lists[s].classList.remove('over'); });
  }

  function cardAfterPointer(list, y) {
    var cards = Array.prototype.slice.call(list.querySelectorAll('.card:not(.dragging)'));
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return Number(cards[i].dataset.id);
    }
    return null;
  }

  STATUSES.forEach(function (s) {
    var list = lists[s];
    list.addEventListener('dragover', function (e) {
      if (dragId == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearOver();
      list.classList.add('over');
    });
    list.addEventListener('dragleave', function (e) {
      if (!list.contains(e.relatedTarget)) list.classList.remove('over');
    });
    list.addEventListener('drop', function (e) {
      e.preventDefault();
      if (dragId == null) return;
      var before = cardAfterPointer(list, e.clientY);
      setStatus(dragId, s, before);
      dragId = null;
      clearOver();
      render();
    });
  });

  // --- card button actions (delegated) ---
  document.getElementById('board').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var card = btn.closest('.card');
    var id = Number(card.dataset.id);
    var action = btn.dataset.action;
    if (action === 'left') moveTask(id, -1, 'right');
    else if (action === 'right') moveTask(id, 1, 'left');
    else if (action === 'delete') {
      var next = card.nextElementSibling || card.previousElementSibling;
      tasks = tasks.filter(function (t) { return t.id !== id; });
      focusRestore = next && next.dataset.id ? { id: Number(next.dataset.id), action: 'card' } : null;
      render();
    }
  });

  // --- form, filters, clear done ---
  document.getElementById('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = document.getElementById('new-title');
    var title = input.value.trim();
    if (!title) return;
    tasks.push({
      id: nextId++,
      title: title,
      tag: document.getElementById('new-tag').value,
      priority: document.getElementById('new-priority').value,
      status: 'todo'
    });
    input.value = '';
    input.focus();
    render();
  });

  document.getElementById('search').addEventListener('input', function (e) {
    filters.text = e.target.value.trim().toLowerCase();
    render();
  });
  document.getElementById('filter-tag').addEventListener('change', function (e) {
    filters.tag = e.target.value;
    render();
  });
  document.getElementById('clear-done').addEventListener('click', function () {
    var n = tasks.filter(function (t) { return t.status === 'done'; }).length;
    if (!n) return;
    if (window.confirm('Remove ' + n + ' completed task' + (n > 1 ? 's' : '') + '?')) {
      tasks = tasks.filter(function (t) { return t.status !== 'done'; });
      render();
    }
  });

  render();
})();
`,"./taskboard/style.css":`:root {
  --bg: #eef5fb;
  --panel: #f8fbff;
  --card: #ffffff;
  --ink: #12263a;
  --muted: #6b8299;
  --line: #d3e2f0;
  --accent: #0ea5e9;
  --accent-dark: #0369a1;
  --header: #0b1b2b;
  --radius: 12px;
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  background: linear-gradient(180deg, #e3effa 0%, var(--bg) 220px);
  color: var(--ink);
  min-height: 100vh;
}
.topbar {
  display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap;
  background: linear-gradient(135deg, #0b1b2b, #123552);
  color: #fff; padding: 14px 24px;
  box-shadow: 0 2px 12px rgba(11, 27, 43, .35);
}
.brand { display: flex; align-items: center; gap: 10px; }
.brand h1 { font-size: 20px; margin: 0; letter-spacing: .3px; }
.progress-wrap { min-width: 220px; flex: 0 1 340px; }
.progress-label { display: flex; justify-content: space-between; font-size: 12px; color: #9fc3e0; margin-bottom: 5px; }
.progress-label strong { color: #fff; }
.progress { height: 10px; background: rgba(255,255,255,.14); border-radius: 99px; overflow: hidden; }
.progress-fill {
  height: 100%; width: 0; border-radius: 99px;
  background: linear-gradient(90deg, #7dd3fc, #38bdf8, #22d3ee);
  transition: width .45s ease;
}
.layout { max-width: 1100px; margin: 0 auto; padding: 18px 16px 30px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; margin-bottom: 16px; }
.add-form, .filters { display: flex; flex-wrap: wrap; gap: 8px; }
.add-form { flex: 1 1 480px; }
input, select, .btn {
  font: inherit; font-size: 14px; border: 1px solid var(--line); border-radius: 9px;
  padding: 8px 11px; background: #fff; color: var(--ink);
}
input:focus-visible, select:focus-visible, button:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 1px;
}
#new-title { flex: 1 1 200px; }
#search { width: 170px; }
.btn { cursor: pointer; font-weight: 600; transition: transform .1s, background .15s; }
.btn:active { transform: translateY(1px); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.primary:hover { background: var(--accent-dark); }
.btn.ghost:hover { background: #fee2e2; border-color: #fca5a5; color: #b91c1c; }

.board { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; align-items: start; }
@media (max-width: 760px) { .board { grid-template-columns: 1fr; } }
.column {
  background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 12px;
  box-shadow: 0 1px 3px rgba(18, 38, 58, .05);
}
.column h2 {
  display: flex; align-items: center; gap: 8px; margin: 2px 4px 10px;
  font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted);
}
.dot { width: 10px; height: 10px; border-radius: 50%; }
.dot.todo { background: #94a3b8; } .dot.doing { background: #f59e0b; } .dot.done { background: #10b981; }
.count {
  margin-left: auto; background: #dcecf9; color: var(--accent-dark); border-radius: 99px;
  padding: 1px 9px; font-size: 12px; letter-spacing: 0;
}
.dropzone { min-height: 120px; display: flex; flex-direction: column; gap: 9px; border-radius: 10px; padding: 2px; transition: background .15s, outline-color .15s; outline: 2px dashed transparent; }
.dropzone.over { background: #e0f2fe; outline-color: #7dd3fc; }

.card {
  background: var(--card); border: 1px solid var(--line); border-left: 4px solid var(--prio, #94a3b8);
  border-radius: var(--radius); padding: 10px 11px; cursor: grab;
  box-shadow: 0 1px 2px rgba(18,38,58,.06); transition: box-shadow .15s, transform .15s;
}
.card:hover { box-shadow: 0 6px 16px rgba(14, 90, 140, .15); transform: translateY(-1px); }
.card.dragging { opacity: .4; }
.card[data-priority="high"] { --prio: #ef4444; }
.card[data-priority="med"] { --prio: #f59e0b; }
.card[data-priority="low"] { --prio: #38bdf8; }
.card .title { font-size: 14px; font-weight: 600; line-height: 1.3; word-break: break-word; margin-bottom: 8px; }
.card.is-done .title { text-decoration: line-through; color: var(--muted); }
.card .edit-input { width: 100%; font-weight: 600; margin-bottom: 8px; }
.meta { display: flex; align-items: center; gap: 6px; }
.chip { font-size: 11px; font-weight: 700; border-radius: 99px; padding: 2px 9px; text-transform: capitalize; }
.chip.design { background: #ede9fe; color: #6d28d9; }
.chip.dev { background: #dbeafe; color: #1d4ed8; }
.chip.bug { background: #fee2e2; color: #b91c1c; }
.chip.docs { background: #d1fae5; color: #047857; }
.prio-label { font-size: 11px; color: var(--muted); }
.actions { margin-left: auto; display: flex; gap: 3px; }
.icon-btn {
  border: 1px solid transparent; background: transparent; color: var(--muted); cursor: pointer;
  width: 26px; height: 26px; border-radius: 7px; font-size: 14px; line-height: 1; display: grid; place-items: center;
}
.icon-btn:hover:not(:disabled) { background: #e0f2fe; color: var(--accent-dark); }
.icon-btn.del:hover:not(:disabled) { background: #fee2e2; color: #b91c1c; }
.icon-btn:disabled { opacity: .25; cursor: default; }
.empty { text-align: center; color: var(--muted); font-size: 13px; padding: 26px 10px; border: 2px dashed var(--line); border-radius: 10px; }
.hint { color: var(--muted); font-size: 12.5px; text-align: center; margin-top: 18px; }
`});function ry(e,t){return t.map(t=>{let n=ny[`./${e}/${t}`];if(typeof n!=`string`)throw Error(`Demo ${e} is missing ${t}`);return{name:t,content:n}})}var iy=[{id:`aurora`,title:`Aurora Flow`,blurb:`Thousands of glowing particles drift through a noise field. Canvas 2D, sliders and mouse interaction.`,tags:[`canvas`,`animation`],colors:[`#0b3d5c`,`#27d6a4`],icon:`M3 17c3-8 6-8 9 0s6 8 9 0M3 11c3-8 6-8 9 0s6 8 9 0`,order:[`index.html`,`style.css`,`script.js`]},{id:`fishdash`,title:`Fish Dash`,blurb:`An arcade game: slide a penguin across the ice, catch fish and dodge icicles. Keyboard and touch controls.`,tags:[`game`,`canvas`,`keyboard`],colors:[`#1d5f99`,`#ffb347`],icon:`M3 12c4-6 10-6 14 0-4 6-10 6-14 0zm14 0l5-4v8z`,order:[`index.html`,`style.css`,`script.js`]},{id:`taskboard`,title:`Task Board`,blurb:`A kanban board with drag and drop, filters, inline editing and progress tracking. Multi-file app.`,tags:[`app`,`drag & drop`,`dom`],colors:[`#2b4c7e`,`#8fd3ff`],icon:`M4 4h5v16H4zm7 0h5v10h-5zm7 0h3v6h-3z`,order:[`index.html`,`style.css`,`data.js`,`script.js`]},{id:`charts`,title:`Chart Studio`,blurb:`Hand-written SVG bar, line and donut charts with tooltips, legends and a sortable data table.`,tags:[`svg`,`data`,`dashboard`],colors:[`#3a2c7e`,`#7fd0ff`],icon:`M4 20V10m6 10V4m6 16v-7m5 7H3`,order:[`index.html`,`style.css`,`data.js`,`script.js`]},{id:`synth`,title:`Synth Keys`,blurb:`A WebAudio keyboard with ADSR envelope, oscilloscope and a 16-step drum sequencer.`,tags:[`audio`,`webaudio`,`canvas`],colors:[`#4a1f6e`,`#ff7ac6`],icon:`M3 6h18v12H3zm5 0v8m4-8v8m4-8v8`,order:[`index.html`,`style.css`,`script.js`]}].map(e=>({...e,files:()=>ry(e.id,e.order)})),ay={clearLogs:null},oy=typeof navigator<`u`&&/Mac|iPhone|iPad/.test(navigator.platform||``)?`⌘`:`Ctrl`;async function sy(){let e=await m_({title:`New file`,label:`File name (for example app.js, theme.css, page.html)`,input:!0,value:``,confirmText:`Create`,validate:e=>e.trim()?null:`Please enter a file name.`});if(e==null)return;let t=e.trim();/\.[A-Za-z0-9]+$/.test(t)||(t+=`.js`);let n=o0(t,t.endsWith(`.html`)?`<!doctype html>
<html>
  <body>
    
  </body>
</html>
`:``);if(n)return Z(n,`error`),sy();Z(`Created ${t}`,`ok`,1800)}async function cy(e=K.active){let t=await m_({title:`Rename file`,label:`New name`,input:!0,value:e,confirmText:`Rename`});if(t==null||t.trim()===e)return;let n=s0(e,t);if(n)return Z(n,`error`),cy(e)}async function ly(e=K.active){if(K.files.length<=1){Z(`A project needs at least one file.`,`warn`);return}if(!await m_({title:`Delete file`,message:`Delete “${e}”? You can bring it back with Undo (${oy}+Z).`,confirmText:`Delete`,danger:!0}))return;let t=c0(e);t?Z(t,`error`):Z(`Deleted ${e} — press ${oy}+Z to undo`,`info`,3500)}function uy(e){let t=function(e){let t=iy.find(t=>t.id===e);return t?{name:t.title,files:t.files(),active:`index.html`}:null}(e);t&&(n0(t),Y.start=!1,Y.menu=null,Z(`Opened demo “${t.name}” — ${oy}+Z returns to your previous project`,`ok`,4e3))}async function dy(e=`blank`){n0({name:`untitled`,files:e===`blank`?[{name:`index.html`,content:`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>New project</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>New project</h1>
    <script src="script.js"><\/script>
  </body>
</html>
`},{name:`style.css`,content:`body {
  font-family: system-ui, sans-serif;
  margin: 2rem;
}
`},{name:`script.js`,content:`// Start coding!
console.log('Hello, penguin!');
`}]:[],active:`index.html`}),Y.start=!1,Z(`New project created`,`ok`,2e3)}function fy(e){J.fontSize=e===0?14:Math.min(28,Math.max(9,J.fontSize+e)),i1()}function py(e){let t=K.files.findIndex(e=>e.name===K.active),n=K.files.length;i0(K.files[(t+e+n)%n].name)}function my(e=!1){Y.find=!0,e&&(Y.replace=!0)}async function hy(){let e=await m_({title:`Go to line`,label:`Line number`,input:!0,value:String(q.cursor.line),confirmText:`Go`});if(e==null)return;let t=parseInt(e,10);Number.isFinite(t)?X.gotoLine?.(t):Z(`Please type a line number.`,`warn`)}var gy=[{id:`file.save`,group:`File`,label:`Save project`,keys:[`Ctrl+S`],run:()=>lv()},{id:`file.saveAs`,group:`File`,label:`Save project as…`,keys:[`Ctrl+Shift+S`],run:()=>lv({as:!0})},{id:`file.open`,group:`File`,label:`Open project…`,keys:[`Ctrl+O`],run:()=>mv(`project`)},{id:`file.import`,group:`File`,label:`Import files…`,keys:[`Ctrl+Shift+O`],run:()=>mv(`import`)},{id:`file.export`,group:`File`,label:`Export as single HTML page…`,keys:[`Ctrl+Shift+E`],run:()=>uv(ty(K.files,{instrument:!1}))},{id:`file.download`,group:`File`,label:`Download current file…`,keys:[],run:()=>dv(d_())},{id:`file.new`,group:`File`,label:`New blank project`,keys:[`Alt+Shift+N`],run:()=>dy(`blank`)},{id:`file.newFile`,group:`File`,label:`New file…`,keys:[`Alt+N`],run:()=>sy()},{id:`file.rename`,group:`File`,label:`Rename current file…`,keys:[`F2`],run:()=>cy()},{id:`file.delete`,group:`File`,label:`Delete current file…`,keys:[],run:()=>ly()},{id:`file.start`,group:`File`,label:`Show start screen`,keys:[],run:()=>Y.start=!0},{id:`edit.undo`,group:`Edit`,label:`Undo`,keys:[`Ctrl+Z`],run:()=>e0(),enabled:()=>l_.canUndo},{id:`edit.redo`,group:`Edit`,label:`Redo`,keys:[`Ctrl+Y`,`Ctrl+Shift+Z`],run:()=>t0(),enabled:()=>l_.canRedo},{id:`edit.find`,group:`Edit`,label:`Find`,keys:[`Ctrl+F`],run:()=>my(!1)},{id:`edit.replace`,group:`Edit`,label:`Find and replace`,keys:[`Ctrl+H`],run:()=>my(!0)},{id:`edit.goto`,group:`Edit`,label:`Go to line…`,keys:[`Ctrl+G`],run:()=>hy()},{id:`edit.comment`,group:`Edit`,label:`Toggle line comment`,keys:[`Ctrl+/`],run:()=>X.toggleComment?.()},{id:`edit.duplicate`,group:`Edit`,label:`Duplicate line`,keys:[`Ctrl+D`],run:()=>X.duplicateLine?.()},{id:`run.run`,group:`Run`,label:`Run preview`,keys:[`Ctrl+Enter`],run:()=>Y.runNonce++},{id:`run.auto`,group:`Run`,label:`Toggle auto-run`,keys:[`Alt+R`],run:()=>{J.autoRun=!J.autoRun,i1(),Z(`Auto-run `+(J.autoRun?`on`:`off`),`info`,1500)},checked:()=>J.autoRun},{id:`run.clear`,group:`Run`,label:`Clear console`,keys:[`Alt+L`],run:()=>ay.clearLogs?.()},{id:`run.console`,group:`Run`,label:`Toggle console`,keys:[`Ctrl+J`],run:()=>{J.consoleOpen=!J.consoleOpen,i1()},checked:()=>J.consoleOpen},{id:`view.theme`,group:`View`,label:`Toggle light / dark theme`,keys:[`Alt+T`],run:()=>function(e){J.theme=e,i1()}(J.theme===`dark`?`light`:`dark`)},{id:`view.layout`,group:`View`,label:`Switch side-by-side / stacked layout`,keys:[`Ctrl+Alt+L`],run:()=>{J.layout=J.layout===`side`?`stack`:`side`,i1()}},{id:`view.fontUp`,group:`View`,label:`Increase font size`,keys:[`Ctrl+=`],run:()=>fy(1)},{id:`view.fontDown`,group:`View`,label:`Decrease font size`,keys:[`Ctrl+-`],run:()=>fy(-1)},{id:`view.fontReset`,group:`View`,label:`Reset font size`,keys:[`Ctrl+0`],run:()=>fy(0)},{id:`view.nextFile`,group:`View`,label:`Next file`,keys:[`Ctrl+Alt+ArrowRight`],run:()=>py(1)},{id:`view.prevFile`,group:`View`,label:`Previous file`,keys:[`Ctrl+Alt+ArrowLeft`],run:()=>py(-1)},{id:`view.palette`,group:`View`,label:`Command palette`,keys:[`Ctrl+Shift+P`,`F1`],run:()=>Y.palette=!0},{id:`view.help`,group:`View`,label:`Keyboard shortcuts`,keys:[`Ctrl+Shift+/`],run:()=>Y.help=!0},...iy.map((e,t)=>({id:`demo.`+e.id,group:`Demos`,label:`Open demo: `+e.title,keys:[`Alt+Shift+`+(t+1)],run:()=>uy(e.id)}))];function _y(e){return gy.find(t=>t.id===e)}function e2(e){return e?e.replace(`Ctrl`,oy).replace(`ArrowRight`,`→`).replace(`ArrowLeft`,`←`).replace(`Enter`,`↵`):``}function t2(e,t){let n=t.split(`+`),r=n.pop()||`+`,i={ctrl:n.includes(`Ctrl`),alt:n.includes(`Alt`),shift:n.includes(`Shift`)};if((e.ctrlKey||e.metaKey)!==i.ctrl||e.altKey!==i.alt)return!1;let a=function(e){let t=e.key;return t===` `&&(t=`Space`),t.length===1&&(t=t.toUpperCase()),t}(e);return r===`=`?a===`=`||a===`+`:e.shiftKey===i.shift?r===`/`?a===`/`||a===`?`:a.toLowerCase()===r.toLowerCase():!1}function n2(e){if([`Control`,`Shift`,`Alt`,`Meta`].includes(e.key))return null;let t=gy.filter(t=>t.keys.some(t=>t2(e,t)));return t.length?t.find(t=>t.keys.some(t=>t.includes(`Shift`)&&t2(e,t)))||t[0]:null}var r2=H(`<div class="sep svelte-rarw4z" role="separator"></div>`),i2=H(`<button class="item svelte-rarw4z" role="menuitem"><span class="chk svelte-rarw4z"> </span> <span class="lbl svelte-rarw4z"> </span> <span class="keys svelte-rarw4z"> </span></button>`),a2=H(`<div class="dropdown svelte-rarw4z" role="menu"></div>`),o2=H(`<div class="menu svelte-rarw4z" role="none"><button aria-haspopup="menu"> </button> <!></div>`),s2=H(`<nav class="menubar svelte-rarw4z" aria-label="Main menu"></nav>`);function c2(e,t){ln(t,!0);let n=[{id:`file`,label:`File`,items:[`file.save`,`file.saveAs`,`file.open`,`file.import`,`file.export`,`file.download`,`-`,`file.new`,`file.newFile`,`file.rename`,`file.delete`,`-`,`file.start`]},{id:`edit`,label:`Edit`,items:[`edit.undo`,`edit.redo`,`-`,`edit.find`,`edit.replace`,`edit.goto`,`-`,`edit.comment`,`edit.duplicate`]},{id:`run`,label:`Run`,items:[`run.run`,`run.auto`,`run.clear`,`run.console`]},{id:`view`,label:`View`,items:[`view.theme`,`view.layout`,`-`,`view.fontUp`,`view.fontDown`,`view.fontReset`,`-`,`view.nextFile`,`view.prevFile`,`-`,`view.palette`,`view.help`]},{id:`demos`,label:`Demos`,items:iy.map(e=>`demo.`+e.id)}],r=j(void 0),i=e=>{let t=_y(e);return!(!t.enabled||t.enabled())},a=e=>{let t=_y(e);return!!(t.checked&&t.checked())};function o(e){Y.menu=null;let t=_y(e);t&&(!t.enabled||t.enabled())&&setTimeout(()=>t.run(),0)}function s(e,t){let i=n.findIndex(e=>e.id===t);if(e.key===`Escape`)Y.menu=null,B(r).querySelector(`[data-menu=${t}]`)?.focus();else if(e.key===`ArrowRight`||e.key===`ArrowLeft`){e.preventDefault();let t=n[(i+(e.key===`ArrowRight`?1:-1)+n.length)%n.length];Y.menu=t.id,queueMicrotask(()=>B(r).querySelector(`[data-menu=${t.id}]`)?.focus())}else if(e.key===`ArrowDown`||e.key===`ArrowUp`){e.preventDefault();let t=B(r).querySelector(`.dropdown`);t&&function(e,t){let n=Array.from(e.querySelectorAll(`[role=menuitem]:not([disabled])`)),r=n.indexOf(document.activeElement),i=n.length;n[(r+t+i)%i]?.focus()}(t,e.key===`ArrowDown`?1:-1)}}var c=s2();sp(`mousedown`,no,function(e){Y.menu&&B(r)&&!B(r).contains(e.target)&&(Y.menu=null)}),sh(c,21,()=>n,e=>e.id,(e,t)=>{var n=o2(),c=N(n),l=P(c,!0),u=F(c,2),d=e=>{var n=a2();sh(n,23,()=>B(t).items,(e,t)=>e+t,(e,t)=>{var n=tm(),r=lo(n),s=e=>{U(e,r2())},c=e=>{var n=i2(),r=N(n),s=P(r,!0),c=F(r,2),l=P(c,!0),u=P(F(c,2),!0);E(n),I((e,r,i,a)=>{n.disabled=e,G(n,`data-action`,B(t)),W(s,r),W(l,i),W(u,a)},[()=>i(B(t)),()=>a(B(t))?`✓`:``,()=>_y(B(t)).label.replace(/^Open demo: /,``),()=>e2(_y(B(t)).keys[0]||``)]),V(`click`,n,()=>o(B(t))),U(e,n)};cm(r,e=>{B(t)===`-`?e(s):e(c,-1)}),U(e,n)}),E(n),I(()=>G(n,`aria-label`,B(t).label)),U(e,n)};cm(u,e=>{Y.menu===B(t).id&&e(d)}),E(n),I(()=>{hh(c,1,lm([`top`,Y.menu===B(t).id&&`open`]),`svelte-rarw4z`),G(c,`data-menu`,B(t).id),G(c,`aria-expanded`,Y.menu===B(t).id),W(l,B(t).label)}),V(`keydown`,n,e=>s(e,B(t).id)),V(`click`,c,()=>function(e){Y.menu=Y.menu===e?null:e}(B(t).id)),sp(`mouseenter`,c,()=>function(e){Y.menu&&Y.menu!==e&&(Y.menu=e)}(B(t).id)),V(`keydown`,c,e=>{(e.key===`ArrowDown`||e.key===`Enter`||e.key===` `)&&Y.menu!==B(t).id&&(e.preventDefault(),Y.menu=B(t).id,queueMicrotask(()=>B(r).querySelector(`.dropdown [role=menuitem]`)?.focus()))}),U(e,n)}),E(c),e_(c,e=>M(r,e),()=>B(r)),U(e,c),un()}cp([`keydown`,`click`]);var $=_a({query:``,replacement:``,caseSensitive:!1,regex:!1,index:0});function l2(e,t=$){let n=t.query;if(!n)return{matches:[],error:``};let r=[];try{let i=`g`+(t.caseSensitive?``:`i`),a=new RegExp(t.regex?n:n.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`),i),o;for(;(o=a.exec(e))&&r.length<5e3;)o[0].length===0?a.lastIndex++:r.push({start:o.index,end:o.index+o[0].length})}catch{return{matches:[],error:`Invalid regular expression`}}return{matches:r,error:``}}function u2(e,t=$){let n=`g`+(t.caseSensitive?``:`i`),r=t.regex?t.query:t.query.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`),i=new RegExp(r,n),a=l2(e,t).matches.length;return{out:t.regex?e.replace(i,t.replacement):e.replace(i,()=>t.replacement),count:a}}var d2=H(`<div class="row svelte-lfpgt7"><input placeholder="Replace with" aria-label="Replace with" data-testid="replace-input" spellcheck="false" class="svelte-lfpgt7"/> <button class="txt svelte-lfpgt7" data-testid="replace-one">Replace</button> <button class="txt svelte-lfpgt7" data-testid="replace-all">Replace all</button></div>`),f2=H(`<div class="findbar svelte-lfpgt7" role="search"><div class="row svelte-lfpgt7"><input placeholder="Find" aria-label="Find" data-testid="find-input" spellcheck="false" class="svelte-lfpgt7"/> <span class="count svelte-lfpgt7" data-testid="find-count"><!></span> <button class="ic svelte-lfpgt7" title="Previous match (Shift+Enter)" aria-label="Previous match">↑</button> <button class="ic svelte-lfpgt7" title="Next match (Enter)" aria-label="Next match">↓</button> <button title="Match case" aria-label="Match case">Aa</button> <button title="Regular expression" aria-label="Regular expression">.*</button> <button class="ic svelte-lfpgt7" title="Toggle replace (Ctrl+H)" aria-label="Toggle replace">⇄</button> <button class="ic svelte-lfpgt7" title="Close (Esc)" aria-label="Close find">✕</button></div> <!></div>`);function p2(e,t){ln(t,!0);let n=j(void 0),r=gn(()=>t.found.matches.length?Math.min($.index,t.found.matches.length-1):-1);o_(()=>{let e=X.selectedText?.()||``;e&&!e.includes(`
`)&&e.length<200&&($.query=e),$.index=0,B(n)?.focus(),B(n)?.select(),t.found.matches.length&&a(i())});function i(){let e=X.el,n=e?e.selectionStart:0,r=t.found.matches.findIndex(e=>e.start>=n);return r===-1?0:r}function a(e){let n=t.found.matches;if(!n.length)return;let r=(e%n.length+n.length)%n.length;$.index=r,X.reveal?.(n[r].start,n[r].end)}function o(){a(B(r)+1)}function s(){a(B(r)-1)}function c(){if(B(r)<0)return;let e=X.el,n=t.found.matches[B(r)],i=e.value,o=$.replacement;if($.regex){let e=new RegExp($.query,$.caseSensitive?``:`i`);o=i.slice(n.start,n.end).replace(e,$.replacement)}let s=i.slice(0,n.start)+o+i.slice(n.end);X.setValue(s,n.start,n.start+o.length),uf().then(()=>{t.found.matches.length&&a(Math.min(B(r),t.found.matches.length-1))})}function l(){if(!$.query||t.found.error)return;let{out:e,count:n}=u2(X.el.value);n?(X.setValue(e,0,0),Z(`Replaced ${n} occurrence${n>1?`s`:``}`,`ok`,2500)):Z(`No matches to replace`,`info`,2e3)}function u(){Y.find=!1,Y.replace=!1,X.focus?.()}var d=f2(),f=N(d),p=N(f);ug(p),e_(p,e=>M(n,e),()=>B(n));var m=F(p,2),h=N(m),g=e=>{var n=em();I(()=>W(n,t.found.error)),U(e,n)},_=e=>{var n=em();I(()=>W(n,t.found.matches.length?B(r)+1+` of `+t.found.matches.length:`No results`)),U(e,n)};cm(h,e=>{t.found.error?e(g):$.query&&e(_,1)}),E(m);var v=F(m,2),y=F(v,2),b=F(y,2),x=F(b,2),S=F(x,2),C=F(S,2);E(f);var ee=F(f,2),te=e=>{var t=d2(),n=N(t);ug(n);var r=F(n,2),i=F(r,2);E(t),mg(n,()=>$.replacement,e=>$.replacement=e),V(`click`,r,c),V(`click`,i,l),U(e,t)};cm(ee,e=>{Y.replace&&e(te)}),E(d),I(()=>{hh(b,1,lm([`ic toggle`,$.caseSensitive&&`on`]),`svelte-lfpgt7`),G(b,`aria-pressed`,$.caseSensitive),hh(x,1,lm([`ic toggle`,$.regex&&`on`]),`svelte-lfpgt7`),G(x,`aria-pressed`,$.regex),G(S,`aria-pressed`,Y.replace)}),V(`keydown`,d,function(e){e.key===`Escape`?(e.preventDefault(),u()):e.key===`Enter`&&(e.preventDefault(),e.target===B(n)?(e.shiftKey?s:o)():c())}),V(`input`,p,()=>{$.index=0,uf().then(()=>t.found.matches.length&&a(i()))}),mg(p,()=>$.query,e=>$.query=e),V(`click`,v,s),V(`click`,y,o),V(`click`,b,()=>$.caseSensitive=!$.caseSensitive),V(`click`,x,()=>$.regex=!$.regex),V(`click`,S,()=>Y.replace=!Y.replace),V(`click`,C,u),U(e,d),un()}cp([`keydown`,`input`,`click`]);var m2=H(`<div class="editor svelte-1h8xysy"><div class="gutter svelte-1h8xysy" aria-hidden="true"><pre class="gutter-inner svelte-1h8xysy"> </pre></div> <div class="code svelte-1h8xysy"><div class="curline svelte-1h8xysy"></div> <pre class="layer marks svelte-1h8xysy" aria-hidden="true"></pre> <pre class="layer hl svelte-1h8xysy" aria-hidden="true"></pre> <textarea class="input svelte-1h8xysy" data-testid="editor" aria-label="Code editor" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div> <!></div>`);function h2(e,t){ln(t,!0);let n={"(":`)`,"[":`]`,"{":`}`,'"':`"`,"'":`'`,"`":"`"},r=new Set([`area`,`base`,`br`,`col`,`embed`,`hr`,`img`,`input`,`link`,`meta`,`source`,`track`,`wbr`,`doctype`]),i=j(void 0),a=j(void 0),o=j(void 0),s=j(0),c=``,l={},u=gn(()=>d_()),d=gn(()=>f0(B(u).name)),f=gn(()=>tv(B(d),B(u).content)+`
`),p=gn(()=>B(u).content.split(`
`).length),m=gn(()=>Array.from({length:B(p)},(e,t)=>t+1).join(`
`)),h=gn(()=>Math.round(J.fontSize*1.6)),g=gn(()=>Y.find?l2(B(u).content,$):{matches:[],error:``}),_=gn(()=>{let e=B(u).content,t=B(g).matches;if(!t.length)return``;let n=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`),r=``,i=0,a=Math.min($.index,t.length-1);return t.forEach((t,o)=>{r+=n(e.slice(i,t.start))+`<mark class="${o===a?`cur`:``}">`+n(e.slice(t.start,t.end))+`</mark>`,i=t.end}),r+n(e.slice(i))+`
`});rc(()=>{let e=B(u).name,t=B(u).content;if(!B(i))return;let n=e!==c;n&&c&&(l[c]={s:B(i).selectionStart,e:B(i).selectionEnd,top:B(i).scrollTop});let r=B(i).value!==t;if(r&&(B(i).value=t),n){if(c=e,r){let n=l[e];n?(B(i).setSelectionRange(Math.min(n.s,t.length),Math.min(n.e,t.length)),B(i).scrollTop=n.top):(B(i).setSelectionRange(0,0),B(i).scrollTop=0)}v(),y()}});function v(){B(i)&&(M(s,B(i).scrollTop,!0),B(a)&&(B(a).scrollTop=B(i).scrollTop,B(a).scrollLeft=B(i).scrollLeft),B(o)&&(B(o).scrollTop=B(i).scrollTop,B(o).scrollLeft=B(i).scrollLeft))}rc(()=>{B(f),B(_),B(i)&&queueMicrotask(v)});function y(){if(!B(i))return;let e=B(i).value,t=B(i).selectionStart,n=1,r=-1;for(;(r=e.indexOf(`
`,r+1))!==-1&&r<t;)n++;let a=t===0?0:e.lastIndexOf(`
`,t-1)+1;q.cursor.line=n,q.cursor.col=t-a+1,q.cursor.sel=B(i).selectionEnd-B(i).selectionStart}function b(e,t){return t===0?0:e.lastIndexOf(`
`,t-1)+1}function x(e,t,n){let r=b(e,t),i=n>t&&e[n-1]===`
`?n-1:n,a=e.indexOf(`
`,i);return a===-1&&(a=e.length),{a:r,b:a}}function S(e,t,n){h1(null),B(i).value=e,r0(e),B(i).setSelectionRange(t,n),y()}function C(e){let t=B(i).value,n=B(i).selectionStart,r=B(i).selectionEnd,{a,b:o}=x(t,n,r),s=t.slice(a,o);if(e<0){if(a===0)return;let e=b(t,a-1),i=t.slice(e,a-1),c=i.length+1;S(t.slice(0,e)+s+`
`+i+t.slice(o),n-c,r-c)}else{if(o>=t.length)return;let e=t.indexOf(`
`,o+1);e===-1&&(e=t.length);let i=t.slice(o+1,e),c=i.length+1;S(t.slice(0,a)+i+`
`+s+t.slice(e),n+c,r+c)}}function ee(){let e=B(i).value,t=B(i).selectionStart,n=B(i).selectionEnd,{a:r,b:a}=x(e,t,n),o=e.slice(r,a);S(e.slice(0,a)+`
`+o+e.slice(a),t+o.length+1,n+o.length+1)}function te(){if(B(d)===`json`||B(d)===`text`||B(d)===`md`){Z(`This file type has no comment syntax`,`info`,2e3);return}let e=B(i).value,{a:t,b:n}=x(e,B(i).selectionStart,B(i).selectionEnd),r=e.slice(t,n).split(`
`),a=r.filter(e=>e.trim()),o;if(B(d)===`js`){let e=a.length&&a.every(e=>/^\s*\/\/ ?/.test(e)),t=Math.min(...a.map(e=>/^\s*/.exec(e)[0].length),1e9);o=r.map(n=>n.trim()?e?n.replace(/^(\s*)\/\/ ?/,`$1`):n.slice(0,t)+`// `+n.slice(t):n)}else{let[e,t]=B(d)===`css`?[`/*`,`*/`]:[`<!--`,`-->`],n=RegExp(`^(\\s*)`+e.replace(/[*]/g,`\\*`)+` ?(.*?) ?`+t.replace(/[*]/g,`\\*`)+`\\s*$`),i=a.length&&a.every(e=>n.test(e));o=r.map(r=>{if(!r.trim())return r;if(i)return r.replace(n,`$1$2`);let a=/^\s*/.exec(r)[0];return a+e+` `+r.slice(a.length)+` `+t})}let s=o.join(`
`);S(e.slice(0,t)+s+e.slice(n),t,t+s.length)}function ne(e){let t=B(i).value.split(`
`),n=Math.max(1,Math.min(t.length,e)),r=0;for(let e=0;e<n-1;e++)r+=t[e].length+1;B(i).focus(),B(i).setSelectionRange(r,r+t[n-1].length),re(r),y()}function re(e){let t=B(i).value,n=0,r=-1;for(;(r=t.indexOf(`
`,r+1))!==-1&&r<e;)n++;let a=n*B(h),o=B(i).clientHeight;(a<B(i).scrollTop+B(h)||a>B(i).scrollTop+o-B(h)*3)&&(B(i).scrollTop=Math.max(0,a-o/3));let s=(e-b(t,e))*J.fontSize*.6;(s<B(i).scrollLeft||s>B(i).scrollLeft+B(i).clientWidth-40)&&(B(i).scrollLeft=Math.max(0,s-B(i).clientWidth/3)),v()}o_(()=>(X.el=B(i),X.getSel=()=>B(i)?{start:B(i).selectionStart,end:B(i).selectionEnd}:null,X.setSel=e=>{if(!B(i))return;let t=B(i).value.length;B(i).setSelectionRange(Math.min(e.start,t),Math.min(e.end,t)),B(i).focus(),re(B(i).selectionStart),y()},X.focus=()=>B(i)?.focus(),X.selectedText=()=>B(i)?B(i).value.slice(B(i).selectionStart,B(i).selectionEnd):``,X.reveal=(e,t)=>{B(i).setSelectionRange(e,t),re(e),y()},X.setValue=(e,t,n)=>S(e,t,n),X.gotoLine=ne,X.toggleComment=te,X.duplicateLine=ee,B(i).focus(),y(),()=>{X.el=null}));var ie=m2(),ae=N(ie),oe=N(ae),se=P(oe,!0);E(ae);var ce=F(ae,2),le=N(ce),ue=F(le,2);ph(ue,()=>B(_),!0),E(ue),e_(ue,e=>M(o,e),()=>B(o));var de=F(ue,2);ph(de,()=>B(f),!0),E(de),e_(de,e=>M(a,e),()=>B(a));var fe=F(de,2);e_(fe,e=>M(i,e),()=>B(i)),E(ce);var pe=F(ce,2),me=e=>{p2(e,{get found(){return B(g)}})};cm(pe,e=>{Y.find&&e(me)}),E(ie),I(()=>{_h(ie,`--fs:${J.fontSize??``}px; --lh:${B(h)??``}px`),_h(oe,`transform: translateY(${-B(s)}px)`),W(se,B(m)),_h(le,`top:${(q.cursor.line-1)*B(h)+10-B(s)}px`)}),V(`beforeinput`,fe,function(e){e.inputType===`historyUndo`?(e.preventDefault(),e0()):e.inputType===`historyRedo`?(e.preventDefault(),t0()):h1(`type:`+B(u).name)}),V(`input`,fe,function(){r0(B(i).value),y()}),V(`keydown`,fe,function(e){if(e.isComposing)return;let t=B(i).value,a=B(i).selectionStart,o=B(i).selectionEnd,s=e.ctrlKey||e.metaKey;if(e.key===`Tab`&&!s&&!e.altKey){e.preventDefault();let n=t.slice(a,o).includes(`
`);if(!e.shiftKey&&!n){S(t.slice(0,a)+`  `+t.slice(o),a+2,a+2);return}let{a:r,b:i}=x(t,a,o),s=t.slice(r,i).split(`
`),c=s.map(t=>e.shiftKey?t.replace(/^(?: {1,2}|\t)/,``):t.length?`  `+t:t),l=c.join(`
`),u=c[0].length-s[0].length;S(t.slice(0,r)+l+t.slice(i),Math.max(r,a+u),o+(l.length-(i-r)))}else if(e.key===`Enter`&&!s&&!e.altKey){e.preventDefault();let i=b(t,a),s=t.slice(i,a),c=/^[ \t]*/.exec(s)[0],l=t.slice(0,a).trimEnd().slice(-1),u=t[o],f=``,p=!1;if(`{[(`.includes(l)&&l&&t.slice(0,a).endsWith(l))f=`  `,p=n[l]===u;else if(B(d)===`html`){let e=/<([A-Za-z][\w-]*)(?:\s[^<>]*)?>$/.exec(t.slice(i,a));e&&!r.has(e[1].toLowerCase())&&!/\/>$/.test(e[0])&&(f=`  `,p=t.slice(o).startsWith(`</`+e[1]))}else B(d)===`css`&&l===`:`&&(f=``);let m=`
`+c+f,h=a+m.length;p&&(m+=`
`+c),S(t.slice(0,a)+m+t.slice(o),h,h)}else{if(e.key===`Backspace`&&!s&&!e.altKey&&a===o&&a>0){let r=t[a-1];if(n[r]&&n[r]===t[a]){e.preventDefault(),S(t.slice(0,a-1)+t.slice(a+1),a-1,a-1);return}}if(!s&&!e.altKey&&e.key.length===1){let r=e.key;if(n[r]&&a!==o){e.preventDefault(),S(t.slice(0,a)+r+t.slice(a,o)+n[r]+t.slice(o),a+1,o+1);return}if((r===`)`||r===`]`||r===`}`||r===`"`||r===`'`||r==="`")&&a===o&&t[a]===r){e.preventDefault(),B(i).setSelectionRange(a+1,a+1),y();return}if(n[r]&&a===o){let i=t[a],s=t[a-1],c=r===`"`||r===`'`||r==="`";if((i===void 0||/[\s)\]}>,;]/.test(i))&&!(c&&s&&/[\w]/.test(s))){e.preventDefault(),S(t.slice(0,a)+r+n[r]+t.slice(o),a+1,a+1);return}}}e.altKey&&!s&&(e.key===`ArrowUp`||e.key===`ArrowDown`)&&(e.preventDefault(),C(e.key===`ArrowUp`?-1:1))}}),V(`keyup`,fe,y),V(`mouseup`,fe,y),sp(`focus`,fe,y),sp(`scroll`,fe,v),U(e,ie),un()}cp([`beforeinput`,`input`,`keydown`,`keyup`,`mouseup`]);var g2=H(`<span class="badge err svelte-1l6dv1b" data-testid="err-count"> </span>`),_2=H(`<span class="badge warn svelte-1l6dv1b"> </span>`),e4=H(`<span class="n svelte-1l6dv1b"> </span>`),t4=H(`<div><span class="mark svelte-1l6dv1b"> </span> <span class="txt"> </span> <!></div>`),n4=H(`<div class="empty svelte-1l6dv1b">Console output from your page appears here. Try <code>console.log("hi")</code>.</div>`),r4=H(`<div class="log svelte-1l6dv1b" data-testid="console-log" role="log"></div> <input class="cmd svelte-1l6dv1b" placeholder="Run JavaScript in the preview…" aria-label="Console input" data-testid="console-input" spellcheck="false"/>`,1),i4=H(`<section class="preview svelte-1l6dv1b" aria-label="Preview"><header class="bar svelte-1l6dv1b"><span class="title svelte-1l6dv1b">Preview</span> <button class="btn primary" title="Run (Ctrl+Enter)" data-testid="run-btn">▶ Run</button> <label class="check svelte-1l6dv1b" title="Re-run automatically while you type (Alt+R)"><input type="checkbox" data-testid="autorun"/> Auto-run</label> <span class="spacer svelte-1l6dv1b"></span> <select aria-label="Preview width" title="Preview width" class="svelte-1l6dv1b"><option>Full width</option><option>Tablet 768</option><option>Phone 375</option></select></header> <div><iframe title="Live preview" data-testid="preview-frame" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" class="svelte-1l6dv1b"></iframe></div> <div><header class="bar small svelte-1l6dv1b"><button class="btn ghost" title="Toggle console (Ctrl+J)" data-testid="console-toggle"> </button> <!> <!> <span class="spacer svelte-1l6dv1b"></span> <span class="muted svelte-1l6dv1b"> </span> <button class="btn ghost" title="Clear console (Alt+L)">Clear</button></header> <!></div></section>`);function a4(e,t){ln(t,!0);let n=a_(t,`dragging`,3,!1),r=j(void 0),i=j(_a([])),a=j(void 0),o=j(``),s=[],c=-1,l=j(`full`),u=j(``),d=j(0),f=1,p=gn(()=>B(i).filter(e=>e.level===`error`).length),m=gn(()=>B(i).filter(e=>e.level===`warn`).length);function h(){B(r)&&(M(i,[],!0),pa(d),M(u,new Date().toLocaleTimeString([],{hour:`2-digit`,minute:`2-digit`,second:`2-digit`}),!0),B(r).srcdoc=ty(K.files))}let g=0,_=-1;rc(()=>{q.rev;let e=Y.runNonce,t=J.autoRun;B(r)&&(clearTimeout(g),e===_?t&&(g=setTimeout(h,450)):(_=e,hf(h)))});function v(e,t){let n=B(i)[B(i).length-1];n&&n.level===e&&n.text===t?n.count++:(B(i).push({id:f++,level:e,text:t,count:1}),B(i).length>500&&B(i).splice(0,B(i).length-500)),uf().then(()=>{B(a)&&(B(a).scrollTop=B(a).scrollHeight)})}o_(()=>{let e=e=>{if(!B(r)||e.source!==B(r).contentWindow)return;let t=e.data;t&&t.__pc&&t.type===`log`&&v(t.level,String(t.text))};return window.addEventListener(`message`,e),()=>{window.removeEventListener(`message`,e),clearTimeout(g)}});function y(){M(i,[],!0)}function b(e){if(e.key===`Enter`){let e=B(o).trim();if(!e)return;s.unshift(e),c=-1,v(`input`,e),B(r)?.contentWindow?.postMessage({__pc:!0,type:`eval`,code:e},`*`),M(o,``)}else e.key===`ArrowUp`?(e.preventDefault(),c<s.length-1&&M(o,s[++c],!0)):e.key===`ArrowDown`&&(e.preventDefault(),c=Math.max(-1,c-1),M(o,c===-1?``:s[c],!0))}let x={full:`100%`,tablet:`768px`,phone:`375px`};var S={clearLogs:y},C=i4(),ee=N(C),te=F(N(ee),2),ne=F(te,2),re=N(ne);ug(re),lt(),E(ne);var ie=F(ne,4),ae=N(ie);ae.value=ae.__value=`full`;var oe=F(ae);oe.value=oe.__value=`tablet`;var se=F(oe);se.value=se.__value=`phone`,E(ie),rg(ie),E(ee);var ce=F(ee,2),le=N(ce);e_(le,e=>M(r,e),()=>B(r)),E(ce);var ue=F(ce,2),de=N(ue),fe=N(de),pe=P(fe),me=F(fe,2),he=e=>{var t=g2(),n=P(t);I(()=>W(n,`${B(p)??``} error${B(p)>1?`s`:``}`)),U(e,t)};cm(me,e=>{B(p)&&e(he)});var ge=F(me,2),_e=e=>{var t=_2(),n=P(t);I(()=>W(n,`${B(m)??``} warning${B(m)>1?`s`:``}`)),U(e,t)};cm(ge,e=>{B(m)&&e(_e)});var et=F(ge,4),tt=P(et,!0),nt=F(et,2);E(de);var rt=F(de,2),w=e=>{var t=r4(),n=lo(t);sh(n,21,()=>B(i),e=>e.id,(e,t)=>{var n=t4(),r=N(n),i=P(r,!0),a=F(r,2),o=P(a,!0),s=F(a,2),c=e=>{var n=e4(),r=P(n,!0);I(()=>W(r,B(t).count)),U(e,n)};cm(s,e=>{B(t).count>1&&e(c)}),E(n),I(()=>{hh(n,1,`line ${B(t).level??``}`,`svelte-1l6dv1b`),W(i,B(t).level===`input`?`›`:B(t).level===`result`?`←`:B(t).level===`error`?`✖`:B(t).level===`warn`?`!`:``),W(o,B(t).text)}),U(e,n)},e=>{U(e,n4())}),E(n),e_(n,e=>M(a,e),()=>B(a));var r=F(n,2);ug(r),V(`keydown`,r,b),mg(r,()=>B(o),e=>M(o,e)),U(e,t)};return cm(rt,e=>{J.consoleOpen&&e(w)}),E(ue),E(C),I(()=>{(function(e,t){var n=dg(e);n.checked!==(n.checked=t??void 0)&&function(e,t){e.checked=t}(e,t)})(re,J.autoRun),hh(ce,1,lm([`stage`,n()&&`dragging`]),`svelte-1l6dv1b`),_h(le,`width:${x[B(l)]??``}`),hh(ue,1,lm([`console`,!J.consoleOpen&&`closed`]),`svelte-1l6dv1b`),G(fe,`aria-expanded`,J.consoleOpen),W(pe,`${J.consoleOpen?`▾`:`▸`} Console`),W(tt,B(d)?`ran `+B(u):``)}),V(`click`,te,()=>Y.runNonce++),V(`change`,re,e=>{J.autoRun=e.currentTarget.checked,i1()}),ig(ie,()=>B(l),e=>M(l,ie.multiple?pl(B(l),e):e)),V(`click`,fe,()=>{J.consoleOpen=!J.consoleOpen,i1()}),V(`click`,nt,y),U(e,C),un(S)}cp([`click`,`change`,`keydown`]);var o4=H(`<p class="svelte-1ayz0dr"> </p>`),s4=H(`<div class="error svelte-1ayz0dr" role="alert"> </div>`),c4=H(`<label class="svelte-1ayz0dr"><span> </span> <input data-testid="dialog-input" spellcheck="false" class="svelte-1ayz0dr"/></label> <!>`,1),l4=H(`<div class="backdrop svelte-1ayz0dr" role="presentation"><div class="dialog svelte-1ayz0dr" role="dialog" aria-modal="true" aria-labelledby="dlg-title" tabindex="-1" data-testid="dialog"><h2 id="dlg-title" class="svelte-1ayz0dr"> </h2> <!> <!> <div class="actions svelte-1ayz0dr"><button class="btn" data-testid="dialog-cancel"> </button> <button data-testid="dialog-ok"> </button></div></div></div>`);function u4(e,t){ln(t,!0);let n=j(void 0),r=j(void 0),i=j(``),a=j(``);rc(()=>{let e=Y.dialog;e&&(M(i,e.value??``,!0),M(a,``),uf().then(()=>{e.input&&B(n)?(B(n).focus(),B(n).select()):B(r)?.focus()}))});function o(){let e=Y.dialog;if(e.input){let t=e.validate?e.validate(B(i)):null;if(t){M(a,t,!0);return}h_(B(i))}else h_(!0)}function s(){h_(Y.dialog.input?null:!1)}function c(e){if(e.key===`Escape`)e.preventDefault(),e.stopPropagation(),s();else if(e.key===`Enter`&&e.target.tagName!==`BUTTON`)e.preventDefault(),o();else if(e.key===`Tab`){let t=Array.from(e.currentTarget.querySelectorAll(`input,button`)).filter(e=>!e.disabled),n=t.indexOf(document.activeElement),r=t.length;r&&(e.preventDefault(),t[(n+(e.shiftKey?-1:1)+r)%r].focus())}}var l=tm(),u=lo(l),d=e=>{var t=l4(),l=N(t),u=N(l),d=P(u,!0),f=F(u,2),p=e=>{var t=o4(),n=P(t,!0);I(()=>W(n,Y.dialog.message)),U(e,t)};cm(f,e=>{Y.dialog.message&&e(p)});var m=F(f,2),h=e=>{var t=c4(),r=lo(t),o=N(r),s=P(o,!0),c=F(o,2);ug(c),e_(c,e=>M(n,e),()=>B(n)),E(r);var l=F(r,2),u=e=>{var t=s4(),n=P(t,!0);I(()=>W(n,B(a))),U(e,t)};cm(l,e=>{B(a)&&e(u)}),I(()=>W(s,Y.dialog.label)),mg(c,()=>B(i),e=>M(i,e)),U(e,t)};cm(m,e=>{Y.dialog.input&&e(h)});var g=F(m,2),_=N(g),v=P(_,!0),y=F(_,2),b=P(y,!0);e_(y,e=>M(r,e),()=>B(r)),E(g),E(l),E(t),I(()=>{W(d,Y.dialog.title),W(v,Y.dialog.cancelText),hh(y,1,lm([`btn primary`,Y.dialog.danger&&`danger`]),`svelte-1ayz0dr`),W(b,Y.dialog.confirmText)}),V(`mousedown`,t,e=>e.target===e.currentTarget&&s()),V(`keydown`,l,c),V(`click`,_,s),V(`click`,y,o),U(e,t)};cm(u,e=>{Y.dialog&&e(d)}),U(e,l),un()}cp([`mousedown`,`keydown`,`click`]);var d4=H(`<button role="option"><span class="grp svelte-pykroq"> </span> <span class="lbl svelte-pykroq"> </span> <span class="keys svelte-pykroq"> </span></button>`),f4=H(`<div class="none svelte-pykroq">No matching commands</div>`),p4=H(`<div class="backdrop svelte-pykroq" role="presentation"><div class="palette svelte-pykroq" role="dialog" aria-modal="true" aria-label="Command palette" data-testid="palette"><input placeholder="Type a command…" aria-label="Command" spellcheck="false" data-testid="palette-input" class="svelte-pykroq"/> <div class="list svelte-pykroq" role="listbox"></div></div></div>`);function m4(e,t){ln(t,!0);let n=j(``),r=j(0),i=j(void 0),a=j(void 0),o=gn(()=>{let e=B(n).toLowerCase().split(/\s+/).filter(Boolean);return gy.filter(t=>{if(t.enabled&&!t.enabled())return!1;let n=(t.group+` `+t.label).toLowerCase();return e.every(e=>n.includes(e))})});rc(()=>{Y.palette&&(M(n,``),M(r,0),uf().then(()=>B(i)?.focus()))}),rc(()=>{B(o),M(r,0)});function s(){Y.palette=!1}function c(e){s(),setTimeout(()=>e.run(),0)}function l(e){e.key===`Escape`?(e.preventDefault(),s()):e.key===`ArrowDown`?(e.preventDefault(),M(r,Math.min(B(o).length-1,B(r)+1),!0),u()):e.key===`ArrowUp`?(e.preventDefault(),M(r,Math.max(0,B(r)-1),!0),u()):e.key===`Enter`&&(e.preventDefault(),B(o)[B(r)]&&c(B(o)[B(r)]))}function u(){uf().then(()=>B(a)?.querySelector(`.sel`)?.scrollIntoView({block:`nearest`}))}var d=tm(),f=lo(d),p=e=>{var t=p4(),u=N(t),d=N(u);ug(d),e_(d,e=>M(i,e),()=>B(i));var f=F(d,2);sh(f,23,()=>B(o),e=>e.id,(e,t,n)=>{var i=d4(),a=N(i),o=P(a,!0),s=F(a,2),l=P(s,!0),u=P(F(s,2),!0);E(i),I(e=>{hh(i,1,lm([`row`,B(n)===B(r)&&`sel`]),`svelte-pykroq`),G(i,`aria-selected`,B(n)===B(r)),W(o,B(t).group),W(l,B(t).label),W(u,e)},[()=>B(t).keys.map(e2).join(`  ·  `)]),V(`mousemove`,i,()=>M(r,B(n),!0)),V(`click`,i,()=>c(B(t))),U(e,i)},e=>{U(e,f4())}),E(f),e_(f,e=>M(a,e),()=>B(a)),E(u),E(t),V(`mousedown`,t,e=>e.target===e.currentTarget&&s()),V(`keydown`,d,l),mg(d,()=>B(n),e=>M(n,e)),U(e,t)};cm(f,e=>{Y.palette&&e(p)}),U(e,d),un()}cp([`mousedown`,`keydown`,`mousemove`,`click`]);var h4=function(e,t){return _p(e,t,`svg`)}(`<svg viewBox="0 0 64 64" role="img" aria-label="Penguin Code logo"><rect width="64" height="64" rx="15" fill="#0b2a4a"></rect><path d="M8 52c8-5 16-5 24 0s16 5 24 0v12H8z" fill="#cfeeff" opacity=".25"></path><ellipse cx="32" cy="35" rx="17" ry="21" fill="#0d1a2c"></ellipse><ellipse cx="32" cy="39" rx="11" ry="15" fill="#f4fbff"></ellipse><ellipse cx="14.5" cy="38" rx="4" ry="11" fill="#0d1a2c" transform="rotate(14 14.5 38)"></ellipse><ellipse cx="49.5" cy="38" rx="4" ry="11" fill="#0d1a2c" transform="rotate(-14 49.5 38)"></ellipse><circle cx="26" cy="24" r="3.4" fill="#fff"></circle><circle cx="38" cy="24" r="3.4" fill="#fff"></circle><circle cx="26.8" cy="24.3" r="1.5" fill="#0d1a2c"></circle><circle cx="37.2" cy="24.3" r="1.5" fill="#0d1a2c"></circle><path d="M28 29.5h8l-4 6z" fill="#ff9f1c"></path><path d="M22 58c0-3 3-4 5-2 1 1 1 2 0 3zM42 58c0-3-3-4-5-2-1 1-1 2 0 3z" fill="#ff9f1c"></path><text x="32" y="50" text-anchor="middle" font-family="monospace" font-weight="700" font-size="9" fill="#2a7fd0">&lt;/&gt;</text></svg>`);function g4(e,t){let n=a_(t,`size`,3,28);var r=h4();I(()=>{G(r,`width`,n()),G(r,`height`,n())}),U(e,r)}var _4=H(`<button class="btn" data-testid="start-continue">Continue where I left off</button>`),e3=H(`<i class="svelte-7xuh2n"> </i>`),t3=H(`<button class="card svelte-7xuh2n"><span class="art svelte-7xuh2n"><svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path></path></svg></span> <span class="name svelte-7xuh2n"> </span> <span class="blurb svelte-7xuh2n"> </span> <span class="tags svelte-7xuh2n"></span></button>`),n3=H(`<p class="note svelte-7xuh2n" data-testid="start-note"> </p>`),r3=H(`<div class="start svelte-7xuh2n" role="dialog" aria-modal="true" aria-label="Start screen" tabindex="-1" data-testid="start-screen"><div class="inner svelte-7xuh2n"><button class="close svelte-7xuh2n" aria-label="Close start screen" title="Close (Esc)">✕</button> <header class="svelte-7xuh2n"><!> <div><h1 class="svelte-7xuh2n">Penguin Code</h1> <p class="svelte-7xuh2n">Write HTML, CSS and JavaScript, and watch it come alive. Everything runs in your browser — nothing is uploaded.</p></div></header> <div class="quick svelte-7xuh2n"><button class="btn primary" data-testid="start-blank">✦ Blank project</button> <button class="btn" data-testid="start-open">Open project…</button> <button class="btn">Import files…</button> <!></div> <h2 class="svelte-7xuh2n">Try a demo</h2> <div class="grid svelte-7xuh2n"></div> <footer class="svelte-7xuh2n"><span><b>Tip:</b> press <kbd class="svelte-7xuh2n"> </kbd>+<kbd class="svelte-7xuh2n">Shift</kbd>+<kbd class="svelte-7xuh2n">P</kbd> for the command palette.</span> <span> </span></footer> <!></div></div>`);function i3(e,t){ln(t,!0);let n=a_(t,`hasDraft`,3,!1),r=iv();function i(){Y.start=!1}function a(e){e.key===`Escape`&&(e.preventDefault(),i())}function o(e){e.focus()}var s=tm(),c=lo(s),l=e=>{var t=r3(),s=N(t),c=N(s),l=F(c,2);g4(N(l),{size:72}),lt(2),E(l);var u=F(l,2),d=N(u),f=F(d,2),p=F(f,2),m=F(p,2),h=e=>{var t=_4();V(`click`,t,i),U(e,t)};cm(m,e=>{n()&&e(h)}),E(u);var g=F(u,4);sh(g,21,()=>iy,e=>e.id,(e,t)=>{var n=t3(),r=N(n),i=P(N(r));E(r);var a=F(r,2),o=P(a,!0),s=F(a,2),c=P(s,!0),l=F(s,2);sh(l,21,()=>B(t).tags,_m,(e,t)=>{var n=e3(),r=P(n,!0);I(()=>W(r,B(t))),U(e,n)}),E(l),E(n),I(()=>{G(n,`data-testid`,`demo-`+B(t).id),_h(r,`background:linear-gradient(135deg,${B(t).colors[0]??``},${B(t).colors[1]??``})`),G(i,`d`,B(t).icon),W(o,B(t).title),W(c,B(t).blurb)}),V(`click`,n,()=>uy(B(t).id)),U(e,n)}),E(g);var _=F(g,2),v=N(_),y=P(F(N(v),2),!0);lt(5),E(v);var b=F(v,2),x=P(b);E(_);var S=F(_,2),C=e=>{var t=n3(),n=P(t,!0);I(()=>W(n,r.detail)),U(e,t)};cm(S,e=>{r.direct||e(C)}),E(s),E(t),mh(t,()=>o),I(()=>{W(y,oy),hh(b,1,lm([`mode`,!r.direct&&`warn`]),`svelte-7xuh2n`),G(b,`title`,r.detail),W(x,`${r.direct?`●`:`▲`} ${r.label??``}`)}),V(`keydown`,t,a),V(`click`,c,i),V(`click`,d,()=>dy(`blank`)),V(`click`,f,()=>mv(`project`)),V(`click`,p,()=>mv(`import`)),U(e,t)};cm(c,e=>{Y.start&&e(l)}),U(e,s),un()}cp([`keydown`,`click`]),_t=!0;var a3=function(e){var t=sa(0);return function(){return arguments.length===1?(M(t,B(t)+1),arguments[0]):(B(t),e())}}(()=>Y),o3=H(`<div class="r svelte-ymr6bo"><span> </span><kbd class="svelte-ymr6bo"> </kbd></div>`),s3=H(`<section class="svelte-ymr6bo"><h3 class="svelte-ymr6bo"> </h3> <!></section>`),c3=H(`<div class="backdrop svelte-ymr6bo" role="presentation"><div class="box svelte-ymr6bo" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" tabindex="-1" data-testid="help"><header class="svelte-ymr6bo"><h2 class="svelte-ymr6bo">Keyboard shortcuts</h2> <button class="btn" aria-label="Close">✕</button></header> <div class="cols svelte-ymr6bo"><!> <section class="svelte-ymr6bo"><h3 class="svelte-ymr6bo">In the editor</h3> <!></section></div></div></div>`);function l3(e,t){ln(t,!1);let n=[`File`,`Edit`,`Run`,`View`,`Demos`].map(e=>({name:e,items:gy.filter(t=>t.group===e&&t.keys.length)})),r=[[`Tab / Shift+Tab`,`Indent / outdent selection`],[`Alt+↑ / Alt+↓`,`Move line up / down`],[`Enter`,`New line keeping indentation`],[`( [ { " ' \``,`Auto-close pairs; wraps a selection`],[`Esc`,`Close find bar, menus and dialogs`]];function i(){a3(a3().help=!1)}function a(e){e.focus()}t_();var o=tm(),s=lo(o),c=e=>{var t=c3(),o=N(t),s=N(o),c=F(N(s),2);E(s);var l=F(s,2),u=N(l);sh(u,1,()=>n,_m,(e,t)=>{var n=s3(),r=N(n),i=P(r,!0);sh(F(r,2),1,()=>B(t).items,_m,(e,t)=>{var n=o3(),r=N(n),i=P(r,!0),a=P(F(r),!0);E(n),I((e,t)=>{W(i,e),W(a,t)},[()=>B(t).label.replace(/^Open demo: /,``),()=>B(t).keys.map(e2).join(` / `)]),U(e,n)}),E(n),I(()=>W(i,B(t).name)),U(e,n)});var d=F(u,2);sh(F(N(d),2),1,()=>r,_m,(e,t)=>{let n=_n(()=>g(B(t),2)),r=()=>B(n)[0],i=()=>B(n)[1];var a=o3(),o=N(a),s=P(o,!0),c=P(F(o),!0);E(a),I(()=>{W(s,i()),W(c,r())}),U(e,a)}),E(d),E(l),E(o),mh(o,()=>a),E(t),V(`mousedown`,t,e=>e.target===e.currentTarget&&i()),V(`keydown`,o,e=>e.key===`Escape`&&i()),V(`click`,c,i),U(e,t)};cm(s,e=>{a3().help&&e(c)}),U(e,o),un()}cp([`mousedown`,`keydown`,`click`]);var u3=H(`<div class="notice svelte-1n46o8q" role="status" data-testid="notice"><span class="ico svelte-1n46o8q">▲</span> <span class="svelte-1n46o8q"><b> </b> </span> <button aria-label="Dismiss notice" class="svelte-1n46o8q">✕</button></div>`),d3=H(`<div role="presentation"><button class="name svelte-1n46o8q" role="tab" data-testid="tab" title="Double-click to rename"><span></span> </button> <button class="x svelte-1n46o8q">×</button></div>`),f3=H(`<div class="dropveil svelte-1n46o8q">Drop to open a project or import files</div>`),p3=H(`<div><span class="svelte-1n46o8q"> </span> <button aria-label="Dismiss" class="svelte-1n46o8q">✕</button></div>`),m3=H(`<div><header class="top svelte-1n46o8q"><button class="brand svelte-1n46o8q" title="Show start screen" aria-label="Penguin Code start screen"><!> <span>Penguin Code</span></button> <!> <span class="spacer svelte-1n46o8q"></span> <button class="projname svelte-1n46o8q" title="Rename project" data-testid="project-name"> </button> <span class="spacer svelte-1n46o8q"></span> <div class="tools svelte-1n46o8q"><button class="icon svelte-1n46o8q" aria-label="Undo" data-testid="undo-btn">↶</button> <button class="icon svelte-1n46o8q" aria-label="Redo" data-testid="redo-btn">↷</button> <button class="icon svelte-1n46o8q" aria-label="Command palette" data-testid="palette-btn">⌘</button> <button class="icon svelte-1n46o8q" title="Toggle theme (Alt+T)" aria-label="Toggle theme" data-testid="theme-btn"> </button> <button class="icon svelte-1n46o8q" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" data-testid="help-btn">?</button></div> <a class="suite svelte-1n46o8q" href="../../" data-testid="suite-link">← Penguin Suite</a></header> <!> <div class="tabs svelte-1n46o8q" role="tablist" aria-label="Project files"><!> <button class="add svelte-1n46o8q" title="New file (Alt+N)" aria-label="New file" data-testid="add-file">+</button></div> <div><div class="pane editorpane svelte-1n46o8q"><!></div>  <div role="separator" tabindex="0" aria-label="Resize editor and preview"></div> <div class="pane previewpane svelte-1n46o8q"><!></div></div> <footer class="status svelte-1n46o8q"><button data-testid="storage-chip"> </button> <span data-testid="save-status"> </span> <span class="spacer svelte-1n46o8q"></span> <span data-testid="cursor-pos" class="svelte-1n46o8q"> </span> <span class="svelte-1n46o8q"> </span> <span class="svelte-1n46o8q">Spaces: 2</span> <span class="svelte-1n46o8q"> </span></footer> <!> <!> <!> <!> <!> <div class="toasts svelte-1n46o8q" aria-live="polite"></div></div>`);cp([`click`,`dblclick`,`pointerdown`,`keydown`]),function(e,t){return im(e,t)}(function(e,t){ln(t,!0);let n=iv();!r1()&&typeof window<`u`&&window.innerWidth<820&&(J.consoleOpen=!1);let r=a1();Y.start=!r,q.dirty=!1,Y.notice=n.direct?``:n.detail;let i=j(1200),a=j(!1),o=j(!1),s=j(void 0),c=j(void 0),l=gn(()=>J.layout===`stack`||B(i)<820),u=gn(()=>f0(K.active));rc(()=>{document.documentElement.dataset.theme=J.theme}),rc(()=>{document.title=(q.dirty?`• `:``)+K.name+` — Penguin Code`}),rc(()=>{ay.clearLogs=()=>B(c)?.clearLogs()});function d(){B(a)&&(M(a,!1),i1())}let f=gn(()=>q.dirty?`Unsaved changes`:q.lastSaved?`Saved ${q.lastSaved}`:q.fileLabel?`Opened ${q.fileLabel}`:`No unsaved changes`);o_(()=>{window.__penguin={project:K,meta:q,ui:Y,settings:J,hist:l_,directAccess:rv}});var p=m3();sp(`pointermove`,no,function(e){if(!B(a)||!B(s))return;let t=B(s).getBoundingClientRect(),n=B(l)?(e.clientY-t.top)/t.height*100:(e.clientX-t.left)/t.width*100;J.splitPct=Math.round(Math.min(80,Math.max(20,n))*10)/10}),sp(`pointerup`,no,d),sp(`pointercancel`,no,d),sp(`keydown`,no,function(e){if(e.key===`Escape`&&Y.menu){Y.menu=null;return}if(Y.dialog||Y.palette||Y.help)return;let t=n2(e);if(!t)return;let n=e.target;n&&(n.tagName===`INPUT`||n.tagName===`TEXTAREA`||n.tagName===`SELECT`)&&n!==X.el&&[`edit.undo`,`edit.redo`,`edit.comment`,`edit.duplicate`,`edit.goto`].includes(t.id)||Y.start&&t.group===`Edit`||(e.preventDefault(),(!t.enabled||t.enabled())&&t.run())}),sp(`beforeunload`,no,function(e){q.dirty&&(n1(),Y.storageOk||(e.preventDefault(),e.returnValue=``))}),sp(`dragover`,no,function(e){e.dataTransfer&&Array.from(e.dataTransfer.types||[]).includes(`Files`)&&(e.preventDefault(),M(o,!0))}),sp(`drop`,no,function(e){M(o,!1),e.dataTransfer?.files?.length&&(e.preventDefault(),hv(Array.from(e.dataTransfer.files),`auto`))}),sp(`dragleave`,no,e=>!e.relatedTarget&&M(o,!1));var m=N(p),h=N(m);g4(N(h),{size:26}),lt(2),E(h);var g=F(h,2);c2(g,{});var _=F(g,4),v=P(_),y=F(_,4),b=N(y),x=F(b,2),S=F(x,2),C=F(S,2),ee=P(C,!0),te=F(C,2);E(y),lt(2),E(m);var ne=F(m,2),re=e=>{var t=u3(),r=F(N(t),2),i=N(r),a=P(i),o=F(i);E(r);var s=F(r,2);E(t),I(()=>{W(a,`${n.label??``}.`),W(o,` ${Y.notice??``}`)}),V(`click`,s,()=>Y.notice=``),U(e,t)};cm(ne,e=>{Y.notice&&e(re)});var ie=F(ne,2),ae=N(ie);sh(ae,17,()=>K.files,e=>e.name,(e,t)=>{var n=d3(),r=N(n),i=N(r),a=F(i,1,!0);E(r);var o=F(r,2);E(n),I(e=>{hh(n,1,lm([`tab`,B(t).name===K.active&&`active`]),`svelte-1n46o8q`),G(r,`aria-selected`,B(t).name===K.active),hh(i,1,`dot ${e??``}`,`svelte-1n46o8q`),W(a,B(t).name),G(o,`aria-label`,`Delete ${B(t).name??``}`),G(o,`title`,`Delete ${B(t).name??``}`)},[()=>f0(B(t).name)]),V(`click`,r,()=>i0(B(t).name)),V(`dblclick`,r,()=>cy(B(t).name)),V(`click`,o,()=>ly(B(t).name)),U(e,n)});var oe=F(ae,2);E(ie);var se=F(ie,2),ce=N(se);h2(N(ce),{}),E(ce);var le=F(ce,2),ue=F(le,2);e_(a4(N(ue),{get dragging(){return B(a)}}),e=>M(c,e,!0),()=>B(c)),E(ue),E(se),e_(se,e=>M(s,e),()=>B(s));var de=F(se,2),fe=N(de),pe=P(fe),me=F(fe,2),he=P(me),ge=F(me,4),_e=P(ge),et=F(ge,2),tt=P(et,!0),nt=P(F(et,4));E(de);var rt=F(de,2);i3(rt,{get hasDraft(){return r}});var w=F(rt,2);m4(w,{});var it=F(w,2);l3(it,{});var at=F(it,2);u4(at,{});var ot=F(at,2),T=e=>{U(e,f3())};cm(ot,e=>{B(o)&&e(T)});var st=F(ot,2);sh(st,21,()=>Y.toasts,e=>e.id,(e,t)=>{var n=p3(),r=N(n),i=P(r,!0),a=F(r,2);E(n),I(()=>{hh(n,1,`toast ${B(t).kind??``}`,`svelte-1n46o8q`),G(n,`role`,B(t).kind===`error`?`alert`:`status`),W(i,B(t).msg)}),V(`click`,a,()=>p_(B(t).id)),U(e,n)}),E(st),E(p),I((e,t)=>{hh(p,1,lm([`app`,B(o)&&`fileDrag`]),`svelte-1n46o8q`),W(v,`${K.name??``}${q.dirty?` •`:``}`),b.disabled=!l_.canUndo,G(b,`title`,`Undo (${oy??``}+Z)`),x.disabled=!l_.canRedo,G(x,`title`,`Redo (${oy??``}+Y)`),G(S,`title`,`Command palette (${oy??``}+Shift+P)`),W(ee,J.theme===`dark`?`☀`:`☾`),hh(se,1,lm([`work`,B(l)&&`stacked`]),`svelte-1n46o8q`),_h(se,`--split:${J.splitPct??``}%`),hh(le,1,lm([`splitter`,B(a)&&`dragging`]),`svelte-1n46o8q`),G(le,`aria-orientation`,B(l)?`horizontal`:`vertical`),G(le,`aria-valuenow`,e),hh(fe,1,lm([`chip`,!n.direct&&`warn`]),`svelte-1n46o8q`),G(fe,`title`,n.detail),W(pe,`${n.direct?`●`:`▲`} ${n.label??``}`),hh(me,1,lm([`save`,q.dirty&&`dirty`]),`svelte-1n46o8q`),W(he,`${B(f)??``}${q.fileLabel&&!q.dirty&&q.lastSaved?` · `+q.fileLabel:``}`),W(_e,`Ln ${q.cursor.line??``}, Col ${q.cursor.col??``}${q.cursor.sel?` (${q.cursor.sel} selected)`:``}`),W(tt,t),W(nt,`${J.fontSize??``}px`)},[()=>Math.round(J.splitPct),()=>B(u).toUpperCase()]),function(e,t){ll(window,[`resize`],()=>ul(()=>t(window[e])))}(`innerWidth`,e=>M(i,e,!0)),V(`click`,h,()=>Y.start=!0),V(`click`,_,async function(){let e=await m_({title:`Project name`,label:`Name`,input:!0,value:K.name,confirmText:`Rename`,validate:e=>e.trim()?null:`Please enter a name.`});e!=null&&e.trim()!==K.name&&(h1(`projname`),K.name=e.trim(),g1())}),V(`click`,b,()=>_y(`edit.undo`).run()),V(`click`,x,()=>_y(`edit.redo`).run()),V(`click`,S,()=>_y(`view.palette`).run()),V(`click`,C,()=>_y(`view.theme`).run()),V(`click`,te,()=>Y.help=!0),V(`click`,oe,function(...e){sy?.apply(this,e)}),V(`pointerdown`,le,function(e){e.preventDefault(),M(a,!0),e.currentTarget.setPointerCapture(e.pointerId)}),V(`keydown`,le,function(e){let t=e.shiftKey?10:3,n=B(l)?`ArrowDown`:`ArrowRight`,r=B(l)?`ArrowUp`:`ArrowLeft`;(e.key===n||e.key===r)&&(e.preventDefault(),J.splitPct=Math.min(80,Math.max(20,J.splitPct+(e.key===n?t:-t))),i1())}),V(`click`,fe,function(){Z(n.detail,n.direct?`info`:`warn`,9e3)}),U(e,p),un()},{target:document.getElementById(`app`)});