import{n as e}from"./rolldown-runtime-Dl_DZoUm.js";import{t}from"./lua-BrtDqjsL.js";import{A as n,B as r,C as i,D as a,E as o,F as s,G as c,H as l,I as u,J as d,K as f,L as p,M as m,N as h,O as g,P as _,Q as v,R as y,S as b,T as x,U as S,V as C,W as w,X as T,Y as E,Z as D,_ as O,a as ee,b as te,c as ne,d as re,f as k,g as ie,h as ae,i as oe,j as se,k as ce,l as le,m as ue,n as de,o as fe,p as pe,q as me,r as he,s as ge,t as _e,u as ve,v as ye,w as be,x as xe,y as Se,z as Ce}from"./editor-CI0Zydze.js";(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n)}})();var we=Object.freeze({left:0,top:0,width:16,height:16}),Te=Object.freeze({rotate:0,vFlip:!1,hFlip:!1}),Ee=Object.freeze({...we,...Te}),et=Object.freeze({...Ee,body:``,hidden:!1}),tt=Object.freeze({width:null,height:null}),nt=Object.freeze({...tt,...Te});function rt(e,t=0){let n=e.replace(/^-?[0-9.]*/,``);function r(e){for(;e<0;)e+=4;return e%4}if(n===``){let t=parseInt(e);return isNaN(t)?0:r(t)}if(n!==e){let t=0;switch(n){case`%`:t=25;break;case`deg`:t=90}if(t){let i=parseFloat(e.slice(0,e.length-n.length));return isNaN(i)?0:(i/=t)%1==0?r(i):0}}return t}var it=/[\s,]+/;function at(e,t){t.split(it).forEach(t=>{switch(t.trim()){case`horizontal`:e.hFlip=!0;break;case`vertical`:e.vFlip=!0}})}var ot={...nt,preserveAspectRatio:``};function st(e){let t={...ot},n=(t,n)=>e.getAttribute(t)||n;return t.width=n(`width`,null),t.height=n(`height`,null),t.rotate=rt(n(`rotate`,``)),at(t,n(`flip`,``)),t.preserveAspectRatio=n(`preserveAspectRatio`,n(`preserveaspectratio`,``)),t}function ct(e,t){for(let n in ot)if(e[n]!==t[n])return!0;return!1}var lt=/^[a-z0-9]+(-[a-z0-9]+)*$/,ut=(e,t,n,r=``)=>{let i=e.split(`:`);if(e.slice(0,1)===`@`){if(i.length<2||i.length>3)return null;r=i.shift().slice(1)}if(i.length>3||!i.length)return null;if(i.length>1){let e=i.pop(),n=i.pop(),a={provider:i.length>0?i[0]:r,prefix:n,name:e};return t&&!dt(a)?null:a}let a=i[0],o=a.split(`-`);if(o.length>1){let e={provider:r,prefix:o.shift(),name:o.join(`-`)};return t&&!dt(e)?null:e}if(n&&r===``){let e={provider:r,prefix:``,name:a};return t&&!dt(e,n)?null:e}return null},dt=(e,t)=>e?!!((t&&e.prefix===``||e.prefix)&&e.name):!1;function ft(e,t){let n=e.icons,r=e.aliases||Object.create(null),i=Object.create(null);function a(e){if(n[e])return i[e]=[];if(!(e in i)){i[e]=null;let t=r[e]&&r[e].parent,n=t&&a(t);n&&(i[e]=[t].concat(n))}return i[e]}return Object.keys(n).concat(Object.keys(r)).forEach(a),i}function pt(e,t){let n={};!e.hFlip!=!t.hFlip&&(n.hFlip=!0),!e.vFlip!=!t.vFlip&&(n.vFlip=!0);let r=((e.rotate||0)+(t.rotate||0))%4;return r&&(n.rotate=r),n}function mt(e,t){let n=pt(e,t);for(let r in et)r in Te?r in e&&!(r in n)&&(n[r]=Te[r]):r in t?n[r]=t[r]:r in e&&(n[r]=e[r]);return n}function ht(e,t,n){let r=e.icons,i=e.aliases||Object.create(null),a={};function o(e){a=mt(r[e]||i[e],a)}return o(t),n.forEach(o),mt(e,a)}function gt(e,t){let n=[];if(typeof e!=`object`||typeof e.icons!=`object`)return n;e.not_found instanceof Array&&e.not_found.forEach(e=>{t(e,null),n.push(e)});let r=ft(e);for(let i in r){let a=r[i];a&&(t(i,ht(e,i,a)),n.push(i))}return n}var _t={provider:``,aliases:{},not_found:{},...we};function vt(e,t){for(let n in t)if(n in e&&typeof e[n]!=typeof t[n])return!1;return!0}function yt(e){if(typeof e!=`object`||!e)return null;let t=e;if(typeof t.prefix!=`string`||!e.icons||typeof e.icons!=`object`||!vt(e,_t))return null;let n=t.icons;for(let e in n){let t=n[e];if(!e||typeof t.body!=`string`||!vt(t,et))return null}let r=t.aliases||Object.create(null);for(let e in r){let t=r[e],i=t.parent;if(!e||typeof i!=`string`||!n[i]&&!r[i]||!vt(t,et))return null}return t}var bt=Object.create(null);function xt(e,t){let n=bt[e]||(bt[e]=Object.create(null));return n[t]||(n[t]=function(e,t){return{provider:e,prefix:t,icons:Object.create(null),missing:new Set}}(e,t))}function St(e,t){return yt(t)?gt(t,(t,n)=>{n?e.icons[t]=n:e.missing.add(t)}):[]}function Ct(e,t,n){try{if(typeof n.body==`string`)return e.icons[t]={...n},!0}catch{}return!1}function wt(e,t){let n=[];return(typeof e==`string`?[e]:Object.keys(bt)).forEach(e=>{(typeof e==`string`&&typeof t==`string`?[t]:Object.keys(bt[e]||{})).forEach(t=>{let r=xt(e,t);n=n.concat(Object.keys(r.icons).map(n=>(e===``?``:`@`+e+`:`)+t+`:`+n))})}),n}var Tt=!1;function Et(e){return typeof e==`boolean`&&(Tt=e),Tt}function en(e){let t=typeof e==`string`?ut(e,!0,Tt):e;if(t){let e=xt(t.provider,t.prefix),n=t.name;return e.icons[n]||(e.missing.has(n)?null:void 0)}}function tn(e,t){let n=ut(e,!0,Tt);if(!n)return!1;let r=xt(n.provider,n.prefix);return t?Ct(r,n.name,t):(r.missing.add(n.name),!0)}function nn(e,t){if(typeof e!=`object`)return!1;if(typeof t!=`string`&&(t=e.provider||``),Tt&&!t&&!e.prefix){let t=!1;return yt(e)&&(e.prefix=``,gt(e,(e,n)=>{tn(e,n)&&(t=!0)})),t}let n=e.prefix;return dt({prefix:n,name:`a`})?!!St(xt(t,n),e):!1}function rn(e){return!!en(e)}function an(e){let t=en(e);return t&&{...Ee,...t}}function on(e,t){e.forEach(e=>{let n=e.loaderCallbacks;n&&(e.loaderCallbacks=n.filter(e=>e.id!==t))})}function sn(e){e.pendingCallbacksFlag||(e.pendingCallbacksFlag=!0,setTimeout(()=>{e.pendingCallbacksFlag=!1;let t=e.loaderCallbacks?e.loaderCallbacks.slice(0):[];if(!t.length)return;let n=!1,r=e.provider,i=e.prefix;t.forEach(t=>{let a=t.icons,o=a.pending.length;a.pending=a.pending.filter(t=>{if(t.prefix!==i)return!0;let o=t.name;if(e.icons[o])a.loaded.push({provider:r,prefix:i,name:o});else if(e.missing.has(o))a.missing.push({provider:r,prefix:i,name:o});else return n=!0,!0;return!1}),a.pending.length!==o&&(n||on([e],t.id),t.callback(a.loaded.slice(0),a.missing.slice(0),a.pending.slice(0),t.abort))})}))}var cn=0;function ln(e,t,n){let r=cn++,i=on.bind(null,n,r);if(!t.pending.length)return i;let a={id:r,icons:t,callback:e,abort:i};return n.forEach(e=>{(e.loaderCallbacks||=[]).push(a)}),i}function un(e){let t={loaded:[],missing:[],pending:[]},n=Object.create(null);e.sort((e,t)=>e.provider===t.provider?e.prefix===t.prefix?e.name.localeCompare(t.name):e.prefix.localeCompare(t.prefix):e.provider.localeCompare(t.provider));let r={provider:``,prefix:``,name:``};return e.forEach(e=>{if(r.name===e.name&&r.prefix===e.prefix&&r.provider===e.provider)return;r=e;let i=e.provider,a=e.prefix,o=e.name,s=n[i]||(n[i]=Object.create(null)),c=s[a]||(s[a]=xt(i,a)),l;l=o in c.icons?t.loaded:a===``||c.missing.has(o)?t.missing:t.pending;let u={provider:i,prefix:a,name:o};l.push(u)}),t}var dn=Object.create(null);function fn(e,t){dn[e]=t}function pn(e){return dn[e]||dn[``]}function mn(e,t=!0,n=!1){let r=[];return e.forEach(e=>{let i=typeof e==`string`?ut(e,t,n):e;i&&r.push(i)}),r}function hn(e){let t;if(typeof e.resources==`string`)t=[e.resources];else if(!((t=e.resources)instanceof Array)||!t.length)return null;return{resources:t,path:e.path||`/`,maxURL:e.maxURL||500,rotate:e.rotate||2e3,timeout:e.timeout||1e4,random:e.random===!0,index:e.index||0,dataAfterTimeout:e.dataAfterTimeout!==!1}}var gn=Object.create(null);gn[``]=hn({resources:[`https://api.iconify.design`,`https://api2.iconify.design`]});function _n(e,t){let n=hn(t);return n!==null&&(gn[e]=n,!0)}function vn(e){return gn[e]}function yn(){return Object.keys(gn)}var bn={resources:[],index:0,timeout:2e3,rotate:750,random:!1,dataAfterTimeout:!1};function xn(e,t,n,r){let i=e.resources.length,a=e.random?Math.floor(Math.random()*i):e.index,o;if(e.random){let t=e.resources.slice(0);for(o=[];t.length>1;){let e=Math.floor(Math.random()*t.length);o.push(t[e]),t=t.slice(0,e).concat(t.slice(e+1))}o=o.concat(t)}else o=e.resources.slice(a).concat(e.resources.slice(0,a));let s=Date.now(),c=`pending`,l=0,u,d=null,f=[],p=[];typeof r==`function`&&p.push(r);function m(){d&&=(clearTimeout(d),null)}function h(){c===`pending`&&(c=`aborted`),m(),f.forEach(e=>{e.status===`pending`&&(e.status=`aborted`)}),f=[]}function g(e,t){t&&(p=[]),typeof e==`function`&&p.push(e)}function _(){c=`failed`,p.forEach(e=>{e(void 0,u)})}function v(){f.forEach(e=>{e.status===`pending`&&(e.status=`aborted`)}),f=[]}function y(t,n,r){let i=n!==`success`;switch(f=f.filter(e=>e!==t),c){case`pending`:break;case`failed`:if(i||!e.dataAfterTimeout)return;break;default:return}if(n===`abort`)u=r,_();else if(i)u=r,f.length||(o.length?b():_());else{if(m(),v(),!e.random){let n=e.resources.indexOf(t.resource);n!==-1&&n!==e.index&&(e.index=n)}c=`completed`,p.forEach(e=>{e(r)})}}function b(){if(c!==`pending`)return;m();let r=o.shift();if(r===void 0){if(f.length){d=setTimeout(()=>{m(),c===`pending`&&(v(),_())},e.timeout);return}_();return}let i={status:`pending`,resource:r,callback:(e,t)=>{y(i,e,t)}};f.push(i),l++,d=setTimeout(b,e.rotate),n(r,t,i.callback)}return setTimeout(b),function(){return{startTime:s,payload:t,status:c,queriesSent:l,queriesPending:f.length,subscribe:g,abort:h}}}function Sn(e){let t={...bn,...e},n=[];function r(){n=n.filter(e=>e().status===`pending`)}return{query:function(e,i,a){let o=xn(t,e,i,(e,t)=>{r(),a&&a(e,t)});return n.push(o),o},find:function(e){return n.find(t=>e(t))||null},setIndex:e=>{t.index=e},getIndex:()=>t.index,cleanup:r}}function Cn(){}var wn=Object.create(null);function Tn(e){if(!wn[e]){let t=vn(e);if(!t)return;wn[e]={config:t,redundancy:Sn(t)}}return wn[e]}function En(e,t,n){let r,i;if(typeof e==`string`){let t=pn(e);if(!t)return n(void 0,424),Cn;i=t.send;let a=Tn(e);a&&(r=a.redundancy)}else{let t=hn(e);if(t){r=Sn(t);let n=pn(e.resources?e.resources[0]:``);n&&(i=n.send)}}return!r||!i?(n(void 0,424),Cn):r.query(t,i,n)().abort}function er(){}function tr(e,t,n){function r(){let n=e.pendingIcons;t.forEach(t=>{n&&n.delete(t),e.icons[t]||e.missing.add(t)})}if(n&&typeof n==`object`)try{if(!St(e,n).length){r();return}}catch(e){console.error(e)}r(),function(e){e.iconsLoaderFlag||(e.iconsLoaderFlag=!0,setTimeout(()=>{e.iconsLoaderFlag=!1,sn(e)}))}(e)}function nr(e,t){e instanceof Promise?e.then(e=>{t(e)}).catch(()=>{t(null)}):t(e)}function rr(e,t){e.iconsToLoad=e.iconsToLoad?e.iconsToLoad.concat(t).sort():t,e.iconsQueueFlag||(e.iconsQueueFlag=!0,setTimeout(()=>{e.iconsQueueFlag=!1;let{provider:t,prefix:n}=e,r=e.iconsToLoad;if(delete e.iconsToLoad,!r||!r.length)return;let i=e.loadIcon;if(e.loadIcons&&(r.length>1||!i)){nr(e.loadIcons(r,n,t),t=>{tr(e,r,t)});return}if(i){r.forEach(r=>{nr(i(r,n,t),t=>{tr(e,[r],t?{prefix:n,icons:{[r]:t}}:null)})});return}let{valid:a,invalid:o}=function(e){let t=[],n=[];return e.forEach(e=>{(e.match(lt)?t:n).push(e)}),{valid:t,invalid:n}}(r);if(o.length&&tr(e,o,null),!a.length)return;let s=n.match(lt)?pn(t):null;s?s.prepare(t,n,a).forEach(n=>{En(t,n,t=>{tr(e,n.icons,t)})}):tr(e,a,null)}))}var ir=(e,t)=>{let n=un(mn(e,!0,Et()));if(!n.pending.length){let e=!0;return t&&setTimeout(()=>{e&&t(n.loaded,n.missing,n.pending,er)}),()=>{e=!1}}let r=Object.create(null),i=[],a,o;return n.pending.forEach(e=>{let{provider:t,prefix:n}=e;if(n===o&&t===a)return;a=t,o=n,i.push(xt(t,n));let s=r[t]||(r[t]=Object.create(null));s[n]||(s[n]=[])}),n.pending.forEach(e=>{let{provider:t,prefix:n,name:i}=e,a=xt(t,n),o=a.pendingIcons||=new Set;o.has(i)||(o.add(i),r[t][n].push(i))}),i.forEach(e=>{let t=r[e.provider][e.prefix];t.length&&rr(e,t)}),t?ln(t,n,i):er},ar=e=>new Promise((t,n)=>{let r=typeof e==`string`?ut(e,!0):e;r?ir([r||e],i=>{if(i.length&&r){let e=en(r);if(e){t({...Ee,...e});return}}n(e)}):n(e)});function or(e){try{let t=typeof e==`string`?JSON.parse(e):e;if(typeof t.body==`string`)return{...t}}catch{}}function sr(e,t){if(typeof e==`object`)return{data:or(e),value:e};if(typeof e!=`string`)return{value:e};if(e.includes(`{`)){let t=or(e);if(t)return{data:t,value:e}}let n=ut(e,!0,!0);if(!n)return{value:e};let r=en(n);return r!==void 0||!n.prefix?{value:e,name:n,data:r}:{value:e,name:n,loading:ir([n],()=>t(e,n,en(n)))}}var cr=!1;try{cr=navigator.vendor.indexOf(`Apple`)===0}catch{}function lr(e,t){switch(t){case`svg`:case`bg`:case`mask`:return t}return t!==`style`&&(cr||e.indexOf(`<a`)===-1)?`svg`:e.indexOf(`currentColor`)===-1?`bg`:`mask`}var ur=/(-?[0-9.]*[0-9]+[0-9.]*)/g,dr=/^-?[0-9.]*[0-9]+[0-9.]*$/g;function fr(e,t,n){if(t===1)return e;if(n||=100,typeof e==`number`)return Math.ceil(e*t*n)/n;if(typeof e!=`string`)return e;let r=e.split(ur);if(r===null||!r.length)return e;let i=[],a=r.shift(),o=dr.test(a);for(;;){if(o){let e=parseFloat(a);isNaN(e)?i.push(a):i.push(Math.ceil(e*t*n)/n)}else i.push(a);if((a=r.shift())===void 0)return i.join(``);o=!o}}function pr(e,t=`defs`){let n=``,r=e.indexOf(`<`+t);for(;r>=0;){let i=e.indexOf(`>`,r),a=e.indexOf(`</`+t);if(i===-1||a===-1)break;let o=e.indexOf(`>`,a);if(o===-1)break;n+=e.slice(i+1,a).trim(),e=e.slice(0,r).trim()+e.slice(o+1)}return{defs:n,content:e}}var mr=e=>e===`unset`||e===`undefined`||e===`none`;function hr(e,t){let n={...Ee,...e},r={...nt,...t},i={left:n.left,top:n.top,width:n.width,height:n.height},a=n.body;[n,r].forEach(e=>{let t=[],n=e.hFlip,r=e.vFlip,o=e.rotate,s;switch(n?r?o+=2:(t.push(`translate(`+(i.width+i.left).toString()+` `+(0-i.top).toString()+`)`),t.push(`scale(-1 1)`),i.top=i.left=0):r&&(t.push(`translate(`+(0-i.left).toString()+` `+(i.height+i.top).toString()+`)`),t.push(`scale(1 -1)`),i.top=i.left=0),o<0&&(o-=Math.floor(o/4)*4),o%=4){case 1:s=i.height/2+i.top,t.unshift(`rotate(90 `+s.toString()+` `+s.toString()+`)`);break;case 2:t.unshift(`rotate(180 `+(i.width/2+i.left).toString()+` `+(i.height/2+i.top).toString()+`)`);break;case 3:s=i.width/2+i.left,t.unshift(`rotate(-90 `+s.toString()+` `+s.toString()+`)`)}o%2==1&&(i.left!==i.top&&(s=i.left,i.left=i.top,i.top=s),i.width!==i.height&&(s=i.width,i.width=i.height,i.height=s)),t.length&&(a=function(e,t,n){let r=pr(e);return function(e,t){return e?`<defs>`+e+`</defs>`+t:t}(r.defs,t+r.content+n)}(a,`<g transform="`+t.join(` `)+`">`,`</g>`))});let o=r.width,s=r.height,c=i.width,l=i.height,u,d;o===null?(d=s===null?`1em`:s===`auto`?l:s,u=fr(d,c/l)):(u=o===`auto`?c:o,d=s===null?fr(u,l/c):s===`auto`?l:s);let f={},p=(e,t)=>{mr(t)||(f[e]=t.toString())};p(`width`,u),p(`height`,d);let m=[i.left,i.top,c,l];return f.viewBox=m.join(` `),{attributes:f,viewBox:m,body:a}}function gr(e,t){let n=e.indexOf(`xlink:`)===-1?``:` xmlns:xlink="http://www.w3.org/1999/xlink"`;for(let e in t)n+=` `+e+`="`+t[e]+`"`;return`<svg xmlns="http://www.w3.org/2000/svg"`+n+`>`+e+`</svg>`}function _r(e){return e.replace(/"/g,`'`).replace(/%/g,`%25`).replace(/#/g,`%23`).replace(/</g,`%3C`).replace(/>/g,`%3E`).replace(/\s+/g,` `).replace(/:/g,`%3A`).replace(/\//g,`%2F`)}function vr(e){return`url("`+function(e){return`data:image/svg+xml,`+_r(e)}(e)+`")`}var yr=(()=>{let e;try{if(typeof(e=fetch)==`function`)return e}catch{}})();function br(e){yr=e}function xr(){return yr}function Sr(e,t){let n=vn(e),r;if(!n)return 0;if(!n.maxURL)r=0;else{let e=0;n.resources.forEach(t=>{e=Math.max(e,t.length)});let i=t+`.json?icons=`;r=n.maxURL-e-n.path.length-i.length}return r}function Cr(e){if(typeof e==`string`){let t=vn(e);if(t)return t.path}return`/`}var wr={prepare:(e,t,n)=>{let r=[],i=Sr(e,t),a=`icons`,o={type:a,provider:e,prefix:t,icons:[]},s=0;return n.forEach((n,c)=>{(s+=n.length+1)>=i&&c>0&&(r.push(o),o={type:a,provider:e,prefix:t,icons:[]},s=n.length),o.icons.push(n)}),r.push(o),r},send:(e,t,n)=>{if(!yr){n(`abort`,424);return}let r=Cr(t.provider);switch(t.type){case`icons`:{let e=t.prefix,n=t.icons.join(`,`),i=new URLSearchParams({icons:n});r+=e+`.json?`+i.toString();break}case`custom`:{let e=t.uri;r+=e.slice(0,1)===`/`?e.slice(1):e;break}default:n(`abort`,400);return}let i=503;yr(e+r).then(e=>{let t=e.status;if(t!==200)setTimeout(()=>{n(t===404?`abort`:`next`,t)});else return i=501,e.json()}).then(e=>{setTimeout(typeof e!=`object`||!e?()=>{e===404?n(`abort`,e):n(`next`,i)}:()=>{n(`success`,e)})}).catch(()=>{n(`next`,i)})}};function Tr(e,t,n){xt(n||``,t).loadIcons=e}function Er(e,t,n){xt(n||``,t).loadIcon=e}var ei=`data-style`,ti=``,ni={};function ri(e){return`:host{display:inline-block;vertical-align:`+(e?`-0.125em`:`0`)+`}span,svg{display:block;margin:auto}`+ti}function ii(e){ti=e,ni.inline?.replaceSync(ri(!0)),ni.block?.replaceSync(ri(!1))}function ai(e,t){if(function(e){return`adoptedStyleSheets`in e&&typeof CSSStyleSheet==`function`&&typeof CSSStyleSheet.prototype.replaceSync==`function`}(e)){let n=function(e){let t=e?`inline`:`block`,n=ni[t];return n||(n=ni[t]=new CSSStyleSheet).replaceSync(ri(e)),n}(t),r=e.adoptedStyleSheets;if(r.includes(n))return;e.adoptedStyleSheets=r.filter(e=>e!==ni.inline&&e!==ni.block).concat(n);return}let n=Array.from(e.childNodes).find(e=>e.hasAttribute&&e.hasAttribute(ei));n||((n=document.createElement(`style`)).setAttribute(ei,ei),e.appendChild(n)),n.textContent=ri(t)}function oi(){fn(``,wr),Et(!0);let e;try{e=window}catch{}if(e){if(e.IconifyPreload!==void 0){let t=e.IconifyPreload,n=`Invalid IconifyPreload syntax.`;typeof t==`object`&&t&&(t instanceof Array?t:[t]).forEach(e=>{try{(typeof e!=`object`||!e||e instanceof Array||typeof e.icons!=`object`||typeof e.prefix!=`string`||!nn(e))&&console.error(n)}catch{console.error(n)}})}if(e.IconifyProviders!==void 0){let t=e.IconifyProviders;if(typeof t==`object`&&t)for(let e in t){let n=`IconifyProviders[`+e+`] is invalid.`;try{let r=t[e];if(typeof r!=`object`||!r||r.resources===void 0)continue;_n(e,r)||console.error(n)}catch{console.error(n)}}}}return{iconLoaded:rn,getIcon:an,listIcons:wt,addIcon:tn,addCollection:nn,calculateSize:fr,buildIcon:hr,iconToHTML:gr,svgToURL:vr,loadIcons:ir,loadIcon:ar,addAPIProvider:_n,setCustomIconLoader:Er,setCustomIconsLoader:Tr,appendCustomStyle:ii,_api:{getAPIConfig:vn,setAPIModule:fn,sendAPIQuery:En,setFetch:br,getFetch:xr,listAPIProviders:yn}}}var si={"background-color":`currentColor`},ci={"background-color":`transparent`},li={image:`var(--svg)`,repeat:`no-repeat`,size:`100% 100%`},ui={"-webkit-mask":si,mask:si,background:ci};for(let e in ui){let t=ui[e];for(let n in li)t[e+`-`+n]=li[n]}function di(e){return e?e+(e.match(/^[-0-9.]+$/)?`px`:``):`inherit`}function fi(e,t,n){let r=document.createElement(`span`),i=e.body;i.indexOf(`<a`)!==-1&&(i+=`<!-- `+Date.now()+` -->`);let a=e.attributes,o=vr(gr(i,{...a,width:t.width+``,height:t.height+``})),s=r.style,c={"--svg":o,width:di(a.width),height:di(a.height),...n?si:ci};for(let e in c)s.setProperty(e,c[e]);return r}var pi;function mi(e){return pi===void 0&&function(){try{pi=window.trustedTypes.createPolicy(`iconify`,{createHTML:e=>e})}catch{pi=null}}(),pi?pi.createHTML(e):e}function hi(e){return Array.from(e.childNodes).find(e=>{let t=e.tagName&&e.tagName.toUpperCase();return t===`SPAN`||t===`SVG`})}function gi(e,t){let n=t.icon.data,r=t.customisations,i=hr(n,r);r.preserveAspectRatio&&(i.attributes.preserveAspectRatio=r.preserveAspectRatio);let a=t.renderedMode,o;o=a===`svg`?function(e){let t=document.createElement(`span`),n=e.attributes,r=``;return n.width||(r=`width: inherit;`),n.height||(r+=`height: inherit;`),r&&(n.style=r),t.innerHTML=mi(gr(e.body,n)),t.firstChild}(i):fi(i,{...Ee,...n},a===`mask`);let s=hi(e);s?o.tagName===`SPAN`&&s.tagName===o.tagName?s.setAttribute(`style`,o.getAttribute(`style`)):e.replaceChild(o,s):e.appendChild(o)}function _i(e,t,n){return{rendered:!1,inline:t,icon:e,lastRender:n&&(n.rendered?n:n.lastRender)}}var{iconLoaded:vi,getIcon:yi,listIcons:bi,addIcon:xi,addCollection:Si,calculateSize:Ci,buildIcon:wi,iconToHTML:Ti,svgToURL:Ei,loadIcons:ea,loadIcon:ta,setCustomIconLoader:na,setCustomIconsLoader:ra,addAPIProvider:ia,_api:aa}=function(e=`iconify-icon`){let t,n;try{t=window.customElements,n=window.HTMLElement}catch{return}if(!t||!n)return;let r=t.get(e);if(r)return r;let i=[`icon`,`mode`,`inline`,`noobserver`,`width`,`height`,`rotate`,`flip`],a=class extends n{_shadowRoot;_initialised=!1;_state;_checkQueued=!1;_connected=!1;_observer=null;_visible=!0;constructor(){super();let e=this._shadowRoot=this.attachShadow({mode:`open`}),t=this.hasAttribute(`inline`);ai(e,t),this._state=_i({value:``},t),this._queueCheck()}connectedCallback(){this._connected=!0,this.startObserver()}disconnectedCallback(){this._connected=!1,this.stopObserver()}static get observedAttributes(){return i.slice(0)}attributeChangedCallback(e){switch(e){case`inline`:{let e=this.hasAttribute(`inline`),t=this._state;e!==t.inline&&(t.inline=e,ai(this._shadowRoot,e));break}case`noobserver`:this.hasAttribute(`noobserver`)?this.startObserver():this.stopObserver();break;default:this._queueCheck()}}get icon(){let e=this.getAttribute(`icon`);if(e&&e.slice(0,1)===`{`)try{return JSON.parse(e)}catch{}return e}set icon(e){typeof e==`object`&&(e=JSON.stringify(e)),this.setAttribute(`icon`,e)}get inline(){return this.hasAttribute(`inline`)}set inline(e){e?this.setAttribute(`inline`,`true`):this.removeAttribute(`inline`)}get observer(){return this.hasAttribute(`observer`)}set observer(e){e?this.setAttribute(`observer`,`true`):this.removeAttribute(`observer`)}restartAnimation(){let e=this._state;if(e.rendered){let t=this._shadowRoot;if(e.renderedMode===`svg`)try{t.lastChild.setCurrentTime(0);return}catch{}gi(t,e)}}get status(){let e=this._state;return e.rendered?`rendered`:e.icon.data===null?`failed`:`loading`}_queueCheck(){this._checkQueued||(this._checkQueued=!0,setTimeout(()=>{this._check()}))}_check(){if(!this._checkQueued)return;this._checkQueued=!1;let e=this._state,t=this.getAttribute(`icon`);if(t!==e.icon.value){this._iconChanged(t);return}if(!e.rendered||!this._visible)return;let n=this.getAttribute(`mode`),r=st(this);(e.attrMode!==n||ct(e.customisations,r)||!hi(this._shadowRoot))&&this._renderIcon(e.icon,r,n)}_iconChanged(e){let t=sr(e,(e,t,n)=>{let r=this._state;if(r.rendered||this.getAttribute(`icon`)!==e)return;let i={value:e,name:t,data:n};i.data?this._gotIconData(i):r.icon=i});t.data?this._gotIconData(t):this._state=_i(t,this._state.inline,this._state)}_forceRender(){if(this._visible)this._queueCheck();else{let e=hi(this._shadowRoot);e&&this._shadowRoot.removeChild(e)}}_gotIconData(e){this._checkQueued=!1,this._renderIcon(e,st(this),this.getAttribute(`mode`))}_renderIcon(e,t,n){let r=lr(e.data.body,n),i=this._state.inline;gi(this._shadowRoot,this._state={rendered:!0,icon:e,inline:i,customisations:t,attrMode:n,renderedMode:r})}startObserver(){if(!this._observer&&!this.hasAttribute(`noobserver`))try{this._observer=new IntersectionObserver(e=>{let t=e.some(e=>e.isIntersecting);t!==this._visible&&(this._visible=t,this._forceRender())}),this._observer.observe(this)}catch{if(this._observer){try{this._observer.disconnect()}catch{}this._observer=null}}}stopObserver(){this._observer&&(this._observer.disconnect(),this._observer=null,this._visible=!0,this._connected&&this._forceRender())}};i.forEach(e=>{e in a.prototype||Object.defineProperty(a.prototype,e,{get:function(){return this.getAttribute(e)},set:function(t){t===null?this.removeAttribute(e):this.setAttribute(e,t)}})});let o=oi();for(let e in o)a[e]=a.prototype[e]=o[e];return t.define(e,a),a}()||oi(),oa=Array.isArray,sa=Array.prototype.indexOf,ca=Array.prototype.includes,la=Array.from,ua=Object.defineProperty,da=Object.getOwnPropertyDescriptor,fa=Object.getOwnPropertyDescriptors,pa=Object.prototype,ma=Array.prototype,ha=Object.getPrototypeOf,ga=Object.isExtensible,_a=Object.prototype.hasOwnProperty;function va(e){return typeof e==`function`}var ya=()=>{};function ba(e){return e()}function xa(e){for(var t=0;t<e.length;t++)e[t]()}function Sa(){var e,t;return{promise:new Promise((n,r)=>{e=n,t=r}),resolve:e,reject:t}}function Ca(e,t){if(Array.isArray(e))return e;if(t===void 0)return Array.from(e);if(!(Symbol.iterator in Object(e))){let n=Math.min(t,e.length);return Array.from({length:n},(t,n)=>e[n])}let n=[];for(let r of e)if(n.push(r),n.length===t)break;return n}var wa=1<<24,Ta=2048,Ea=4096,eo=8192,to=16384,no=32768,ro=1<<25,io=65536,ao=1<<19,oo=1<<28,so=1<<20,co=1<<21,lo=1<<22,uo=1<<23,fo=1<<26,po=Symbol(`$state`),mo=Symbol(`component`),ho=Symbol(`legacy props`),go=Symbol(`attributes`),_o=Symbol(`class`),vo=Symbol(`style`),yo=Symbol(`text`),bo=Symbol(`form reset`),xo=!!globalThis.document?.contentType&&globalThis.document.contentType.includes(`xml`),So={},Co=Symbol(`uninitialized`),wo=`http://www.w3.org/2000/svg`;function To(e){console.warn(`https://svelte.dev/e/hydration_mismatch`)}function Eo(e){console.warn(`https://svelte.dev/e/svelte_boundary_reset_noop`)}var A=!1;function es(e){A=e}var ts=!1;function ns(e){ts=e}var rs;function is(e){if(e===null)throw To(),So;return rs=e}function as(){return is(xu(rs))}function j(e){if(A){if(xu(rs)!==null)throw To(),So;rs=e}}function os(e=1){if(A){for(var t=e,n=rs;t--;)n=xu(n);rs=n}}function ss(e=!0){for(var t=0,n=rs;;){if(rd(n)===8){var r=ud(n)??``;if(r===`]`){if(t===0)return n;--t}else(r===`[`||r===`[!`||r.startsWith(`[?`)||r[0]===`[`&&!isNaN(Number(r.slice(1))))&&(t+=1)}var i=xu(n);e&&ld(n),n=i}}function cs(e){if(!e||rd(e)!==8)throw To(),So;return ud(e)??``}function ls(e){return e===this.v}function us(e){return!function(e,t){return e==e?e!==t||typeof e==`object`&&!!e||typeof e==`function`:t==t}(e,this.v)}function ds(e){throw Error(`https://svelte.dev/e/lifecycle_outside_component`)}function fs(e){throw Error(`https://svelte.dev/e/effect_update_depth_exceeded`)}function ps(e){throw Error(`https://svelte.dev/e/invalid_bundler_config`)}function ms(e){throw Error(`https://svelte.dev/e/svelte_boundary_reset_onerror`)}var hs=!1,gs=[];function _s(e,t=!1,n=!1){return vs(e,new Map,``,gs,null,n)}function vs(e,t,n,r,i=null,a=!1){if(typeof e==`object`&&e){var o=t.get(e);if(o!==void 0)return o;if(e instanceof Map)return new Map(e);if(e instanceof Set)return new Set(e);if(oa(e)){var s=Array(e.length);t.set(e,s),i!==null&&t.set(i,s);for(var c=0;c<e.length;c+=1){var l=e[c];c in e&&(s[c]=vs(l,t,n,r,null,a))}return s}if(ha(e)===pa){s={},t.set(e,s),i!==null&&t.set(i,s);for(var u of Object.keys(e))ua(s,u,{value:vs(e[u],t,n,r,null,a),writable:!0,enumerable:!0,configurable:!0});return s}if(e instanceof Date)return e.getTime(),structuredClone(e);if(typeof e.toJSON==`function`&&!a)return vs(e.toJSON(),t,n,r,e)}if(e instanceof EventTarget)return e;try{return structuredClone(e)}catch{return e}}var ys=[];function bs(){var e=ys;ys=[],xa(e)}function xs(e){if(ys.length===0&&!tl){var t=ys;queueMicrotask(()=>{t===ys&&bs()})}ys.push(e)}function Ss(){for(;ys.length>0;)bs()}var Cs=~(Ta|Ea);function ws(e,t){e.f=e.f&Cs|t}function Ts(e){e.f&512||e.edges===null?ws(e,0):ws(e,Ea)}var Es=null;function ec(e){Es=e}function tc(e,t=!1,n){Es={p:Es,i:!1,c:null,e:null,s:e,x:null,r:fp,l:hs&&!t?{s:null,u:null,$:[]}:null}}function nc(e){var t=Es,n=t.e;if(n!==null){t.e=null;for(var r of n)rf(r)}return e!==void 0&&(t.x=e),t.i=!0,Es=t.p,rc(e)}function rc(e={}){return ua(e,mo,{value:!0}),e}function ic(){return!hs||Es!==null&&Es.l===null}var ac=null;function oc(e,t,n,r){r(t.map(ic()?cc:lc))}function sc(e){for(;e.merged!==null;)e=e.merged;return e}function cc(e){var t=2|Ta;return fp!==null&&(fp.f|=ao),{ctx:Es,deps:null,dv:null,edges:null,effects:null,equals:ls,f:t,fn:e,reactions:null,mv:0,rv:0,v:Co,wv:0,parent:fp,ac:null}}function M(e){let t=cc(e);return hp(t),t}function lc(e){let t=cc(e);return t.equals=us,t}function uc(e){var t=e.effects;if(t!==null){e.effects=null;for(var n=0;n<t.length;n+=1)gf(t[n])}}function dc(e){var t=fp,n=e.parent;if(!ip&&n!==null&&e.v!==Co&&n.f&24576)return console.warn(`https://svelte.dev/e/derived_inert`),Ts(e),e.v;pp(n);try{return uc(e),gm(e)}finally{pp(t)}}function fc(e){var t=e;if(pm(t)){var n=Ec?.records,r=n?.get(t),i=r===void 0?null:dm(t);if(r!==void 0&&cm(r.deps,r.dv,i)){if(fm(i))return;n.delete(t),Sm(t,r)}else dc(t)}}function pc(e){return e}function mc(e){if(e.effects!==null)for(let t of e.effects)t.teardown&&t.fn!==null&&th(t)}var hc=null,gc=null,_c=null,vc=null,yc=null;function bc(e){yc=e}function xc(e){var t=yc={reverted_values:new Map(yc?.reverted_values),derived_cache:null,parent:yc};for(let[n,r]of e??[])t.reverted_values.set(n,r);return t}function Sc(e,t){for(var n=yc;n!==null;n=n.parent){var r=n.reverted_values;if(t!==void 0){var i=r.get(e);if(i===void 0||i.v===wc(e))continue;r.set(t,{v:t.v,wv:om(),e:!1,assigned:!1})}r.delete(e),n.derived_cache?.clear()}}var Cc=null;function wc(e){return(Cc?.get(e)??e).v}var Tc=null,Ec=null,el=null,tl=!1,nl=null,rl=null,il=0,al=0;function ol(){return++al}var sl=1,cl=null,ll=0,ul=[],dl=[],fl=class e{id=sl++;started=!1;linked=!0;prev=null;next=null;async_deriveds=null;current=new Map;previous=new Map;records=null;folded=[];#e=null;#t=null;#n=null;#r=[];#i=null;#a=null;#o=[];#s=null;#c=null;is_fork=!1;merged=null;merge_requests=null;constructor(){gc===null?hc=gc=this:(gc.next=this,this.prev=gc),gc=this}#l(){return!1}#u(e){if(this.#s?.has(e))return!0;if(this.#c?.has(e))return!1;if(e.f&268435456)return!0;for(var t=this.folded.length-1;t>=0;t--){var n=this.folded[t];if(n.#s?.has(e))return!0;if(n.#c?.has(e))return!1}return!1}is_skipped(e){for(var t=e;t!==null;t=t.parent)if(this.#u(t))return!0;return!1}is_blocked_by(e,t=null){return!1}is_boundary_ready(e){return!0}skip_effect(e){(this.#s??=new Set).add(e),this.#c?.delete(e)}unskip_effect(e){(this.#s?.delete(e)||!this.#c?.has(e)&&e.f&268435456)&&this.revalidate_branch(e),(this.#c??=new Set).add(e)}get has_skipped_branches(){return this.#s!==null&&this.#s.size>0}unskip_new_effect(e){(this.#c??=new Set).add(e)}revalidate_branch(e){for(var t=e.first;t!==null;t=t.next){var n=t.f;!(n&24576)&&!this.#u(t)&&(!(n&131168)&&t.fn!==null&&this.schedule(t,Ea),this.revalidate_branch(t))}}#d(e){var t=[];for(let i of this.#o)if(!(i.f&24576||!(i.f&6144))){for(var n=i,r=!1;n.parent!==null;)if((n=n.parent).f&96){if(n.wv===e){r=!0;break}n.wv=e}r||t.push(n)}return this.#o=[],t}#f(){for(var e=this;e!==null;)e=e.#p()}#p(){if(_c=vc=this,this.#n!==null&&this.#r.length>0){for(let e of this.#r){var t=this.#n.get(e)??0;t<=1?this.#n.delete(e):this.#n.set(e,t-1)}this.#r.length=0}if(yc?.derived_cache?.clear(),this.started=!0,cl=this.id,this.#a!==null){for(let[e,t]of this.#a)this.#x(e,t);this.#a.clear()}this.activate();var n=nl=[],r=[],i=rl=[];for(ll+1;this.#o.length>0;){il++>1e3&&(this.#C(),hl());var a=++ll,o=this.#d(a);ul.push(o),dl.push(a);try{for(let e=0;e<o.length;e++){var s=o[e];s.f&16384||this.#m(s,n,r,a)}}catch(e){let t=this.#l();if(t)this.#y(r),this.#y(n),this.#y(this.#o),this.#y(i);else{for(let e of this.#o)ws(e,0);for(let e of i)ws(e,0)}this.#o=[];for(let e of o)tu(e,0);throw t||this.discard(),e}finally{ul.pop(),dl.pop()}if(this.#o.length>0){for(let e of r)this.#o.push(e);for(let e of n)this.#o.push(e);r.length=0,n.length=0}}if(_c=null,i.length>0){var c=e.ensure();for(let e of i)e.f&6144&&c.schedule(e,Ea)}if(rl=nl=null,this.merge_requests!==null&&this.merge_requests.size>0){let e=Array.from(this.merge_requests,sc).filter(e=>e!==this&&e.linked&&!e.is_fork).sort((e,t)=>e.id-t.id);if(this.merge_requests.clear(),e.length>0){this.#y(r),this.#y(n);for(var l=this,u=e.length;u--;){var d=e[u];d!==l&&(d.#_(l),l=d)}return l}}let f=this.#h();if(f)return this.#y(r),this.#y(n),f.#_(this),f;this.#S(!0),this.#b(this.#e);var p=gl,m=_l;try{gl=!0,xl(n,xl(r))}finally{gl=p,_l=m}this.#i?.resolve();var h=_c;if(this.#n?.size||this.#o.length!==0&&h===null||this.#C(),h!==null&&yc!==null)for(let[e,t]of yc.reverted_values)h.previous.get(e)?.wv!==t.wv&&yc.reverted_values.delete(e);return h}#m(e,t,n,r){e.wv=r-1;for(var i=e.first;i!==null;){var a=i.f,o=!!(a&96);if(!(o&&i.wv<r||a&139264||this.#u(i))&&i.fn!==null){o?a&64&&(i.wv=r-1):a&4?t.push(i):a&1048576?n.push(i):pm(i)&&th(i);var s=i.first;if(s!==null){i=s;continue}}for(;i!==null;){var c=i.next;if(c!==null){i=c;break}i=i.parent}}}#h(){for(var e=this.prev;e!==null;e=e.prev)if(!e.is_fork&&this.#g(e))return e;return null}#g(e){for(let t of this.current.keys())if(e.current.has(t))return!0;return!1}#_(e){if(e.merge_requests!==null){for(let t of e.merge_requests)(this.merge_requests??=new Set).add(t);e.merge_requests.clear()}for(let[t,n]of e.current){if(!this.previous.has(t)){let n=e.previous.get(t);n&&this.previous.set(t,n)}this.current.set(t,n)}for(let[t,n]of e.records??[])t.f&16||(this.records?.get(t),(this.records??=new Map).set(t,n),e.records?.delete(t));if(e.#r.length>0){for(let t of e.#r)this.#r.push(t);e.#r.length=0}if(e.#a!==null){for(let[t,n]of e.#a)this.#v(t,n);e.#a.clear()}let t=()=>e.discard();this.oncommit(t),this.ondiscard(t),e.merged=this,e.#C()}#v(e,t){(t===2048||this.#a?.get(e)!==2048)&&(this.#a??=new Map).set(e,t)}#y(e){for(var t=0;t<e.length;t+=1){var n=e[t],r=n.f&(Ta|Ea);r!==0&&(this.#v(n,n.dv===null?Ea:r),ws(n,0))}}capture(e,t,n,r=!1,i=null){var a=this.previous.get(e),o=Sl(this,e);a===void 0&&((a=o?.previous.get(e))!==void 0||e.v===Co&&e.f&4194306||(a={v:e.v,wv:e.wv,e:(e.f&uo)!==0,assigned:(e.f&fo)!==0}),a!==void 0&&this.previous.set(e,a)),ip?Sc(e):a!==void 0&&(yc?.reverted_values.set(e,a),yc?.derived_cache?.clear());var s={v:t,wv:n?e.wv:om(),e:r,assigned:!!(e.f&2),async:(e.f&lo)!==0};this.current.set(e,s),gl&&(_l??=new Set).add(e),Cc?.set(e,s),n&&im(),Tc?.delete(e),!this.is_fork&&o!==null&&o.previous.set(e,s),!this.is_fork&&!n&&o===null&&Cl(e,s),n||(al++,this.mark(e,Ta,i))}deactivate(){_c=vc=Ec=null}flush(){var e=xc(this.previous);try{this.#f()}finally{il=0,rl=nl=el=null,yc=e.parent,this.deactivate()}}discard(){this.#b(this.#t),this.#C(),this.#i?.resolve()}commit_writes(){}increment(e){}decrement(e){}oncommit(e){(this.#e??=new Map).set(e,yl?.size?yl:null)}ondiscard(e){(this.#t??=new Map).set(e,yl?.size?yl:null)}#b(e){e!==null&&e.size!==0&&(sh(()=>{for(let[n,r]of e)if(r===null)n(this);else{var t=xc();for(let[e,n]of r)t.reverted_values.has(e)&&t.reverted_values.set(e,n);try{n(this)}finally{yc=t.parent}}}),e.clear())}settled(){return(this.#i??=Sa()).promise}static ensure(){if(_c===null){let t=_c=new e;vc===null&&!tl&&xs(()=>{t.started||t.flush()})}return _c}activate(){_c=this,Ec=this,cl!==this.id&&(cl=null)}with_view(e){return Ec===this?e():eu(()=>(this.activate(),e()))}get_record(e){return this.records?.get(e)}mark(e,t,n=null){var r=e.reactions;if(r!==null)for(var i=ic(),a=r.length,o=0;o<a;o++){var s=r[o],c=s.f;if(i||s!==fp){var l=(c&Ta)===0;if(af&&c&131072){if(!this.is_fork){l&&ws(s,t);var u=s;wl.size===0&&xs(Tl),wl.set(u,this)}}else if(c&2){l&&ws(s,t);var d=s;Tc?.delete(d),d.mv!==al&&(d.mv=al,this.mark(d,Ea,n))}else if(l){var f=s;c&16&&vl!==null&&(ws(f,t),vl.add(f)),n===null?this.schedule(f,t):(ws(f,t),n.push(f))}}}}schedule(e,t){el=e,vc===this||!this.started&&!this.is_fork&&e===cp||!this.started&&!this.is_fork&&this.prev===null&&this.next===null&&Ec===null?this.#x(e,t):(e.f&2097152||(t=Ea),this.#v(e,t))}#x(e,t){e.f&2048||ws(e,t),this.#o.push(e)}#S(e=!1){var t=this.records;if(t!==null){this.records=null;for(let[n,r]of t)n.f&16386||(e&&Sm(n,r),wm(n))}}#C(){if(this.linked){var e=this.prev,t=this.next;e===null?hc=t:e.next=t,t===null?gc=e:t.prev=e,this.linked=!1,this.#S()}}};function pl(e){return ml(e)}function ml(e){var t=tl,n=Ec===_c?null:Ec;tl=!0;try{var r;for(e&&(ml(),r=e());;){if(Ss(),_c===null)return r;_c.flush()}}finally{tl=t,Ec=n}}function hl(){try{fs()}catch(e){Td(e,el)}}var gl=!1,_l=null,vl=null,yl=null;function bl(e){if((e.f&32772)!=4)return!1;for(var t=e.b;t!==null;t=t.parent)if(t.is_pending)return t.defer_effect(e),!0;return!1}function xl(e,t=null){var n=e.length;if(n===0)return t;for(var r=0;r<n;){var i=e[r++];if(!(i.f&24576)&&!_c?.is_skipped(i)&&!bl(i)&&pm(i)){vl=new Set;var a=yp;if(th(i),i.edges===null&&i.first===null&&i.nodes===null&&i.teardown===null&&i.ac===null&&vf(i),vl?.size>0){var o=yc;t!==null&&xc(t);var s=yl;yl=new Map(t);try{for(let e of vl){if(e.f&24576||_c?.is_skipped(e))continue;let t=[e],n=e.parent;for(;n!==null;)vl.has(n)&&(vl.delete(n),t.push(n)),n=n.parent;for(let e=t.length-1;e>=0;e--){let n=t[e];n.f&24576||_c?.is_skipped(n)||th(n)}}}finally{yl=s,vl?.clear(),yc=o}}if(yp!==a&&_c!==null&&_l!==null)for(let e of _l){var c=_c.current.get(e);c!==void 0&&c.wv>a&&(t??=new Map).set(e,c)}}_l?.clear()}return vl=null,t}function Sl(e,t){for(var n=e.next;n!==null&&(n.is_fork||!n.current.has(t));)n=n.next;return n}function Cl(e,t){im(),e.v=t.v,e.wv=t.wv,e.f=t.e?e.f|uo:e.f&~uo,e.f&2&&(e.f|=fo,Ts(e))}var wl=new Map;function Tl(){pl(()=>{let e=wl;wl=new Map;for(let[t,n]of e){let e=El.get(t);t.f&16384||!(t.f&10240)&&(t.f&4096||ws(t,Ea),pm(t)===!1)||lu(e)}})}var El=new WeakMap;function eu(e){var t=Ec;Ec=null;try{return e()}finally{Ec=t}}function tu(e,t){if(!(t!==0&&e.f&32&&e.wv<t)){ws(e,0);for(var n=e.first;n!==null;)tu(n,t),n=n.next}}function nu(e,t){return{f:0,v:e,reactions:null,equals:ls,rv:0,wv:0}}function N(e,t){let n=nu(e,t);return hp(n),n}function ru(e,t=!1,n=!0){let r=nu(e);return t||(r.equals=us),hs&&n&&Es!==null&&Es.l!==null&&(Es.l.s??=[]).push(r),r}function iu(e){if(cp!==null){var t=cp.f;(t&131072||!up&&t&4194322)&&ic()&&(mp===null||!mp.has(e))&&function(e){throw Error(`https://svelte.dev/e/state_unsafe_mutation`)}()}}function P(e,t,n=!1){return iu(e),au(e,t,n)}function au(e,t,n=!1){return su(e,n?fu(t):t,rl)}function ou(e,t){return iu(e),su(e,t,rl)}function su(e,t,n=null){var r=e.equals(t)&&!(e.f&8388608),i=Cc?.get(e);if(!r||i!==void 0&&(i.e||!e.equals.call(i,t))){var a=fl.ensure();(e.f&67110914)==2050&&dc(e),a.capture(e,t,r,!1,n),ic()&&fp!==null&&!(fp.f&6240)&&function(e){lp!==null&&(vp??=[]).push(e)}(e)}else ip&&Sc(e);return t}function cu(e,t=1){var n=z(e),r=t===1?n++:n--;return ou(e,n),r}function lu(e){ou(e,e.v+1)}function uu(e){au(e,e.v+1)}function du(e){return((ip&&e.wv<=ap?yc?.reverted_values.get(e):void 0)??Cc?.get(e)??e).v}function fu(e){if(typeof e!=`object`||!e||po in e||mo in e)return e;let t=ha(e);if(t!==pa&&t!==ma)return e;var n=new Map,r=oa(e),i=N(0),a=null,o=Tp,s=e=>{if(Tp===o)return e();var t=cp,n=Tp;dp(null),Ep(o);var r=e();return dp(t),Ep(n),r},c=e;r&&n.set(`length`,N(e.length,a));var l=(e,t)=>s(()=>{var e=t?.writable?t.value:Co,n=N(e,a);try{n.v=fu(e)}catch{}return n});return new Proxy(c,{defineProperty(e,t,r){`value`in r&&r.configurable!==!1&&r.enumerable!==!1&&r.writable!==!1||function(e){throw Error(`https://svelte.dev/e/state_descriptors_fixed`)}(),iu(i);var o=n.get(t);return o===void 0?s(()=>{var e=N(r.value,a);return n.set(t,e),e}):au(o,r.value,!0),!0},deleteProperty(e,t){iu(i);var r=n.get(t);if(r===void 0){var a=da(e,t);if(a===void 0)return!0;r=l(t,a),n.set(t,r)}else if(wc(r)===Co)return ip&&Sc(r,i),!0;return au(r,Co),uu(i),!0},get(r,i,o){if(i===po)return e;var c=n.get(i);if(c===void 0){var l=i in r,u=l?da(r,i):void 0;(!l||u?.writable||!u&&cp!==null)&&(c=s(()=>N(u?fu(r[i]):Co,a)),n.set(i,c))}if(c!==void 0){var d=z(c);return d===Co?Reflect.get(t,i,o):d}return Reflect.get(r,i,o)},getOwnPropertyDescriptor(e,t){this.has?.(e,t);var r=Reflect.getOwnPropertyDescriptor(e,t),i=n.get(t);if(i===void 0&&r===void 0&&cp!==null&&(i=l(t,r),n.set(t,i)),i!==void 0){var a=z(i);if(a===Co)return;if(r&&`value`in r)r.value=a;else return{enumerable:!0,configurable:!0,value:a,writable:!0}}return r},has(e,r){if(r===po)return!0;var i=n.get(r),o=i===void 0&&Reflect.has(e,r);return i!==void 0||(fp!==null||cp!==null)&&(!o||da(e,r)?.writable)?(i===void 0&&(i=s(()=>N(o?fu(e[r]):Co,a)),n.set(r,i)),z(i)!==Co||r in t):o},set(e,a,o,c){iu(i);var u=n.get(a),d=da(e,a),f=u===void 0?d!==void 0:wc(u)!==Co;if(!f&&d===void 0&&a in e&&(!(da(t,a)??da(pa,a))?.writable||!ga(e)))return!0;if(r&&a===`length`)for(var p=o;p<wc(u);p+=1){var m=n.get(p+``);m===void 0&&p in e&&(m=l(p+``,da(e,p)),n.set(p+``,m)),m!==void 0&&au(m,Co)}if(u===void 0)(!f||d?.writable)&&(u=l(a,d),au(u,fu(o)),n.set(a,u));else{var h=s(()=>fu(o));au(u,h)}if(d?.set&&d.set.call(c,o),!f){if(r&&typeof a==`string`){var g=n.get(`length`),_=Number(a);Number.isInteger(_)&&_>=wc(g)&&au(g,_+1)}uu(i)}return!0},ownKeys(e){z(i);var t=Reflect.ownKeys(e).filter(e=>{var t=n.get(e);return t===void 0||du(t)!==Co});for(var[r,a]of n)du(a)!==Co&&!_a.call(e,r)&&t.push(r);return t},setPrototypeOf(){(function(e){throw Error(`https://svelte.dev/e/state_prototype_fixed`)})()}})}function pu(e){try{if(typeof e==`object`&&e&&po in e)return e[po]}catch{}return e}function mu(e,t){return Object.is(pu(e),pu(t))}var hu,gu=ps,_u=ps;function vu(){return document.createTextNode(``)}function yu(){return document.createTextNode(``)}function bu(e){return gu.call(e)}function xu(e){return _u.call(e)}function F(e,t){if(!A)return bu(e);var n=bu(rs);if(n===null)n=sd(rs,vu());else if(t&&rd(n)!==3){var r=vu();return cd(n,r),is(r),r}return t&&nd(n),is(n),n}function Su(e,t=!1){if(!A){var n=bu(e);return n instanceof Comment&&ud(n)===``?xu(n):n}if(t){if(rd(rs)!==3){var r=vu();return rs&&cd(rs,r),is(r),r}nd(rs)}return rs}function I(e,t=!1){if(!A)return bu(e);var n=F(e,t);return j(e),n}function L(e,t=1,n=!1){let r=A?rs:e;for(var i;t--;)i=r,r=xu(r);if(!A)return r;if(n){if(rd(r)!==3){var a=vu();return r===null?i&&function(e,t){e.after(t)}(i,a):cd(r,a),is(a),a}nd(r)}return is(r),r}function Cu(e){e.textContent=``}function wu(){return yl!==null&&(fp.f&no)!==0}function Tu(e,t,n){return t==null||t===`http://www.w3.org/1999/xhtml`?n?document.createElement(e,{is:n}):document.createElement(e):n?document.createElementNS(t,e,{is:n}):document.createElementNS(t,e)}function Eu(){return document.createDocumentFragment()}function ed(e=``){return document.createComment(e)}function td(e,t,n=``){if(t.startsWith(`xlink:`))e.setAttributeNS(`http://www.w3.org/1999/xlink`,t,n);else return e.setAttribute(t,n)}function nd(e){if(e.nodeValue.length<65536)return;let t=e.nextSibling;for(;t!==null&&rd(t)===3;)t.remove(),e.nodeValue+=t.nodeValue,t=e.nextSibling}function rd(e){if(e!=null)return e.nodeType}function id(e){return e.nodeName}function ad(e){return e.lastChild}function od(e){return e.parentNode}function sd(e,t){return e.appendChild(t)}function cd(e,t){e.before(t)}function ld(e){e.remove()}function ud(e){return e.nodeValue}function dd(e,t){e.value=t??``}function fd(e,t){e.checked=t}function pd(e,t){let n=e.value;e.defaultValue=t,e.value=n}function md(e,t){let n=e.checked;e.defaultChecked=t,e.checked=n}function hd(e,t){return e.getAttribute(t)}function gd(e,t){e.removeAttribute(t)}function _d(e,t){return e.hasAttribute(t)}function vd(e,t){return document.importNode(e,t)}function yd(e,t,n,r){e.addEventListener(t,n,r)}function bd(e,t,n,r){e.removeEventListener(t,n,r)}function xd(e,t,n,r){e.style.setProperty(t,n,r)}function Sd(e,t){e.style.removeProperty(t)}function Cd(e,t,n){e.classList.toggle(t,n)}function wd(e){var t=fp;if(t===null)return e;if(!(t.f&32768)&&!(t.f&4))throw e;Td(e,t)}function Td(e,t){if(e===So)throw e;if(!(t!==null&&t.f&16384)){for(;t!==null;){if(t.f&128&&!(t.f&33570816)){if(!(t.f&32768))throw e;try{t.b.error(e);return}catch(t){e=t}}t=t.parent}throw e}}function Ed(e){fp===null&&(cp===null&&function(e){throw Error(`https://svelte.dev/e/effect_orphan`)}({rune:e}),function(e){throw Error(`https://svelte.dev/e/effect_in_unowned_derived`)}()),ip&&function(e){throw Error(`https://svelte.dev/e/effect_in_teardown`)}({rune:e})}function ef(e,t){var n=fp;n!==null&&n.f&8192&&(e|=eo);var r={ctx:Es,deps:null,dv:null,edges:null,nodes:null,f:e|Ta|512,first:null,fn:t,last:null,next:null,parent:n,b:n&&n.b,prev:null,teardown:null,wv:0,ac:null,r:ac},i=r;if(e&4)nl===null?fl.ensure().schedule(r,Ta):nl.push(r);else if(t!==null){try{th(r)}catch(e){throw gf(r),e}i.edges===null&&i.teardown===null&&i.nodes===null&&i.first===i.last&&!(i.f&524288)&&(i=i.first,e&16&&e&65536&&i!==null&&(i.f|=io))}if(i!==null&&(i.parent=n,n!==null&&function(e,t){var n=t.last;n===null?t.last=t.first=e:(n.next=e,e.prev=n,t.last=e)}(i,n),cp!==null&&cp.f&2&&!(e&64))){var a=cp;(a.effects??=[]).push(i)}return r}function tf(e){let t=ef(0,null);return ws(t,0),t.teardown=e,t}function nf(e){Ed(`$effect`);var t=fp.f;if(!cp&&t&32&&Es!==null&&!Es.i){var n=Es;(n.e??=[]).push(e)}else return rf(e)}function rf(e){return ef(4,e)}var af=!1;function of(e){fl.ensure();let t=ef(64|ao,e);return(e={})=>new Promise(n=>{e.outro?yf(t,()=>{gf(t),n(void 0)}):(gf(t),n(void 0))})}function sf(e){return ef(4,e)}function cf(e,t=0){return ef(t,e)}function R(e,t=[],n=[],r=[]){oc(r,t,n,t=>{ef(0,()=>{e(...t.map(z))})})}function lf(e,t=0){return ef(16|t,e)}function uf(e,t=0){return ef(wa|t,e)}function df(e){return ef(32|ao,e)}function ff(e){var t=e.teardown;if(t!==null){e.teardown=null;let n=ip,r=ap,i=yc,a=cp;op(!0),dp(null);try{t.call(null)}catch(t){Td(t,e.parent)}finally{op(n,r),bc(i),dp(a)}}}function pf(e,t=!1,n=null){var r=n===null?e.first:n.next;for(n===null&&(e.first=e.last=null);r!==null;){var i=r.next;r.f&64?(n!==null&&vf(r),hf(r)):gf(r,t),r=i}}function mf(e){for(var t=e.first;t!==null;){var n=t.next;t.f&64?(vf(t),hf(t)):t.f&32||gf(t),t=n}}function hf(e){e.parent=e.prev=e.next=null,function(e){for(let t=dl.length-1;t>=0;t--)e.wv>=dl[t]&&ul[t].push(e)}(e)}function gf(e,t=!0){var n=!1;try{t&&e.nodes!==null&&e.nodes.end!==null&&(_f(e.nodes.start,e.nodes.end),n=!0),e.f|=ro,pf(e,t&&!n),eh(e);var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)e.stop();ff(e)}finally{}e.f^=ro,e.f|=to;var i=e.parent;i!==null&&i.first!==null&&vf(e),e.next=e.prev=e.teardown=e.ctx=e.deps=e.dv=e.edges=e.fn=e.nodes=e.ac=e.b=e.r=null}function _f(e,t){for(;e!==null;){var n=e===t?null:xu(e);ld(e),e=n}}function vf(e){var t=e.parent,n=e.prev,r=e.next;n!==null&&(n.next=r),r!==null&&(r.prev=n),t!==null&&(t.first===e&&(t.first=r),t.last===e&&(t.last=n))}function yf(e,t,n=!0){var r=[];e.f|=256,bf(e,r,!0);var i=()=>{n&&gf(e),t&&t()},a=r.length;if(a>0){var o=yc,s=()=>{if(!--a){var e=yc;try{o&&(o.derived_cache?.clear(),bc(o)),i()}finally{o&&bc(e)}}};for(var c of r)c.out(s)}else i()}function bf(e,t,n){if(!(e.f&8192)){e.f^=eo;var r=e.nodes&&e.nodes.t;if(r!==null)for(let e of r)(e.is_global||n)&&t.push(e);for(var i=e.first;i!==null;){var a=i.next;if(!(i.f&268435520)){var o=!!(i.f&65536)||!!(i.f&32)&&!!(e.f&16);bf(i,t,o?n:!1)}i=a}}}function xf(e){if(e.f&8448){var t=(e.f&oo)===0;t&&(e.f&=-257),Sf(e,!0,t)}}function Sf(e,t,n){e.f&=~eo,e.f&6144&&fl.ensure().schedule(e,Ea);for(var r=e.first;r!==null;){var i=r.next,a=!!(r.f&65536)||!!(r.f&32);r.f&268435776||Sf(r,a?t:!1,n),r=i}var o=e.nodes&&e.nodes.t;if(n&&o!==null)for(let e of o)(e.is_global||t)&&e.in()}function Cf(e,t){if(e.nodes)try{for(var n=e.nodes.start,r=e.nodes.end;n!==null;){var i=n===r?null:xu(n);sd(t,n),n=i}}finally{}}var wf=null;function Tf(e,t){if(t){let t=document.body;e.autofocus=!0,xs(()=>{document.activeElement===t&&e.focus()})}}var Ef=!1;function ep(){Ef||(Ef=!0,yd(document,`reset`,e=>{if(!(e.target instanceof HTMLFormElement))return;let t=e.target;Promise.resolve().then(function n(){if(e.eventPhase!==Event.NONE)setTimeout(n);else if(!e.defaultPrevented){var r=Reflect.get(HTMLFormElement.prototype,`elements`,t);for(let e of r)e[bo]?.()}})},{capture:!0}))}function tp(e){var t=cp,n=fp;dp(null),pp(null);try{return e()}finally{dp(t),pp(n)}}function np(e,t,n,r=n){e.addEventListener(t,()=>tp(n));let i=e[bo];e[bo]=i?()=>{i(),r(!0)}:()=>r(!0),ep()}function rp(e,t){return typeof t==`object`&&t?e.some(e=>e===t||pu(e)===t):e.includes(t)}var ip=!1,ap=0;function op(e,t=yp){ip=e,ap=t}var sp={v:void 0,wv:0,e:!1,assigned:!1},cp=null,lp=null,up=!1;function dp(e){cp=e}var fp=null;function pp(e){fp=e}var mp=null;function hp(e){cp!==null&&(cp.f&2097152||cp.f&2)&&(mp??=new Set).add(e)}var gp=null,_p=null,vp=null,yp=1,bp=[],xp=1,Sp=1;function Cp(){return Sp-xp-(gp===null?0:gp.length)}var wp=0,Tp=0;function Ep(e){Tp=e}var em=0,tm=null,nm=0,rm=0;function im(){(em!==0||Cc!==null)&&(tm?.clear(),rm++,nm=ol())}function am(){em=0,tm=null}function om(e=!1){return e||im(),++yp}function sm(e){return Cc===null?(fc(e),e.wv):e.f&2?pc(e).wv:(Cc.get(e)??e).wv}function cm(e,t,n=null){if(e!==null){em!==0&&Cc!==null&&(em+=t.length)>1e5&&(tm??=new Map);for(var r=0;r<t.length;r++){var i=sm(e[r]);if(fm(n))return!0;if(i!==t[r])return!1}}return!0}function lm(e,t,n=null,r=null){if(e!==null)for(var i=0;i<e.length;i++){if(fm(n))return!1;var a=e[i];if(a.f&2){var o=a;if(Cc===null?fc(a):o=pc(a),fm(n))return!1;if(o.wv>t){if(o===a?a.f&67108864:!(`dv`in o))return!0;if(r===null)r=new Set;else if(r.has(o))continue;if(lm(o.deps,t,n,r))return!0;r.add(o)}}else if(sm(a)>t)return!0}return!1}function um(e){return!!(e.f&4194320)&&Ec?.get_record(e)||e}function dm(e){var t=e.f&2?e.parent:e;return fm(t)?null:t}function fm(e){return e!==null&&!!(e.f&16384)}function pm(e){var t=e.f;if(!(t&6144))return!1;if((t&67110912)==2048)return!0;var n=dm(e);if(t&67108864){if(lm(e.deps,e.wv,n))return!0}else{var r=um(e),i=r.deps,a=r.dv;if(a===null)return!0;if(em!==0&&(t&514)==2&&Cc===null){var o=e,s=nm;if(o.mv===s)return!1;if(!cm(i,a,n))return!0;s===nm&&!fm(n)&&(o.mv=s)}else if(!cm(i,a,n))return!0}return fm(n)||t&512&&ws(e,0),!1}function mm(e,t,n,r=Ta){var i=e.reactions;if(i!==null&&!(mp!==null&&mp.has(e)))for(var a=0;a<i.length;a++){var o=i[a];if(o.f&2){var s=o;if(s.mv===n)continue;s.mv=n,mm(s,t,n,Ea)}else t===o&&fl.ensure().schedule(t,r)}}var hm=null;function gm(e){var t=gp,n=xp,r=_p,i=vp,a=cp,o=lp,s=mp,c=Es,l=up,u=Tp,d=e.f,f=e.deps;xp=Sp,vp=_p=gp=null,cp=d&96?null:e,mp=null,lp=e,ec(e.ctx),up=!1,Tp=++wp;var p=hm;hm=null;try{e.f|=co;var m=(0,e.fn)();if(e.f|=no,vm(e,d,m,!1),vp!==null&&ic()&&!up&&Sp>xp&&!(e.f&6146))for(var h=ol(),g=0;g<vp.length;g++)mm(vp[g],e,h);return vp!==null&&a!==null&&a===o&&a!==e&&(i===null?i=vp:i.push(...vp)),m}catch(t){var _=t;try{_=wd(t)}finally{vm(e,d,_,_===t)}return _}finally{hm?.signal,gp!==null&&_m(gp,gp.length),f!==null&&_m(f,Cp()),e.f^=co,Sp=xp,xp=n,gp=t,_p=r,vp=i,cp=a,lp=o,mp=s,ec(c),up=l,Tp=u,hm=p}}function _m(e,t){if(xp===1)for(let n=0;n<t;n++)e[n].rv=0;else for(let n=t-1;n>=0;n--)e[n].rv=bp.pop()}function vm(e,t,n,r){var i=e.deps,a=Sp-xp,o=e.dv;if(!(e.f&16384)){if(t&2&&ip)ih(i,a,t,n,r);else if(t&2&&Cc===null&&hc!==null&&hc.next!==null&&xm(e,t),gp===null&&Cc===null&&o!==null&&a===i?.length&&e.edges===i&&!(t&4194320)){for(var s=0;s<a;s++)o[s]=i[s].wv;o.length!==a&&(o.length=a),t&2&&ym(e,n,r)}else bm(e,t,a,n,r)}}function ym(e,t,n){var r=e.f&~fo;(n||r&8388608||!e.equals(t))&&(e.v=t,e.wv=om(!0),r=n?r|uo:r&~uo),e.f=r,Ts(e)}function bm(e,t,n,r,i){var a=!(t&4194304)&&(t&32784)!=32784?!1:Ec!==null&&Ec===_c,o=e.deps,s=o,c=Cp();(gp!==null||c!==o?.length)&&(s=c===0?gp:o.slice(0,c).concat(gp??[]));var l=(!a&&Cc===null?e.dv:_p)??[];if(Cc===null)for(var u=0;u<n;u++)l[u]=s[u].wv;else for(u=0;u<n;u++){var d=s[u];d.f&2?l[u]??=-1:l[u]=(Cc.get(d)??d).wv}if(Cc!==null&&t&2){var f=e,p=Cc.get(f);for(a=p!==void 0&&p.wv!==f.wv,u=0;!a&&u<n;u++)d=s[u],a=l[u]!==d.wv||!!(d.f&6144);a||xm(f,t)}l.length!==n&&(l.length=n);var m=a||Cm(e),h=cp!==null&&!up&&!!(e.f&512),g=e.edges;if(a&&g!==null){if(gp!==null){e.edges=g=g.slice();for(d of gp)ca.call(g,d)||(g.push(d),h&&(d.reactions??=[]).push(e))}}else if(!m&&g===o){if(g!==null)for(u=c;u<g.length;u++)Em(e,g[u]);if(h&&gp!==null)for(d of gp)(d.reactions??=[]).push(e);e.edges=s}else{var _=new Set(s);if(m)for(var v=hc;v!==null;v=v.next)for(d of v.records?.get(e)?.deps??[])_.add(d);var y=m?Array.from(_):s;for(d of g??[])_.delete(d)||Em(e,d);if(h)for(d of _)(d.reactions??=[]).push(e);e.edges=y}if(a){var b=Ec;(b.records??=new Map).set(e,t&2?{deps:s,dv:l,v:r,e:i,wv:function(e,t,n,r){return e.wv}(e,b,r,i),ac:hm}:{deps:s,dv:l,ac:hm})}else e.deps=s,e.dv=l,t&2&&(ym(e,r,i),Ec?.records?.delete(e))}function xm(e,t){var n=e.dv;if(!(n===null||n.length===0||t&67108864))for(var r,i=hc;i!==null;i=i.next)i!==Ec&&!i.records?.has(e)&&(r??={deps:e.deps,dv:n.slice(),v:e.v,wv:e.wv,e:(t&uo)!==0},(i.records??=new Map).set(e,r))}function Sm(e,t){if(e.deps=t.deps,e.dv=e.f&2?t.dv.slice():t.dv,e.f&2){var n=e;n.v=t.v,n.wv=t.wv,n.f=(t.e?n.f|uo:n.f&~uo)&~fo,Ts(n)}e.ac=t.ac??null,t.ac=null}function Cm(e){for(var t=hc;t!==null;t=t.next)if(t.records?.has(e))return!0;return!1}function wm(e){var t=e.edges,n=e.deps;if(!(t===n||Cm(e))){for(var r of t)n!==null&&ca.call(n,r)||Em(e,r);e.edges=n}}function Tm(e,t){var n=e.reactions??=[];ca.call(n,t)||n.push(t)}function Em(e,t){let n=t.reactions;if(n!==null){var r=sa.call(n,e);if(r!==-1){var i=n.length-1;i===0?n=t.reactions=null:(n[r]=n[i],n.pop())}}if(n===null&&t.f&2&&(gp===null||!ca.call(gp,t))){var a=t;a.f&512&&(a.f^=512,Tc?.delete(a)),a.v!==Co&&Ts(a),function(e){if(e.effects!==null)for(let t of e.effects)(t.teardown||t.f&0x8000000)&&(t.teardown?.(),t.fn!==null&&(t.teardown=ya),eh(t),pf(t))}(a),eh(a)}}function eh(e){var t=e.edges;if(t!==null)for(var n=0;n<t.length;n++)Em(e,t[n])}function th(e){var t=e.f;if(!(t&16384)){ws(e,0);var n=fp;fp=e;try{if(t&16777232?mf(e):pf(e),ff(e),e.f&16384)return;var r=gm(e);e.teardown=typeof r==`function`?r:null,t&96||(e.wv=yp)}finally{fp=n}}}async function nh(){await Promise.resolve(),pl()}function z(e){var t=e.f,n=!!(t&2),r=!1;wf?.add(e);var i=null,a=!1;if(cp!==null&&!up&&!(fp!==null&&fp.f&16384)&&(mp===null||!mp.has(e))){r=n&&!(e.f&512)&&!!(cp.f&512);var o=cp.deps;if(cp.f&2097152)e.rv<xp&&(xp!==1&&bp.push(e.rv),e.rv=Sp++,gp===null?(o===null||o[e.rv-xp]!==e)&&(gp=[e]):gp.push(e)),a=!0;else{i=cp;var s=cp.edges;s!==null&&ca.call(s,e)||(cp.edges=s===null?[e]:[...s,e]),Tm(e,cp)}}if(ip){var c=ah(e);if(c!==void 0){if(c.e)throw c.v;return c.v}}var l;if(n){var u=e,d=!(t&32768)&&u.edges===null;if(r&&(u.f|=512),!(t&512)&&!d){var f=em===0;f&&(em=1,nm=ol());try{Cc===null?fc(u):l=pc(u)}finally{f&&am(),r&&(mc(u),rh(u))}}else Cc===null?fc(u):l=pc(u);if(l!==void 0&&a){var p=e.rv-xp,m=_p??=Array(p+1),h=m[p];h===void 0?m[p]=l.wv:h!==l.wv&&(m[p]=-1)}}else Cc!==null&&(l=Cc.get(e));if(i!==null&&function(e,t,n){var r=um(e),i=r.deps;r.dv===null||i!==null&&ca.call(i,t)||(r.deps=i===null?[t]:[...i,t],r.dv.push(n))}(i,e,l===void 0?e.wv:l.wv),l!==void 0&&l!==e){if(l.e)throw l.v;return l.v}if(e.f&8388608)throw e.v;return e.v}function rh(e){if(e.f|=512,e.edges!==null)for(let t of e.edges)Tm(t,e),t.f&2&&!(t.f&512)&&(mc(t),rh(t))}function ih(e,t,n,r,i){for(var a=0,o=Cp(),s=0;s<t;s++){var c=s<o?e[s]:gp[s-o];a=Math.max(a,oh(c))}sp={v:r,wv:a,e:i,assigned:(n&fo)!==0}}function ah(e){var t=e.wv>ap?void 0:yc?.reverted_values.get(e);if(!(e.f&2))return t;var n=e,r=(yc??xc()).derived_cache??=new Map,i=r.get(n);if(i!==void 0)return i;var a=t??Cc?.get(n),o=a===void 0?(n.f&fo)!==0:a.assigned,s=a===void 0&&!o?n.dv:null,c=n.deps??[],l=o||s!==null,u=s?.length??c.length;a??={v:n.v,wv:n.wv,e:(n.f&uo)!==0,assigned:(n.f&fo)!==0};for(var d=0;l&&d<u;d++){var f=oh(c[d]);l=s===null?f<=a.wv:f===s[d]}return l?i=a:(dc(n),i=sp,a.wv<i.wv&&!a.e&&!i.e&&n.equals.call(a,i.v)&&(i.wv=a.wv)),r.set(n,i),i}function oh(e){return(ah(e)??Cc?.get(e)??e).wv}function sh(e){var t=up;try{return up=!0,e()}finally{up=t}}function ch(e){if(!(typeof e!=`object`||!e||e instanceof EventTarget)){if(po in e)lh(e);else if(!Array.isArray(e))for(let t in e){let n=e[t];typeof n==`object`&&n&&po in n&&lh(n)}}}function lh(e,t=new Set){if(typeof e==`object`&&e&&!(e instanceof EventTarget)&&!t.has(e)){t.add(e),e instanceof Date&&e.getTime();for(let n in e)try{lh(e[n],t)}catch{}let n=ha(e);if(n!==Object.prototype&&n!==Array.prototype&&n!==Map.prototype&&n!==Set.prototype&&n!==Date.prototype){let t=fa(n);for(let n in t){let r=t[n].get;if(r)try{r.call(e)}catch{}}}}}function uh(e,t=ya){return n=>{let{update:r,destroy:i}=sh(()=>e(n,t())??{});if(r){var a=!1;cf(()=>{let e=t();a&&r(e)},so),a=!0}i&&tf(i)}}function dh(e){return e.endsWith(`capture`)&&e!==`gotpointercapture`&&e!==`lostpointercapture`}var fh=[`beforeinput`,`click`,`change`,`dblclick`,`contextmenu`,`focusin`,`focusout`,`input`,`keydown`,`keyup`,`mousedown`,`mousemove`,`mouseout`,`mouseover`,`mouseup`,`pointerdown`,`pointermove`,`pointerout`,`pointerover`,`pointerup`,`touchend`,`touchmove`,`touchstart`];function ph(e){return fh.includes(e)}var mh=`allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback`.split(`.`),hh={formnovalidate:`formNoValidate`,ismap:`isMap`,nomodule:`noModule`,playsinline:`playsInline`,readonly:`readOnly`,defaultvalue:`defaultValue`,defaultchecked:`defaultChecked`,srcobject:`srcObject`,novalidate:`noValidate`,allowfullscreen:`allowFullscreen`,disablepictureinpicture:`disablePictureInPicture`,disableremoteplayback:`disableRemotePlayback`};function gh(e){return e=e.toLowerCase(),hh[e]??e}[...mh];var _h=[`touchstart`,`touchmove`];function vh(e){return _h.includes(e)}var yh=[`textarea`,`script`,`style`,`title`],bh=Symbol(`events`),xh=Symbol(`propagation stopped at`),Sh=new Set,Ch=new Set;function wh(e,t,n,r={}){var i=ac!=null;function a(...e){if(i)return tp(()=>n?.apply(this,e));var a=e[0];if(r.capture||ig.call(t,a),r.capture||a[xh]!==t)return tp(()=>n?.call(this,a))}return yd(t,e,a,r),a}function Th(e,t,n,r,i){var a={capture:r,passive:i},o=wh(e,t,n,a);ac==null&&(t===document.body||t===window||t===document||t instanceof HTMLMediaElement)&&tf(()=>{bd(t,e,o,a)})}function B(e,t,n){(t[bh]??={})[e]=n}function Eh(e){for(var t=0;t<e.length;t++)Sh.add(e[t]);for(var n of Ch)n(e)}var eg=new Map;function tg(e){var t=new Set,n=n=>{for(var r=0;r<n.length;r++){var i=n[r];if(!t.has(i)){t.add(i);var a=vh(i);for(let t of[e,document]){var o=eg.get(t);o===void 0&&(o=new Map,eg.set(t,o));var s=o.get(i);s===void 0?(t.addEventListener(i,ig,{passive:a}),o.set(i,1)):o.set(i,s+1)}}}};return n(la(Sh)),Ch.add(n),()=>{for(var r of t)for(let t of[e,document]){var i=eg.get(t),a=i.get(r);--a==0?(t.removeEventListener(r,ig),i.delete(r),i.size===0&&eg.delete(t)):i.set(r,a)}Ch.delete(n)}}var ng=null,rg=!1;function ig(e){var t=this,n=e.cancelBubble;if(!(n&&e[xh]===t)){n||delete e[xh];var r=t.ownerDocument,i=e.type,a=e.composedPath?.()||[],o=a[0]||e.target;ng=e,rg||(rg=!0,setTimeout(()=>{rg=!1,ng=null}));var s=0,c=ng===e&&e[bh];if(c){var l=a.indexOf(c);if(l!==-1&&(t===document||t===window)){e[bh]=t;return}var u=a.indexOf(t);if(u===-1)return;l<=u&&(s=l)}if((o=a[s]||e.target)!==t){ua(e,`currentTarget`,{configurable:!0,get(){return o||r}});var d=cp,f=fp;dp(null),pp(null);try{for(var p,m=[];o!==null&&o!==t;){try{var h=o[bh]?.[i];h==null||o.disabled&&e.target!==o||h.call(o,e)}catch(e){p?m.push(e):p=e}if(e.cancelBubble){n||(e[xh]=t);break}s++,o=s<a.length?a[s]:null}if(p){for(let e of m)queueMicrotask(()=>{throw e});throw p}}finally{o=null,e[bh]=t,delete e.currentTarget,dp(d),pp(f)}}}}var ag=globalThis?.window?.trustedTypes&&globalThis.window.trustedTypes.createPolicy(`svelte-trusted-html`,{createHTML:e=>e});function og(e){var t,n=Tu(`template`);return function(e,t){e.innerHTML=t}(n,(t=e.replaceAll(`<!>`,`<!---->`),ag?.createHTML(t)??t)),n.content}function sg(e,t){var n=fp;n.nodes===null&&(n.nodes={start:e,end:t,a:null,t:null})}function V(e,t){var n=!!(t&1),r,i=!e.startsWith(`<!>`);return()=>{if(A)return sg(rs,null),rs;r===void 0&&(r=og(i?e:`<!>`+e),n||(r=bu(r)));var t=vd(r,!0);return n?sg(bu(t),ad(t)):sg(t,t),t}}function cg(e,t,n=`svg`){var r=!e.startsWith(`<!>`),i=!!(t&1),a=`<${n}>${r?e:`<!>`+e}</${n}>`,o;return()=>{if(A)return sg(rs,null),rs;if(!o){var e=bu(og(a));if(i)for(o=Eu();bu(e);)sd(o,bu(e));else o=bu(e)}var t=vd(o,!0);return i?sg(bu(t),ad(t)):sg(t,t),t}}function lg(e,t){return cg(e,t,`svg`)}function ug(e=``){if(!A){var t=function(e){return document.createTextNode(e)}(e+``);return sg(t,t),t}var n=rs;return rd(n)===3?nd(n):(cd(n,n=vu()),is(n)),sg(n,n),n}function dg(){if(A)return sg(rs,null),rs;var e=Eu(),t=ed(``),n=yu();return sd(e,t),sd(e,n),sg(t,n),e}function H(e,t){if(A){var n=fp;n.f&32768&&n.nodes.end!==null||(n.nodes.end=rs),as()}else e!==null&&cd(e,t)}var fg=io|ao,pg=class{parent;is_pending=!1;transform_error;#e;#t=A?rs:null;#n;#r;#i;#a=null;#o=null;#s=null;#c=null;local_pending_count=0;#l=[];effect_pending=null;effect_pending_subscriber=null;constructor(e,t,n,r){this.#e=e,this.#n=t,this.#r=e=>{var t=fp;t.b=this,t.f|=128,n(e)},this.parent=fp.b,this.transform_error=r??this.parent?.transform_error??(e=>e),this.#i=lf(()=>{if(A){let e=cs(this.#t);if(as(),e.startsWith(`[?`)){let t=JSON.parse(e.slice(2));this.#d(t)}else this.#u()}else this.#m()},fg),A&&(this.#e=rs)}#u(){var e=A;try{this.#a=df(()=>this.#r(this.#e))}catch(t){e&&es(!0),this.error(t)}}#d(e){let t=this.#n.failed,{reset:n,invoke_onerror:r}=this.#f(e);xs(r),t&&(this.#s=df(()=>{t(this.#e,()=>e,()=>n)}))}#f(e){var t=!1,n=!1;let r=()=>{this.#p()||(t?Eo():(t=!0,n&&ms(),this.#s!==null&&yf(this.#s,()=>{this.#s=null}),this.#h(()=>{this.#m()})))};return{reset:r,invoke_onerror:()=>{if(!this.#p())try{n=!0,this.#n.onerror?.(e,r),n=!1}catch(e){Td(e,this.#i&&this.#i.parent)}}}}#p(){return(this.#i.f&(to|ro))!==0}#m(){try{this.local_pending_count=0,this.#a=df(()=>{this.#r(this.#e)}),fl.ensure()}catch(e){this.error(e)}}defer_effect(e){this.#l.push(e)}#h(e){var t=fp,n=cp,r=Es;pp(this.#i),dp(this.#i),ec(this.#i.ctx);try{return fl.ensure().with_view(e)}finally{pp(t),dp(n),ec(r)}}is_ready(e){return e.is_boundary_ready(this.#a)}reveal(){if(this.is_pending=!1,this.#o&&yf(this.#o,()=>{this.#o=null}),this.#c)try{cd(this.#e,this.#c),this.#c=null}finally{}}queue_effects(e){for(let t of this.#l)ws(t,Ta),e.push(t);this.#l.length=0}update_effect_pending(e){}error(e){throw e}};function U(e,t){var n=t==null?``:typeof t==`object`?`${t}`:t;n!==(e[yo]??=ud(e))&&(e[yo]=n,function(e,t){e.nodeValue=t}(e,`${n}`))}function mg(e,t){return hg(e,t)}function hg(e,t){var n=ts;ns(!1);try{return gg(e,t)}finally{ns(n)}}function gg(e,{target:t,anchor:n,props:r={},events:i,context:a,intro:o=!0,transformError:s,renderer:c}){var l=void 0,u=of(()=>{var o=n??sd(t,yu());new pg(o,{pending:()=>{}},t=>{tc({});var n=Es;if(a&&(n.c=a),i&&(r.$$events=i),A&&sg(t,null),l=e(t,r)||rc(),A&&(fp.nodes.end=rs,rs===null||rd(rs)!==8||ud(rs)!==`]`))throw To(),So;nc()},s);var u=c?null:tg(t);return()=>{if(u?.(),o!==n){var e=od(o);e&&function(e,t){return e.removeChild(t)}(e,o)}}});return _g.set(l,u),l}var _g=new WeakMap,vg=class{anchor;#e=new Map;#t=new Map;#n=new Map;#r=new Set;#i=!0;#a=null;#o=null;constructor(e,t=!0){this.anchor=e,this.#i=t,this.#a=ac}#s(e,t){if(this.#e.has(t)){if(e&&t.is_skipped(e))ws(e,Ta),this.#c(t);else try{var n=this.#e.get(t),r=this.#t.get(n);if(r)xf(r),this.#r.delete(n);else{var i=this.#n.get(n);i&&(this.#t.set(n,i.effect),this.#n.delete(n),ld(ad(i.fragment)),cd(this.anchor,i.fragment),r=i.effect,r.f&=~oo,xf(r))}this.#c(t);for(let[e,t]of this.#t){if(e===n||this.#r.has(e))continue;let i=()=>{if(Array.from(this.#e.values()).includes(e)){var n=Eu();Cf(t,n),t.f|=oo,xf(t),sd(n,yu()),this.#n.set(e,{effect:t,fragment:n})}else gf(t);this.#r.delete(e),this.#t.delete(e)};this.#i||!r?(this.#r.add(e),yf(t,i,!1)):i()}}finally{}}}#c=e=>{for(let t of this.#e.keys())t!==e&&t.linked||this.#e.delete(t);let t=Array.from(this.#e.values());for(let[e,n]of this.#n)t.includes(e)||(gf(n.effect),this.#n.delete(e))};ensure(e,t){var n=_c,r=wu();if(t&&!this.#t.has(e)&&!this.#n.has(e)){if(r){var i=Eu(),a=yu();sd(i,a);var o=df(()=>t(a));o.f|=oo,n.unskip_new_effect(o),this.#n.set(e,{effect:o,fragment:i})}else this.#t.set(e,df(()=>t(this.anchor)))}if(this.#e.set(n,e),A&&(this.anchor=rs),r){for(let[t,r]of this.#t)t===e?n.unskip_effect(r):n.skip_effect(r);for(let[t,r]of this.#n)t===e?n.unskip_effect(r.effect):n.skip_effect(r.effect);this.#o??=this.#s.bind(this,fp),n.oncommit(this.#o),n.ondiscard(this.#c)}else if(this.#s(null,n),n!==null&&n.has_skipped_branches){var s=this.#t.get(e);s!==void 0&&n.unskip_effect(s)}}};function yg(e,t,n=!1){var r;A&&(r=rs,as());var i=new vg(e);function a(e,t){if(A){var n=cs(r);if(e!==parseInt(n.substring(1))){var a=ss();is(a),i.anchor=a,es(!1),i.ensure(e,t),es(!0);return}}i.ensure(e,t)}lf(()=>{var e=!1;t((t,n=0)=>{e=!0,a(n,t)}),e||a(-1,null)},n?io:0)}var bg=Symbol(`NaN`);function xg(e,t,n){A&&as();var r=new vg(e),i=!ic();lf(()=>{var e=t();e!==e&&(e=bg),i&&typeof e==`object`&&e&&(e={}),r.ensure(e,n)})}function W(e){return typeof e==`object`?Cg(e):e??``}var Sg=/[ \t\n\r\f\v\u00a0\ufeff]+/;function Cg(e){var t=[],n=new Map;function r(e){var r=t.length;if(t.push(e),!Sg.test(e)){var i=n.get(e);i?i.push(r):n.set(e,[r])}}function i(){for(t.pop();t[t.length-1]===``;)t.pop()}function a(e){if(e){if(typeof e==`string`||typeof e==`number`){t.length&&r(` `);for(var o of(``+e).match(/[^ \t\n\r\f\v\u00a0\ufeff]+|[ \t\n\r\f\v\u00a0\ufeff]/g)||[])r(o)}else if(oa(e))for(var s=0;s<e.length;s++)a(e[s]);else if(typeof e==`object`)for(var c in e){var l=e[c];if(l&&c)a(c);else if(l===!1)for(var u of c.split(Sg)){var d=n.get(u);if(d){n.delete(u);for(var f of d)f<t.length-2?t[f]=t[f+1]=``:(i(),i())}}}}}return a(e),t.join(``)}function wg(e,t){for(var n=0;(n=e.indexOf(t,n))>=0;){var r=n+t.length;if((n===0||Sg.test(e[n-1]))&&(r===e.length||Sg.test(e[r]))){if(r===e.length)return e.substring(0,n-1);e=e.substring(0,n)+e.substring(r+1)}else n=r}return e}function Tg(e,t,n){var r=e==null?``:``+e;if(t&&(r=r?r+` `+t:t),n)for(var i of Object.keys(n))n[i]?r=r?r+` `+i:i:r.length&&(r=wg(r,i));return r===``?null:r}function Eg(e,t=!1){var n=t?` !important;`:`;`,r=``;for(var i of Object.keys(e)){var a=e[i];a!=null&&a!==``&&(r+=` `+i+`: `+a+n)}return r}function e_(e){return e[0]!==`-`||e[1]!==`-`?e.toLowerCase():e}function t_(e,t){if(t){var n=``,r,i;if(Array.isArray(t)?(r=t[0],i=t[1]):r=t,e){e=String(e).trim();var a=!1,o=0,s=[];r&&s.push(...Object.keys(r).map(e_)),i&&s.push(...Object.keys(i).map(e_));var c=0,l=``,u=null;let t=e.length;for(var d=0;d<=t;d++){var f=e[d];if(a)a===f&&(a=!1);else if(f===`/`&&e[d+1]===`*`){var p=e.indexOf(`*/`,d+2);if(p===-1)break;l+=e.slice(c,d),d=p+1,c=d+1}else f===`"`||f===`'`?a=f:f===`(`?o++:f===`)`?o--:o===0&&(f===`:`&&u===null?u=e_((l+e.slice(c,d)).trim()):(f===`;`||d===t)&&(u!==null&&!s.includes(u)&&(l+=e.slice(c,d),n+=` `+l.trim()+`;`),c=d+1,l=``,u=null))}}return r&&(n+=Eg(r)),i&&(n+=Eg(i,!0)),(n=n.trim())===``?null:n}return e==null?null:String(e)}function n_(e,t){return t}function r_(e,t,n){for(var r=[],i=t.length,a,o=0;o<i;o++){let n=t[o];yf(n,()=>{if(a){if(a.pending.delete(n),a.done.add(n),a.pending.size===0){var t=e.outrogroups;a_(e,la(a.done)),t.delete(a),t.size===0&&(e.outrogroups=null)}}else r.push(n)},!1)}if(r.length===i){var s=n!==null&&e.pending.size===0;if(s){var c=n,l=od(c);Cu(l),sd(l,c),e.items.clear()}a_(e,t,!s)}else{a={pending:new Set(t),done:new Set(r)};for(let e of r)a.pending.delete(e);(e.outrogroups??=new Set).add(a)}}function i_(e){var t=new Set;for(let n of e.pending.values())for(let r of n)t.add(e.items.get(r).e);return t}function a_(e,t,n=!0){for(var r=e.pending.size>0?i_(e):void 0,i=0;i<t.length;i++){var a=t[i];r?.has(a)?(a.f|=oo,Cf(a,Eu()),xf(a),a!==e.effect.last&&(h_(e,a.prev,a.next),h_(e,e.effect.last,a),h_(e,a,null))):gf(t[i],n)}}function o_(e,t){if(e.outrogroups!==null){for(let n of e.outrogroups)if(n.pending.has(t)||n.done.has(t))return!0}return!1}var s_=new WeakMap,c_={};function l_(){var e=s_.get(ac??c_);if(e)return e;var t=yu();return s_.set(ac??c_,t),t}function u_(e,t,n,r,i,a=null){var o=e,s=new Map;if(t&4){var c=e;o=A?is(bu(c)):sd(c,yu())}A&&as();var l=null,u=lc(()=>{var e=n();return oa(e)?e:e==null?[]:la(e)}),d=new Map,f=0;function p(e){if(!(g.effect.f&16384)){try{if(g.pending.delete(e),f===1)return;var n=z(u);g.fallback=l,f_(g,n,o,t,r),l!==null&&(n.length===0?l.f&268435456?(l.f^=oo,m_(l,null,o)):xf(l):yf(l,()=>{l=null}))}finally{}h()}}function m(e){g.pending.delete(e),g.effect.f&16384||h()}function h(){for(var e,t=g.effect.last;t!==null;){var n=t.prev;if(t.f&32&&t!==l){if(!(t.f&268435456))break;!(e??=i_(g)).has(t)&&!o_(g,t)&&gf(t)}t=n}}var g={effect:lf(()=>{var e=++f===1,c=z(u),h=c.length;let g=!1;A&&cs(o)===`[!`!=(h===0)&&(o=ss(),is(o),es(!1),g=!0);for(var _=new Set,v=_c,y=wu()||!1,b=0;b<h;b+=1){A&&rd(rs)===8&&ud(rs)===`]`&&(o=rs,g=!0,es(!1));var x=c[b],S=r(x,b),C=e?null:s.get(S);C?(C.v&&su(C.v,x),C.i&&su(C.i,b),y&&v.unskip_effect(C.e)):(C=p_(s,e?o:l_(),x,S,b,i,t,n),e||(C.e.f|=oo),y&&v.unskip_new_effect(C.e),s.set(S,C)),_.add(S)}if(h===0&&a&&!l&&(e?l=df(()=>a(o)):(l=df(()=>a(l_())),l.f|=oo,y&&v.unskip_new_effect(l))),y&&l!==null&&(h===0?v.unskip_effect(l):v.skip_effect(l)),h>_.size&&function(e){throw Error(`https://svelte.dev/e/each_key_duplicate`)}({a:``,b:``,value:``}),A&&h>0&&is(ss()),!e||y){if(d.set(v,_),y){if(s.size!==_.size)for(let[e,t]of s)_.has(e)||v.skip_effect(t.e);v.oncommit(p),v.ondiscard(m)}else if(p(v),v!==null&&v.has_skipped_branches){for(let e of _){var w=s.get(e);w!==void 0&&v.unskip_effect(w.e)}h===0&&l!==null&&v.unskip_effect(l)}}g&&es(!0),z(u)}),flags:t,items:s,pending:d,outrogroups:null,fallback:l};A&&(o=rs)}function d_(e){for(;e!==null&&!(e.f&32);)e=e.next;return e}function f_(e,t,n,r,i){var a=!!(r&8),o=t.length,s=e.items,c=d_(e.effect.first),l,u=null,d,f=[],p=[],m,h,g,_;if(a)for(_=0;_<o;_+=1)m=t[_],h=i(m,_),(g=s.get(h).e).f&268435456||(g.nodes?.a?.measure(),(d??=new Set).add(g));for(_=0;_<o;_+=1){if(m=t[_],h=i(m,_),g=s.get(h).e,e.outrogroups!==null)for(let t of e.outrogroups)t.pending.delete(g),t.done.delete(g);if(g.f&8192&&(xf(g),a&&(g.nodes?.a?.unfix(),(d??=new Set).delete(g))),g.f&268435456){if(g.f^=oo,a&&g.nodes?.a?.unfix(),g===c)m_(g,null,n),xf(g);else{var v=u?u.next:c;g===e.effect.last&&(e.effect.last=g.prev),g.prev&&(g.prev.next=g.next),g.next&&(g.next.prev=g.prev),h_(e,u,g),h_(e,g,v),m_(g,v,n),xf(g),u=g,f=[],p=[],c=d_(u.next);continue}}if(g!==c){if(l!==void 0&&l.has(g)){if(f.length<p.length){var y=p[0],b;u=y.prev;var x=f[0],S=f[f.length-1];for(b=0;b<f.length;b+=1)m_(f[b],y,n);for(b=0;b<p.length;b+=1)l.delete(p[b]);h_(e,x.prev,S.next),h_(e,u,x),h_(e,S,y),c=y,u=S,--_,f=[],p=[]}else l.delete(g),m_(g,c,n),h_(e,g.prev,g.next),h_(e,g,u===null?e.effect.first:u.next),h_(e,u,g),u=g;continue}for(f=[],p=[];c!==null&&c!==g;)(l??=new Set).add(c),p.push(c),c=d_(c.next);if(c===null)continue}g.f&268435456||f.push(g),u=g,c=d_(g.next)}if(e.outrogroups!==null){for(let t of e.outrogroups)t.pending.size===0&&(a_(e,la(t.done)),e.outrogroups?.delete(t));e.outrogroups.size===0&&(e.outrogroups=null)}if(c!==null||l!==void 0){var C=[];if(l!==void 0)for(g of l)g.f&8192||C.push(g);for(;c!==null;)!(c.f&268443648)&&c!==e.fallback&&C.push(c),c=d_(c.next);var w=C.length;if(w>0){var T=r&4&&o===0?n:null;if(a){for(_=0;_<w;_+=1){var E=C[_].nodes?.a;E?.measure(),E?.capture_size()}for(_=0;_<w;_+=1)C[_].nodes?.a?.set_position();for(_=0;_<w;_+=1)C[_].nodes?.a?.set_transform()}r_(e,C,T)}}a&&xs(()=>{if(d!==void 0)for(g of d)g.nodes?.a?.apply()})}function p_(e,t,n,r,i,a,o,s){var c=o&1?o&16?nu(n):ru(n,!1,!1):null,l=o&2?nu(i):null;return{v:c,i:l,e:df(()=>(a(t,c??n,l??i,s),()=>{e.delete(r)}))}}function m_(e,t,n){if(e.nodes)for(var r=e.nodes.start,i=e.nodes.end,a=t&&!(t.f&268435456)?t.nodes.start:n;r!==null;){var o=xu(r);if(cd(a,r),r===i)return;r=o}}function h_(e,t,n){t===null?e.effect.first=n:t.next=n,n===null?e.effect.last=t:n.prev=t}function g_(e,t,n,r,i,a){if(A&&as(),t.$$host?.$$shadowRoot){let t=Tu(`slot`);if(n!=="default"&&td(t,`name`,n),H(e,t),i!==null){let e=yu();sd(t,e),i(e)}}else{var o=t.$$slots?.[n],s=!1;o===!0&&(o=t[n==="default"?`children`:n],s=!0),o===void 0?i!==null&&i(e):o(e,s?()=>r:r)}}function __(e,t,...n){var r=new vg(e);lf(()=>{let e=t()??null;r.ensure(e,e&&(t=>e(t,...n)))},io)}function v_(e,t,n){var r;A&&(r=rs,as());var i=new vg(e);lf(()=>{var e=t()??null;if(A&&cs(r)===`[`!=(e!==null)){var a=ss();is(a),i.anchor=a,es(!1),i.ensure(e,e&&(t=>n(t,e))),es(!0)}else i.ensure(e,e&&(t=>n(t,e)))},io)}function y_(e,t,n,r,i,a){let o=A;A&&as();var s=null;A&&rd(rs)===1&&(s=rs,as());var c=A?rs:e,l=new vg(c,!1);lf(()=>{let e=t()||null;var a=i?i():n||e===`svg`?wo:void 0;if(e===null)l.ensure(null,null);else return l.ensure(e,t=>{if(e){var n=A;if(s=A?s:Tu(e,a),sg(s,s),r){var i=null;A&&function(e){return yh.includes(e)}(e)&&sd(s,i=ed(``));var o=A?bu(s):sd(s,yu());A&&(o===null?es(!1):is(o)),r(s,o),i&&ld(i)}fp.nodes.end=s,n||cd(t,s)}A&&is(t)}),()=>{}},io),tf(()=>{}),o&&(es(!0),is(c))}function b_(e,t){var n=void 0,r;uf(()=>{n!==(n=t())&&(r&&=(gf(r),null),n&&(r=df(()=>{sf(()=>n(e))})))})}function G(e,t,n,r,i,a){var o=e[_o];if(A||o!==n||o===void 0){var s=Tg(n,r,a);A&&s===hd(e,`class`)||(s==null?gd(e,`class`):t?e.className=s:td(e,`class`,s)),e[_o]=n}else if(a&&i!==a)for(var c in a){var l=!!a[c];(i==null||l!==!!i[c])&&Cd(e,c,l)}return a}function x_(e,t={},n,r){for(var i in n){var a=n[i];t[i]!==a&&(n[i]==null?Sd(e,i):xd(e,i,a,r))}}function S_(e,t,n,r){var i=e[vo];if(A||i!==t){var a=t_(t,r);A&&a===hd(e,`style`)||(a==null?gd(e,`style`):function(e,t){e.style.cssText=t}(e,a)),e[vo]=t}else r&&(Array.isArray(r)?(x_(e,n?.[0],r[0]),x_(e,n?.[1],r[1],`important`)):x_(e,n,r));return r}function C_(e,t){t?_d(e,`selected`)||td(e,`selected`,``):gd(e,`selected`)}function w_(e,t){var n=!(`__defaultValue`in e);(n||e.__defaultValue!==t)&&(e.__defaultValue=t,T_(e,!n||`__value`in e))}function T_(e,t){var n=e.__defaultValue,r=e.multiple,i=r?n??[]:null;if(!r||oa(i)){var a=e.selectedIndex,o=t&&r?new Set(e.selectedOptions):null;for(var s of e.options){var c=t1(s);C_(s,r?rp(i,c):mu(c,n))}if(t){if(o!==null)for(s of e.options){var l=o.has(s);s.selected!==l&&(s.selected=l)}else e.selectedIndex!==a&&(e.selectedIndex=a)}}}function E_(e,t,n=!1){if(e.multiple){if(t==null)return;if(!oa(t))return console.warn(`https://svelte.dev/e/select_multiple_invalid_value`),void 0;for(var r of e.options)r.selected=rp(t,t1(r))}else{for(r of e.options)if(mu(t1(r),t)){e.size>1&&!r.selected?e.selectedIndex=r.index:r.selected=!0;return}n&&t===void 0||(e.selectedIndex=-1)}}function e1(e){var t=new MutationObserver(t=>{t.every(n1)||(`__defaultValue`in e&&T_(e,!1),`__value`in e&&E_(e,e.__value))});t.observe(e,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[`value`]}),tf(()=>{t.disconnect()})}function t1(e){return`__value`in e?e.__value:e.value}function n1(e){if(e.target.closest(`selectedcontent`)!==null)return!0;if(e.type===`childList`){var t=[...e.addedNodes,...e.removedNodes];return t.length>0&&t.every(e=>e.nodeName===`SELECTEDCONTENT`)}return!1}var r1=Symbol(`class`),i1=Symbol(`style`),a1=Symbol(`is custom element`),o1=Symbol(`is html`),s1=xo?`link`:`LINK`,c1=xo?`input`:`INPUT`,l1=xo?`option`:`OPTION`,u1=xo?`select`:`SELECT`;function d1(e){if(A){var t=!1,n=()=>{if(!t){if(t=!0,_d(e,`value`)){var n=e.value;K(e,`value`,null),e.value=n}if(_d(e,`checked`)){var r=e.checked;K(e,`checked`,null),e.checked=r}}};e[bo]=n,xs(n),ep()}}function f1(e,t){var n=g1(e);n.value===(n.value=t??void 0)||ac==null&&typeof t==`string`&&e.value===t||dd(e,t)}function p1(e,t){var n=typeof t==`string`||!!t,r=g1(e);if(r.multiple!==n){var i=!A&&r.multiple===void 0;if(r.multiple=n,e.multiple!==n){var a=i&&!n?e.selectedOptions:null,o=a&&a.length>1?a[a.length-1]:null;e.multiple=n,o&&!o.selected&&(o.defaultSelected=!1,o.defaultSelected=!0)}}}function K(e,t,n,r){var i=g1(e);if(!(A&&(i[t]=hd(e,t),t===`src`||t===`srcset`||t===`href`&&id(e)===s1))){var a=i[t];a!==(i[t]=n)&&(n==null?gd(e,t):typeof n!=`string`&&v1(e).has(t)?e[t]=n:(!A||typeof n!=`number`&&typeof n!=`boolean`||a!==String(n))&&td(e,t,n))}}function q(e,t,n){var r=cp,i=fp;let a=A;A&&es(!1),dp(null),pp(null);try{t!==`style`&&(_1.has(hd(e,`is`)||id(e))||!customElements||customElements.get(hd(e,`is`)||id(e).toLowerCase())?v1(e).has(t):n&&typeof n==`object`)?e[t]=n:K(e,t,n==null?n:String(n))}finally{dp(r),pp(i),a&&es(!0)}}function m1(e,t,n,r,i=!1,a=!1){A&&i&&id(e)===c1&&(`defaultValue`in n||`defaultChecked`in n||d1(e));var o=g1(e),s=o[a1],c=!o[o1];let l=A&&s;l&&es(!1);var u=t||{},d=id(e)===l1,f=id(e)===u1;try{for(var p in t)!(p in n)&&p[0]+p[1]!==`$$`&&(n[p]=null);n.class?n.class=W(n.class):(r||n[r1])&&(n.class=null),n[i1]&&(n.style??=null);var m=v1(e);if(ac==null&&id(e)===c1&&`type`in n&&(`value`in n||`__value`in n)){var h=n.type;(h!==u.type||h===void 0&&e.hasAttribute(`type`))&&(u.type=h,K(e,`type`,h,a))}var g;for(let i in n){let l=n[i];if(d&&i===`value`&&l==null)e.value=e.__value=``,u[i]=l;else if(f&&ac==null&&i.toLowerCase()===`multiple`)g=l;else if(i===`class`)G(e,ac==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`,l,r,t?.[r1],n[r1]),u[i]=l,u[r1]=n[r1];else if(i===`style`)S_(e,l,t?.[i1],n[i1]),u[i]=l,u[i1]=n[i1];else{var _=u[i];if(l!==_||l===void 0&&_d(e,i)){u[i]=l;var v=i[0]+i[1];if(v!==`$$`&&!(v!==`on`&&i.length>2&&v.toLowerCase()===`on`)){if(v===`on`){let t={},n=`$$`+i,r=i.slice(2);var y=ac==null&&ph(r);if(dh(r)&&(r=r.slice(0,-7),t.capture=!0),!y&&_){if(l!=null)continue;bd(e,r,u[n],t),u[n]=null}y?(B(r,e,l),Eh([r])):l!=null&&(u[n]=wh(r,e,function(...e){u[i].apply(this,e)},t))}else if(i===`style`)K(e,i,l);else if(i===`autofocus`)ac==null?Tf(e,!!l):l?td(e,i,l):gd(e,i);else if(!s&&(i===`__value`||i===`value`&&l!=null))e.__value=l,(_==null||ac!=null||typeof l!=`string`||e.value!==l)&&dd(e,l);else if(i===`selected`&&d)C_(e,l);else{var b=i;c||(b=gh(b));var x=b===`defaultValue`||b===`defaultChecked`;if(f&&b===`defaultValue`)continue;if(l==null&&!s&&!x){if(o[i]=null,(b===`value`||b===`checked`)&&ac==null){let n=e,r=t===void 0;if(b===`value`){let e=n.defaultValue;gd(n,b),pd(n,e),dd(n,n.__value=r?e:null)}else{let e=n.defaultChecked;gd(n,b),md(n,e),fd(n,r?e:!1)}}else gd(e,i),b===`value`&&(e.__value=null)}else x&&ac!=null?(b===`defaultValue`?pd(e,l):md(e,l),b in o&&(o[b]=Co)):x||(s||typeof l!=`string`)&&m.has(b)?(e[b]=l,b in o&&(o[b]=Co)):(ac!=null||typeof l!=`function`)&&K(e,b,l,a)}}}}}f&&ac==null&&p1(e,g)}finally{l&&es(!0)}return u}function h1(e,t,n=[],r=[],i=[],a,o=!1,s=!1){oc(i,n,r,n=>{var r=void 0,i={},c=id(e)===u1,l=!1;if(uf(()=>{var u=t(...n.map(z)),d=m1(e,r,u,a,o,s);if(l&&c){var f=e;`defaultValue`in u&&w_(f,u.defaultValue),`value`in u&&E_(f,u.value)}for(let e of Object.getOwnPropertySymbols(i))u[e]||gf(i[e]);for(let t of Object.getOwnPropertySymbols(u)){var p=u[t];t.description!==`@attach`||r&&p===r[t]||(i[t]&&gf(i[t]),i[t]=df(()=>b_(e,()=>p))),d[t]=p}r=d}),c){var u=e;sf(()=>{var e=r;`defaultValue`in e&&w_(u,e.defaultValue),E_(u,e.value,!0),e1(u)})}l=!0})}function g1(e){return e[go]??={[a1]:id(e).includes(`-`),[o1]:ac==null&&e.namespaceURI===`http://www.w3.org/1999/xhtml`}}var _1=new Map;function v1(e){var t=hd(e,`is`),n=t||id(e),r=_1.get(n);if(r)return r;r=new Set,customElements&&(t||n.includes(`-`))&&!customElements.get(t||n.toLowerCase())||_1.set(n,r);for(var i,a=e,o=Element.prototype;o!==a;){for(var s in i=fa(a))i[s].set&&s!==`innerHTML`&&s!==`textContent`&&s!==`innerText`&&r.add(s);a=ha(a)}return r}function y1(e,t,n=t){var r=new WeakSet;np(e,`input`,async i=>{var a=i?e.defaultValue:e.value;if(a=b1(e)?x1(a):a,n(a),_c!==null&&r.add(_c),await nh(),a!==(a=t())){var o=e.selectionStart,s=e.selectionEnd,c=e.value.length;if(e.value=a??``,s!==null){var l=e.value.length;o===s&&s===c&&l>c?(e.selectionStart=l,e.selectionEnd=l):(e.selectionStart=o,e.selectionEnd=Math.min(s,l))}}}),(A&&e.defaultValue!==e.value||sh(t)==null&&e.value)&&(n(b1(e)?x1(e.value):e.value),_c!==null&&r.add(_c)),cf(()=>{var n=t();e===document.activeElement&&r.has(Ec)||b1(e)&&n===x1(e.value)||(e.type!==`date`||n||e.value)&&n!==e.value&&(e.value=n??``)})}function b1(e){var t=e.type;return t===`number`||t===`range`}function x1(e){return e===``?null:+e}var S1=new class e{#e=new WeakMap;#t;#n;static entries=new WeakMap;constructor(e){this.#n=e}observe(e,t){var n=this.#e.get(e)||new Set;return n.add(t),this.#e.set(e,n),this.#r().observe(e,this.#n),()=>{var n=this.#e.get(e);n.delete(t),n.size===0&&(this.#e.delete(e),this.#t.unobserve(e))}}#r(){return this.#t??=new ResizeObserver(t=>{for(var n of t){e.entries.set(n.target,n);for(var r of this.#e.get(n.target)||[])r(n)}})}}({box:`border-box`});function C1(e,t,n){var r=S1.observe(e,()=>n(e[t]));sf(()=>(sh(()=>n(e[t])),r))}function w1(e,t){return e===t||e?.[po]===t}function T1(e=rc(),t,n,r){var i=Es.r,a=fp;return sf(()=>{var o,s;return cf(()=>{o=s,s=r?.()||[],sh(()=>{w1(n(...s),e)||(t(e,...s),o&&w1(n(...o),e)&&t(null,...o))})}),()=>{let r=a;for(;r!==i&&r.parent!==null&&r.parent.f&33554432;)r=r.parent;let o=()=>{s&&w1(n(...s),e)&&t(null,...s)},c=r.teardown;r.teardown=()=>{o(),c?.()}}}),e}function E1(e=!1){let t=Es,n=t.l.u;if(!n)return;let r=()=>ch(t.s);if(e){let e=0,n={},i=cc(()=>{let r=!1,i=t.s;for(let e in i)i[e]!==n[e]&&(n[e]=i[e],r=!0);return r&&e++,e});r=()=>z(i)}n.b.length&&function(e){return Ed(`$effect.pre`),ef(0,e)}(()=>{e0(t,r),xa(n.b)}),nf(()=>{let e=sh(()=>n.m.map(ba));return()=>{for(let t of e)typeof t==`function`&&t()}}),n.a.length&&nf(()=>{e0(t,r),xa(n.a)})}function e0(e,t){if(e.l.s)for(let t of e.l.s)z(t);t()}var t0=!1;function n0(e){var t=t0;try{return t0=!1,[e(),t0]}finally{t0=t}}var r0={get(e,t){if(!e.exclude.includes(t))return z(e.version),t in e.special?e.special[t]():e.props[t]},set(e,t,n){if(!(t in e.special)){var r=fp;try{pp(e.parent_effect),e.special[t]=J({get[t](){return e.props[t]}},t,4)}finally{pp(r)}}return e.special[t](n),cu(e.version),!0},getOwnPropertyDescriptor(e,t){if(!e.exclude.includes(t)&&t in e.props)return{enumerable:!0,configurable:!0,value:e.props[t]}},deleteProperty(e,t){return e.exclude.includes(t)||(e.exclude.push(t),cu(e.version)),!0},has(e,t){return!e.exclude.includes(t)&&t in e.props},ownKeys(e){return Reflect.ownKeys(e.props).filter(t=>!e.exclude.includes(t))}};function i0(e,t){return new Proxy({props:e,exclude:t,special:{},version:nu(0),parent_effect:fp},r0)}var a0={get(e,t){let n=e.props.length;for(;n--;){let r=e.props[n];if(va(r)&&(r=r()),typeof r==`object`&&r&&t in r)return r[t]}},set(e,t,n){let r=e.props.length;for(;r--;){let i=e.props[r];va(i)&&(i=i());let a=da(i,t);if(a&&a.set)return a.set(n),!0}return!1},getOwnPropertyDescriptor(e,t){let n=e.props.length;for(;n--;){let r=e.props[n];if(va(r)&&(r=r()),typeof r==`object`&&r&&t in r){let e=da(r,t);return e&&!e.configurable&&(e.configurable=!0),e}}},has(e,t){if(t===po||t===ho)return!1;for(let n of e.props)if(va(n)&&(n=n()),n!=null&&t in n)return!0;return!1},ownKeys(e){let t=[];for(let n of e.props)if(va(n)&&(n=n()),n){for(let e in n)t.includes(e)||t.push(e);for(let e of Object.getOwnPropertySymbols(n))t.includes(e)||t.push(e)}return t}};function o0(...e){return new Proxy({props:e},a0)}function J(e,t,n,r){var i=!hs||!!(n&2),a=!!(n&8),o=!!(n&16),s=r,c=!0,l=void 0,u=()=>o&&i?(l??=cc(r),z(l)):(c&&(c=!1,s=o?sh(r):r),s);let d;if(a){var f=po in e||ho in e;d=da(e,t)?.set??(f&&t in e?n=>e[t]=n:void 0)}var p,m=!1;a?[p,m]=n0(()=>e[t]):p=e[t],p===void 0&&r!==void 0&&(p=u(),d&&(i&&function(e){throw Error(`https://svelte.dev/e/props_invalid_value`)}({key:t}),d(p)));var h=i?()=>{var n=e[t];return n===void 0?u():(c=!0,n)}:()=>{var n=e[t];return n!==void 0&&(s=void 0),n===void 0?s:n};if(i&&!(n&4))return h;if(d){var g=e.$$legacy;return(function(e,t){return arguments.length>0?((!i||!t||g||m)&&d(t?h():e),e):h()})}var _=(n&1?cc:lc)(h);a&&z(_);var v=fp;return(function(e,t){if(arguments.length>0){let n=t?z(_):i&&a?fu(e):e;return P(_,n),s!==void 0&&(s=n),e}return v.f&16384?_.v:z(_)})}function s0(e){Es===null&&ds({name:`onMount`}),hs&&Es.l!==null?function(e){var t=e.l;return t.u??={a:[],b:[],m:[]}}(Es).m.push(e):nf(()=>{let t=sh(e);if(typeof t==`function`)return t})}function c0(e){Es===null&&ds({name:`onDestroy`}),s0(()=>()=>sh(e))}var l0=Math.min,u0=Math.max,d0=Math.round,f0=Math.floor,p0=e=>({x:e,y:e}),m0={left:`right`,right:`left`,bottom:`top`,top:`bottom`};function h0(e,t,n){return u0(e,l0(t,n))}function g0(e,t){return typeof e==`function`?e(t):e}function _0(e){return e.split(`-`)[0]}function v0(e){return e.split(`-`)[1]}function y0(e){return e===`x`?`y`:`x`}function b0(e){return e===`y`?`height`:`width`}function x0(e){let t=e[0];return t===`t`||t===`b`?`y`:`x`}function S0(e){return y0(x0(e))}function C0(e){return e.includes(`start`)?e.replace(`start`,`end`):e.replace(`end`,`start`)}function w0(e){let t=_0(e);return m0[t]+e.slice(t.length)}function T0(e){let{x:t,y:n,width:r,height:i}=e;return{width:r,height:i,top:n,left:t,right:t+r,bottom:n+i,x:t,y:n}}function E0(e,t,n){let{reference:r,floating:i}=e,a=x0(t),o=S0(t),s=b0(a),c=b0(o),l=_0(t),u=v0(t),d=r[c]/2-i[c]/2;return{[a]:l===`top`||l===`left`?r[a]-i[s]:r[a]+r[s],[o]:r[o]+r[c]/2-i[c]/2+(u?d*(u===`end`?1:-1)*(n&&a===`y`?-1:1):0)}}async function ev(e,t){var n,r;t===void 0&&(t={});let{x:i,y:a,platform:o,rects:s,elements:c,strategy:l}=e,{boundary:u=`clippingAncestors`,rootBoundary:d=`viewport`,elementContext:f=`floating`,altBoundary:p=!1,padding:m=0}=g0(t,e),h=typeof(r=m)==`number`?{top:r,right:r,bottom:r,left:r}:(n=r,{top:n.top??0,right:n.right??0,bottom:n.bottom??0,left:n.left??0}),g=c[p?f===`floating`?`reference`:`floating`:f],_=T0(await o.getClippingRect({element:await(o.isElement==null?void 0:o.isElement(g))??!0?g:g.contextElement||await(o.getDocumentElement==null?void 0:o.getDocumentElement(c.floating)),boundary:u,rootBoundary:d,strategy:l})),v=f===`floating`?{x:i,y:a,width:s.floating.width,height:s.floating.height}:s.reference,y=await(o.getOffsetParent==null?void 0:o.getOffsetParent(c.floating)),b=T0(o.convertOffsetParentRelativeRectToViewportRelativeRect?await o.convertOffsetParentRelativeRectToViewportRelativeRect({elements:c,rect:v,offsetParent:y,strategy:l}):v),x=v.width?b.width/v.width:0,S=v.height?b.height/v.height:0,C=await(o.isElement==null?void 0:o.isElement(y))&&await(o.getScale==null?void 0:o.getScale(y))||{x:x||S||1,y:S||x||1};return{top:(_.top-b.top+h.top)/C.y,bottom:(b.bottom-_.bottom+h.bottom)/C.y,left:(_.left-b.left+h.left)/C.x,right:(b.right-_.right+h.right)/C.x}}var tv=50,nv=async(e,t,n)=>{let{placement:r=`bottom`,strategy:i=`absolute`,middleware:a=[],platform:o}=n,s=o.detectOverflow?o:{...o,detectOverflow:ev},c=await(o.isRTL==null?void 0:o.isRTL(t)),l=await o.getElementRects({reference:e,floating:t,strategy:i}),{x:u,y:d}=E0(l,r,c),f=r,p=0,m={};for(let n=0;n<a.length;n++){let h=a[n];if(!h)continue;let{name:g,fn:_}=h,{x:v,y,data:b,reset:x}=await _({x:u,y:d,initialPlacement:r,placement:f,strategy:i,middlewareData:m,rects:l,platform:s,elements:{reference:e,floating:t}});u=v??u,d=y??d,m[g]={...m[g],...b},x&&p<tv&&(p++,typeof x==`object`&&(x.placement&&(f=x.placement),x.rects&&(l=x.rects===!0?await o.getElementRects({reference:e,floating:t,strategy:i}):x.rects),{x:u,y:d}=E0(l,f,c)),n=-1)}return{x:u,y:d,placement:f,strategy:i,middlewareData:m}},rv=function(e){return e===void 0&&(e={}),{name:`flip`,options:e,async fn(t){var n,r,i;let{placement:a,middlewareData:o,rects:s,initialPlacement:c,platform:l,elements:u}=t,{mainAxis:d=!0,crossAxis:f=!0,fallbackPlacements:p,fallbackStrategy:m=`bestFit`,fallbackAxisSideDirection:h=`none`,flipAlignment:g=!0,..._}=g0(e,t);if((i=o.arrow)!=null&&i.alignmentOffset)return{};let v=_0(a),y=x0(c),b=_0(c)===c,x=await(l.isRTL==null?void 0:l.isRTL(u.floating)),S=p||(b||!g?[w0(c)]:(n=c,r=w0(n),[C0(n),r,C0(r)])),C=h!==`none`;!p&&C&&S.push(...function(e,t,n,r){let i=v0(e),a=function(e,t,n){return x0(e)===`y`?t===!!n?[`right`,`left`]:[`left`,`right`]:t?[`top`,`bottom`]:[`bottom`,`top`]}(e,n===`start`,r);return i&&(a=a.map(e=>e+`-`+i),t&&(a=a.concat(a.map(C0)))),a}(c,g,h,x));let w=[c,...S],T=await l.detectOverflow(t,_),E=[],D=o.flip?.overflows||[];if(d&&E.push(T[v]),f){let e=function(e,t,n){n===void 0&&(n=!1);let r=v0(e),i=S0(e),a=b0(i),o=i===`x`?r===(n?`end`:`start`)?`right`:`left`:r===`start`?`bottom`:`top`;return t.reference[a]>t.floating[a]&&(o=w0(o)),[o,w0(o)]}(a,s,x);E.push(T[e[0]],T[e[1]])}if(D=[...D,{placement:a,overflows:E}],!E.every(e=>e<=0)){let e=(o.flip?.index||0)+1,t=w[e];if(t&&(f!==`alignment`||y===x0(t)||D.every(e=>x0(e.placement)!==y||e.overflows[0]>0)))return{data:{index:e,overflows:D},reset:{placement:t}};let n=D.filter(e=>e.overflows[0]<=0).sort((e,t)=>e.overflows[1]-t.overflows[1])[0]?.placement;if(n||(m===`bestFit`?n=D.filter(e=>{let t=x0(e.placement);return!C||t===y||t===`y`}).map(e=>[e.placement,e.overflows.reduce((e,t)=>e+(t>0?t:0),0)]).sort((e,t)=>e[1]-t[1])[0]?.[0]:m===`initialPlacement`&&(n=c)),a!==n)return{reset:{placement:n}}}return{}}}},iv=new Set([`left`,`top`]);async function av(e,t){let{placement:n,platform:r,elements:i}=e,a=await(r.isRTL==null?void 0:r.isRTL(i.floating)),o=_0(n),s=v0(n),c=x0(n)===`y`,l=iv.has(o)?-1:1,u=a&&c?-1:1,d=g0(t,e),f,p=0,m;return typeof d==`number`?f=d:(f=d.mainAxis||0,p=d.crossAxis||0,m=d.alignmentAxis),s&&typeof m==`number`&&(p=s===`end`?m*-1:m),c?{x:p*u,y:f*l}:{x:f*l,y:p*u}}var ov=function(e){return e===void 0&&(e=0),{name:`offset`,options:e,async fn(t){var n;let{x:r,y:i,placement:a,middlewareData:o}=t,s=await av(t,e);return a===o.offset?.placement&&(n=o.arrow)!=null&&n.alignmentOffset?{}:{x:r+s.x,y:i+s.y,data:{...s,placement:a}}}}},sv=function(e){return e===void 0&&(e={}),{name:`shift`,options:e,async fn(t){let{x:n,y:r,placement:i,platform:a}=t,{mainAxis:o=!0,crossAxis:s=!1,limiter:c={fn:e=>{let{x:t,y:n}=e;return{x:t,y:n}}},...l}=g0(e,t),u=await a.detectOverflow(t,l),d=x0(i),f=y0(d),p=t[f],m=t[d],h=(e,t)=>h0(t+u[e===`y`?`top`:`left`],t,t-u[e===`y`?`bottom`:`right`]);o&&(p=h(f,p)),s&&(m=h(d,m));let g=c.fn({...t,[f]:p,[d]:m});return{...g,data:{x:g.x-n,y:g.y-r,enabled:{[f]:o,[d]:s}}}}}};function cv(){return typeof window<`u`}function lv(e){return fv(e)?(e.nodeName||``).toLowerCase():`#document`}function uv(e){var t;return(e==null||(t=e.ownerDocument)==null?void 0:t.defaultView)||window}function dv(e){return((fv(e)?e.ownerDocument:e.document)||window.document)?.documentElement}function fv(e){return cv()?e instanceof Node||e instanceof uv(e).Node:!1}function pv(e){return cv()?e instanceof Element||e instanceof uv(e).Element:!1}function mv(e){return cv()?e instanceof HTMLElement||e instanceof uv(e).HTMLElement:!1}function hv(e){return!cv()||typeof ShadowRoot>`u`?!1:e instanceof ShadowRoot||e instanceof uv(e).ShadowRoot}function gv(e){let{overflow:t,overflowX:n,overflowY:r,display:i}=ty(e);return/auto|scroll|overlay|hidden|clip/.test(t+r+n)&&i!==`inline`&&i!==`contents`}function _v(e){return/^(table|td|th)$/.test(lv(e))}var vv=[`:popover-open`,`:modal`];function yv(e){if(typeof e.matches!=`function`)return!1;for(let t=0;t<vv.length;)try{if(e.matches(vv[t]))return!0;t++}catch{vv.splice(t,1)}return!1}var bv=/transform|translate|scale|rotate|perspective|filter/,xv=/paint|layout|strict|content/,Sv=e=>!!e&&e!==`none`,Cv;function wv(e){let t=pv(e)?ty(e):e;return Sv(t.transform)||Sv(t.translate)||Sv(t.scale)||Sv(t.rotate)||Sv(t.perspective)||!Ev()&&(Sv(t.backdropFilter)||Sv(t.filter))||bv.test(t.willChange||``)||xv.test(t.contain||``)}function Tv(e){let t=ry(e);for(;mv(t)&&!ey(t);){if(wv(t))return t;if(yv(t))return null;t=ry(t)}return null}function Ev(){return Cv??=typeof CSS<`u`&&CSS.supports&&CSS.supports(`-webkit-backdrop-filter`,`none`)}function ey(e){return/^(html|body|#document)$/.test(lv(e))}function ty(e){return uv(e).getComputedStyle(e)}function ny(e){return pv(e)?{scrollLeft:e.scrollLeft,scrollTop:e.scrollTop}:{scrollLeft:e.scrollX,scrollTop:e.scrollY}}function ry(e){if(lv(e)===`html`)return e;let t=e.assignedSlot||e.parentNode||hv(e)&&e.host||dv(e);return hv(t)?t.host:t}function iy(e){let t=ry(e);return ey(t)?(e.ownerDocument||e).body||dv(e):mv(t)&&gv(t)?t:iy(t)}function ay(e,t,n){t===void 0&&(t=[]),n===void 0&&(n=!0);let r=iy(e),i=r===e.ownerDocument?.body||r===dv(e),a=uv(r);if(i){let e=oy(a);return t.concat(a,a.visualViewport||[],r&&gv(r)?r:[],e&&n?ay(e):[])}return t.concat(r,ay(r,[],n))}function oy(e){return e.parent&&Object.getPrototypeOf(e.parent)?e.frameElement:null}function sy(e){let t=ty(e),n=parseFloat(t.width)||0,r=parseFloat(t.height)||0,i=mv(e),a=i?e.offsetWidth:n,o=i?e.offsetHeight:r,s=d0(n)!==a||d0(r)!==o;return s&&(n=a,r=o),{width:n,height:r,$:s}}function cy(e){return pv(e)?e:e.contextElement}function ly(e){let t=cy(e);if(!mv(t))return p0(1);let n=t.getBoundingClientRect(),{width:r,height:i,$:a}=sy(t),o=(a?d0(n.width):n.width)/r,s=(a?d0(n.height):n.height)/i;return{x:o&&Number.isFinite(o)?o:1,y:s&&Number.isFinite(s)?s:1}}var uy=p0(0);function dy(e){let t=uv(e);return!Ev()||!t.visualViewport?uy:{x:t.visualViewport.offsetLeft,y:t.visualViewport.offsetTop}}function fy(e,t,n,r){t===void 0&&(t=!1),n===void 0&&(n=!1);let i=e.getBoundingClientRect(),a=cy(e),o=t&&(!r||pv(r))?ly(r||e):p0(1),s=function(e,t,n){return t===void 0&&(t=!1),!!n&&t&&n===uv(e)}(a,n,r)?dy(a):p0(0),c=(i.left+s.x)/o.x,l=(i.top+s.y)/o.y,u=i.width/o.x,d=i.height/o.y;if(a&&r){let e=uv(a),t=pv(r)?uv(r):r,n=e,i=oy(n);for(;i&&t!==n;){let e=ly(i),t=i.getBoundingClientRect(),r=ty(i),a=t.left+(i.clientLeft+parseFloat(r.paddingLeft))*e.x,o=t.top+(i.clientTop+parseFloat(r.paddingTop))*e.y;c*=e.x,l*=e.y,u*=e.x,d*=e.y,c+=a,l+=o,n=uv(i),i=oy(n)}}return T0({width:u,height:d,x:c,y:l})}function py(e){return e.currentCSSZoom||1}function my(e,t){return t===void 0&&(t=e.getBoundingClientRect()),t.left+e.scrollLeft}function hy(e,t){let n=e.getBoundingClientRect();return{x:n.left+t.scrollLeft-my(e,n),y:n.top+t.scrollTop}}function gy(e){let t=ny(e),n=e.ownerDocument.body||e,r=u0(e.scrollWidth,e.clientWidth,n.scrollWidth,n.clientWidth),i=u0(e.scrollHeight,e.clientHeight,n.scrollHeight,n.clientHeight),a=-t.scrollLeft+my(e),o=-t.scrollTop;return ty(n).direction===`rtl`&&(a+=u0(e.clientWidth,n.clientWidth)-r),{width:r,height:i,x:a,y:o}}var _y=25;function vy(e,t,n){n===void 0&&(n=`viewport`);let r=n===`layoutViewport`,i=uv(e),a=dv(e),o=i.visualViewport,s=a.clientWidth,c=a.clientHeight,l=0,u=0;if(o){let e=!Ev()||t===`fixed`;r?e||(l=-o.offsetLeft,u=-o.offsetTop):(s=o.width,c=o.height,e&&(l=o.offsetLeft,u=o.offsetTop))}let d=my(a,a.getBoundingClientRect()),f=i.document.compatMode===`BackCompat`?s-a.clientWidth:a.clientWidth-a.offsetWidth*py(a);if(d<=0&&f>0&&f/py(a.ownerDocument.body||a)<=_y){let e=ty(a).scrollbarGutter;e&&e!==`auto`&&(s-=f)}return{width:s,height:c,x:l,y:u}}function yy(e,t,n){let r;if(t===`viewport`||t===`layoutViewport`)r=vy(e,n,t);else if(t===`document`)r=gy(dv(e));else if(pv(t))r=function(e,t){let n=fy(e,!0,t===`fixed`),r=n.top+e.clientTop,i=n.left+e.clientLeft,a=ly(e);return{width:e.clientWidth*a.x,height:e.clientHeight*a.y,x:i*a.x,y:r*a.y}}(t,n);else{let n=dy(e);r={x:t.x-n.x,y:t.y-n.y,width:t.width,height:t.height}}return T0(r)}function by(e,t){let n=t.get(e);if(n)return n;let r=ay(e,[],!1).filter(e=>pv(e)&&!ey(e)),i=null,a=ty(e).position===`fixed`,o=a?ry(e):e;for(;pv(o)&&!ey(o);){let e=ty(o),t=wv(o),n=i?i.position:a?`fixed`:``;if(!t&&(n===`fixed`||n===`absolute`&&e.position===`static`)?r=r.filter(e=>e!==o):i=e,yv(o)){let e=ay(o,[],!1);r=r.filter(t=>!e.includes(t));break}o=ry(o)}return t.set(e,r),r}function xy(e,t,n,r){let i=mv(t),a=dv(t),o=n===`fixed`,s=fy(e,!0,o,t),c={scrollLeft:0,scrollTop:0},l=0,u=0;if((i||!o)&&((lv(t)!==`body`||gv(a))&&(c=ny(t)),i)){let e=fy(t,!0,o,t);l=e.x+t.clientLeft,u=e.y+t.clientTop}i||(l=my(a));let d=!i&&!o?hy(a,c):p0(0),f=pv(t)?1:py(r);return{x:(s.left+c.scrollLeft-l-d.x)/f,y:(s.top+c.scrollTop-u-d.y)/f,width:s.width/f,height:s.height/f}}function Sy(e){return ty(e).position===`static`}function Cy(e,t){if(!mv(e)||ty(e).position===`fixed`)return null;if(t)return t(e);let n=e.offsetParent;return dv(e)===n&&(n=n.ownerDocument.body),n}function wy(e,t){let n=uv(e);if(yv(e))return n;if(!mv(e)){let t=ry(e);for(;t&&!ey(t);){if(pv(t)&&!Sy(t))return t;t=ry(t)}return n}let r=Cy(e,t);for(;r&&_v(r)&&Sy(r);)r=Cy(r,t);return r&&ey(r)&&Sy(r)&&!wv(r)?n:r||Tv(e)||n}var Ty={convertOffsetParentRelativeRectToViewportRelativeRect:function(e){let{elements:t,rect:n,offsetParent:r,strategy:i}=e,a=i===`fixed`,o=dv(r);if(r===o)return n;let s={scrollLeft:0,scrollTop:0},c=p0(1),l=0,u=0,d=mv(r);if((d||!a)&&((lv(r)!==`body`||gv(o))&&(s=ny(r)),d)){let e=fy(r);c=ly(r),l=e.x+r.clientLeft*c.x,u=e.y+r.clientTop*c.y}let f=!d&&!a?hy(o,s):p0(0);return!pv(r)&&t&&(c=p0(py(t.floating))),{width:n.width*c.x,height:n.height*c.y,x:n.x*c.x-s.scrollLeft*(d?c.x:1)+l+f.x,y:n.y*c.y-s.scrollTop*(d?c.y:1)+u+f.y}},getDocumentElement:dv,getClippingRect:function(e){let{element:t,boundary:n,rootBoundary:r,strategy:i}=e,a=[...n===`clippingAncestors`?yv(t)?[]:by(t,this._c):[].concat(n),r],o=yy(t,a[0],i),s=o.top,c=o.right,l=o.bottom,u=o.left;for(let e=1;e<a.length;e++){let n=yy(t,a[e],i);s=u0(n.top,s),c=l0(n.right,c),l=l0(n.bottom,l),u=u0(n.left,u)}return{width:c-u,height:l-s,x:u,y:s}},getOffsetParent:wy,getElementRects:async function(e){let t=this.getOffsetParent||wy,n=await(0,this.getDimensions)(e.floating);return{reference:xy(e.reference,await t(e.floating),e.strategy,e.floating),floating:{x:0,y:0,width:n.width,height:n.height}}},getClientRects:function(e){return e.getClientRects?Array.from(e.getClientRects()):[]},getDimensions:function(e){let{width:t,height:n}=sy(e);return{width:t,height:n}},getScale:ly,isElement:pv,isRTL:function(e){return ty(e).direction===`rtl`}};function Ey(e,t){return e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height}function e2(e,t,n){let r=null,i,a=dv(e);function o(){var e;clearTimeout(i),(e=r)==null||e.disconnect(),r=null}function s(n,c){n===void 0&&(n=!1),c===void 0&&(c=1),o();let l=e.getBoundingClientRect(),{left:u,top:d,width:f,height:p}=l;if(n||t(),!f||!p)return;let m=f0(d),h=f0(a.clientWidth-(u+f)),g=f0(a.clientHeight-(d+p)),_=f0(u),v={rootMargin:-m+`px `+-h+`px `+-g+`px `+-_+`px`,threshold:h0(0,c,1)||1},y=!0;function b(t){let n=t[0].intersectionRatio;if(!Ey(l,e.getBoundingClientRect()))return s();if(n!==c){if(!y)return s();n?s(!1,n):i=setTimeout(()=>{s(!1,1e-7)},1e3)}y=!1}try{r=new IntersectionObserver(b,{...v,root:a.ownerDocument})}catch{r=new IntersectionObserver(b,v)}r.observe(e)}let c=uv(e),l=()=>s(n);return c.addEventListener(`resize`,l),s(!0),()=>{c.removeEventListener(`resize`,l),o()}}function t2(e,t,n,r){r===void 0&&(r={});let{ancestorScroll:i=!0,ancestorResize:a=!0,elementResize:o=typeof ResizeObserver==`function`,layoutShift:s=typeof IntersectionObserver==`function`,animationFrame:c=!1}=r,l=cy(e),u=i||a?[...l?ay(l):[],...t?ay(t):[]]:[];u.forEach(e=>{i&&e.addEventListener(`scroll`,n),a&&e.addEventListener(`resize`,n)});let d=l&&s?e2(l,n,a):null,f=-1,p=null,m=-1,h=-1,g=!1;o&&(p=new ResizeObserver(e=>{let r=!1,i=!1;e.forEach(e=>{let{target:n,contentRect:a}=e;if(n!==t){r=!0,i=!0;return}g&&(g=!1,r=!0);let{width:o,height:s}=a;(o!==m||s!==h)&&(r=!0),m=o,h=s}),r&&(p&&t&&(p.unobserve(t),cancelAnimationFrame(f),f=requestAnimationFrame(()=>{var e;(e=p)==null||e.observe(t)}),g=i),n())}),l&&!c&&p.observe(l),t&&p.observe(t));let _,v=null,y=!1;c&&b();function b(){let t=fy(e);v&&!Ey(v,t)&&n(),v=t,y||(_=requestAnimationFrame(b))}return n(),()=>{var e;u.forEach(e=>{i&&e.removeEventListener(`scroll`,n),a&&e.removeEventListener(`resize`,n)}),d?.(),(e=p)==null||e.disconnect(),p=null,c&&(y=!0,cancelAnimationFrame(_))}}var n2=ov,r2=sv,i2=rv,a2=(e,t,n)=>{let r=new Map,i=n??{},a={...Ty,...i.platform,_c:r};return nv(e,t,{...i,platform:a})};(function(){if(hu===void 0){hu=window;var e=Element.prototype,t=Node.prototype,n=Text.prototype;gu=da(t,`firstChild`).get,_u=da(t,`nextSibling`).get,ga(e)&&(e[_o]=void 0,e[go]=null,e[vo]=void 0,e.__e=void 0),ga(n)&&(n[yo]=void 0)}})(),typeof window<`u`&&((globalThis.__svelte??={}).v??=new Set).add(`5`);var o2=V(`<div class="sv-root svelte-19ouy8z"><!></div>`);function s2(e,t){tc(t,!0);function n(e,t,n,r){let i=e.length,a=[...e],o=(t+1)*r,s=1-(i-t)*r;a[t]=Math.max(o,Math.min(s,e[t]+n));for(let n=t-1;n>=0;n--)a[n]=Math.min(e[n],a[n+1]-r);for(let n=t+1;n<i;n++)a[n]=Math.max(e[n],a[n-1]+r);return a}let r=J(t,`orientation`,3,`horizontal`),i=J(t,`splits`,31,()=>fu([.5])),a=J(t,`onchange`,3,void 0),o=J(t,`minPanePx`,3,30),s=N(void 0),c=N(-1),l=[],u=[],d=[],f=0,p=M(()=>r()===`horizontal`);function m(e){if(z(c)<0)return;let t=z(s).getBoundingClientRect(),r=z(p)?t.width:t.height,a=z(p)?t.left:t.top,m=(z(p)?e.clientX:e.clientY)-f,h=l;for(let e of u){let t=(d[e]+m-a)/r;h=n(h,e,t-h[e],o()/r)}i(h)}function h(){let e=z(c)>=0;P(c,-1),window.removeEventListener(`mousemove`,m),window.removeEventListener(`mouseup`,h),e&&a()?.(i())}c0(()=>{window.removeEventListener(`mousemove`,m),window.removeEventListener(`mouseup`,h)});let g={beginDrag:function(e,t,n=!1){t.preventDefault(),u=Array.isArray(e)?e:[e],P(c,u[0],!0),f=z(p)?t.clientX:t.clientY,l=[...i()];let r=z(s).getBoundingClientRect();d=l.map(e=>(z(p)?r.left:r.top)+e*(z(p)?r.width:r.height)),n||(window.addEventListener(`mousemove`,m),window.addEventListener(`mouseup`,h))},setSplits:function(e){z(c)<0&&i([...e])},moveDrag:m,endDrag:h};var _=o2(),v=F(_);{let e=M(function(){return{splits:i(),paneCount:i().length+1,orientation:r(),dragging:z(c)>=0,dragIndex:z(c)}});__(v,()=>t.children,()=>z(e),()=>g)}j(_),T1(_,e=>P(s,e),()=>z(s)),H(e,_),nc()}var c2=new Map,l2=[],u2=null;function d2(e){let t=new Set(e.map(e=>e.getAttribute(`aria-orientation`))).size>1?`move`:e[0]?.getAttribute(`aria-orientation`)===`horizontal`?`col-resize`:`row-resize`;for(let e of l2)e.classList.remove(`sp-hover`),e.style.removeProperty(`cursor`);for(let n of e)n.classList.add(`sp-hover`),n.style.cursor=t;return l2=e,t}function f2(e){return c2.has(e.target)?document.elementsFromPoint(e.clientX,e.clientY).filter(e=>c2.has(e)):[]}function p2(e){if(!u2||e?.pointerId!==void 0&&e.pointerId!==u2.id)return;let t=u2;u2=null;for(let e of t.controllers.keys())e.endDrag();t.target.hasPointerCapture(t.id)&&t.target.releasePointerCapture(t.id),document.documentElement.classList.remove(`sp-resizing`),document.documentElement.style.removeProperty(`--sp-drag-cursor`),d2([])}var m2=[[`pointermove`,function(e){if(!u2)d2(f2(e));else if(e.pointerId===u2.id)for(let t of u2.controllers.keys())pl(()=>t.moveDrag(e))}],[`pointerdown`,function(e){if(u2||e.button!==0||!e.isPrimary)return;let t=f2(e).sort((e,t)=>e.parentElement===t.parentElement?c2.get(e).index-c2.get(t).index:e.parentElement.contains(t)?-1:t.parentElement.contains(e)?1:e.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);if(!t.length)return;let n=Map.groupBy(t.map(e=>c2.get(e)),({actions:e})=>e);u2={id:e.pointerId,target:e.target,controllers:n},document.documentElement.style.setProperty(`--sp-drag-cursor`,d2(t)),document.documentElement.classList.add(`sp-resizing`),e.target.setPointerCapture(e.pointerId);for(let[t,r]of n)t.beginDrag(r.map(e=>e.index),e,!0)}],[`pointerup`,p2],[`pointercancel`,p2],[`lostpointercapture`,p2],[`blur`,p2]];function h2(e,t){if(!c2.size)for(let e of m2)window.addEventListener(...e);return c2.set(e,t),{update(t){c2.set(e,t)},destroy(){if(u2?.controllers.has(c2.get(e).actions)&&p2(),d2(l2.filter(t=>t!==e)),c2.delete(e),!c2.size)for(let e of m2)window.removeEventListener(...e)}}}var g2=V(`<div class="sp-pane svelte-poqzle"><!></div>`),_2=V(`<div role="separator"></div>`),v2=V(`<div><!> <!></div>`);function y2(e,t){tc(t,!0);function n(e,t,n,r=!1){let i=e*t;return n>0?r?t-Math.round((t-i)/n)*n:1+Math.round((i-1)/n)*n:Math.round(i)}function r(e,t,r,i,a=0,o=!1){let s=e.orientation===`horizontal`?r:i,c=t===0?0:n(function(e,t){return t===0?0:e[t-1]}(e.splits,t),s,a,o),l=t===e.splits.length?s:n(function(e,t){return t===e.length?1:e[t]}(e.splits,t),s,a,o),u=t===0?`0px`:`var(--sp-pane-overlap, 0px)`;return e.orientation===`horizontal`?`left:calc(${c}px - ${u});width:calc(${l-c}px + ${u});top:0;bottom:0;`:`top:calc(${c}px - ${u});height:calc(${l-c}px + ${u});left:0;right:0;`}function i(e,t,r,i,a=0,o=!1){let s=e.orientation===`horizontal`?r:i,c=n(e.splits[t],s,a,o);return e.orientation===`horizontal`?`left:${c}px`:`top:${c}px`}let a=J(t,`orientation`,3,`horizontal`),o=J(t,`splits`,31,()=>fu([.5])),s=J(t,`onchange`,3,void 0),c=J(t,`minPanePx`,3,void 0),l=J(t,`snapFrom`,3,`start`),u=N(0),d=N(0),f=N(void 0),p=M(()=>z(f)&&z(u)?parseFloat(getComputedStyle(z(f)).getPropertyValue(`--toolbar-height`))-1:0);s2(e,{get orientation(){return a()},get onchange(){return s()},get minPanePx(){return c()},get splits(){return o()},set splits(e){o(e)},children:(e,n=ya,a=ya)=>{var o=v2(),s=F(o);u_(s,17,()=>Array(n().paneCount),n_,(e,i,a)=>{var o=g2();__(F(o),()=>t.children,()=>a,()=>n().paneCount),j(o),R(e=>S_(o,e),[()=>r(n(),a,z(u),z(d),z(p),l()===`end`)]),H(e,o)}),u_(L(s,2),17,()=>n().splits,n_,(e,t,r)=>{var o=_2();b_(o,()=>uh(h2,()=>({actions:a(),index:r}))),R(e=>{G(o,1,W([`sp-handle`,{"sp-active":n().dragIndex===r}]),`svelte-poqzle`),S_(o,e),K(o,`aria-orientation`,n().orientation)},[()=>i(n(),r,z(u),z(d),z(p),l()===`end`)]),H(e,o)}),j(o),T1(o,e=>P(f,e),()=>z(f)),R(()=>G(o,1,W([`sp-layout`,{"sp-horizontal":n().orientation===`horizontal`,"sp-vertical":n().orientation===`vertical`,"sp-dragging":n().dragging}]),`svelte-poqzle`)),C1(o,`clientWidth`,e=>P(u,e)),C1(o,`clientHeight`,e=>P(d,e)),H(e,o)},$$slots:{default:!0}}),nc()}hs=!0;var b2={xmlns:`http://www.w3.org/2000/svg`,width:24,height:24,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,"stroke-width":2,"stroke-linecap":`round`,"stroke-linejoin":`round`},x2=e=>{for(let t in e)if(t.startsWith(`aria-`)||t===`role`||t===`title`)return!0;return!1},S2=(...e)=>e.filter((e,t,n)=>!!e&&e.trim()!==``&&n.indexOf(e)===t).join(` `).trim(),C2=lg(`<svg><!><!></svg>`);function w2(e,t){let n=i0(t,[`children`,`$$slots`,`$$events`,`$$legacy`]),r=i0(n,[`name`,`color`,`size`,`strokeWidth`,`absoluteStrokeWidth`,`iconNode`]);tc(t,!1);let i=J(t,`name`,8,void 0),a=J(t,`color`,8,`currentColor`),o=J(t,`size`,8,24),s=J(t,`strokeWidth`,8,2),c=J(t,`absoluteStrokeWidth`,8,!1),l=J(t,`iconNode`,24,()=>[]);E1();var u=C2();h1(u,(e,t,n)=>({...b2,...e,...r,width:o(),height:o(),stroke:a(),"stroke-width":t,class:n}),[()=>x2(r)?void 0:{"aria-hidden":`true`},()=>(ch(c()),ch(s()),ch(o()),sh(()=>c()?Number(s())*24/Number(o()):s())),()=>(ch(S2),ch(i()),ch(n),sh(()=>S2(`lucide-icon`,`lucide`,i()?`lucide-${i()}`:``,n.class)))]);var d=F(u);u_(d,1,l,n_,(e,t)=>{let n=lc(()=>Ca(z(t),2)),r=()=>z(n)[0],i=()=>z(n)[1];var a=dg();y_(Su(a),r,!0,(e,t)=>{h1(e,()=>({...i()}))}),H(e,a)}),g_(L(d),t,`default`,{},null),j(u),H(e,u),nc()}function T2(e,t){let n=i0(t,[`children`,`$$slots`,`$$events`,`$$legacy`]),r=[[`path`,{d:`m6 9 6 6 6-6`}]];w2(e,o0({name:`chevron-down`},()=>n,{get iconNode(){return r},children:(e,n)=>{var r=dg();g_(Su(r),t,`default`,{},null),H(e,r)},$$slots:{default:!0}}))}var E2=V(`<span> </span> <!>`,1),e4=V(`<div class="dd-header svelte-t4cw7p"><!></div>`),t4=V(`<li role="option" tabindex="-1"><!></li>`),n4=V(`<div class="dd-footer svelte-t4cw7p"><!></div>`),r4=V(`<div class="dd-menu theme-dialog theme-menu svelte-t4cw7p"><!> <ul class="dd-list svelte-t4cw7p" role="listbox"></ul> <!></div>`),i4=V(`<div class="dd svelte-t4cw7p"><button type="button" aria-haspopup="listbox"><!></button> <!></div>`);function a4(e,t){tc(t,!0);function n(e,t){for(let n=0;n<e.length;n++)if(e[n].value===t)return n;return-1}function r(e,t){return(e%t+t)%t}let i=J(t,`items`,19,()=>[]),a=J(t,`value`,15,void 0),o=J(t,`placeholder`,3,`Select…`),s=J(t,`id`,3,void 0),c=J(t,`ariaLabel`,3,void 0),l=J(t,`open`,15,!1),u=J(t,`onchange`,3,void 0),d=N(-1),f,p=M(()=>i()[n(i(),a())]);function m(){l(!0),P(d,Math.max(0,n(i(),a())),!0)}function h(e=!1){l(!1),P(d,-1),e&&f?.querySelector(`.dd-trigger`).focus({preventScroll:!0})}function g(e){let t=i()[e];t&&!t.disabled&&(a(t.value),u()?.(t.value),h(!0))}function _(e){if(!i().length)return;let t=z(d)<0?0:r(z(d)+e,i().length);for(let n=0;n<i().length;n++){if(!i()[t].disabled){P(d,t,!0);return}t=r(t+e,i().length)}}function v(e){l()&&f&&!f.contains(e.target)&&h()}let y=[];nf(()=>{let e=i(),t=sh(()=>y[z(d)]);y=e,l()&&P(d,Math.max(0,n(e,t&&e.some(e=>e.value===t.value)?t.value:a())),!0)}),nf(()=>{if(!l()||z(d)<0)return;let e=f?.querySelector(`.dd-list`),t=e?.children[z(d)];if(!t)return;let n=t.getBoundingClientRect(),r=e.getBoundingClientRect();n.top<r.top?e.scrollTop-=r.top-n.top:n.bottom>r.bottom&&(e.scrollTop+=n.bottom-r.bottom)}),nf(()=>{if(l())return document.addEventListener(`pointerdown`,v,!0),()=>document.removeEventListener(`pointerdown`,v,!0)});var b=i4(),x=F(b),S=F(x),C=e=>{var n=dg();__(Su(n),()=>t.trigger,()=>z(p)),H(e,n)},w=e=>{var t=E2(),n=Su(t),r=I(n,!0);T2(L(n,2),{class:`dd-caret`,size:14,"aria-hidden":`true`}),R(()=>{G(n,1,W([`dd-trigger-label`,{"dd-placeholder":!z(p)}]),`svelte-t4cw7p`),U(r,z(p)?.label??o())}),H(e,t)};yg(S,e=>{t.trigger?e(C):e(w,-1)}),j(x);var T=L(x,2),E=e=>{var n=r4(),r=F(n),o=e=>{var n=e4();__(F(n),()=>t.header),j(n),H(e,n)};yg(r,e=>{t.header&&e(o)});var l=L(r,2);u_(l,21,i,n_,(e,n,r)=>{var i=t4(),o=F(i),s=e=>{var i=dg();__(Su(i),()=>t.item,()=>z(n),()=>r===z(d)),H(e,i)},c=e=>{var t=ug();R(()=>U(t,z(n).label)),H(e,t)};yg(o,e=>{t.item?e(s):e(c,-1)}),j(i),R(()=>{G(i,1,W([`dd-item`,{"dd-active":r===z(d),"dd-selected":z(n).value===a(),"dd-disabled":z(n).disabled}]),`svelte-t4cw7p`),K(i,`aria-selected`,z(n).value===a()),K(i,`aria-disabled`,z(n).disabled||void 0)}),B(`click`,i,()=>g(r)),Th(`pointerenter`,i,()=>!z(n).disabled&&P(d,r,!0)),H(e,i)}),j(l);var u=L(l,2),f=e=>{var n=n4();__(F(n),()=>t.footer),j(n),H(e,n)};yg(u,e=>{t.footer&&e(f)}),j(n),R(()=>{K(l,`id`,s()?`${s()}-options`:void 0),K(l,`aria-label`,c())}),H(e,n)};yg(T,e=>{l()&&e(E)}),j(b),T1(b,e=>f=e,()=>f),R(()=>{K(x,`id`,s()),K(x,`aria-label`,c()),G(x,1,W([`dd-trigger theme-control`,{"dd-open":l()}]),`svelte-t4cw7p`),K(x,`aria-expanded`,l()),K(x,`aria-controls`,l()&&s()?`${s()}-options`:void 0)}),B(`keydown`,b,function(e){if(!(e.target instanceof HTMLInputElement&&[`Home`,`End`].includes(e.key))){if(!l())(e.key===`ArrowDown`||e.key===`ArrowUp`||e.key===`Enter`||e.key===` `)&&(e.preventDefault(),m());else switch(e.key){case`Escape`:e.preventDefault(),h(!0);break;case`Tab`:h();break;case`ArrowDown`:e.preventDefault(),_(1);break;case`ArrowUp`:e.preventDefault(),_(-1);break;case`Home`:e.preventDefault(),P(d,0),_(0);break;case`End`:e.preventDefault(),P(d,i().length-1),_(0);break;case`Enter`:e.preventDefault(),z(d)>=0&&g(z(d))}}}),B(`click`,x,function(){l()?h():m()}),H(e,b),nc()}Eh([`keydown`,`click`]);function o4(e,t={}){let n=t.min??1,r=()=>{let t=getComputedStyle(document.documentElement),r=document.createElement(`div`);r.style.cssText=`position:absolute;visibility:hidden;width:var(--toolbar-height);height:var(--line-width)`,document.body.append(r);let{width:i,height:a}=r.getBoundingClientRect();r.remove(),e.style.flex=`none`,e.style.width=`max-content`;let o=e.getBoundingClientRect().width,s=Math.max(n,Math.ceil((o-a)/(i-a)-.001));return e.style.width=`calc(${s} * var(--toolbar-step) + var(--line-width))`,e.dataset.squares=String(s),t},i=new MutationObserver(r);return i.observe(e,{childList:!0,characterData:!0,subtree:!0}),addEventListener(`resize`,r),document.fonts?.ready.then(r),r(),{update(e={}){n=e.min??1,r()},destroy(){i.disconnect(),removeEventListener(`resize`,r)}}}var s4=V(`<button class="theme-control" type="button"> </button>`),c4=V(`<footer class="joined-controls svelte-1q557f"><!><!><span class="gap svelte-1q557f"></span><!></footer>`),l4=V(`<dialog><div class="body svelte-1q557f"><!></div> <!></dialog>`);function u4(e,t){tc(t,!0);let n=J(t,`class`,3,``),r=J(t,`cancel`,3,`Cancel`),i=J(t,`onclose`,3,()=>{}),a,o=()=>a.close();var s={open:function(){a.open||(a.style.setProperty(`--modal-viewport-height`,`${innerHeight}px`),a.showModal()),(a.querySelector(`.body :is(input, textarea)`)??a.querySelector(`footer button:last-of-type`))?.focus()},close:o},c=l4(),l=F(c);__(F(l),()=>t.children),j(l);var u=L(l,2),d=e=>{var n=c4(),i=F(n),a=e=>{var t=s4(),n=I(t,!0);b_(t,()=>uh(o4,()=>({min:2}))),R(()=>U(n,r())),B(`click`,t,o),H(e,t)};yg(i,e=>{r()&&e(a)});var s=L(i);__(s,()=>t.start??ya),__(L(s,2),()=>t.actions??ya),j(n),H(e,n)};return yg(u,e=>{(t.actions||r())&&e(d)}),j(c),T1(c,e=>a=e,()=>a),R(()=>{G(c,1,`modal theme-dialog ${n()??``}`,`svelte-1q557f`),K(c,`aria-label`,t.title)}),Th(`close`,c,function(...e){i()?.apply(this,e)}),B(`click`,c,function(e){let t=a.getBoundingClientRect();e.detail&&(e.clientX<t.left||e.clientX>t.right||e.clientY<t.top||e.clientY>t.bottom)&&o()}),Th(`keydown`,c,function(e){e.key===`Escape`&&(e.preventDefault(),e.stopPropagation(),o())},!0),H(e,c),nc(s)}Eh([`click`]);var d4=fu({current:null}),f4=(e,t,n)=>new Promise(r=>{d4.current={title:e,text:t,choices:n,resolve:r}}),p4=V(`<button type="button"> </button>`),m4=V(`<p class="svelte-3xzse7"> </p>`);function h4(e,t){tc(t,!0);let n=(e,t)=>{let n=()=>(t?.()).value,a=()=>(t?.()).label;var o=p4(),s=I(o,!0);R(e=>{G(o,1,e),f1(o,n()),U(s,a())},[()=>W([`theme-control`,{"theme-primary primary":n()===d4.current.choices.at(-1).value}])]),B(`click`,o,()=>{i=n(),z(r).close()}),H(e,o)},r=N(void 0),i=null;nf(()=>{d4.current&&(i=null,nh().then(()=>z(r).open()))});function a(){let{resolve:e}=d4.current;d4.current=null,e(i)}var o=dg(),s=Su(o),c=e=>{T1(u4(e,{get title(){return d4.current.title},class:`fit`,cancel:null,onclose:a,start:e=>{var t=dg();u_(Su(t),17,()=>d4.current.choices.filter(({value:e})=>e===`cancel`),n_,(e,t)=>{n(e,()=>z(t))}),H(e,t)},actions:e=>{var t=dg();u_(Su(t),17,()=>d4.current.choices.filter(({value:e})=>e!==`cancel`),n_,(e,t)=>{n(e,()=>z(t))}),H(e,t)},children:(e,t)=>{var n=m4(),r=I(n,!0);R(()=>U(r,d4.current.text)),H(e,n)},$$slots:{start:!0,actions:!0,default:!0}}),e=>P(r,e,!0),()=>z(r))};yg(s,e=>{d4.current&&e(c)}),H(e,o),nc()}Eh([`click`]);var g4=`FLOE-8`,_4=[`square`,`pulse 25%`,`pulse 12%`,`triangle`,`saw`,`sine`,`noise`,`FM bell`],v4=[`SQR`,`P25`,`P12`,`TRI`,`SAW`,`SIN`,`NOI`,`BEL`],y4=[`none`,`slide`,`vibrato`,`drop`,`swell`,`fade`,`trill`,`echo`],b4={A:`arpeggio`,U:`slide up`,D:`slide down`,P:`portamento`,V:`vibrato`,F:`volume slide`,C:`cut`,T:`tempo`},x4=[`left`,`right`,`up`,`down`,`A`,`B`,`X`,`Y`],S4=[{name:`night`,rgb:[11,13,23]},{name:`navy`,rgb:[31,42,74]},{name:`plum`,rgb:[90,46,107]},{name:`pine`,rgb:[29,107,90]},{name:`rust`,rgb:[138,75,46]},{name:`slate`,rgb:[91,97,112]},{name:`frost`,rgb:[180,188,203]},{name:`snow`,rgb:[244,241,232]},{name:`red`,rgb:[226,67,75]},{name:`orange`,rgb:[242,147,58]},{name:`yellow`,rgb:[247,216,74]},{name:`green`,rgb:[92,201,94]},{name:`sky`,rgb:[63,167,232]},{name:`lavender`,rgb:[132,118,216]},{name:`pink`,rgb:[240,143,176]},{name:`peach`,rgb:[242,201,160]}];function C4(){return S4.map(({rgb:e})=>`#`+e.map(e=>e.toString(16).padStart(2,`0`)).join(``))}function w4(e){if(e===0)return`...`;if(e===97)return`===`;let t=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`],n=e-1;return t[n%12]+(1+Math.floor(n/12))}function T4(e){if(e===`...`||e===`---`)return 0;if(e===`===`)return 97;let t=[`C-`,`C#`,`D-`,`D#`,`E-`,`F-`,`F#`,`G-`,`G#`,`A-`,`A#`,`B-`].indexOf(e.slice(0,2).toUpperCase()),n=Number(e[2]);if(t<0||!(n>=1&&n<=8))throw Error(`Bad note name "${e}"`);return(n-1)*12+t+1}function E4(e){return 440*2**((e-69)/12)}var e3=1,t3=144,n3=`#`,r3=[`...`,`###`,`#.#`,`###`,`...`],i3={"←":128,"→":129,"↑":130,"↓":131,"Ⓐ":132,"Ⓑ":133,"Ⓧ":134,"Ⓨ":135,"♥":136,"★":137,"♪":138,"☠":139,"◆":140,"▒":142,"█":143};function a3(e){let t=0;for(let n=0;n<e.length;n++)e[n]===n3&&(t|=1<<n);return t}var o3=function(e){let t=new Map,n=e.trim().split(/\n\s*\n/);for(let e of n){let[n,...r]=e.split(`
`),i=n.trim().split(/\s+/);if(r.length!==5)throw Error(`Font block "${n.trim()}" has ${r.length} rows, expected 5`);let a=r.map(e=>e.trim().split(/\s+/));i.forEach((e,n)=>{let r=e.length===1?e.codePointAt(0):Number(e),i=a.map(e=>e[n]),o=i[0]?.length;if(!Number.isInteger(r)||i.some(e=>e===void 0||e.length!==o))throw Error(`Font glyph "${e}" is malformed: ${JSON.stringify(i)}`);t.set(r,i)})}return t}(`
32  !   "   #   $   %   &   '   (   )   *   +   ,   -   .   /
... .#. #.# #.# .## #.# .#. .#. ..# #.. ... ... ... ... ... ..#
... .#. #.# ### ##. ..# #.# .#. .#. .#. #.# .#. ... ... ... ..#
... .#. ... #.# .#. .#. .#. ... .#. .#. .#. ### ... ### ... .#.
... ... ... ### .## #.. #.# ... .#. .#. #.# .#. .#. ... ... #..
... .#. ... #.# ##. #.# .## ... ..# #.. ... ... #.. ... .#. #..

0   1   2   3   4   5   6   7   8   9   :   ;   <   =   >   ?
### .#. .#. ##. #.# ### .## ### ### ### ... ... ..# ... #.. ##.
#.# ##. #.# ..# #.# #.. #.. ..# #.# #.# .#. .#. .#. ### .#. ..#
#.# .#. ..# .#. ### ##. ### ..# ### ### ... ... #.. ... ..# .#.
#.# .#. .#. ..# ..# ..# #.# .#. #.# ..# .#. .#. .#. ### .#. ...
### ### ### ##. ..# ##. ### .#. ### ##. ... #.. ..# ... #.. .#.

@   A   B   C   D   E   F   G   H   I   J   K   L   M   N   O
.#. .#. ##. .## ##. ### ### .## #.# ### ..# #.# #.. #.# ##. .#.
#.# #.# #.# #.. #.# #.. #.. #.. #.# .#. ..# #.# #.. ### #.# #.#
### ### ##. #.. #.# ##. ##. #.# ### .#. ..# ##. #.. ### #.# #.#
#.. #.# #.# #.. #.# #.. #.. #.# #.# .#. #.# #.# #.. #.# #.# #.#
.## #.# ##. .## ##. ### #.. .## #.# ### .#. #.# ### #.# #.# .#.

P   Q   R   S   T   U   V   W   X   Y   Z   [   \\   ]   ^   _
##. .#. ##. .## ### #.# #.# #.# #.# #.# ### ##. #.. .## .#. ...
#.# #.# #.# #.. .#. #.# #.# #.# #.# #.# ..# #.. #.. ..# #.# ...
##. #.# ##. .#. .#. #.# #.# ### .#. .#. .#. #.. .#. ..# ... ...
#.. ##. #.# ..# .#. #.# #.# ### #.# .#. #.. #.. ..# ..# ... ...
#.. .## #.# ##. .#. ### .#. #.# #.# .#. ### ##. ..# .## ... ###

\`   a   b   c   d   e   f   g   h   i   j   k   l   m   n   o
#.. ... #.. ... ..# ... .## ... #.. .#. ..# #.. ##. ... ... ...
.#. ##. #.. ... ..# .#. .#. .## #.. ... ... #.. .#. ... ... ...
... .## ##. .## .## #.# ### #.# ##. ##. .## #.# .#. ##. ##. .#.
... #.# #.# #.. #.# ##. .#. .## #.# .#. ..# ##. .#. ### #.# #.#
... .## ##. .## .## .## .#. ##. #.# .## ##. #.# .## #.# #.# .#.

p   q   r   s   t   u   v   w   x   y   z   {   |   }   ~
... ... ... ... ... ... ... ... ... ... ... .## .#. ##. ...
##. .## ... .## .#. ... ... ... ... #.# ### .#. .#. .#. ...
#.# #.# .## #.. ### #.# #.# #.# #.# #.# ..# ##. .#. .## ##.
##. .## #.. .## .#. #.# #.# ### .#. .## .#. .#. .#. .#. .##
#.. ..# #.. ##. .## .## .#. ### #.# ##. ### .## .#. ##. ...

128   129   130   131   132   133   134   135
..#.. ..#.. ..#.. ..#.. ##### ##### ##### #####
.#... ...#. .###. ..#.. ##.## #..## #.#.# #.#.#
##### ##### #.#.# #.#.# #...# #...# ##.## ##.##
.#... ...#. ..#.. .###. #.#.# #..## #.#.# ##.##
..#.. ..#.. ..#.. ..#.. ##### ##### ##### #####

136   137   138   139   140   141   142   143
.#.#. ..#.. ..##. .###. ..#.. .###. #.#.# #####
##### ##### ..#.# ##### .###. #.#.# .#.#. #####
##### .###. ..#.. #.#.# ##.## #...# #.#.# #####
.###. .#.#. ###.. ##### .###. #...# .#.#. #####
..#.. #...# ##... .#.#. ..#.. .#.#. #.#.# #####
`),s3=new Uint8Array(t3),c3=new Uint8Array(720);for(let[e,t]of o3){if(e>=t3)throw Error(`Font glyph code ${e} is past the font table (${t3} codes)`);s3[e]=t[0].length,t.forEach((t,n)=>{c3[e*5+n]=a3(t)})}var l3=r3.map(a3),u3=r3[0].length;function d3(e){return i3[e]??e.codePointAt(0)}function f3(e){return e>=0&&e<t3&&s3[e]>0}function p3(e){return f3(e)?s3[e]:u3}function m3(e){return p3(e)+e3}function h3(e,t){return f3(e)?c3[e*5+t]:l3[t]}function g3(e){let t=0;for(let n of e)t+=m3(d3(n));return Math.max(0,t-e3)}function _3(e){return Math.max(...String(e).split(`
`).map(g3))}function v3(e,t,n,r,i){let a=String(t),o=n,s=r;for(let t of a){if(t===`
`){o=n,s+=6;continue}let r=d3(t),a=p3(r);for(let t=0;t<5;t++){let n=h3(r,t);for(let r=0;r<a;r++)n&1<<r&&e(o+r,s+t,i)}o+=a+e3}return _3(a)}var y3=4,b3=class{constructor(e){this.memory=e,this.screen=new Uint8Array(19200),this.reset()}reset(){this.camX=0,this.camY=0,this.clipX0=0,this.clipY0=0,this.clipX1=160,this.clipY1=120,this.drawPal=Uint8Array.from({length:16},(e,t)=>t),this.screenPal=Uint8Array.from({length:16},(e,t)=>t),this.transparent=new Uint8Array(16),this.transparent[0]=1,this.pattern=0,this.patternAlt=-1}pix(e,t,n){if(e=Math.floor(e)-this.camX,t=Math.floor(t)-this.camY,!(e<this.clipX0||t<this.clipY0||e>=this.clipX1||t>=this.clipY1)){if(this.pattern&&this.pattern>>t%y3*y3+e%y3&1){if(this.patternAlt<0)return;n=this.patternAlt}this.screen[t*160+e]=this.drawPal[n&15]}}pget(e,t){return e=Math.floor(e)-this.camX,t=Math.floor(t)-this.camY,e<0||t<0||e>=160||t>=120?0:this.screen[t*160+e]}cls(e=0){this.screen.fill(e&15)}hspan(e,t,n,r){t<e&&([e,t]=[t,e]);for(let i=Math.ceil(e);i<=t;i++)this.pix(i,n,r)}line(e,t,n,r,i){e=Math.floor(e),t=Math.floor(t),n=Math.floor(n),r=Math.floor(r);let a=Math.abs(n-e),o=-Math.abs(r-t),s=e<n?1:-1,c=t<r?1:-1,l=a+o;for(;;){if(this.pix(e,t,i),e===n&&t===r)return;let u=2*l;u>=o&&(l+=o,e+=s),u<=a&&(l+=a,t+=c)}}rect(e,t,n,r,i){if(!(n<=0||r<=0)){e=Math.floor(e),t=Math.floor(t),n=Math.floor(n),r=Math.floor(r),this.hspan(e,e+n-1,t,i),r>1&&this.hspan(e,e+n-1,t+r-1,i);for(let a=t+1;a<t+r-1;a++)this.pix(e,a,i),n>1&&this.pix(e+n-1,a,i)}}rectf(e,t,n,r,i){e=Math.floor(e),t=Math.floor(t),n=Math.floor(n),r=Math.floor(r);for(let a=t;a<t+r;a++)this.hspan(e,e+n-1,a,i)}oval(e,t,n,r,i,a=!1){e=Math.floor(e),t=Math.floor(t),n=Math.max(0,Math.floor(n)),r=Math.max(0,Math.floor(r));let o=e=>r===0?n:Math.floor(n*Math.sqrt(Math.max(0,1-e*e/((r+.5)*(r+.5)))));for(let n=-r;n<=r;n++){let s=o(n);if(a){this.hspan(e-s,e+s,t+n,i);continue}let c=Math.abs(n)===r?0:Math.min(s,o(Math.abs(n)+1)+1);for(let r=c;r<=s;r++)this.pix(e-r,t+n,i),r&&this.pix(e+r,t+n,i)}}circ(e,t,n,r){this.oval(e,t,n,n,r,!1)}circf(e,t,n,r){this.oval(e,t,n,n,r,!0)}tri(e,t,n,r,i,a,o){this.line(e,t,n,r,o),this.line(n,r,i,a,o),this.line(i,a,e,t,o)}trif(e,t,n,r,i,a,o){let[[s,c],[l,u],[d,f]]=[[e,t],[n,r],[i,a]].sort((e,t)=>e[1]-t[1]),p=(e,t,n,r,i)=>r===t?e:e+(n-e)*(i-t)/(r-t);for(let e=Math.ceil(c-.5);e<=Math.floor(f-.5);e++){let t=e+.5,n=p(s,c,d,f,t),r=t<u?p(s,c,l,u,t):p(l,u,d,f,t);this.hspan(Math.ceil(Math.min(n,r)-.5),Math.ceil(Math.max(n,r)-.5)-1,e,o)}}text(e,t,n,r=7,i=1){return i=Math.max(1,Math.floor(i)),v3(i===1?(e,t,n)=>this.pix(e,t,n):(e,r,a)=>this.rectf(t+(e-t)*i,n+(r-n)*i,i,i,a),String(e),Math.floor(t),Math.floor(n),r)*i}textWidth(e,t=1){return _3(String(e))*Math.max(1,Math.floor(t))}sspr(e,t,n,r,i,a,o=n,s=r,c=!1,l=!1){if(e=Math.floor(e),t=Math.floor(t),i=Math.floor(i),a=Math.floor(a),o=Math.floor(o),s=Math.floor(s),o<=0||s<=0)return;let u=this.memory.gfx;for(let d=0;d<s;d++){let f=Math.floor((l?s-1-d:d)*r/s)+t;if(!(f<0||f>=128))for(let t=0;t<o;t++){let r=Math.floor((c?o-1-t:t)*n/o)+e;if(r<0||r>=128)continue;let s=u[f*128+r];this.transparent[s]||this.pixSolid(i+t,a+d,s)}}}pixSolid(e,t,n){e-=this.camX,t-=this.camY,e<this.clipX0||t<this.clipY0||e>=this.clipX1||t>=this.clipY1||(this.screen[t*160+e]=this.drawPal[n])}spr(e,t,n,r=1,i=1,a=!1,o=!1,s=1){e=Math.floor(e);let c=e%16*8,l=Math.floor(e/16)*8;this.sspr(c,l,r*8,i*8,t,n,r*8*s,i*8*s,a,o)}map(e=0,t=0,n=0,r=0,i=128,a=64,o=0){e=Math.floor(e),t=Math.floor(t),n=Math.floor(n),r=Math.floor(r);let s=Math.max(0,Math.floor((this.clipX0+this.camX-n)/8)),c=Math.min(i,Math.ceil((this.clipX1+this.camX-n)/8)),l=Math.max(0,Math.floor((this.clipY0+this.camY-r)/8)),u=Math.min(a,Math.ceil((this.clipY1+this.camY-r)/8));for(let i=l;i<u;i++){let a=t+i;if(!(a<0||a>=64))for(let t=s;t<c;t++){let s=e+t;if(s<0||s>=128)continue;let c=this.memory.map[a*128+s];!c||o&&!(this.memory.flags[c]&o)||this.spr(c,n+t*8,r+i*8)}}}mget(e,t){return e=Math.floor(e),t=Math.floor(t),e<0||t<0||e>=128||t>=64?0:this.memory.map[t*128+e]}mset(e,t,n){e=Math.floor(e),t=Math.floor(t),e>=0&&t>=0&&e<128&&t<64&&(this.memory.map[t*128+e]=n&255)}sget(e,t){return e=Math.floor(e),t=Math.floor(t),e<0||t<0||e>=128||t>=128?0:this.memory.gfx[t*128+e]}sset(e,t,n){e=Math.floor(e),t=Math.floor(t),e>=0&&t>=0&&e<128&&t<128&&(this.memory.gfx[t*128+e]=n&15)}fget(e,t){let n=this.memory.flags[e&255];return t===void 0?n:!!(n>>t&1)}fset(e,t,n){e&=255,n===void 0?this.memory.flags[e]=t&255:this.memory.flags[e]=n?this.memory.flags[e]|1<<t:this.memory.flags[e]&~(1<<t)}camera(e=0,t=0){this.camX=Math.floor(e),this.camY=Math.floor(t)}clip(e,t,n,r){e===void 0?(this.clipX0=0,this.clipY0=0,this.clipX1=160,this.clipY1=120):(this.clipX0=Math.max(0,Math.floor(e)),this.clipY0=Math.max(0,Math.floor(t)),this.clipX1=Math.min(160,Math.floor(e+n)),this.clipY1=Math.min(120,Math.floor(t+r)))}pal(e,t){e===void 0?(this.drawPal.forEach((e,t)=>{this.drawPal[t]=t,this.screenPal[t]=t}),this.transparent.fill(0),this.transparent[0]=1):this.drawPal[e&15]=t&15}swap(e,t){e===void 0?this.screenPal.forEach((e,t)=>{this.screenPal[t]=t}):this.screenPal[e&15]=t&15}palt(e,t=!0){e===void 0?(this.transparent.fill(0),this.transparent[0]=1):this.transparent[e&15]=+!!t}dither(e=0,t=-1){this.pattern=e&65535,this.patternAlt=t}toRGBA(e){for(let t=0;t<this.screen.length;t++){let[n,r,i]=S4[this.screenPal[this.screen[t]]].rgb;e[t*4]=n,e[t*4+1]=r,e[t*4+2]=i,e[t*4+3]=255}}},{lua:x3,lauxlib:S3,lualib:C3,to_luastring:w3}=e(t(),1).default,T3=`cart`,E3=2e4,e6=3e3,t6=2**31,n6=`
local _rnd, _rndi, _emit = rnd, rndi, _trace
function rnd(n)
  if type(n) == "table" then return n[_rndi(1, #n)] end
  return _rnd(n)
end
function trace(...)
  local parts = table.pack(...)
  for i = 1, parts.n do parts[i] = tostring(parts[i]) end
  _emit(table.concat(parts, "  ", 1, parts.n))
end
print = trace
_trace = nil
`,r6=class extends Error{constructor(e,t=null,n=``){super(e),this.name=`CartError`,this.line=t,this.traceback=n}};function i6(e){let t=RegExp(`${T3}:(\\d+):`).exec(e);return t?Number(t[1]):null}var a6=new TextDecoder(`utf-8`,{fatal:!0});function o6(e){if(e.every(e=>e<128))return String.fromCharCode(...e);try{return a6.decode(e)}catch{return String.fromCharCode(...e)}}function s6(e,t){switch(x3.lua_type(e,t)){case x3.LUA_TNUMBER:return x3.lua_tonumber(e,t);case x3.LUA_TBOOLEAN:return x3.lua_toboolean(e,t);case x3.LUA_TSTRING:return o6(x3.lua_tolstring(e,t));case x3.LUA_TNIL:case x3.LUA_TNONE:return;default:return null}}function c6(e,t){t==null?x3.lua_pushnil(e):typeof t==`boolean`?x3.lua_pushboolean(e,t):typeof t==`number`?Number.isInteger(t)&&Math.abs(t)<t6?x3.lua_pushinteger(e,t):x3.lua_pushnumber(e,t):x3.lua_pushstring(e,w3(String(t)))}var l6=class{constructor(e){let t=this.L=S3.luaL_newstate();for(let[e,n]of[[`_G`,C3.luaopen_base],[`string`,C3.luaopen_string],[`table`,C3.luaopen_table],[`math`,C3.luaopen_math],[`utf8`,C3.luaopen_utf8],[`coroutine`,C3.luaopen_coroutine]])S3.luaL_requiref(t,w3(e),n,1),x3.lua_pop(t,1);for(let e of[`dofile`,`loadfile`])x3.lua_pushnil(t),x3.lua_setglobal(t,w3(e));for(let[t,n]of Object.entries(e))this.bind(t,n);this.deadline=1/0,x3.lua_sethook(t,()=>{performance.now()>this.deadline&&S3.luaL_error(t,w3(`stopped: one call ran over ${e6/1e3} s (an endless loop?)`))},x3.LUA_MASKCOUNT,E3),this.run(n6,`=prelude`)}bind(e,t){let n=this.L;x3.lua_pushjsfunction(n,()=>{let r=x3.lua_gettop(n),i=Array(r),a;for(let e=0;e<r;e++)i[e]=s6(n,e+1);try{a=t(...i)}catch(t){return S3.luaL_error(n,w3(`${e}: ${t.message}`))}return a===void 0?0:Array.isArray(a)?(a.forEach(e=>c6(n,e)),a.length):(c6(n,a),1)}),x3.lua_setglobal(n,w3(e))}raise(){let e=this.L,t=x3.lua_type(e,-1)===x3.LUA_TSTRING?x3.lua_tojsstring(e,-1):`error (not a string)`;x3.lua_pop(e,1);let[n,...r]=t.split(`
stack traceback:`);throw new r6(n,i6(n),r.join(``))}protectedCall(){let e=this.L;x3.lua_pushjsfunction(e,()=>{let t=x3.lua_type(e,1)===x3.LUA_TSTRING?x3.lua_tostring(e,1):w3(`error object is not a string`);return S3.luaL_traceback(e,e,t,1),1}),x3.lua_insert(e,-2);let t=x3.lua_gettop(e)-1;this.deadline=performance.now()+e6;let n=x3.lua_pcall(e,0,0,t);this.deadline=1/0,x3.lua_remove(e,t),n!==x3.LUA_OK&&this.raise()}run(e,t=`=cart`){let n=this.L;S3.luaL_loadbuffer(n,w3(e),null,w3(t))!==x3.LUA_OK&&this.raise(),this.protectedCall()}hasFunction(e){let t=this.L,n=x3.lua_getglobal(t,w3(e));return x3.lua_pop(t,1),n===x3.LUA_TFUNCTION}call(e){let t=this.L;return x3.lua_getglobal(t,w3(e))===x3.LUA_TFUNCTION?(this.protectedCall(),!0):(x3.lua_pop(t,1),!1)}close(){this.L=null}},u6=[{group:`Callbacks`,name:`init`,args:``,returns:``,help:`You define it. Runs once when the cart starts.`,example:`function init()
  x, y = 80, 60
end`,callback:!0},{group:`Callbacks`,name:`update`,args:``,returns:``,help:`You define it. Runs 60 times per second: move things here.`,example:`function update()
  if btn(1) then x = x + 1 end
end`,callback:!0},{group:`Callbacks`,name:`draw`,args:``,returns:``,help:`You define it. Runs after each update: draw the frame here.`,example:`function draw()
  cls(1)
  circf(x, y, 4, 10)
end`,callback:!0},{group:`Graphics`,name:`cls`,args:`[c]`,returns:``,help:`Clears the screen to colour c (default 0).`,example:`cls(1)`},{group:`Graphics`,name:`pix`,args:`x, y, c`,returns:``,help:`Sets one pixel.`,example:`pix(10, 20, 7)`},{group:`Graphics`,name:`pget`,args:`x, y`,returns:`c`,help:`Colour of a screen pixel.`,example:`if pget(x, y + 1) == 3 then on_grass = true end`},{group:`Graphics`,name:`line`,args:`x0, y0, x1, y1, c`,returns:``,help:`Draws a line.`,example:`line(0, 0, 159, 119, 8)`},{group:`Graphics`,name:`rect`,args:`x, y, w, h, c`,returns:``,help:`Rectangle outline, w by h pixels.`,example:`rect(4, 4, 20, 10, 7)`},{group:`Graphics`,name:`rectf`,args:`x, y, w, h, c`,returns:``,help:`Filled rectangle, w by h pixels.`,example:`rectf(0, 110, 160, 10, 3)`},{group:`Graphics`,name:`circ`,args:`x, y, r, c`,returns:``,help:`Circle outline of radius r.`,example:`circ(80, 60, 20, 12)`},{group:`Graphics`,name:`circf`,args:`x, y, r, c`,returns:``,help:`Filled circle of radius r.`,example:`circf(80, 60, 6, 10)`},{group:`Graphics`,name:`oval`,args:`x, y, rx, ry, c`,returns:``,help:`Ellipse outline with radii rx and ry.`,example:`oval(80, 60, 30, 12, 13)`},{group:`Graphics`,name:`ovalf`,args:`x, y, rx, ry, c`,returns:``,help:`Filled ellipse.`,example:`ovalf(80, 100, 40, 6, 1)`},{group:`Graphics`,name:`tri`,args:`x0, y0, x1, y1, x2, y2, c`,returns:``,help:`Triangle outline.`,example:`tri(80, 10, 60, 40, 100, 40, 9)`},{group:`Graphics`,name:`trif`,args:`x0, y0, x1, y1, x2, y2, c`,returns:``,help:`Filled triangle.`,example:`trif(80, 10, 60, 40, 100, 40, 9)`},{group:`Graphics`,name:`text`,args:`str, x, y, [c], [scale]`,returns:`width`,help:`Draws text in the 4x6 font; returns its width in pixels.`,example:`text("score " .. score, 2, 2, 7)`},{group:`Graphics`,name:`textw`,args:`str, [scale]`,returns:`width`,help:`Width of text in pixels, without drawing it.`,example:`text(msg, 80 - textw(msg) / 2, 56)`},{group:`Graphics`,name:`spr`,args:`n, x, y, [w], [h], [flipx], [flipy], [scale]`,returns:``,help:`Draws tile n (w by h tiles from it). Colour 0 is transparent.`,example:`spr(1, x, y, 1, 1, facing < 0)`},{group:`Graphics`,name:`sspr`,args:`sx, sy, sw, sh, dx, dy, [dw], [dh], [flipx], [flipy]`,returns:``,help:`Draws any region of the sprite sheet, stretched to dw by dh.`,example:`sspr(0, 8, 16, 16, 40, 30, 64, 64)`},{group:`Graphics`,name:`map`,args:`[cx], [cy], [sx], [sy], [cw], [ch], [layer]`,returns:``,help:`Draws map cells from (cx, cy) at screen (sx, sy). With layer, only tiles whose flags match.`,example:`map(0, 0, -camx % 8, 0, 21, 15)`},{group:`Graphics`,name:`camera`,args:`[x], [y]`,returns:``,help:`Offsets every later draw by -x, -y. No arguments resets.`,example:`camera(px - 80, 0)`},{group:`Graphics`,name:`clip`,args:`[x], [y], [w], [h]`,returns:``,help:`Draws only inside a screen rectangle. No arguments resets.`,example:`clip(10, 10, 140, 100)`},{group:`Graphics`,name:`pal`,args:`[a], [b]`,returns:``,help:`Draws colour a as colour b. No arguments resets all palettes.`,example:`pal(8, 12) spr(5, x, y) pal()`},{group:`Graphics`,name:`palt`,args:`[c], [transparent]`,returns:``,help:`Sets which colours spr and map skip. No arguments: only colour 0.`,example:`palt(0, false) palt(14, true)`},{group:`Graphics`,name:`swap`,args:`[a], [b]`,returns:``,help:`Shows colour a as b on the whole screen, for fades and flashes.`,example:`swap(7, 8)`},{group:`Graphics`,name:`dither`,args:`[pattern], [alt]`,returns:``,help:`4x4 fill pattern for shapes (16 bits); set bits draw alt, or nothing.`,example:`dither(0x5a5a) rectf(0, 0, 160, 120, 0) dither()`},{group:`Sprites and map`,name:`mget`,args:`x, y`,returns:`n`,help:`Tile number in a map cell.`,example:`if fget(mget(cx, cy), 0) then solid = true end`},{group:`Sprites and map`,name:`mset`,args:`x, y, n`,returns:``,help:`Sets a map cell to tile n.`,example:`mset(cx, cy, 0)`},{group:`Sprites and map`,name:`sget`,args:`x, y`,returns:`c`,help:`Colour of a sprite sheet pixel.`,example:`c = sget(8, 0)`},{group:`Sprites and map`,name:`sset`,args:`x, y, c`,returns:``,help:`Sets a sprite sheet pixel.`,example:`sset(8, 0, 10)`},{group:`Sprites and map`,name:`fget`,args:`n, [bit]`,returns:`flags`,help:`Flags of tile n, or one flag bit (0-7) as true/false.`,example:`if fget(tile, 0) then -- solid`},{group:`Sprites and map`,name:`fset`,args:`n, bit, value | n, flags`,returns:``,help:`Sets one flag bit of tile n, or all eight.`,example:`fset(12, 0, true)`},{group:`Input`,name:`btn`,args:`b, [player]`,returns:`down`,help:`Is button b held? 0 left, 1 right, 2 up, 3 down, 4 A, 5 B, 6 X, 7 Y.`,example:`if btn(0) then x = x - 1 end`},{group:`Input`,name:`btnp`,args:`b, [player]`,returns:`pressed`,help:`Was button b pressed this frame (repeats while held)?`,example:`if btnp(4) then jump() end`},{group:`Input`,name:`key`,args:`name`,returns:`down`,help:`Is a keyboard key held? Names like "a", "space", "shift".`,example:`if key("space") then fire() end`},{group:`Input`,name:`keyp`,args:`name`,returns:`pressed`,help:`Was a keyboard key pressed this frame?`,example:`if keyp("q") then note(60, 0, 20) end`},{group:`Input`,name:`mouse`,args:``,returns:`x, y, left, right, wheel`,help:`Pointer position on the screen, buttons, and wheel steps this frame.`,example:`mx, my, down = mouse()`},{group:`Sound`,name:`sfx`,args:`n, [channel], [offset]`,returns:``,help:`Plays sound effect n (-1 stops). Channel -1 picks a free one.`,example:`sfx(3)`},{group:`Sound`,name:`music`,args:`[n], [order]`,returns:``,help:`Plays song n from an order position. music(-1) or no argument stops.`,example:`music(0)`},{group:`Sound`,name:`note`,args:`midi, [instrument], [ticks], [channel]`,returns:``,help:`Plays one note on an instrument (ticks of 1/120 s; 0 holds).`,example:`note(60 + step, 2, 30)`},{group:`Sound`,name:`stop`,args:`[channel]`,returns:``,help:`Silences one channel, or all sound.`,example:`stop()`},{group:`Math`,name:`rnd`,args:`[n] | table`,returns:`value`,help:`Random number in [0, n) (default 1), or a random element of a table.`,example:`x = rnd(160)`},{group:`Math`,name:`rndi`,args:`a, b`,returns:`n`,help:`Random integer from a to b inclusive.`,example:`lane = rndi(1, 3)`},{group:`Math`,name:`seed`,args:`n`,returns:``,help:`Seeds the random generator, for repeatable levels.`,example:`seed(42)`},{group:`Math`,name:`flr`,args:`x`,returns:`n`,help:`Rounds down.`,example:`cx = flr(x / 8)`},{group:`Math`,name:`ceil`,args:`x`,returns:`n`,help:`Rounds up.`,example:`n = ceil(len / 8)`},{group:`Math`,name:`abs`,args:`x`,returns:`n`,help:`Absolute value.`,example:`if abs(dx) < 4 then hit() end`},{group:`Math`,name:`sgn`,args:`x`,returns:`n`,help:`-1, 0 or 1.`,example:`dir = sgn(target - x)`},{group:`Math`,name:`min`,args:`a, b, ...`,returns:`n`,help:`Smallest argument.`,example:`hp = min(hp + 1, 5)`},{group:`Math`,name:`max`,args:`a, b, ...`,returns:`n`,help:`Largest argument.`,example:`speed = max(speed - 0.1, 0)`},{group:`Math`,name:`mid`,args:`a, b, c`,returns:`n`,help:`Middle of three values: clamps b between a and c.`,example:`x = mid(0, x, 152)`},{group:`Math`,name:`lerp`,args:`a, b, t`,returns:`n`,help:`Blends from a to b by t (0 to 1).`,example:`camx = lerp(camx, px - 80, 0.1)`},{group:`Math`,name:`sin`,args:`t`,returns:`n`,help:`Sine of t turns (1 = a full circle).`,example:`y = 60 + sin(time() / 2) * 20`},{group:`Math`,name:`cos`,args:`t`,returns:`n`,help:`Cosine of t turns.`,example:`x = 80 + cos(a) * r`},{group:`Math`,name:`atan2`,args:`dx, dy`,returns:`t`,help:`Angle of a direction, in turns from 0 to 1.`,example:`a = atan2(tx - x, ty - y)`},{group:`Math`,name:`sqrt`,args:`x`,returns:`n`,help:`Square root.`,example:`d = sqrt(dx * dx + dy * dy)`},{group:`System`,name:`time`,args:``,returns:`seconds`,help:`Seconds since the cart started (pauses with it).`,example:`blink = flr(time() * 2) % 2 == 0`},{group:`System`,name:`frame`,args:``,returns:`n`,help:`Frames since the cart started.`,example:`if frame() % 30 == 0 then spawn() end`},{group:`System`,name:`trace`,args:`...`,returns:``,help:`Prints values to the console under the screen.`,example:`trace("x", x, "y", y)`},{group:`System`,name:`store`,args:`slot, value`,returns:``,help:`Saves a number (slots 0-63) that persists for this cart.`,example:`store(0, best)`},{group:`System`,name:`recall`,args:`slot`,returns:`value`,help:`Reads a stored number (0 if never stored).`,example:`best = recall(0)`}];function d6(){let e=new Map;for(let t of u6)e.has(t.group)||e.set(t.group,[]),e.get(t.group).push(t);return e}var f6=e=>`${e.name}(${e.args})${e.returns?` → `+e.returns:``}`,p6=15,m6=4,h6=2*Math.PI;function g6(e){let t=e>>>0;return()=>{t=t+0x6d2b79f5>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),(((e^=e+Math.imul(e^e>>>7,e|61))^e>>>14)>>>0)/4294967296}}var _6=class{constructor(e,{audio:t=null,storage:n=null,onTrace:r=()=>{}}={}){this.cart=e,this.memory={gfx:e.gfx.slice(),map:e.map.slice(),flags:e.flags.slice()},this.gfx=new b3(this.memory),this.audio=t,this.storage=n,this.onTrace=r,this.frameCount=0,this.random=g6(Date.now()),this.buttons=Array.from({length:2},()=>new Uint8Array(x4.length)),this.held=Array.from({length:2},()=>new Uint16Array(x4.length)),this.keys=new Set,this.keysHeld=new Map,this.mouseState={x:0,y:0,left:!1,right:!1,wheel:0},this.storeKey=`floe8.store.${e.meta.title}`,this.slots=this.loadSlots(),this.vm=new l6(this.bindings()),this.checkBindings(),this.gfx.cls(0),this.vm.run(e.code),this.vm.call(`init`)}loadSlots(){let e=this.storage?.get(this.storeKey),t=new Float64Array(64);return e&&JSON.parse(e).forEach((e,n)=>{t[n]=e}),t}checkBindings(){let e=new Set(Object.keys(this.bindings()).filter(e=>!e.startsWith(`_`))),t=new Set(u6.filter(e=>!e.callback).map(e=>e.name)),n=[...t].filter(t=>!e.has(t)),r=[...e].filter(e=>!t.has(e));if(n.length||r.length)throw Error(`API list and bindings differ. Not bound: ${n.join(`, `)||`none`}. Not listed: ${r.join(`, `)||`none`}.`)}bindings(){let e=this.gfx,t=(e,t=7)=>e===void 0?t:e,n=e=>Math.max(0,Math.min(1,e??0)),r=e=>{if(!(e>=0&&e<x4.length))throw Error(`button must be 0-${x4.length-1}, got ${e}`);return Math.floor(e)},i=e=>{if(!(e>=0&&e<64))throw Error(`slot must be 0-63, got ${e}`);return Math.floor(e)};return{cls:t=>e.cls(t??0),pix:(n,r,i)=>e.pix(n,r,t(i)),pget:(t,n)=>e.pget(t,n),line:(n,r,i,a,o)=>e.line(n,r,i,a,t(o)),rect:(n,r,i,a,o)=>e.rect(n,r,i,a,t(o)),rectf:(n,r,i,a,o)=>e.rectf(n,r,i,a,t(o)),circ:(n,r,i,a)=>e.circ(n,r,i,t(a)),circf:(n,r,i,a)=>e.circf(n,r,i,t(a)),oval:(n,r,i,a,o)=>e.oval(n,r,i,a,t(o)),ovalf:(n,r,i,a,o)=>e.oval(n,r,i,a,t(o),!0),tri:(n,r,i,a,o,s,c)=>e.tri(n,r,i,a,o,s,t(c)),trif:(n,r,i,a,o,s,c)=>e.trif(n,r,i,a,o,s,t(c)),text:(n,r,i,a,o)=>e.text(n??``,r??0,i??0,t(a),o??1),textw:(t,n)=>e.textWidth(t??``,n??1),spr:(t,n,r,i,a,o,s,c)=>e.spr(t,n,r,i??1,a??1,!!o,!!s,Math.max(1,Math.floor(c??1))),sspr:(t,n,r,i,a,o,s,c,l,u)=>e.sspr(t,n,r,i,a,o,s??r,c??i,!!l,!!u),map:(t,n,r,i,a,o,s)=>e.map(t??0,n??0,r??0,i??0,a,o,s??0),camera:(t,n)=>e.camera(t??0,n??0),clip:(t,n,r,i)=>e.clip(t,n,r,i),pal:(t,n)=>e.pal(t,n),palt:(t,n)=>e.palt(t,n??!0),swap:(t,n)=>e.swap(t,n),dither:(t,n)=>e.dither(t??0,n??-1),mget:(t,n)=>e.mget(t,n),mset:(t,n,r)=>e.mset(t,n,r??0),sget:(t,n)=>e.sget(t,n),sset:(n,r,i)=>e.sset(n,r,t(i)),fget:(t,n)=>e.fget(t??0,n),fset:(t,n,r)=>e.fset(t??0,n??0,r),btn:(e,t)=>this.buttons[n(t)][r(e)]===1,btnp:(e,t)=>{let i=this.held[n(t)][r(e)];return i===1||i>p6&&(i-p6)%m6===0},key:e=>this.keys.has(String(e).toLowerCase()),keyp:e=>this.keysHeld.get(String(e).toLowerCase())===1,mouse:()=>[this.mouseState.x,this.mouseState.y,this.mouseState.left,this.mouseState.right,this.mouseState.wheel],sfx:(e,t,n)=>{e===void 0||e<0?this.audio?.stopSfx(-1):this.audio?.playSfx(Math.floor(e),t??-1,n??0)},music:(e,t)=>{e===void 0||e<0?this.audio?.stopSong():this.audio?.playSong(Math.floor(e),t??0)},note:(e,t,n,r)=>{if(e===void 0)throw Error(`note needs a midi number`);this.audio?.playNote(r??3,e,t??0,n??30)},stop:e=>{e===void 0?this.audio?.stopAll():this.audio?.stopChannel(Math.floor(e))},rnd:e=>this.random()*(e??1),rndi:(e,t)=>{if(e===void 0||t===void 0)throw Error(`rndi needs a and b`);return Math.floor(e+this.random()*(Math.floor(t)-Math.floor(e)+1))},seed:e=>{this.random=g6(e??0)},flr:e=>Math.floor(e??0),ceil:e=>Math.ceil(e??0),abs:e=>Math.abs(e??0),sgn:e=>Math.sign(e??0),min:(...e)=>Math.min(...e.filter(e=>typeof e==`number`)),max:(...e)=>Math.max(...e.filter(e=>typeof e==`number`)),mid:(e,t,n)=>Math.max(Math.min(e,t),Math.min(Math.max(e,t),n)),lerp:(e,t,n)=>e+(t-e)*n,sin:e=>Math.sin((e??0)*h6),cos:e=>Math.cos((e??0)*h6),atan2:(e,t)=>{let n=Math.atan2(t??0,e??0)/h6;return n<0?n+1:n},sqrt:e=>Math.sqrt(e??0),time:()=>this.frameCount/60,frame:()=>this.frameCount,_trace:e=>this.onTrace(String(e)),trace:()=>{},store:(e,t)=>{this.slots[i(e)]=t??0,this.storage?.set(this.storeKey,JSON.stringify(Array.from(this.slots)))},recall:e=>this.slots[i(e)]}}setButtons(e,t){t.forEach((t,n)=>{this.buttons[e][n]=+!!t})}setKeys(e){this.keys=new Set(e)}setMouse(e){Object.assign(this.mouseState,e)}advanceInput(){this.buttons.forEach((e,t)=>e.forEach((e,n)=>{this.held[t][n]=e?Math.min(this.held[t][n]+1,65535):0}));let e=new Map;for(let t of this.keys)e.set(t,(this.keysHeld.get(t)??0)+1);this.keysHeld=e}frame(){this.frameCount++,this.advanceInput(),this.vm.call(`update`),this.vm.call(`draw`),this.mouseState.wheel=0}close(){this.audio?.stopAll(),this.vm.close()}},v6=`FLOE8 1`,y6=12,b6=120,x6=()=>({pitch:24,wave:0,vol:0,fx:0}),S6=()=>({speed:y6,loopStart:0,loopEnd:0,steps:Array.from({length:32},x6)}),C6=e=>({name:`inst ${e}`,wave:0,attack:0,decay:4,sustain:10,release:4,volume:12,vibrato:0,vibratoSpeed:0,sweep:0}),w6=()=>({note:0,inst:-1,vol:-1,fx:``,param:0}),T6=()=>({rows:Array.from({length:32},()=>Array.from({length:4},w6))}),E6=e=>({name:`song ${e}`,bpm:b6,order:[],loop:0});function eb(){return{meta:{title:`untitled`,author:``,description:``},code:`function init()
end

function update()
end

function draw()
  cls(1)
  text("hello, floe-8", 52, 56, 7)
end
`,gfx:new Uint8Array(16384),flags:new Uint8Array(256),map:new Uint8Array(8192),sfx:Array.from({length:64},S6),instruments:Array.from({length:16},(e,t)=>C6(t)),patterns:Array.from({length:64},T6),songs:Array.from({length:8},(e,t)=>E6(t))}}function tb(e){return{meta:{...e.meta},code:e.code,gfx:e.gfx.slice(),flags:e.flags.slice(),map:e.map.slice(),sfx:structuredClone(e.sfx),instruments:structuredClone(e.instruments),patterns:structuredClone(e.patterns),songs:structuredClone(e.songs)}}var nb=(e,t)=>e.toString(16).padStart(t,`0`),rb=e=>e.steps.every(e=>e.vol===0),ib=e=>e.rows.every(e=>e.every(e=>e.note===0&&e.inst<0&&e.vol<0&&!e.fx));function ab(e){let t=e.inst<0?`..`:nb(e.inst,2).toUpperCase(),n=e.vol<0?`.`:nb(e.vol,1).toUpperCase(),r=e.fx?e.fx+nb(e.param,2).toUpperCase():`...`;return`${w4(e.note)} ${t} ${n} ${r}`}function ob(e){let[t,n,r,i]=e.trim().split(/\s+/);if(i===void 0)throw Error(`Bad tracker cell "${e}"`);return{note:T4(t),inst:n===`..`?-1:parseInt(n,16),vol:r===`.`?-1:parseInt(r,16),fx:i===`...`?``:i[0].toUpperCase(),param:i===`...`?0:parseInt(i.slice(1),16)}}function sb(e){let t=[v6,`@@ meta`,JSON.stringify(e.meta),`@@ code`,e.code.replace(/\n$/,``)],n=(e,t,n)=>{let r=[];for(let i=0;i<e.length/t;i++)r.push(Array.from(e.subarray(i*t,(i+1)*t),e=>nb(e,n)).join(``).replace(RegExp(`(?:${`0`.repeat(n)})+$`),``));for(;r.length&&!r.at(-1);)r.pop();return r};t.push(`@@ gfx`,...n(e.gfx,128,1));let r=Array.from(e.flags,e=>nb(e,2));for(;r.length&&r.at(-1)===`00`;)r.pop();t.push(`@@ flags`);for(let e=0;e<r.length;e+=32)t.push(r.slice(e,e+32).join(` `));return t.push(`@@ map`,...n(e.map,128,2)),t.push(`@@ sfx`),e.sfx.forEach((e,n)=>{if(rb(e))return;let r=e.steps.map(e=>nb(e.pitch,2)+nb(e.wave,1)+nb(e.vol,1)+nb(e.fx,1)).join(` `);t.push(`${n} ${e.speed} ${e.loopStart} ${e.loopEnd} ${r}`)}),t.push(`@@ inst`),e.instruments.forEach((e,n)=>t.push(JSON.stringify({id:n,...e}))),e.patterns.forEach((e,n)=>{ib(e)||t.push(`@@ pattern ${n}`,...e.rows.map(e=>e.map(ab).join(` | `)))}),t.push(`@@ song`),e.songs.forEach((e,n)=>{e.order.length&&t.push(JSON.stringify({id:n,...e}))}),t.join(`
`)+`
`}function cb(e){let t=e.replace(/\r\n?/g,`
`).split(`
`);if(t[0].trim()!==`FLOE8 1`)throw Error(`Not a FLOE-8 cart: the first line must be "${v6}"`);let n=eb();n.code=``;let r=[];t.slice(1).forEach((e,t)=>{let n=/^@@ (\w+)(?: (\d+))?\s*$/.exec(e);if(n)r.push({name:n[1],id:n[2]===void 0?null:Number(n[2]),start:t+2,lines:[]});else if(r.length)r.at(-1).lines.push(e);else if(e.trim())throw Error(`Line 2: expected a "@@ section" header`)});let i=(e,t,n,r,i)=>r.forEach((r,a)=>{if(r=r.trim(),a>=e.length/t){if(r)throw Error(`${i}: more than ${e.length/t} rows`)}else for(let o=0;o<Math.min(t,Math.floor(r.length/n));o++){let s=parseInt(r.slice(o*n,o*n+n),16);if(Number.isNaN(s))throw Error(`${i} row ${a}: bad hex "${r.slice(o*n,o*n+n)}"`);e[a*t+o]=s}});for(let e of r){let t=e.lines,r=`Section "@@ ${e.name}" (line ${e.start})`;if(e.name===`meta`)n.meta={...n.meta,...JSON.parse(t.join(`
`)||`{}`)};else if(e.name===`code`)n.code=t.join(`
`).replace(/\n*$/,`
`);else if(e.name===`gfx`)i(n.gfx,128,1,t,r);else if(e.name===`map`)i(n.map,128,2,t,r);else if(e.name===`flags`)t.join(` `).trim().split(/\s+/).filter(Boolean).forEach((e,t)=>{n.flags[t]=parseInt(e,16)});else if(e.name===`sfx`)t.filter(e=>e.trim()).forEach(e=>{let[t,i,a,o,...s]=e.trim().split(/\s+/);if(s.length!==32)throw Error(`${r}: SFX ${t} needs 32 steps, has ${s.length}`);n.sfx[Number(t)]={speed:Number(i),loopStart:Number(a),loopEnd:Number(o),steps:s.map(e=>({pitch:parseInt(e.slice(0,2),16),wave:parseInt(e[2],16),vol:parseInt(e[3],16),fx:parseInt(e[4],16)}))}});else if(e.name===`inst`)t.filter(e=>e.trim()).forEach(e=>{let{id:t,...r}=JSON.parse(e);n.instruments[t]={...C6(t),...r}});else if(e.name===`pattern`){let i=t.filter(e=>e.trim());if(i.length!==32)throw Error(`${r}: needs 32 rows, has ${i.length}`);n.patterns[e.id]={rows:i.map(e=>{let t=e.split(`|`);if(t.length!==4)throw Error(`${r}: each row needs 4 cells: "${e}"`);return t.map(ob)})}}else if(e.name===`song`)t.filter(e=>e.trim()).forEach(e=>{let{id:t,...r}=JSON.parse(e);n.songs[t]={...E6(t),...r}});else throw Error(`${r}: unknown section`)}return n}var lb=[{id:`code`,label:`Code`,icon:`mdi:code-braces`,key:`1`},{id:`sprites`,label:`Sprites`,icon:`mdi:grid`,key:`2`},{id:`map`,label:`Map`,icon:`mdi:map-outline`,key:`3`},{id:`sfx`,label:`SFX`,icon:`mdi:waveform`,key:`4`},{id:`music`,label:`Music`,icon:`mdi:music-note-eighth`,key:`5`}],ub=[`code`,`gfx`,`map`,`sfx`,`music`,`meta`],Y=fu({tab:`code`,fileName:`untitled.floe.png`,dirty:!1,rev:Object.fromEntries(ub.map(e=>[e,0])),cartRev:0,selectedSprite:1,selectedSfx:0,selectedPattern:0,selectedSong:0,selectedInstrument:0,historyRev:0,gotoLine:null}),db=eb(),X=()=>db;function fb(e){if(!(e in Y.rev))throw Error(`Unknown cart domain "${e}"`);Y.rev[e]++,Y.dirty=!0}function pb(e,t){db=e,Y.fileName=t,Y.dirty=!1,Y.selectedSprite=1,Y.selectedSfx=0,Y.selectedPattern=0,Y.selectedSong=0,Y.selectedInstrument=0;for(let e of ub)Y.rev[e]++;Y.cartRev++}var mb=1e3/60,hb=4,gb=400,_b=.4,vb=500,yb=60,bb=4,xb=5,Sb=8,Cb=[[[`arrowleft`],[`arrowright`],[`arrowup`],[`arrowdown`],[`z`,`c`,`n`],[`x`,`v`,`m`],[`a`],[`s`]],[[`j`],[`l`],[`i`],[`k`],[`q`],[`w`],[`e`],[`r`]]],wb=[[14],[15],[12],[13],[0],[1],[2],[3]],Tb=9,Eb=e=>e.key===` `?`space`:e.key.toLowerCase(),e8=e=>!!(e&&(e.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName))),t8=e=>!e||e===document.body||e.tagName===`CANVAS`||e.getAttribute(`role`)===`application`,n8=class{machine=null;#e=N(`stopped`);get state(){return z(this.#e)}set state(e){P(this.#e,e,!0)}#t=N(fu([]));get log(){return z(this.#t)}set log(e){P(this.#t,e,!0)}#n=N(0);get fps(){return z(this.#n)}set fps(e){P(this.#n,e,!0)}#r=N(!1);get muted(){return z(this.#r)}set muted(e){P(this.#r,e,!0)}canvases=new Set;keys=new Set;touch=new Set;audio=null;frameRgba=new Uint8ClampedArray(76800);lastShot=null;logId=0;constructor(){typeof window<`u`&&(addEventListener(`keydown`,e=>this.onKey(e,!0)),addEventListener(`keyup`,e=>this.onKey(e,!1)),addEventListener(`blur`,()=>this.keys.clear()))}print(e,t,n=null){this.log.push({id:++this.logId,kind:e,text:t,line:n}),this.log.length>gb&&this.log.splice(0,this.log.length-gb)}clearLog(){this.log.length=0}attach(e){return this.canvases.add(e),this.paint(),()=>this.canvases.delete(e)}setAudio(e){this.audio=e}run(){this.stop();let e=tb(X());this.audio?.load({sfx:e.sfx,instruments:e.instruments,patterns:e.patterns,songs:e.songs}),this.print(`info`,`run "${e.meta.title}"`);try{this.machine=new _6(e,{audio:this.audio,storage:r8,onTrace:e=>this.print(`trace`,e)})}catch(e){this.fail(e);return}this.state=`running`,this.canvases.values().next().value?.focus(),this.loop()}preview(e){this.stop();let t=null;try{t=new _6(tb(e),{storage:null});for(let e=0;e<yb;e++)t.frame()}catch(e){if(!(e instanceof r6))throw e;t=null}let n=t?.gfx??new b3({gfx:e.gfx,map:e.map,flags:e.flags});n.reset(),t||n.cls(1),n.dither(23130,-1),n.rectf(0,0,160,120,0),n.dither();let r=[[e.meta.title||`untitled`,7],[` click RUN or ctrl+r`,10],...e.meta.controls?[[e.meta.controls,6]]:[]],i=Math.max(...r.map(([e])=>n.textWidth(e)))+12,a=8+(r.length-1)*Sb+xb,o=(120-a)/2;n.rectf((160-i)/2,o,i,a,0),n.rect((160-i)/2,o,i,a,12),r.forEach(([e,t],r)=>n.text(e,(160-n.textWidth(e))/2,o+bb+r*Sb,t)),n.toRGBA(this.frameRgba),t?.close(),this.paint()}togglePause(){this.state===`running`?(this.state=`paused`,this.audio?.stopAll(),this.watchStart()):this.state===`paused`&&(this.state=`running`,this.loop())}watchStart(){let e=()=>{if(this.state!==`paused`)return;let t=!!(navigator.getGamepads?[...navigator.getGamepads()].find(Boolean):null)?.buttons[Tb]?.pressed,n=t&&!this.startHeld;this.startHeld=t,n?this.togglePause():this.raf=requestAnimationFrame(e)};this.raf=requestAnimationFrame(e)}stop(){cancelAnimationFrame(this.raf),this.machine&&=(this.machine.close(),null),this.audio?.stopAll(),this.state=`stopped`}fail(e){if(cancelAnimationFrame(this.raf),this.audio?.stopAll(),!(e instanceof r6))throw this.print(`error`,`machine error: ${e.message}`),this.state=`error`,e;this.print(`error`,e.message+(e.traceback?`
`+e.traceback.trim():``),e.line),this.machine=null,this.state=`error`}loop(){let e=performance.now(),t=0,n=0,r=e,i=a=>{if(this.state===`running`){t=Math.min(t+a-e,mb*hb),e=a,this.pollInput();try{for(;t>=mb;)this.machine.frame(),t-=mb,n++}catch(e){this.fail(e),this.paint();return}a-r>=vb&&(this.fps=Math.round(n*1e3/(a-r)),n=0,r=a),this.paint(),this.raf=requestAnimationFrame(i)}};this.raf=requestAnimationFrame(i)}paint(){this.machine&&(this.machine.gfx.toRGBA(this.frameRgba),this.lastShot=this.frameRgba.slice());let e=new ImageData(this.frameRgba,160,120);for(let t of this.canvases)t.getContext(`2d`).putImageData(e,0,0)}onKey(e,t){let n=Eb(e);if(!t){this.keys.delete(n);return}let r=e.ctrlKey||e.metaKey||e.altKey;n===`enter`&&!e.repeat&&!r&&(this.state===`running`||this.state===`paused`)&&t8(document.activeElement)?(e.preventDefault(),this.togglePause()):this.state!==`running`||e8(document.activeElement)||r||(this.keys.add(n),(Cb.flat(2).includes(n)||n===`space`)&&e.preventDefault())}pollInput(){let e=navigator.getGamepads?[...navigator.getGamepads()].filter(Boolean):[];Cb.forEach((t,n)=>{let r=e[n],i=x4.map((e,i)=>t[i].some(e=>this.keys.has(e))||n===0&&this.touch.has(i)||!!(r&&wb[i].some(e=>r.buttons[e]?.pressed)));if(r){let[e,t]=r.axes;i[0]||=e<-.4,i[1]||=e>_b,i[2]||=t<-.4,i[3]||=t>_b,r.buttons[Tb]?.pressed&&!this.startHeld&&(this.togglePauseSoon=!0),this.startHeld=!!r.buttons[Tb]?.pressed}this.machine.setButtons(n,i)}),this.machine.setKeys([...this.keys]),this.togglePauseSoon&&(this.togglePauseSoon=!1,this.togglePause())}pointer(e,t){if(!this.machine)return;let n=t.getBoundingClientRect(),r=Math.floor((e.clientX-n.left)/n.width*160),i=Math.floor((e.clientY-n.top)/n.height*120);this.machine.setMouse({x:r,y:i,left:(e.buttons&1)==1,right:(e.buttons&2)==2})}wheel(e){this.machine&&(this.machine.mouseState.wheel+=Math.sign(e.deltaY))}},r8={get:e=>localStorage.getItem(e),set:(e,t)=>localStorage.setItem(e,t)},Z=new n8,i8=V(`<div class="paused svelte-1c97q1e" role="status">Paused<span class="svelte-1c97q1e">press Enter to resume</span></div>`),a8=V(`<div class="screen-box svelte-1c97q1e"><canvas tabindex="-1" class="svelte-1c97q1e"></canvas> <!></div>`);function o8(e,t){tc(t,!0);let n=J(t,`label`,3,`Game screen`),r=J(t,`fit`,3,`integer`),i,a,o=N(0),s=N(0),c=M(()=>{let e=Math.min(z(o)/160,z(s)/120);return e<=0?1:r()===`integer`&&e>=1?Math.floor(e):e});s0(()=>Z.attach(a));var l=a8(),u=F(l);let d;T1(u,e=>a=e,()=>a);var f=L(u,2),p=e=>{H(e,i8())};yg(f,e=>{Z.state===`paused`&&e(p)}),j(l),T1(l,e=>i=e,()=>i),R(()=>{K(u,`width`,160),K(u,`height`,120),K(u,`aria-label`,n()),d=S_(u,``,d,{width:`${160*z(c)}px`,height:`${120*z(c)}px`})}),B(`pointermove`,u,e=>Z.pointer(e,a)),B(`pointerdown`,u,e=>{a.focus(),Z.pointer(e,a)}),B(`pointerup`,u,e=>Z.pointer(e,a)),B(`contextmenu`,u,e=>e.preventDefault()),Th(`wheel`,u,e=>{Z.machine&&(e.preventDefault(),Z.wheel(e))}),C1(l,`clientWidth`,e=>P(o,e)),C1(l,`clientHeight`,e=>P(s,e)),H(e,l),nc()}Eh([`pointermove`,`pointerdown`,`pointerup`,`contextmenu`]);var s8=V(`<button type="button"><span class="mark svelte-1vjsdgp"> </span><span class="text svelte-1vjsdgp"> </span></button>`),c8=V(`<div><span class="mark svelte-1vjsdgp"> </span><span class="text svelte-1vjsdgp"> </span></div>`),l8=V(`<p class="empty svelte-1vjsdgp">Run a cart: its trace() output and errors show here.</p>`),u8=V(`<div class="theme-toolbar" aria-label="Console bar"><span class="bar-label">Console</span> <span class="bar-text" role="status"> </span> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Clear console"><iconify-icon></iconify-icon></button></div> <div class="log svelte-1vjsdgp" role="log" aria-label="Console output"></div>`,1);function d8(e,t){tc(t,!0);let n,r=M(()=>Z.log.filter(e=>e.kind===`error`).length);nf(()=>{Z.log.length,nh().then(()=>{n&&(n.scrollTop=n.scrollHeight)})});var i=u8(),a=Su(i),o=L(F(a),2),s=I(o),c=L(o,4);q(F(c),`icon`,`mdi:notification-clear-all`),j(c),j(a);var l=L(a,2);u_(l,21,()=>Z.log,e=>e.id,(e,t)=>{var n=dg(),r=Su(n),i=e=>{var n=s8(),r=F(n),i=I(r),a=I(L(r),!0);j(n),R(()=>{G(n,1,`row ${z(t).kind??``}`,`svelte-1vjsdgp`),K(n,`title`,`Show line ${z(t).line??``}`),U(i,`line ${z(t).line??``}`),U(a,z(t).text)}),B(`click`,n,()=>function(e){Y.tab=`code`,Y.gotoLine={line:e,at:Date.now()}}(z(t).line)),H(e,n)},a=e=>{var n=c8(),r=F(n),i=I(r,!0),a=I(L(r),!0);j(n),R(()=>{G(n,1,`row ${z(t).kind??``}`,`svelte-1vjsdgp`),U(i,z(t).kind),U(a,z(t).text)}),H(e,n)};yg(r,e=>{z(t).line?e(i):e(a,-1)}),H(e,n)},e=>{H(e,l8())}),j(l),T1(l,e=>n=e,()=>n),R(()=>{U(s,`${Z.log.length??``} lines${z(r)?` · ${z(r)} error${z(r)>1?`s`:``}`:``}`),c.disabled=!Z.log.length}),B(`click`,c,()=>Z.clearLog()),H(e,i),nc()}Eh([`click`]);var f8=V(`<span role="status"> </span>`),p8=V(`<span class="joined-control bar-readout sq-2" title="Frames per second"> </span>`),m8=V(`<div class="pane screen-pane svelte-ssul4r"><!></div>`),h8=V(`<div class="pane svelte-ssul4r"><!></div>`),g8=V(`<section class="player svelte-ssul4r" aria-label="Player"><div class="theme-toolbar" aria-label="Run bar"><button class="theme-control bar-primary sq-3" type="button" title="Run (Ctrl+R)"><iconify-icon></iconify-icon>Run</button> <button class="icon-button theme-control" type="button"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Stop (Ctrl+.)"><iconify-icon></iconify-icon></button> <!> <!> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Play full screen (Ctrl+Shift+F)"><iconify-icon></iconify-icon></button></div> <div class="split svelte-ssul4r"><!></div></section>`);function _8(e,t){tc(t,!0);let n=M(()=>({running:`running`,paused:`paused`,stopped:`stopped`,error:`error`})[Z.state]),r={buttons:7,status:3,fps:2},i=N(0),a=N(fu({step:0,line:0})),o=M(()=>z(a).step?Math.floor((z(i)-z(a).line)/z(a).step):1/0),s=M(()=>({status:z(o)>=r.buttons+r.status,fps:z(o)>=r.buttons+r.status+r.fps}));s0(()=>{let e=getComputedStyle(document.documentElement),t=t=>parseFloat(e.getPropertyValue(t));P(a,{step:t(`--toolbar-height`)-t(`--line-width`),line:t(`--line-width`)},!0)});var c=g8(),l=F(c),u=F(l);q(F(u),`icon`,`mdi:play`),os(),j(u);var d=L(u,2),f=F(d);R(()=>q(f,`icon`,Z.state===`paused`?`mdi:play-pause`:`mdi:pause`)),j(d);var p=L(d,2);q(F(p),`icon`,`mdi:stop`),j(p);var m=L(p,2),h=e=>{var t=f8(),r=I(t,!0);R(()=>{G(t,1,W([`joined-control bar-readout sq-3`,{error:Z.state===`error`}]),`svelte-ssul4r`),U(r,z(n))}),H(e,t)};yg(m,e=>{z(s).status&&e(h)});var g=L(m,2),_=e=>{var t=p8(),n=I(t);R(()=>U(n,`${(Z.state===`running`?Z.fps:`–`)??``} fps`)),H(e,t)};yg(g,e=>{z(s).fps&&e(_)});var v=L(g,4),y=F(v);R(()=>q(y,`icon`,Z.muted?`mdi:volume-off`:`mdi:volume-high`)),j(v);var b=L(v,2);q(F(b),`icon`,`mdi:fullscreen`),j(b),j(l);var x=L(l,2);y2(F(x),{orientation:`vertical`,splits:[.68],children:(e,t=ya)=>{var n=dg(),r=Su(n),i=e=>{var t=m8();o8(F(t),{}),j(t),H(e,t)},a=e=>{var t=h8();d8(F(t),{}),j(t),H(e,t)};yg(r,e=>{t()===0?e(i):e(a,-1)}),H(e,n)},$$slots:{default:!0}}),j(x),j(c),R(()=>{K(d,`aria-label`,Z.state===`paused`?`Resume (Ctrl+P)`:`Pause (Ctrl+P)`),K(d,`aria-pressed`,Z.state===`paused`),d.disabled=Z.state!==`running`&&Z.state!==`paused`,p.disabled=Z.state!==`running`&&Z.state!==`paused`,K(v,`aria-label`,Z.muted?`Unmute`:`Mute`),K(v,`aria-pressed`,Z.muted)}),B(`click`,u,function(...e){t.onrun?.apply(this,e)}),B(`click`,d,()=>Z.togglePause()),B(`click`,p,()=>Z.stop()),B(`click`,v,function(...e){t.onmute?.apply(this,e)}),B(`click`,b,function(...e){t.onplay?.apply(this,e)}),C1(l,`clientWidth`,e=>P(i,e)),H(e,c),nc()}Eh([`click`]);var v8=V(`<button type="button"><iconify-icon></iconify-icon></button>`),y8=V(`<button class="pad-button svelte-ikip91" type="button"> </button>`),b8=V(`<div class="pad svelte-ikip91" aria-label="Direction pad"></div> <div class="actions svelte-ikip91" aria-label="Action buttons"></div>`,1),x8=V(`<div class="play svelte-ikip91" tabindex="-1" role="application" aria-label="Full-screen play"><!> <div class="joined-controls close svelte-ikip91"><button class="icon-button theme-control" type="button" aria-label="Leave full screen (Esc)"><iconify-icon></iconify-icon></button></div> <!></div>`);function S8(e,t){tc(t,!0);let n,r=matchMedia(`(pointer: coarse)`).matches,i=[{b:2,label:`Up`,icon:`mdi:menu-up`},{b:0,label:`Left`,icon:`mdi:menu-left`},{b:1,label:`Right`,icon:`mdi:menu-right`},{b:3,label:`Down`,icon:`mdi:menu-down`}],a=[{b:5,label:`X`},{b:4,label:`Z`}];function o(){document.fullscreenElement&&document.exitFullscreen(),t.onexit()}s0(()=>{Z.state!==`running`&&Z.run(),n.focus(),n.requestFullscreen?.().catch(e=>Z.print(`info`,`full screen not allowed here (${e.message}); playing in the window`));let e=()=>{document.fullscreenElement||t.onexit()};return document.addEventListener(`fullscreenchange`,e),()=>{document.removeEventListener(`fullscreenchange`,e),Z.touch.clear()}});let s=(e,t)=>n=>{n.preventDefault(),t?Z.touch.add(e):Z.touch.delete(e)};var c=x8();Th(`keydown`,hu,e=>{e.key===`Escape`&&o()});var l=F(c);o8(l,{label:`Game screen, full screen`});var u=L(l,2),d=F(u);q(F(d),`icon`,`mdi:close`),j(d),j(u);var f=L(u,2),p=e=>{var t=b8(),n=Su(t);u_(n,21,()=>i,n_,(e,t)=>{let n=()=>z(t).b,r=()=>z(t).label,i=()=>z(t).icon;var a=v8(),o=M(()=>s(n(),!0)),c=M(()=>s(n(),!1)),l=M(()=>s(n(),!1)),u=M(()=>s(n(),!1)),d=F(a);R(()=>q(d,`icon`,i())),j(a),R(()=>{G(a,1,`pad-button b${n()??``}`,`svelte-ikip91`),K(a,`aria-label`,r())}),B(`pointerdown`,a,function(...e){z(o)?.apply(this,e)}),B(`pointerup`,a,function(...e){z(c)?.apply(this,e)}),Th(`pointercancel`,a,function(...e){z(l)?.apply(this,e)}),Th(`pointerleave`,a,function(...e){z(u)?.apply(this,e)}),H(e,a)}),j(n);var r=L(n,2);u_(r,21,()=>a,n_,(e,t)=>{let n=()=>z(t).b,r=()=>z(t).label;var i=y8(),a=M(()=>s(n(),!0)),o=M(()=>s(n(),!1)),c=M(()=>s(n(),!1)),l=M(()=>s(n(),!1)),u=I(i,!0);R(()=>{K(i,`aria-label`,`Button ${r()??``}`),U(u,r())}),B(`pointerdown`,i,function(...e){z(a)?.apply(this,e)}),B(`pointerup`,i,function(...e){z(o)?.apply(this,e)}),Th(`pointercancel`,i,function(...e){z(c)?.apply(this,e)}),Th(`pointerleave`,i,function(...e){z(l)?.apply(this,e)}),H(e,i)}),j(r),H(e,t)};yg(f,e=>{r&&e(p)}),j(c),T1(c,e=>n=e,()=>n),B(`click`,d,o),H(e,c),nc()}Eh([`click`,`pointerdown`,`pointerup`]);var C8=500,w8=[],T8=[];function E8(e){let t=X();if(e===`gfx`)return{gfx:t.gfx.slice(),flags:t.flags.slice()};if(e===`map`)return{map:t.map.slice()};if(e===`sfx`)return{sfx:structuredClone(t.sfx)};if(e===`music`)return{instruments:structuredClone(t.instruments),patterns:structuredClone(t.patterns),songs:structuredClone(t.songs)};if(e===`meta`)return{meta:{...t.meta}};if(e===`code`)return{code:t.code};throw Error(`Unknown undo domain "${e}"`)}function ex(e,t){Object.assign(X(),e===`gfx`||e===`map`?Object.fromEntries(Object.entries(t).map(([e,t])=>[e,t.slice()])):structuredClone(t)),fb(e)}function tx(e,t=``){w8.push({domain:e,label:t,state:E8(e)}),w8.length>C8&&w8.shift(),T8=[],Y.historyRev++}var nx=()=>w8.length>0,rx=()=>T8.length>0,ix=V(`<button class="theme-control primary" type="button">Save</button>`),ax=V(`<form class="info svelte-4m2eas"><div class="theme-toolbar framed" aria-label="Title row"><span class="joined-control bar-label sq-3">Title</span><label class="bar-field svelte-4m2eas"><input aria-label="Title" placeholder="untitled" class="svelte-4m2eas"/></label></div> <div class="theme-toolbar framed" aria-label="Author row"><span class="joined-control bar-label sq-3">Author</span><label class="bar-field svelte-4m2eas"><input aria-label="Author" placeholder="your name" class="svelte-4m2eas"/></label></div> <div class="theme-toolbar framed attached" aria-label="Description row"><span class="joined-control bar-label sq-3">About</span><div class="bar-fill"></div><span class="bar-text"> </span></div> <textarea aria-label="Description" placeholder="What the cart is, how to play" class="svelte-4m2eas"></textarea> <button type="submit" hidden="" aria-hidden="true" tabindex="-1"></button></form>`);function ox(e,t){tc(t,!0);let n,r=N(fu({title:``,author:``,description:``})),i=N(0);function a(e){e?.preventDefault();let t=X().meta,i={title:z(r).title.trim()||`untitled`,author:z(r).author.trim(),description:z(r).description.trim()};Object.keys(i).some(e=>i[e]!==(t[e]??``))&&(tx(`meta`),Object.assign(t,i),fb(`meta`)),n.close()}return T1(u4(e,{title:`Cart info`,class:`fit`,actions:e=>{var t=ix();b_(t,()=>uh(o4,()=>({min:2}))),B(`click`,t,()=>a()),H(e,t)},children:(e,t)=>{var n=ax(),o=F(n),s=L(F(o)),c=F(s);d1(c),j(s),j(o);var l=L(o,2),u=L(F(l)),d=F(u);d1(d),j(u),j(l);var f=L(l,2),p=I(L(F(f),2));j(f);var m=L(f,2);(function(e){A&&bu(e)!==null&&Cu(e)})(m),os(2),j(n),R(()=>U(p,`${z(i)??``} line${z(i)===1?``:`s`} of code`)),Th(`submit`,n,a),y1(c,()=>z(r).title,e=>z(r).title=e),y1(d,()=>z(r).author,e=>z(r).author=e),y1(m,()=>z(r).description,e=>z(r).description=e),H(e,n)},$$slots:{actions:!0,default:!0}}),e=>n=e,()=>n),nc({open:function(){let{title:e=``,author:t=``,description:a=``}=X().meta;P(r,{title:e,author:t,description:a},!0),P(i,X().code.split(`
`).length,!0),n.open()}})}Eh([`click`]);var sx=[`and`,`break`,`do`,`else`,`elseif`,`end`,`for`,`function`,`goto`,`if`,`in`,`local`,`not`,`or`,`repeat`,`return`,`then`,`until`,`while`],cx={string:[`byte`,`char`,`find`,`format`,`gmatch`,`gsub`,`len`,`lower`,`match`,`rep`,`reverse`,`sub`,`upper`,`pack`,`unpack`,`packsize`],table:[`concat`,`insert`,`move`,`pack`,`remove`,`sort`,`unpack`],math:`abs.acos.asin.atan.ceil.cos.deg.exp.floor.fmod.huge.log.max.maxinteger.min.mininteger.modf.pi.rad.random.randomseed.sin.sqrt.tan.tointeger.type.ult`.split(`.`),utf8:[`char`,`charpattern`,`codepoint`,`codes`,`len`,`offset`],coroutine:[`create`,`isyieldable`,`resume`,`running`,`status`,`wrap`,`yield`]},lx=[`assert`,`error`,`getmetatable`,`ipairs`,`next`,`pairs`,`pcall`,`print`,`rawequal`,`rawget`,`rawlen`,`rawset`,`select`,`setmetatable`,`tonumber`,`tostring`,`type`,`xpcall`,`_G`,`_VERSION`],ux=new Set(u6.map(e=>e.name)),dx=new Set(sx),fx=new Set(lx),px=new Set([`function`,`do`,`then`,`repeat`]),mx=new Set([`end`,`until`,`elseif`]),hx=/^\s*(end|until|else|elseif|\)|\}|\])/;function gx(e,t,n){return dx.has(e)?`keyword`:e===`true`||e===`false`?`bool`:e===`nil`?`null`:n===`function`?`variableName.definition`:n===`.`||n===`:`?/^\s*\(/.test(t)?`propertyName.function`:`propertyName`:ux.has(e)?`variableName.standard`:e in cx||e===`self`?`namespace`:fx.has(e)?`variableName.standard`:/^\s*[({"']/.test(t)?`variableName.function`:`variableName`}function _x(e){let t=0;for(;e.eat(`=`);)t++;return e.eat(`[`),t}function vx(e,t){let n=`]`+`=`.repeat(e)+`]`;return(e,r)=>{let i=e.string.indexOf(n,e.pos);return i<0?e.skipToEnd():(e.pos=i+n.length,r.inside=null),t}}function yx(e){return(t,n)=>{let r=!1,i;for(;(i=t.next())!=null;){if(i===e&&!r)return n.inside=null,`string`;r=!r&&i===`\\`}return r||(n.inside=null),`string`}}var bx=be.define({name:`lua`,startState:()=>({depth:0,inside:null,previous:null}),copyState:e=>({...e}),token:function(e,t){if(t.inside)return t.inside(e,t);if(e.eatSpace())return null;let n=e.next();if(n===`-`&&e.eat(`-`))return e.match(/^\[=*\[/,!1)?(e.next(),t.inside=vx(_x(e),`comment`),t.inside(e,t)):(e.skipToEnd(),`comment`);if(n===`"`||n===`'`)return t.inside=yx(n),t.inside(e,t);if(n===`[`&&/[[=]/.test(e.peek()??``))return t.inside=vx(_x(e),`string`),t.inside(e,t);if(/\d/.test(n)||n===`.`&&/\d/.test(e.peek()??``))return n===`0`&&e.eat(/[xX]/)?e.eatWhile(/[\da-fA-F.]/):(e.eatWhile(/[\d.]/),e.eat(/[eE]/)&&(e.eat(/[+-]/),e.eatWhile(/\d/))),t.previous=`number`,`number`;if(/[A-Za-z_]/.test(n)){e.eatWhile(/\w/);let n=e.current(),r=gx(n,e.string.slice(e.pos),t.previous);return px.has(n)?t.depth++:mx.has(n)&&t.depth--,t.previous=n,r}return`({[`.includes(n)?(t.depth++,t.previous=n,n===`(`?`paren`:n===`{`?`brace`:`squareBracket`):`)}]`.includes(n)?(t.depth--,t.previous=n,n===`)`?`paren`:n===`}`?`brace`:`squareBracket`):n===`.`&&e.eat(`.`)?(e.eat(`.`),t.previous=`..`,`operator`):n===`.`||n===`:`?(n===`:`&&e.eat(`:`),t.previous=n,`punctuation`):n===`,`||n===`;`?(t.previous=n,`punctuation`):(e.eatWhile(/[=<>~/*+\-%^#&|]/),t.previous=e.current(),`operator`)},indent(e,t,n){return e.inside?null:Math.max(0,n.unit*(e.depth-+!!hx.test(t)))},languageData:{indentOnInput:/^\s*(end|until|else|elseif|\)|\}|\])$/,commentTokens:{line:`--`,block:{open:`--[[`,close:`]]`}},closeBrackets:{brackets:[`(`,`[`,`{`,`"`,`'`]}}}),xx=i.define([{tag:v.keyword,color:`var(--code-keyword)`},{tag:v.standard(v.variableName),color:`var(--code-api)`},{tag:v.definition(v.variableName),color:`var(--code-definition)`},{tag:[v.function(v.variableName),v.function(v.propertyName)],color:`var(--code-call)`},{tag:v.propertyName,color:`var(--code-property)`},{tag:v.namespace,color:`var(--code-namespace)`},{tag:v.number,color:`var(--code-number)`},{tag:[v.bool,v.null],color:`var(--code-atom)`},{tag:v.string,color:`var(--code-string)`},{tag:v.comment,color:`var(--code-comment)`,fontStyle:`italic`},{tag:[v.operator,v.punctuation,v.paren,v.brace,v.squareBracket],color:`var(--code-operator)`},{tag:v.variableName,color:`var(--text)`}]),Sx=[n.theme({"&":{height:`var(--full)`,color:`var(--text)`,backgroundColor:`var(--panel)`,fontSize:`var(--code-font-size-now)`},"&.cm-focused":{outline:`none`},".cm-scroller":{fontFamily:`var(--font-code)`,lineHeight:`var(--code-line-height)`,letterSpacing:`normal`,fontVariantLigatures:`none`},".cm-content":{padding:`var(--code-pad) var(--zero)`,caretColor:`var(--accent)`},".cm-line":{padding:`var(--zero) var(--text-inset)`},".cm-cursor, .cm-dropCursor":{borderLeft:`var(--code-caret-width) solid var(--accent)`},"&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection":{backgroundColor:`var(--selection)`},".cm-activeLine":{backgroundColor:`var(--code-active-line)`},".cm-gutters":{backgroundColor:`var(--panel)`,color:`var(--muted)`,border:`none`,borderRight:`var(--line-width) solid var(--line)`},".cm-lineNumbers .cm-gutterElement":{padding:`var(--zero) var(--space-small) var(--zero) var(--space-medium)`,minWidth:`var(--code-gutter-min)`},".cm-activeLineGutter":{backgroundColor:`var(--code-active-line)`,color:`var(--text)`},".cm-gutterElement.cm-floe-error-gutter":{backgroundColor:`var(--code-error-gutter)`,color:`var(--color-error)`},".cm-floe-error-line":{backgroundColor:`var(--code-error-line)`},".cm-floe-error-note":{marginLeft:`var(--space-large)`,color:`var(--color-error)`,fontFamily:`var(--font-interface)`,fontSize:`var(--font-size-small)`,letterSpacing:`normal`},".cm-matchingBracket, &.cm-focused .cm-matchingBracket":{backgroundColor:`var(--code-bracket)`,outline:`var(--line-width) solid var(--code-bracket-line)`},".cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket":{backgroundColor:`var(--code-error-line)`},".cm-searchMatch":{backgroundColor:`var(--code-match)`},".cm-searchMatch.cm-searchMatch-selected":{backgroundColor:`var(--code-match-current)`,outline:`var(--line-width) solid var(--color-query)`},".cm-selectionMatch":{backgroundColor:`var(--code-selection-match)`},".cm-panels":{backgroundColor:`var(--panel)`,color:`var(--text)`,zIndex:`var(--code-panel-layer)`},".cm-panels:has(button.theme-control:hover:not(:disabled))":{zIndex:`var(--raised-bar-layer)`},".cm-panels:has(button.theme-control:focus:not(:disabled))":{zIndex:`var(--raised-bar-layer)`},".cm-panels:has(.joined-control:hover)":{zIndex:`var(--raised-bar-layer)`},".cm-panels-top":{borderBottom:`none`},".cm-panel.floe-search":{padding:`var(--zero)`,position:`static`},".cm-tooltip":{backgroundColor:`var(--tooltip-background)`,color:`var(--text)`,border:`var(--tooltip-border)`,borderRadius:`var(--zero)`,fontFamily:`var(--font-interface)`,fontSize:`var(--font-size-normal)`},".cm-tooltip.cm-tooltip-autocomplete > ul":{fontFamily:`var(--font-code)`,fontSize:`var(--code-list-font-size)`,maxHeight:`var(--code-list-height)`,minWidth:`var(--code-list-width)`},".cm-tooltip.cm-tooltip-autocomplete > ul > li":{height:`var(--menu-row-height)`,lineHeight:`var(--menu-row-height)`,padding:`var(--menu-padding)`,display:`flex`,alignItems:`center`,gap:`var(--space-small)`},".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]":{backgroundColor:`var(--accent)`,color:`var(--accent-contrast)`},".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected] .cm-completionDetail":{color:`var(--accent-contrast)`},".cm-completionLabel":{flex:`none`},".cm-completionMatchedText":{textDecoration:`none`,color:`var(--accent)`},"li[aria-selected] .cm-completionMatchedText":{color:`var(--accent-contrast)`},".cm-completionDetail":{marginLeft:`auto`,paddingLeft:`var(--space-medium)`,color:`var(--muted)`,fontStyle:`normal`,overflow:`hidden`,textOverflow:`ellipsis`},".cm-completionIcon":{display:`none`},".cm-tooltip.cm-completionInfo":{padding:`var(--zero)`,maxWidth:`var(--code-doc-width)`},".cm-tooltip-hover, .cm-tooltip.floe-signature":{padding:`var(--zero)`},".cm-tooltip-section:not(:first-child)":{borderTop:`var(--line-width) solid var(--line)`},".cm-tooltip .cm-tooltip-arrow":{display:`none`},".floe-doc":{padding:`var(--space-small) var(--space-medium)`,maxWidth:`var(--code-doc-width)`,letterSpacing:`normal`},".floe-doc-sig":{fontFamily:`var(--font-code)`,fontSize:`var(--code-list-font-size)`,color:`var(--code-api)`},".floe-doc-sig b":{fontWeight:`normal`,color:`var(--accent-contrast)`,backgroundColor:`var(--accent)`,padding:`var(--zero) var(--line-width)`},".floe-doc-help":{marginTop:`var(--space-small)`,color:`var(--text)`,whiteSpace:`normal`},".floe-doc-example":{margin:`var(--space-small) calc(-1 * var(--space-medium)) calc(-1 * var(--space-small))`,padding:`var(--space-small) var(--space-medium)`,borderTop:`var(--line-width) solid var(--line)`,backgroundColor:`var(--panel)`,fontFamily:`var(--font-code)`,fontSize:`var(--code-list-font-size)`,whiteSpace:`pre`}}),g(xx)],Cx=new Map(u6.map(e=>[e.name,e]));function wx(e){let t=e.args.split(`|`)[0].trim();return t?t.split(`,`).map(e=>e.trim()):[]}function Tx(e){if(e.callback)return`function ${e.name}()
	\${}
end`;let t=wx(e).filter(e=>!e.startsWith(`[`)&&e!==`...`);return`${e.name}(${t.length?t.map(e=>`\${${e}}`).join(`, `):"${}"})`}function Ex(e){let t=[[]],n=bx.parser.parse(e);return D(e,n,xx,(e,n)=>t.at(-1).push({text:e,cls:n}),()=>t.push([])),t}function e5(e,t){Ex(t).forEach((t,n)=>{n&&e.append(`
`);for(let n of t)e.append(n.cls?Object.assign(document.createElement(`span`),{className:n.cls,textContent:n.text}):n.text)})}function t5(e,t=-1){let n=Object.assign(document.createElement(`div`),{className:`floe-doc`}),r=Object.assign(document.createElement(`div`),{className:`floe-doc-sig`});if(t<0)r.textContent=f6(e);else{let n=wx(e);r.append(e.name+`(`),n.forEach((e,n)=>{n&&r.append(`, `),r.append(n===t?Object.assign(document.createElement(`b`),{textContent:e}):e)}),r.append(`)`+(e.returns?` → `+e.returns:``))}let i=Object.assign(document.createElement(`div`),{className:`floe-doc-help`,textContent:e.help});if(n.append(r,i),e.example&&t<0){let t=Object.assign(document.createElement(`pre`),{className:`floe-doc-example`});e5(t,e.example),n.append(t)}return n}function n5(e,t=-1){let n=Object.assign(document.createElement(`div`),{className:`floe-doc`}),r=Object.assign(document.createElement(`div`),{className:`floe-doc-sig`}),i=e.params?e.params.split(`,`).map(e=>e.trim()):[];return r.append(e.name+`(`),i.forEach((e,n)=>{n&&r.append(`, `),r.append(n===t?Object.assign(document.createElement(`b`),{textContent:e}):e)}),r.append(`)`),n.append(r,Object.assign(document.createElement(`div`),{className:`floe-doc-help`,textContent:`Your function, line ${e.line}.`})),n}var r5=V(`<span> </span>`),i5=V(`<!><!>`,1),a5=V(`<code class="example svelte-xhsrs1"></code>`),o5=V(`<button type="button"><span class="sig svelte-xhsrs1"> </span> <span class="text svelte-xhsrs1"> </span> <!></button>`),s5=V(`<h3 class="group svelte-xhsrs1"> </h3> <!>`,1),c5=V(`<p class="hint svelte-xhsrs1"> </p>`),l5=V(`<dt class="svelte-xhsrs1"> </dt><dd class="svelte-xhsrs1"> </dd>`,1),u5=V(`<li class="svelte-xhsrs1"><span class="swatch svelte-xhsrs1"></span><span class="index svelte-xhsrs1"></span><span class="name"> </span></li>`),d5=V(`<tr><td class="svelte-xhsrs1"></td><td class="svelte-xhsrs1"> </td><td class="svelte-xhsrs1"> </td><td class="svelte-xhsrs1"> </td></tr>`),f5=V(`<h3 class="group svelte-xhsrs1">Machine</h3> <dl class="facts svelte-xhsrs1"></dl> <h3 class="group svelte-xhsrs1">Palette</h3> <ol class="palette svelte-xhsrs1"></ol> <h3 class="group svelte-xhsrs1">Buttons</h3> <table class="keys svelte-xhsrs1"><thead><tr><th class="svelte-xhsrs1">b</th><th class="svelte-xhsrs1">Button</th><th class="svelte-xhsrs1">Player 1</th><th class="svelte-xhsrs1">Player 2</th></tr></thead><tbody></tbody></table>`,1),p5=V(`<section class="help svelte-xhsrs1" aria-label="API help"><div class="theme-toolbar" aria-label="API help bar"><label class="bar-field svelte-xhsrs1"><iconify-icon></iconify-icon><input placeholder="Filter API" aria-label="Filter API"/></label> <button class="icon-button theme-control" type="button" aria-label="Clear filter (Esc)"><iconify-icon></iconify-icon></button></div> <div class="list svelte-xhsrs1"><p class="hint svelte-xhsrs1">Click inserts the name, Shift+click the example.</p> <!> <!></div></section>`);function m5(e,t){tc(t,!0);let n=J(t,`active`,3,``),r=N(``),i,a=[...d6()],o=C4(),s=[[`Screen`,`160 × 120, 60 fps`],[`Colours`,`16, 0 is transparent in spr and map`],[`Sprites`,`256 tiles of 8 × 8, 8 flags each`],[`Map`,`128 × 64 cells`],[`Sound`,`4 channels, 64 SFX, 64 patterns, 8 songs`],[`Storage`,`64 numbers (store, recall)`]],c=e=>({arrowleft:`←`,arrowright:`→`,arrowup:`↑`,arrowdown:`↓`})[e]??e.toUpperCase();function l(e,t){let n=t.trim().toLowerCase();return n?e.map(([e,t])=>[e,e.toLowerCase().includes(n)?t:t.filter(e=>(e.name+` `+e.help).toLowerCase().includes(n))]).filter(([,e])=>e.length):e}let u=M(()=>l(a,z(r)));nf(()=>{n()&&i&&nh().then(()=>i.querySelector(`[data-name="${n()}"]`)?.scrollIntoView({block:`nearest`}))});var d=p5(),f=F(d),p=F(f),m=F(p);q(m,`icon`,`mdi:magnify`),G(m,1,`svelte-xhsrs1`);var h=L(m);d1(h),j(p);var g=L(p,2);q(F(g),`icon`,`mdi:close`),j(g),j(f);var _=L(f,2),v=L(F(_),2);u_(v,17,()=>z(u),([e,t])=>e,(e,r)=>{let i=lc(()=>Ca(z(r),2)),a=()=>z(i)[0],o=()=>z(i)[1];var s=s5(),c=Su(s),l=I(c,!0);u_(L(c,2),17,o,e=>e.name,(e,r)=>{var i=o5(),a=F(i),o=I(a,!0),s=L(a,2),c=I(s,!0),l=L(s,2),u=e=>{var t=a5();u_(t,21,()=>Ex(z(r).example),n_,(e,t,n)=>{var r=i5(),i=Su(r),a=e=>{var t=ug();t.nodeValue=`
`,H(e,t)};yg(i,e=>{n&&e(a)}),u_(L(i),17,()=>z(t),n_,(e,t)=>{var n=dg(),r=Su(n),i=e=>{var n=r5(),r=I(n,!0);R(()=>{G(n,1,W(z(t).cls),`svelte-xhsrs1`),U(r,z(t).text)}),H(e,n)},a=e=>{var n=ug();R(()=>U(n,z(t).text)),H(e,n)};yg(r,e=>{z(t).cls?e(i):e(a,-1)}),H(e,n)}),H(e,r)}),j(t),H(e,t)};yg(l,e=>{z(r).example&&e(u)}),j(i),R(e=>{G(i,1,W([`entry`,{active:z(r).name===n()}]),`svelte-xhsrs1`),K(i,`data-name`,z(r).name),U(o,e),U(c,z(r).help)},[()=>f6(z(r))]),B(`click`,i,e=>t.oninsert(e.shiftKey?z(r).example:z(r).name)),H(e,i)}),R(()=>U(l,a())),H(e,s)},e=>{var t=c5(),n=I(t);R(()=>U(n,`No API name or help matches “${z(r)??``}”.`)),H(e,t)});var y=L(v,2),b=e=>{var t=f5(),n=L(Su(t),2);u_(n,21,()=>s,n_,(e,t)=>{let n=lc(()=>Ca(z(t),2)),r=()=>z(n)[0],i=()=>z(n)[1];var a=l5(),o=Su(a),s=I(o,!0),c=I(L(o),!0);R(()=>{U(s,r()),U(c,i())}),H(e,a)}),j(n);var r=L(n,4);u_(r,21,()=>S4,n_,(e,t,n)=>{var r=u5(),i=F(r);let a;var s=L(i);s.textContent=n;var c=I(L(s),!0);j(r),R(()=>{a=S_(i,``,a,{background:o[n]}),U(c,z(t).name)}),H(e,r)}),j(r);var i=L(r,4),a=L(F(i));u_(a,21,()=>x4,n_,(e,t,n)=>{var r=d5(),i=F(r);i.textContent=n;var a=L(i),o=I(a,!0),s=L(a),l=I(s,!0),u=I(L(s),!0);j(r),R((e,n)=>{U(o,z(t)),U(l,e),U(u,n)},[()=>Cb[0][n].map(c).join(` `),()=>Cb[1][n].map(c).join(` `)]),H(e,r)}),j(a),j(i),H(e,t)},x=M(()=>!z(r).trim());yg(y,e=>{z(x)&&e(b)}),j(_),T1(_,e=>i=e,()=>i),j(d),R(()=>g.disabled=!z(r)),B(`keydown`,h,e=>{e.key===`Escape`&&P(r,``)}),y1(h,()=>z(r),e=>P(r,e)),B(`click`,g,()=>{P(r,``)}),H(e,d),nc()}Eh([`keydown`,`click`]);var h5=E.define();function g5(e){for(let t=e.length-1;t>=0;t--){let n=e[t];if(n.kind===`error`&&n.line)return{line:n.line,message:n.text.split(`
`)[0].replace(/^[^:\n]*:\d+:\s*/,``),id:n.id};if(n.kind===`info`&&/^(run|loaded) /.test(n.text))return null}return null}var _5=class extends m{constructor(e){super(),this.message=e}eq(e){return e.message===this.message}toDOM(){return Object.assign(document.createElement(`span`),{className:`cm-floe-error-note`,textContent:this.message})}},v5=new class extends se{elementClass=`cm-floe-error-gutter`},y5=T.define({create:()=>null,update(e,t){for(let e of t.effects)if(e.is(h5))return!e.value||e.value.line>t.state.doc.lines?null:{pos:t.state.doc.line(e.value.line).from,message:e.value.message,id:e.value.id};return e&&t.docChanged?{...e,pos:t.changes.mapPos(e.pos)}:e},provide:e=>[n.decorations.compute([e],t=>{let n=t.field(e);if(!n)return ce.none;let r=t.doc.lineAt(n.pos);return ce.set([ce.line({class:`cm-floe-error-line`}).range(r.from),ce.widget({widget:new _5(n.message),side:1}).range(r.to)])}),u.compute([e],t=>{let n=t.field(e);return n?d.of([v5.range(t.doc.lineAt(n.pos).from)]):d.empty})]}),b5=y5,x5=[{label:`if`,template:`if \${cond} then
	\${}
end`,detail:`if … then … end`},{label:`elseif`,template:"elseif ${cond} then\n	${}",detail:`elseif … then`},{label:`for`,template:"for ${i} = ${1}, ${n} do\n	${}\nend",detail:`for i = 1, n do … end`},{label:`for`,template:"for ${k}, ${v} in pairs(${t}) do\n	${}\nend",detail:`for k, v in pairs(t)`},{label:`for`,template:"for ${i}, ${v} in ipairs(${t}) do\n	${}\nend",detail:`for i, v in ipairs(t)`},{label:`while`,template:`while \${cond} do
	\${}
end`,detail:`while … do … end`},{label:`repeat`,template:`repeat
	\${}
until \${cond}`,detail:`repeat … until`},{label:`function`,template:`function \${name}(\${})
	
end`,detail:`function … end`},{label:`local function`,template:`local function \${name}(\${})
	
end`,detail:`local function … end`}];function S5(e){let t=[],n=new Set;e.split(`
`).forEach((e,r)=>{let i=/^\s*(?:local\s+)?function\s+([A-Za-z_][\w.:]*)\s*\(([^)]*)\)/.exec(e);if(i){t.push({name:i[1],params:i[2].trim(),line:r+1});return}let a=/^\s*(?:local\s+)?([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=(?!=)/.exec(e);if(a)for(let e of a[1].split(`,`))n.add(e.trim())});let r=new Set(t.map(e=>e.name));return{functions:t,variables:[...n].filter(e=>!r.has(e)&&!sx.includes(e))}}var C5={code:null,symbols:null};function w5(e){let t=e.doc.toString();return C5.code!==t&&(C5={code:t,symbols:S5(t)}),C5.symbols}var T5=u6.map(e=>O(Tx(e),{label:e.name,type:e.callback?`callback`:`function`,detail:e.callback?`callback`:`(${e.args})`,info:()=>t5(e),boost:2})),E5=[...sx.map(e=>({label:e,type:`keyword`,detail:`keyword`,boost:-1})),...[`true`,`false`,`nil`].map(e=>({label:e,type:`constant`,detail:`value`,boost:-1})),...x5.map(({label:e,template:t,detail:n})=>O(t,{label:e,type:`keyword`,detail:n,boost:-2}))],e7=[...Object.keys(cx).map(e=>({label:e,type:`namespace`,detail:`Lua library`,boost:-3})),...lx.map(e=>({label:e,type:`function`,detail:`Lua`,boost:-3}))],t7=r((e,t)=>{let n=e.state.wordAt(t);if(!n)return null;let r=e.state.sliceDoc(n.from,n.to);if(e.state.sliceDoc(n.from-1,n.from)===`.`)return null;let i=Cx.get(r),a=!i&&w5(e.state).functions.find(e=>e.name===r);return!i&&!a?null:{pos:n.from,end:n.to,above:!0,create:()=>({dom:i?t5(i):n5(a)})}});function n7(e){let t=[];for(let n=0;n<e.length;n++){let r=e[n];if(r===`-`&&e[n+1]===`-`)break;if(r===`"`||r===`'`){let t=e.indexOf(r,n+1);if(t<0)return null;n=t}else r===`(`||r===`{`||r===`[`?t.push({at:n,ch:r,arg:0}):r===`)`||r===`}`||r===`]`?t.pop():r===`,`&&t.length&&t.at(-1).arg++}let n=t.at(-1);if(!n||n.ch!==`(`)return null;let r=/([A-Za-z_]\w*)\s*$/.exec(e.slice(0,n.at));return r?{name:r[1],arg:n.arg}:null}function r7(e){let t=e.selection.main,n=e.doc.lineAt(t.head),r=n7(e.sliceDoc(n.from,t.head));if(!r)return null;let i=Cx.get(r.name),a=!i&&w5(e).functions.find(e=>e.name===r.name);return!i&&!a||i&&!wx(i).length?null:{pos:t.head,above:!0,strictSide:!0,create:()=>{let e=i?t5(i,Math.min(r.arg,wx(i).length-1)):n5(a,r.arg);return{dom:e,mount(){e.parentElement?.classList.add(`floe-signature`)}}}}}var i7=T.define({create:r7,update(e,t){return t.docChanged||t.selection?r7(t.state):e},provide:e=>c.from(e)}),a7=V(`<button type="button"><iconify-icon></iconify-icon></button>`),o7=V(`<div class="theme-toolbar" aria-label="Replace bar"><label class="bar-field svelte-7afbin"><iconify-icon></iconify-icon><input placeholder="Replace with" aria-label="Replace with" class="svelte-7afbin"/></label> <button class="theme-control sq-3" type="button" title="Enter">Replace</button> <button class="theme-control sq-2" type="button" title="Replace all (Ctrl+Enter)">All</button></div>`),s7=V(`<div class="theme-toolbar" aria-label="Find bar"><label class="bar-field svelte-7afbin"><iconify-icon></iconify-icon><input main-field="true" placeholder="Find" aria-label="Find" class="svelte-7afbin"/></label> <span role="status"> </span> <!> <button class="icon-button theme-control" type="button" aria-label="Previous match (Shift+Enter)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Next match (Enter)"><iconify-icon></iconify-icon></button> <button type="button" aria-label="Replace"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Close (Esc)"><iconify-icon></iconify-icon></button></div> <!>`,1);function c7(e,t){tc(t,!0);let n=N(!1);function r(e){t.view.dispatch({effects:k.of(new _e({...t.panel.query,...e}))})}function i(e){e.key===`Enter`&&(e.preventDefault(),(e.ctrlKey||e.metaKey?ne:le)(t.view))}let a=[{key:`caseSensitive`,icon:`mdi:format-letter-case`,label:`Match case`},{key:`wholeWord`,icon:`mdi:format-letter-matches`,label:`Whole word`},{key:`regexp`,icon:`mdi:regex`,label:`Regular expression`}];var o=s7(),s=Su(o),c=F(s),l=F(c);q(l,`icon`,`mdi:magnify`),G(l,1,`svelte-7afbin`);var u=L(l);d1(u),j(c);var d=L(c,2),f=I(d,!0),p=L(d,2);u_(p,17,()=>a,n_,(e,n)=>{var i=a7(),a=F(i);R(()=>q(a,`icon`,z(n).icon)),j(i),R(()=>{G(i,1,W([`icon-button theme-control`,{on:t.panel.query[z(n).key]}]),`svelte-7afbin`),K(i,`aria-label`,z(n).label),K(i,`aria-pressed`,t.panel.query[z(n).key])}),B(`click`,i,()=>r({[z(n).key]:!t.panel.query[z(n).key]})),H(e,i)});var m=L(p,2);q(F(m),`icon`,`mdi:arrow-up`),j(m);var h=L(m,2);q(F(h),`icon`,`mdi:arrow-down`),j(h);var g=L(h,2);q(F(g),`icon`,`mdi:find-replace`),j(g);var _=L(g,2);q(F(_),`icon`,`mdi:close`),j(_),j(s);var v=L(s,2),y=e=>{var n=o7(),a=F(n),o=F(a);q(o,`icon`,`mdi:swap-horizontal`),G(o,1,`svelte-7afbin`);var s=L(o);d1(s),j(a);var c=L(a,2),l=L(c,2);j(n),R(()=>{f1(s,t.panel.query.replace),c.disabled=!t.panel.count,l.disabled=!t.panel.count}),B(`input`,s,e=>r({replace:e.currentTarget.value})),B(`keydown`,s,i),B(`click`,c,()=>le(t.view)),B(`click`,l,()=>ne(t.view)),H(e,n)};yg(v,e=>{z(n)&&e(y)}),R(()=>{f1(u,t.panel.query.search),G(d,1,W([`joined-control bar-readout sq-3`,{none:t.panel.query.search&&!t.panel.count}]),`svelte-7afbin`),U(f,t.panel.query.search?`${t.panel.current||`–`} / ${t.panel.count}`:``),G(g,1,W([`icon-button theme-control`,{on:z(n)}]),`svelte-7afbin`),K(g,`aria-pressed`,z(n))}),B(`input`,u,e=>r({search:e.currentTarget.value})),B(`keydown`,u,function(e){e.key===`Enter`&&(e.preventDefault(),(e.shiftKey?oe:he)(t.view))}),B(`click`,m,()=>oe(t.view)),B(`click`,h,()=>he(t.view)),B(`click`,g,()=>{P(n,!z(n))}),B(`click`,_,()=>de(t.view)),H(e,o),nc()}Eh([`input`,`keydown`,`click`]);var l7=null,u7=null,d7=null;function f7(e,t){if(!t.valid)return{count:0,current:0};let{from:n,to:r}=e.selection.main,i=0,a=0,o=t.getCursor(e);for(let e=o.next();!e.done;e=o.next())i++,e.value.from===n&&e.value.to===r&&(a=i);return{count:i,current:a}}var p7=[l(),y(),Ce(),Se(),_(),s(),f.allowMultipleSelections.of(!0),o(),a.of(`  `),x(),ue(),pe({override:[function(e){let t=e.matchBefore(/\b([A-Za-z_]\w*)\.(\w*)$/);if(t){let[,e]=/^(\w+)\./.exec(t.text);return e in cx?{from:t.from+e.length+1,options:cx[e].map(t=>({label:t,type:`function`,detail:e})),validFor:/^\w*$/}:null}let n=e.matchBefore(/[A-Za-z_]\w*$/);if(!n&&!e.explicit)return null;let r=e.state.sliceDoc(e.state.doc.lineAt(e.pos).from,e.pos);if(/--/.test(r.replace(/"[^"]*"|'[^']*'/g,``))||/^[^"']*(["'])(?:(?!\1).)*$/.test(r))return null;let{functions:i,variables:a}=w5(e.state),o=n?.text??``,s=[...i.filter(e=>e.name!==o).map(e=>O(`${e.name}(${e.params?e.params.split(`,`).map(e=>`\${${e.trim()}}`).join(`, `):"${}"})`,{label:e.name,type:`method`,detail:`(${e.params}) · line ${e.line}`,boost:1})),...a.filter(e=>e!==o).map(e=>({label:e,type:`variable`,detail:`global`,boost:0}))];return{from:n?n.from:e.pos,options:[...T5,...s,...E5,...e7],validFor:/^\w*$/}}],icons:!1}),S(),h(),p(),fe({wholeWords:!0}),ve({top:!0,createPanel:function(e){let t=Object.assign(document.createElement(`div`),{className:`floe-search`});t.addEventListener(`keydown`,t=>{w(e,t,`search-panel`)&&t.preventDefault()});let n=fu({query:ee(e.state),...f7(e.state,ee(e.state))}),r=null;return{dom:t,top:!0,mount(){r=mg(c7,{target:t,props:{view:e,panel:n}}),t.querySelector(`[main-field]`).select()},update(e){let t=ee(e.state);(e.docChanged||e.selectionSet||!t.eq(n.query))&&Object.assign(n,{query:t,...f7(e.state,t)})},destroy(){r&&function(e,t){let n=_g.get(e);return n?(_g.delete(e),n(t)):Promise.resolve()}(r)}}}}),me.highest(C.of([{key:`Mod-Enter`,run:()=>!0}])),C.of([...ae,...ye,...re,...te,...ie,xe]),bx,Sx,t7,i7,b5,n.contentAttributes.of({"aria-label":`Cart code`}),n.updateListener.of(e=>l7?.(e))],m7=e=>f.create({doc:e,extensions:p7});function h7(e,{cartRev:t,code:r,onUpdate:i}){l7=i;let a=u7&&u7.cartRev===t&&u7.state.doc.toString()===r,o=new n({parent:e,state:a?u7.state:m7(r)});return d7=a?u7.scroll:null,o.scrollDOM.addEventListener(`scroll`,()=>{o.scrollDOM.isConnected&&(d7=o.scrollSnapshot())},{passive:!0}),a&&g7(o,u7.scroll),o}function g7(e,t){if(e.scrollDOM.clientHeight){e.dispatch({effects:t});return}let n=new ResizeObserver(()=>{e.scrollDOM.clientHeight&&(n.disconnect(),e.dispatch({effects:t}))});n.observe(e.scrollDOM)}var _7=`set.cart`;function v7(e,t){if(e.dom.parentNode===t)return;let n=d7??e.scrollSnapshot();t.append(e.dom),e.requestMeasure(),g7(e,n)}function y7(e,t){let{from:n,to:r}=e.state.selection.main;e.dispatch({changes:{from:n,to:r,insert:t},selection:{anchor:n+t.length},scrollIntoView:!0,userEvent:`input`}),e.focus()}var b7=`penguin-console.code`,x7={help:!0,splits:[.62],fontSteps:0,...JSON.parse(localStorage.getItem(b7)??`{}`)},S7=0;S4.forEach((e,t)=>document.documentElement.style.setProperty(`--floe-${e.name}`,C4()[t]));var C7=V(`<span class="author svelte-1a75yrz"> </span>`),w7=V(`<span class="bar-text title svelte-1a75yrz"><span class="name svelte-1a75yrz"> </span><!></span>`),T7=V(`<div class="bar-fill"></div>`),E7=V(`<span class="joined-control bar-readout sq-3" role="status" aria-label="Cursor position"> </span>`),e9=V(`<span class="joined-control bar-readout sq-2" aria-label="Text size"> </span>`),t9=V(`<div class="pane svelte-1a75yrz"></div>`),n9=V(`<div class="pane svelte-1a75yrz"><!></div>`),r9=V(`<section class="editor svelte-1a75yrz" aria-label="Code editor"><div class="theme-toolbar" aria-label="Code bar"><button class="icon-button theme-control" type="button" aria-label="Cart info"><iconify-icon></iconify-icon></button> <!> <!> <button class="icon-button theme-control" type="button" aria-label="Smaller text (Ctrl+-)"><iconify-icon></iconify-icon></button> <!> <button class="icon-button theme-control" type="button" aria-label="Larger text (Ctrl+=)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Find (Ctrl+F)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Toggle comment (Ctrl+/)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Run (Ctrl+R)"><iconify-icon></iconify-icon></button> <button type="button" aria-label="API help (F1)"><iconify-icon></iconify-icon></button></div> <div class="body svelte-1a75yrz"><!></div></section> <!>`,1);function i9(e,t){tc(t,!0);let r=N(null),i=0,a=N(fu({line:1,col:1})),o=N(``),s=N(fu(x7.help)),c=N(fu(x7.splits)),l=N(fu(x7.fontSteps)),u=N(0),d=N(0),f=N(fu({step:0,line:0})),p,m=M(()=>(Y.rev.meta,Y.cartRev,{...X().meta})),h=M(()=>z(u)+z(l)*1),g={buttons:7,cursor:3,size:2,title:4},_=M(()=>z(f).step?Math.floor((z(d)-z(f).line)/z(f).step):1/0),v=M(()=>({size:z(_)>=g.buttons+g.cursor+g.size+g.title,title:z(_)>=g.buttons+g.cursor+g.title,cursor:z(_)>=g.buttons+g.cursor}));nf(()=>{localStorage.setItem(b7,JSON.stringify({help:z(s),splits:z(c),fontSteps:z(l)}))});function y(e){e.docChanged&&!e.transactions.some(e=>e.isUserEvent(`set.cart`))&&(X().code=e.state.doc.toString(),fb(`code`)),(e.docChanged||e.selectionSet)&&x(e.state)}function x(e){let t=e.selection.main.head,n=e.doc.lineAt(t);P(a,{line:n.number,col:t-n.from+1},!0);let r=function(e){let t=e.selection.main.head,n=e.wordAt(t)??e.wordAt(Math.max(0,t-1));return n?e.sliceDoc(n.from,n.to):``}(e);P(o,Cx.has(r)?r:``,!0)}function S(e){sh(()=>{z(r)?v7(z(r),e):(P(r,h7(e,{cartRev:Y.cartRev,code:X().code,onUpdate:y}),!0),i=Y.cartRev,x(z(r).state))})}s0(()=>{let e=getComputedStyle(document.documentElement),t=t=>parseFloat(e.getPropertyValue(t));P(u,t(`--code-font-size`),!0),P(f,{step:t(`--toolbar-height`)-t(`--line-width`),line:t(`--line-width`)},!0)}),c0(()=>{z(r)&&function(e,t){u7={cartRev:t,state:e.state,scroll:d7??e.scrollSnapshot()},l7=null,e.destroy()}(z(r),i)}),nf(()=>{let e=Y.cartRev;z(r)&&e!==i&&(function(e,t){e.setState(m7(t)),e.scrollDOM.scrollTo(0,0),d7=null}(z(r),X().code),i=e,x(z(r).state))}),nf(()=>{Y.rev.code,z(r)&&Y.cartRev===i&&X().code!==z(r).state.doc.toString()&&function(e,t){e.dispatch({changes:{from:0,to:e.state.doc.length,insert:t},userEvent:_7})}(z(r),X().code)}),nf(()=>{let e=g5(Z.log);z(r)&&(e?.id??null)!==function(e){let t=e.field(y5,!1);return t?t.id:null}(z(r).state)&&function(e,t){e.dispatch({effects:h5.of(t)})}(z(r),e)}),nf(()=>{let e=Y.gotoLine;z(r)&&e&&e.at!==S7&&(S7=e.at,function(e,t){let r=e.state.doc.line(Math.min(Math.max(1,t),e.state.doc.lines)),i=r.from+/^\s*/.exec(r.text)[0].length;e.dispatch({selection:{anchor:i,head:r.to},effects:n.scrollIntoView(r.from,{y:`center`})}),e.focus()}(z(r),e.line))}),nf(()=>{z(h),z(r)&&nh().then(()=>z(r).requestMeasure())});function C(){let e=z(r)?.hasFocus;P(s,!z(s)),e&&nh().then(()=>z(r).focus())}function w(e){z(u)+(z(l)+e)*1>=1&&P(l,z(l)+e),z(r)?.focus()}function T(e){let t=e=>{let t=e.ctrlKey||e.metaKey;t&&(e.key===`=`||e.key===`+`)?(e.preventDefault(),w(1)):t&&e.key===`-`?(e.preventDefault(),w(-1)):e.key===`F1`&&(e.preventDefault(),C())};return e.addEventListener(`keydown`,t),()=>e.removeEventListener(`keydown`,t)}var E=r9(),D=Su(E);let O;var ee=F(D),te=F(ee);q(F(te),`icon`,`mdi:card-text-outline`),j(te);var ne=L(te,2),re=e=>{var t=w7(),n=F(t),r=I(n,!0),i=L(n),a=e=>{var t=C7(),n=I(t);R(()=>U(n,`by ${z(m).author??``}`)),H(e,t)};yg(i,e=>{z(m).author&&e(a)}),j(t),R(()=>U(r,z(m).title||`untitled`)),H(e,t)},k=e=>{H(e,T7())};yg(ne,e=>{z(v).title?e(re):e(k,-1)});var ie=L(ne,2),ae=e=>{var t=E7(),n=I(t);R(()=>U(n,`Ln ${z(a).line??``} Col ${z(a).col??``}`)),H(e,t)};yg(ie,e=>{z(v).cursor&&e(ae)});var oe=L(ie,2);q(F(oe),`icon`,`mdi:format-font-size-decrease`),j(oe);var se=L(oe,2),ce=e=>{var t=e9(),n=I(t);R(()=>U(n,`${z(h)??``} px`)),H(e,t)};yg(se,e=>{z(v).size&&e(ce)});var le=L(se,2);q(F(le),`icon`,`mdi:format-font-size-increase`),j(le);var ue=L(le,2);q(F(ue),`icon`,`mdi:magnify`),j(ue);var de=L(ue,2);q(F(de),`icon`,`mdi:comment-outline`),j(de);var fe=L(de,2);q(F(fe),`icon`,`mdi:play`),j(fe);var pe=L(fe,2);q(F(pe),`icon`,`mdi:book-open-page-variant-outline`),j(pe),j(ee);var me=L(ee,2),he=F(me),_e=e=>{y2(e,{orientation:`horizontal`,snapFrom:`end`,get splits(){return z(c)},set splits(e){P(c,e,!0)},children:(e,t=ya)=>{var n=dg(),i=Su(n),a=e=>{var t=t9();b_(t,()=>S),H(e,t)},s=e=>{var t=n9();m5(F(t),{get active(){return z(o)},oninsert:e=>y7(z(r),e)}),j(t),H(e,t)};yg(i,e=>{t()===0?e(a):e(s,-1)}),H(e,n)},$$slots:{default:!0}})},ve=e=>{var t=t9();b_(t,()=>S),H(e,t)};yg(he,e=>{z(s)?e(_e):e(ve,-1)}),j(me),j(D),b_(D,()=>T),T1(ox(L(D,2),{}),e=>p=e,()=>p),R(()=>{O=S_(D,``,O,{"--code-font-size-now":`calc(var(--code-font-size) + ${z(l)??``} * var(--code-font-step))`}),oe.disabled=z(u)+(z(l)-1)<1,ue.disabled=!z(r),de.disabled=!z(r),G(pe,1,W([`icon-button theme-control`,{on:z(s)}]),`svelte-1a75yrz`),K(pe,`aria-pressed`,z(s))}),B(`click`,te,()=>p.open()),B(`click`,oe,()=>w(-1)),B(`click`,le,()=>w(1)),B(`click`,ue,()=>function(e){ge(e)}(z(r))),B(`click`,de,()=>function(e){b(e),e.focus()}(z(r))),B(`click`,fe,()=>Z.run()),B(`click`,pe,C),C1(ee,`clientWidth`,e=>P(d,e)),H(e,E),nc()}Eh([`click`]);var a9=(()=>{let e=new Uint32Array(S4.length),t=new Uint8Array(e.buffer);return S4.forEach(({rgb:e},n)=>t.set([...e,255],n*4)),e})(),o9=[8,9,10,11,12,13,14,15];function s9(e,t){let n=new Uint32Array(t.data.buffer);for(let t=0;t<e.length;t++)n[t]=a9[e[t]&15];return t}function c9(e,t=Object.assign(document.createElement(`canvas`),{width:128,height:128})){let n=t.getContext(`2d`);return n.putImageData(s9(e,n.createImageData(128,128)),0,0),t}function l9(e){return[e%16*8,Math.floor(e/16)*8]}function u9(){let e=getComputedStyle(document.documentElement),t=t=>e.getPropertyValue(`--${t}`).trim();return{line:t(`line`),strong:t(`strong-line`),accent:t(`accent`),text:t(`text`),canvas:t(`canvas`),panel:t(`panel`),background:t(`background`),artGrid:t(`art-grid`),artGridStrong:t(`art-grid-strong`)}}function d9(e){let t=new MutationObserver(e);return t.observe(document.documentElement,{attributes:!0,attributeFilter:[`data-theme`,`data-family`]}),()=>t.disconnect()}function f9(e,t,n){let r=devicePixelRatio||1,i=Math.round(t*r),a=Math.round(n*r);(e.width!==i||e.height!==a)&&Object.assign(e,{width:i,height:a});let o=e.getContext(`2d`);return o.setTransform(r,0,0,r,0,0),o.imageSmoothingEnabled=!1,{context:o,ratio:r}}function p9(e,t){return(Math.round(e*t)+.5)/t}function m9(e,t,n,r,{x0:i,y0:a,x1:o,y1:s},c){e.beginPath();for(let r of n){let n=p9(r,t);e.moveTo(n,a),e.lineTo(n,s)}for(let n of r){let r=p9(n,t);e.moveTo(i,r),e.lineTo(o,r)}e.lineWidth=1/t,e.strokeStyle=c,e.stroke()}function h9(e,t,{x:n,y:r,w:i,h:a},o,s=[]){let c=p9(n,t),l=p9(r,t),u=p9(n+i-1/t,t),d=p9(r+a-1/t,t);e.setLineDash(s),e.lineWidth=1/t,e.strokeStyle=o,e.strokeRect(c,l,u-c,d-l),e.setLineDash([])}function g9(e){return`${e} ${S4[e].name}`}function _9(e,t,n,r){let i=[],a=Math.abs(n-e),o=-Math.abs(r-t),s=e<n?1:-1,c=t<r?1:-1,l=a+o,u=e,d=t;for(;;){if(i.push([u,d]),u===n&&d===r)return i;let e=2*l;e>=o&&(l+=o,u+=s),e<=a&&(l+=a,d+=c)}}function v9(e,t,n,r){return{x:Math.min(e,n),y:Math.min(t,r),w:Math.abs(n-e)+1,h:Math.abs(r-t)+1}}function y9(e,t,n,r,i){let{x:a,y:o,w:s,h:c}=v9(e,t,n,r),l=[];for(let e=0;e<c;e++)for(let t=0;t<s;t++)(i||t===0||e===0||t===s-1||e===c-1)&&l.push([a+t,o+e]);return l}function b9(e,t,n,r,i){let{x:a,y:o,w:s,h:c}=v9(e,t,n,r),l=s/2,u=c/2,d=(e,t)=>e>=0&&t>=0&&e<s&&t<c&&((e+.5-l)/l)**2+((t+.5-u)/u)**2<=1,f=[];for(let e=0;e<c;e++)for(let t=0;t<s;t++)d(t,e)&&(!i&&d(t-1,e)&&d(t+1,e)&&d(t,e-1)&&d(t,e+1)||f.push([a+t,o+e]));return f}function x9(e,t,n,r,i){let a=n-e,o=r-t,s=Math.abs(a),c=Math.abs(o);if(i===`line`&&c*2<s)return[n,t];if(i===`line`&&s*2<c)return[e,r];let l=Math.max(s,c);return[e+Math.sign(a||1)*l,t+Math.sign(o||1)*l]}function S9(e,t,n,r,i){let a=new Uint8Array(t*n),o=e[i*t+r],s=[i*t+r];for(a[i*t+r]=1;s.length;){let r=s.pop(),i=r%t,c=(r-i)/t;for(let[r,l]of[[i-1,c],[i+1,c],[i,c-1],[i,c+1]]){let i=l*t+r;r<0||l<0||r>=t||l>=n||a[i]||e[i]!==o||(a[i]=1,s.push(i))}}return a}function C9(e,t,n,r,i){let a=(e,t)=>(e%t+t)%t;return e.data[a(n-i,e.h)*e.w+a(t-r,e.w)]}function w9(e,t,n,r,i=0){let a=new Uint8Array(r.w*r.h);for(let o=0;o<r.h;o++)for(let s=0;s<r.w;s++){let c=r.x+s,l=r.y+o;a[o*r.w+s]=c>=0&&l>=0&&c<t&&l<n?e[l*t+c]:i}return a}function T9(e,t,n,r,i,a=-1){for(let o=0;o<r.h;o++)for(let s=0;s<r.w;s++){let c=r.x+s,l=r.y+o,u=i[o*r.w+s];c>=0&&l>=0&&c<t&&l<n&&u!==a&&(e[l*t+c]=u)}return e}function E9(e,t,n){let r=new Uint8Array(t*n);for(let i=0;i<n;i++)for(let n=0;n<t;n++)r[i*t+n]=e[i*t+(t-1-n)];return r}function eS(e,t,n){let r=new Uint8Array(t*n);for(let i=0;i<n;i++)r.set(e.subarray((n-1-i)*t,(n-i)*t),i*t);return r}function tS(e,t,n){let r=new Uint8Array(t*n);for(let i=0;i<n;i++)for(let a=0;a<t;a++)r[a*n+(n-1-i)]=e[i*t+a];return r}function nS(e,t,n,r,i){let a=new Uint8Array(t*n),o=(e,t)=>(e%t+t)%t;for(let s=0;s<n;s++)for(let c=0;c<t;c++)a[o(s+i,n)*t+o(c+r,t)]=e[s*t+c];return a}function rS(e,t,n){return!!e&&t>=e.x&&n>=e.y&&t<e.x+e.w&&n<e.y+e.h}function iS(e,t){return e.x<t.x+t.w&&t.x<e.x+e.w&&e.y<t.y+t.h&&t.y<e.y+e.h}var aS=V(`<div class="sheet-area svelte-h38230"><canvas tabindex="-1"></canvas></div>`);function oS(e,t){tc(t,!0);let n=[4,3],r=J(t,`selection`,3,null),i=J(t,`grid`,3,!0),a=J(t,`label`,3,`Sprite sheet`),o=J(t,`onpick`,3,void 0),s=J(t,`onmove`,3,void 0),c=J(t,`onhover`,3,void 0),l=N(void 0),u=N(void 0),d=N(0),f=N(0),p=N(null),m=N(null),h=N(fu(u9())),g=null,_=M(()=>Math.max(1,Math.floor(Math.min(z(d)/128,z(f)/128))));s0(()=>d9(()=>{P(h,u9(),!0)})),nf(()=>{Y.rev.gfx,Y.cartRev,g=c9(X().gfx,g??void 0),v(z(_),r(),z(p),z(m),i(),z(h))});function v(e,t,r,i,a,o){if(!z(u))return;let s=128*e,c=128*e,{context:l,ratio:d}=f9(z(u),s,c);l.clearRect(0,0,s,c),l.drawImage(g,0,0,s,c);let f=8*e,p=e=>Array.from({length:e-1},(e,t)=>(t+1)*f);a&&m9(l,d,p(16),p(16),{x0:0,y0:0,x1:s,y1:c},o.artGrid);let m=e=>({x:e.x*f,y:e.y*f,w:e.w*f,h:e.h*f});r&&h9(l,d,m({x:r.tx,y:r.ty,w:1,h:1}),o.text),t&&(h9(l,d,m(t),o.accent),h9(l,d,{...m(t),x:m(t).x+1/d,y:m(t).y+1/d,w:m(t).w-2/d,h:m(t).h-2/d},o.background)),i?.kind===`move`&&t&&h9(l,d,m({...t,x:t.x+i.x1-i.x0,y:t.y+i.y1-i.y0}),o.accent,n)}function y(e){let t=z(u).getBoundingClientRect(),n=8*z(_),r=(e,t)=>Math.max(0,Math.min(t-1,e));return{tx:r(Math.floor((e.clientX-t.left)/n),16),ty:r(Math.floor((e.clientY-t.top)/n),16),px:Math.floor((e.clientX-t.left)/z(_)),py:Math.floor((e.clientY-t.top)/z(_))}}function b(e){let{tx:t,ty:n,px:r,py:i}=y(e),a=r>=0&&i>=0&&r<128&&i<128;P(p,a?{tx:t,ty:n}:null,!0),c()?.(a?{tile:n*16+t,x:r,y:i,colour:X().gfx[i*128+r]}:null)}var x=aS(),S=F(x);let C;T1(S,e=>P(u,e),()=>z(u)),j(x),T1(x,e=>P(l,e),()=>z(l)),R((e,t,n)=>{G(S,1,e,`svelte-h38230`),K(S,`aria-label`,a()),C=S_(S,``,C,{width:`${128*z(_)}px`,height:`${128*z(_)}px`,left:t,top:n})},[()=>W([`sheet`,{movable:!!s()}]),()=>`${Math.max(0,Math.floor((z(d)-128*z(_))/2))}px`,()=>`${Math.max(0,Math.floor((z(f)-128*z(_))/2))}px`]),B(`pointerdown`,S,function(e){if(e.button!==0)return;z(u).focus(),z(u).setPointerCapture(e.pointerId);let{tx:t,ty:n}=y(e),i=s()&&rS(r(),t,n)?`move`:`pick`;P(m,{kind:i,x0:t,y0:n,x1:t,y1:n,copy:e.ctrlKey||e.metaKey},!0),i===`pick`&&o()?.(v9(t,n,t,n),!1)}),B(`pointermove`,S,function(e){if(b(e),!z(m))return;let{tx:t,ty:n}=y(e);(t!==z(m).x1||n!==z(m).y1)&&(P(m,{...z(m),x1:t,y1:n},!0),z(m).kind===`pick`&&o()?.(v9(z(m).x0,z(m).y0,t,n),!1))}),B(`pointerup`,S,function(e){if(!z(m))return;let t=z(m);P(m,null),t.kind===`pick`?o()?.(v9(t.x0,t.y0,t.x1,t.y1),!0):(t.x1!==t.x0||t.y1!==t.y0)&&s()?.(r(),{x:r().x+t.x1-t.x0,y:r().y+t.y1-t.y0},t.copy||e.ctrlKey||e.metaKey)}),Th(`pointercancel`,S,()=>{P(m,null)}),Th(`pointerleave`,S,()=>{z(m)||(P(p,null),c()?.(null))}),C1(x,`clientWidth`,e=>P(d,e)),C1(x,`clientHeight`,e=>P(f,e)),H(e,x),nc()}Eh([`pointerdown`,`pointermove`,`pointerup`]);var sS=V(`<span class="mark svelte-14twjzd">A</span>`),cS=V(`<span class="mark svelte-14twjzd">B</span>`),lS=V(`<button type="button"><!><!></button>`),uS=V(`<div class="palette svelte-14twjzd" role="group" aria-label="Palette"></div>`);function dS(e,t){tc(t,!0);let n=C4();function r(e){let[t,n,r]=e.map(e=>{let t=e/255;return t<=.04045?t/12.92:((t+.055)/1.055)**2.4});return .2126*t+.7152*n+.0722*r}var i=uS();u_(i,21,()=>S4,n_,(e,i,a)=>{var o=lS();let s;var c=F(o),l=e=>{H(e,sS())};yg(c,e=>{a===t.a&&e(l)});var u=L(c),d=e=>{H(e,cS())};yg(u,e=>{a===t.b&&e(d)}),j(o),R((e,r)=>{G(o,1,e,`svelte-14twjzd`),K(o,`title`,r),K(o,`aria-pressed`,a===t.a||a===t.b),s=S_(o,``,s,{background:n[a]})},[()=>W([`swatch`,{"light-ink":r(z(i).rgb)<.5}]),()=>g9(a)]),B(`click`,o,()=>t.onpick(a,`a`)),B(`contextmenu`,o,e=>{e.preventDefault(),t.onpick(a,`b`)}),H(e,o)}),j(i),H(e,i),nc()}Eh([`click`,`contextmenu`]);function fS(e){return t=>{for(let[n,r]of Object.entries(e))t.addEventListener(n,r);return()=>{for(let[n,r]of Object.entries(e))t.removeEventListener(n,r)}}}var pS=fu({tool:`pencil`,colourA:7,colourB:0,size:1,grid:!0,clipboard:null}),Q=fu({tool:`pencil`,grid:!1,screens:!0,flag:-1,brush:{w:1,h:1,data:Uint8Array.of(1),sheet:{x:1,y:0,w:1,h:1},sprite:1},clipboard:null,viewport:null}),mS=V(`<button type="button"><iconify-icon></iconify-icon></button>`),hS=V(`<button type="button"> </button>`),gS=V(`<button type="button"><span class="dot svelte-4vtb8r"></span> </button>`),_S=V(`<div class="pane top svelte-4vtb8r"><div class="edit-area svelte-4vtb8r"><canvas tabindex="-1" aria-label="Sprite pixels"></canvas></div> <div class="side svelte-4vtb8r"><div class="theme-toolbar side-bar svelte-4vtb8r" aria-label="Colours"><span class="bar-label">Colours</span> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Swap colours (X)"><iconify-icon></iconify-icon></button></div> <div class="stacked svelte-4vtb8r"><!></div> <div class="theme-toolbar side-bar stacked svelte-4vtb8r" aria-label="Flags"><span class="bar-label">Flags</span></div> <div class="flags stacked svelte-4vtb8r" role="group" aria-label="Sprite flags"></div> <div class="theme-toolbar side-bar stacked svelte-4vtb8r" aria-label="Preview"><span class="bar-label">Preview</span></div> <div class="preview stacked svelte-4vtb8r"><canvas class="preview-canvas svelte-4vtb8r" aria-label="Sprite preview at 1x and 2x"></canvas></div></div></div>`),vS=V(`<div class="pane bottom svelte-4vtb8r"><div class="theme-toolbar" aria-label="Sheet bar"><span class="bar-label">Sheet</span> <span class="bar-text readout svelte-4vtb8r" role="status"><!></span></div> <div class="sheet-pane svelte-4vtb8r"><!></div></div>`),yS=V(`<section class="editor sprite-editor svelte-4vtb8r" aria-label="Sprite editor"><div class="theme-toolbar" aria-label="Sprite tools"><!> <div class="bar-fill"></div> <button type="button" aria-label="Grid (G)"><iconify-icon></iconify-icon></button></div> <div class="theme-toolbar" aria-label="Sprite bar"><button class="icon-button theme-control" type="button" aria-label="Previous sprite ([)"><iconify-icon></iconify-icon></button> <span class="joined-control bar-readout sq-2" title="Sprite number"> </span> <button class="icon-button theme-control" type="button" aria-label="Next sprite (])"><iconify-icon></iconify-icon></button> <!> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Flip horizontally (H)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Flip vertically (V)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Rotate 90° (T)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Clear (Delete)"><iconify-icon></iconify-icon></button></div> <div class="body svelte-4vtb8r"><!></div></section>`);function bS(e,t){tc(t,!0);let n=[{id:`pencil`,label:`Pencil`,key:`B`,icon:`mdi:pencil`},{id:`line`,label:`Line`,key:`L`,icon:`mdi:vector-line`},{id:`rect`,label:`Rectangle`,key:`R`,icon:`mdi:rectangle-outline`},{id:`rectf`,label:`Filled rectangle`,key:`Shift+R`,icon:`mdi:rectangle`},{id:`ellipse`,label:`Ellipse`,key:`O`,icon:`mdi:ellipse-outline`},{id:`ellipsef`,label:`Filled ellipse`,key:`Shift+O`,icon:`mdi:ellipse`},{id:`fill`,label:`Fill`,key:`F`,icon:`mdi:format-color-fill`},{id:`pick`,label:`Eyedropper`,key:`I`,icon:`mdi:eyedropper`},{id:`select`,label:`Select`,key:`S`,icon:`mdi:select`}],r=[{tiles:1,key:`1`},{tiles:2,key:`2`},{tiles:4,key:`3`}],i={line:!0,rect:!0,rectf:!0,ellipse:!0,ellipsef:!0},a=[3,3],o=C4(),s=N(void 0),c=N(void 0),l=N(void 0),u=N(0),d=N(0),f=N(0),p=N(0),m=N(fu(u9())),h=N(null),g=N(null),_=N(null),v=N(null),y=N(null),b=-1,x=document.createElement(`canvas`),S=M(()=>pS.size),C=M(()=>{let[e,t]=l9(Y.selectedSprite),n=z(S)*8;return{x:Math.min(e,128-n),y:Math.min(t,128-n),w:n,h:n}}),w=M(()=>Math.max(1,Math.floor(Math.min(z(u),z(d))/z(C).w))),T=M(()=>({x:z(C).x/8,y:z(C).y/8,w:z(S),h:z(S)})),E=M(()=>(Y.rev.gfx,Y.cartRev,X().flags[Y.selectedSprite]));s0(()=>d9(()=>{P(m,u9(),!0)})),nf(()=>{let e=Y.rev.gfx;Y.cartRev,sh(()=>{e!==b&&z(g)&&!z(g).pasted&&P(g,null)})}),nf(()=>{Y.selectedSprite,pS.size,sh(ce)}),nf(()=>{Y.rev.gfx,Y.cartRev,ne(z(C),z(w),O(),z(h),z(g),z(v),pS.grid,z(m)),re(O(),z(C))});function D(){fb(`gfx`),b=Y.rev.gfx}function O(){let e=w9(X().gfx,128,128,z(C));return z(_)?.kind===`shape`&&ee(e,z(C).w,z(C).h,te(z(_)),z(_).colour),z(g)&&T9(e,z(C).w,z(C).h,z(g),z(g).data),e}function ee(e,t,n,r,i){for(let[a,o]of r)a>=0&&o>=0&&a<t&&o<n&&(e[o*t+a]=i)}function te({tool:e,x0:t,y0:n,x1:r,y1:i,constrain:a}){let[o,s]=a?x9(t,n,r,i,e===`line`?`line`:`box`):[r,i];return e===`line`?_9(t,n,o,s):e===`rect`||e===`rectf`?y9(t,n,o,s,e===`rectf`):b9(t,n,o,s,e===`ellipsef`)}function ne(e,t,n,r,i,o,s,l){if(!z(c))return;Object.assign(x,{width:e.w,height:e.h}),x.getContext(`2d`).putImageData(s9(n,new ImageData(e.w,e.h)),0,0);let u=e.w*t,d=e.h*t,{context:f,ratio:p}=f9(z(c),u,d);f.drawImage(x,0,0,u,d);let m={x0:0,y0:0,x1:u,y1:d},h=e=>t=>Array.from({length:e-1},(e,n)=>(n+1)*t);s&&t>=4&&m9(f,p,h(e.w)(t).filter((e,t)=>(t+1)%8),h(e.h)(t).filter((e,t)=>(t+1)%8),m,l.artGrid),s&&m9(f,p,h(e.w/8)(8*t),h(e.h/8)(8*t),m,l.artGridStrong);let g=e=>({x:e.x*t,y:e.y*t,w:e.w*t,h:e.h*t});o&&!z(_)&&h9(f,p,g({...o,w:1,h:1}),l.text);let v=i??r;v&&(h9(f,p,g(v),l.background),h9(f,p,g(v),l.accent,a))}function re(e,t){if(!z(l))return;let n=t.w,r=t.w*3+n,i=t.h*2,{context:a}=f9(z(l),r,i);a.clearRect(0,0,r,i),a.drawImage(x,0,t.h/2),a.drawImage(x,t.w+n,0,t.w*2,t.h*2)}function k(e){let t=z(c).getBoundingClientRect();return{x:Math.floor((e.clientX-t.left)/z(w)),y:Math.floor((e.clientY-t.top)/z(w))}}function ie(e){let t=e&&e.x>=0&&e.y>=0&&e.x<z(C).w&&e.y<z(C).h;if(P(v,t?e:null,!0),!t){P(y,null);return}let n=z(C).x+e.x,r=z(C).y+e.y;P(y,{tile:Math.floor(r/8)*16+Math.floor(n/8),x:n,y:r,colour:O()[e.y*z(C).w+e.x]},!0)}function ae(e,t){let n=X().gfx;for(let[r,i]of e)r>=0&&i>=0&&r<z(C).w&&i<z(C).h&&(n[(z(C).y+i)*128+z(C).x+r]=t);D()}function oe(e,t=z(C)){T9(X().gfx,128,128,t,e),D()}function se(){if(!z(g))return;z(g).pasted&&tx(`gfx`,`paste`);let e=z(g).region;oe(T9(w9(X().gfx,128,128,e),e.w,e.h,z(g),z(g).data),e),P(h,le(z(g)),!0),P(g,null)}function ce(){se(),P(h,null)}function le(e){let t=Math.max(0,e.x),n=Math.max(0,e.y),r=Math.min(z(C).w,e.x+e.w),i=Math.min(z(C).h,e.y+e.h);return r>t&&i>n?{x:t,y:n,w:r-t,h:i-n}:null}function ue(){if(z(g)||!z(h))return;tx(`gfx`,`move pixels`);let e=w9(X().gfx,128,128,z(C));P(g,{...z(h),data:w9(e,z(C).w,z(C).h,z(h)),pasted:!1,region:z(C)},!0),oe(T9(e,z(C).w,z(C).h,z(h),new Uint8Array(z(h).w*z(h).h)))}function de(e,t=!1){z(h)&&!z(g)&&ue(),z(g)?P(g,{...z(g),data:e(z(g).data,z(g).w,z(g).h),w:t?z(g).h:z(g).w,h:t?z(g).w:z(g).h},!0):(tx(`gfx`,`transform`),oe(e(w9(X().gfx,128,128,z(C)),z(C).w,z(C).h)))}function fe(){if(z(g)){z(g).pasted?P(g,null):(P(g,null),P(h,null));return}tx(`gfx`,`clear`);let e=z(h)??{x:0,y:0,w:z(C).w,h:z(C).h};oe(T9(w9(X().gfx,128,128,z(C)),z(C).w,z(C).h,e,new Uint8Array(e.w*e.h)))}function pe(){let e=O(),t=z(g)??z(h)??{x:0,y:0,w:z(C).w,h:z(C).h};pS.clipboard={data:z(g)?z(g).data.slice():w9(e,z(C).w,z(C).h,t),w:t.w,h:t.h}}function me(){if(!pS.clipboard)return;let e=z(g)??z(h)??{x:0,y:0};se(),P(g,{x:e.x,y:e.y,w:pS.clipboard.w,h:pS.clipboard.h,data:pS.clipboard.data.slice(),pasted:!0,region:z(C)},!0),pS.tool=`select`}function he(e){if(e.button!==0&&e.button!==2)return;z(c).focus(),z(c).setPointerCapture(e.pointerId);let t=k(e),n=e.button===2?pS.colourB:pS.colourA,r=pS.tool;if(r!==`select`&&ce(),r===`pencil`)tx(`gfx`,`pencil`),ae([[t.x,t.y]],n),P(_,{kind:`pencil`,last:t,colour:n},!0);else if(i[r])P(_,{kind:`shape`,tool:r,x0:t.x,y0:t.y,x1:t.x,y1:t.y,colour:n,constrain:e.shiftKey},!0);else if(r===`fill`){if(!le({...t,w:1,h:1}))return;tx(`gfx`,`fill`),oe(function(e,t,n,r,i,a){let o=S9(e,t,n,r,i);return e.map((e,t)=>o[t]?a:e)}(w9(X().gfx,128,128,z(C)),z(C).w,z(C).h,t.x,t.y,n))}else r===`pick`?(ve(t,e.button===2?`b`:`a`),P(_,{kind:`pick`,which:e.button===2?`b`:`a`},!0)):r===`select`&&(rS(z(g),t.x,t.y)||!z(g)&&rS(z(h),t.x,t.y)?(ue(),P(_,{kind:`move`,dx:t.x-z(g).x,dy:t.y-z(g).y},!0)):(se(),P(h,null),P(_,{kind:`marquee`,x0:t.x,y0:t.y},!0)))}function ge(e){let t=k(e);if(ie(t),z(_)){if(z(_).kind===`pencil`)ae(_9(z(_).last.x,z(_).last.y,t.x,t.y),z(_).colour),P(_,{...z(_),last:t},!0);else if(z(_).kind===`shape`)P(_,{...z(_),x1:t.x,y1:t.y,constrain:e.shiftKey},!0);else if(z(_).kind===`pick`)ve(t,z(_).which);else if(z(_).kind===`move`)P(g,{...z(g),x:t.x-z(_).dx,y:t.y-z(_).dy},!0);else if(z(_).kind===`marquee`){let[n,r]=e.shiftKey?x9(z(_).x0,z(_).y0,t.x,t.y,`box`):[t.x,t.y];P(h,le(v9(z(_).x0,z(_).y0,n,r)),!0)}}}function _e(){if(!z(_))return;let e=z(_);if(P(_,null),e.kind===`shape`){tx(`gfx`,e.tool);let t=w9(X().gfx,128,128,z(C));ee(t,z(C).w,z(C).h,te(e),e.colour),oe(t)}}function ve(e,t){if(!le({...e,w:1,h:1}))return;let n=O()[e.y*z(C).w+e.x];t===`a`?pS.colourA=n:pS.colourB=n}function ye(e){Y.selectedSprite=(e%256+256)%256}function be(e,t){Y.selectedSprite=e.y*16+e.x;let n=Math.max(e.w,e.h);t&&n>1&&(pS.size=r.find(e=>e.tiles>=n)?.tiles??r.at(-1).tiles)}function xe(e,t,n){let r={...e,x:Math.max(0,Math.min(16-e.w,t.x)),y:Math.max(0,Math.min(16-e.h,t.y))};if(r.x===e.x&&r.y===e.y)return;ce(),tx(`gfx`,n?`copy tiles`:`swap tiles`);let i=X(),a=e=>({x:e.x*8,y:e.y*8,w:e.w*8,h:e.h*8}),o=w9(i.gfx,128,128,a(e)),s=w9(i.gfx,128,128,a(r)),c=[16,16],l=w9(i.flags,...c,e),u=w9(i.flags,...c,r);!n&&!iS(e,r)&&(T9(i.gfx,128,128,a(e),s),T9(i.flags,...c,e,u)),T9(i.gfx,128,128,a(r),o),T9(i.flags,...c,r,l),D(),Y.selectedSprite=r.y*16+r.x}function Se(e){if(e8(e.target)||e.altKey)return;let t=e.ctrlKey||e.metaKey,i=e.key.toLowerCase(),a=t=>{e.preventDefault(),e.stopPropagation(),t()};if(t){i===`c`?a(pe):i===`x`?a(()=>{pe(),fe()}):i===`v`?a(me):i===`a`&&a(()=>{se(),pS.tool=`select`,P(h,{x:0,y:0,w:z(C).w,h:z(C).h},!0)});return}let o=n.find(t=>t.key.toLowerCase()===(e.shiftKey?`shift+${i}`:i)),s={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]};o?a(()=>{o.id!==`select`&&ce(),pS.tool=o.id}):i===`g`?a(()=>{pS.grid=!pS.grid}):i===`x`?a(Ce):i===`[`||i===`]`?a(()=>ye(Y.selectedSprite+(i===`]`?1:-1))):r.some(e=>e.key===i)?a(()=>{pS.size=r.find(e=>e.key===i).tiles}):i===`h`?a(()=>de(E9)):i===`v`?a(()=>de(eS)):i===`t`?a(()=>de(tS,!0)):i in s?a(()=>de((e,t,n)=>nS(e,t,n,...s[i]))):i===`delete`||i===`backspace`?a(fe):(i===`enter`||i===`escape`)&&a(ce)}function Ce(){[pS.colourA,pS.colourB]=[pS.colourB,pS.colourA]}let we=(e,t)=>Math.max(0,Math.floor((e-t)/2)),Te=e=>String(e).padStart(3,`0`);var Ee=yS(),et=F(Ee),tt=F(et);u_(tt,17,()=>n,n_,(e,t)=>{var n=mS(),r=F(n);R(()=>q(r,`icon`,z(t).icon)),j(n),R(()=>{G(n,1,W([`icon-button theme-control`,{active:pS.tool===z(t).id}])),K(n,`aria-pressed`,pS.tool===z(t).id),K(n,`aria-label`,`${z(t).label??``} (${z(t).key??``})`)}),B(`click`,n,()=>{z(t).id!==`select`&&ce(),pS.tool=z(t).id}),H(e,n)});var nt=L(tt,4);q(F(nt),`icon`,`mdi:grid`),j(nt),j(et);var rt=L(et,2),it=F(rt);q(F(it),`icon`,`mdi:chevron-left`),j(it);var at=L(it,2),ot=I(at,!0),st=L(at,2);q(F(st),`icon`,`mdi:chevron-right`),j(st);var ct=L(st,2);u_(ct,17,()=>r,n_,(e,t)=>{var n=hS(),r=I(n,!0);R(()=>{G(n,1,W([`icon-button theme-control size`,{active:pS.size===z(t).tiles}]),`svelte-4vtb8r`),K(n,`aria-pressed`,pS.size===z(t).tiles),K(n,`title`,`${z(t).tiles??``}×${z(t).tiles??``} tiles (${z(t).key??``})`),U(r,z(t).tiles*8)}),B(`click`,n,()=>{pS.size=z(t).tiles}),H(e,n)});var lt=L(ct,4);q(F(lt),`icon`,`mdi:flip-horizontal`),j(lt);var ut=L(lt,2);q(F(ut),`icon`,`mdi:flip-vertical`),j(ut);var dt=L(ut,2);q(F(dt),`icon`,`mdi:rotate-right`),j(dt);var ft=L(dt,2);q(F(ft),`icon`,`mdi:delete-outline`),j(ft),j(rt);var pt=L(rt,2);y2(F(pt),{orientation:`vertical`,splits:[.6],children:(e,t=ya)=>{var n=dg(),r=Su(n),i=e=>{var t=_S(),n=F(t),r=F(n);let i;T1(r,e=>P(c,e),()=>z(c)),j(n),T1(n,e=>P(s,e),()=>z(s));var a=L(n,2),m=F(a),h=L(F(m),4);q(F(h),`icon`,`mdi:swap-horizontal`),j(h),j(m);var g=L(m,2);dS(F(g),{get a(){return pS.colourA},get b(){return pS.colourB},onpick:(e,t)=>{t===`a`?pS.colourA=e:pS.colourB=e}}),j(g);var v=L(g,4);u_(v,21,()=>o9,n_,(e,t,n)=>{var r=gS();K(r,`title`,`Flag ${n}`);let i;var a=L(F(r),1,!0);a.nodeValue=n,j(r),R(e=>{G(r,1,W([`flag`,{on:z(E)&1<<n}]),`svelte-4vtb8r`),K(r,`aria-pressed`,e),i=S_(r,``,i,{"--flag-colour":o[z(t)]})},[()=>!!(z(E)&1<<n)]),B(`click`,r,()=>function(e){tx(`gfx`,`flag`),X().flags[Y.selectedSprite]^=1<<e,D()}(n)),H(e,r)}),j(v);var y=L(v,4),b=F(y);let x;T1(b,e=>P(l,e),()=>z(l)),j(y),j(a),j(t),R((e,t,n,a)=>{G(r,1,W([`edit`,{"select-tool":pS.tool===`select`}]),`svelte-4vtb8r`),i=S_(r,``,i,{width:`${z(C).w*z(w)}px`,height:`${z(C).h*z(w)}px`,left:e,top:t}),x=S_(b,``,x,{width:`${z(C).w*4}px`,height:`${z(C).h*2}px`,left:n,top:a})},[()=>`${we(z(u),z(C).w*z(w))??``}px`,()=>`${we(z(d),z(C).h*z(w))??``}px`,()=>`${we(z(f),z(C).w*4)??``}px`,()=>`${we(z(p),z(C).h*2)??``}px`]),B(`pointerdown`,r,he),B(`pointermove`,r,ge),B(`pointerup`,r,_e),Th(`pointercancel`,r,_e),Th(`pointerleave`,r,()=>{z(_)||ie(null)}),B(`contextmenu`,r,e=>e.preventDefault()),C1(n,`clientWidth`,e=>P(u,e)),C1(n,`clientHeight`,e=>P(d,e)),B(`click`,h,Ce),C1(y,`clientWidth`,e=>P(f,e)),C1(y,`clientHeight`,e=>P(p,e)),H(e,t)},a=e=>{var t=vS(),n=F(t),r=L(F(n),2),i=F(r),a=e=>{var t=ug();R((e,n)=>U(t,`tile ${e??``} · x ${z(y).x??``} y ${z(y).y??``} · ${n??``}`),[()=>Te(z(y).tile),()=>g9(z(y).colour)]),H(e,t)},o=e=>{var t=ug();R((e,n,r)=>U(t,`sprite ${e??``} · ${z(S)??``}×${z(S)??``} tiles · A ${n??``} · B ${r??``}`),[()=>Te(Y.selectedSprite),()=>g9(pS.colourA),()=>g9(pS.colourB)]),H(e,t)};yg(i,e=>{z(y)?e(a):e(o,-1)}),j(r),j(n);var s=L(n,2);oS(F(s),{get selection(){return z(T)},get grid(){return pS.grid},label:`Sprite sheet (drag the selection to swap, Ctrl to copy)`,onpick:be,onmove:xe,onhover:e=>{P(y,e,!0)}}),j(s),j(t),H(e,t)};yg(r,e=>{t()===0?e(i):e(a,-1)}),H(e,n)},$$slots:{default:!0}}),j(pt),j(Ee),b_(Ee,()=>fS({keydown:Se})),R(e=>{G(nt,1,W([`icon-button theme-control`,{active:pS.grid}])),K(nt,`aria-pressed`,pS.grid),U(ot,e)},[()=>Te(Y.selectedSprite)]),B(`click`,nt,()=>{pS.grid=!pS.grid}),B(`click`,it,()=>ye(Y.selectedSprite-1)),B(`click`,st,()=>ye(Y.selectedSprite+1)),B(`click`,lt,()=>de(E9)),B(`click`,ut,()=>de(eS)),B(`click`,dt,()=>de(tS,!0)),B(`click`,ft,fe),H(e,Ee),nc()}Eh([`click`,`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var xS=V(`<div role="application" tabindex="-1"><!></div>`);function SS(e,t){tc(t,!0);function n(e,t,n){return Math.max(t,Math.min(n,e))}function r(e,t,n){return{x:(e-n.panX)/n.zoom,y:(t-n.panY)/n.zoom}}function i(e,t,n,i){let a=r(e,t,i);return{zoom:n,panX:e-a.x*n,panY:t-a.y*n}}function a(e,t,n){return{zoom:e.zoom,panX:e.panX-t,panY:e.panY-n}}function o(e,t){return Math.hypot(t.clientX-e.clientX,t.clientY-e.clientY)}function s(e,t,n){return{x:(e.clientX+t.clientX)/2-n.left,y:(e.clientY+t.clientY)/2-n.top}}let c={zoom:1,panX:0,panY:0},l=J(t,`minZoom`,3,.01),u=J(t,`maxZoom`,3,1e6),d=J(t,`zoomSensitivity`,3,.01),f=J(t,`mouseZoomSensitivity`,3,.003),p=J(t,`animationDuration`,3,300),m=J(t,`enableTouch`,3,!0),h=J(t,`active`,3,!0),g=J(t,`onviewport`,3,void 0),_=J(t,`onactions`,3,void 0),v=N(1),y=N(0),b=N(0),x=N(!1),S=N(!1),C=N(void 0),w=null,T=null,E=null;function D(){return{zoom:z(v),panX:z(y),panY:z(b)}}function O(e){P(v,e.zoom,!0),P(y,e.panX,!0),P(b,e.panY,!0),g()?.(D())}function ee(e){E&&cancelAnimationFrame(E);let t=D(),n=performance.now();function r(i){let a=Math.min((i-n)/p(),1),o=function(e){return 1-(1-e)**3}(a);O({zoom:t.zoom+(e.zoom-t.zoom)*o,panX:t.panX+(e.panX-t.panX)*o,panY:t.panY+(e.panY-t.panY)*o}),E=a<1?requestAnimationFrame(r):null}E=requestAnimationFrame(r)}let te={reset(){ee(c)},zoomTo(e){if(!z(C))return;let t=z(C).getBoundingClientRect();ee(i(t.width/2,t.height/2,n(e,l(),u()),D()))},zoomToFit(e,t=0){if(!z(C))return;let r=z(C).getBoundingClientRect(),i=n(Math.min(r.width/e.w,r.height/e.h)*(1-t),l(),u());ee({zoom:i,panX:(r.width-e.w*i)/2-e.x*i,panY:(r.height-e.h*i)/2-e.y*i})},centerOn(e,t){if(!z(C))return;let n=z(C).getBoundingClientRect();O({zoom:z(v),panX:n.width/2-e*z(v),panY:n.height/2-t*z(v)})},screenToWorld(e,t){return r(e,t,D())},worldToScreen(e,t){return function(e,t,n){return{x:e*n.zoom+n.panX,y:t*n.zoom+n.panY}}(e,t,D())},setViewport(e){O(e)}};s0(()=>_()?.(te));function ne(e){T&&e.pointerId===T.id&&(e.stopPropagation(),T=null,P(S,!1))}function re(e){e.key!==` `||e.ctrlKey||e.metaKey||e.altKey||(e.preventDefault(),e.stopPropagation(),P(x,e.type===`keydown`))}var k=xS(),ie=F(k);{let e=M(D);__(ie,()=>t.children,()=>z(e),()=>te)}j(k),T1(k,e=>P(C,e),()=>z(C)),R(()=>G(k,1,W([`panzoom-container`,{"pan-ready":z(x),panning:z(S)}]),`svelte-cfcqcf`)),Th(`wheel`,k,function(e){if(!h())return;e.preventDefault();let t=z(C).getBoundingClientRect(),r=e.clientX-t.left,o=e.clientY-t.top;if(e.ctrlKey||e.deltaMode!==0||e.deltaX===0&&Number.isInteger(e.deltaY)&&Math.abs(e.deltaY)>=50){let t=e.ctrlKey?d():f();O(i(r,o,n(z(v)*function(e,t){return 2**(-e*t)}(e.deltaY,t),l(),u()),D()))}else O(a(D(),e.deltaX,e.deltaY))}),Th(`pointerdown`,k,function(e){h()&&(e.button===1||e.button===0&&z(x))&&(e.preventDefault(),e.stopPropagation(),z(C).setPointerCapture(e.pointerId),T={id:e.pointerId,x:e.clientX,y:e.clientY},P(S,!0))},!0),Th(`pointermove`,k,function(e){T&&e.pointerId===T.id&&(e.stopPropagation(),O(a(D(),T.x-e.clientX,T.y-e.clientY)),T.x=e.clientX,T.y=e.clientY)},!0),Th(`pointerup`,k,ne,!0),Th(`pointercancel`,k,ne,!0),Th(`keydown`,k,re,!0),Th(`keyup`,k,re,!0),Th(`blur`,k,()=>{P(x,!1)},!0),B(`touchstart`,k,function(e){if(!h()||!m()||e.touches.length<2)return;e.preventDefault();let t=s(e.touches[0],e.touches[1],z(C).getBoundingClientRect());w={initialZoom:z(v),initialPanX:z(y),initialPanY:z(b),initialDist:o(e.touches[0],e.touches[1]),initialMidX:t.x,initialMidY:t.y}},void 0,!0),B(`touchmove`,k,function(e){if(!w||!m()||e.touches.length<2)return;e.preventDefault();let t=s(e.touches[0],e.touches[1],z(C).getBoundingClientRect());O(function(e,t,i,a,o){let s=n(e.initialZoom*t/e.initialDist,a,o),c=r(e.initialMidX,e.initialMidY,{zoom:e.initialZoom,panX:e.initialPanX,panY:e.initialPanY});return{zoom:s,panX:i.x-c.x*s,panY:i.y-c.y*s}}(w,o(e.touches[0],e.touches[1]),t,l(),u()))},void 0,!0),B(`touchend`,k,function(){w=null}),H(e,k),nc()}Eh([`touchstart`,`touchmove`,`touchend`]);var CS=lg(`<rect class="minimap-world svelte-12mj0a2"></rect>`),wS=lg(`<svg role="img"><!><!><rect class="minimap-viewport svelte-12mj0a2"></rect></svg>`);function TS(e,t){tc(t,!0);let n=J(t,`worldBounds`,19,()=>({x:0,y:0,w:1e3,h:1e3})),r=J(t,`maxSize`,3,150),i=J(t,`visible`,3,!0),a=J(t,`onnavigate`,3,void 0),o=J(t,`worldOutline`,3,!0),s=J(t,`ariaLabel`,3,`Minimap`),c=J(t,`children`,3,void 0),l=M(()=>-t.viewport.panX/t.viewport.zoom),u=M(()=>-t.viewport.panY/t.viewport.zoom),d=M(()=>t.containerWidth/t.viewport.zoom),f=M(()=>t.containerHeight/t.viewport.zoom),p=M(()=>Math.min(n().x,z(l))),m=M(()=>Math.min(n().y,z(u))),h=M(()=>Math.max(n().x+n().w,z(l)+z(d))-z(p)),g=M(()=>Math.max(n().y+n().h,z(u)+z(f))-z(m)),_=M(()=>Math.min(r()/z(h),r()/z(g))),v=M(()=>Math.round(z(h)*z(_))),y=M(()=>Math.round(z(g)*z(_))),b=M(()=>1/z(_)),x=M(()=>z(b)/2),S=null;function C(e){let t=e.currentTarget.getBoundingClientRect();a()?.(z(p)+(e.clientX-t.left)/z(_),z(m)+(e.clientY-t.top)/z(_))}var w=wS(),T=F(w),E=e=>{var t=dg();__(Su(t),c),H(e,t)};yg(T,e=>{c()&&e(E)});var D=L(T),O=e=>{var t=CS();R((e,r)=>{K(t,`x`,n().x+z(x)),K(t,`y`,n().y+z(x)),K(t,`width`,e),K(t,`height`,r),K(t,`stroke-width`,z(b))},[()=>Math.max(0,n().w-z(b)),()=>Math.max(0,n().h-z(b))]),H(e,t)};yg(D,e=>{o()&&e(O)});var ee=L(D);j(w),R((e,t,n)=>{G(w,0,e,`svelte-12mj0a2`),K(w,`width`,z(v)),K(w,`height`,z(y)),K(w,`viewBox`,`${z(p)??``} ${z(m)??``} ${z(h)??``} ${z(g)??``}`),K(w,`aria-label`,s()),K(ee,`x`,z(l)+z(x)),K(ee,`y`,z(u)+z(x)),K(ee,`width`,t),K(ee,`height`,n),K(ee,`stroke-width`,z(b))},[()=>W([`minimap`,{hidden:!i(),navigable:!!a()}]),()=>Math.max(0,z(d)-z(b)),()=>Math.max(0,z(f)-z(b))]),B(`pointerdown`,w,e=>{a()&&e.button===0&&(e.stopPropagation(),e.currentTarget.setPointerCapture(e.pointerId),S=e.pointerId,C(e))}),B(`pointermove`,w,e=>{e.pointerId===S&&C(e)}),B(`pointerup`,w,()=>{S=null}),Th(`pointercancel`,w,()=>{S=null}),H(e,w),nc()}Eh([`pointerdown`,`pointermove`,`pointerup`]);var ES=V(`<button type="button"><iconify-icon></iconify-icon></button>`),eC=lg(`<foreignObject><canvas class="mini svelte-xawqhk"></canvas></foreignObject>`),tC=V(`<div class="minimap-frame svelte-xawqhk"><!></div>`),nC=V(`<canvas tabindex="-1" aria-label="Map cells"></canvas> <!>`,1),rC=V(`<div class="pane map-pane svelte-xawqhk"><!></div>`),iC=V(`<div class="pane picker-pane svelte-xawqhk"><div class="theme-toolbar" aria-label="Tiles bar"><span class="bar-label">Tiles</span> <span class="bar-text readout svelte-xawqhk" role="status"><!></span></div> <div class="picker svelte-xawqhk"><!></div></div>`),aC=V(`<section class="editor map-editor svelte-xawqhk" aria-label="Map editor"><div class="theme-toolbar" aria-label="Map tools"><!> <div class="bar-fill"></div> <button type="button" aria-label="Grid (G)"><iconify-icon></iconify-icon></button> <button type="button" aria-label="Screen guide (Shift+G)"><iconify-icon></iconify-icon></button> <div class="bar-slot sq-3" title="Flag highlight"><!></div> <button class="icon-button theme-control" type="button" aria-label="Zoom to fit (Z)"><iconify-icon></iconify-icon></button></div> <div class="body svelte-xawqhk"><!></div> <div class="theme-toolbar status svelte-xawqhk" aria-label="Map status"><span class="bar-text readout svelte-xawqhk" role="status"><!> </span> <span class="bar-readout joined-control sq-2" title="Zoom"> </span></div></section>`);function oC(e,t){tc(t,!0);let n=[{id:`pencil`,label:`Stamp`,key:`B`,icon:`mdi:pencil`},{id:`rect`,label:`Rectangle fill`,key:`R`,icon:`mdi:rectangle`},{id:`fill`,label:`Fill`,key:`F`,icon:`mdi:format-color-fill`},{id:`pick`,label:`Eyedropper`,key:`I`,icon:`mdi:eyedropper`},{id:`erase`,label:`Eraser`,key:`E`,icon:`mdi:eraser`},{id:`select`,label:`Select`,key:`S`,icon:`mdi:select`}],r={x:0,y:0,w:1024,h:512},i=[`s`,`r`,`enter`,`.`],a=.6,o=[4,4],s=[{value:-1,label:`No flag`},...Array.from({length:8},(e,t)=>({value:t,label:`Flag ${t}`}))],c=`rgb(${S4[0].rgb.join(`,`)})`,l=N(0),u=N(0),d=N(void 0),f=N(void 0),p=N(fu(Q.viewport??{zoom:1,panX:0,panY:0})),m=N(null),h=!1,g=N(fu(u9())),_=N(null),v=N(null),y=N(null),b=N(null),x=N(null),S=N(0),C=-1,w=null,T=Object.assign(document.createElement(`canvas`),{width:r.w,height:r.h}),E=new Int16Array(8192).fill(-1),D=-1,O=-1,ee=null,te=M(()=>Q.brush.data[0]),ne=M(()=>Q.brush.sheet??null),re=M(()=>z(S)-1),k=M(()=>z(p).panX>=0&&z(p).panY>=0&&z(p).panX+r.w*z(p).zoom<=z(l)&&z(p).panY+r.h*z(p).zoom<=z(u));s0(()=>{let e=Object.assign(document.createElement(`div`),{style:`position:absolute;visibility:hidden;width:var(--toolbar-height)`});document.body.append(e),P(S,e.getBoundingClientRect().width,!0),e.remove();let t=d9(()=>{P(g,u9(),!0)});return()=>{t(),me()}}),nf(()=>{let e=Y.selectedSprite;sh(()=>{Q.brush.sprite!==e&&be(e)})}),nf(()=>{let e=Y.rev.map;Y.cartRev,sh(()=>{e!==C&&z(b)&&!z(b).pasted&&P(b,null)})}),nf(()=>{Y.cartRev,sh(()=>{P(y,null),P(b,null),h&&Ee()})}),nf(()=>{!h&&z(l)&&z(u)&&z(m)&&(h=!0,sh(()=>{Q.viewport?z(m).setViewport(Q.viewport):Ee()}))}),nf(()=>{Y.rev.map,Y.rev.gfx,Y.cartRev,se(z(p),z(l),z(u),z(g),z(_),z(v),z(y),z(b),Q.grid,Q.screens,Q.flag,Q.tool,Q.brush)});function ie(){fb(`map`),C=Y.rev.map}function ae(){let e=X();(D!==Y.rev.gfx||O!==Y.cartRev)&&(w=c9(e.gfx,w??void 0),E.fill(-1),D=Y.rev.gfx,O=Y.cartRev);let t=T.getContext(`2d`),n=!1;for(let r=0;r<e.map.length;r++){let i=e.map[r];if(E[r]===i)continue;let a=r%128*8,o=Math.floor(r/128)*8;if(t.clearRect(a,o,8,8),i){let[e,n]=l9(i);t.drawImage(w,e,n,8,8,a,o,8,8)}E[r]=i,n=!0}if(z(f)&&(n||z(f)!==ee)){ee=z(f);let e=z(f).getContext(`2d`);e.imageSmoothingEnabled=!0,e.fillStyle=c,e.fillRect(0,0,z(f).width,z(f).height),e.drawImage(T,0,0,z(f).width,z(f).height)}}function oe(e,t){let n=8*t.zoom;return{x:t.panX+e.x*n,y:t.panY+e.y*n,w:e.w*n,h:e.h*n}}function se(e,t,n,r,i,s,l,u,f,p,m,h,g){if(!z(d)||!t||!n)return;ae();let{context:_,ratio:v}=f9(z(d),t,n),y=8*e.zoom,b=oe({x:0,y:0,w:128,h:64},e);_.fillStyle=r.canvas,_.fillRect(0,0,t,n),_.fillStyle=c,_.fillRect(b.x,b.y,b.w,b.h),_.imageSmoothingEnabled=e.zoom<1,_.drawImage(T,b.x,b.y,b.w,b.h),_.imageSmoothingEnabled=!1;let x=X(),S={x:Math.max(0,Math.floor(-e.panX/y)),y:Math.max(0,Math.floor(-e.panY/y))},C={x:Math.min(128,Math.ceil((t-e.panX)/y)),y:Math.min(64,Math.ceil((n-e.panY)/y))};if(s?.kind===`rect`&&ce(_,e,le(s),a),u&&ce(_,e,u,1),m>=0){_.globalAlpha=.45,_.fillStyle=r.accent;for(let t=S.y;t<C.y;t++)for(let n=S.x;n<C.x;n++){let r=x.map[t*128+n];r&&x.flags[r]&1<<m&&_.fillRect(e.panX+n*y,e.panY+t*y,y,y)}_.globalAlpha=1}let w={x0:Math.max(0,b.x),y0:Math.max(0,b.y),x1:Math.min(t,b.x+b.w),y1:Math.min(n,b.y+b.h)},E=(e,t,n,r)=>Array.from({length:Math.max(0,t-e+1)},(t,n)=>e+n).filter(e=>e%n===0).map(e=>r+e*y);f&&y>=4&&m9(_,v,E(S.x,C.x,1,e.panX),E(S.y,C.y,1,e.panY),w,r.artGridStrong),h9(_,v,{x:b.x-1,y:b.y-1,w:b.w+2,h:b.h+2},r.strong),p&&m9(_,v,E(S.x,C.x,20,e.panX),E(S.y,C.y,15,e.panY),w,r.accent);let D=u??l;if(D&&(h9(_,v,oe(D,e),r.background),h9(_,v,oe(D,e),r.accent,o)),(s?.kind===`pick`||s?.kind===`marquee`)&&h9(_,v,oe(v9(s.x0,s.y0,s.x1,s.y1),e),r.text,o),i&&!s&&h!==`select`&&h!==`pick`){let t=h===`pencil`?{...i,w:g.w,h:g.h}:{...i,w:1,h:1};h===`pencil`&&ce(_,e,{...t,data:g.data},a),h9(_,v,oe(t,e),r.text)}else i&&!s&&h9(_,v,oe({...i,w:1,h:1},e),r.text)}function ce(e,t,n,r){let i=8*t.zoom;e.globalAlpha=r;for(let r=0;r<n.h;r++)for(let a=0;a<n.w;a++){let o=n.data[r*n.w+a],s=t.panX+(n.x+a)*i,l=t.panY+(n.y+r)*i;if(e.fillStyle=c,e.fillRect(s,l,i,i),o){let[t,n]=l9(o);e.drawImage(w,t,n,8,8,s,l,i,i)}}e.globalAlpha=1}function le(e){let[t,n]=e.constrain?x9(e.x0,e.y0,e.x1,e.y1,`box`):[e.x1,e.y1],r=v9(e.x0,e.y0,t,n),i=new Uint8Array(r.w*r.h);for(let t=0;t<r.h;t++)for(let n=0;n<r.w;n++)i[t*r.w+n]=e.erase?0:C9(Q.brush,r.x+n,r.y+t,e.x0,e.y0);return{...r,data:i}}function ue(e){let t=z(d).getBoundingClientRect(),n=8*z(p).zoom;return{x:Math.floor((e.clientX-t.left-z(p).panX)/n),y:Math.floor((e.clientY-t.top-z(p).panY)/n)}}let de=e=>e.x>=0&&e.y>=0&&e.x<128&&e.y<64;function fe(e,t,n){T9(X().map,128,64,{x:t,y:n,w:e.w,h:e.h},e.data)}function pe(e){let{x0:t,y0:n,last:r,erase:i}=z(v),a=i?{w:1,h:1,data:Uint8Array.of(0)}:Q.brush,o=new Set,s=[];for(let[i,c]of _9(r.x,r.y,e.x,e.y)){let e=t+Math.floor((i-t)/a.w)*a.w,r=n+Math.floor((c-n)/a.h)*a.h;o.has(`${e},${r}`)||(o.add(`${e},${r}`),s.push([e,r]))}let c=s.filter(([e,t])=>he({x:e,y:t,w:a.w,h:a.h}));c.length&&!z(v).began&&tx(`map`,i?`erase`:`stamp`);for(let[e,t]of c)fe(a,e,t);c.length&&ie(),P(v,{...z(v),last:e,began:z(v).began||c.length>0},!0)}function me(){z(b)&&(z(b).pasted&&tx(`map`,`paste`),fe(z(b),z(b).x,z(b).y),ie(),P(y,he(z(b)),!0),P(b,null))}function he(e){let t=Math.max(0,e.x),n=Math.max(0,e.y),r=Math.min(128,e.x+e.w),i=Math.min(64,e.y+e.h);return r>t&&i>n?{x:t,y:n,w:r-t,h:i-n}:null}function ge(){if(z(b)||!z(y))return;tx(`map`,`move cells`);let e=X().map;P(b,{...z(y),data:w9(e,128,64,z(y)),pasted:!1},!0),T9(e,128,64,z(y),new Uint8Array(z(y).w*z(y).h)),ie()}function _e(){if(z(b)){let e=!z(b).pasted;P(b,null),e&&P(y,null)}else z(y)&&(tx(`map`,`clear`),T9(X().map,128,64,z(y),new Uint8Array(z(y).w*z(y).h)),ie())}function ve(){let e=z(b)??z(y);e&&(Q.clipboard={w:e.w,h:e.h,data:z(b)?z(b).data.slice():w9(X().map,128,64,e)})}function ye(){if(!Q.clipboard)return;me();let e={x:Math.floor((z(l)/2-z(p).panX)/(8*z(p).zoom)),y:Math.floor((z(u)/2-z(p).panY)/(8*z(p).zoom))},t=z(_)??z(y)??e;P(b,{x:t.x,y:t.y,...Q.clipboard,data:Q.clipboard.data.slice(),pasted:!0},!0),Q.tool=`select`}function be(e){Q.brush={w:1,h:1,data:Uint8Array.of(e),sheet:{x:e%16,y:Math.floor(e/16),w:1,h:1},sprite:e}}function xe(e){let t=new Uint8Array(e.w*e.h);for(let n=0;n<e.h;n++)for(let r=0;r<e.w;r++)t[n*e.w+r]=(e.y+n)*16+e.x+r;Q.brush={w:e.w,h:e.h,data:t,sheet:e,sprite:t[0]},Y.selectedSprite=t[0],Q.tool!==`rect`&&Q.tool!==`fill`&&(Q.tool=`pencil`)}function Se(e){let t=he(e);if(!t)return;let n=w9(X().map,128,64,t);n.length===1?(be(n[0]),Y.selectedSprite=n[0]):Q.brush={w:t.w,h:t.h,data:n,sheet:null,sprite:Y.selectedSprite}}function Ce(e){if(e.button!==0&&e.button!==2)return;z(d).focus(),z(d).setPointerCapture(e.pointerId);let t=ue(e),n=Q.tool,r=n===`erase`||e.button===2;if(n!==`select`&&(me(),P(y,null)),n===`pencil`||n===`erase`)P(v,{kind:`stroke`,x0:t.x,y0:t.y,last:t,erase:r,began:!1},!0),pe(t);else if(n===`rect`)P(v,{kind:`rect`,x0:t.x,y0:t.y,x1:t.x,y1:t.y,erase:r,constrain:e.shiftKey},!0);else if(n===`fill`){if(!de(t))return;tx(`map`,`fill`);let e=X().map,n=S9(e,128,64,t.x,t.y);for(let i=0;i<n.length;i++)n[i]&&(e[i]=r?0:C9(Q.brush,i%128,Math.floor(i/128),t.x,t.y));ie()}else n===`pick`?P(v,{kind:`pick`,x0:t.x,y0:t.y,x1:t.x,y1:t.y},!0):n===`select`&&(rS(z(b),t.x,t.y)||!z(b)&&rS(z(y),t.x,t.y)?(ge(),P(v,{kind:`move`,dx:t.x-z(b).x,dy:t.y-z(b).y},!0)):(me(),P(y,null),P(v,{kind:`marquee`,x0:t.x,y0:t.y,x1:t.x,y1:t.y},!0)))}function we(e){let t=ue(e);P(_,de(t)?t:null,!0),z(v)&&(z(v).kind===`stroke`?(t.x!==z(v).last.x||t.y!==z(v).last.y)&&pe(t):z(v).kind===`rect`?P(v,{...z(v),x1:t.x,y1:t.y,constrain:e.shiftKey},!0):z(v).kind===`pick`||z(v).kind===`marquee`?P(v,{...z(v),x1:t.x,y1:t.y},!0):z(v).kind===`move`&&P(b,{...z(b),x:t.x-z(v).dx,y:t.y-z(v).dy},!0))}function Te(){if(!z(v))return;let e=z(v);if(P(v,null),e.kind===`rect`){let t=le(e);if(!he(t))return;tx(`map`,`rectangle`),fe(t,t.x,t.y),ie()}else if(e.kind===`pick`)Se(v9(e.x0,e.y0,e.x1,e.y1));else if(e.kind===`marquee`){let t=e.x0===e.x1&&e.y0===e.y1;P(y,t?null:he(v9(e.x0,e.y0,e.x1,e.y1)),!0)}}function Ee(){z(m)?.zoomToFit(r)}function et(e){z(m)?.zoomTo(z(p).zoom*e)}function tt(e){if(e8(e.target)||e.altKey)return;let t=e.ctrlKey||e.metaKey,r=e.key.toLowerCase(),a=t=>{e.preventDefault(),e.stopPropagation(),t()};if(t){i.includes(r)?me():r===`c`?a(ve):r===`x`?a(()=>{ve(),_e()}):r===`v`&&a(ye);return}let o=n.find(t=>t.key.toLowerCase()===r&&!e.shiftKey);o?a(()=>{o.id!==`select`&&(me(),P(y,null)),Q.tool=o.id}):r===`g`&&e.shiftKey?a(()=>{Q.screens=!Q.screens}):r===`g`?a(()=>{Q.grid=!Q.grid}):r===`z`?a(Ee):r===`+`||r===`=`?a(()=>et(2)):r===`-`||r===`_`?a(()=>et(.5)):r===`[`||r===`]`?a(()=>function(e){let t=((z(te)+e)%256+256)%256;be(t),Y.selectedSprite=t}(r===`]`?1:-1)):r===`delete`||r===`backspace`?a(_e):(r===`enter`||r===`escape`)&&a(()=>{me(),P(y,null)})}function nt(e){e.currentTarget.contains(e.relatedTarget)||me()}let rt=e=>String(e).padStart(3,`0`),it=M(()=>z(_)?(Y.rev.map,X().map[z(_).y*128+z(_).x]):null);var at=aC(),ot=F(at),st=F(ot);u_(st,17,()=>n,n_,(e,t)=>{var n=ES(),r=F(n);R(()=>q(r,`icon`,z(t).icon)),j(n),R(()=>{G(n,1,W([`icon-button theme-control`,{active:Q.tool===z(t).id}])),K(n,`aria-pressed`,Q.tool===z(t).id),K(n,`aria-label`,`${z(t).label??``} (${z(t).key??``})`)}),B(`click`,n,()=>{z(t).id!==`select`&&(me(),P(y,null)),Q.tool=z(t).id}),H(e,n)});var ct=L(st,4);q(F(ct),`icon`,`mdi:grid`),j(ct);var lt=L(ct,2);q(F(lt),`icon`,`mdi:monitor`),j(lt);var ut=L(lt,2);a4(F(ut),{get items(){return s},ariaLabel:`Highlight flag`,get value(){return Q.flag},set value(e){Q.flag=e}}),j(ut);var dt=L(ut,2);q(F(dt),`icon`,`mdi:fit-to-screen-outline`),j(dt),j(ot);var ft=L(ot,2);y2(F(ft),{orientation:`horizontal`,splits:[.68],children:(e,t=ya)=>{var n=dg(),i=Su(n),a=e=>{var t=rC();SS(F(t),{minZoom:2**-52,maxZoom:1/0,onviewport:e=>{P(p,e,!0),Q.viewport=e},onactions:e=>{P(m,e)},children:e=>{var t=nC(),n=Su(t);T1(n,e=>P(d,e),()=>z(d));var i=L(n,2),a=e=>{var t=tC(),n=F(t);{let e=e=>{var t=eC(),n=F(t);T1(n,e=>P(f,e),()=>z(f)),j(t),R(()=>{K(t,`x`,r.x),K(t,`y`,r.y),K(t,`width`,r.w),K(t,`height`,r.h),K(n,`width`,256),K(n,`height`,128)}),H(e,t)},t=M(()=>6*z(re)+1);TS(n,{get viewport(){return z(p)},get containerWidth(){return z(l)},get containerHeight(){return z(u)},get worldBounds(){return r},get maxSize(){return z(t)},ariaLabel:`Map overview`,worldOutline:!1,onnavigate:(e,t)=>z(m)?.centerOn(e,t),children:e,$$slots:{default:!0}})}j(t),H(e,t)};yg(i,e=>{z(S)&&!z(k)&&e(a)}),R(()=>G(n,1,W([`map`,{"select-tool":Q.tool===`select`}]),`svelte-xawqhk`)),B(`pointerdown`,n,Ce),B(`pointermove`,n,we),B(`pointerup`,n,Te),Th(`pointercancel`,n,Te),Th(`pointerleave`,n,()=>{P(_,null)}),B(`contextmenu`,n,e=>e.preventDefault()),H(e,t)},$$slots:{default:!0}}),j(t),C1(t,`clientWidth`,e=>P(l,e)),C1(t,`clientHeight`,e=>P(u,e)),H(e,t)},o=e=>{var t=iC(),n=F(t),r=L(F(n),2),i=F(r),a=e=>{var t=ug();R(e=>U(t,`tile ${e??``}`),[()=>rt(z(x).tile)]),H(e,t)},o=e=>{var t=ug();R(()=>U(t,`brush ${Q.brush.w??``}×${Q.brush.h??``}`)),H(e,t)},s=e=>{var t=ug();R(e=>U(t,`brush ${e??``}`),[()=>rt(z(te))]),H(e,t)};yg(i,e=>{z(x)?e(a):Q.brush.w*Q.brush.h>1?e(o,1):e(s,-1)}),j(r),j(n);var c=L(n,2);oS(F(c),{get selection(){return z(ne)},grid:!0,label:`Tile picker (click a tile or drag a block)`,onpick:(e,t)=>{t?xe(e):Q.brush={...Q.brush,sheet:e}},onhover:e=>{P(x,e,!0)}}),j(c),j(t),H(e,t)};yg(i,e=>{t()===0?e(a):e(o,-1)}),H(e,n)},$$slots:{default:!0}}),j(ft);var pt=L(ft,2),mt=F(pt),ht=F(mt),gt=e=>{var t=ug();R((e,n,r)=>U(t,`cell ${z(_).x??``}, ${z(_).y??``} · tile ${e??``} · screen ${n??``}, ${r??``}`),[()=>rt(z(it)),()=>Math.floor(z(_).x/20),()=>Math.floor(z(_).y/15)]),H(e,t)},_t=e=>{var t=ug();R(()=>U(t,`128×64 cells`)),H(e,t)};yg(ht,e=>{z(_)?e(gt):e(_t,-1)});var vt=L(ht,1,!0);j(mt);var yt=I(L(mt,2));j(pt),j(at),b_(at,()=>fS({keydown:tt,focusout:nt})),R(e=>{G(ct,1,W([`icon-button theme-control`,{active:Q.grid}])),K(ct,`aria-pressed`,Q.grid),G(lt,1,W([`icon-button theme-control`,{active:Q.screens}])),K(lt,`aria-pressed`,Q.screens),U(vt,z(y)||z(b)?` · selection ${(z(b)??z(y)).w}×${(z(b)??z(y)).h}`:``),U(yt,`${e??``}%`)},[()=>Math.round(z(p).zoom*100)]),B(`click`,ct,()=>{Q.grid=!Q.grid}),B(`click`,lt,()=>{Q.screens=!Q.screens}),B(`click`,dt,Ee),H(e,at),nc()}Eh([`click`,`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var sC=16;function cC(e,t,n=()=>1){return Array.from({length:17},(r,i)=>{let a=i/sC;return[a,.5-t*n(a)*Math.sin(2*Math.PI*e*a)+0]})}var lC=.8,uC=.2,dC=[[[[0,lC],[0,uC],[.5,uC],[.5,lC],[1,lC],[1,uC]]],[[[0,lC],[0,uC],[.25,uC],[.25,lC],[1,lC],[1,uC]]],[[[0,lC],[0,uC],[.125,uC],[.125,lC],[1,lC],[1,uC]]],[[[0,.5],[.25,uC],[.75,lC],[1,.5]]],[[[0,lC],[.5,uC],[.5,lC],[1,uC],[1,lC]]],[cC(1,.3)],[[.5,.25,.7,.35,.8,.2,.6,.45,.75,.3,.55,.8,.4].map((e,t,n)=>[t/(n.length-1),e])],[cC(3,.32,e=>1-e)]],fC=[[[[.3,.5],[.7,.5]]],[[[0,lC],[1,uC]]],[cC(2,.15)],[[[0,uC],[.5,.3],[.8,.5],[1,lC]]],[[[1,uC],[0,.5],[1,lC]]],[[[0,uC],[1,.5],[0,lC]]],[[[0,.65],[.2,.65],[.2,.35],[.4,.35],[.4,.65],[.6,.65],[.6,.35],[.8,.35],[.8,.65],[1,.65]]],[[[0,lC],[.1,uC],[.45,lC]],[[.5,lC],[.6,.5],[.95,lC]]]],pC=[`---`,`SLD`,`VIB`,`DRP`,`SWL`,`FAD`,`TRL`,`ECH`],mC=[8,9,10,11,12,13,5,14].map(e=>C4()[e]);function hC(e,t,n,r,i){let a=e=>Math.round(e*100)/100;return e.map(e=>e.map(([e,o],s)=>`${s?`L`:`M`}${a(t+e*r)} ${a(n+o*i)}`).join(``)).join(``)}var gC=fu({wave:0,volume:5,effect:1,octave:4,cursor:0,loop:!1,clipboard:null}),$=fu({octave:4,step:1,follow:!0,order:0,cursor:{row:0,channel:0,field:0},mute:[,,,,].fill(!1),solo:[,,,,].fill(!1),clipboard:null,songColumn:null,instrumentColumn:null}),_C=V(`<iconify-icon></iconify-icon>`),vC=V(`<span class="octave svelte-1x6dkwg"> </span>`),yC=V(`<div><!> <!></div> <div><canvas tabindex="-1" class="svelte-1x6dkwg"></canvas></div>`,1),bC=V(`<div class="lanes svelte-1x6dkwg" role="group" aria-label="SFX steps"></div>`);function xC(e,t){tc(t,!0);let n=J(t,`playStep`,19,()=>-1),r=[{id:`ruler`,label:`Loop (drag; right-click clears)`,icon:`mdi:repeat`},{id:`pitch`,label:null,icon:null},{id:`vol`,label:`Volume`,icon:`mdi:volume-high`},{id:`wave`,label:`Wave (right-click picks)`,icon:`mdi:sine-wave`},{id:`fx`,label:`Effect (right-click clears)`,icon:`mdi:auto-fix`}],i=fu({}),a=fu(Object.fromEntries(r.map(e=>[e.id,{w:0,h:0}]))),o=N(fu(p())),s=N(-1),c=N(!1),l=null,u=M(()=>(t.rev,Y.cartRev,X().sfx[Y.selectedSfx])),d=M(()=>a.pitch.h/64),f=M(()=>Array.from({length:6},(e,t)=>({pitch:t*12,y:a.pitch.h-(t*12+.5)*z(d)})));s0(()=>d9(()=>{P(o,p(),!0)}));function p(){return{...u9(),muted:getComputedStyle(document.documentElement).getPropertyValue(`--muted`).trim()}}nf(()=>{t.rev,Y.cartRev,Y.selectedSfx;let e={sfx:z(u),playStep:n(),hover:z(s),cursor:gC.cursor,focused:z(c),colours:z(o)};for(let t of r)i[t.id]&&a[t.id].w&&h(t.id,i[t.id],a[t.id],e)});let m=(e,t)=>Math.round(e*t/32);function h(e,t,{w:n,h:r},{sfx:i,playStep:a,hover:o,cursor:s,focused:c,colours:l}){let{context:u,ratio:p}=f9(t,n,r);u.fillStyle=l.canvas,u.fillRect(0,0,n,r);let h=(e,t,i)=>{u.globalAlpha=i,u.fillStyle=t,u.fillRect(m(e,n),0,m(e+1,n)-m(e,n),r),u.globalAlpha=1};if(i.loopEnd>i.loopStart)for(let e=i.loopStart;e<i.loopEnd;e++)h(e,l.accent,.12);h(s,c?l.accent:l.text,.1),o>=0&&h(o,l.text,.08),a>=0&&h(a,l.accent,.28);let g=Array.from({length:31},(e,t)=>t+1),_={x0:0,y0:0,x1:n,y1:r};m9(u,p,g.filter(e=>e%4).map(e=>m(e,n)),[],_,l.artGrid),m9(u,p,g.filter(e=>!(e%4)).map(e=>m(e,n)),[],_,l.artGridStrong);let v=e=>({x:m(e,n),w:m(e+1,n)-m(e,n)});if(e===`ruler`){u.fillStyle=l.muted,u.font=`${parseFloat(getComputedStyle(t).fontSize)}px ${getComputedStyle(t).fontFamily}`,u.textBaseline=`middle`;for(let e=0;e<32;e+=4)u.fillText(String(e),v(e).x+3,r/2);if(u.fillStyle=c?l.accent:l.muted,u.fillRect(v(s).x+1,0,v(s).w-1,3),i.loopEnd>i.loopStart){let e=m(i.loopStart,n),t=m(i.loopEnd,n);u.fillStyle=l.accent,u.fillRect(e,r-3,t-e,3)}}e===`pitch`&&(m9(u,p,[],z(f).slice(1).map(e=>e.y),_,l.artGrid),i.steps.forEach((e,t)=>{if(!e.vol)return;let{x:n,w:i}=v(t),a=Math.round(r-(e.pitch+1)*z(d)),o=Math.max(3,Math.round(z(d)));u.fillStyle=mC[e.wave],u.globalAlpha=.3*(.4+.6*e.vol/7),u.fillRect(n+1,a,i-1,r-a),u.globalAlpha=1,u.fillRect(n+1,a,i-1,o)})),e===`vol`&&i.steps.forEach((e,t)=>{if(!e.vol)return;let{x:n,w:i}=v(t),a=Math.round(r-e.vol*r/7);u.fillStyle=mC[e.wave],u.fillRect(n+1,a,i-1,r-a)});let y=(e,t,n)=>{let{x:i,w:a}=v(t),o=Math.min(a-6,(r-6)*1.6),s=o/1.6;u.strokeStyle=n,u.lineWidth=1,u.lineJoin=u.lineCap=`round`,u.stroke(new Path2D(hC(e,i+(a-o)/2,(r-s)/2,o,s)))};e===`wave`&&i.steps.forEach((e,t)=>{if(!e.vol)return;let{x:n,w:i}=v(t);u.fillStyle=mC[e.wave],u.fillRect(n+1,0,i-1,r),y(dC[e.wave],t,`#0b0d17`)}),e===`fx`&&i.steps.forEach((e,t)=>{e.fx&&y(fC[e.fx],t,e.vol?l.text:l.muted)})}function g(e,t){let n=i[t].getBoundingClientRect(),r=Math.max(0,Math.min(31,Math.floor((e.clientX-n.left)/n.width*32))),a=1-(e.clientY-n.top)/n.height;return{step:r,pitch:Math.max(0,Math.min(63,Math.floor(a*64))),vol:Math.max(0,Math.min(7,Math.round(a*7)))}}function _(e,t,n){let r=z(u).steps[n.step],i={...r};if(e===`pitch`)t===2?i.vol=0:Object.assign(i,{pitch:n.pitch,wave:gC.wave,vol:r.vol||gC.volume});else if(e===`vol`)i.vol=t===2?0:n.vol;else if(e===`wave`){if(t===2)return gC.wave=r.wave,!1;i.wave=gC.wave}else e===`fx`&&(i.fx=t===2?0:gC.effect);return JSON.stringify(i)!==JSON.stringify(r)&&(v(),Object.assign(r,i),!0)}function v(){l.began||(l.began=!0,t.onbegin(l.label))}function y(e,t,n){let[r,i]=n?[0,0]:[Math.min(e,t),Math.max(e,t)+1];return z(u).loopStart===r&&z(u).loopEnd===i?!1:(v(),Object.assign(z(u),{loopStart:r,loopEnd:i}),!0)}function b(e,n){if(e.button!==0&&e.button!==2)return;e.currentTarget.focus(),e.currentTarget.setPointerCapture(e.pointerId);let r=g(e,n);l={lane:n,button:e.button,start:r.step,last:r.step,lastPitch:r.pitch,label:n===`ruler`?`loop`:`paint ${n}`,began:!1},gC.cursor=r.step,(n===`ruler`?y(r.step,r.step,e.button===2):_(n,e.button,r))&&t.onchange()}function x(e,n){let r=g(e,n);if(P(s,r.step,!0),!l){w(r.step);return}let i=!1;if(l.lane===`ruler`)i=l.button===0&&y(l.start,r.step,!1);else{let e=l.last,t=r.step,n=Math.sign(t-e)||1;for(let a=e;a!==t+n;a+=n){let n=t===e?r:{...r,step:a,pitch:Math.round(S(l,e,t,a,r))};i=_(l.lane,l.button,n)||i}l.lastPitch=r.pitch}l.last=r.step,i&&t.onchange(),w(r.step)}function S(e,t,n,r,i){let a=e.lastPitch??i.pitch;return t===n?i.pitch:a+(i.pitch-a)*(r-t)/(n-t)}function C(){l=null}function w(e){t.onhover(e)}var T=bC();u_(T,21,()=>r,n_,(e,n)=>{var r=yC(),o=Su(r),u=F(o),d=e=>{var t=_C();R(()=>q(t,`icon`,z(n).icon)),H(e,t)};yg(u,e=>{z(n).icon&&e(d)});var p=L(u,2),m=e=>{var t=dg();u_(Su(t),17,()=>z(f),n_,(e,t)=>{var n=vC();let r;var i=I(n,!0);R(e=>{r=S_(n,``,r,{top:`${z(t).y??``}px`}),U(i,e)},[()=>w4(z(t).pitch+36-23)]),H(e,n)}),H(e,t)};yg(p,e=>{z(n).id===`pitch`&&e(m)}),j(o);var h=L(o,2),g=F(h);T1(g,(e,t)=>i[t.id]=e,e=>i?.[e.id],()=>[z(n)]),j(h),R(()=>{G(o,1,W([`label`,z(n).id]),`svelte-1x6dkwg`),K(o,`title`,z(n).label??void 0),G(h,1,W([`lane`,z(n).id]),`svelte-1x6dkwg`),K(g,`aria-label`,z(n).label??`Pitch (drag to draw)`)}),B(`pointerdown`,g,e=>b(e,z(n).id)),B(`pointermove`,g,e=>x(e,z(n).id)),B(`pointerup`,g,C),Th(`pointercancel`,g,C),Th(`pointerleave`,g,()=>{P(s,-1),l||w(-1)}),B(`contextmenu`,g,e=>e.preventDefault()),Th(`focus`,g,()=>{P(c,!0),t.onfocus?.(!0)}),Th(`blur`,g,()=>{P(c,!1),t.onfocus?.(!1)}),C1(h,`clientWidth`,e=>a[z(n).id].w=e),C1(h,`clientHeight`,e=>a[z(n).id].h=e),H(e,r)}),j(T),H(e,T),nc()}Eh([`pointerdown`,`pointermove`,`pointerup`,`contextmenu`]);var SC=V(`<button type="button"><!></button>`),CC=V(`<div class="square-grid svelte-7tl6yf" role="group"></div>`);function wC(e,t){tc(t,!0);let n=J(t,`columns`,3,4),r=J(t,`selected`,19,()=>-1),i=J(t,`title`,3,e=>e.title),a=M(()=>Math.ceil(t.items.length/n()));var o=CC();let s;u_(o,21,()=>t.items,n_,(e,n,a)=>{var o=SC();__(F(o),()=>t.cell,()=>z(n),()=>a),j(o),R(e=>{G(o,1,W([`square`,{selected:a===r()}]),`svelte-7tl6yf`),K(o,`aria-pressed`,r()>=0?a===r():void 0),K(o,`title`,e)},[()=>i()(z(n),a)]),B(`click`,o,e=>t.onpick(a,e)),H(e,o)}),j(o),R(()=>{K(o,`aria-label`,t.label),s=S_(o,``,s,{"--columns":n(),"--rows":z(a)})}),H(e,o),nc()}Eh([`click`]);var TC=V(`<label> <input type="text"/></label>`);function EC(e,t){tc(t,!0);let n=J(t,`squares`,3,2),r=J(t,`radix`,3,10),i=N(``),a=N(!1),o,s=e=>e.toString(r()).toUpperCase();nf(()=>{z(a)||P(i,s(t.value),!0)});function c(e){let n=typeof e==`number`?e:r()===10?Math.round(Number(e)):parseInt(e,r());if(String(e).trim()===``||!Number.isFinite(n)){P(i,s(t.value),!0);return}let a=Math.max(t.min,Math.min(t.max,n));P(i,s(a),!0),a!==t.value&&t.onchange(a)}var l=TC(),u=F(l,!0),d=L(u);d1(d),T1(d,e=>o=e,()=>o),j(l),R(()=>{G(l,1,`joined-control bar-input sq-${n()??``}`),K(l,`title`,t.title),U(u,t.label),K(d,`inputmode`,r()===10?`numeric`:`text`),K(d,`aria-label`,t.title??t.label)}),Th(`focus`,d,()=>{P(a,!0),o.select()}),Th(`blur`,d,()=>{P(a,!1),c(z(i))}),B(`keydown`,d,function(e){let n={ArrowUp:1,ArrowDown:-1}[e.key];n?(e.preventDefault(),c(Number(t.value)+n*(e.shiftKey?10:1)),o.select()):e.key===`Enter`?(c(z(i)),o.select()):e.key===`Escape`&&(P(i,s(t.value),!0),o.blur())}),y1(d,()=>z(i),e=>P(i,e)),H(e,l),nc()}Eh([`keydown`]);var ew=lg(`<svg class="glyph svelte-16cfwjk" aria-hidden="true"><path class="svelte-16cfwjk"></path></svg>`);function tw(e,t){tc(t,!0);let n=J(t,`colour`,3,`currentColor`),r={w:16,h:10,pad:1};var i=ew(),a=I(i);R(e=>{K(i,`viewBox`,`0 0 ${r.w??``} ${r.h??``}`),K(a,`d`,e),K(a,`stroke`,n())},[()=>hC(t.glyph,r.pad,r.pad,r.w-2*r.pad,r.h-2*r.pad)]),H(e,i),nc()}var nw=new URL(`worklet-53MEeMuR.js`,import.meta.url).href,rw={SQUARE:0,PULSE25:1,PULSE12:2,TRIANGLE:3,SAW:4,SINE:5,NOISE:6,BELL:7},iw=[.5,.25,.125],aw=2*Math.PI,ow=[.35,.4,.53,.6,.5,.5,.3,.5],sw=8,cw=32767,lw=14,uw=3.5,dw=4,fw=.35,pw=.25,mw=.001,hw=8;function gw(e,t){if(e<t){let n=e/t;return n+n-n*n-1}if(e>1-t){let n=(e-1)/t;return n*n+n+n+1}return 0}function _w(e,t,n){let r=e<n?1:-1;return r+=gw(e,t),(r-=gw((e-n+1)%1,t))-(2*n-1)}function vw(e,t){return 2*e-1-gw(e,t)}function yw(e){return 4*Math.abs(e-.5)-1}function bw(e){return e*e*hw/1e3}function xw(e){let t=.6,n=Math.abs(e);if(n<=t)return e;let r=t+.4*Math.tanh((n-t)/.4);return e<0?-r:r}function Sw(e,t){return e<=0?1:1-Math.exp(-1/(e*t))}var Cw=class{constructor(e){this.sampleRate=e,this.phase=0,this.modPhase=0,this.noisePhase=0,this.lfsr=cw,this.bellIndex=fw,this.bellIndexSmooth=fw,this.bellDecay=Math.exp(-1/(pw*e)),this.bellStrikeK=Sw(mw,e),this.modulator=0,this.t=0,this.dt=0}strike(){this.bellIndex=dw}advance(e){for(this.t=this.phase,this.dt=e/this.sampleRate,this.phase=(this.t+this.dt)%1,this.modulator=Math.sin(aw*this.modPhase),this.modPhase=(this.modPhase+this.dt*uw)%1,this.bellIndex=fw+(this.bellIndex-fw)*this.bellDecay,this.bellIndexSmooth+=(this.bellIndex-this.bellIndexSmooth)*this.bellStrikeK,this.noisePhase+=e*sw/this.sampleRate;this.noisePhase>=1;){--this.noisePhase;let e=(this.lfsr^this.lfsr>>1)&1;this.lfsr=this.lfsr>>1|e<<lw}}value(e){let{t,dt:n}=this;return e<=rw.PULSE12?_w(t,n,iw[e]):e===rw.TRIANGLE?yw(t):e===rw.SAW?vw(t,n):e===rw.SINE?Math.sin(aw*t):e===rw.NOISE?this.lfsr&1?1:-1:Math.sin(aw*t+this.bellIndexSmooth*this.modulator)}},ww=class{constructor(){this.stage=`off`,this.level=0}gateOn(){this.stage=`attack`}gateOff(){this.stage!==`off`&&(this.stage=`release`)}kill(){this.stage=`off`,this.level=0}advance(e,t){let n=t.sustain/15,r=t=>{let n=bw(t);return n>0?e/n:1/0};return this.stage===`attack`?(this.level+=r(t.attack),this.level>=1&&(this.level=1,this.stage=`decay`)):this.stage===`decay`||this.stage===`sustain`?(this.level=Math.max(n,this.level-r(t.decay)),this.level<=n&&(this.level=n,this.stage=`sustain`)):this.stage===`release`&&(this.level-=r(t.release),this.level<=0&&(this.level=0,this.stage=`off`)),this.level}},Tw=class{constructor(e){this.lowpassK=1-Math.exp(-aw*12e3/e),this.dcR=Math.exp(-aw*20/e),this.low=0,this.dcIn=0,this.dcOut=0}next(e){return this.low+=(e-this.low)*this.lowpassK,this.dcOut=this.low-this.dcIn+this.dcR*this.dcOut,this.dcIn=this.low,this.dcOut}},Ew=[`load`,`playSfx`,`stopSfx`,`previewSfx`,`playSong`,`stopSong`,`previewPattern`,`playPatternRow`,`playNote`,`releaseNote`,`stopChannel`,`stopAll`,`setVolume`],eT=32,tT=.0015,nT=.003,rT=1e-4,iT=.75,aT=.45,oT=[-.3,.3,-.12,.12],sT=7,cT=15,lT=16,uT=6,dT=.5,fT=4,pT=.5,mT=.75,hT=8,gT=.5,_T=.75,vT=Object.fromEntries(y4.map((e,t)=>[e,t])),yT=2*Math.PI;function bT(e){return e*4/60}function xT(e){for(let t=e.steps.length-1;t>=0;t--)if(e.steps[t].vol>0)return t+1;return 0}function ST(e,t){return e.loopEnd>e.loopStart&&t===e.loopEnd-1?e.loopStart:t+1<xT(e)?t+1:-1}function CT(e){return e/hT}function wT(e){return gT+_T*e}function TT(e,t){let n=CT(e.vibrato)*Math.sin(yT*wT(e.vibratoSpeed)*t/120);return e.sweep*t/lT+n}function ET(e,t,n,r,i,a,o){let{pitch:s,wave:c,vol:l,fx:u}=e.steps[t],d=Math.min(i/e.speed,1),f=s,p=l/sT,m=1;return u===vT.slide&&n>=0?f=e.steps[n].pitch+(s-e.steps[n].pitch)*d:u===vT.vibrato?f+=dT*Math.sin(yT*uT*a/120):u===vT.drop?m=1-d:u===vT.swell?p*=d:u===vT.fade?p*=1-d:u===vT.trill&&r>=0&&Math.floor(i/fT)%2==1?f=e.steps[r].pitch:u===vT.echo&&(p*=d<.5?1-mT*d*2:pT*(1-mT*(d-.5)*2)),o.midi=36+f,o.hz=E4(o.midi)*m,o.vol=p,o.wave=c,o}function eE(e,t){for(let t=e.length-1;t>=0;t--)if(!e[t])return t;return t.indexOf(Math.min(...t))}function tE(e,t,n){if(n===0)throw RangeError(`${e} ${t}: there are none (was load() called with cart data?)`);if(!Number.isInteger(t)||t<0||t>=n)throw RangeError(`${e} must be an integer 0..${n-1}, got ${t}`);return t}function nE(e,t,n,r){if(!Number.isInteger(t)||t<n||t>r)throw RangeError(`${e} must be an integer ${n}..${r}, got ${t}`);return t}function rE(e,t=`sfx`){if(e.steps.length!==32)throw RangeError(`${t} needs 32 steps, has ${e.steps.length}`);return{speed:nE(`${t} speed`,e.speed,1,255),loopStart:nE(`${t} loopStart`,e.loopStart,0,32),loopEnd:nE(`${t} loopEnd`,e.loopEnd,0,32),steps:e.steps.map((e,n)=>({pitch:tE(`${t} step ${n} pitch`,e.pitch,64),wave:tE(`${t} step ${n} wave`,e.wave,_4.length),vol:tE(`${t} step ${n} volume`,e.vol,8),fx:tE(`${t} step ${n} effect`,e.fx,y4.length)}))}}function iE(e){let t=(e,t)=>nE(e,t,0,cT),n=e.instruments.map((e,n)=>({wave:tE(`instrument ${n} wave`,e.wave,_4.length),attack:t(`instrument ${n} attack`,e.attack),decay:t(`instrument ${n} decay`,e.decay),sustain:t(`instrument ${n} sustain`,e.sustain),release:t(`instrument ${n} release`,e.release),volume:t(`instrument ${n} volume`,e.volume),vibrato:t(`instrument ${n} vibrato`,e.vibrato),vibratoSpeed:t(`instrument ${n} vibratoSpeed`,e.vibratoSpeed),sweep:nE(`instrument ${n} sweep`,e.sweep,-8,7)})),r=e.patterns.map((t,n)=>{if(t.rows.length!==32)throw RangeError(`pattern ${n} needs 32 rows`);return{rows:t.rows.map((t,r)=>t.map((t,i)=>{let a=`pattern ${n} row ${r} channel ${i}`;if(t.fx&&!(t.fx in b4))throw RangeError(`${a}: unknown effect "${t.fx}"`);return{note:nE(`${a} note`,t.note,0,97),inst:nE(`${a} instrument`,t.inst,-1,e.instruments.length-1),vol:nE(`${a} volume`,t.vol,-1,cT),fx:t.fx||``,param:nE(`${a} parameter`,t.param,0,255)}}))}}),i=e.songs.map((e,t)=>({bpm:nE(`song ${t} bpm`,e.bpm,1,255),order:e.order.map((e,n)=>tE(`song ${t} order[${n}]`,e,r.length)),loop:nE(`song ${t} loop`,e.loop,0,Math.max(0,e.order.length-1))}));return{sfx:e.sfx.map((e,t)=>rE(e,`sfx ${t}`)),instruments:n,patterns:r,songs:i}}var aE=class{constructor(e){this.osc=new Cw(e),this.maxHz=e*aT,this.wave=rw.SQUARE,this.oldWave=rw.SQUARE,this.fade=0,this.fadeStep=1/(nT*e),this.hz=0,this.midi=-1,this.gain=0,this.target=0}set(e,t,n,r){e!==this.wave&&(this.oldWave=this.wave,this.wave=e,this.fade=+(this.gain>0)),this.midi=t,this.hz=Math.min(Math.max(n,0),this.maxHz),this.target=r}mute(){this.target=0}next(e){if(this.gain+=(this.target-this.gain)*e,this.target===0&&this.gain<rT)return this.gain=0,0;let t=this.osc;t.advance(this.hz);let n=t.value(this.wave)*ow[this.wave];return this.fade>0&&(n+=(t.value(this.oldWave)*ow[this.oldWave]-n)*this.fade,this.fade=Math.max(0,this.fade-this.fadeStep)),n*this.gain}audible(){return this.gain>=rT||this.target>0}},oE=class{constructor(e){this.voice=new aE(e),this.kind=null,this.startedAt=0,this.sound={hz:0,midi:0,vol:0,wave:0}}stop(){this.kind=null,this.voice.mute()}},sE=class{constructor(e){this.voice=new aE(e),this.env=new ww,this.reset()}reset(){this.env.kill(),this.inst=0,this.midi=0,this.target=null,this.portaSpeed=0,this.volume=0,this.noteTicks=0,this.rowTicks=0,this.fx=``,this.param=0,this.vibratoPhase=0}},cE=class{constructor(e){this.sampleRate=e,this.data={sfx:[],instruments:[],patterns:[],songs:[]},this.k=Sw(tT,e),this.layers=Array.from({length:4},()=>new oE(e)),this.music=Array.from({length:4},()=>new sE(e)),this.seq=null,this.volume=1,this.volumeGain=1,this.filters=[new Tw(e),new Tw(e)],this.panL=oT.map(e=>Math.SQRT2*Math.cos((e+1)*Math.PI/4)),this.panR=oT.map(e=>Math.SQRT2*Math.sin((e+1)*Math.PI/4)),this.scopes=Array.from({length:4},()=>new Float32Array(256)),this.scopeIndex=0,this.clock=0}load(e){this.data=iE(e),this.seq?.kind===`song`&&!this.data.songs[this.seq.id]?.order.length&&this.stopSong()}playSfx(e,t=-1,n=0){tE(`sfx id`,e,Math.min(64,this.data.sfx.length)),this.startSfx(e,null,t,n)}previewSfx(e,t=-1,n=0){let r=rE(e,`preview sfx`);this.startSfx(-2,r,t,n)}startSfx(e,t,n,r){if(tE(`offset`,r,32),n!==-1)tE(`channel`,n,4);else{let t=this.layers.findIndex(t=>t.kind===`sfx`&&t.id===e);n=t>=0?t:eE(this.layers.map(e=>e.kind!==null),this.layers.map(e=>e.startedAt))}let i=this.layers[n];Object.assign(i,{kind:`sfx`,id:e,sfx:t,step:r,prevStep:r-1,pos:0,time:0,echoed:!1,startedAt:this.clock}),i.voice.osc.strike(),r>=xT(t??this.data.sfx[e])&&i.stop()}stopSfx(e=-1){for(let t of this.layers)t.kind===`sfx`&&(e===-1||t.id===e)&&t.stop()}playSong(e,t=0){let n=this.data.songs[tE(`song id`,e,Math.min(8,this.data.songs.length))];if(!n.order.length)throw RangeError(`song ${e} has an empty order list`);tE(`order index`,t,n.order.length),this.startSequence({kind:`song`,id:e,order:t,pattern:n.order[t],row:0,bpm:n.bpm})}previewPattern(e,t=0,n=120){tE(`pattern id`,e,Math.min(64,this.data.patterns.length)),this.startSequence({kind:`pattern`,id:-1,order:-1,pattern:e,row:tE(`row`,t,32),bpm:nE(`bpm`,n,1,255)})}playPatternRow(e,t,n=120){tE(`pattern id`,e,Math.min(64,this.data.patterns.length)),this.startSequence({kind:`row`,id:-1,order:-1,pattern:e,row:tE(`row`,t,32),bpm:nE(`bpm`,n,1,255)})}startSequence(e){for(let e of this.music)e.reset();this.seq={...e,rowPhase:0},this.playRow()}stopSong(){this.seq=null;for(let e of this.music)e.env.kill()}playNote(e,t,n,r){if(tE(`channel`,e,4),tE(`instrument`,n,Math.min(16,this.data.instruments.length)),!Number.isFinite(t))throw RangeError(`midi must be a number, got ${t}`);if(!Number.isFinite(r))throw RangeError(`durationTicks must be a number, got ${r}`);let i=this.layers[e];i.kind!==`note`&&(i.env=new ww),Object.assign(i,{kind:`note`,id:-1,midi:t,inst:n,noteTicks:0,ticksLeft:r>0?r:1/0,startedAt:this.clock}),i.env.gateOn(),i.voice.osc.strike()}releaseNote(e){let t=this.layers[tE(`channel`,e,4)];t.kind===`note`&&t.env.gateOff()}stopChannel(e){this.layers[tE(`channel`,e,4)].stop(),this.music[e].env.kill()}stopAll(){for(let e of this.layers)e.stop();this.stopSong()}setVolume(e){if(!Number.isFinite(e)||e<0)throw RangeError(`volume must be a number >= 0, got ${e}`);this.volume=e}render(e,t,n){let r=this.k;for(let i=0;i<n;i+=eT){let a=Math.min(n,i+eT);this.control((a-i)/this.sampleRate);for(let n=i;n<a;n++){this.volumeGain+=(this.volume-this.volumeGain)*r;let i=0,a=0;for(let e=0;e<4;e++){let t=this.music[e].voice.next(r)+this.layers[e].voice.next(r);this.scopes[e][this.scopeIndex]=t,i+=t*this.panL[e],a+=t*this.panR[e]}this.scopeIndex=(this.scopeIndex+1)%256;let o=iT*this.volumeGain;e[n]=xw(this.filters[0].next(i*o)),t[n]=xw(this.filters[1].next(a*o))}this.clock+=a-i}}control(e){let t=e*120;if(this.seq)for(this.seq.rowPhase+=e*bT(this.seq.bpm);this.seq&&this.seq.rowPhase>=1;)--this.seq.rowPhase,this.advanceRow();for(let n=0;n<4;n++)this.updateLayer(this.layers[n],t,e),this.updateMusic(n,t,e)}advanceRow(){let e=this.seq;if(e.kind===`row`){this.seq=null;for(let e of this.music)e.env.gateOff()}else{if(e.row++,e.row>=32&&(e.row=0,e.kind===`song`)){let t=this.data.songs[e.id];e.order++,e.order>=t.order.length&&(e.order=t.loop<t.order.length?t.loop:0),e.pattern=t.order[e.order]}this.playRow()}}playRow(){let e=this.data.patterns[this.seq.pattern];if(!e)throw RangeError(`pattern ${this.seq.pattern} does not exist in the loaded data`);e.rows[this.seq.row].forEach((e,t)=>this.playCell(this.music[t],e))}playCell(e,t){if(t.inst>=0&&(e.inst=t.inst),e.fx=t.fx,e.param=t.param,e.rowTicks=0,t.note>=1&&t.note<=96){let n=t.note+23;t.fx===`P`&&e.env.stage!==`off`?e.target=n:(Object.assign(e,{midi:n,target:null,noteTicks:0,vibratoPhase:0,volume:this.instrument(e.inst).volume/cT}),e.env.gateOn(),e.voice.osc.strike())}else t.note===97&&e.env.gateOff();t.vol>=0&&(e.volume=t.vol/cT),t.fx===`P`&&t.param>0&&(e.portaSpeed=t.param/lT),t.fx===`T`&&t.param>0&&(this.seq.bpm=t.param)}instrument(e){let t=this.data.instruments[e];if(!t)throw RangeError(`instrument ${e} does not exist in the loaded data`);return t}updateMusic(e,t,n){let r=this.music[e];if(r.env.stage===`off`&&!r.voice.audible())return;let i=this.instrument(r.inst),a=r.param>>4,o=r.param&15;if(r.rowTicks+=t,r.noteTicks+=t,r.fx===`U`)r.midi+=r.param/lT*t;else if(r.fx===`D`)r.midi-=r.param/lT*t;else if(r.fx===`F`&&this.seq){let e=120/bT(this.seq.bpm);r.volume=Math.min(1,Math.max(0,r.volume+(a-o)/cT*t/e))}else r.fx===`C`&&r.rowTicks>=r.param?r.env.kill():r.fx===`V`&&(r.vibratoPhase+=wT(a)*n);if(r.target!==null){let e=r.target-r.midi,n=r.portaSpeed*t;Math.abs(e)<=n?(r.midi=r.target,r.target=null):r.midi+=Math.sign(e)*n}let s=r.midi+TT(i,r.noteTicks);r.fx===`V`&&(s+=CT(o)*Math.sin(yT*r.vibratoPhase)),r.fx===`A`&&(s+=[0,a,o][Math.floor(r.rowTicks)%3]);let c=r.env.advance(n,i),l=this.layers[e].kind!==null;r.voice.set(i.wave,s,E4(s),l?0:c*r.volume)}updateLayer(e,t,n){if(e.kind===`sfx`){let n=e.sfx??this.data.sfx[e.id];if(!n){e.stop();return}for(e.pos+=t,e.time+=t;e.pos>=n.speed;){e.pos-=n.speed;let t=ST(n,e.step);if(t<0){e.stop();return}Object.assign(e,{prevStep:e.step,step:t,echoed:!1}),n.steps[t].fx!==vT.slide&&e.voice.osc.strike()}n.steps[e.step].fx===vT.echo&&!e.echoed&&e.pos>=n.speed/2&&(e.echoed=!0,e.voice.osc.strike());let r=ET(n,e.step,e.prevStep,ST(n,e.step),e.pos,e.time,e.sound);e.voice.set(r.wave,r.midi,r.hz,r.vol)}else if(e.kind===`note`){let r=this.instrument(e.inst);e.noteTicks+=t,e.ticksLeft-=t,e.ticksLeft<=0&&e.env.gateOff();let i=e.env.advance(n,r);if(e.env.stage===`off`){e.stop();return}let a=e.midi+TT(r,e.noteTicks);e.voice.set(r.wave,a,E4(a),i*r.volume/cT)}}status(){let e=this.seq;return{song:e?{id:e.id,order:e.order,pattern:e.pattern,row:e.row}:null,channels:this.layers.map((e,t)=>{let n=e.kind?e.voice:this.music[t].voice,r=e.kind!==null||this.music[t].env.stage!==`off`;return{sfx:e.kind===`sfx`?e.id:-1,step:e.kind===`sfx`?e.step:-1,note:r?n.midi:-1,active:r}}),scope:this.scopes.map(e=>Float32Array.from({length:256},(t,n)=>e[(this.scopeIndex+n)%256]))}}},lE=1024,uE=48e3,dE=[`playSong`,`previewPattern`,`stopSong`,`stopAll`],fE=new class{constructor(){this.onstatus=null,this.onerror=null,this.context=null,this.mode=null,this.started=!1,this.port=null,this.chip=null,this.mirror=new cE(uE),this.pending=new Map,this.inflight=[]}async start(){if(this.context)return;let e=new AudioContext,t;if(this.context=e,e.audioWorklet)await e.audioWorklet.addModule(nw),t=new AudioWorkletNode(e,`floe8-chip`,{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]}),t.port.onmessage=e=>this.receive(e.data),t.onprocessorerror=()=>this.receive({type:`error`,message:`the audio worklet processor crashed`}),this.port=t.port,this.mode=`worklet`;else{let n=new cE(e.sampleRate),r=Math.round(e.sampleRate/30),i=0;t=e.createScriptProcessor(lE,0,2),t.onaudioprocess=e=>{let t=e.outputBuffer;n.render(t.getChannelData(0),t.getChannelData(1),t.length),(i-=t.length)<=0&&(i+=r,this.receive({type:`status`,status:n.status()}))},this.chip=n,this.mode=`script`}t.connect(e.destination),this.node=t,this.started=!0;for(let e of[`load`,`setVolume`,`music`])this.pending.has(e)&&this.send(this.pending.get(e).op,this.pending.get(e).args);this.pending.clear();for(let{op:e,args:t}of this.inflight)this.send(e,t);this.inflight=[],await e.resume()}receive(e){if(e.type===`status`)this.onstatus?.(e.status);else if(e.type===`error`){let t=Error(`FLOE-8 chip (audio worklet): ${e.message}`);if(this.onerror)this.onerror(t);else throw t}else throw Error(`FLOE-8 audio: unknown message type "${e.type}"`)}call(e,t){if(!Ew.includes(e))throw Error(`FLOE-8 audio: unknown op "${e}"`);this.mirror[e](...t),this.started?this.send(e,t):e===`load`||e===`setVolume`?this.pending.set(e,{op:e,args:t}):dE.includes(e)?this.pending.set(`music`,{op:e,args:t}):this.context&&this.inflight.push({op:e,args:t})}send(e,t){this.port?this.port.postMessage({op:e,args:t}):this.chip[e](...t)}load(e){this.call(`load`,[{sfx:e.sfx,instruments:e.instruments,patterns:e.patterns,songs:e.songs}])}playSfx(e,t=-1,n=0){this.call(`playSfx`,[e,t,n])}stopSfx(e=-1){this.call(`stopSfx`,[e])}previewSfx(e,t=-1,n=0){this.call(`previewSfx`,[e,t,n])}playSong(e,t=0){this.call(`playSong`,[e,t])}stopSong(){this.call(`stopSong`,[])}previewPattern(e,t=0,n=120){this.call(`previewPattern`,[e,t,n])}playPatternRow(e,t,n=120){this.call(`playPatternRow`,[e,t,n])}playNote(e,t,n,r){this.call(`playNote`,[e,t,n,r])}releaseNote(e){this.call(`releaseNote`,[e])}stopChannel(e){this.call(`stopChannel`,[e])}stopAll(){this.call(`stopAll`,[])}setVolume(e){this.call(`setVolume`,[e])}async close(){if(!this.context)return;let e=this.context;Object.assign(this,{context:null,node:null,port:null,chip:null,mode:null,started:!1}),await e.close()}},pE=()=>fE.start();function mE(){let e=X();fE.load({sfx:e.sfx,instruments:e.instruments,patterns:e.patterns,songs:e.songs})}if(typeof window<`u`){let e=()=>{pE(),removeEventListener(`pointerdown`,e,!0),removeEventListener(`keydown`,e,!0)};addEventListener(`pointerdown`,e,!0),addEventListener(`keydown`,e,!0)}var hE=new Set,gE=!1;function _E(e){if(!gE){let e=fE.onstatus;e&&hE.add(e),fE.onstatus=e=>{for(let t of hE)t(e)},gE=!0}return hE.add(e),()=>hE.delete(e)}var vE=7,yE={square:0,pulse:1,thin:2,triangle:3,saw:4,sine:5,noise:6,bell:7},bE={none:0,slide:1,vibrato:2,drop:3,swell:4,fade:5,trill:6,echo:7};function xE(e,t){let n=(e,t)=>Math.max(0,Math.min(t,Math.round(e)));return{speed:e,loopStart:0,loopEnd:0,steps:Array.from({length:32},(e,r)=>{let i=t[r];return i?{pitch:n(i.pitch,63),wave:i.wave,vol:n(i.vol,vE),fx:i.fx??bE.none}:{pitch:24,wave:0,vol:0,fx:0}})}}var SE=(e,t,n)=>t+Math.floor(e*(n-t+1)),CE=(e,t)=>t[Math.floor(e*t.length)],wE=[{id:`laser`,label:`Laser`,icon:`mdi:flash`,make:function(e){let t=SE(e(),2,3),n=SE(e(),8,12),r=SE(e(),44,58),i=2+e()*2.5,a=CE(e(),[yE.saw,yE.square,yE.pulse]);return xE(t,Array.from({length:n},(e,t)=>({pitch:r-t*i,wave:a,vol:vE-t*(vE-1)/n,fx:t?bE.slide:bE.none})))}},{id:`coin`,label:`Coin`,icon:`mdi:circle-multiple-outline`,make:function(e){let t=SE(e(),4,5),n=SE(e(),43,50),r=CE(e(),[yE.pulse,yE.square]);return xE(t,[{pitch:n,wave:r,vol:6},{pitch:n+5,wave:r,vol:6},{pitch:n+5,wave:r,vol:5},{pitch:n+5,wave:r,vol:4,fx:bE.fade}])}},{id:`jump`,label:`Jump`,icon:`mdi:arrow-up-bold-outline`,make:function(e){let t=SE(e(),2,3),n=SE(e(),16,26),r=1.5+e()*1.5,i=CE(e(),[yE.square,yE.triangle,yE.pulse]);return xE(t,Array.from({length:7},(e,t)=>({pitch:n+t*r,wave:i,vol:6-t/2,fx:t?bE.slide:bE.none})))}},{id:`explosion`,label:`Explosion`,icon:`mdi:bomb`,make:function(e){let t=SE(e(),5,7),n=SE(e(),12,17),r=SE(e(),26,34);return xE(t,Array.from({length:n},(t,i)=>({pitch:r-i*22/n+e()*3,wave:yE.noise,vol:vE*(1-i/n)+.5,fx:i===n-1?bE.fade:bE.none})))}},{id:`hit`,label:`Hit`,icon:`mdi:boxing-glove`,make:function(e){let t=SE(e(),32,40),n=SE(e(),12,20),r=CE(e(),[yE.square,yE.triangle]);return xE(2,[{pitch:t,wave:yE.noise,vol:7},{pitch:t-6,wave:yE.noise,vol:6},{pitch:n,wave:r,vol:6,fx:bE.drop},{pitch:n-6,wave:r,vol:3,fx:bE.drop}])}},{id:`power-up`,label:`Power-up`,icon:`mdi:star-four-points`,make:function(e){let t=SE(e(),2,3),n=SE(e(),18,28),r=CE(e(),[yE.triangle,yE.pulse,yE.square]),i=CE(e(),[[0,4,7],[0,3,7],[0,5,7]]),a=[0,1,2,3].flatMap(e=>i.map(t=>n+e*12+t)).slice(0,10);return xE(t,a.map((e,t)=>({pitch:e,wave:r,vol:6,fx:t===a.length-1?bE.fade:bE.none})))}},{id:`blip`,label:`Blip`,icon:`mdi:radiobox-marked`,make:function(e){let t=SE(e(),38,46),n=CE(e(),[yE.thin,yE.pulse,yE.sine]);return xE(3,[{pitch:t,wave:n,vol:5},{pitch:t+7,wave:n,vol:4,fx:bE.fade}])}},{id:`random`,label:`Random`,icon:`mdi:dice-multiple-outline`,make:function(e){let t=SE(e(),1,8),n=SE(e(),3,16),r=SE(e(),0,7),i=SE(e(),12,50);return xE(t,Array.from({length:n},(t,a)=>(i+=(e()-.5)*12,{pitch:i,wave:e()<.2?SE(e(),0,7):r,vol:vE-a*5/n,fx:e()<.3?SE(e(),1,7):bE.none})))}}],TE={KeyZ:0,KeyS:1,KeyX:2,KeyD:3,KeyC:4,KeyV:5,KeyG:6,KeyB:7,KeyH:8,KeyN:9,KeyJ:10,KeyM:11,Comma:12,KeyL:13,Period:14,Semicolon:15,Slash:16,KeyQ:12,Digit2:13,KeyW:14,Digit3:15,KeyE:16,KeyR:17,Digit5:18,KeyT:19,Digit6:20,KeyY:21,Digit7:22,KeyU:23,KeyI:24,Digit9:25,KeyO:26,Digit0:27,KeyP:28};function EE(e){return e in TE?TE[e]:null}function eD(){let e=document.createElement(`div`);e.style.cssText=`position:absolute;visibility:hidden;width:var(--toolbar-step);height:var(--line-width)`,document.body.append(e);let{width:t,height:n}=e.getBoundingClientRect();return e.remove(),{step:t,line:n}}function tD(e,{step:t,line:n}){return e*t+n}var nD=V(`<!> `,1),rD=V(`<span class="level svelte-12087el"></span> `,1),iD=V(`<iconify-icon></iconify-icon>`),aD=V(`<div class="pane top svelte-12087el"><!> <div class="side svelte-12087el"><div class="theme-toolbar side-bar svelte-12087el" aria-label="Wave brush"><span class="bar-label">Wave</span><span class="bar-text svelte-12087el"> </span></div> <div class="stacked svelte-12087el"><!></div> <div class="theme-toolbar side-bar stacked svelte-12087el" aria-label="Volume brush"><span class="bar-label">Volume</span></div> <div class="stacked svelte-12087el"><!></div> <div class="theme-toolbar side-bar stacked svelte-12087el" aria-label="Effect brush"><span class="bar-label">Effect</span><span class="bar-text svelte-12087el"> </span></div> <div class="stacked svelte-12087el"><!></div> <div class="theme-toolbar side-bar stacked svelte-12087el" aria-label="Generators"><span class="bar-label">Generate</span></div> <div class="stacked svelte-12087el"><!></div> <div class="side-rest stacked svelte-12087el"></div></div></div>`),oD=lg(`<path class="svelte-12087el"></path>`),sD=V(`<span> </span> <svg class="contour svelte-12087el" viewBox="0 0 32 16" aria-hidden="true"><!></svg>`,1),cD=V(`<div class="pane bottom svelte-12087el"><div class="theme-toolbar" aria-label="Slots bar"><button class="icon-button theme-control" type="button" aria-label="Previous SFX ([)"><iconify-icon></iconify-icon></button> <span class="joined-control bar-readout sq-1" title="SFX number"> </span> <button class="icon-button theme-control" type="button" aria-label="Next SFX (])"><iconify-icon></iconify-icon></button> <span class="bar-text readout svelte-12087el" role="status"><!></span> <button class="icon-button theme-control" type="button" aria-label="Copy SFX (Ctrl+C)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Paste SFX (Ctrl+V)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Clear SFX"><iconify-icon></iconify-icon></button></div> <div class="slots svelte-12087el"><!></div></div>`),lD=V(`<section class="editor sfx-editor svelte-12087el" aria-label="SFX editor"><div class="theme-toolbar" aria-label="SFX bar"><button type="button" aria-label="Play (Space)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Stop (Space)"><iconify-icon></iconify-icon></button> <button type="button" aria-label="Repeat preview"><iconify-icon></iconify-icon></button> <!> <!> <!> <!> <div class="bar-fill"></div></div> <div class="body svelte-12087el"><!></div></section>`);function uD(e,t){tc(t,!0);let n=[16,8,4],r=Array.from({length:8},(e,t)=>t),i=N(-1),a=N(-1),o=!1,s=N(0),c=N(null),l=M(()=>(Y.rev.sfx,Y.cartRev,X().sfx[Y.selectedSfx])),u=M(()=>{Y.rev.sfx,Y.cartRev;let{speed:e,loopStart:t,loopEnd:n}=X().sfx[Y.selectedSfx];return{speed:e,loopStart:t,loopEnd:n}}),d=M(()=>(Y.rev.sfx,{length:xT(z(l)),seconds:function(e){let t=xT(e);return e.loopEnd>e.loopStart&&e.loopStart<t?null:t*e.speed/120}(z(l))})),f=M(()=>{if(Y.rev.sfx,z(a)<0)return null;let e=X().sfx[Y.selectedSfx].steps[z(a)];return{step:z(a),pitch:w4(e.pitch+36-23),wave:_4[e.wave],vol:e.vol,fx:y4[e.fx]}}),p=M(()=>(Y.rev.sfx,Y.cartRev,X().sfx.map(h))),m=M(()=>n.find(e=>!z(c)||tD(e,z(c))<=z(s))??n.at(-1));s0(()=>(P(c,eD(),!0),mE(),_E(e=>{let t=e.channels.find(e=>e.sfx===Y.selectedSfx||e.sfx===-2),n=t?t.step:-1;n!==z(i)&&P(i,n,!0)})));function h(e){let t=xT(e);if(!t)return null;let n=e.steps.slice(0,t).filter(e=>e.vol).map(e=>e.pitch),r=Math.min(...n),i=Math.max(...n),a=Math.max(12,i-r),o=(r+i-a)/2,s=[];return e.steps.slice(0,t).forEach((n,r)=>{if(!n.vol)return;let i=1-(n.pitch-o)/a,c=[[r/t,i],[(r+1)/t,i]];r&&e.steps[r-1].vol?s.at(-1).push(...c):s.push(c)}),s}let g=()=>X().sfx[Y.selectedSfx];function _(){fb(`sfx`),mE(),gC.loop&&z(i)>=0&&z(i)<xT(g())&&fE.previewSfx(y(g()),-1,z(i))}function v(e,t){tx(`sfx`,e),t(g()),_()}function y(e){return e.loopEnd>e.loopStart?e:{...e,loopStart:0,loopEnd:xT(e)}}function b(){mE(),x(),gC.loop?fE.previewSfx(y(g())):fE.playSfx(Y.selectedSfx)}function x(){fE.stopSfx(Y.selectedSfx),fE.stopSfx(-2)}let S=()=>z(i)>=0?x():b();function C(e){x(),Y.selectedSfx=(e%64+64)%64}let w=()=>{gC.clipboard=structuredClone(g())};function T(){gC.clipboard&&v(`paste sfx`,()=>{X().sfx[Y.selectedSfx]=structuredClone(_s(gC.clipboard))})}let E=()=>v(`clear sfx`,()=>{X().sfx[Y.selectedSfx]=S6()});function D(e,t){v(e,n=>{n[e]=t,e===`loopStart`&&n.loopEnd<t&&(n.loopEnd=t),e===`loopEnd`&&n.loopStart>t&&(n.loopStart=t)})}function O(e){let t=(gC.octave-2)*12+e;if(t>=64)return;v(`note`,e=>{let n=e.steps[gC.cursor];Object.assign(n,{pitch:t,wave:gC.wave,vol:n.vol||gC.volume})});let n=g().steps[gC.cursor];fE.previewSfx({speed:Math.max(g().speed,12),loopStart:0,loopEnd:0,steps:[n,...S6().steps.slice(1)]}),gC.cursor=Math.min(31,gC.cursor+1)}function ee(e){if(e8(e.target)||e.altKey)return;let t=e.ctrlKey||e.metaKey,n=e.key.toLowerCase(),r=t=>{e.preventDefault(),e.stopPropagation(),t()};t?n===`c`?r(w):n===`x`?r(()=>{w(),E()}):n===`v`&&r(T):n===` `?r(S):n===`[`||n===`]`?r(()=>C(Y.selectedSfx+(n===`]`?1:-1))):o&&(EE(e.code)!==null&&!e.shiftKey?r(()=>{e.repeat||O(EE(e.code))}):n===`arrowleft`||n===`arrowright`?r(()=>{gC.cursor=Math.max(0,Math.min(31,gC.cursor+(n===`arrowright`?1:-1)))}):n===`home`||n===`end`?r(()=>{gC.cursor=n===`home`?0:31}):n===`arrowup`||n===`arrowdown`?r(()=>v(`pitch`,t=>{let r=t.steps[gC.cursor],i=(n===`arrowup`?1:-1)*(e.shiftKey?12:1);r.pitch=Math.max(0,Math.min(63,r.pitch+i))})):n===`delete`?r(()=>v(`silence step`,e=>{e.steps[gC.cursor].vol=0})):n===`backspace`&&r(()=>{gC.cursor=Math.max(0,gC.cursor-1),v(`silence step`,e=>{e.steps[gC.cursor].vol=0})}))}let te=e=>String(e).padStart(2,`0`);var ne=lD(),re=F(ne),k=F(re);q(F(k),`icon`,`mdi:play`),j(k);var ie=L(k,2);q(F(ie),`icon`,`mdi:stop`),j(ie);var ae=L(ie,2);q(F(ae),`icon`,`mdi:repeat`),j(ae);var oe=L(ae,2);EC(oe,{label:`Speed`,title:`Ticks per step`,get value(){return z(u).speed},min:1,max:255,squares:2,onchange:e=>D(`speed`,e)});var se=L(oe,2);{let e=M(()=>31);EC(se,{label:`Loop`,title:`Loop start step`,get value(){return z(u).loopStart},min:0,get max(){return z(e)},squares:2,onchange:e=>D(`loopStart`,e)})}var ce=L(se,2);EC(ce,{label:`End`,title:`Loop end step (not played)`,get value(){return z(u).loopEnd},min:0,get max(){return 32},squares:2,onchange:e=>D(`loopEnd`,e)}),EC(L(ce,2),{label:`Oct`,title:`Piano octave (Z = C)`,get value(){return gC.octave},min:2,max:7,squares:2,onchange:e=>{gC.octave=e}}),os(2),j(re);var le=L(re,2);y2(F(le),{orientation:`vertical`,splits:[.74],children:(e,t=ya)=>{var n=dg(),c=Su(n),l=e=>{var t=aD(),n=F(t);xC(n,{get rev(){return Y.rev.sfx},get playStep(){return z(i)},onbegin:e=>tx(`sfx`,e),onchange:_,onhover:e=>{P(a,e,!0)},onfocus:e=>{o=e}});var s=L(n,2),c=F(s),l=I(L(F(c)),!0);j(c);var u=L(c,2);wC(F(u),{get items(){return _4},get selected(){return gC.wave},label:`Waves`,title:()=>void 0,onpick:e=>{gC.wave=e},cell:(e,t=ya,n=ya)=>{var r=nD(),i=Su(r);tw(i,{get glyph(){return dC[n()]},get colour(){return mC[n()]}});var a=L(i,1,!0);R(()=>U(a,v4[n()])),H(e,r)},$$slots:{cell:!0}}),j(u);var d=L(u,4);wC(F(d),{get items(){return r},get selected(){return gC.volume},label:`Volumes`,title:()=>void 0,onpick:e=>{gC.volume=e},cell:(e,t=ya)=>{var n=rD(),r=Su(n);let i;var a=L(r,1,!0);R(()=>{i=S_(r,``,i,{"--level":t()/7}),U(a,t())}),H(e,n)},$$slots:{cell:!0}}),j(d);var f=L(d,2),p=I(L(F(f)),!0);j(f);var m=L(f,2);wC(F(m),{get items(){return y4},get selected(){return gC.effect},label:`Effects`,title:()=>void 0,onpick:e=>{gC.effect=e},cell:(e,t=ya,n=ya)=>{var r=nD(),i=Su(r);tw(i,{get glyph(){return fC[n()]}});var a=L(i,1,!0);R(()=>U(a,pC[n()])),H(e,r)},$$slots:{cell:!0}}),j(m);var h=L(m,4);wC(F(h),{get items(){return wE},label:`Generators`,title:e=>e.label,onpick:e=>function(e){v(e.label.toLowerCase(),()=>{X().sfx[Y.selectedSfx]=e.make(Math.random)}),b()}(wE[e]),cell:(e,t=ya)=>{var n=iD();R(()=>q(n,`icon`,t().icon)),H(e,n)},$$slots:{cell:!0}}),j(h),os(2),j(s),j(t),R(()=>{U(l,_4[gC.wave]),U(p,y4[gC.effect])}),H(e,t)},u=e=>{var t=cD(),n=F(t),r=F(n);q(F(r),`icon`,`mdi:chevron-left`),j(r);var i=L(r,2),a=I(i,!0),o=L(i,2);q(F(o),`icon`,`mdi:chevron-right`),j(o);var c=L(o,2),l=F(c),u=e=>{var t=ug();R(e=>U(t,`step ${e??``} · ${z(f).vol?`${z(f).pitch} · ${z(f).wave} · vol ${z(f).vol}${z(f).fx===`none`?``:` · ${z(f).fx}`}`:`rest`}`),[()=>te(z(f).step)]),H(e,t)},h=e=>{var t=ug();R(e=>U(t,`${z(d).length??``} steps · ${e??``}`),[()=>z(d).seconds===null?`loops`:`${z(d).seconds.toFixed(2)} s`]),H(e,t)};yg(l,e=>{z(f)?e(u):e(h,-1)}),j(c);var g=L(c,2);q(F(g),`icon`,`mdi:content-copy`),j(g);var _=L(g,2);q(F(_),`icon`,`mdi:content-paste`),j(_);var v=L(_,2);q(F(v),`icon`,`mdi:delete-outline`),j(v),j(n);var y=L(n,2);wC(F(y),{get items(){return z(p)},get columns(){return z(m)},get selected(){return Y.selectedSfx},label:`SFX slots`,title:()=>void 0,onpick:C,cell:(e,t=ya,n=ya)=>{var r=sD(),i=Su(r),a=I(i,!0),o=L(i,2),s=F(o),c=e=>{var n=oD();R(e=>K(n,`d`,e),[()=>hC(t(),1,1,30,14)]),H(e,n)};yg(s,e=>{t()&&e(c)}),j(o),R(e=>{G(i,1,W([`slot-number`,{used:t()}]),`svelte-12087el`),U(a,e)},[()=>te(n())]),H(e,r)},$$slots:{cell:!0}}),j(y),j(t),R(e=>{U(a,e),_.disabled=!gC.clipboard},[()=>te(Y.selectedSfx)]),B(`click`,r,()=>C(Y.selectedSfx-1)),B(`click`,o,()=>C(Y.selectedSfx+1)),B(`click`,g,w),B(`click`,_,T),B(`click`,v,E),C1(y,`clientWidth`,e=>P(s,e)),H(e,t)};yg(c,e=>{t()===0?e(l):e(u,-1)}),H(e,n)},$$slots:{default:!0}}),j(le),j(ne),b_(ne,()=>fS({keydown:ee})),R(()=>{G(k,1,W([`icon-button theme-control`,{active:z(i)>=0}])),K(k,`aria-pressed`,z(i)>=0),ie.disabled=z(i)<0,G(ae,1,W([`icon-button theme-control`,{active:gC.loop}])),K(ae,`aria-pressed`,gC.loop)}),B(`click`,k,b),B(`click`,ie,x),B(`click`,ae,()=>{gC.loop=!gC.loop,z(i)>=0&&b()}),H(e,ne),nc()}Eh([`click`]);var dD=[`note`,`instHi`,`instLo`,`vol`,`fx`,`paramHi`,`paramLo`],fD=dD.length;function pD(e){let t=(e,t)=>e.toString(16).toUpperCase().padStart(t,`0`);return{note:w4(e.note),inst:e.inst<0?`..`:t(e.inst,2),vol:e.vol<0?`.`:t(e.vol,1),fx:e.fx||`.`,param:e.fx?t(e.param,2):`..`}}function mD(e,t,n){let r=Math.max(0,e);return n?t<<4|r&15:r&240|t}function hD(e,t,n,r){if(t===`vol`)return{...e,vol:n};if(t===`instHi`||t===`instLo`)return{...e,inst:Math.min(r-1,mD(e.inst,n,t===`instHi`))};if(t===`paramHi`||t===`paramLo`)return{...e,param:mD(e.param,n,t===`paramHi`)};throw Error(`typeDigit: field "${t}" takes no digit`)}function gD(e,t){return t===`note`?{...e,note:0,inst:-1}:t===`instHi`||t===`instLo`?{...e,inst:-1}:t===`vol`?{...e,vol:-1}:{...e,fx:``,param:0}}function _D(e,t){return{row:Math.min(e.row,t.row),channel:Math.min(e.channel,t.channel),rows:Math.abs(e.row-t.row)+1,channels:Math.abs(e.channel-t.channel)+1}}function vD(e,t,n){return!!e&&t>=e.row&&t<e.row+e.rows&&n>=e.channel&&n<e.channel+e.channels}function yD(e,t,n){return e.map((e,r)=>e.map((e,i)=>vD(t,r,i)?n(e):e))}function bD(e,t,n,r){let i=e.map(e=>e[t]),a=r?[...i.slice(0,n),w6(),...i.slice(n,-1)]:[...i.slice(0,n),...i.slice(n+1),w6()];return e.map((e,n)=>e.map((e,r)=>r===t?a[n]:e))}function xD(e,t){return t.some(Boolean)?t.map(e=>!e):e.slice()}function SD(e){return e.rows.every(e=>e.every(e=>e.note===0&&e.inst<0&&e.vol<0&&!e.fx))}function CD(){let e=xD($.mute,$.solo);if(!e.some(Boolean)){mE();return}let t=X();fE.load({sfx:t.sfx,instruments:t.instruments,patterns:function(e,t){let n=e=>e.fx===`T`?{...w6(),fx:`T`,param:e.param}:w6();return e.map(e=>({rows:e.rows.map(e=>e.map((e,r)=>t[r]?n(e):e))}))}(t.patterns,e),songs:t.songs})}function wD(e,t){tx(`music`,e),t(X()),fb(`music`),CD()}var TD=V(`<iconify-icon></iconify-icon>`),ED=V(`<button type="button" role="option"><span class="index svelte-1ih2hq"> </span><span class="pattern"> </span> <span class="mark svelte-1ih2hq"><!></span></button>`),eO=V(`<p class="empty svelte-1ih2hq">Add the pattern on show with +.</p>`),tO=V(`<div class="order-column svelte-1ih2hq"><div class="theme-toolbar framed svelte-1ih2hq" aria-label="Song bar"><div class="bar-slot sq-4"><!></div></div> <div class="theme-toolbar framed svelte-1ih2hq" aria-label="Song name bar"><label class="bar-field" title="Song name"><input type="text" aria-label="Song name" spellcheck="false"/></label></div> <div class="theme-toolbar framed svelte-1ih2hq" aria-label="Tempo bar"><!> <span class="joined-control bar-readout sq-2" title="Song length"> </span></div> <div class="list svelte-1ih2hq" role="listbox" aria-label="Order list"></div> <div class="theme-toolbar framed svelte-1ih2hq" aria-label="Order bar"><button class="icon-button theme-control" type="button" aria-label="Add entry"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Remove entry"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Move up"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Move down"><iconify-icon></iconify-icon></button></div> <div class="theme-toolbar framed svelte-1ih2hq" aria-label="Entry bar"><button type="button" aria-label="Loop here"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Previous pattern"><iconify-icon></iconify-icon></button> <span class="joined-control bar-readout sq-1" title="Entry's pattern"> </span> <button class="icon-button theme-control" type="button" aria-label="Next pattern"><iconify-icon></iconify-icon></button></div></div>`);function nO(e,t){tc(t,!0);let n=J(t,`playOrder`,19,()=>-1),r=M(()=>(Y.rev.music,Y.cartRev,{...X().songs[Y.selectedSong]})),i=M(()=>(Y.rev.music,Y.cartRev,X().songs.map((e,t)=>({value:t,label:`${t} ${e.name}`})))),a=M(()=>Math.min($.order,Math.max(0,z(r).order.length-1))),o=N(void 0);nf(()=>{z(a),z(o)?.querySelector(`.entry.selected`)?.scrollIntoView({block:`nearest`})});function s(e){$.order=e;let t=X().songs[Y.selectedSong].order[e];t!==void 0&&(Y.selectedPattern=t)}function c(e,t){wD(e,e=>t(e.songs[Y.selectedSong]));let n=X().songs[Y.selectedSong].order;s(Math.min($.order,Math.max(0,n.length-1)))}function l(e){let t=z(a)+e;t<0||t>=z(r).order.length||(c(`move order entry`,e=>{[e.order[z(a)],e.order[t]]=[e.order[t],e.order[z(a)]],e.loop===z(a)?e.loop=t:e.loop===t&&(e.loop=z(a))}),s(t))}function u(e){z(r).order.length&&c(`order pattern`,t=>{t.order[z(a)]=((t.order[z(a)]+e)%64+64)%64})}let d=e=>String(e).padStart(2,`0`);var f=tO(),p=F(f),m=F(p);a4(F(m),{get items(){return z(i)},get value(){return Y.selectedSong},ariaLabel:`Song`,onchange:e=>{Y.selectedSong=e,$.order=0,s(0)}}),j(m),j(p);var h=L(p,2),g=F(h),_=F(g);d1(_),j(g),j(h);var v=L(h,2),y=F(v);EC(y,{label:`Bpm`,title:`Tempo (beats per minute)`,get value(){return z(r).bpm},min:1,max:255,squares:2,onchange:e=>c(`tempo`,t=>{t.bpm=e})});var b=I(L(y,2),!0);j(v);var x=L(v,2);u_(x,21,()=>z(r).order,n_,(e,t,i)=>{var o=ED(),c=F(o),l=I(c,!0),u=L(c),f=I(u),p=L(u,2),m=F(p),h=e=>{var t=TD();q(t,`icon`,`mdi:repeat`),q(t,`title`,`Loop returns here`),H(e,t)};yg(m,e=>{i===z(r).loop&&e(h)}),j(p),j(o),R((e,t)=>{G(o,1,W([`entry`,{selected:i===z(a),playing:i===n()}]),`svelte-1ih2hq`),K(o,`aria-selected`,i===z(a)),U(l,e),U(f,`P${t??``}`)},[()=>d(i),()=>d(z(t))]),B(`click`,o,()=>s(i)),H(e,o)},e=>{H(e,eO())}),j(x),T1(x,e=>P(o,e),()=>z(o));var S=L(x,2),C=F(S);q(F(C),`icon`,`mdi:plus`),j(C);var w=L(C,2);q(F(w),`icon`,`mdi:minus`),j(w);var T=L(w,2);q(F(T),`icon`,`mdi:arrow-up`),j(T);var E=L(T,2);q(F(E),`icon`,`mdi:arrow-down`),j(E),j(S);var D=L(S,2),O=F(D);q(F(O),`icon`,`mdi:repeat`),j(O);var ee=L(O,2);q(F(ee),`icon`,`mdi:chevron-left`),j(ee);var te=L(ee,2),ne=I(te,!0),re=L(te,2);q(F(re),`icon`,`mdi:chevron-right`),j(re),j(D),j(f),R((e,t)=>{f1(_,z(r).name),U(b,e),w.disabled=!z(r).order.length,T.disabled=z(a)<1,E.disabled=z(a)>=z(r).order.length-1,G(O,1,W([`icon-button theme-control`,{active:z(r).order.length&&z(r).loop===z(a)}])),K(O,`aria-pressed`,z(r).order.length>0&&z(r).loop===z(a)),O.disabled=!z(r).order.length,ee.disabled=!z(r).order.length,U(ne,t),re.disabled=!z(r).order.length},[()=>{var e;return function(e){let t=Math.round(e);return`${Math.floor(t/60)}:${String(t%60).padStart(2,`0`)}`}((e=z(r)).order.length*32/(e.bpm*4/60))},()=>z(r).order.length?d(z(r).order[z(a)]):`–`]),B(`change`,_,e=>{let t=e.currentTarget.value;t!==z(r).name&&wD(`song name`,e=>{e.songs[Y.selectedSong].name=t})}),B(`click`,C,function(){let e=z(r).order.length?z(a)+1:0;c(`add order entry`,t=>{t.order.splice(e,0,Y.selectedPattern),t.loop>=e&&t.order.length>1&&t.loop++}),s(e)}),B(`click`,w,function(){c(`remove order entry`,e=>{e.order.splice(z(a),1),(e.loop>z(a)||e.loop>=e.order.length)&&(e.loop=Math.max(0,e.loop-1))})}),B(`click`,T,()=>l(-1)),B(`click`,E,()=>l(1)),B(`click`,O,()=>c(`loop`,e=>{e.loop=z(a)})),B(`click`,ee,()=>u(-1)),B(`click`,re,()=>u(1)),H(e,f),nc()}Eh([`change`,`click`]);var rO=V(`<!><span> </span>`,1),iO=V(`<span role="gridcell"></span>`),aO=V(`<div role="row"><span class="number svelte-u1zi10" role="rowheader"> </span> <!></div>`),oO=V(`<div role="grid" tabindex="0"></div>`);function sO(e,t){tc(t,!0);let n=J(t,`playRow`,19,()=>-1),r=J(t,`follow`,3,!1),i=J(t,`mutedChannels`,19,()=>[]),a=`0123456789abcdef`,o=new Map,s=N(void 0),c=N(!1),l=N(null),u=!1,d=M(()=>(Y.rev.music,Y.cartRev,X().patterns[Y.selectedPattern].rows.map(e=>e.map(pD)))),f=M(()=>$.cursor),p=M(()=>z(l)?_D(z(l),z(f)):null);nf(()=>{Y.selectedPattern,Y.cartRev,P(l,null)}),nf(()=>{r()&&n()>=0&&m(n(),`center`)});function m(e,t=`nearest`){nh().then(()=>z(s)?.querySelector(`[data-row="${e}"]`)?.scrollIntoView({block:t}))}function h(e,t,n,r=!1){r&&!z(l)&&P(l,{row:z(f).row,channel:z(f).channel},!0),r||P(l,null),$.cursor={row:(e%32+32)%32,channel:Math.max(0,Math.min(3,t)),field:n},m($.cursor.row)}function g(e,t){let{channel:n,field:r}=z(f);if((r+=e)<0){if(n===0)return;n--,r=fD-1}if(r>=fD){if(n===3)return;n++,r=0}h(z(f).row,n,r,t)}function _(e,t){wD(e,e=>{let n=e.patterns[Y.selectedPattern];n.rows=t(n.rows)})}let v=()=>z(p)??{row:z(f).row,channel:z(f).channel,rows:1,channels:1};function y(e,t){let{row:n,channel:r}=z(f);_(e,e=>e.map((e,i)=>i===n?e.map((e,n)=>n===r?t(e):e):e)),h(n+$.step,r,z(f).field)}let b=()=>{$.clipboard=function(e,t){return e.slice(t.row,t.row+t.rows).map(e=>e.slice(t.channel,t.channel+t.channels).map(e=>({...e})))}(X().patterns[Y.selectedPattern].rows,v())};function x(){z(p)?_(`clear`,e=>yD(e,z(p),()=>({note:0,inst:-1,vol:-1,fx:``,param:0}))):y(`clear`,e=>gD(e,dD[z(f).field]))}function S(){if(!$.clipboard)return;let e=_s($.clipboard);_(`paste`,t=>function(e,t,n,r){return e.map((e,i)=>e.map((e,a)=>r[i-t]?.[a-n]?{...r[i-t][a-n]}:e))}(t,z(f).row,z(f).channel,e))}let C=e=>_(`transpose`,t=>yD(t,v(),t=>function(e,t){return e.note===0||e.note===97?e:{...e,note:Math.max(1,Math.min(96,e.note+t))}}(t,e)));function w(e,t){if(e<1||e>96)return;let n=z(f).channel;y(`note`,t=>({...t,note:e,inst:Y.selectedInstrument})),fE.playNote(n,e+23,Y.selectedInstrument,0),o.set(t,n)}function T(e){if(e.altKey)return;let t=e.ctrlKey||e.metaKey,n=e.key.toLowerCase(),r=dD[z(f).field],i=t=>{e.preventDefault(),e.stopPropagation(),t()};if(t){n===`c`?i(b):n===`x`?i(()=>{b(),x()}):n===`v`?i(S):n===`a`?i(()=>{P(l,{row:0,channel:0},!0),$.cursor={...z(f),row:31,channel:3}}):(n===`arrowup`||n===`arrowdown`)&&i(()=>C((n===`arrowup`?1:-1)*(e.shiftKey?12:1)));return}let o={arrowup:[-1,0],arrowdown:[1,0],pageup:[-16,0],pagedown:[16,0]};n in o?i(()=>h(z(f).row+o[n][0],z(f).channel,z(f).field,e.shiftKey)):n===`arrowleft`||n===`arrowright`?i(()=>e.shiftKey?h(z(f).row,z(f).channel+(n===`arrowright`?1:-1),z(f).field,!0):g(n===`arrowright`?1:-1,!1)):n===`tab`?i(()=>h(z(f).row,(z(f).channel+(e.shiftKey?3:1))%4,0)):n===`home`||n===`end`?i(()=>h(n===`home`?0:31,z(f).channel,z(f).field,e.shiftKey)):n===`escape`?P(l,null):n===`delete`?i(x):n===`insert`?i(()=>_(`insert row`,e=>bD(e,z(f).channel,z(f).row,!0))):n===`backspace`?i(()=>_(`delete row`,e=>bD(e,z(f).channel,z(f).row,!1))):r===`note`&&(n===`1`||n===`=`)?i(()=>y(`note off`,e=>({...e,note:97,inst:-1}))):r===`note`&&EE(e.code)!==null&&!e.shiftKey?i(()=>{e.repeat||w(($.octave-1)*12+EE(e.code)+1,e.code)}):r===`fx`&&n.toUpperCase()in b4&&n.length===1?i(()=>y(`effect`,e=>({...e,fx:n.toUpperCase()}))):r!==`note`&&r!==`fx`&&n.length===1&&a.includes(n)?i(()=>{let e=X().patterns[Y.selectedPattern].rows[z(f).row][z(f).channel];(!r.startsWith(`param`)||e.fx)&&y(`value`,e=>hD(e,r,a.indexOf(n),16))}):n===`.`&&i(()=>y(`clear`,e=>gD(e,r)))}function E(e){o.has(e.code)&&(fE.releaseNote(o.get(e.code)),o.delete(e.code))}function D(e,t){let n=document.elementFromPoint(e,t)?.closest(`[data-channel]`);if(!n||!z(s).contains(n))return null;let r=document.elementFromPoint(e,t)?.closest(`[data-field]`);return{row:Number(n.dataset.row),channel:Number(n.dataset.channel),field:r?Number(r.dataset.field):0}}function O(e){if(e.button!==0)return;let t=D(e.clientX,e.clientY);t&&(z(s).focus(),h(t.row,t.channel,t.field,e.shiftKey),e.shiftKey||P(l,{row:t.row,channel:t.channel},!0),u=!0,z(s).setPointerCapture(e.pointerId))}function ee(e){if(!u)return;let t=D(e.clientX,e.clientY);t&&(t.row!==z(f).row||t.channel!==z(f).channel)&&($.cursor={...t,field:z(f).field})}function te(){u=!1,z(l)&&z(l).row===z(f).row&&z(l).channel===z(f).channel&&P(l,null)}let ne=e=>String(e).padStart(2,`0`),re=e=>/^\.+$/.test(e);var k=oO();u_(k,21,()=>z(d),n_,(e,t,r)=>{var a=aO();K(a,`data-row`,r);var o=F(a),s=I(o,!0);u_(L(o,2),17,()=>z(t),n_,(e,t,n)=>{var a=iO();K(a,`data-row`,r),K(a,`data-channel`,n),u_(a,21,()=>[[z(t).note,0],[z(t).inst[0],1],[z(t).inst[1],2],[z(t).vol,3],[z(t).fx,4],[z(t).param[0],5],[z(t).param[1],6]],n_,(e,t)=>{let i=lc(()=>Ca(z(t),2)),a=()=>z(i)[0],o=()=>z(i)[1];var s=rO(),c=Su(s),l=e=>{var t=ug();t.nodeValue=` `,H(e,t)};yg(c,e=>{(o()===1||o()===3||o()===4)&&e(l)});var u=L(c),d=I(u,!0);R(e=>{G(u,1,e,`svelte-u1zi10`),K(u,`data-field`,o()),U(d,a())},[()=>W([`field`,{blank:re(a()),cursor:r===z(f).row&&n===z(f).channel&&o()===z(f).field}])]),H(e,s)}),j(a),R(e=>G(a,1,e,`svelte-u1zi10`),[()=>W([`cell`,{selected:vD(z(p),r,n),muted:i()[n]}])]),H(e,a)}),j(a),R(e=>{G(a,1,W([`row`,{beat:r%4==0,"cursor-row":r===z(f).row,playing:r===n()}]),`svelte-u1zi10`),U(s,e)},[()=>ne(r)]),H(e,a)}),j(k),T1(k,e=>P(s,e),()=>z(s)),b_(k,()=>fS({keydown:T,keyup:E,pointerdown:O,pointermove:ee,pointerup:te,pointercancel:te,focus:()=>{P(c,!0)},blur:()=>{P(c,!1)}})),R(e=>{G(k,1,W([`grid`,{focused:z(c)}]),`svelte-u1zi10`),K(k,`aria-label`,`Pattern ${e??``}`)},[()=>ne(Y.selectedPattern)]),H(e,k),nc()}var cO=V(`<div class="slider svelte-aprer1" role="slider" tabindex="0"><span class="label svelte-aprer1"> </span><span class="value svelte-aprer1"> </span></div>`);function lO(e,t){tc(t,!0);let n,r=!1,i=M(()=>Math.max(t.min,Math.min(t.max,0))),a=M(()=>({from:(Math.min(t.value,z(i))-t.min)/(t.max-t.min),to:(Math.max(t.value,z(i))-t.min)/(t.max-t.min)}));function o(e){let n=Math.max(t.min,Math.min(t.max,e));n!==t.value&&t.onchange(n)}function s(e){let r=n.getBoundingClientRect();return t.min+Math.floor((e.clientX-r.left)/r.width*(t.max-t.min+1))}var c=cO();let l;var u=F(c),d=I(u,!0),f=I(L(u),!0);j(c),T1(c,e=>n=e,()=>n),R(()=>{K(c,`aria-label`,t.title??t.label),K(c,`aria-valuemin`,t.min),K(c,`aria-valuemax`,t.max),K(c,`aria-valuenow`,t.value),K(c,`title`,t.title),l=S_(c,``,l,{"--from":z(a).from,"--to":z(a).to}),U(d,t.label),U(f,t.value)}),B(`pointerdown`,c,e=>{e.button===0&&(n.setPointerCapture(e.pointerId),r=!0,t.onbegin(),o(s(e)))}),B(`pointermove`,c,e=>{r&&o(s(e))}),B(`pointerup`,c,()=>{r=!1}),Th(`pointercancel`,c,()=>{r=!1}),B(`keydown`,c,function(e){let n={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key],r=n?t.value+n:e.key===`Home`?t.min:e.key===`End`?t.max:null;r!==null&&(e.preventDefault(),e.stopPropagation(),Math.max(t.min,Math.min(t.max,r))!==t.value&&(t.onbegin(),o(r)))}),H(e,c),nc()}Eh([`pointerdown`,`pointermove`,`pointerup`,`keydown`]);var uO=V(`<!> `,1),dO=V(`<div class="instrument-column svelte-gt27p7"><div class="theme-toolbar framed" aria-label="Instrument bar"><span class="bar-label">Instrument</span> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Test note (hold)"><iconify-icon></iconify-icon></button></div> <div class="stacked svelte-gt27p7"><!></div> <div class="theme-toolbar framed stacked svelte-gt27p7" aria-label="Instrument name bar"><label class="bar-field" title="Instrument name"><input type="text" aria-label="Instrument name" spellcheck="false"/></label></div> <div class="stacked svelte-gt27p7"><!></div> <!> <div class="graph stacked svelte-gt27p7"><canvas aria-label="Envelope" class="svelte-gt27p7"></canvas></div></div>`);function fO(e,t){tc(t,!0);let n=[{key:`attack`,label:`Attack`,min:0,max:15},{key:`decay`,label:`Decay`,min:0,max:15},{key:`sustain`,label:`Sustain`,min:0,max:15},{key:`release`,label:`Release`,min:0,max:15},{key:`volume`,label:`Volume`,min:0,max:15},{key:`vibrato`,label:`Vibrato`,title:`Vibrato depth`,min:0,max:15},{key:`vibratoSpeed`,label:`Vib speed`,title:`Vibrato speed`,min:0,max:15},{key:`sweep`,label:`Sweep`,title:`Pitch sweep`,min:-8,max:7}],r=Array.from({length:16},(e,t)=>t),i=N(void 0),a=N(0),o=N(0),s=N(fu(u9())),c=M(()=>(Y.rev.music,Y.cartRev,{...X().instruments[Y.selectedInstrument]})),l=M(()=>(Y.rev.music,Y.cartRev,X().instruments.map(e=>e.name))),u=M(()=>(Y.rev.music,Y.cartRev,X().instruments.map(e=>e.wave)));s0(()=>d9(()=>{P(s,u9(),!0)})),nf(()=>{z(i)&&z(a)&&f(z(c),z(a),z(o),z(s))});function d({attack:e,decay:t,sustain:n,release:r,volume:i},a,o){let s=[e+1,t+1,4,r+1],c=a/s.reduce((e,t)=>e+t),l=o-i/15*o,u=o-i/15*n/15*o,d=s.map((e,t)=>s.slice(0,t+1).reduce((e,t)=>e+t)*c);return[[0,o],[d[0],l],[d[1],u],[d[2],u],[d[3],o]]}function f(e,t,n,r){let{context:a}=f9(z(i),t,n);a.fillStyle=r.canvas,a.fillRect(0,0,t,n);let o=d(e,t,n-2).map(([e,t])=>[e,t+2]),s=new Path2D(o.map(([e,t],n)=>`${n?`L`:`M`}${e} ${t}`).join(``));a.globalAlpha=.25,a.fillStyle=r.accent,a.fill(s),a.globalAlpha=1,a.strokeStyle=r.accent,a.lineWidth=1,a.stroke(s)}let p=e=>e.toString(16).toUpperCase();var m=dO(),h=F(m),g=L(F(h),4);q(F(g),`icon`,`mdi:play`),j(g),j(h);var _=L(h,2);wC(F(_),{get items(){return r},get selected(){return Y.selectedInstrument},label:`Instruments`,title:e=>z(l)[e],onpick:e=>{Y.selectedInstrument=e},cell:(e,t=ya)=>{var n=uO(),r=Su(n);tw(r,{get glyph(){return dC[z(u)[t()]]},get colour(){return mC[z(u)[t()]]}});var i=L(r,1,!0);R(e=>U(i,e),[()=>p(t())]),H(e,n)},$$slots:{cell:!0}}),j(_);var v=L(_,2),y=F(v),b=F(y);d1(b),j(y),j(v);var x=L(v,2);wC(F(x),{get items(){return _4},get selected(){return z(c).wave},label:`Instrument wave`,title:e=>e,onpick:e=>wD(`instrument wave`,t=>{t.instruments[Y.selectedInstrument].wave=e}),cell:(e,t=ya,n=ya)=>{var r=uO(),i=Su(r);tw(i,{get glyph(){return dC[n()]},get colour(){return mC[n()]}});var a=L(i,1,!0);R(()=>U(a,v4[n()])),H(e,r)},$$slots:{cell:!0}}),j(x);var S=L(x,2);u_(S,17,()=>n,n_,(e,t)=>{lO(e,{get label(){return z(t).label},get title(){return z(t).title},get value(){return z(c)[z(t).key]},get min(){return z(t).min},get max(){return z(t).max},onbegin:()=>tx(`music`,z(t).key),onchange:e=>function(e,t){X().instruments[Y.selectedInstrument][e]=t,fb(`music`),CD()}(z(t).key,e)})});var C=L(S,2);T1(F(C),e=>P(i,e),()=>z(i)),j(C),j(m),R(()=>f1(b,z(c).name)),B(`pointerdown`,g,function(e){e.button===0&&(e.currentTarget.setPointerCapture(e.pointerId),fE.playNote(0,60,Y.selectedInstrument,0))}),B(`pointerup`,g,()=>fE.releaseNote(0)),Th(`pointercancel`,g,()=>fE.releaseNote(0)),B(`keydown`,g,e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),e.stopPropagation(),fE.playNote(0,60,Y.selectedInstrument,60))}),B(`change`,b,e=>{let t=e.currentTarget.value;t!==z(c).name&&wD(`instrument name`,e=>{e.instruments[Y.selectedInstrument].name=t})}),C1(C,`clientWidth`,e=>P(a,e)),C1(C,`clientHeight`,e=>P(o,e)),H(e,m),nc()}Eh([`pointerdown`,`pointerup`,`keydown`,`change`]);var pO=V(`<div class="scope svelte-1mjqk3l"><canvas class="svelte-1mjqk3l"></canvas></div>`),mO=V(`<span> </span> <button type="button"><iconify-icon></iconify-icon></button> <button type="button"><iconify-icon></iconify-icon></button>`,1),hO=V(`<section class="editor music-editor svelte-1mjqk3l" aria-label="Music editor"><div class="theme-toolbar" aria-label="Transport bar"><button type="button" aria-label="Play song (Shift+Space)"><iconify-icon></iconify-icon></button> <button type="button" aria-label="Play pattern (Space)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Stop (Esc)"><iconify-icon></iconify-icon></button> <!> <!> <!> <span class="bar-text readout svelte-1mjqk3l" role="status"> </span> <button type="button" aria-label="Song column"><iconify-icon></iconify-icon></button> <button type="button" aria-label="Instrument column"><iconify-icon></iconify-icon></button></div> <div class="body svelte-1mjqk3l"><!> <div class="centre svelte-1mjqk3l"><div class="theme-toolbar svelte-1mjqk3l" aria-label="Pattern bar"><button class="icon-button theme-control" type="button" aria-label="Previous pattern ([)"><iconify-icon></iconify-icon></button> <span class="joined-control bar-readout sq-1" title="Pattern number"> </span> <button class="icon-button theme-control" type="button" aria-label="Next pattern (])"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Next empty pattern"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Duplicate pattern"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Copy (Ctrl+C)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Cut (Ctrl+X)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Paste (Ctrl+V)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Transpose down (Ctrl+↓)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Transpose up (Ctrl+↑)"><iconify-icon></iconify-icon></button> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Clear pattern"><iconify-icon></iconify-icon></button></div> <div class="scopes svelte-1mjqk3l" aria-label="Oscilloscopes"><span class="scope-label svelte-1mjqk3l" title="Oscilloscopes"><iconify-icon></iconify-icon></span> <!> <span class="scope-rest svelte-1mjqk3l"></span></div> <div class="theme-toolbar svelte-1mjqk3l" aria-label="Channel bar"><button type="button" aria-label="Follow playhead"><iconify-icon></iconify-icon></button> <!></div> <!></div> <!></div></section>`);function gO(e,t){tc(t,!0);let n={NumpadAdd:1,NumpadSubtract:-1},r=Array.from({length:4},(e,t)=>t),i=N(null),a=N(fu([,,,,].fill(-1))),o=N(fu(u9())),s=fu([]),c=N(0),l=N(fu({step:0,line:0})),u=M(()=>xD($.mute,$.solo)),d=M(()=>$.songColumn??z(c)>=tD(17,z(l))),f=M(()=>$.instrumentColumn??z(c)>=tD(13+4*(z(d)?2:1),z(l))),p=M(()=>(Y.rev.music,Y.cartRev,X().songs[Y.selectedSong])),m=M(()=>z(i)&&z(i).pattern===Y.selectedPattern?z(i).row:-1),h=M(()=>{Y.rev.music;let{row:e,channel:t,field:n}=$.cursor,r=pD(X().patterns[Y.selectedPattern].rows[e][t]);return`row ${E(e)} · ch ${t+1} · ${dD[n].replace(/(Hi|Lo)$/,``)} · ${r.note} ${r.inst} ${r.vol} ${r.fx}${r.param}`});s0(()=>{CD(),P(l,eD(),!0);let e=new Float32Array(2),t=d9(()=>{P(o,u9(),!0),P(l,eD(),!0),s.forEach(t=>g(t,e))});s.forEach(t=>g(t,e));let n=_E(e=>{let t=e.song;(!z(i)!=!t||t&&(t.row!==z(i).row||t.pattern!==z(i).pattern||t.order!==z(i).order))&&P(i,t?{...t}:null,!0);let n=e.channels.map(e=>e.active?Math.round(e.note):-1);n.some((e,t)=>e!==z(a)[t])&&P(a,n,!0),t&&t.id>=0&&$.follow&&t.id===Y.selectedSong&&(Y.selectedPattern!==t.pattern&&(Y.selectedPattern=t.pattern),$.order!==t.order&&($.order=t.order)),e.scope.forEach((e,t)=>g(s[t],e))});return()=>{t(),n(),z(u).some(Boolean)&&mE()}});function g(e,t){if(!e||!e.clientWidth)return;let n=e.clientWidth,r=e.clientHeight,{context:i}=f9(e,n,r);i.fillStyle=z(o).canvas,i.fillRect(0,0,n,r),i.beginPath();let a=Math.floor(r/2)+.5;t.forEach((e,o)=>i[o?`lineTo`:`moveTo`](o/(t.length-1)*n,a-e*.9*r/2)),i.strokeStyle=z(o).accent,i.lineWidth=1,i.stroke()}function _(){z(p).order.length&&(CD(),fE.playSong(Y.selectedSong,Math.min($.order,z(p).order.length-1)))}function v(){CD(),fE.previewPattern(Y.selectedPattern,0,z(p).bpm)}let y=()=>fE.stopSong();function b(e,t){let n=xD($.mute,$.solo);$[e][t]=!$[e][t],CD(),xD($.mute,$.solo).forEach((e,t)=>{e&&!n[t]&&fE.stopChannel(t)})}function x(e){Y.selectedPattern=(e%64+64)%64}function S(){let e=X().patterns;for(let t=1;t<64;t++){let n=(Y.selectedPattern+t)%64;if(SD(e[n]))return n}return-1}let C=()=>wD(`clear pattern`,e=>{e.patterns[Y.selectedPattern].rows.forEach(e=>e.forEach((t,n)=>{e[n]={note:0,inst:-1,vol:-1,fx:``,param:0}}))});function w(e,t={}){let n=document.querySelector(`.music-editor .grid`);n.focus(),n.dispatchEvent(new KeyboardEvent(`keydown`,{key:e,ctrlKey:!0,bubbles:!0,cancelable:!0,...t}))}function T(e){if(e8(e.target)||e.altKey||e.ctrlKey||e.metaKey)return;let t=t=>{e.preventDefault(),e.stopPropagation(),t()};e.key===` `?t(()=>e.shiftKey?_():z(i)?y():v()):e.key===`Escape`?t(y):e.code in n?t(()=>{$.octave=Math.max(1,Math.min(8,$.octave+n[e.code]))}):(e.key===`[`||e.key===`]`)&&t(()=>x(Y.selectedPattern+(e.key===`]`?1:-1)))}let E=e=>String(e).padStart(2,`0`),D=(e,t)=>e>=24?w4(e-23):`CH${t+1}`;var O=hO(),ee=F(O),te=F(ee);q(F(te),`icon`,`mdi:playlist-play`),j(te);var ne=L(te,2);q(F(ne),`icon`,`mdi:play`),j(ne);var re=L(ne,2);q(F(re),`icon`,`mdi:stop`),j(re);var k=L(re,2);EC(k,{label:`Oct`,title:`Octave (numpad + −)`,get value(){return $.octave},min:1,max:8,squares:2,onchange:e=>{$.octave=e}});var ie=L(k,2);EC(ie,{label:`Step`,title:`Rows to move after an entry`,get value(){return $.step},min:0,get max(){return 31},squares:2,onchange:e=>{$.step=e}});var ae=L(ie,2);{let e=M(()=>15);EC(ae,{label:`Ins`,title:`Instrument for new notes`,get value(){return Y.selectedInstrument},min:0,get max(){return z(e)},radix:16,squares:2,onchange:e=>{Y.selectedInstrument=e}})}var oe=L(ae,2),se=I(oe,!0),ce=L(oe,2);q(F(ce),`icon`,`mdi:playlist-music`),j(ce);var le=L(ce,2);q(F(le),`icon`,`mdi:tune-vertical`),j(le),j(ee);var ue=L(ee,2),de=F(ue),fe=e=>{{let t=M(()=>z(i)&&z(i).id===Y.selectedSong?z(i).order:-1);nO(e,{get playOrder(){return z(t)}})}};yg(de,e=>{z(d)&&e(fe)});var pe=L(de,2),me=F(pe),he=F(me);q(F(he),`icon`,`mdi:chevron-left`),j(he);var ge=L(he,2),_e=I(ge,!0),ve=L(ge,2);q(F(ve),`icon`,`mdi:chevron-right`),j(ve);var ye=L(ve,2);q(F(ye),`icon`,`mdi:file-plus-outline`),j(ye);var be=L(ye,2);q(F(be),`icon`,`mdi:content-duplicate`),j(be);var xe=L(be,2);q(F(xe),`icon`,`mdi:content-copy`),j(xe);var Se=L(xe,2);q(F(Se),`icon`,`mdi:content-cut`),j(Se);var Ce=L(Se,2);q(F(Ce),`icon`,`mdi:content-paste`),j(Ce);var we=L(Ce,2);q(F(we),`icon`,`mdi:arrow-down-bold-outline`),j(we);var Te=L(we,2);q(F(Te),`icon`,`mdi:arrow-up-bold-outline`),j(Te);var Ee=L(Te,4);q(F(Ee),`icon`,`mdi:delete-outline`),j(Ee),j(me);var et=L(me,2),tt=F(et),nt=F(tt);q(nt,`icon`,`mdi:waveform`),G(nt,1,`svelte-1mjqk3l`),j(tt),u_(L(tt,2),17,()=>r,n_,(e,t)=>{var n=pO(),r=F(n);T1(r,(e,t)=>s[t]=e,e=>s?.[e],()=>[z(t)]),j(n),R(()=>K(r,`aria-label`,`Channel ${z(t)+1} scope`)),H(e,n)}),os(2),j(et);var rt=L(et,2),it=F(rt);q(F(it),`icon`,`mdi:arrow-collapse-down`),j(it),u_(L(it,2),17,()=>r,n_,(e,t)=>{var n=mO(),r=Su(n),i=I(r,!0),o=L(r,2);q(F(o),`icon`,`mdi:volume-off`),j(o);var s=L(o,2);q(F(s),`icon`,`mdi:headphones`),j(s),R(e=>{G(r,1,W([`joined-control bar-readout sq-1 channel-note`,{sounding:z(a)[z(t)]>=0}]),`svelte-1mjqk3l`),K(r,`title`,`Channel ${z(t)+1}`),U(i,e),G(o,1,W([`icon-button theme-control`,{active:$.mute[z(t)]}])),K(o,`aria-pressed`,$.mute[z(t)]),K(o,`aria-label`,`Mute channel ${z(t)+1}`),G(s,1,W([`icon-button theme-control`,{active:$.solo[z(t)]}])),K(s,`aria-pressed`,$.solo[z(t)]),K(s,`aria-label`,`Solo channel ${z(t)+1}`)},[()=>D(z(a)[z(t)],z(t))]),B(`click`,o,()=>b(`mute`,z(t))),B(`click`,s,()=>b(`solo`,z(t))),H(e,n)}),j(rt),sO(L(rt,2),{get playRow(){return z(m)},get follow(){return $.follow},get mutedChannels(){return z(u)}}),j(pe);var at=L(pe,2),ot=e=>{fO(e,{})};yg(at,e=>{z(f)&&e(ot)}),j(ue),j(O),b_(O,()=>fS({keydown:T})),R((e,t,n)=>{G(te,1,W([`icon-button theme-control`,{active:z(i)&&z(i).id>=0}])),K(te,`aria-pressed`,e),te.disabled=!z(p).order.length,G(ne,1,W([`icon-button theme-control`,{active:z(i)&&z(i).id<0}])),K(ne,`aria-pressed`,t),re.disabled=!z(i),U(se,z(h)),G(ce,1,W([`icon-button theme-control`,{active:z(d)}])),K(ce,`aria-pressed`,z(d)),G(le,1,W([`icon-button theme-control`,{active:z(f)}])),K(le,`aria-pressed`,z(f)),U(_e,n),Ce.disabled=!$.clipboard,G(it,1,W([`icon-button theme-control`,{active:$.follow}])),K(it,`aria-pressed`,$.follow)},[()=>!!(z(i)&&z(i).id>=0),()=>!!(z(i)&&z(i).id<0),()=>E(Y.selectedPattern)]),B(`click`,te,_),B(`click`,ne,v),B(`click`,re,y),B(`click`,ce,()=>{$.songColumn=!z(d)}),B(`click`,le,()=>{$.instrumentColumn=!z(f)}),B(`click`,he,()=>x(Y.selectedPattern-1)),B(`click`,ve,()=>x(Y.selectedPattern+1)),B(`click`,ye,()=>{let e=S();e>=0&&x(e)}),B(`click`,be,function(){let e=S();e<0||(wD(`duplicate pattern`,t=>{t.patterns[e]=structuredClone(t.patterns[Y.selectedPattern])}),x(e))}),B(`click`,xe,()=>w(`c`)),B(`click`,Se,()=>w(`x`)),B(`click`,Ce,()=>w(`v`)),B(`click`,we,()=>w(`ArrowDown`)),B(`click`,Te,()=>w(`ArrowUp`)),B(`click`,Ee,C),B(`click`,it,()=>{$.follow=!$.follow}),C1(ue,`clientWidth`,e=>P(c,e)),H(e,O),nc()}Eh([`click`]);var _O=Uint8Array,vO=Uint16Array,yO=Int32Array,bO=new _O([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),xO=new _O([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),SO=new _O([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),CO=function(e,t){for(var n=new vO(31),r=0;r<31;++r)n[r]=t+=1<<e[r-1];for(var i=new yO(n[30]),r=1;r<30;++r)for(var a=n[r];a<n[r+1];++a)i[a]=a-n[r]<<5|r;return{b:n,r:i}},wO=CO(bO,2),TO=wO.b,EO=wO.r;TO[28]=258,EO[258]=28;for(var ek=CO(xO,0),tk=ek.b,nk=ek.r,rk=new vO(32768),ik=0;ik<32768;++ik){var ak=(ik&43690)>>1|(ik&21845)<<1;ak=(ak&52428)>>2|(ak&13107)<<2,ak=(ak&61680)>>4|(ak&3855)<<4,rk[ik]=((ak&65280)>>8|(ak&255)<<8)>>1}for(var ok=(function(e,t,n){for(var r=e.length,i=0,a=new vO(t);i<r;++i)e[i]&&++a[e[i]-1];var o=new vO(t);for(i=1;i<t;++i)o[i]=o[i-1]+a[i-1]<<1;var s;if(n){s=new vO(1<<t);var c=15-t;for(i=0;i<r;++i)if(e[i])for(var l=i<<4|e[i],u=t-e[i],d=o[e[i]-1]++<<u,f=d|(1<<u)-1;d<=f;++d)s[rk[d]>>c]=l}else for(s=new vO(r),i=0;i<r;++i)e[i]&&(s[i]=rk[o[e[i]-1]++]>>15-e[i]);return s}),sk=new _O(288),ik=0;ik<144;++ik)sk[ik]=8;for(var ik=144;ik<256;++ik)sk[ik]=9;for(var ik=256;ik<280;++ik)sk[ik]=7;for(var ik=280;ik<288;++ik)sk[ik]=8;for(var ck=new _O(32),ik=0;ik<32;++ik)ck[ik]=5;var lk=ok(sk,9,0),uk=ok(sk,9,1),dk=ok(ck,5,0),fk=ok(ck,5,1),pk=function(e){for(var t=e[0],n=1;n<e.length;++n)e[n]>t&&(t=e[n]);return t},mk=function(e,t,n){var r=t/8|0;return(e[r]|e[r+1]<<8)>>(t&7)&n},hk=function(e,t){var n=t/8|0;return(e[n]|e[n+1]<<8|e[n+2]<<16)>>(t&7)},gk=function(e){return(e+7)/8|0},_k=function(e,t,n){return(t==null||t<0)&&(t=0),(n==null||n>e.length)&&(n=e.length),new _O(e.subarray(t,n))},vk=[`unexpected EOF`,`invalid block type`,`invalid length/literal`,`invalid distance`,`stream finished`,`no stream handler`,,`no callback`,`invalid UTF-8 data`,`invalid extra field`,`date not in range 1980-2099`,`filename too long`,`stream finishing`,`invalid zip data`,`comment too long`],yk=function(e,t,n){var r=Error(t||vk[e]);if(r.code=e,Error.captureStackTrace&&Error.captureStackTrace(r,yk),!n)throw r;return r},bk=function(e,t,n,r){var i=e.length,a=r?r.length:0,o=i*8,s=!n,c=t.i,l=s||c!=2,u=t.f||0,d=t.p||0,f=t.b||0,p=t.l,m=t.d,h=t.m,g=t.n;if(!i||u&&!p)return s?new _O(0):n.subarray(0,t.b||0);s&&(n=new _O(i*3));var _=function(e){var t=n.length;if(e>t){var r=new _O(Math.max(t*2,e));r.set(n),n=r}};do{if(!p){u=mk(e,d,1);var v=mk(e,d+1,3);if(d+=3,!v){var y=gk(d)+4,b=e[y-4]|e[y-3]<<8,x=y+b;if(x>i){c&&yk(0);break}l&&_(f+b),n.set(e.subarray(y,Math.min(x,y+n.length-f)),f),t.b=f+=b,t.p=d=x*8,t.f=u;continue}if(v==1)p=uk,m=fk,h=9,g=5;else if(v==2){var S=mk(e,d,31)+257,C=mk(e,d+10,15)+4,w=S+mk(e,d+5,31)+1;d+=14;for(var T=new _O(w),E=new _O(19),D=0;D<C;++D)E[SO[D]]=mk(e,d+D*3,7);d+=C*3;for(var O=pk(E),ee=(1<<O)-1,te=ok(E,O,1),D=0;D<w;){var ne=te[mk(e,d,ee)];d+=ne&15;var y=ne>>4;if(y<16)T[D++]=y;else{var re=0,k=0;for(y==16?(k=3+mk(e,d,3),d+=2,re=T[D-1]):y==17?(k=3+mk(e,d,7),d+=3):y==18&&(k=11+mk(e,d,127),d+=7);k--;)T[D++]=re}}var ie=T.subarray(0,S),ae=T.subarray(S);h=pk(ie),g=pk(ae),p=ok(ie,h,1),m=ok(ae,g,1)}else yk(1);if(d>o){c&&yk(0);break}}l&&_(f+131072);for(var oe=(1<<h)-1,se=(1<<g)-1,ce=d;;ce=d){var re=p[hk(e,d)&oe],le=re>>4;if((d+=re&15)>o){c&&yk(0);break}if(re||yk(2),le<256)n[f++]=le;else if(le==256){ce=d,p=null;break}else{var ue=le-254;if(le>264){var D=le-257,de=bO[D];ue=mk(e,d,(1<<de)-1)+TO[D],d+=de}var fe=m[hk(e,d)&se],pe=fe>>4;fe||yk(3),d+=fe&15;var ae=tk[pe];if(pe>3){var de=xO[pe];ae+=hk(e,d)&(1<<de)-1,d+=de}if(d>o){c&&yk(0);break}l&&_(f+131072);var me=f+ue;if(f<ae){var he=a-ae,ge=Math.min(ae,me);for(he+f<0&&yk(3);f<ge;++f)n[f]=r[he+f]}for(;f<me;++f)n[f]=n[f-ae]}}t.l=p,t.p=ce,t.b=f,t.f=u,p&&(u=1,t.m=h,t.d=m,t.n=g)}while(!u&&(l||f<n.length));return f!=n.length&&s?_k(n,0,f):n.subarray(0,f)},xk=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8},Sk=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8,e[r+2]|=n>>16},Ck=function(e,t){for(var n=[],r=0;r<e.length;++r)e[r]&&n.push({s:r,f:e[r]});var i=n.length,a=n.slice();if(i<=1){var o=i&&n[0].s,s=new _O(o+1);return s[o]=1,{t:s,l:1}}n.sort(function(e,t){return e.f-t.f}),n.push({s:-1,f:25001});var c=n[0],l=n[1],u=0,d=1,f=2;for(n[0]={s:-1,f:c.f+l.f,l:c,r:l};d!=i-1;)c=n[n[u].f<n[f].f?u++:f++],l=n[u!=d&&n[u].f<n[f].f?u++:f++],n[d++]={s:-1,f:c.f+l.f,l:c,r:l};for(var p=a[0].s,r=1;r<i;++r)a[r].s>p&&(p=a[r].s);var m=new vO(p+1),h=wk(n[d-1],m,0);if(h>t){var r=0,g=0,_=h-t,v=1<<_;for(a.sort(function(e,t){return m[t.s]-m[e.s]||e.f-t.f});r<i;++r){var y=a[r].s;if(m[y]>t)g+=v-(1<<h-m[y]),m[y]=t;else break}for(g>>=_;g>0;){var b=a[r].s;m[b]<t?g-=1<<t-m[b]++-1:++r}for(;r>=0&&g;--r){var x=a[r].s;m[x]==t&&(--m[x],++g)}h=t}return{t:new _O(m),l:h}},wk=function(e,t,n){return e.s==-1?Math.max(wk(e.l,t,n+1),wk(e.r,t,n+1)):t[e.s]=n},Tk=function(e){for(var t=e.length;t&&!e[--t];);for(var n=new vO(++t),r=0,i=e[0],a=1,o=function(e){n[r++]=e},s=1;s<=t;++s)if(e[s]==i&&s!=t)++a;else{if(!i&&a>2){for(;a>138;a-=138)o(32754);a>2&&(o(a>10?a-11<<5|28690:a-3<<5|12305),a=0)}else if(a>3){for(o(i),--a;a>6;a-=6)o(8304);a>2&&(o(a-3<<5|8208),a=0)}for(;a--;)o(i);a=1,i=e[s]}return{c:n.subarray(0,r),n:t}},Ek=function(e,t){for(var n=0,r=0;r<t.length;++r)n+=e[r]*t[r];return n},eA=function(e,t,n){var r=n.length,i=gk(t+2);e[i]=r,e[i+1]=r>>8,e[i+2]=e[i]^255,e[i+3]=e[i+1]^255;for(var a=0;a<r;++a)e[i+a+4]=n[a];return(i+4+r)*8},tA=function(e,t,n,r,i,a,o,s,c,l,u){xk(t,u++,n),++i[256];for(var d=Ck(i,15),f=d.t,p=d.l,m=Ck(a,15),h=m.t,g=m.l,_=Tk(f),v=_.c,y=_.n,b=Tk(h),x=b.c,S=b.n,C=new vO(19),w=0;w<v.length;++w)++C[v[w]&31];for(var w=0;w<x.length;++w)++C[x[w]&31];for(var T=Ck(C,7),E=T.t,D=T.l,O=19;O>4&&!E[SO[O-1]];--O);var ee=l+5<<3,te=Ek(i,sk)+Ek(a,ck)+o,ne=Ek(i,f)+Ek(a,h)+o+14+3*O+Ek(C,E)+2*C[16]+3*C[17]+7*C[18];if(c>=0&&ee<=te&&ee<=ne)return eA(t,u,e.subarray(c,c+l));var re,k,ie,ae;if(xk(t,u,1+(ne<te)),u+=2,ne<te){re=ok(f,p,0),k=f,ie=ok(h,g,0),ae=h;var oe=ok(E,D,0);xk(t,u,y-257),xk(t,u+5,S-1),xk(t,u+10,O-4),u+=14;for(var w=0;w<O;++w)xk(t,u+3*w,E[SO[w]]);u+=3*O;for(var se=[v,x],ce=0;ce<2;++ce)for(var le=se[ce],w=0;w<le.length;++w){var ue=le[w]&31;xk(t,u,oe[ue]),u+=E[ue],ue>15&&(xk(t,u,le[w]>>5&127),u+=le[w]>>12)}}else re=lk,k=sk,ie=dk,ae=ck;for(var w=0;w<s;++w){var de=r[w];if(de>255){var ue=de>>18&31;Sk(t,u,re[ue+257]),u+=k[ue+257],ue>7&&(xk(t,u,de>>23&31),u+=bO[ue]);var fe=de&31;Sk(t,u,ie[fe]),u+=ae[fe],fe>3&&(Sk(t,u,de>>5&8191),u+=xO[fe])}else Sk(t,u,re[de]),u+=k[de]}return Sk(t,u,re[256]),u+k[256]},nA=new yO([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),rA=new _O(0),iA=function(e,t,n,r,i,a){var o=a.z==null?e.length:a.z,s=new _O(r+o+5*(1+Math.ceil(o/7e3))+i),c=s.subarray(r,s.length-i),l=a.l,u=(a.r||0)&7,d=a.w||0;if(t){u&&(c[0]=a.r>>3);for(var f=nA[t-1],p=f>>13,m=f&8191,h=(1<<n)-1,g=a.p||new vO(32768),_=a.h||new vO(h+1),v=Math.ceil(n/3),y=2*v,b=function(t){return(e[t]^e[t+1]<<v^e[t+2]<<y)&h},x=new yO(25e3),S=new vO(288),C=new vO(32),w=0,T=0,E=a.i||0,D=0,O=d;E+2<o;++E){var ee=b(E),te=E&32767,ne=_[ee];if(g[te]=ne,_[ee]=te,d<=E){var re=o-E;if((w>7e3||D>24576)&&(re>423||!l)){u=tA(e,c,0,x,S,C,T,D,O,E-O,u),D=w=T=0,O=E;for(var k=0;k<286;++k)S[k]=0;for(var k=0;k<30;++k)C[k]=0}var ie=2,ae=0,oe=m,se=te-ne&32767;if(re>2&&ee==b(E-se))for(var ce=Math.min(p,re)-1,le=Math.min(32767,E),ue=Math.min(258,re);se<=le&&--oe&&te!=ne;){if(e[E+ie]==e[E+ie-se]){for(var de=0;de<ue&&e[E+de]==e[E+de-se];++de);if(de>ie){if(ie=de,ae=se,de>ce)break;for(var fe=Math.min(se,de-2),pe=0,k=0;k<fe;++k){var me=E-se+k&32767,he=me-g[me]&32767;he>pe&&(pe=he,ne=me)}}}te=ne,ne=g[te],se+=te-ne&32767}if(ae){x[D++]=268435456|EO[ie]<<18|nk[ae];var ge=EO[ie]&31,_e=nk[ae]&31;T+=bO[ge]+xO[_e],++S[257+ge],++C[_e],d=E+ie,++w}else x[D++]=e[E],++S[e[E]]}}for(E=Math.max(E,d);E<o;++E)x[D++]=e[E],++S[e[E]];u=tA(e,c,l,x,S,C,T,D,O,E-O,u),l||(a.r=u&7|c[u/8|0]<<3,u-=7,a.h=_,a.p=g,a.i=E)}else{for(var ve=Math.max(o,d+l),E=d;E<ve;E+=65535){var ye=E+65535;ye>=o&&(c[u/8|0]=l,ye=o),u=eA(c,u+1,e.subarray(E,ye))}a.i=o}return _k(s,0,r+gk(u)+i)},aA=function(){var e=1,t=0;return{p:function(n){for(var r=e,i=t,a=n.length|0,o=0;o!=a;){for(var s=Math.min(o+2655,a);o<s;++o)i+=r+=n[o];r=(r&65535)+15*(r>>16),i=(i&65535)+15*(i>>16)}e=r,t=i},d:function(){return e%=65521,t%=65521,(e&255)<<24|(e&65280)<<8|(t&255)<<8|t>>8}}},oA=function(e,t,n,r,i){if(!i&&(i={l:1},t.dictionary)){var a=t.dictionary.subarray(-32768),o=new _O(a.length+e.length);o.set(a),o.set(e,a.length),e=o,i.w=a.length}return iA(e,t.level==null?6:t.level,t.mem==null?i.l?Math.ceil(Math.max(8,Math.min(13,Math.log(e.length)))*1.5):20:12+t.mem,n,r,i)},sA=function(e,t,n){for(;n;++t)e[t]=n,n>>>=8},cA=function(e,t){var n=t.level,r=n==0?0:n<6?1:n==9?3:2;if(e[0]=120,e[1]=r<<6|(t.dictionary&&32),e[1]|=31-(e[0]<<8|e[1])%31,t.dictionary){var i=aA();i.p(t.dictionary),sA(e,2,i.d())}};function lA(e,t){t||={};var n=aA();n.p(e);var r=oA(e,t,t.dictionary?6:2,4);return cA(r,t),sA(r,r.length-4,n.d()),r}var uA=typeof TextEncoder<`u`&&new TextEncoder,dA=typeof TextDecoder<`u`&&new TextDecoder;try{dA.decode(rA,{stream:!0})}catch{}var fA=function(e){for(var t=``,n=0;;){var r=e[n++],i=(r>127)+(r>223)+(r>239);if(n+i>e.length)return{s:t,r:_k(e,n-1)};i?i==3?(r=((r&15)<<18|(e[n++]&63)<<12|(e[n++]&63)<<6|e[n++]&63)-65536,t+=String.fromCharCode(55296|r>>10,56320|r&1023)):i&1?t+=String.fromCharCode((r&31)<<6|e[n++]&63):t+=String.fromCharCode((r&15)<<12|(e[n++]&63)<<6|e[n++]&63):t+=String.fromCharCode(r)}};function pA(e,t){if(t){for(var n=new _O(e.length),r=0;r<e.length;++r)n[r]=e.charCodeAt(r);return n}if(uA)return uA.encode(e);for(var i=e.length,a=new _O(e.length+(e.length>>1)),o=0,s=function(e){a[o++]=e},r=0;r<i;++r){if(o+5>a.length){var c=new _O(o+8+(i-r<<1));c.set(a),a=c}var l=e.charCodeAt(r);l<128||t?s(l):l<2048?(s(192|l>>6),s(128|l&63)):l>55295&&l<57344?(l=65536+((l&1023)<<10)|e.charCodeAt(++r)&1023,s(240|l>>18),s(128|l>>12&63),s(128|l>>6&63),s(128|l&63)):(s(224|l>>12),s(128|l>>6&63),s(128|l&63))}return _k(a,0,o)}function mA(e,t){if(t){for(var n=``,r=0;r<e.length;r+=16384)n+=String.fromCharCode.apply(null,e.subarray(r,r+16384));return n}if(dA)return dA.decode(e);var i=fA(e),a=i.s,n=i.r;return n.length&&yk(8),a}function hA(e,t=`utf8`){return new TextDecoder(t).decode(e)}var gA=new TextEncoder;function _A(e){return gA.encode(e)}var vA=8192,yA=(()=>{let e=new Uint8Array(4),t=new Uint32Array(e.buffer);return!((t[0]=1)&e[0])})(),bA={int8:globalThis.Int8Array,uint8:globalThis.Uint8Array,int16:globalThis.Int16Array,uint16:globalThis.Uint16Array,int32:globalThis.Int32Array,uint32:globalThis.Uint32Array,uint64:globalThis.BigUint64Array,int64:globalThis.BigInt64Array,float32:globalThis.Float32Array,float64:globalThis.Float64Array},xA=class e{buffer;byteLength;byteOffset;length;offset;lastWrittenByte;littleEndian;_data;_mark;_marks;constructor(t=vA,n={}){let r=!1;typeof t==`number`?t=new ArrayBuffer(t):(r=!0,this.lastWrittenByte=t.byteLength);let i=n.offset?n.offset>>>0:0,a=t.byteLength-i,o=i;(ArrayBuffer.isView(t)||t instanceof e)&&(t.byteLength!==t.buffer.byteLength&&(o=t.byteOffset+i),t=t.buffer),this.lastWrittenByte=r?a:0,this.buffer=t,this.length=a,this.byteLength=a,this.byteOffset=o,this.offset=0,this.littleEndian=!0,this._data=new DataView(this.buffer,o,a),this._mark=0,this._marks=[]}available(e=1){return this.offset+e<=this.length}isLittleEndian(){return this.littleEndian}setLittleEndian(){return this.littleEndian=!0,this}isBigEndian(){return!this.littleEndian}setBigEndian(){return this.littleEndian=!1,this}skip(e=1){return this.offset+=e,this}back(e=1){return this.offset-=e,this}seek(e){return this.offset=e,this}mark(){return this._mark=this.offset,this}reset(){return this.offset=this._mark,this}pushMark(){return this._marks.push(this.offset),this}popMark(){let e=this._marks.pop();if(e===void 0)throw Error(`Mark stack empty`);return this.seek(e),this}rewind(){return this.offset=0,this}ensureAvailable(e=1){if(!this.available(e)){let t=(this.offset+e)*2,n=new Uint8Array(t);n.set(new Uint8Array(this.buffer,this.byteOffset,this.byteLength)),this.buffer=n.buffer,this.byteOffset=0,this.length=t,this.byteLength=t,this._data=new DataView(this.buffer)}return this}readBoolean(){return this.readUint8()!==0}readInt8(){return this._data.getInt8(this.offset++)}readUint8(){return this._data.getUint8(this.offset++)}readByte(){return this.readUint8()}readBytes(e=1){return this.readArray(e,`uint8`)}readArray(e,t){let n=bA[t].BYTES_PER_ELEMENT*e,r=this.byteOffset+this.offset,i=this.buffer.slice(r,r+n);if(this.littleEndian===yA&&t!==`uint8`&&t!==`int8`){let e=new Uint8Array(this.buffer.slice(r,r+n));e.reverse();let i=new bA[t](e.buffer);return this.offset+=n,i.reverse(),i}let a=new bA[t](i);return this.offset+=n,a}readInt16(){let e=this._data.getInt16(this.offset,this.littleEndian);return this.offset+=2,e}readUint16(){let e=this._data.getUint16(this.offset,this.littleEndian);return this.offset+=2,e}readInt32(){let e=this._data.getInt32(this.offset,this.littleEndian);return this.offset+=4,e}readUint32(){let e=this._data.getUint32(this.offset,this.littleEndian);return this.offset+=4,e}readFloat32(){let e=this._data.getFloat32(this.offset,this.littleEndian);return this.offset+=4,e}readFloat64(){let e=this._data.getFloat64(this.offset,this.littleEndian);return this.offset+=8,e}readBigInt64(){let e=this._data.getBigInt64(this.offset,this.littleEndian);return this.offset+=8,e}readBigUint64(){let e=this._data.getBigUint64(this.offset,this.littleEndian);return this.offset+=8,e}readChar(){return String.fromCharCode(this.readInt8())}readChars(e=1){let t=``;for(let n=0;n<e;n++)t+=this.readChar();return t}readUtf8(e=1){return hA(this.readBytes(e))}decodeText(e=1,t=`utf8`){return hA(this.readBytes(e),t)}writeBoolean(e){return this.writeUint8(e?255:0),this}writeInt8(e){return this.ensureAvailable(1),this._data.setInt8(this.offset++,e),this._updateLastWrittenByte(),this}writeUint8(e){return this.ensureAvailable(1),this._data.setUint8(this.offset++,e),this._updateLastWrittenByte(),this}writeByte(e){return this.writeUint8(e)}writeBytes(e){this.ensureAvailable(e.length);for(let t=0;t<e.length;t++)this._data.setUint8(this.offset++,e[t]);return this._updateLastWrittenByte(),this}writeInt16(e){return this.ensureAvailable(2),this._data.setInt16(this.offset,e,this.littleEndian),this.offset+=2,this._updateLastWrittenByte(),this}writeUint16(e){return this.ensureAvailable(2),this._data.setUint16(this.offset,e,this.littleEndian),this.offset+=2,this._updateLastWrittenByte(),this}writeInt32(e){return this.ensureAvailable(4),this._data.setInt32(this.offset,e,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeUint32(e){return this.ensureAvailable(4),this._data.setUint32(this.offset,e,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeFloat32(e){return this.ensureAvailable(4),this._data.setFloat32(this.offset,e,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeFloat64(e){return this.ensureAvailable(8),this._data.setFloat64(this.offset,e,this.littleEndian),this.offset+=8,this._updateLastWrittenByte(),this}writeBigInt64(e){return this.ensureAvailable(8),this._data.setBigInt64(this.offset,e,this.littleEndian),this.offset+=8,this._updateLastWrittenByte(),this}writeBigUint64(e){return this.ensureAvailable(8),this._data.setBigUint64(this.offset,e,this.littleEndian),this.offset+=8,this._updateLastWrittenByte(),this}writeChar(e){return this.writeUint8(e.charCodeAt(0))}writeChars(e){for(let t=0;t<e.length;t++)this.writeUint8(e.charCodeAt(t));return this}writeUtf8(e){return this.writeBytes(_A(e))}toArray(){return new Uint8Array(this.buffer,this.byteOffset,this.lastWrittenByte)}getWrittenByteLength(){return this.lastWrittenByte-this.byteOffset}_updateLastWrittenByte(){this.offset>this.lastWrittenByte&&(this.lastWrittenByte=this.offset)}},SA=[];for(let e=0;e<256;e++){let t=e;for(let e=0;e<8;e++)t&1?t=0xedb88320^t>>>1:t>>>=1;SA[e]=t}var CA=0xffffffff;function wA(e,t,n){let r=e;for(let e=0;e<n;e++)r=SA[(r^t[e])&255]^r>>>8;return r}function TA(e,t){e.writeUint32(function(e,t){return(wA(CA,e,t)^CA)>>>0}(new Uint8Array(e.buffer,e.byteOffset+e.offset-t,t),t))}var EA=new Uint16Array([255]);new Uint8Array(EA.buffer)[0];var ej=new Uint16Array([255]);new Uint8Array(ej.buffer)[0];var tj=Uint8Array.of(137,80,78,71,13,10,26,10);function nj(e){e.writeBytes(tj)}var rj=`tEXt`,ij=0;new TextDecoder(`latin1`);var aj=/^[\u0000-\u00FF]*$/;function oj(e){if(!aj.test(e))throw Error(`invalid latin1 text`)}function sj(e,t,n){(function(e){if(oj(e),e.length===0||e.length>79)throw Error(`keyword length must be between 1 and 79`)})(t),oj(n);let r=t.length+1+n.length;e.writeUint32(r),e.writeChars(rj),e.writeChars(t),e.writeByte(ij),e.writeChars(n),TA(e,r+4)}var cj={UNKNOWN:-1,GREYSCALE:0,TRUECOLOUR:2,INDEXED_COLOUR:3,GREYSCALE_ALPHA:4,TRUECOLOUR_ALPHA:6},lj={UNKNOWN:-1,DEFLATE:0},uj={UNKNOWN:-1,ADAPTIVE:0},dj={UNKNOWN:-1,NO_INTERLACE:0,ADAM7:1},fj={level:3},pj=class extends xA{_png;_zlibOptions;_colorType;_interlaceMethod;constructor(e,t={}){super(),this._colorType=cj.UNKNOWN,this._zlibOptions={...fj,...t.zlib},this._png=this._checkData(e),this._interlaceMethod=(t.interlace===`Adam7`?dj.ADAM7:dj.NO_INTERLACE)??dj.NO_INTERLACE,this.setBigEndian()}encode(){if(nj(this),this.encodeIHDR(),this._png.palette&&(this.encodePLTE(),this._png.palette[0].length===4&&this.encodeTRNS()),this.encodeData(),this._png.text)for(let[e,t]of Object.entries(this._png.text))sj(this,e,t);return this.encodeIEND(),this.toArray()}encodeIHDR(){this.writeUint32(13),this.writeChars(`IHDR`),this.writeUint32(this._png.width),this.writeUint32(this._png.height),this.writeByte(this._png.depth),this.writeByte(this._colorType),this.writeByte(lj.DEFLATE),this.writeByte(uj.ADAPTIVE),this.writeByte(this._interlaceMethod),TA(this,17)}encodeIEND(){this.writeUint32(0),this.writeChars(`IEND`),TA(this,4)}encodePLTE(){let e=this._png.palette?.length*3;this.writeUint32(e),this.writeChars(`PLTE`);for(let e of this._png.palette)this.writeByte(e[0]),this.writeByte(e[1]),this.writeByte(e[2]);TA(this,4+e)}encodeTRNS(){let e=this._png.palette.filter(e=>e.at(-1)!==255);this.writeUint32(e.length),this.writeChars(`tRNS`);for(let t of e)this.writeByte(t.at(-1));TA(this,4+e.length)}encodeIDAT(e){this.writeUint32(e.length),this.writeChars(`IDAT`),this.writeBytes(e),TA(this,e.length+4)}encodeData(){let{width:e,height:t,channels:n,depth:r,data:i}=this._png,a=r<=8?Math.ceil(e*r/8)*n:Math.ceil(e*r/8*n/2),o=new xA().setBigEndian(),s=0;if(this._interlaceMethod===dj.NO_INTERLACE)for(let e=0;e<t;e++)o.writeByte(0),s=r===16?vj(i,o,a,s):gj(i,o,a,s);else this._interlaceMethod===dj.ADAM7&&(s=_j(this._png,i,o,s));let c=lA(o.toArray(),this._zlibOptions);this.encodeIDAT(c)}_checkData(e){let{colorType:t,channels:n,depth:r}=hj(e,e.palette),i={width:mj(e.width,`width`),height:mj(e.height,`height`),channels:n,data:e.data,depth:r,text:e.text,palette:e.palette};this._colorType=t;let a=r<8?Math.ceil(i.width*r/8)*i.height*n:i.width*i.height*n;if(i.data.length!==a)throw RangeError(`wrong data size. Found ${i.data.length}, expected ${a}`);return i}};function mj(e,t){if(Number.isInteger(e)&&e>0)return e;throw TypeError(`${t} must be a positive integer`)}function hj(e,t){let{channels:n=4,depth:r=8}=e;if(n!==4&&n!==3&&n!==2&&n!==1)throw RangeError(`unsupported number of channels: ${n}`);let i={channels:n,depth:r,colorType:cj.UNKNOWN};switch(n){case 4:i.colorType=cj.TRUECOLOUR_ALPHA;break;case 3:i.colorType=cj.TRUECOLOUR;break;case 1:i.colorType=t?cj.INDEXED_COLOUR:cj.GREYSCALE;break;case 2:i.colorType=cj.GREYSCALE_ALPHA;break;default:throw Error(`unsupported number of channels`)}return i}function gj(e,t,n,r){for(let i=0;i<n;i++)t.writeByte(e[r++]);return r}function _j(e,t,n,r){let i=[{x:0,y:0,xStep:8,yStep:8},{x:4,y:0,xStep:8,yStep:8},{x:0,y:4,xStep:4,yStep:8},{x:2,y:0,xStep:4,yStep:4},{x:0,y:2,xStep:2,yStep:4},{x:1,y:0,xStep:2,yStep:2},{x:0,y:1,xStep:1,yStep:2}],{width:a,height:o,channels:s,depth:c}=e,l;l=c===16?s*c/8/2:s*c/8;for(let e=0;e<7;e++){let r=i[e],s=Math.floor((a-r.x+r.xStep-1)/r.xStep),u=Math.floor((o-r.y+r.yStep-1)/r.yStep);if(s<=0||u<=0)continue;let d=s*l;for(let e=0;e<u;e++){let i=r.y+e*r.yStep,u=c<=8?new Uint8Array(d):new Uint16Array(d),f=0;for(let e=0;e<s;e++){let n=r.x+e*r.xStep;if(n<a&&i<o){let e=(i*a+n)*l;for(let n=0;n<l;n++)u[f++]=t[e+n]}}if(n.writeByte(0),c===8)n.writeBytes(u);else if(c===16)for(let e of u)n.writeByte(e>>8&255),n.writeByte(e&255)}}return r}function vj(e,t,n,r){for(let i=0;i<n;i++)t.writeUint16(e[r++]);return r}var yj=`flOe`,bj=[137,80,78,71,13,10,26,10],xj=2,Sj=10,Cj=12,wj=180,Tj=Cj+120+18+Sj,Ej={body:5,shade:1,light:6,labelEdge:0,title:7,mark:10,ridge:1},eM=4,tM=6,nM=Array.from({length:256},(e,t)=>{let n=t;for(let e=0;e<8;e++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0});function rM(e){let t=0xffffffff;for(let n of e)t=nM[(t^n)&255]^t>>>8;return(t^0xffffffff)>>>0}function iM(e){if(!bj.every((t,n)=>e[n]===t))throw Error(`Not a PNG image`);let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=[];for(let r=bj.length;r<e.length;){let i=t.getUint32(r),a=String.fromCharCode(...e.subarray(r+4,r+8));n.push({type:a,data:e.subarray(r+8,r+8+i),offset:r}),r+=12+i}return n}function aM(e,t){let n=new Uint8Array(12+t.length),r=new DataView(n.buffer);return r.setUint32(0,t.length),n.set(pA(e),4),n.set(t,8),r.setUint32(8+t.length,rM(n.subarray(4,8+t.length))),n}function oM(e,t){let n=new Uint8Array(wj*Tj*4),r=(e,t,r)=>{if(e<0||t<0||e>=wj||t>=Tj)return;let[i,a,o]=S4[r].rgb;n.set([i,a,o,255],(t*wj+e)*4)},i=(e,t,n,i,a)=>{for(let o=t;o<t+i;o++)for(let t=e;t<e+n;t++)r(t,o,a)};i(0,0,wj,Tj,Ej.body),i(0,0,wj,1,Ej.light),i(0,0,1,Tj,Ej.light),i(0,Tj-1,wj,1,Ej.shade),i(wj-1,0,1,Tj,Ej.shade);for(let e=Sj;e<wj-Sj;e+=eM)i(e,3,2,6,Ej.ridge);for(let e=0;e<tM;e++){for(let t=0;t<tM-e;t++)n.fill(0,(e*wj+wj-1-t)*4,(e*wj+wj-t)*4);r(wj-1-(tM-e),e,Ej.shade)}i(9,11,162,122,Ej.labelEdge);for(let t=0;t<120;t++)n.set(e.subarray(t*160*4,(t+1)*160*4),((Cj+t)*wj+Sj)*4);return v3(r,t.length>30?t.slice(0,29)+`…`:t,Sj,Cj+120+6,Ej.title),v3(r,g4,wj-Sj-_3(g4),Cj+120+6,Ej.mark),{width:wj,height:Tj,data:n}}function sM(e,t){let n=oM(t,e.meta.title||`untitled`),r=n.width*xj,i=n.height*xj,a=new Uint8Array(r*i*4);for(let e=0;e<i;e++)for(let t=0;t<r;t++){let i=(Math.floor(e/xj)*n.width+Math.floor(t/xj))*4;a.set(n.data.subarray(i,i+4),(e*r+t)*4)}let o=function(e,t){return new pj(e,t).encode()}({width:r,height:i,data:a,channels:4}),s=aM(yj,function(e,t){return oA(e,{},0,0)}(pA(sb(e)))),c=iM(o).find(e=>e.type===`IEND`).offset,l=new Uint8Array(o.length+s.length);return l.set(o.subarray(0,c)),l.set(s,c),l.set(o.subarray(c),c+s.length),l}function cM(e){let t=iM(e).find(e=>e.type===yj);if(!t)throw Error(`This PNG has no ${g4} cart inside (no "${yj}" chunk)`);return cb(mA(function(e,t){return bk(e,{i:2},t,t)}(t.data)))}var lM=[{description:`FLOE-8 PNG cart`,accept:{"image/png":[`.png`]}},{description:`FLOE-8 cart text`,accept:{"text/plain":[`.floe`]}}],uM=()=>typeof window<`u`&&`showOpenFilePicker`in window&&window.isSecureContext;async function dM(e){if(uM()){let t;try{t=await window.showOpenFilePicker({types:e,excludeAcceptAllOption:!1,multiple:!1})}catch(e){if(e.name===`AbortError`)return null;throw e}let n=await t[0].getFile();return{name:n.name,bytes:new Uint8Array(await n.arrayBuffer()),handle:t[0]}}return new Promise(t=>{let n=Object.assign(document.createElement(`input`),{type:`file`,accept:e.flatMap(e=>Object.values(e.accept).flat()).join(`,`)});n.addEventListener(`change`,async()=>{let e=n.files[0];t(e?{name:e.name,bytes:new Uint8Array(await e.arrayBuffer()),handle:null}:null)}),n.addEventListener(`cancel`,()=>t(null)),n.click()})}async function fM(e,t,n,r=null,i=void 0){if(uM()){if(!r)try{r=await window.showSaveFilePicker({suggestedName:t,types:i})}catch(e){if(e.name===`AbortError`)return;throw e}let n=await r.createWritable();return await n.write(e),await n.close(),r}let a=URL.createObjectURL(new Blob([e],{type:n})),o=Object.assign(document.createElement(`a`),{href:a,download:t});return document.body.append(o),o.click(),o.remove(),setTimeout(()=>URL.revokeObjectURL(a),0),null}var pM=Object.entries(Object.assign({"./aurora.floe":`FLOE8 1
@@ meta
{"title":"Aurora Loops","author":"Penguin Suite","description":"Music toy: paint a 16-step loop and watch the northern lights dance to it.","controls":"mouse paints   Z note   X voice","order":5}
@@ code
-- aurora loops: a 16-step music toy
-- paint notes on the grid; the loop plays
-- forever and the northern lights dance.
-- mouse: click or drag over cells to paint,
--   click a voice or the tempo arrows
-- arrows: move   Z: note on/off
-- X: next voice   A: clear   S: random mix
-- - and +: tempo
-- your loop is saved (store/recall), so it
-- is still there next time.
--
-- the title theme is song 0 (music tab);
-- the horizon is the map (map tab).

COLS, ROWS = 16, 8
GX, GY, CS = 16, 14, 8          -- grid position and cell size
BAR_Y = 98                      -- the voice and tempo buttons
SCALE = {0, 3, 5, 7, 10, 12}    -- minor pentatonic, low to high
ROOT = 57                       -- A3
KICK, HAT = 8, 7                -- the two drum rows
VOICES = {"bell", "glass", "reed", "pad"}
VOICE_COL = {12, 14, 10, 11}    -- each voice's colour
TEMPO_MIN, TEMPO_STEP = 40, 8   -- slowest tempo; no top limit
SAVE_FLAG, SAVE_BPM, SAVE_VOICE = 0, 17, 18   -- store slots; 1-16 hold the columns

function init()
  grid = {}
  for c = 1, COLS do grid[c] = {} end
  step, timer, bpm, voice = 0, 0, 112, 1
  cx, cy = 1, 1
  sparks, ripples, glow = {}, {}, {}
  for r = 1, ROWS do glow[r] = 0 end
  stars = {}
  for i = 1, 40 do stars[i] = {x = rndi(0, 159), y = rndi(0, 90), c = i % 5 == 0 and 7 or 5, phase = rndi(0, 89)} end
  if not load_loop() then surprise() end
  mode = "title"
  last_mouse, paint = false, nil
  music(0)
end

-- ---------- the loop ----------

function surprise()
  for c = 1, COLS do
    for r = 1, ROWS do grid[c][r] = nil end
    if rnd() < 0.55 then grid[c][rndi(1, 6)] = rndi(1, 4) end
    if c % 4 == 1 then grid[c][KICK] = 1 end
    if c % 2 == 0 and rnd() < 0.7 then grid[c][HAT] = 1 end
  end
end

-- each column is saved as one number: 3 bits per row (0 empty, 1-4 voice)
function save_loop()
  for c = 1, COLS do
    local v = 0
    for r = 1, ROWS do v = v * 8 + (grid[c][r] or 0) end
    store(c, v)
  end
  store(SAVE_BPM, bpm) store(SAVE_VOICE, voice) store(SAVE_FLAG, 1)
end

function load_loop()
  if recall(SAVE_FLAG) ~= 1 then return false end
  for c = 1, COLS do
    local v = recall(c)
    for r = ROWS, 1, -1 do
      local x = v % 8
      grid[c][r] = x > 0 and x or nil
      v = flr(v / 8)
    end
  end
  bpm, voice = recall(SAVE_BPM), recall(SAVE_VOICE)
  return true
end

function pitch(r) return ROOT + SCALE[7 - r] end   -- row 1 is the highest note

function sound_cell(c, r, ticks)
  local v = grid[c][r]
  if r == KICK then sfx(0, 3)
  elseif r == HAT then sfx(1, 2)
  else note(pitch(r), v - 1, ticks, r % 2) end
end

function play_column(c)
  for r = 1, ROWS do
    local v = grid[c][r]
    if v then
      sound_cell(c, r, 18)
      local x, y = GX + (c - 1) * CS + 4, GY + (r - 1) * CS + 4
      local col = r >= HAT and 7 or VOICE_COL[v]
      ripples[#ripples + 1] = {x = x, y = y, r = 1, c = col}
      for i = 1, 5 do
        local a = rnd()
        sparks[#sparks + 1] = {x = x, y = y, dx = cos(a) * rnd(1.5), dy = sin(a) * rnd(1.5) - 0.6, life = 20 + rnd(20), c = r >= HAT and 6 or col}
      end
      glow[r] = 1
    end
  end
end

function set_cell(c, r, on)
  if on then grid[c][r] = r >= HAT and 1 or voice else grid[c][r] = nil end
  if on then sound_cell(c, r, 14) end
  save_loop()
end

-- ---------- update ----------

-- the buttons act once per press (btnp repeats while held, which would flicker a note on and off); arrows repeat
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_effects()
  if mode == "title" then
    local _, _, down = mouse()
    if pressed(4) or (down and not last_mouse) then mode = "play" music(-1) step, timer = 0, 0 end
    last_mouse = down
    return
  end
  -- the clock: 4 steps per beat
  timer = timer + bpm * 4 / 3600
  if timer >= 1 then
    timer = timer - 1
    step = step % COLS + 1
    play_column(step)
  end
  if btnp(0) then cx = (cx - 2) % COLS + 1 end
  if btnp(1) then cx = cx % COLS + 1 end
  if btnp(2) then cy = (cy - 2) % ROWS + 1 end
  if btnp(3) then cy = cy % ROWS + 1 end
  if pressed(4) then set_cell(cx, cy, not grid[cx][cy]) end
  if pressed(5) then voice = voice % 4 + 1 save_loop() end
  if pressed(6) then for c = 1, COLS do grid[c] = {} end save_loop() end
  if pressed(7) then surprise() save_loop() end
  if keyp("-") then tempo(-TEMPO_STEP) end
  if keyp("=") or keyp("+") then tempo(TEMPO_STEP) end
  update_mouse()
end

function tempo(d) bpm = max(TEMPO_MIN, bpm + d) save_loop() end

-- click a cell to toggle it, then drag to paint (or erase) more cells the same way
function update_mouse()
  local mx, my, down = mouse()
  local c, r = flr((mx - GX) / CS) + 1, flr((my - GY) / CS) + 1
  local on_grid = c >= 1 and c <= COLS and r >= 1 and r <= ROWS
  if down and not last_mouse then
    if on_grid then
      cx, cy = c, r
      paint = not grid[c][r]
      set_cell(c, r, paint)
    elseif my >= BAR_Y and my < BAR_Y + 9 then
      for i = 1, 4 do if mx >= 4 + (i - 1) * 30 and mx < 32 + (i - 1) * 30 then voice = i save_loop() end end
      if mx >= 128 and mx < 140 then tempo(-TEMPO_STEP) end
      if mx >= 144 and mx < 156 then tempo(TEMPO_STEP) end
    end
  elseif down and paint ~= nil and on_grid and (grid[c][r] ~= nil) ~= paint then
    cx, cy = c, r
    set_cell(c, r, paint)
  end
  if not down then paint = nil end
  last_mouse = down
end

function update_effects()
  for i = #sparks, 1, -1 do
    local s = sparks[i]
    s.x, s.y, s.dy, s.life = s.x + s.dx, s.y + s.dy, s.dy + 0.03, s.life - 1
    if s.life <= 0 then table.remove(sparks, i) end
  end
  for i = #ripples, 1, -1 do
    local p = ripples[i]
    p.r = p.r + 0.6
    if p.r > 12 then table.remove(ripples, i) end
  end
  for r = 1, ROWS do glow[r] = glow[r] * 0.9 end
end

-- ---------- draw ----------

-- two curtains of light; their height follows how many notes just played
function aurora(top_y)
  local t = time()
  local energy = 0
  for r = 1, 6 do energy = energy + glow[r] end
  for layer = 0, 1 do
    local hi, lo = ({11, 13})[layer + 1], ({3, 2})[layer + 1]
    for x = 0, 159, 2 do
      local base = top_y + layer * 14 + sin(x / 97 + t * 0.07 + layer * 0.4) * 12 + sin(x / 41 - t * 0.23) * 5
      local h = 22 + energy * 8 + sin(x / 19 + t * 0.6 + layer) * 6
      dither(layer == 0 and 0x5a5a or 0xa5a5, -1)
      rectf(x, base, 2, h * 0.35, hi)
      dither(0xedb7, -1)
      rectf(x, base + h * 0.35, 2, h * 0.65, lo)
    end
  end
  dither()
end

function draw_sky(top_y)
  cls(0)
  for i, s in ipairs(stars) do
    if (frame() + s.phase) % 90 > 4 then pix(s.x, s.y, s.c) end
  end
  aurora(top_y)
  map(0, 0, 0, 82, 20, 2)   -- the snowy horizon
end

-- the conductor penguin waves his baton on every beat
function draw_conductor(x, y, scale)
  local up = (mode == "title" and flr(time() * 100 / 60 * 2) or flr((step - 1) / 2)) % 2 == 0
  local sx = up and 0 or 8
  for k = 1, 15 do pal(k, 13) end            -- a lavender outline first
  for _, o in ipairs({{-1, 0}, {1, 0}, {0, -1}, {0, 1}}) do sspr(sx, 8, 8, 8, x + o[1], y + o[2], 8 * scale, 8 * scale) end
  pal()
  sspr(sx, 8, 8, 8, x, y, 8 * scale, 8 * scale)
end

function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw_title()
  draw_sky(20)
  centred("AURORA LOOPS", 18, 11, 2)
  centred("music under the northern lights", 34, 6)
  draw_conductor(72, 70, 2)
  if flr(time() * 2) % 2 == 0 then centred("press Z to play", 100, 7) end
  centred("paint notes, the lights dance", 107, 13)
  centred("mouse paints   Z note   X voice", 114, 6)
end

function draw_grid()
  -- a dark veil behind the grid keeps the notes readable over the lights
  dither(0x5a5a, -1) rectf(GX - 2, GY - 2, COLS * CS + 4, ROWS * CS + 4, 0) dither()
  rect(GX - 3, GY - 3, COLS * CS + 6, ROWS * CS + 6, 13)
  for c = 1, COLS do
    for r = 1, ROWS do
      local x, y = GX + (c - 1) * CS, GY + (r - 1) * CS
      local v = grid[c][r]
      local beat = (c - 1) % 4 == 0
      if v then
        local col = r >= HAT and (r == KICK and 9 or 6) or VOICE_COL[v]
        rectf(x + 1, y + 1, 6, 6, col)
        if c == step then rectf(x, y, 8, 8, 7) rectf(x + 2, y + 2, 4, 4, col) end
      else
        pix(x + 3, y + 3, beat and 5 or 1) pix(x + 4, y + 4, beat and 5 or 1)
        if c == step then rect(x + 1, y + 1, 6, 6, 5) end
      end
    end
  end
  -- row icons: note gems light up when their row plays; the drums are pictures
  for r = 1, ROWS do
    local y = GY + (r - 1) * CS
    if r == KICK then spr(1, 4, y)
    elseif r == HAT then spr(2, 4, y)
    else
      pal(7, glow[r] > 0.3 and 7 or 13)
      spr(3, 4, y)
      pal()
    end
  end
  local x, y = GX + (cx - 1) * CS, GY + (cy - 1) * CS
  if frame() % 30 < 20 then rect(x - 1, y - 1, 10, 10, 10) end
end

function draw_bar()
  for i = 1, 4 do
    local x = 4 + (i - 1) * 30
    rectf(x, BAR_Y, 28, 9, i == voice and VOICE_COL[i] or 1)
    text(VOICES[i], x + 14 - textw(VOICES[i]) / 2, BAR_Y + 2, i == voice and 0 or 6)
  end
  rectf(128, BAR_Y, 12, 9, 1) text("-", 132, BAR_Y + 2, 6)
  rectf(144, BAR_Y, 12, 9, 1) text("+", 148, BAR_Y + 2, 6)
  text("Z note  X voice  A clear  S mix", 80 - textw("Z note  X voice  A clear  S mix") / 2, 111, 5)
end

function draw()
  if mode == "title" then draw_title() return end
  draw_sky(18)
  draw_grid()
  for _, p in ipairs(ripples) do circ(p.x, p.y, p.r, p.c) end
  for _, s in ipairs(sparks) do pix(s.x, s.y, s.life > 10 and s.c or 5) end
  draw_conductor(146, 80, 1)
  draw_bar()
  outlined("AURORA LOOPS", 3, 3, 7)
  local b = bpm .. " bpm"
  outlined(b, 157 - textw(b), 3, 6)
end
@@ gfx
00000000000000000005
0000000005555550066666600007
00000000566666650005000000777
000000005777777500050000077777
00000000566666650666666000777
0000000056666665000500000007
00000000055555500005
000000000500005000555
0000007
0011107000111
011111a0011111
017171100171711
117777101177771a
017777000177771
01777700017777
00900900009009
000000007777777700000007700000000003000000000000007777
0000000076777777000000777700000000373000000000000766667
00000000777776770000077777700000003330000000000076777767
00000000777777770000777777770000037333000000000067777776
00000000667777770007777777677000033333000007770067711776
00000000777777670077776777777700373337300776677067711776
00000000777677770777777777777770000400007777777766611666
00000000666666667767777777777767777477777777777777777777
@@ flags
@@ map
0000242500002422230000002600242500242223
2121212121212121212121212121212121212121
@@ sfx
0 3 0 0 1c573 10553 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
1 2 0 0 3c650 3c635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
@@ inst
{"id":0,"name":"bell","wave":7,"attack":0,"decay":7,"sustain":0,"release":7,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":1,"name":"glass","wave":5,"attack":1,"decay":6,"sustain":3,"release":8,"volume":13,"vibrato":2,"vibratoSpeed":8,"sweep":0}
{"id":2,"name":"reed","wave":1,"attack":1,"decay":5,"sustain":6,"release":5,"volume":9,"vibrato":1,"vibratoSpeed":10,"sweep":0}
{"id":3,"name":"pad","wave":3,"attack":5,"decay":6,"sustain":10,"release":10,"volume":12,"vibrato":3,"vibratoSpeed":4,"sweep":0}
{"id":4,"name":"kick","wave":5,"attack":0,"decay":3,"sustain":0,"release":2,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":-8}
{"id":5,"name":"hat","wave":6,"attack":0,"decay":1,"sustain":0,"release":1,"volume":4,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":6,"name":"bass","wave":3,"attack":0,"decay":4,"sustain":9,"release":3,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":7,"name":"snare","wave":6,"attack":0,"decay":3,"sustain":0,"release":3,"volume":7,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":8,"name":"inst 8","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":9,"name":"inst 9","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":10,"name":"inst 10","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":11,"name":"inst 11","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":12,"name":"inst 12","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":13,"name":"inst 13","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":14,"name":"inst 14","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":15,"name":"inst 15","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
@@ pattern 0
... .. . ... | A-2 06 C ... | A-3 03 8 A37 | E-6 00 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 06 C ... | ... .. . ... | E-6 00 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-3 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 06 C ... | ... .. . ... | E-6 00 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 06 C ... | F-3 03 8 A47 | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | E-6 00 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-3 06 C ... | ... .. . ... | E-6 00 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 1
E-5 01 B ... | A-2 06 C ... | A-3 03 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 01 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | A-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | A-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 01 B ... | A-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 01 B ... | F-2 06 C ... | F-3 03 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-4 01 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | F-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B V24 | F-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 2
G-5 01 B ... | C-2 06 C ... | C-4 03 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | C-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | C-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 01 B ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | C-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | G-2 06 C ... | G-3 03 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | G-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B V24 | G-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | G-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 3
A-5 01 B ... | A-2 06 C ... | A-3 03 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 01 B ... | A-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | A-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 01 B ... | A-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 01 B ... | G-2 06 C ... | G-3 03 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 01 B ... | G-2 06 C ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 01 B V24 | G-3 06 C ... | ... .. . ... | C-5 07 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
=== 01 . ... | G-2 06 C ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 05 5 ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 07 9 ...
@@ song
{"id":0,"name":"northern lights","bpm":100,"order":[0,1,2,1,3],"loop":1}
`,"./comet.floe":`FLOE8 1
@@ meta
{"title":"Comet Floe","author":"Penguin Suite","description":"Shoot-'em-up: fly over an ice planet, power up and beat the frost guardians.","controls":"arrows move   Z fire   X bomb","order":1}
@@ code
-- comet floe: a vertical shoot-'em-up
-- arrows: fly   Z (hold): fire   X: bomb
-- shoot the frost raiders, grab power-ups:
--   P spread shot   S shield   B extra bomb
-- every stage ends with a guardian that
-- changes its attack as it weakens.
-- extra ships at 30000, 90000, 270000... points.
--
-- the ice planet below is the map (map tab):
-- 20 cells wide, 64 tall, scrolled downwards
-- and wrapped, under the starfield. its
-- floes are "marching squares" tiles 32-47.

LIVES, BOMBS = 3, 2
EXTRA_LIFE = 30000      -- points for the first extra ship; each next one needs three times as many
WAVE_FRAMES = 200       -- each wave lasts this long
WAVES_PER_STAGE = 6     -- then the guardian comes
LOCK = 60               -- frames a game-over screen ignores Z (so a held fire key does not skip it)

function init()
  hi = recall(0)
  mode = "title"
  stars = {}
  for i = 1, 50 do stars[i] = {x = rnd(160), y = rnd(120), s = 0.3 + rnd(1.5)} end
  parts, texts = {}, {}
  scroll, shake, flash = 0, 0, 0
  music(0)
end

function new_game()
  ship = {x = 76, y = 100, cool = 0, power = 1, shield = 0, inv = 120, bank = 0, muzzle = 0}
  lives, bombs, score, next_life = LIVES, BOMBS, 0, EXTRA_LIFE
  shots, foes, bullets, items = {}, {}, {}, {}
  stage, wave_t, waves_done, boss = 1, 0, 0, nil
  bomb_flash, warn = 0, 0
  mode = "play"
  banner = 120
end

-- ---------- spawning ----------

WAVES = {
  function(t) if t % 12 == 0 and t < 96 then spawn("swoop", 20 + (t / 12) * 2, -8, {phase = t / 96}) end end,
  function(t) if t % 10 == 0 and t < 80 then spawn("swoop", 140 - (t / 10) * 3, -8, {phase = 0.5, dir = -1}) end end,
  function(t) if t % 30 == 0 and t < 150 then for i = 0, 2 do spawn("diver", 30 + i * 50, -8 - i * 10) end end end,
  function(t) if t % 40 == 0 and t < 160 then spawn("turret", 20 + rndi(0, 120), -8) end end,
  function(t) if t % 8 == 0 and t < 120 then spawn("swoop", 80 + sin(t / 60) * 60, -8, {phase = t / 40}) end end,
  function(t)
    if t == 0 then spawn("turret", 30, -8) spawn("turret", 122, -8) end
    if t % 24 == 12 and t < 140 then spawn("diver", t % 48 == 12 and 10 or 142, -8) end
  end,
}

FOE = {
  swoop = {hp = 2, spr = 16, score = 100},
  diver = {hp = 3, spr = 18, score = 150},
  turret = {hp = 6, spr = 20, score = 300},
}

function spawn(kind, x, y, extra)
  local f = {kind = kind, x = x, y = y, t = 0, hp = FOE[kind].hp + flr(stage / 2), hit = 0}
  for k, v in pairs(extra or {}) do f[k] = v end
  foes[#foes + 1] = f
end

function spawn_boss()
  local hp = 100 + stage * 50
  boss = {x = 64, y = -40, hp = hp, max = hp, t = 0, hit = 0, phase = 1, dying = 0}
  warn = 120
  sfx(7)
  music(1)
end

-- how hard the foes shoot: faster bullets each stage
function bullet_speed(base) return base * (1 + (stage - 1) * 0.12) end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while held, so holding fire would skip them)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  scroll = scroll + 0.5
  for _, s in ipairs(stars) do
    s.y = s.y + s.s
    if s.y > 120 then s.y, s.x = 0, rnd(160) end
  end
  update_parts()
  if shake > 0 then shake = shake - 1 end
  if flash > 0 then flash = flash - 1 end
  if mode == "title" then
    if pressed(4) then new_game() sfx(5) end
    return
  end
  if mode == "over" then
    over_t = over_t + 1
    if over_t > LOCK and pressed(4) then mode = "title" music(0) end
    return
  end
  if banner > 0 then banner = banner - 1 end
  if warn > 0 then warn = warn - 1 end
  update_ship()
  update_waves()
  update_shots()
  update_foes()
  update_boss()
  update_bullets()
  update_items()
  if bomb_flash > 0 then bomb_flash = bomb_flash - 1 end
  if score >= next_life then
    next_life = next_life * 3
    lives = lives + 1
    float(ship.x - 4, ship.y - 8, "1up!")
    sfx(1)
  end
end

function update_ship()
  local s = ship
  local speed = 1.6
  local dx, dy = 0, 0
  if btn(0) then dx = -speed end
  if btn(1) then dx = speed end
  if btn(2) then dy = -speed end
  if btn(3) then dy = speed end
  s.x, s.y = mid(0, s.x + dx, 152), mid(10, s.y + dy, 112)
  s.bank = dx
  if s.inv > 0 then s.inv = s.inv - 1 end
  if s.shield > 0 then s.shield = s.shield - 1 end
  if s.muzzle > 0 then s.muzzle = s.muzzle - 1 end
  s.cool = s.cool - 1
  if btn(4) and s.cool <= 0 then
    s.cool, s.muzzle = 6, 2
    shots[#shots + 1] = {x = s.x + 3, y = s.y - 4, dx = 0}
    if s.power >= 2 then
      shots[#shots + 1] = {x = s.x, y = s.y, dx = -0.6}
      shots[#shots + 1] = {x = s.x + 6, y = s.y, dx = 0.6}
    end
    if s.power >= 3 then
      shots[#shots + 1] = {x = s.x - 2, y = s.y + 2, dx = -1.3}
      shots[#shots + 1] = {x = s.x + 8, y = s.y + 2, dx = 1.3}
    end
    sfx(0)
  end
  if pressed(5) and bombs > 0 then   -- one bomb per press, even if B is held
    bombs = bombs - 1
    bomb_flash = 20
    shake = 12
    sfx(3)
    for _, b in ipairs(bullets) do spark(b.x, b.y, 14) end
    bullets = {}
    for _, f in ipairs(foes) do f.hp = f.hp - 10 end
    if boss and boss.dying == 0 then boss.hp = boss.hp - 30 boss.hit = 6 end
    parts[#parts + 1] = {x = s.x + 4, y = s.y + 4, ring = 2, life = 24, c = 7, grow = 5}
  end
end

function update_waves()
  if boss then return end
  wave_t = wave_t + 1
  local wave = WAVES[(waves_done + stage - 1) % #WAVES + 1]
  wave(wave_t)
  if wave_t > WAVE_FRAMES then
    wave_t = 0
    waves_done = waves_done + 1
    if waves_done % WAVES_PER_STAGE == 0 then spawn_boss() end
  end
end

function update_shots()
  for i = #shots, 1, -1 do
    local b = shots[i]
    b.y, b.x = b.y - 4, b.x + b.dx
    local gone = b.y < -6
    for _, f in ipairs(foes) do
      if not gone and abs(b.x + 1 - (f.x + 4)) < 5 and abs(b.y - (f.y + 4)) < 6 then
        f.hp, f.hit, gone = f.hp - 1, 3, true
        spark(b.x, b.y, 10)
      end
    end
    local g = boss
    if not gone and g and g.dying == 0 and g.y > -20 and b.x > g.x and b.x < g.x + 32 and b.y < g.y + 26 and b.y > g.y then
      g.hp, g.hit, gone = g.hp - 1, 3, true
      spark(b.x, b.y, 10)
      score = score + 5
    end
    if gone then table.remove(shots, i) end
  end
end

function update_foes()
  for i = #foes, 1, -1 do
    local f = foes[i]
    f.t = f.t + 1
    if f.hit > 0 then f.hit = f.hit - 1 end
    if f.kind == "swoop" then
      f.y = f.y + 1.1
      f.x = f.x + cos(f.t / 70 + (f.phase or 0)) * 1.2 * (f.dir or 1)
      if f.t % 70 == 35 then fire_at(f, bullet_speed(1.2)) end
    elseif f.kind == "diver" then
      if f.t < 40 then f.y = f.y + 1.5
      elseif f.t == 40 then f.dx, f.dy = (ship.x - f.x) / 50, 2.4 sfx(6)
      else f.x, f.y = f.x + f.dx, f.y + f.dy end
    elseif f.kind == "turret" then
      f.y = f.y + 0.5   -- the same speed as the ground: turrets sit on the floes
      if f.t % 50 == 25 then for a = -1, 1 do fire(f.x + 4, f.y + 6, 0.25 + a * 0.08, bullet_speed(1)) end end
    end
    if f.hp <= 0 then
      score = score + FOE[f.kind].score * stage
      boom(f.x + 4, f.y + 4, 14)
      sfx(2)
      float(f.x, f.y, FOE[f.kind].score * stage)
      if rnd() < 0.1 then items[#items + 1] = {x = f.x, y = f.y, kind = rnd({"p", "p", "s", "b"})} end
      table.remove(foes, i)
    elseif f.y > 128 or f.x < -16 or f.x > 176 then
      table.remove(foes, i)
    elseif touch_ship(f.x + 4, f.y + 4, 6) then
      f.hp = 0
    end
  end
end

-- the guardian has three phases; each third of its health lost changes the attack
function update_boss()
  local b = boss
  if not b then return end
  b.t = b.t + 1
  if b.hit > 0 then b.hit = b.hit - 1 end
  if b.dying > 0 then boss_dying(b) return end
  if b.y < 14 then b.y = b.y + 0.5 return end
  local phase = b.hp > b.max * 2 / 3 and 1 or (b.hp > b.max / 3 and 2 or 3)
  if phase ~= b.phase then
    b.phase, shake, flash = phase, 10, 4
    sfx(4)
    for i = 1, 3 do boom(b.x + rnd(32), b.y + rnd(24), 8) end
  end
  local cx, cy = b.x + 16, b.y + 20
  local rate = max(0.6, 1 - (stage - 1) * 0.1)   -- later guardians fire more often
  if phase == 1 then
    b.x = 64 + sin(b.t / 300) * 50
    if b.t % flr(70 * rate) == 0 then ring(cx, cy, 12, b.t / 500, 0.9) sfx(6) end
    if b.t % flr(40 * rate) == 0 then fire_at({x = b.x + 12, y = b.y + 14}, bullet_speed(1.5)) end
  elseif phase == 2 then
    -- a slow double spiral while drifting
    b.x = 64 + sin(b.t / 220) * 40
    if b.t % max(3, flr(6 * rate)) == 0 then
      local a = b.t / 90
      fire(cx, cy, a, 0.9) fire(cx, cy, a + 0.5, 0.9)
      if b.t % 24 == 0 then sfx(6) end
    end
  else
    -- angry: fast weave, aimed fans and rings
    b.x = 64 + sin(b.t / 120) * 56
    if b.t % flr(45 * rate) == 0 then
      local a = atan2(ship.x + 4 - cx, ship.y + 4 - cy)
      for k = -2, 2 do fire(cx, cy, a + k * 0.04, bullet_speed(1.4)) end
      sfx(6)
    end
    if b.t % flr(90 * rate) == 45 then ring(cx, cy, 16, b.t / 300, 0.8) end
  end
  if b.hp <= 0 then
    b.dying, b.hp = 100, 0
    bullets = {}
    shake = 20
    sfx(4)
  end
end

-- the guardian breaks apart in a chain of explosions, then the next stage starts
function boss_dying(b)
  b.dying = b.dying - 1
  b.y = b.y + 0.15
  if b.dying % 8 == 0 then
    boom(b.x + rnd(32), b.y + rnd(26), 12)
    sfx(2)
  end
  if b.dying == 0 then
    for i = 1, 6 do boom(b.x + rnd(32), b.y + rnd(28), 20) end
    shake, flash = 30, 6
    sfx(4)
    score = score + 5000 * stage
    float(b.x + 8, b.y + 10, 5000 * stage)
    boss = nil
    stage = stage + 1
    banner = 150
    music(0)
    items[#items + 1] = {x = 76, y = 30, kind = "p"}
  end
end

function fire(x, y, angle, speed)
  bullets[#bullets + 1] = {x = x, y = y, dx = cos(angle) * speed, dy = sin(angle) * speed}
end

function ring(x, y, n, turn, speed)
  for a = 0, n - 1 do fire(x, y, a / n + turn, speed) end
end

function fire_at(f, speed)
  fire(f.x + 4, f.y + 6, atan2(ship.x + 4 - f.x - 4, ship.y + 4 - f.y - 6), speed)
end

function update_bullets()
  for i = #bullets, 1, -1 do
    local b = bullets[i]
    b.x, b.y = b.x + b.dx, b.y + b.dy
    if b.x < -4 or b.x > 164 or b.y < -4 or b.y > 124 then table.remove(bullets, i)
    elseif touch_ship(b.x, b.y, 2) then
      if bullets[i] ~= b then return end  -- the hit cleared every bullet
      table.remove(bullets, i)
    end
  end
end

function update_items()
  for i = #items, 1, -1 do
    local it = items[i]
    it.y = it.y + 0.6
    if abs(it.x - ship.x) < 8 and abs(it.y - ship.y) < 8 then
      if it.kind == "p" then ship.power = min(3, ship.power + 1)
      elseif it.kind == "s" then ship.shield = 600
      else bombs = bombs + 1 end
      score = score + 500
      float(it.x, it.y, ({p = "power!", s = "shield!", b = "bomb!"})[it.kind])
      sfx(1)
      parts[#parts + 1] = {x = it.x + 4, y = it.y + 4, ring = 1, life = 10, c = 10}
      table.remove(items, i)
    elseif it.y > 124 then table.remove(items, i) end
  end
end

-- is (x, y) within r of the ship? if so the ship is hit (unless blinking after a hit)
function touch_ship(x, y, r)
  local s = ship
  if abs(x - (s.x + 4)) > r or abs(y - (s.y + 4)) > r then return false end
  if s.inv > 0 then return false end
  if s.shield > 0 then s.shield = 0 s.inv = 60 sfx(1) return true end
  lives = lives - 1
  boom(s.x + 4, s.y + 4, 30)
  shake, flash = 20, 3
  sfx(4)
  s.inv, s.power = 150, max(1, s.power - 1)
  bullets = {}
  if lives <= 0 then
    mode, over_t = "over", 0
    new_hi = score > hi
    if new_hi then hi = score store(0, hi) end
    music(-1)
  end
  return true
end

-- ---------- effects ----------

function spark(x, y, c)
  for i = 1, 3 do parts[#parts + 1] = {x = x, y = y, dx = rnd(2) - 1, dy = rnd(2) - 1.5, life = 8, c = c} end
end

function boom(x, y, n)
  for i = 1, n do
    local a, v = rnd(), rnd(2)
    parts[#parts + 1] = {x = x, y = y, dx = cos(a) * v, dy = sin(a) * v, life = 14 + rnd(16), c = rnd({7, 10, 9, 8})}
  end
  parts[#parts + 1] = {x = x, y = y, ring = 1, life = 12, c = 7}
  parts[#parts + 1] = {x = x, y = y, ball = 2 + n / 6, life = 6, c = 7}
  shake = max(shake, 4)
end

function float(x, y, what)
  texts[#texts + 1] = {x = mid(0, x, 160 - textw(tostring(what))), y = y, s = tostring(what), life = 40}
end

function update_parts()
  for i = #parts, 1, -1 do
    local p = parts[i]
    p.life = p.life - 1
    if p.ring then p.ring = p.ring + (p.grow or 1.5)
    elseif p.ball then p.ball = p.ball * 0.8
    else p.x, p.y, p.dx, p.dy = p.x + p.dx, p.y + p.dy, p.dx * 0.95, p.dy * 0.95 end
    if p.life <= 0 then table.remove(parts, i) end
  end
  for i = #texts, 1, -1 do
    local t = texts[i]
    t.y, t.life = t.y - 0.4, t.life - 1
    if t.life <= 0 then table.remove(texts, i) end
  end
end

-- ---------- draw ----------

function draw_world()
  cls(0)
  for _, s in ipairs(stars) do if s.s < 0.8 then pix(s.x, s.y, 5) end end
  -- the ice planet: map rows scroll down and wrap every 64 cells (512 px)
  local y = flr(scroll) % 512
  map(0, 0, 0, y - 512, 20, 64)
  map(0, 0, 0, y, 20, 64)
  -- the nearer stars and streaks pass over the planet
  for _, s in ipairs(stars) do
    if s.s >= 0.8 then
      local c = s.s > 1.4 and 7 or 6
      pix(s.x, s.y, c)
      if s.s > 1.6 then pix(s.x, s.y - 1, 5) end
    end
  end
end

function draw_ship()
  local s = ship
  if s.inv > 0 and frame() % 6 < 3 then return end
  local n = s.bank < 0 and 2 or (s.bank > 0 and 3 or 1)
  spr(n, s.x, s.y)
  local f = frame() % 3
  pix(s.x + 3, s.y + 8 + f % 2, 9) pix(s.x + 4, s.y + 8 + f % 2, 10)
  if f == 0 then pix(s.x + 3, s.y + 10, 8) end
  if s.muzzle > 0 then circf(s.x + 4, s.y - 2, 2, 10) pix(s.x + 4, s.y - 2, 7) end
  if s.shield > 0 and (s.shield > 120 or frame() % 8 < 4) then
    circ(s.x + 4, s.y + 4, 7, 12)
    pix(s.x + 4 + cos(time()) * 7, s.y + 4 + sin(time()) * 7, 7)
  end
end

function draw_foes()
  for _, f in ipairs(foes) do
    if f.hit > 0 then pal(8, 7) pal(2, 7) pal(11, 7) pal(3, 7) end
    spr(FOE[f.kind].spr + flr(f.t / 8) % 2, f.x, f.y)
    pal()
  end
  local b = boss
  if b then
    if b.hit > 0 or (b.dying > 0 and frame() % 4 < 2) then for c = 1, 15 do pal(c, 7) end
    elseif b.phase == 3 and frame() % 20 < 10 then pal(2, 8) pal(13, 14) end
    spr(64, b.x, b.y, 4, 4)
    pal()
    -- health bar, split in thirds
    rectf(20, 11, 120, 3, 1)
    rectf(20, 11, 120 * max(0, b.hp) / b.max, 3, b.phase == 3 and 8 or 14)
    pix(60, 11, 0) pix(100, 11, 0) pix(60, 13, 0) pix(100, 13, 0)
  end
end

function draw_bullets()
  for _, b in ipairs(shots) do spr(4, b.x - 3, b.y - 4) end
  for _, b in ipairs(bullets) do
    circf(b.x, b.y, 1.5, frame() % 4 < 2 and 14 or 8)
    pix(b.x, b.y, 7)
  end
  for _, it in ipairs(items) do spr(({p = 22, s = 23, b = 24})[it.kind], it.x, it.y + sin(time() * 2) * 1.5) end
end

function draw_parts()
  for _, p in ipairs(parts) do
    if p.ring then circ(p.x, p.y, p.ring, p.life > 6 and p.c or 6)
    elseif p.ball then circf(p.x, p.y, p.ball, p.life > 3 and 7 or 10)
    else pix(p.x, p.y, p.life > 8 and p.c or 4) end
  end
  for _, t in ipairs(texts) do
    text(t.s, t.x + 1, t.y + 1, 0)
    text(t.s, t.x, t.y, t.life > 10 and 10 or 9)
  end
end

function draw_hud()
  rectf(0, 0, 160, 9, 0)
  text(string.format("%07d", score), 2, 2, 7)
  text("stage " .. stage, 80 - textw("stage " .. stage) / 2, 2, 13)
  text("hi " .. string.format("%07d", max(hi, score)), 158 - textw("hi 0000000"), 2, 6)
  for i = 1, lives do spr(26, 2 + (i - 1) * 8, 111) end
  for i = 1, bombs do spr(27, 150 - (i - 1) * 8, 111) end
end

-- text with a one-pixel dark outline, readable over anything
function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw()
  local ox, oy = 0, 0
  if shake > 0 then ox, oy = rndi(-2, 2), rndi(-2, 2) end
  camera(ox, oy)
  draw_world()
  if mode == "title" then
    camera()
    spr(64, 64, 22 + sin(time() / 3) * 3, 4, 4)
    centred("COMET FLOE", 62, 12, 2)
    centred("the frost raiders are coming", 80, 6)
    centred("hi " .. hi, 90, 10)
    if flr(time() * 2) % 2 == 0 then centred("press Z to launch", 104, 7) end
    centred("arrows move   Z fire   X bomb", 113, 5)
    return
  end
  draw_foes()
  draw_bullets()
  if mode ~= "over" then draw_ship() end
  draw_parts()
  camera()
  if bomb_flash > 0 then swap(0, bomb_flash % 4 < 2 and 7 or 12)
  elseif flash > 0 then swap(0, 2)
  else swap() end
  draw_hud()
  if banner > 0 then centred("STAGE " .. stage, 50, 10, 2) end
  if warn > 0 and flr(warn / 15) % 2 == 0 then
    rectf(0, 52, 160, 14, 8)
    centred("WARNING", 53, 7, 2)
  end
  if mode == "over" then
    rectf(24, 40, 112, 44, 0) rect(24, 40, 112, 44, 8)
    centred("GAME OVER", 45, 8, 2)
    centred(new_hi and "new high score!" or ("score " .. score), 62, new_hi and 11 or 7)
    if over_t > LOCK and flr(time() * 2) % 2 == 0 then centred("press Z", 73, 6) end
  end
end
@@ gfx
00000000000770000007700000077000000aa
00000000000cc000000cc000000cc000000a7
00000000007cc700007cc600006cc700000a7
00000000006cc600006cc600006cc600000aa
00000000076cc670076cc600006cc6700009a
000000007666666d766666d00d66666700099
0000000076d66d676d66d660066d66d6
0000000005000050050005000050005
800000080000000000033000000330000555555005555550099999900cccccc0088888800000000000070000008
8802208800022000003bb300003bb30055666655556666559aaaaaa9c777777c8eeeeee800000000000c00000888
088228808882288003b77b3003b77b3056622665566886659a777aa9c7cc77cc8e77eee800000000007c700088e88
00877800888778083bb11bb33bb11bb356288265568778659a7aa7a9c77cc77c8e7e7ee800000000076c67000888
002882000028820003bbbb3003bbbb3056622665566886659a777aa9ccc77c7c8e77eee800000000766666d0008
0208802000200200003003000300003055666655556666559a7aaaa9c7cc77cc8e7e7ee800000000050005
000000000000000000b00b000b0000b005555550055555509aaaaaa9c777777c8e77eee8
000000000000000000000000000000000005500000055000099999900cccccc00888888
00000000111200000000d1111111111100000000111200000000d1111111111100000000111200000000d1111111111100000000111200000000d11111111111
000000001120000000000d111111111100000000111200000000d1111111111100000000111200000000d11111111111000000001111d000000d111111111111
0000000012000000000000d11111111100000000111200000000d1111111111100000000111200000000d111111111110000000011111d0000d1111111111111
00000000200000000000000d2222222200000000222200000000d1112111111100000000111200000000d2221111111200000000111111d00d11111111111111
000000000000000000000000000000000000000d0000dddd0000d1110d111111d000000011120000dddd000011111120dddddddd1111111dd111111111111111
00000000000000000000000000000000000000d10000d1110000d11100d111111d00000011120000111200001111120011111111111111111111111111111111
0000000000000000000000000000000000000d110000d1110000d111000d111111d0000011120000111200001111200011111111111111111111111111111111
000000000000000000000000000000000000d1110000d1110000d1110000d111111d000011120000111200001112000011111111111111111111111111111111
0000000011111111111111111111111111111111
00000000111111111ddd11111112211111111111
0000000011115111111111111121121111d11111
00000000111511111111111112111121111111110001
00000000115111111111ddd111211211111111110010100001
0000000011151111111111111112211111111d110001
000000001111551111111111111111111111111100000000000001
0000000011111111111111111111111111111111
0000000000dddddddddddd
00000000dd222222222222dd
000000dd2222222222222222dd
00000d222266666666666622222
0000d22266677777777776662222
000d2226677cccccccccc77662222
00d22266cc777cc11cc777cc662222
00d22267c77777c11c77777c762222
0d222267cc7117cccc7117cc7622222
0d222267ccc11cccccc11ccc7622222
d22222667cccccc88cccccc76622222d
d222222667ccc888888ccc766222222d
d2222222667788888888776622222222
dd2222222666788ee88766622222222d
0dd22222222667788776622222222dd
00dd222222222666666222222222dd
000dd2222222222222222222222dd
0d000dd22dd22222222dd22dd000d
dd0000d22d0d222222d0d22d0000dd
d2d000d22d00d2222d00d22d000d2d
d22d00d22d00d2222d00d22d00d22d
d222d0d88d00d2882d00d88d0d222d
0d222d0880000d88d0000880d222d
00d22d090000009900000090d22d
000d2d00000000000000000d2d
0000dd00000000000000000dd
@@ flags
@@ map
00000000000022272f2d28242800000000362632
280000000000002223272d2e2d2800000000262f
2d280000360000000022272f2f2d280000352223
2f290000000000003600262f2f2f2d282428
2f290000003600000000262f2f3334292629
232100000000000000002223232323212221
0035
000000000000000000003600360036
00000000000000000000000000000036
3500000000000000000000000000003500000036
0000000000360000000000003500000035
0036
00000000000000000000000000000000000036
000000000000000036
2c2c2c280000000000360000000035
332f2f290035003500242c2c2c28
322f2f2d2c280000002227332f29
272f2f2f2b2100360000262f2b21
2223272f2d2c28000000262f2900003535
36002633332f2900360022272d2c2c2c2c28
000026332f2b210000242c2e2f2b23232321
000026312b2100000022272f2f2936000000242c
0000262f293600003600262f2f2900000000262f
0000262f2900000000002634312900000000262f
000022232100000000002633322900000000262f
2800000000000000000022272f29000000242e34
2d2c28000000000000360022232100242c2e2f31
2f2b210000000036000000003500242e2f2f322f
2f2d280036000000000000000000262f2f2f322f
322b21000000000036000000242822272f2f2f2f
23210000000000000000242c2e29002223232323
00000024280000000000262f2f2d28000036
000000262900000000242e2f332f2936000035
3600242e2900000000262f322f2f29000035
0000262f2d2c2c2c2c2e2f2f2f2f2936
000026333134322f2b272f34312f292428
000022272f2f2f2f2d2e2f2f2f2f292221
0000002227342b272f312f2f2f2f29
0000350022272d2e342f2f2f2f2b21
0000000000262f32342f2f2f2b210000000036
0000000000262f2f2f2b232729
000036000022232323210022210000000036
00000000000000003500000000000035
0000350000000035
000000000036
00350000000000000000242c2c28
280000000000350000242e332f2d2c2c2c2c28
293500000000000000262f2f2f2f332f2f2f29
29350000000000000026312f2f2f342f2f2b21
210000000000003600262f2f342f2b232321
0000242c2c2c2836242e2f33312f29
00242e312f2f2900262f2f2f342f29
0022272f2f2f29242e2f2f2f313129000036
36002223232321222323232323232135
0000000000000000000000000000242c2c2c28
0000000000000035350000000000262f2f2f29
000000350000000000000000000022272f2b21
000000003600000000000000003600222321
280000000000000000360036000000000035
2d28
3229
2321000000000000000036000000360000000024
00000000360000242c280000000000000000242e
000000003600242e2f2900000000000000002631
@@ sfx
0 1 0 0 30233 2c223 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
1 3 0 0 24050 28050 2b050 30060 34065 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
2 2 0 0 20663 1c653 18635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
3 4 0 0 10673 0c673 0a665 08655 06645 04635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
4 5 0 0 14673 10673 0c665 08655 06645 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
5 3 0 0 18151 24151 30161 3c155 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
6 2 0 0 28433 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
7 6 0 0 24151 2a151 24151 2a151 24151 2a141 24131 2a125 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
@@ inst
{"id":0,"name":"lead","wave":0,"attack":0,"decay":5,"sustain":8,"release":4,"volume":9,"vibrato":2,"vibratoSpeed":10,"sweep":0}
{"id":1,"name":"bass","wave":3,"attack":0,"decay":4,"sustain":10,"release":2,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":2,"name":"arp","wave":1,"attack":0,"decay":3,"sustain":3,"release":2,"volume":6,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":3,"name":"kick","wave":5,"attack":0,"decay":3,"sustain":0,"release":2,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":-8}
{"id":4,"name":"hat","wave":6,"attack":0,"decay":1,"sustain":0,"release":1,"volume":5,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":5,"name":"snare","wave":6,"attack":0,"decay":3,"sustain":0,"release":3,"volume":9,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":6,"name":"inst 6","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":7,"name":"inst 7","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":8,"name":"inst 8","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":9,"name":"inst 9","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":10,"name":"inst 10","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":11,"name":"inst 11","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":12,"name":"inst 12","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":13,"name":"inst 13","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":14,"name":"inst 14","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":15,"name":"inst 15","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
@@ pattern 0
... .. . ... | E-2 01 D ... | E-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | E-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-2 01 D ... | C-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-2 01 D ... | D-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-3 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 1
E-5 00 B ... | E-2 01 D ... | E-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | E-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-2 01 D ... | E-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | E-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 B ... | E-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 B ... | C-2 01 D ... | C-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | C-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | C-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | C-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B V24 | D-2 01 D ... | D-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | D-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 05 A ...
B-5 00 B ... | D-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 2
A-5 00 B ... | A-2 01 D ... | A-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | A-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | A-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | A-2 01 D ... | A-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | A-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 B ... | A-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | A-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 B ... | F-2 01 D ... | F-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | F-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B V24 | G-2 01 D ... | G-4 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 B ... | G-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 05 A ...
E-5 00 B ... | G-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 3
B-5 00 B ... | E-2 01 D ... | E-5 02 7 A37 | C-3 03 D ...
C-6 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | E-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | C-2 01 D ... | C-5 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 B ... | C-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | C-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-6 00 B V36 | D-2 01 D ... | D-5 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-3 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 05 A ...
=== 00 . ... | D-3 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 05 A ...
@@ pattern 4
E-5 00 B ... | E-2 01 D ... | E-4 02 7 A36 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
F-5 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D#5 00 B ... | E-2 01 D ... | E-4 02 7 A36 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
E-5 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-4 00 B ... | G-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 B ... | E-2 01 D ... | E-4 02 7 A36 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
B-4 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A#4 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-4 00 B V36 | D#2 01 D ... | D#4 02 7 A36 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D#2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | B-1 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 5
G-5 00 B ... | E-2 01 D ... | G-4 02 7 A35 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F#5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | G-2 01 D ... | G-4 02 7 A35 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | A-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | G-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | E-2 01 D ... | E-4 02 7 A37 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F#5 00 B ... | F-2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | E-2 01 D ... | ... .. . ... | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D#5 00 B V36 | B-1 01 D ... | B-3 02 7 A47 | C-3 03 D ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | B-1 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D#2 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | B-1 01 D ... | ... .. . ... | C-5 05 A ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ song
{"id":0,"name":"launch","bpm":144,"order":[0,1,2,1,3],"loop":1}
{"id":1,"name":"guardian","bpm":156,"order":[4,5],"loop":0}
`,"./floe.floe":`FLOE8 1
@@ meta
{"title":"Floe Slide","author":"Penguin Suite","description":"Puzzle: slide the penguin across the ice, collect every fish, reach the igloo.","controls":"arrows slide   X undo   A restart","order":2}
@@ code
-- floe slide: an ice-sliding puzzle
-- slide the penguin: it only stops at rocks,
-- on snow, or at the edge of a block.
-- take every fish, then reach the igloo.
-- arrows: slide   X: undo   A: restart
-- Z: start / next level
--
-- levels live in the map (open the map tab):
-- level i is the 20x14 cells at
-- ((i % 6) * 20, flr(i / 6) * 14).
-- tile flags (sprites tab) say what each tile
-- does: 0 solid, 1 stop, 2 water, 3 fish,
-- 4 exit, 5 crack, 6 block, 7 start.

ICE, SNOW, ROCK, WATER, FISH, EXIT, SPAWN, CRACK, BLOCK = 1, 2, 3, 4, 5, 6, 7, 8, 9
W, H, TOP = 20, 14, 8          -- level size in cells; the hud row on top
SPEED = 2                      -- pixels per frame while sliding
DIRS = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}}
PAR = {6, 8, 9, 9, 13, 11, 13, 11, 15, 11, 15, 19}
NAMES = {"first slide", "two fish", "round trip", "soft snow", "drifts", "thin ice",
  "open water", "cracks", "brittle", "ice block", "bridges", "floe king"}
LEVELS = #PAR

function init()
  mode = "title"
  sel = 1
  t0 = 0
  flakes = {}
  for i = 1, 40 do flakes[i] = {x = rnd(160), y = rnd(120), s = 0.2 + rnd(0.5)} end
  parts = {}
  shake = 0
  music(0)
end

-- ---------- level state ----------

function load_level(n)
  lvl = n
  g = {}
  fish = 0
  local cx, cy = ((n - 1) % 6) * W, flr((n - 1) / 6) * H
  for y = 0, H - 1 do
    g[y] = {}
    for x = 0, W - 1 do
      local t = mget(cx + x, cy + y)
      if t == SPAWN then px, py, t = x, y, ICE end
      if t == FISH then fish = fish + 1 end
      g[y][x] = t
    end
  end
  facing, moves, hist = 4, 0, {}
  mover, block, dead, won = nil, nil, false, false
  wx, wy = px * 8, py * 8
  banner = 90                  -- frames the level name shows
  mode = "play"
end

function snapshot()
  local copy = {}
  for y = 0, H - 1 do
    copy[y] = {}
    for x = 0, W - 1 do copy[y][x] = g[y][x] end
  end
  return {g = copy, px = px, py = py, fish = fish, facing = facing}
end

function undo()
  if #hist == 0 then return end
  local s = table.remove(hist)
  g, px, py, fish, facing = s.g, s.px, s.py, s.fish, s.facing
  wx, wy, dead, mover, block = px * 8, py * 8, false, nil, nil
  moves = moves + 1
  sfx(8)
end

function at(x, y)
  if x < 0 or y < 0 or x >= W or y >= H then return ROCK end
  return g[y][x]
end

-- ---------- the rules (same as tools/carts/floe-rules.mjs) ----------

function stops(t)                -- can the penguin NOT enter this cell?
  return t == ROCK or t == BLOCK or (t == EXIT and fish > 0)
end

function try_move(d)
  local dx, dy = DIRS[d][1], DIRS[d][2]
  facing = d
  local first = at(px + dx, py + dy)
  if first == BLOCK then
    local nt = at(px + dx * 2, py + dy * 2)
    if nt == ICE or nt == WATER then
      hist[#hist + 1] = snapshot()
      moves = moves + 1
      g[py + dy][px + dx] = ICE
      block = {x = px + dx, y = py + dy, dx = dx, dy = dy, ox = 0}
      sfx(5)
    else
      sfx(1) shake = 3
    end
    return
  end
  if stops(first) then sfx(1) shake = 2 return end
  hist[#hist + 1] = snapshot()
  moves = moves + 1
  mover = {dx = dx, dy = dy, ox = 0}
  sfx(0)
end

-- called each time the penguin arrives in a new cell while sliding
function arrive(dx, dy)
  local lx, ly = px, py
  px, py = px + dx, py + dy
  if g[ly][lx] == CRACK then g[ly][lx] = WATER sfx(7) burst(lx * 8 + 4, ly * 8 + TOP + 4, 12, 5) end
  local t = g[py][px]
  if t == FISH then
    g[py][px] = ICE
    fish = fish - 1
    sfx(2)
    burst(px * 8 + 4, py * 8 + TOP + 4, 9, 8)
    if fish == 0 then burst_exit() end
  elseif t == WATER then
    dead = true
    mover = nil
    sfx(3)
    shake = 6
    burst(px * 8 + 4, py * 8 + TOP + 4, 12, 14)
    return
  elseif t == EXIT then
    won = true
    mover = nil
    sfx(4)
    finish_level()
    return
  end
  local nt = at(px + dx, py + dy)
  if t == SNOW or stops(nt) then mover = nil end
end

function block_arrive()
  local b = block
  b.x, b.y = b.x + b.dx, b.y + b.dy
  local nt = at(b.x + b.dx, b.y + b.dy)
  if g[b.y][b.x] == WATER then
    g[b.y][b.x] = ICE           -- sinks and fills the hole
    sfx(3)
    burst(b.x * 8 + 4, b.y * 8 + TOP + 4, 12, 10)
    block = nil
  elseif not (nt == ICE or nt == WATER) then
    g[b.y][b.x] = BLOCK
    sfx(1) shake = 2
    block = nil
  end
end

function finish_level()
  local stars = 1
  if moves <= PAR[lvl] then stars = 3 elseif moves <= PAR[lvl] + 4 then stars = 2 end
  result = stars
  if stars > recall(lvl) then store(lvl, stars) end
  if lvl + 1 > recall(0) then store(0, lvl + 1) end
  for i = 1, 30 do
    local a = rnd()
    parts[#parts + 1] = {x = px * 8 + 4, y = py * 8 + TOP, dx = cos(a) * rnd(2), dy = sin(a) * rnd(2) - 1, life = 40 + rnd(30), c = rnd({7, 10, 12, 14})}
  end
  wait = 0
end

-- ---------- effects ----------

function burst(x, y, c, n)
  for i = 1, n do
    local a = rnd()
    parts[#parts + 1] = {x = x, y = y, dx = cos(a) * rnd(1.5), dy = sin(a) * rnd(1.5) - 0.5, life = 15 + rnd(20), c = c}
  end
end

function burst_exit()
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      if g[y][x] == EXIT then burst(x * 8 + 4, y * 8 + TOP + 4, 10, 16) end
    end
  end
end

function update_effects()
  for i = #parts, 1, -1 do
    local p = parts[i]
    p.x, p.y, p.dy, p.life = p.x + p.dx, p.y + p.dy, p.dy + 0.05, p.life - 1
    if p.life <= 0 then table.remove(parts, i) end
  end
  for _, f in ipairs(flakes) do
    f.y = f.y + f.s
    f.x = f.x + sin(time() * 0.3 + f.s * 7) * 0.2
    if f.y > 120 then f.y, f.x = -2, rnd(160) end
  end
  if shake > 0 then shake = shake - 1 end
end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while held, which would race through several screens)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_effects()
  if mode == "title" then
    if pressed(4) or pressed(5) then mode = "select" sel = mid(1, recall(0) + 1, LEVELS) sfx(6) end
  elseif mode == "select" then update_select()
  elseif mode == "play" then update_play()
  elseif mode == "end" then
    if pressed(4) then mode = "select" sfx(6) end
  end
end

function update_select()
  local open = min(recall(0) + 1, LEVELS)
  if btnp(0) then sel = max(1, sel - 1) sfx(6) end
  if btnp(1) then sel = min(open, sel + 1) sfx(6) end
  if btnp(2) then sel = max(1, sel - 4) sfx(6) end
  if btnp(3) then sel = min(open, sel + 4) sfx(6) end
  if pressed(4) then load_level(sel) end
  if pressed(5) then mode = "title" end
end

function update_play()
  if banner > 0 then banner = banner - 1 end
  if won then
    wait = wait + 1
    if wait > 30 and pressed(4) then
      if lvl < LEVELS then load_level(lvl + 1) else mode = "end" sfx(4) end
    end
    if wait > 30 and pressed(6) then load_level(lvl) end
    return
  end
  if btnp(6) then load_level(lvl) sfx(8) return end
  if btnp(5) and not mover and not block then undo() return end
  if dead then return end
  if mover then
    mover.ox = mover.ox + SPEED
    if mover.ox >= 8 then
      mover.ox = 0
      arrive(mover.dx, mover.dy)
    end
  elseif block then
    block.ox = block.ox + SPEED * 1.5
    if block.ox >= 8 then block.ox = 0 block_arrive() end
  else
    for d = 1, 4 do
      if btnp(d - 1) then try_move(d) break end
    end
  end
  if mover then wx, wy = px * 8 + mover.dx * mover.ox, py * 8 + mover.dy * mover.ox
  else wx, wy = px * 8, py * 8 end
end

-- ---------- draw ----------

function draw_level()
  local wave = flr(time() * 2)
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      local t = g[y][x]
      local sx, sy = x * 8, y * 8 + TOP
      if t == WATER then spr((wave + x + y) % 2 == 0 and 4 or 10, sx, sy)
      elseif t == EXIT and fish > 0 then spr(11, sx, sy)
      elseif t == ICE then spr(((x * 7 + y * 13) % 5 == 0) and ICE or 12, sx, sy)
      elseif t == FISH then spr(12, sx, sy) spr(FISH, sx, sy + (((frame() / 8 + x) % 4 < 2) and 0 or -1))
      else spr(t, sx, sy) end
    end
  end
  if block then spr(BLOCK, block.x * 8 + block.dx * block.ox, block.y * 8 + block.dy * block.ox + TOP) end
end

function draw_penguin()
  local x, y = wx, wy + TOP
  if dead then
    spr(22, x, y)
    return
  end
  if won then spr(23, x, y - (flr(frame() / 6) % 2)) return end
  local step = mover and 1 or 0
  if facing == 1 then spr(18 + step, x, y, 1, 1, true)
  elseif facing == 2 then spr(18 + step, x, y)
  elseif facing == 3 then spr(20 + (flr(frame() / 8) % 2) * step, x, y)
  else spr(16 + (flr(frame() / 8) % 2) * step, x, y) end
end

function draw_hud()
  rectf(0, 0, 160, 8, 1)
  text(lvl .. " " .. NAMES[lvl], 2, 2, 7)
  local s = "moves " .. moves .. "/" .. PAR[lvl]
  text(s, 120 - textw(s) / 2, 2, moves <= PAR[lvl] and 6 or 9)
  spr(27, 142, 0)
  text(fish, 152, 2, fish == 0 and 11 or 10)
end

function draw_particles()
  for _, p in ipairs(parts) do pix(p.x, p.y, p.c) end
end

function draw_snow(c)
  for _, f in ipairs(flakes) do pix(f.x, f.y, c) end
end

function centred(s, y, c, scale)
  scale = scale or 1
  text(s, 80 - textw(s, scale) / 2, y, c, scale)
end

-- a stretched sprite with a one-pixel outline in colour c, so the navy penguin shows against the navy sky
function outlined_sspr(sx, sy, sw, sh, dx, dy, dw, dh, c)
  for k = 1, 15 do pal(k, c) end
  for _, o in ipairs({{-1, 0}, {1, 0}, {0, -1}, {0, 1}}) do sspr(sx, sy, sw, sh, dx + o[1], dy + o[2], dw, dh) end
  pal()
  sspr(sx, sy, sw, sh, dx, dy, dw, dh)
end

function draw_stars(n, x, y)
  for i = 1, 3 do text("\\137", x + (i - 1) * 7, y, i <= n and 10 or 5) end
end

function draw_title()
  cls(1)
  -- aurora-ish sky bands
  for i = 0, 5 do
    dither(i % 2 == 0 and 0x5a5a or 0xa5a5, -1)
    ovalf(80 + sin(time() / 8 + i / 6) * 30, 34 + i * 5, 70 - i * 8, 6, i < 3 and 3 or 13)
  end
  dither()
  -- ice floor
  rectf(0, 86, 160, 34, 6)
  for x = 0, 160, 16 do line(x, 86, x - 20, 120, 7) end
  draw_snow(7)
  outlined_sspr(0, 16, 16, 16, 56, 38 + sin(time() / 2) * 2, 48, 48, 13)
  centred("FLOE SLIDE", 12, 0, 2)
  centred("FLOE SLIDE", 11, 7, 2)
  if flr(time() * 2) % 2 == 0 then centred("press Z to start", 96, 1) end
  centred("a puzzle on thin ice", 104, 5)
  centred("arrows slide   X undo   A restart", 112, 5)
end

function draw_select()
  cls(1)
  draw_snow(5)
  centred("choose a level", 6, 7)
  local open = min(recall(0) + 1, LEVELS)
  for i = 1, LEVELS do
    local col, row = (i - 1) % 4, flr((i - 1) / 4)
    local x, y = 12 + col * 36, 18 + row * 30
    local locked = i > open
    rectf(x, y, 32, 24, i == sel and 12 or (locked and 0 or 2))
    if i == sel then rect(x - 1, y - 1, 34, 26, 7) end
    if locked then text(i, x + 16 - textw(i) / 2, y + 9, 1)
    else
      text(i, x + 16 - textw(i) / 2, y + 4, i == sel and 0 or 7)
      draw_stars(recall(i), x + 6, y + 14)
    end
  end
  local name = sel <= open and NAMES[sel] or "locked"
  centred(name .. "  par " .. PAR[sel], 110, 6)
end

function draw_play()
  cls(1)
  local sx, sy = 0, 0
  if shake > 0 then sx, sy = rndi(-1, 1), rndi(-1, 1) end
  camera(sx, sy)
  draw_level()
  draw_penguin()
  draw_particles()
  camera()
  draw_hud()
  if banner > 0 and not won then
    local y = 52
    rectf(0, y - 4, 160, 18, 0) line(0, y - 5, 159, y - 5, 12) line(0, y + 14, 159, y + 14, 12)
    centred("LEVEL " .. lvl, y, 10)
    centred(NAMES[lvl], y + 7, 7)
  end
  if dead then
    rectf(20, 50, 120, 22, 0) rect(20, 50, 120, 22, 12)
    centred("splash!", 54, 12)
    centred("X undo   A restart", 62, 6)
  end
  if won and wait > 10 then
    rectf(24, 40, 112, 42, 0) rect(24, 40, 112, 42, 10)
    centred("fish feast!", 45, 10)
    draw_stars(result, 70, 56)
    centred(moves .. " moves  par " .. PAR[lvl], 65, 6)
    if wait > 30 then centred(lvl < LEVELS and "Z next  A again" or "Z finish", 73, 7) end
  end
end

function draw_end()
  cls(1)
  draw_snow(7)
  draw_particles()
  outlined_sspr(0, 16, 16, 16, 64, 30 + sin(time()) * 3, 32, 32, 13)
  centred("you are the floe king!", 70, 10)
  local total = 0
  for i = 1, LEVELS do total = total + recall(i) end
  centred("stars " .. total .. " / " .. LEVELS * 3, 82, 7)
  centred("Z levels", 100, 6)
  if frame() % 20 == 0 then burst(rnd(160), rnd(60), rnd({7, 10, 12, 14}), 10) end
end

function draw()
  if mode == "title" then draw_title()
  elseif mode == "select" then draw_select()
  elseif mode == "play" then draw_play()
  else draw_end() end
end
@@ gfx
00000000666666667777777766555566111111116666666677777777666666666666666677777771111111117777777766666666
0000000066666666777677776576655611111111666666667766667766d66d66666156667cccccc1111111117766667766666666
0000000066c66666777777675775555511cc111166999969767777676d6666d6666516667c7cccc11111cc117677776766666666
000000006666666676777777575555511c11c111690f99996777777666666666666155667cc7ccc1111c11c16777777666666666
0000000066666666777777775555555111111111699999996770077666666666655166667cccccc11111111167cc777666666666
00000000666666c677776777555555111111111166999969677007766d6666d6666651667cccc7c11111111167cc777666666666
00000000666676666777777765511116111111cc666666666660066666d66d66666665167cccccc1cc111111666cc66666666666
00000000666666667777776766111166111111116666666677777777666666666666666611111111111111117777777766666666
0011110000111100001111000000000000111100001111000000000010000001
011771100117711001111710001111000115511001155110000c0000111111110000000000070000070707
0171171001711710011110900111171001511510015115100c0700c0017117100007000000070000007770000999909
01799710017997100111770001111090011111100111111000c7c000017997100077700007777700077777009099999
1177771111777711011777001111770011555511115555110c777c0001777710000700000007000000777000999999
117777111077770111177700111777001115511110155101c77777c0017777100000000000070000070707000999909
0177771001777710011777000117770001111110011111100c777c000177771
00900900000990000099000000999000009009000009900000ccc000009009
00000111111
000011111111
0001111111111
0001177117711
00117777777711
00117117117711
00117777777711
00117779977711
01117799997111
011177777777111
111177777777111
1101777777771011
1001777777771001
0001177777711
000011777711
000099900999
@@ flags
00 00 02 01 04 08 10 80 20 40 04 10
@@ map
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404030303030303030303030303030304040404040303030303030303030303030303030304040404030303030303030303030303030303030404
040404040303030303030303030303040404040404040404030303030303030303030303040404040404040303030303030303030303030303040404040404030101030101010201010301010304040404040301010301010101010101010101010304040404030104010101010101040105010106030404
040404040301010101010103010103040404040404040404030301010101030101060103040404040404040301010101010101030101010103040404040404030101010302020101010101010304040404040301010101010107010101010301010304040404030301010301010101010101010101030404
040404040301010103010101030103040404040404040404030301010301030101010103040404040404040303010101010101010101010103040404040404030101010101010101030101030304040404040301020101030101010101010103010304040404030101030101010301010101030101030404
040404040301010101010301070103040404040404040404030101010301010101010103040404040404040301010101010103010101030103040404040404030101070103020101010301010304040404040301010501010101020101030101020304040404030101010101030101010107010101030404
040404040301010305010101010103040404040404040404030101010105010301010103040404040404040301010103010101010501010103040404040404030502020101010101010101010304040404040301010101010101010101010101010304040404030101010101010101010101010101030404
040404040303060101010101030103040404040404040404030101030101050101010103040404040404040301010101010101010701010303040404040404030102010105010301010201010304040404040301060101010102020101010102010304040404030501010103010101010101010101030404
040404040301010101010101010103040404040404040404030101010101010701030103040404040404040301010101010501010301010103040404040404030101030101010102010102030304040404040301020201010301030301010205010304040404030101010101010101010103010103030404
040404040303030101010101010103040404040404040404030301010101010303010103040404040404040301010305010103010301030103040404040404030102010101010601010101010304040404040301010101020103010101010501010304040404030101030101010301010303010103030404
040404040303030303030303030303040404040404040404030101010101010101010103040404040404040301010101060301010101030103040404040404030103010101010101010101010304040404040303010101010101010103010101030304040404030101010101030101010101040101030404
040404040404040404040404040404040404040404040404030303030303030303030303040404040404040303030303030303030303030303040404040404030303030303030303030303030304040404040303030303030303030303030303030304040404030401010101030103010401010101030404
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404030303030303030303030303030303030404
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404030303030303030303030303030303030303040303030303030303030303030303030303030303
040303030303030303030303030303030303030404040303030303030303030303030303030304040403030303030303030303030303030303030304040403030303030303030303030303030303040404030103030101010101010105010101010103040301010801010101080101010101010101010103
040301010101030103020101040103010101030404040303010101010101010101050101030304040403010101030101010103010101010801010304040403010301010101010101010101010303040404030101010101010105010101010101010403040301020101030101010101010101010101030103
040301010101010104010102010101010101030404040301010101010101010103010107010304040403020201010301010101010308010101080304040403010303060101010101010103010103040404030101010101010106030101030303010103040308010101010109010301010101010101010103
040301010101010201010101010101010101030404040303080101010101010101010801010304040403020101010108010801010101010108010304040403010101050101090101010101010103040404030301010101010101010101030101010103040301010801010101010101010101010101010103
040301010101020104040101010201030101030404040301010108030301030101010103030304040403010102010301010101010101010101010304040403010101010101010101010101010103040404030101010101010101010301030109010903040301010101010101010101080101090108010803
040301010306010101010101010101010101030404040301030101010301030101010803080304040403010101010107010101080101010101010304040403030101010701010901010101010103040404030101030301010103010105010101010103040304010101010301010104010101010101010803
040301040101010101010103010103010103030404040301010101010101010101030101010304040403010801010101010102020108080301010304040403010103010101010101010103010103040404030301010101010101010101010101010103040301010101010101010105010101010103010103
040302010101010101030101010102010201030404040301010108010101010301010301010304040403010101010101010301010101020101010304040403010101010101010301010101010103040404030101030101010101010303010101010103040301010101010401010104010103080101010103
040301010101010103010501010301010101030404040301010103010301050108080801030304040403050301010501020301010101010101010304040403010301010301010101030101010103040404030301010101010104040703030104010103040301010601070101010101010101010101010503
040301010501010201010101010101020501030404040303010101010101010801010806010304040403030101030101010101010101010301050304040403010101010103010101010101010103040404030101030101010101010101010301010103040301010102080101010103010101050101080303
040302030103030101010301030101070301030404040308010108010101010103030101010304040403010101010603010308010101010101010304040403010101010101010501010101010103040404030101040403010103010101010101010103040301010101010801010101030301010101030103
040303030303030303030303030303030303030404040303030303030303030303030303030304040403030303030303030303030303030303030304040403030303030303030303030303030303040404030303030303030303030303030303030303040301010101010301010101030301010108010103
040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040404040303030303030303030303030303030303030303
@@ sfx
0 2 0 0 30625 2c625 28615 24615 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
1 3 0 0 0c363 08343 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
2 3 0 0 30760 34760 37760 3c755 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
3 4 0 0 20673 1c663 18655 14645 10635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
4 6 0 0 24760 28760 2b760 30777 2b750 30770 34777 34745 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
5 3 0 0 10463 0c655 0a635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
6 2 0 0 30345 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
7 2 0 0 38653 34635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
8 2 0 0 28341 24341 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
@@ inst
{"id":0,"name":"bell","wave":7,"attack":0,"decay":7,"sustain":2,"release":7,"volume":10,"vibrato":1,"vibratoSpeed":6,"sweep":0}
{"id":1,"name":"bass","wave":3,"attack":0,"decay":5,"sustain":9,"release":4,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":2,"name":"pad","wave":5,"attack":6,"decay":6,"sustain":8,"release":9,"volume":7,"vibrato":2,"vibratoSpeed":4,"sweep":0}
{"id":3,"name":"hat","wave":6,"attack":0,"decay":2,"sustain":0,"release":1,"volume":5,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":4,"name":"glock","wave":5,"attack":0,"decay":5,"sustain":0,"release":5,"volume":9,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":5,"name":"inst 5","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":6,"name":"inst 6","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":7,"name":"inst 7","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":8,"name":"inst 8","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":9,"name":"inst 9","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":10,"name":"inst 10","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":11,"name":"inst 11","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":12,"name":"inst 12","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":13,"name":"inst 13","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":14,"name":"inst 14","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":15,"name":"inst 15","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
@@ pattern 0
... .. . ... | A-2 01 E ... | A-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 E ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 E ... | F-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 E ... | G-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 1
E-5 00 C ... | A-2 01 E ... | C-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 C ... | A-2 01 E ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-4 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 C ... | F-2 01 E ... | A-3 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 C ... | G-2 01 E ... | B-3 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 2
E-5 00 C ... | C-3 01 E ... | E-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 C ... | C-3 01 E ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 C ... | G-2 01 E ... | D-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 C V24 | E-2 01 E ... | B-3 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 3
A-5 04 C ... | F-2 01 E ... | A-3 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 04 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 04 C ... | F-2 01 E ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 04 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 04 C ... | G-2 01 E ... | B-3 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-4 04 C ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 04 C ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 04 C A47 | A-2 01 E ... | C-4 02 9 ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
=== 04 . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 03 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ song
{"id":0,"name":"drift","bpm":92,"order":[0,1,2,1,3],"loop":1}
`,"./pip.floe":`FLOE8 1
@@ meta
{"title":"Pip's Peak","author":"Penguin Suite","description":"Platformer: run, jump and slide a little penguin up the mountain.","controls":"arrows run   Z jump   X dash","order":3}
@@ code
-- pip's peak: a platformer
-- arrows: run   Z: jump (hold = higher)
-- X: run faster   down on a ledge: drop
-- stomp crabs, collect fish, mind the ice.
--
-- levels are the map (map tab): level n is
-- the 128 x 16 cells from row (n - 1) * 16.
-- tile flags (sprites tab): 0 solid, 1 ice,
-- 2 ledge (solid from above), 3 spikes,
-- 4 spring, 5 crumbles. fish (tile 9), crabs
-- (10), flags (11), the igloo (12) and the
-- start (13) become objects when a level loads.

LEVELS, LW, LH = 3, 128, 16
GRAV, GRAV_HOLD, MAXFALL = 0.3, 0.16, 4
JUMP, SPRING = -3.3, -5.6
ACC, RUN, DASH = 0.16, 1.5, 2.3
FRICTION, ICE_ACC, ICE_FRICTION = 0.22, 0.04, 0.015
COYOTE, BUFFER = 6, 6
LOCK = 60                -- frames the end screens ignore A (so a held jump does not skip them)
NAMES = {"snowy start", "ice caves", "the summit"}

function init()
  hi = recall(0)
  mode = "title"
  flakes = {}
  for i = 1, 30 do flakes[i] = {x = rnd(160), y = rnd(120), s = 0.2 + rnd(0.4)} end
  parts = {}
  music(0)
end

function new_game()
  lives, fish_total, score = 3, 0, 0
  load_level(1)
end

-- ---------- level ----------

function load_level(n)
  lvl, oy = n, (n - 1) * LH
  tiles = {}
  fishes, crabs, flags, crumble = {}, {}, {}, {}
  for y = 0, LH - 1 do
    tiles[y] = {}
    for x = 0, LW - 1 do
      local t = mget(x, oy + y)
      if t == 9 then fishes[#fishes + 1] = {x = x * 8, y = y * 8} t = 0
      elseif t == 10 then crabs[#crabs + 1] = {x = x * 8, y = y * 8, dx = -0.4, alive = true} t = 0
      elseif t == 11 then flags[#flags + 1] = {x = x * 8, y = y * 8, up = false} t = 0
      elseif t == 12 then goal = {x = x * 8, y = y * 8} t = 0
      elseif t == 13 then sx, sy = x * 8, y * 8 t = 0 end
      tiles[y][x] = t
    end
  end
  respawn()
  timer, banner = 0, 100
  mode = "play"
end

function respawn()
  p = {x = sx, y = sy, dx = 0, dy = 0, face = 1, ground = false, coyote = 0, buffer = 0, dead = 0, win = 0}
  camx = mid(0, p.x - 76, LW * 8 - 160)
end

function tile(x, y)
  x, y = flr(x / 8), flr(y / 8)
  if x < 0 or x >= LW then return 4 end   -- walls at the level ends
  if y < 0 or y >= LH then return 0 end
  return tiles[y][x]
end

function solid_at(x, y, falling, top)
  local t = tile(x, y)
  if fget(t, 0) then return true end
  if fget(t, 2) and falling and top % 8 <= MAXFALL then return true end   -- ledges hold only from above (feet within one fall step of the top)
  return false
end

-- ---------- player ----------

function update_player()
  if p.dead > 0 then
    p.dead = p.dead - 1
    p.dy = p.dy + GRAV
    p.y = p.y + p.dy
    if p.dead == 0 then
      lives = lives - 1
      if lives < 0 then game_end("over") else respawn() end
    end
    return
  end
  if p.win > 0 then
    p.win = p.win - 1
    if p.win == 0 then
      if lvl < LEVELS then load_level(lvl + 1) else game_end("done") end
    end
    return
  end
  local under = tile(p.x + 4, p.y + 9)
  local ice = p.ground and fget(under, 1)
  local acc, fric = ice and ICE_ACC or ACC, ice and ICE_FRICTION or FRICTION
  local top = btn(5) and DASH or RUN
  if btn(0) then p.dx = max(p.dx - acc, -top) p.face = -1
  elseif btn(1) then p.dx = min(p.dx + acc, top) p.face = 1
  elseif p.dx > 0 then p.dx = max(0, p.dx - fric)
  elseif p.dx < 0 then p.dx = min(0, p.dx + fric) end
  -- jump with a little forgiveness: coyote time after leaving a ledge, a buffer before landing
  p.coyote = p.ground and COYOTE or max(0, p.coyote - 1)
  p.buffer = btnp(4) and BUFFER or max(0, p.buffer - 1)
  if p.buffer > 0 and p.coyote > 0 then
    p.dy, p.buffer, p.coyote = JUMP, 0, 0
    sfx(0)
    dust(p.x + 4, p.y + 8)
  end
  p.dy = min(p.dy + ((btn(4) and p.dy < 0) and GRAV_HOLD or GRAV), MAXFALL)
  -- move x, then y, against the tiles
  p.x = p.x + p.dx
  if solid_at(p.x + 1, p.y + 1, false) or solid_at(p.x + 1, p.y + 7, false) then p.x = flr(p.x / 8) * 8 + 7 p.dx = 0
  elseif solid_at(p.x + 6, p.y + 1, false) or solid_at(p.x + 6, p.y + 7, false) then p.x = flr((p.x + 6) / 8) * 8 - 7 p.dx = 0 end
  local was = p.ground
  p.y = p.y + p.dy
  p.ground = false
  if p.dy >= 0 then
    local drop = btn(3) and fget(tile(p.x + 4, p.y + 8), 2)
    if not drop and (solid_at(p.x + 1, p.y + 8, true, p.y + 8) or solid_at(p.x + 6, p.y + 8, true, p.y + 8)) then
      p.y = flr((p.y + 8) / 8) * 8 - 8
      if p.dy > 2 then dust(p.x + 4, p.y + 8) sfx(5) end
      p.dy, p.ground = 0, true
    end
  elseif solid_at(p.x + 1, p.y, false) or solid_at(p.x + 6, p.y, false) then
    p.y = flr(p.y / 8) * 8 + 8
    p.dy = 0
    bump_head()
  end
  -- what is under and around the feet
  local feet = tile(p.x + 4, p.y + 8)
  if p.ground and fget(feet, 4) then p.dy, p.ground = SPRING, false sfx(4) end
  if p.ground then
    for _, cx in ipairs({p.x + 1, p.x + 6}) do
      if fget(tile(cx, p.y + 8), 5) then
        local key = flr(cx / 8) .. "," .. flr((p.y + 8) / 8)
        crumble[key] = (crumble[key] or 0) + 1
      end
    end
  end
  if fget(tile(p.x + 4, p.y + 5), 3) then die() end
  if p.y > LH * 8 + 8 then die() end
end

function game_end(how)
  mode, end_t = how, 0
  new_hi = score > hi
  if new_hi then hi = score store(0, hi) end
  music(-1)
  if how == "done" then sfx(7) end
end

function bump_head()
  sfx(5)
end

function die()
  if p.dead > 0 then return end
  p.dead, p.dy = 60, -3
  sfx(3)
  for i = 1, 16 do spark(p.x + 4, p.y + 4, rnd({7, 6, 1})) end
end

-- ---------- world ----------

function update_world()
  for key, n in pairs(crumble) do
    if n > 18 then
      local x, y = key:match("(%d+),(%d+)")
      x, y = tonumber(x), tonumber(y)
      tiles[y][x] = 0
      crumble[key] = nil
      for i = 1, 6 do spark(x * 8 + 4, y * 8 + 4, 4) end
      sfx(5)
    end
  end
  for i = #fishes, 1, -1 do
    local f = fishes[i]
    if abs(f.x - p.x) < 7 and abs(f.y - p.y) < 8 and p.dead == 0 then
      table.remove(fishes, i)
      fish_total, score = fish_total + 1, score + 50
      sfx(1)
      for j = 1, 5 do spark(f.x + 4, f.y + 4, 10) end
      if fish_total % 50 == 0 then lives = lives + 1 sfx(6) end
    end
  end
  for _, c in ipairs(crabs) do
    if c.alive then
      c.x = c.x + c.dx
      local ahead = c.dx < 0 and c.x or c.x + 7
      if solid_at(ahead, c.y + 4, false) or not solid_at(ahead, c.y + 9, true, c.y + 9) then c.dx = -c.dx end
      if p.dead == 0 and abs(c.x - p.x) < 6 and abs(c.y - p.y) < 7 then
        if p.dy > 0 and p.y < c.y - 2 then
          c.alive, p.dy = false, JUMP * 0.8
          score = score + 100
          sfx(2)
          for j = 1, 8 do spark(c.x + 4, c.y + 4, 8) end
        else die() end
      end
    end
  end
  for _, f in ipairs(flags) do
    if not f.up and abs(f.x - p.x) < 8 and abs(f.y - p.y) < 10 then f.up, sx, sy = true, f.x, f.y sfx(6) end
  end
  if goal and p.win == 0 and p.dead == 0 and abs(goal.x - p.x) < 6 and abs(goal.y - p.y) < 8 then
    p.win = 120
    score = score + 1000 + max(0, 300 - flr(timer / 60)) * 5
    sfx(7)
    music(-1)
    for j = 1, 30 do spark(goal.x + 4, goal.y, rnd({10, 12, 14, 7})) end
  end
end

-- ---------- effects ----------

function spark(x, y, c)
  local a, v = rnd(), rnd(1.5)
  parts[#parts + 1] = {x = x, y = y, dx = cos(a) * v, dy = sin(a) * v - 1, life = 20 + rnd(15), c = c}
end

function dust(x, y)
  for i = 1, 4 do parts[#parts + 1] = {x = x + rnd(6) - 3, y = y, dx = rnd(1) - 0.5, dy = -rnd(0.5), life = 12, c = 6} end
end

function update_parts()
  for i = #parts, 1, -1 do
    local q = parts[i]
    q.x, q.y, q.dy, q.life = q.x + q.dx, q.y + q.dy, q.dy + 0.08, q.life - 1
    if q.life <= 0 then table.remove(parts, i) end
  end
  for _, f in ipairs(flakes) do
    f.y, f.x = f.y + f.s, f.x + sin(time() / 3 + f.s * 9) * 0.2
    if f.y > 120 then f.y, f.x = -2, rnd(160) end
  end
end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while a button is held)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_parts()
  if mode == "title" then if pressed(4) then new_game() sfx(6) end return end
  if mode == "over" or mode == "done" then
    end_t = end_t + 1
    if end_t > LOCK and pressed(4) then mode = "title" music(0) end
    return
  end
  timer = timer + 1
  if banner > 0 then banner = banner - 1 end
  update_player()
  update_world()
  if mode == "play" then camx = lerp(camx, mid(0, p.x - 76 + p.face * 10, LW * 8 - 160), 0.12) end
end

-- ---------- draw ----------

function draw_sky()
  cls(1)   -- navy, never black: pip himself is black
  local par = camx * 0.2
  if lvl ~= 2 then
    for i = 0, 6 do
      local mx = i * 48 - par % 48
      local peak = 40 + (i * 13) % 20
      local cap = 9 * 48 / (96 - peak)          -- the snow cap's half width 9 rows down the slope
      trif(mx - 30, 96, mx + 18, peak, mx + 66, 96, 2)
      trif(mx + 18 - cap, peak + 9, mx + 18, peak, mx + 18 + cap, peak + 9, 13)
    end
    rectf(0, 96, 160, 24, 2)
    for _, f in ipairs(flakes) do pix(f.x, f.y, 6) end
  else
    for i = 0, 10 do
      local x = i * 24 - (camx * 0.4) % 24
      line(x, 0, x + 6, 120, 0)
    end
  end
end

function draw_tiles()
  local c0 = flr(camx / 8)
  for y = 0, LH - 1 do
    for x = c0, c0 + 20 do
      local t = x < LW and tiles[y][x] or 0
      if t ~= 0 then
        local shakeoff = 0
        if fget(t, 5) and (crumble[x .. "," .. y] or 0) > 0 then shakeoff = rndi(-1, 1) end
        spr(t, x * 8 + shakeoff, y * 8)
      end
    end
  end
end

function draw_actors()
  for _, f in ipairs(fishes) do spr(9, f.x, f.y + sin(time() + f.x / 40) * 1.5) end
  for _, f in ipairs(flags) do spr(f.up and 27 or 26, f.x, f.y) end
  if goal then spr(28, goal.x, goal.y) end
  for _, c in ipairs(crabs) do if c.alive then spr(24 + flr(timer / 10) % 2, c.x, c.y, 1, 1, c.dx > 0) end end
  local n = 16
  if p.dead > 0 then n = 22
  elseif p.win > 0 then n = 23
  elseif not p.ground then n = p.dy < 0 and 19 or 20
  elseif abs(p.dx) > 0.2 then
    n = (abs(p.dx) > RUN + 0.1 and fget(tile(p.x + 4, p.y + 9), 1)) and 21 or 17 + flr(timer / 6) % 2
  end
  pip_colours() spr(n, p.x, p.y, 1, 1, p.face < 0) palt()
  for _, q in ipairs(parts) do pix(q.x, q.y, q.c) end
end

-- pip's sprites (16-23) use colour 0 for his black feathers and peach (15) as the see-through background
function pip_colours() palt(0, false) palt(15, true) end

function hud()
  rectf(0, 0, 160, 8, 0)
  text(lvl .. " " .. NAMES[lvl], 2, 2, 7)
  spr(9, 86, 0) text(fish_total, 95, 2, 10)
  text("\\136" .. max(0, lives), 112, 2, 8)
  text(string.format("%06d", score), 134, 2, 6)
end

function centred(s, y, c, scale) scale = scale or 1 text(s, 80 - textw(s, scale) / 2, y, c, scale) end

-- centred text with a one-pixel dark outline, readable over the mountains
function outlined_c(s, y, c, scale)
  scale = scale or 1
  local x = 80 - textw(s, scale) / 2
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 1, scale) end end
  text(s, x, y, c, scale)
end

function draw()
  if mode == "title" then
    lvl, camx = 1, time() * 20
    draw_sky()
    rectf(0, 100, 160, 20, 7)
    outlined_c("PIP'S PEAK", 22, 7, 2)
    pip_colours() sspr(0, 8, 8, 8, 64, 44 + sin(time()) * 2, 32, 32) palt()   -- tile 16 (pip) at 4x
    if flr(time() * 2) % 2 == 0 then outlined_c("press Z to start", 86, 10) end
    centred("hi " .. hi, 105, 1)
    centred("arrows run   Z jump   X dash", 112, 5)
    return
  end
  if mode == "over" or mode == "done" then
    cls(1)
    for _, f in ipairs(flakes) do pix(f.x, f.y, 6) end
    if mode == "done" then
      pip_colours() sspr(56, 8, 8, 8, 72, 20 - abs(sin(time())) * 4, 16, 16) palt()   -- tile 23 (pip cheering) at 2x
      centred("you reached the peak!", 42, 10)
    else
      centred("GAME OVER", 38, 8, 2)
    end
    centred("fish " .. fish_total .. "   score " .. score, 60, 7)
    centred(new_hi and "new high score!" or ("hi " .. hi), 70, new_hi and 11 or 6)
    if end_t > LOCK then centred("Z title", 90, 6) end
    return
  end
  draw_sky()
  camera(flr(camx), 0)
  draw_tiles()
  draw_actors()
  camera()
  hud()
  if banner > 0 then
    dither(0x5a5a, -1) rectf(0, 50, 160, 18, 0) dither()
    centred("LEVEL " .. lvl, 53, 10)
    centred(NAMES[lvl], 60, 7)
  end
  if p.win > 0 then outlined_c(lvl < LEVELS and "IGLOO!" or "THE PEAK!", 44, 10, 2) end
end
@@ gfx
00000000777777775555515577777777666666667777777700000000000000007777777700000000000000000400000000777700001111000003
0000000077777777551555557ccccccd655555516666666600000000888888887cc1cccd000000008000000804800000076666700117711000373
0000000067676767555555557c7ccccd655555510606060600070000050000507c1ccc1d009999098800008804880000767777670171171000333
0000000055556555555555157cc7cccd111111110000000000760007009999007cc1c1cd090f99990888888004000000677777760179971003773300007777
0000000055155555155555557ccccccd6666166600000000006600760900009071ccc1cd0999999988877888040000006770077611777711033333000773337
0000000055555515555515557cccc7cd555515550000000007660066009999007c1c1ccd00999909088888800400000067700776117777113777333073333337
0000000051555555555555557ccccccd555515550000000006666766090000907ccc1ccd00000000808008080400000066600666017777100004000033b3333b
000000005555515551555555dddddddd11111111000000006666666655555555dddddddd00000000000000005555000000000000009009000004
ff0000ffff0000ffff0000ff0f0000f0ff0000ffffffffffff0000ff0ffffff000000000000000000400000004bbbb0000777700555551550600006
f007700ff000770ff000770f0000770ff000770ffffffffff0f00f0f0000000080000008000000000480000004bbbbb007666670551555550600006
f070070ff000070ff000070ff000070ff000070ffff0000ff070070ff070070f88000088808008080488000004bbbb0076777767515555550700067
f079970ff007797ff007797ff007797f0007797ff0000770f079970ff079970f088888808888888804000000040000006777777655555515000007
007777000077770ff077770ff077770f0077770f0077779700777700f077770f888778880887788004000000040000006770077615551555
007777000077770f00777700f077770ff077770f00777770f077770ff077770f088888800888888004000000040000006770077665656565
f077770ff07777fff07777ffff7777fff07777f0f9977770ff7777fff077770f80800808080880800400000004000000666006660606606
ff9ff9fff9fff9fffff99fffff9ff9fff9ffff9ffffffffff9ffff9fff9ff9ff000000000000000055550000555500000000000006006
@@ flags
00 01 01 03 01 04 08 11 23 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 01
@@ map




000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909090909
000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000040404040404

000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909
000000000000000000000000000000000000000000090909000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000050505000000000000000000000000000009090909
000000000000000000000000000000000000000000040404000000000000090909090900000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000909090000000000000000000000000000000000000004040404
00000000000000000000000000000909000000000000000000000000000005050505050000000000000909090900000000000000000000000000000000000000000000000000000000000000000000000000050505
00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909090909
00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000b00000e0000000000070000000000000000000000000f00000a000000000a0000000000000000000000000000000000000e0000000a00000000000000000e00000a000f00000e00000e00000c
00000d000e000909090000000e000000000000010101010101000000000000000000000a0000000f00000000000101010101010101010101010101010108080808080801010101010101010101010101010000000000000000000000000101010101010101010101010101010101010101010101010101010101010101010101
0101010101010101010101010101010101010102020202020200000001010101010101010101010101060606060202020202020202020202020202020200000000000002020202020202020202020202020000000000000000000000000202020202020202020202020202020202020202020202020202020202020202020202
0202020202020202020202020202020202020202020202020200000002020202020202020202020202010101010202020202020202020202020202020200000000000002020202020202020202020202020000000000000000000000000202020202020202020202020202020202020202020202020202020202020202020202
0202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202020202
1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d1d
0000000000000000001e000000000000000000000000001e00000000000000000000000000000000000000001e000000000000000000000000001e000000000000000000000000000000001e000000000000000000000000001e0000000000000000001e00000000000000000000000000000000001e


00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909090909
000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000404040404040000000000000000000000000000000000000000000000000000090909
000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000050505
00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909
00000000000000000000000000000000000000000000000000000000000000000000000909090900000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000050505
0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000009090900000000000000000000000000000000000000000000090909000000000000000000000000050505
0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000009090909090909090000000000000000000000000000000000000000000000000000000000050505
00000d00000000000f00000000000000000009090909000000000a000000000000000000000000000b00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000f00000a0000000000000f000000000c
0101010101010101010101010101010303030303030303030303030303030303030303000000000101010101010101010108080808080808080000000006060600000007000000000000000000000a00000000000000000000000000000000000000000000000000000101010101010101010101010101010101010101010101
0202020202020202020202020202020202020202020202020202020202020202020202000000000202020202020202020200000000000000000101010101010101010101010101030303030303030303030303030306060606060606060606060606060606060606060202020202020202020202020202020202020202020202
0202020202020202020202020202020202020202020202020202020202020202020202000000000202020202020202020200000000000000000202020202020202020202020202020202020202020202020202020201010101010101010101010101010101010101010202020202020202020202020202020202020202020202


00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000090909090909
0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000303030303030303


0000000000000000000000000000000000000000000000000909090000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000909
000000000000000000000000000000000000000000000000040404000000000e000000000a00000000000000070000000000000000000000000000000909090000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000404
00000000000000000000000000000000000000090909000000000000000101010101010101010101010101010101000000000000000000000000000005050500000000000000000000000000000000000000000000000000000000000000000000000000000000090900000000000000000909
00000000000000000000000000000000000000040404000000000000000202020202020202020202020202020202000000000000000000000000000000000000000000000000000000000000000000000000000000000000000b00000a00000606000000000000040400000000000000000404
000000000000000000000000000009090900000000000000000000000002020202020202020202020202020202020000000000000000000000000000000000000000000000000000000000000000000000090909090909010101010101010101010101010100000000000000000000000000000000000e00000e00000c
0000000000000000000000000000040404000000000000000000000000020202020202020202020202020202020200000000000000000000000b0000000000000a000000000606000000000a00000000000000000000000202020202020202020202020202000000000000000000000000000000010101010101010101010101
0000000000000000000000000000000000000000000000000000000000020202020202020202020202020202020200000000000000000000010101010101010101010101010101010101010101010101010808080808080202020202020202020202020202000000000000000000000000000000020202020202020202020202
00000d0000000e0000000e000000000000000000000000000000000000020202020202020202020202020202020200000000000000000000020202020202020202020202020202020202020202020202020000000000000202020202020202020202020202000000000000000000000000000000020202020202020202020202
0101010101010101010101010100000000000000000000000000000000020202020202020202020202020202020200000000000000000000020202020202020202020202020202020202020202020202020000000000000202020202020202020202020202000000000000000000000000000000020202020202020202020202
0202020202020202020202020200000000000000000000000000000000020202020202020202020202020202020200000000000000000000020202020202020202020202020202020202020202020202020000000000000202020202020202020202020202000000000000000000000000000000020202020202020202020202
@@ sfx
0 2 0 0 1c151 24141 2b125 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
1 2 0 0 34750 3b755 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
2 2 0 0 18063 10645 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
3 4 0 0 24063 20063 1c053 18045 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
4 2 0 0 18361 24361 30351 3c335 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
5 2 0 0 0c635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
6 4 0 0 24050 2b050 30065 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
7 6 0 0 24060 28060 2b060 30070 2b050 30070 34072 34055 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
@@ inst
{"id":0,"name":"lead","wave":1,"attack":0,"decay":4,"sustain":7,"release":3,"volume":9,"vibrato":1,"vibratoSpeed":9,"sweep":0}
{"id":1,"name":"bass","wave":3,"attack":0,"decay":3,"sustain":8,"release":2,"volume":13,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":2,"name":"bell","wave":7,"attack":0,"decay":6,"sustain":0,"release":6,"volume":7,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":3,"name":"kick","wave":5,"attack":0,"decay":3,"sustain":0,"release":2,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":-8}
{"id":4,"name":"hat","wave":6,"attack":0,"decay":1,"sustain":0,"release":1,"volume":4,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":5,"name":"snare","wave":6,"attack":0,"decay":2,"sustain":0,"release":2,"volume":8,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":6,"name":"inst 6","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":7,"name":"inst 7","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":8,"name":"inst 8","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":9,"name":"inst 9","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":10,"name":"inst 10","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":11,"name":"inst 11","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":12,"name":"inst 12","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":13,"name":"inst 13","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":14,"name":"inst 14","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":15,"name":"inst 15","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
@@ pattern 0
F-5 00 A ... | F-2 01 D ... | F-4 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 A ... | C-3 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | F-2 01 D ... | A-4 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | C-3 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A#5 00 A ... | A#1 01 D ... | A#4 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | F-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 A ... | C-2 01 D ... | C-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | ... .. . ... | ... .. . ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | G-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 1
A-5 00 A ... | D-2 01 D ... | D-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 A ... | A-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | D-2 01 D ... | F-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | A-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | A#1 01 D ... | D-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A#5 00 A ... | F-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A V24 | C-2 01 D ... | C-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | D-2 01 D ... | ... .. . ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 A ... | C-2 01 D ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 2
F-5 00 A ... | F-2 01 D ... | C-5 02 8 ... | C-3 03 C ...
G-5 00 A ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | C-3 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A ... | F-2 01 D ... | F-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 A ... | C-3 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 A ... | A#1 01 D ... | F-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A#5 00 A ... | F-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 A ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 A ... | C-2 01 D ... | E-5 02 8 ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 A ... | ... .. . ... | ... .. . ... | C-3 03 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 A V24 | G-2 01 D ... | ... .. . ... | C-5 05 9 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | C-7 04 5 ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 05 9 ...
@@ song
{"id":0,"name":"pip's theme","bpm":132,"order":[0,1,0,2],"loop":0}
`,"./rally.floe":`FLOE8 1
@@ meta
{"title":"Glacier Rush","author":"Penguin Suite","description":"Racing: a pseudo-3D night rally over frozen hills, three laps against the clock.","controls":"arrows steer   Z gas   X brake","order":4}
@@ code
-- glacier rush: a night rally on frozen roads
-- up or Z: throttle   down or X: brake
-- left / right: steer
-- three laps against the clock: each lap
-- adds time. stay on the road: snow is slow,
-- trees are hard. pass the other drivers.
--
-- the road is drawn "pseudo 3d": each road
-- segment is projected to the screen and
-- filled with triangles, near to far, with
-- clip() hiding what is behind a hill.
-- the mountains are the map (map tab),
-- scrolled slower than the road (parallax).

SEG = 200            -- world length of one road segment
ROAD = 1600          -- half the road width
CAM_H = 900          -- camera height
DEPTH = 0.84         -- camera depth: 1 / tan(fov / 2) for a 100 degree view
DRAW = 70            -- segments drawn ahead
MAXSPEED = SEG * 60 * 0.95
ACCEL, BRAKE, DECEL = MAXSPEED / 300, -MAXSPEED / 90, -MAXSPEED / 500
OFFROAD_DECEL, OFFROAD_LIMIT = -MAXSPEED / 70, MAXSPEED / 3
CENTRIFUGAL = 0.4         -- how hard curves push the car outwards
PLAYER_Z = CAM_H * DEPTH  -- the car sits this far ahead of the camera
LAPS = 3
START_TIME, LAP_BONUS = 40, 30   -- seconds: a clean race takes about 85 of the 100 available
LOCK = 60                 -- frames the result screens ignore A (A is also the throttle, usually still held)

-- ---------- the track ----------

function add(enter, hold, leave, curve, hill)
  local start_y = #ys > 0 and ys[#ys] or 0
  local end_y = start_y + hill * SEG
  local total = enter + hold + leave
  for i = 1, total do
    local c
    if i <= enter then c = curve * (i / enter) ^ 2
    elseif i <= enter + hold then c = curve
    else c = curve * (1 - (i - enter - hold) / leave) ^ 2 end
    local t = i / total
    curves[#curves + 1] = c
    ys[#ys + 1] = start_y + (end_y - start_y) * ((-cos(t / 2) + 1) / 2)
    things[#things + 1] = false
  end
end

function build_track()
  curves, ys, things = {}, {}, {}
  local L, M, S = 50, 25, 12
  add(S, S, S, 0, 0)
  add(M, M, M, 0, 10)
  add(M, L, M, 3, 0)
  add(S, M, S, 0, -15)
  add(M, M, M, -4, 5)
  add(S, S, S, 0, 0)
  add(M, L, M, 2, 20)
  add(S, S, S, -3, -10)
  add(S, S, S, 3, -10)
  add(L, L, L, 0, 0)
  add(M, M, M, -2, 25)
  add(M, L, M, 5, -20)
  add(S, M, S, 0, -5)
  add(M, M, M, -5, 10)
  add(S, M, S, 3, -15)
  add(M, M, M, 0, -10)
  add(L, M, L, -2, 5)
  add(M, M, M, 0, 0)
  -- end level with the start
  local last = ys[#ys]
  add(L, 0, L, 0, -last / SEG)
  N = #curves
  LENGTH = N * SEG
  -- roadside things: pines, snowmen, curve signs
  seed(4)
  for i = 10, N - 5 do
    if i % 3 == 0 and rnd() < 0.7 then things[i] = {kind = rnd() < 0.85 and "pine" or "rock", x = (rnd() < 0.5 and -1 or 1) * (1.4 + rnd(2.5))} end
    if i % 60 == 0 then things[i] = {kind = "man", x = -1.35} end
    if abs(curves[i]) > 2 and abs(curves[i - 1]) <= 2 then things[i] = {kind = "sign", x = curves[i] > 0 and -1.3 or 1.3, flip = curves[i] < 0} end
  end
  things[N - 2] = {kind = "gate", x = 0}
end

-- ---------- game state ----------

function init()
  build_track()
  best = recall(0)
  mode = "title"
  reset_race()
  music(0)
end

function reset_race()
  pos, speed, px = 0, 0, 0
  lap, time_left, race_time = 1, START_TIME, 0
  passed, count = 0, 3.99
  cars = {}
  for i = 1, 18 do
    cars[i] = {z = (i * 0.055 * N + 40) * SEG, x = rnd({-0.5, 0, 0.5}), speed = MAXSPEED * (0.32 + rnd(0.25)), sprite = rnd({72, 74, 76}), ahead = true}
  end
  shake, flash, lap_msg, smoke = 0, 0, 0, {}
end

function seg_at(z) return flr(z / SEG) % N + 1 end

-- ---------- update ----------

-- menus react to a fresh press only: btnp repeats while held, and A is held all race long as the throttle
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  if mode == "title" then
    if pressed(4) then mode = "count" reset_race() sfx(3) end
    return
  end
  if mode == "over" or mode == "done" then
    end_t = end_t + 1
    if end_t > LOCK and pressed(4) then mode = "count" reset_race() sfx(3) end
    update_smoke()
    return
  end
  if mode == "count" then
    local before = flr(count)
    count = count - 1 / 60
    if flr(count) ~= before and count > 0 then sfx(3) end
    if count <= 0 then mode = "race" sfx(4) end
  end
  local dt = 1 / 60
  local throttle = mode == "race" and (btn(4) or btn(2))
  local brake = btn(5) or btn(3)
  local s = seg_at(pos + PLAYER_Z)
  local ratio = speed / MAXSPEED
  local dx = dt * 2 * ratio
  if btn(0) then px = px - dx elseif btn(1) then px = px + dx end
  px = px - dx * ratio * curves[s] * CENTRIFUGAL
  if throttle then speed = speed + ACCEL elseif brake then speed = speed + BRAKE else speed = speed + DECEL end
  if abs(px) > 1 then
    if speed > OFFROAD_LIMIT then speed = speed + OFFROAD_DECEL end
    if frame() % 4 == 0 and speed > 100 then
      smoke[#smoke + 1] = {x = 80 + rndi(-12, 12), y = 108, r = 2, life = 20}
    end
    -- hit a roadside thing?
    local t = things[s]
    if t and t.kind ~= "gate" and abs(px - t.x) < 0.5 then
      speed = speed / 4 px = px - sgn(t.x) * 0.15 shake = 10 sfx(1)
    end
  end
  px = mid(-2.6, px, 2.6)
  speed = mid(0, speed, MAXSPEED)
  -- traffic
  for _, c in ipairs(cars) do
    c.z = (c.z + c.speed * dt) % LENGTH
    local cs = seg_at(c.z)
    -- drift away from the player when close behind them
    local gap = (c.z - pos - PLAYER_Z + 2 * LENGTH) % LENGTH
    if gap < 20 * SEG and abs(c.x - px) < 0.4 then c.x = c.x + (c.x > px and 0.01 or -0.01) end
    c.x = mid(-0.8, c.x, 0.8)
    if gap < SEG * 1.2 and gap > SEG * 0.2 and abs(c.x - px) < 0.35 and speed > c.speed then
      speed = c.speed * 0.6 shake = 8 sfx(1) flash = 2
    end
    local ahead = gap < LENGTH / 2
    if c.ahead and not ahead and gap > LENGTH / 2 and speed > c.speed then passed = passed + 1 sfx(5) end
    c.ahead = ahead
  end
  local before = pos
  pos = (pos + speed * dt) % LENGTH
  if mode == "race" then
    race_time = race_time + dt
    time_left = time_left - dt
    if pos < before then
      lap = lap + 1
      if lap > LAPS then
        mode, end_t = "done", 0
        if best == 0 or race_time < best then best = race_time store(0, best) new_best = true else new_best = false end
        sfx(4)
      else
        time_left = time_left + LAP_BONUS
        flash, lap_msg = 6, 120 sfx(2)
      end
    end
    if time_left <= 0 then time_left, mode, end_t = 0, "over", 0 sfx(6) end
  end
  engine()
  update_smoke()
  if shake > 0 then shake = shake - 1 end
  if flash > 0 then flash = flash - 1 end
  if lap_msg > 0 then lap_msg = lap_msg - 1 end
end

function engine()
  if frame() % 5 == 0 then
    local ratio = speed / MAXSPEED
    note(36 + ratio * 26 + (btn(4) and 2 or 0), 3, 7, 2)  -- channel 2: the song keeps its drums (channel 3)
  end
end

function update_smoke()
  for i = #smoke, 1, -1 do
    local p = smoke[i]
    p.y, p.r, p.life = p.y - 0.4, p.r + 0.15, p.life - 1
    if p.life <= 0 then table.remove(smoke, i) end
  end
end

-- ---------- draw ----------

function quad(x1, y1, w1, x2, y2, w2, c)
  trif(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, c)
  trif(x1 - w1, y1, x2 + w2, y2, x2 - w2, y2, c)
end

function draw_sky()
  cls(1)
  -- aurora
  local t = time()
  for i = 0, 3 do
    dither(i % 2 == 0 and 0x5a5a or 0xa5a5, -1)
    ovalf(80 + sin(t / 9 + i / 4) * 40 - sky_x * 0.05 % 40, 14 + i * 4, 90, 3 + i, i < 2 and 11 or 3)
  end
  dither()
  for i = 1, 24 do pix((i * 37 - sky_x * 0.1) % 160, (i * 23) % 40, i % 3 == 0 and 7 or 13) end
  -- mountains: map cells (0,0)-(64,8), 512 pixels wide, scrolled with the road's curves
  local mx = -(sky_x * 0.3) % 512
  local my = 12
  map(0, 0, mx - 512, my, 64, 8)
  map(0, 0, mx, my, 64, 8)
end

function project_y(world_y, camy, s) return 60 - s * (world_y - camy) * 60 end

function draw_road()
  local base = seg_at(pos)
  local percent = (pos % SEG) / SEG
  local ps = seg_at(pos + PLAYER_Z)
  local pf = ((pos + PLAYER_Z) % SEG) / SEG
  local camy = CAM_H + ys[ps] + (ys[ps % N + 1] - ys[ps]) * pf
  local camx = px * ROAD
  local x, dx = 0, -curves[base] * percent
  local maxy = 120
  sky_x = sky_x + curves[ps] * speed / MAXSPEED * 1.2
  draw_sky()
  for n = 0, DRAW - 1 do
    local idx = base + n
    local i = (idx - 1) % N + 1
    local j = i % N + 1
    local z1 = (idx - 1) * SEG - pos
    local x1, x2 = x, x + dx
    x, dx = x + dx, dx + curves[i]
    seg_screen[n] = nil
    if z1 > 1 then
      local s1, s2 = DEPTH / z1, DEPTH / (z1 + SEG)
      local sx1, sy1, w1 = 80 + s1 * (x1 - camx) * 80, project_y(ys[i], camy, s1), s1 * ROAD * 80
      local sx2, sy2, w2 = 80 + s2 * (x2 - camx) * 80, project_y(ys[j], camy, s2), s2 * ROAD * 80
      seg_screen[n] = {x = sx1, y = sy1, w = w1, s = s1, i = i, clip = maxy}
      if sy2 < maxy then
        -- rows below round(maxy) belong to the nearer segment (triangles fill pixel centres), so clip there
        clip(0, 0, 160, flr(maxy + 0.5))
        local band = flr((i - 1) / 3) % 2
        local top = max(0, flr(sy2))
        rectf(0, top, 160, maxy - top, band == 0 and 7 or 6)
        quad(sx1, sy1, w1 * 1.15, sx2, sy2, w2 * 1.15, band == 0 and 8 or 7)
        quad(sx1, sy1, w1, sx2, sy2, w2, 5)
        if band == 0 then
          quad(sx1 - w1 * 0.5, sy1, w1 * 0.02, sx2 - w2 * 0.5, sy2, w2 * 0.02, 6)
          quad(sx1 + w1 * 0.5, sy1, w1 * 0.02, sx2 + w2 * 0.5, sy2, w2 * 0.02, 6)
        end
        maxy = sy2
      end
    end
  end
  clip()
end

seg_screen = {}
sky_x = 0

THING = {pine = {sx = 0, sy = 32, w = 16, h = 24, size = 2.4}, rock = {sx = 16, sy = 40, w = 16, h = 16, size = 1.1},
  man = {sx = 32, sy = 32, w = 8, h = 16, size = 1.2}, sign = {sx = 40, sy = 32, w = 16, h = 16, size = 1.3}}

-- a world object standing on the road at screen (x, y), size in road half-widths
function draw_billboard(sx, sy, w, h, x, y, scale, size, flip)
  local dh = scale * 80 * size * ROAD * 0.6
  local dw = dh * w / h
  if dw < 1 then return end
  sspr(sx, sy, w, h, x - dw / 2, y - dh, dw, dh, flip)
end

function draw_things()
  for n = DRAW - 1, 0, -1 do
    local s = seg_screen[n]
    if s and s.y < 130 then
      clip(0, 0, 160, s.clip)
      local t = things[s.i]
      if t then
        if t.kind == "gate" then
          local w, h = s.w * 1.3, s.w * 0.9
          rectf(s.x - w, s.y - h, max(1, w * 0.06), h, 8)
          rectf(s.x + w - max(1, w * 0.06), s.y - h, max(1, w * 0.06), h, 8)
          rectf(s.x - w, s.y - h, w * 2, max(1, h * 0.2), 0)
          if w > 50 then text("finish", s.x - 11, s.y - h + 1, 10) end
        else
          local d = THING[t.kind]
          draw_billboard(d.sx, d.sy, d.w, d.h, s.x + t.x * s.w, s.y, s.s, d.size, t.flip)
        end
      end
      for _, c in ipairs(cars) do
        if seg_at(c.z) == s.i then
          draw_billboard((c.sprite % 16) * 8, flr(c.sprite / 16) * 8, 16, 16, s.x + c.x * s.w, s.y, s.s, 0.9, false)
        end
      end
    end
  end
  clip()
end

function draw_player()
  local bounce = speed > 0 and (frame() % 4 < 2 and 1 or 0) or 0
  local lean = 0
  if btn(0) and speed > 0 then lean = 1 elseif btn(1) and speed > 0 then lean = 2 end
  local sx = ({0, 32, 64})[lean + 1]
  sspr(sx, 64, 32, 16, 64, 100 - bounce, 32, 16)
  for _, p in ipairs(smoke) do circf(p.x, p.y, p.r, p.life > 10 and 7 or 6) end
end

function hud()
  rectf(0, 0, 160, 9, 0)
  local kmh = flr(speed / MAXSPEED * 240)
  text(kmh .. " km/h", 3, 2, 7)
  text("lap " .. min(lap, LAPS) .. "/" .. LAPS, 52, 2, 6)
  local t = string.format("%.1f", time_left)
  text(t, 104 - textw(t) / 2, 2, time_left < 10 and (frame() % 20 < 10 and 8 or 7) or 10)
  text("\\137" .. passed, 132, 2, 12)
  -- speed bar
  rectf(0, 9, kmh / 240 * 160, 1, kmh > 200 and 8 or 12)
end

function fmt(t) return string.format("%d:%04.1f", flr(t / 60), t % 60) end

-- text with a one-pixel dark outline, readable over the road and the snow
function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw()
  local ox = shake > 0 and rndi(-2, 2) or 0
  camera(ox, 0)
  draw_road()
  draw_things()
  camera()
  if mode ~= "title" then draw_player() end
  if flash > 0 then swap(1, 7) swap(5, 6) else swap() end
  if mode == "title" then
    rectf(0, 30, 160, 52, 0) rect(-1, 30, 162, 52, 12)
    centred("GLACIER RUSH", 36, 12, 2)
    centred("a night rally on frozen roads", 52, 6)
    centred(best > 0 and ("best " .. fmt(best)) or "3 laps against the clock", 61, 10)
    if flr(time() * 2) % 2 == 0 then centred("press Z to race", 68, 7) end
    centred("arrows steer   Z gas   X brake", 74, 6)
    return
  end
  hud()
  if mode == "count" then
    local n = flr(count)
    centred(n > 0 and tostring(n) or "go!", 40, n > 0 and 10 or 11, 3)
  elseif mode == "race" and lap_msg > 0 then
    centred((lap == LAPS and "FINAL LAP" or ("LAP " .. lap)), 30, 11, 2)
    centred("+" .. LAP_BONUS .. " seconds", 44, 10)
  elseif mode == "over" then
    rectf(20, 36, 120, 34, 0) rect(20, 36, 120, 34, 8)
    centred("OUT OF TIME", 42, 8, 2)
    if end_t > LOCK then centred("Z try again", 60, 7) end
  elseif mode == "done" then
    rectf(16, 30, 128, 50, 0) rect(16, 30, 128, 50, 10)
    centred("FINISHED!", 35, 10, 2)
    centred("time " .. fmt(race_time), 51, 7)
    centred(new_best and "new best time!" or ("best " .. fmt(best)), 59, new_best and 11 or 6)
    centred("passed " .. passed .. (end_t > LOCK and "   Z race again" or ""), 69, 6)
  end
end
@@ gfx
00000000221222220000000d10000000dddddddd000000077000000077777777
0000000022222222000000dd1100000012122222000000777700000077777777
000000001222222200000dd22110000012221222000007776770000022222222
00000000222222220000dd221211000022112222000077121277000022222222
0000000022222211000dd2222221100022122212000772221227700022222222
000000002222222200dd22222122110021222221007722222222770022222222
00000000222222220dd222222212211022212222077122122222277022222222
0000000022221212dd1222122122221122222222772222222222227722222221
























000000077
00000007300000000000000000000000000000000aaaaaaaaaaaaaa0000000000000000000000000000000dddd
00000073330000000000000000000000000111000a111111111111a00000000000cccccccccccc00000000dddd
00000073330000000000000000000000000111000a111111111a11a00000000000c7777777777c00000000dddd0000000bbbbbbbbbbbbbb
00000073330000000000000000000000001111100a11aaaaaaaaa1a00000000000c7777777777c0000000111111000000b1ccc11111111b
00000733333000000000000000000000000070000a111111111a11a00000000000cccccccccccc0000000111111000000b111111111111b
00000737733000000000000000000000000171000a111111111111a00000000000cccccccccccc0000000111111000000b111111111111b
00000777333000000000000000000000007777900aaaaaaaaaaaaaa00000000000cccccccccccc000000aaaaaaaa00000bbbbbbbbbbbbbb
000073733333000000000000000000000007770000000004400000000000000000cccccccccccc000000aaaaaaaa00000bbbbbbbbbbbbbb
00000733333000000000000000000000000070000000000440000000000000000088cccccccc88000000aaaaaaaa00000bbbbbbbbbbbbbb
00000733333000000000000000000000007777700000000440000000000000000088cccccccc88000000aaa88aaa0000088bbbbbbbbbb88
000073333333000000000000000000000077177000000004400000000000000000555555555555000000aaaaaaaa0000088bbbbbbbbbb88
000073377333000000000000000000000777777700000004400000000000000000111000000111000000444444440000055555555555555
000733773333300000000000500000000077177000000004400000000000000000111000000111000066600000066600011100000000111
000737333333300000005666555550000077777000000004400000000000000000111000000111000066600000066600011100000000111
000007333330000000066666665555000000700000000004400000000000000000111000000111000000000000000000011100000000111
0000733333330000006666666665555
0007333333333000005666666655555
00073333333330000555566655555555
0073333333333300005555555555555
0733333443333330005555555555555
000000044000000000055555555555
00000004400000000000555555555
0000000440000000011111111111111









0000000008888888888888800000000000000000888888888888880000000000000000000088888888888888
00000000081cccc111111180000000000000000081cccc111111180000000000000000000081cccc11111118
0000000008111111111111800000000000000000811111111111180000000000000000000081111111111118
0055555555555555555555555555550000555555555555555555555555555500005555555555555555555555555555
0000eeeeeeeeeeeeeeeeeeeeeeee00000000eeeeeeeeeeeeeeeeeeeeeeee00000000eeeeeeeeeeeeeeeeeeeeeeee
00008888888888888888888888880000000088888888888888888888888800000000888888888888888888888888
00008a99988888888888888999a8000000008a99988888888888888999a8000000008a99988888888888888999a8
00008999988888888888888999980000000089999888888888888889999800000000899998888888888888899998
00008888888887777778888888880000000088888888877777788888888800000000888888888777777888888888
00008888888887777778888888880000000088888888877777788888888800000000888888888777777888888888
000155555555555555555555555510000001555555555555555555555555100000015555555555555555555555551
000111111056000000000001111110000001111110560000000000011111100000011111105600000000000111111
000111111000000000000001111110000001111110000000000000011111100000011111100000000000000111111
000111111000000000000001111110000001111110000000000000011111100000011111100000000000000111111
000111111000000000000001111110000001111110000000000000011111100000011111100000000000000111111
@@ flags
@@ map

00000000000000000000000005060000000000000000000000000000000000000000000000050707060506
0507070707060000000507070101060000000000000000000000000000000000000000000501010101010106
01010101010107070701010101010106000000000000000000000000000000000000000501010101010101010600000000000000000000000000000000000005
01010101010101010101010101010101070600000000000000050706050600050707070101010101010101010106050707070707060000000000000000000501
01010101010101010101010101010101010103000000000002010101010104010101010101010101010101010101010101010101010403000000000000020101
01010101010101010101010101010101010101040404040401010101010101010101010101010101010101010101010101010101010101040404040404010101
01010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101
@@ sfx
1 3 0 0 18673 14663 10655 0c635 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
2 4 0 0 24160 28160 2b160 30175 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
3 8 0 0 24050 24035 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
4 10 0 0 30060 30060 30045 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
5 2 0 0 2b341 30340 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
6 8 0 0 24460 20460 1b460 18465 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000 18000
@@ inst
{"id":0,"name":"lead","wave":1,"attack":0,"decay":5,"sustain":9,"release":4,"volume":9,"vibrato":2,"vibratoSpeed":9,"sweep":0}
{"id":1,"name":"bass","wave":4,"attack":0,"decay":4,"sustain":8,"release":2,"volume":11,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":2,"name":"arp","wave":2,"attack":0,"decay":3,"sustain":4,"release":2,"volume":6,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":3,"name":"engine","wave":4,"attack":0,"decay":0,"sustain":15,"release":2,"volume":5,"vibrato":1,"vibratoSpeed":15,"sweep":0}
{"id":4,"name":"kick","wave":5,"attack":0,"decay":3,"sustain":0,"release":2,"volume":15,"vibrato":0,"vibratoSpeed":0,"sweep":-8}
{"id":5,"name":"hat","wave":6,"attack":0,"decay":1,"sustain":0,"release":1,"volume":5,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":6,"name":"snare","wave":6,"attack":0,"decay":3,"sustain":0,"release":3,"volume":9,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":7,"name":"inst 7","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":8,"name":"inst 8","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":9,"name":"inst 9","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":10,"name":"inst 10","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":11,"name":"inst 11","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":12,"name":"inst 12","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":13,"name":"inst 13","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":14,"name":"inst 14","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
{"id":15,"name":"inst 15","wave":0,"attack":0,"decay":4,"sustain":10,"release":4,"volume":12,"vibrato":0,"vibratoSpeed":0,"sweep":0}
@@ pattern 0
... .. . ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | F-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-3 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | G-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | ... .. . ... | ... .. . ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 1
E-5 00 B ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-2 01 D ... | ... .. . ... | C-7 05 6 ...
A-5 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | A-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | A-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | A-3 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
G-5 00 B ... | A-2 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | G-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 B ... | F-2 01 D ... | F-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
A-5 00 B ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 B ... | G-2 01 D ... | G-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | G-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
B-5 00 B V36 | G-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 2
A-5 00 B ... | D-2 01 D ... | D-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 B ... | D-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-5 00 B ... | D-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-5 00 B ... | D-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | F-2 01 D ... | F-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
C-6 00 B ... | F-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | C-3 01 D ... | C-5 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | C-3 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-5 00 B ... | C-2 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-5 00 B ... | C-3 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
G-5 00 B ... | E-2 01 D ... | E-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | E-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
G#5 00 B V36 | E-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
@@ pattern 3
E-6 00 B ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 B ... | A-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | A-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B ... | A-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
A-5 00 B ... | A-2 01 D ... | A-4 02 8 A37 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | A-3 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
E-6 00 B ... | A-2 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
F-6 00 B ... | F-2 01 D ... | F-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
E-6 00 B ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
D-6 00 B ... | F-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
C-6 00 B ... | F-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
B-5 00 B U02 | G-2 01 D ... | G-4 02 8 A47 | C-3 04 C ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | G-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-3 04 C ...
=== 00 . ... | G-3 01 D ... | ... .. . ... | C-5 06 B ...
... .. . ... | ... .. . ... | ... .. . ... | ... .. . ...
... .. . ... | E-2 01 D ... | ... .. . ... | C-7 05 6 ...
... .. . ... | ... .. . ... | ... .. . ... | C-5 06 B ...
@@ song
{"id":0,"name":"night drive","bpm":150,"order":[0,1,2,1,3,2],"loop":1}
`})).map(([e,t])=>{let{meta:n}=cb(t);return{id:e.slice(2,-5),title:n.title,description:n.description??``,order:n.order??99,text:t}}).sort((e,t)=>e.order-t.order||e.id.localeCompare(t.id)),mM=90;function hM(e){if(Z.lastShot)return Z.lastShot;let t=new Uint8ClampedArray(76800);try{let n=new _6(tb(e),{storage:null});for(let e=0;e<mM;e++)n.frame();n.gfx.toRGBA(t),n.close()}catch(e){if(e.name!==`CartError`)throw e;Z.print(`error`,`label: the cart stopped (${e.message}); saved with a plain label`,e.line);let[n,r,i]=S4[1].rgb;for(let e=0;e<t.length;e+=4)t.set([n,r,i,255],e)}return t}var gM=V(`<button type="button"><iconify-icon></iconify-icon><span class="tab-label svelte-1n46o8q"> </span></button>`),_M=V(`<div class="pane svelte-1n46o8q"><!></div>`),vM=V(`<div class="app theme-layout svelte-1n46o8q"><header class="theme-toolbar app-bar" aria-label="App bar"><button class="icon-button theme-control" type="button" aria-label="Penguin Suite"><iconify-icon></iconify-icon></button> <span class="joined-control bar-label brand svelte-1n46o8q">Penguin Console</span> <!> <div class="bar-fill"></div> <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Shift+Z)"><iconify-icon></iconify-icon></button> <div class="bar-slot sq-5"><!></div> <button class="icon-button theme-control" type="button" aria-label="New cart"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Open (Ctrl+O)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Save (Ctrl+S)"><iconify-icon></iconify-icon></button> <button class="icon-button theme-control" type="button" aria-label="Save as (Ctrl+Shift+S)"><iconify-icon></iconify-icon></button> <div class="bar-slot sq-4 family svelte-1n46o8q"><!></div> <button class="icon-button theme-control" type="button"><iconify-icon></iconify-icon></button></header> <main class="work svelte-1n46o8q"><!></main></div> <!> <!>`,1);Eh([`click`]);var yM=`modulepreload`,bM=function(e,t){return new URL(e,t).href},xM={},SM={},CM=function(e){return e.pathname.endsWith(`.css`)},wM=function(e,t,n){if(t in e)return e[t];let r=n();if(!r){e[t]=void 0;return}let i=r.then(()=>{e[t]=void 0},n=>{throw delete e[t],n});return e[t]=i,i};Si((await function(e,t,n){let r=Promise.resolve();if(t&&t.length>0){let e,i=document.querySelector(`meta[property=csp-nonce]`),a=i?.nonce||i?.getAttribute(`nonce`);r=function(e){return Promise.all(e.map(e=>Promise.resolve(e).then(e=>({status:`fulfilled`,value:e}),e=>({status:`rejected`,reason:e}))))}(t.map(t=>{var r;t=bM(t,n);let i=(r=t,import.meta.resolve?new URL(import.meta.resolve(r)):new URL(r,import.meta.url)),o=CM(i);return wM(xM,i.href,()=>{if(e===void 0){e={all:new Set,styles:new Set};let t=document.getElementsByTagName(`link`);for(let n=t.length-1;n>=0;n--){let r=t[n];e.all.add(r.href),r.rel===`stylesheet`&&e.styles.add(r.href)}}let t=o?e.styles:e.all,n=o?SM[i.href]:void 0;if(!n&&t.has(i.href))return;let r=document.createElement(`link`);if(r.rel=o?`stylesheet`:yM,o||(r.as=`script`),r.crossOrigin=``,r.href=i.href,a&&r.setAttribute(`nonce`,a),n&&delete SM[i.href],n?.isConnected?n.replaceWith(r):document.head.appendChild(r),o)return new Promise((e,t)=>{let n=a=>{r.removeEventListener(`load`,n),r.removeEventListener(`error`,n),a.type===`error`?(SM[i.href]=r,t(Error(`Unable to preload CSS for ${i}`))):e(a)};r.addEventListener(`load`,n),r.addEventListener(`error`,n)})})}).filter(e=>e!==void 0))}function i(e){let t=new Event(`vite:preloadError`,{cancelable:!0});if(t.payload=e,window.dispatchEvent(t),!t.defaultPrevented)throw e}return r.then(t=>{for(let e of t||[])e.status===`rejected`&&i(e.reason);return e().catch(i)})}(async()=>{let{default:e}=await import(`./icons-B0m9t-FX.js`);return{default:e}},[],import.meta.url)).default);var TM=document.getElementById(`app`);new URLSearchParams(location.search).has(`gallery`),mg(function(e,t){tc(t,!0),Z.setAudio(fE);let n=[`nocturne`,`whiteboard`,`graphite`,`tide`,`sandstone`,`loam`],r={code:`code`,gfx:`sprites`,map:`map`,sfx:`sfx`,music:`music`,meta:null},i=e=>localStorage.getItem(`penguin-console.${e}`),a=new URLSearchParams(location.search),o=N(fu(a.get(`family`)??i(`family`)??`nocturne`)),s=N(fu(a.get(`theme`)??i(`mode`)??(matchMedia(`(prefers-color-scheme: light)`).matches?`light`:`dark`))),c=N(void 0),l=null,u=N(!1),d=`(max-width: 1160px)`,f=N(fu(matchMedia(d).matches));matchMedia(d).addEventListener(`change`,e=>{P(f,e.matches,!0)}),nf(()=>{Object.assign(document.documentElement.dataset,{family:z(o),theme:z(s)}),localStorage.setItem(`penguin-console.family`,z(o)),localStorage.setItem(`penguin-console.mode`,z(s))}),nf(()=>{document.title=`${Y.dirty?`• `:``}${X().meta.title||`untitled`} — Penguin Console`,Y.rev.meta,Y.cartRev});let p={code:i9,sprites:bS,map:oC,sfx:uD,music:gO},m=M(()=>p[Y.tab]),h=M(()=>(Y.historyRev,{undo:nx(),redo:rx()}));async function g(){return!Y.dirty||await f4(`Unsaved changes`,`This cart has unsaved changes. Discard them?`,[{value:`cancel`,label:`Keep editing`},{value:`discard`,label:`Discard`}])===`discard`}function _(e,t){Z.stop(),Z.lastShot=null,pb(e,t),w8=[],T8=[],Y.historyRev++,Z.preview(e),Z.print(`info`,`loaded "${e.meta.title}"`)}async function v(){if(!await g())return;let e=await dM(lM);if(!e)return;let t=e.bytes[0]===137,n;try{n=t?cM(e.bytes):cb(new TextDecoder().decode(e.bytes))}catch(t){await f4(`Cannot open`,`${e.name}: ${t.message}`,[{value:`ok`,label:`OK`}]);return}l=e.handle,P(c,void 0),_(n,e.name)}async function y(e=!1){let t=X(),n=/\.floe$/i.test(Y.fileName)&&!e,r=Y.fileName.replace(/(\.floe)?(\.png)?$/i,``)||`untitled`,i=n?[lM[1],lM[0]]:lM,a=await fM(n?new TextEncoder().encode(sb(t)):sM(t,hM(t)),n?`${r}.floe`:`${r}.floe.png`,n?`text/plain`:`image/png`,e?null:l,i);a!==void 0&&(a&&(l=a,Y.fileName=a.name),a&&/\.floe$/i.test(a.name)&&!n&&await fM(new TextEncoder().encode(sb(t)),a.name,`text/plain`,a),Y.dirty=!1,Z.print(`info`,`saved ${a?a.name:(n?`${r}.floe`:`${r}.floe.png`)+` (download)`}`))}function b(){Z.run()}function x(e){let t=e===`undo`?function(){let e=w8.pop();return e?(T8.push({...e,state:E8(e.domain)}),ex(e.domain,e.state),Y.historyRev++,e.domain):null}():function(){let e=T8.pop();return e?(w8.push({...e,state:E8(e.domain)}),ex(e.domain,e.state),Y.historyRev++,e.domain):null}();t&&r[t]&&(Y.tab=r[t])}lb.some(e=>e.id===a.get(`tab`))&&(Y.tab=a.get(`tab`)),s0(()=>{let e=pM.find(e=>e.id===a.get(`demo`))??pM[0];e&&(pb(cb(e.text),`${e.id}.floe.png`),P(c,e.id,!0),Z.preview(X()))});var S=vM();Th(`keydown`,hu,function(e){let t=e.ctrlKey||e.metaKey,n=e.key.toLowerCase();t&&(n===`r`||n===`enter`)?(e.preventDefault(),b()):t&&n===`.`?(e.preventDefault(),Z.stop()):t&&n===`p`?(e.preventDefault(),Z.togglePause()):t&&n===`s`?(e.preventDefault(),y(e.shiftKey)):t&&n===`o`?(e.preventDefault(),v()):t&&e.shiftKey&&n===`f`?(e.preventDefault(),P(u,!0)):e.altKey&&!t&&lb.some(t=>t.key===e.key)?(e.preventDefault(),Y.tab=lb.find(t=>t.key===e.key).id):t&&!e8(document.activeElement)&&(n===`z`||n===`y`)&&(e.preventDefault(),x(n===`y`||e.shiftKey?`redo`:`undo`))});var C=Su(S),w=F(C),T=F(w);q(F(T),`icon`,`mdi:penguin`),j(T);var E=L(T,2);b_(E,()=>uh(o4,()=>({min:4})));var D=L(E,2);u_(D,17,()=>lb,n_,(e,t)=>{var n=gM(),r=F(n);G(r,1,`tab-icon svelte-1n46o8q`),R(()=>q(r,`icon`,z(t).icon));var i=I(L(r),!0);j(n),b_(n,()=>uh(o4,()=>({min:1}))),R(()=>{G(n,1,W([`theme-control theme-tab`,{active:Y.tab===z(t).id}]),`svelte-1n46o8q`),K(n,`aria-pressed`,Y.tab===z(t).id),K(n,`title`,z(f)?`${z(t).label} (Alt+${z(t).key})`:`Alt+${z(t).key}`),K(n,`aria-label`,z(t).label),U(i,z(t).label)}),B(`click`,n,()=>{Y.tab=z(t).id}),H(e,n)});var O=L(D,4);q(F(O),`icon`,`mdi:undo`),j(O);var ee=L(O,2);q(F(ee),`icon`,`mdi:redo`),j(ee);var te=L(ee,2),ne=F(te);{let e=M(()=>pM.map(e=>({value:e.id,label:e.title})));a4(ne,{get items(){return z(e)},placeholder:`Demos`,ariaLabel:`Demo carts`,onchange:async function(e){let t=pM.find(t=>t.id===e);await g()?(l=null,_(cb(t.text),`${t.id}.floe.png`),P(c,e,!0),b()):P(c,void 0)},get value(){return z(c)},set value(e){P(c,e,!0)}})}j(te);var re=L(te,2);q(F(re),`icon`,`mdi:file-outline`),j(re);var k=L(re,2);q(F(k),`icon`,`mdi:folder-open-outline`),j(k);var ie=L(k,2);q(F(ie),`icon`,`mdi:content-save-outline`),j(ie);var ae=L(ie,2);q(F(ae),`icon`,`mdi:content-save-edit-outline`),j(ae);var oe=L(ae,2),se=F(oe);{let e=M(()=>n.map(e=>({value:e,label:e})));a4(se,{get items(){return z(e)},ariaLabel:`Colour family`,get value(){return z(o)},set value(e){P(o,e,!0)}})}j(oe);var ce=L(oe,2),le=F(ce);R(()=>q(le,`icon`,z(s)===`dark`?`mdi:weather-sunny`:`mdi:weather-night`)),j(ce),j(w);var ue=L(w,2);y2(F(ue),{orientation:`horizontal`,splits:[.56],children:(e,t=ya)=>{var n=dg(),r=Su(n),i=e=>{var t=_M();xg(F(t),()=>Y.tab,e=>{var t=dg();v_(Su(t),()=>z(m),(e,t)=>{t(e,{})}),H(e,t)}),j(t),H(e,t)},a=e=>{var t=_M();_8(F(t),{onrun:b,onplay:()=>{P(u,!0)},onmute:()=>{Z.muted=!Z.muted,fE.setVolume(+!Z.muted)}}),j(t),H(e,t)};yg(r,e=>{t()===0?e(i):e(a,-1)}),H(e,n)},$$slots:{default:!0}}),j(ue),j(C);var de=L(C,2),fe=e=>{S8(e,{onexit:()=>{P(u,!1)}})};yg(de,e=>{z(u)&&e(fe)}),h4(L(de,2),{}),R(()=>{O.disabled=!z(h).undo,ee.disabled=!z(h).redo,K(ce,`aria-label`,z(s)===`dark`?`Light mode`:`Dark mode`)}),B(`click`,T,()=>{location.href=`../`}),B(`click`,O,()=>x(`undo`)),B(`click`,ee,()=>x(`redo`)),B(`click`,re,async function(){await g()&&(l=null,P(c,void 0),_(eb(),`untitled.floe.png`))}),B(`click`,k,v),B(`click`,ie,()=>y(!1)),B(`click`,ae,()=>y(!0)),B(`click`,ce,()=>{P(s,z(s)===`dark`?`light`:`dark`,!0)}),H(e,S),nc()},{target:TM}),function(){let e=Object.assign(document.createElement(`div`),{className:`immediate-tooltip`,role:`tooltip`,popover:`manual`});document.body.append(e);let t=null,n=null,r=()=>{};function i(e){let n=e.getAttribute(`title`);n===``||e.matches(`iframe`)||(e.dataset.tooltipAria&&e.removeAttribute(e.dataset.tooltipAria),delete e.dataset.tooltip,delete e.dataset.tooltipAria,n!==null&&(!e.hasAttribute(`aria-label`)&&!e.hasAttribute(`aria-labelledby`)&&e.setAttribute(e.dataset.tooltipAria=e.textContent.trim()?`aria-description`:`aria-label`,n),e.dataset.tooltip=n,e.setAttribute(`title`,``)),e===t&&(t=null,o(e)))}function a(e){if(e instanceof Element)for(let t of[e,...e.querySelectorAll(`[title], svg title`)]){if(!t.matches(`svg title`)){t.hasAttribute(`title`)&&i(t);continue}let e=t.parentElement;e.hasAttribute(`aria-label`)||e.setAttribute(`aria-label`,t.textContent),e.getAttribute(`aria-labelledby`)===t.id&&e.removeAttribute(`aria-labelledby`),t.remove()}}function o(n){let i=n&&(n.dataset.tooltip||n.matches(`button.theme-control:not([data-tooltip-none])`)&&!n.textContent.trim()&&n.ariaLabel);if(n===t&&i)return;if(!i)return s();r(),t=n,e.textContent=i,e.toggleAttribute(`data-instant`,`tooltipInstant`in n.dataset),e.matches(`:popover-open`)||e.showPopover();let a=parseFloat(getComputedStyle(e).getPropertyValue(`--tooltip-gap`));r=t2(n,e,()=>a2(n,e,{strategy:`fixed`,placement:`bottom`,middleware:[n2(a),i2({padding:a}),r2({padding:a})]}).then(({x:t,y:n})=>Object.assign(e.style,{left:`${t}px`,top:`${n}px`})))}function s(){r(),t=null,e.matches(`:popover-open`)&&e.hidePopover()}let c=e=>e.target.closest?.(`[data-tooltip], button.theme-control[aria-label]`)??null;document.addEventListener(`pointerover`,e=>{n&&c(e)===n||(n=null,o(c(e)))}),document.addEventListener(`pointerout`,e=>{e.relatedTarget||s()}),document.addEventListener(`pointerdown`,()=>{n=t,s()},!0),document.addEventListener(`focusin`,e=>{e.target.matches(`:focus-visible`)&&o(c(e))}),document.addEventListener(`focusout`,s),a(document.body),new MutationObserver(e=>e.forEach(e=>e.type===`attributes`?i(e.target):e.addedNodes.forEach(a))).observe(document.body,{subtree:!0,childList:!0,attributes:!0,attributeFilter:[`title`]})}();