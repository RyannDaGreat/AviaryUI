import{c as e,s as t}from"./styles-DAwLIzWh.js";function n(e){for(var t=1;t<arguments.length;t++){var n=arguments[t];for(var r in n)Object.prototype.hasOwnProperty.call(n,r)&&(e[r]=n[r])}return e}function r(e,t){return Array(t+1).join(e)}function i(e){return e.replace(/^\n*/,``)}function a(e){for(var t=e.length;t>0&&e[t-1]===`
`;)t--;return e.substring(0,t)}function o(e){return a(i(e))}var s=`ADDRESS.ARTICLE.ASIDE.AUDIO.BLOCKQUOTE.BODY.CANVAS.CENTER.DD.DIR.DIV.DL.DT.FIELDSET.FIGCAPTION.FIGURE.FOOTER.FORM.FRAMESET.H1.H2.H3.H4.H5.H6.HEADER.HGROUP.HR.HTML.ISINDEX.LI.MAIN.MENU.NAV.NOFRAMES.NOSCRIPT.OL.OUTPUT.P.PRE.SECTION.TABLE.TBODY.TD.TFOOT.TH.THEAD.TR.UL`.split(`.`);function c(e){return f(e,s)}var l=[`AREA`,`BASE`,`BR`,`COL`,`COMMAND`,`EMBED`,`HR`,`IMG`,`INPUT`,`KEYGEN`,`LINK`,`META`,`PARAM`,`SOURCE`,`TRACK`,`WBR`];function u(e){return f(e,l)}var d=[`A`,`TABLE`,`THEAD`,`TBODY`,`TFOOT`,`TH`,`TD`,`IFRAME`,`SCRIPT`,`AUDIO`,`VIDEO`];function f(e,t){return t.indexOf(e.nodeName)>=0}function p(e,t){return e.getElementsByTagName&&t.some(function(t){return e.getElementsByTagName(t).length})}var m=[[/\\/g,`\\\\`],[/\*/g,`\\*`],[/^-/g,`\\-`],[/^\+ /g,`\\+ `],[/^(=+)/g,`\\$1`],[/^(#{1,6}) /g,`\\$1 `],[/`/g,"\\`"],[/^~~~/g,`\\~~~`],[/\[/g,`\\[`],[/\]/g,`\\]`],[/^>/g,`\\>`],[/_/g,`\\_`],[/^(\d+)\. /g,`$1\\. `]];function h(e){return m.reduce(function(e,t){return e.replace(t[0],t[1])},e)}var g={};g.paragraph={filter:`p`,replacement:function(e){return`

`+e+`

`}},g.lineBreak={filter:`br`,replacement:function(e,t,n){return n.br+`
`}},g.heading={filter:[`h1`,`h2`,`h3`,`h4`,`h5`,`h6`],replacement:function(e,t,n){var i=Number(t.nodeName.charAt(1));if(n.headingStyle===`setext`&&i<3){var a=r(i===1?`=`:`-`,e.length);return`

`+e+`
`+a+`

`}return`

`+r(`#`,i)+` `+e+`

`}},g.blockquote={filter:`blockquote`,replacement:function(e){return e=o(e).replace(/^/gm,`> `),`

`+e+`

`}},g.list={filter:[`ul`,`ol`],replacement:function(e,t){var n=t.parentNode;return n.nodeName===`LI`&&n.lastElementChild===t?`
`+e:`

`+e+`

`}},g.listItem={filter:`li`,replacement:function(e,t,n){var r=n.bulletListMarker+`   `,i=t.parentNode;if(i.nodeName===`OL`){var a=i.getAttribute(`start`),s=Array.prototype.indexOf.call(i.children,t);r=(a?Number(a)+s:s+1)+`.  `}var c=/\n$/.test(e);return e=o(e)+(c?`
`:``),e=e.replace(/\n/gm,`
`+` `.repeat(r.length)),r+e+(t.nextSibling?`
`:``)}},g.indentedCodeBlock={filter:function(e,t){return t.codeBlockStyle===`indented`&&e.nodeName===`PRE`&&e.firstChild&&e.firstChild.nodeName===`CODE`},replacement:function(e,t,n){return`

    `+t.firstChild.textContent.replace(/\n/g,`
    `)+`

`}},g.fencedCodeBlock={filter:function(e,t){return t.codeBlockStyle===`fenced`&&e.nodeName===`PRE`&&e.firstChild&&e.firstChild.nodeName===`CODE`},replacement:function(e,t,n){for(var i=((t.firstChild.getAttribute(`class`)||``).match(/language-(\S+)/)||[null,``])[1],a=t.firstChild.textContent,o=n.fence.charAt(0),s=3,c=RegExp(`^`+o+`{3,}`,`gm`),l;l=c.exec(a);)l[0].length>=s&&(s=l[0].length+1);var u=r(o,s);return`

`+u+i+`
`+a.replace(/\n$/,``)+`
`+u+`

`}},g.horizontalRule={filter:`hr`,replacement:function(e,t,n){return`

`+n.hr+`

`}},g.inlineLink={filter:function(e,t){return t.linkStyle===`inlined`&&e.nodeName===`A`&&e.getAttribute(`href`)},replacement:function(e,t){var n=v(t.getAttribute(`href`)),r=y(_(t.getAttribute(`title`))),i=r?` "`+r+`"`:``;return`[`+e+`](`+n+i+`)`}},g.referenceLink={filter:function(e,t){return t.linkStyle===`referenced`&&e.nodeName===`A`&&e.getAttribute(`href`)},replacement:function(e,t,n){var r=v(t.getAttribute(`href`)),i=_(t.getAttribute(`title`));i&&=` "`+y(i)+`"`;var a,o;switch(n.linkReferenceStyle){case`collapsed`:a=`[`+e+`][]`,o=`[`+e+`]: `+r+i;break;case`shortcut`:a=`[`+e+`]`,o=`[`+e+`]: `+r+i;break;default:var s=this.references.length+1;a=`[`+e+`][`+s+`]`,o=`[`+s+`]: `+r+i}return this.references.push(o),a},references:[],append:function(e){var t=``;return this.references.length&&(t=`

`+this.references.join(`
`)+`

`,this.references=[]),t}},g.emphasis={filter:[`em`,`i`],replacement:function(e,t,n){return e.trim()?n.emDelimiter+e+n.emDelimiter:``}},g.strong={filter:[`strong`,`b`],replacement:function(e,t,n){return e.trim()?n.strongDelimiter+e+n.strongDelimiter:``}},g.code={filter:function(e){var t=e.previousSibling||e.nextSibling,n=e.parentNode.nodeName===`PRE`&&!t;return e.nodeName===`CODE`&&!n},replacement:function(e){if(!e)return``;e=e.replace(/\r?\n|\r/g,` `);for(var t=/^`|^ .*?[^ ].* $|`$/.test(e)?` `:``,n="`",r=e.match(/`+/gm)||[];r.indexOf(n)!==-1;)n+="`";return n+t+e+t+n}},g.image={filter:`img`,replacement:function(e,t){var n=h(_(t.getAttribute(`alt`))),r=v(t.getAttribute(`src`)||``),i=_(t.getAttribute(`title`)),a=i?` "`+y(i)+`"`:``;return r?`![`+n+`](`+r+a+`)`:``}};function _(e){return e?e.replace(/(\n+\s*)+/g,`
`):``}function v(e){var t=e.replace(/([<>()])/g,`\\$1`);return t.indexOf(` `)>=0?`<`+t+`>`:t}function y(e){return e.replace(/"/g,`\\"`)}function b(e){for(var t in this.options=e,this._keep=[],this._remove=[],this.blankRule={replacement:e.blankReplacement},this.keepReplacement=e.keepReplacement,this.defaultRule={replacement:e.defaultReplacement},this.array=[],e.rules)this.array.push(e.rules[t])}b.prototype={add:function(e,t){this.array.unshift(t)},keep:function(e){this._keep.unshift({filter:e,replacement:this.keepReplacement})},remove:function(e){this._remove.unshift({filter:e,replacement:function(){return``}})},forNode:function(e){if(e.isBlank)return this.blankRule;var t;return(t=x(this.array,e,this.options))||(t=x(this._keep,e,this.options))||(t=x(this._remove,e,this.options))?t:this.defaultRule},forEach:function(e){for(var t=0;t<this.array.length;t++)e(this.array[t],t)}};function x(e,t,n){for(var r=0;r<e.length;r++){var i=e[r];if(S(i,t,n))return i}}function S(e,t,n){var r=e.filter;if(typeof r==`string`){if(r===t.nodeName.toLowerCase())return!0}else if(Array.isArray(r)){if(r.indexOf(t.nodeName.toLowerCase())>-1)return!0}else if(typeof r==`function`){if(r.call(e,t,n))return!0}else throw TypeError("`filter` needs to be a string, array, or function")}function C(e){var t=e.element,n=e.isBlock,r=e.isVoid,i=e.isPre||function(e){return e.nodeName===`PRE`};if(t.firstChild&&!i(t)){for(var a=null,o=!1,s=null,c=T(s,t,i);c!==t;){if(c.nodeType===3||c.nodeType===4){var l=c.data.replace(/[ \r\n\t]+/g,` `);if(a&&!/ $/.test(a.data)||o||l[0]!==` `||(l=l.substr(1)),!l){c=w(c);continue}c.data=l,a=c}else if(c.nodeType===1)n(c)||c.nodeName===`BR`?(a&&(a.data=a.data.replace(/ $/,``)),a=null,o=!1):r(c)||i(c)?(a=null,o=!0):a&&(o=!1);else{c=w(c);continue}var u=T(s,c,i);s=c,c=u}a&&(a.data=a.data.replace(/ $/,``),a.data||w(a))}}function w(e){var t=e.nextSibling||e.parentNode;return e.parentNode.removeChild(e),t}function T(e,t,n){return e&&e.parentNode===t||n(t)?t.nextSibling||t.parentNode:t.firstChild||t.nextSibling||t.parentNode}var E=typeof window<`u`?window:{};function D(){var e=!1;try{document.implementation.createHTMLDocument(``).open()}catch{E.ActiveXObject&&(e=!0)}return e}var O=function(){var e=E.DOMParser,t=!1;try{new e().parseFromString(``,`text/html`)&&(t=!0)}catch{}return t}()?E.DOMParser:function(){var e=function(){};return D()?e.prototype.parseFromString=function(e){var t=new window.ActiveXObject(`htmlfile`);return t.designMode=`on`,t.open(),t.write(e),t.close(),t}:e.prototype.parseFromString=function(e){var t=document.implementation.createHTMLDocument(``);return t.open(),t.write(e),t.close(),t},e}();function k(e,t){var n=typeof e==`string`?(A||=new O).parseFromString(`<x-turndown id="turndown-root">`+e+`</x-turndown>`,`text/html`).getElementById(`turndown-root`):e.cloneNode(!0);return C({element:n,isBlock:c,isVoid:u,isPre:t.preformattedCode?j:null}),n}var A;function j(e){return e.nodeName===`PRE`||e.nodeName===`CODE`}function M(e,t){return e.isBlock=c(e),e.isCode=e.nodeName===`CODE`||e.parentNode.isCode,e.isBlank=!u(e)&&!function(e){return f(e,d)}(e)&&/^\s*$/i.test(e.textContent)&&!function(e){return p(e,l)}(e)&&!function(e){return p(e,d)}(e),e.flankingWhitespace=N(e,t),e}function N(e,t){if(e.isBlock||t.preformattedCode&&e.isCode)return{leading:``,trailing:``};var n=function(e){var t=e.match(/^(([ \t\r\n]*)(\s*))(?:(?=\S)[\s\S]*\S)?((\s*?)([ \t\r\n]*))$/);return{leading:t[1],leadingAscii:t[2],leadingNonAscii:t[3],trailing:t[4],trailingNonAscii:t[5],trailingAscii:t[6]}}(e.textContent);return n.leadingAscii&&P(`left`,e,t)&&(n.leading=n.leadingNonAscii),n.trailingAscii&&P(`right`,e,t)&&(n.trailing=n.trailingNonAscii),{leading:n.leading,trailing:n.trailing}}function P(e,t,n){var r,i,a;return e===`left`?(r=t.previousSibling,i=/ $/):(r=t.nextSibling,i=/^ /),r&&(r.nodeType===3?a=i.test(r.nodeValue):n.preformattedCode&&r.nodeName===`CODE`?a=!1:r.nodeType===1&&!c(r)&&(a=i.test(r.textContent))),a}var F=Array.prototype.reduce;function I(e){if(!(this instanceof I))return new I(e);var t={rules:g,headingStyle:`setext`,hr:`* * *`,bulletListMarker:`*`,codeBlockStyle:`indented`,fence:"```",emDelimiter:`_`,strongDelimiter:`**`,linkStyle:`inlined`,linkReferenceStyle:`full`,br:`  `,preformattedCode:!1,blankReplacement:function(e,t){return t.isBlock?`

`:``},keepReplacement:function(e,t){return t.isBlock?`

`+t.outerHTML+`

`:t.outerHTML},defaultReplacement:function(e,t){return t.isBlock?`

`+e+`

`:e}};this.options=n({},t,e),this.rules=new b(this.options)}I.prototype={turndown:function(e){if(e==null||typeof e!=`string`&&(!e.nodeType||e.nodeType!==1&&e.nodeType!==9&&e.nodeType!==11))throw TypeError(e+` is not a string, or an element/document/fragment node.`);if(e===``)return``;var t=L.call(this,new k(e,this.options));return R.call(this,t)},use:function(e){if(Array.isArray(e))for(var t=0;t<e.length;t++)this.use(e[t]);else if(typeof e==`function`)e(this);else throw TypeError(`plugin must be a Function or an Array of Functions`);return this},addRule:function(e,t){return this.rules.add(e,t),this},keep:function(e){return this.rules.keep(e),this},remove:function(e){return this.rules.remove(e),this},escape:function(e){return h(e)}};function L(e){var t=this;return F.call(e.childNodes,function(e,n){n=new M(n,t.options);var r=``;return n.nodeType===3?r=n.isCode?n.nodeValue:t.escape(n.nodeValue):n.nodeType===1&&(r=z.call(t,n)),B(e,r),e},[])}function R(e){var t=this;return this.rules.forEach(function(n){typeof n.append==`function`&&B(e,n.append(t.options))}),e.join(``).replace(/^[\t\r\n]+/,``).replace(/[\t\r\n\s]+$/,``)}function z(e){var t=this.rules.forNode(e),n=L.call(this,e).join(``),r=e.flankingWhitespace;return(r.leading||r.trailing)&&(n=n.trim()),r.leading+t.replacement(n,e,this.options)+r.trailing}function B(e,t){var n=e.pop()||``,r=a(n),o=i(t),s=Math.max(n.length-r.length,t.length-o.length),c=`

`.substring(0,s);r&&e.push(r),c&&e.push(c),o&&e.push(o)}var V=/highlight-(?:text|source)-([a-z0-9]+)/;function H(e){e.addRule(`highlightedCodeBlock`,{filter:function(e){var t=e.firstChild;return e.nodeName===`DIV`&&V.test(e.className)&&t&&t.nodeName===`PRE`},replacement:function(e,t,n){var r=((t.className||``).match(V)||[null,``])[1];return`

`+n.fence+r+`
`+t.firstChild.textContent+`
`+n.fence+`

`}})}function U(e){e.addRule(`strikethrough`,{filter:[`del`,`s`,`strike`],replacement:function(e){return`~`+e+`~`}})}var W=Array.prototype.indexOf,G=Array.prototype.every,K={};K.tableCell={filter:[`th`,`td`],replacement:function(e,t){return J(e,t)}},K.tableRow={filter:`tr`,replacement:function(e,t){var n=``,r={left:`:--`,right:`--:`,center:`:-:`};if(q(t))for(var i=0;i<t.childNodes.length;i++){var a=`---`,o=(t.childNodes[i].getAttribute(`align`)||``).toLowerCase();o&&(a=r[o]||a),n+=J(a,t.childNodes[i])}return`
`+e+(n?`
`+n:``)}},K.table={filter:function(e){return e.nodeName===`TABLE`&&q(e.rows[0])},replacement:function(e){return e=e.replace(`

`,`
`),`

`+e+`

`}},K.tableSection={filter:[`thead`,`tbody`,`tfoot`],replacement:function(e){return e}};function q(e){var t=e.parentNode;return t.nodeName===`THEAD`||t.firstChild===e&&(t.nodeName===`TABLE`||function(e){var t=e.previousSibling;return e.nodeName===`TBODY`&&(!t||t.nodeName===`THEAD`&&/^\s*$/i.test(t.textContent))}(t))&&G.call(e.childNodes,function(e){return e.nodeName===`TH`})}function J(e,t){var n=W.call(t.parentNode.childNodes,t),r=` `;return n===0&&(r=`| `),r+e+` |`}function Y(e){for(var t in e.keep(function(e){return e.nodeName===`TABLE`&&!q(e.rows[0])}),K)e.addRule(t,K[t])}function X(e){e.addRule(`taskListItems`,{filter:function(e){return e.type===`checkbox`&&e.parentNode.nodeName===`LI`},replacement:function(e,t){return(t.checked?`[x]`:`[ ]`)+` `}})}function Z(e){e.use([H,U,Y,X])}var Q=`
body { margin: 0; background: #f3f4f6; }
main { max-width: 42rem; margin: 2rem auto; padding: 3rem 3.5rem; background: #fff; color: var(--d-ink); font: var(--d-size)/var(--d-line) var(--d-body); box-shadow: 0 1px 6px rgb(0 0 0 / 15%); }
h1, h2, h3, h4 { font-family: var(--d-heading); color: var(--d-heading-ink); line-height: 1.2; }
a { color: var(--d-accent); } blockquote { margin-left: 0; padding-left: 1em; border-left: 3px solid var(--d-accent); font-style: italic; }
table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #c9ced6; padding: .3em .5em; text-align: left; } img { max-width: 100%; }
pre, code { font-family: monospace; background: #f1f2f4; } pre { padding: .7em .9em; white-space: pre-wrap; }
`;function $(n,r){return`<!doctype html>
<html lang="${r.language??`en`}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${r.title.replace(/&/g,`&amp;`).replace(/</g,`&lt;`)}</title>
<style>
:root { ${e(t(r.styleSet))} }${Q}</style>
</head>
<body>
<main>
${n}
</main>
</body>
</html>
`}function ee(e){let t=new I({headingStyle:`atx`,bulletListMarker:`-`,codeBlockStyle:`fenced`});t.use(Z),t.addRule(`picture`,{filter:`img`,replacement:(e,t)=>`*[picture${t.alt?`: ${t.alt}`:``}]*`}),t.addRule(`tableOfContents`,{filter:e=>e.hasAttribute?.(`data-toc`),replacement:()=>``}),t.addRule(`pageBreak`,{filter:e=>e.hasAttribute?.(`data-page-break`),replacement:()=>`

---

`});let n=new window.DOMParser().parseFromString(e,`text/html`),r=[];n.querySelectorAll(`sup[data-footnote]`).forEach(e=>{r.push(e.getAttribute(`data-text`)),e.replaceWith(`[^${r.length}]`)}),n.querySelectorAll(`colgroup`).forEach(e=>e.remove()),n.querySelectorAll(`td > p, th > p`).forEach(e=>e.replaceWith(...e.childNodes));let i=t.turndown(n.body);return r.length?`${i}

${r.map((e,t)=>`[^${t+1}]: ${e}`).join(`
`)}`:i}function te(e){return e.textBetween(0,e.content.size,`

`,` `)}export{$ as exportHtml,ee as exportMarkdown,te as exportText};