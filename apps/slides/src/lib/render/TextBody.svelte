<!--
  TextBody — draws a text body inside its element's box: padding, vertical alignment, columns, lists with hanging
  indents, line spacing, line breaks, and "shrink" autofit (the font scale drops until the text fits; re-measured when
  the text, the box or the loaded fonts change). In the editor ("edit" mode) an empty placeholder shows its prompt,
  and the element whose text is being edited hides its own text (the in-place editor draws it, src/lib/text/).
  The drawing itself is src/lib/text/richtext.js renderBody, shared with the editor, so both look exactly alike.
-->
<script>
  import {getContext} from "svelte";
  import {app} from "../state/app.svelte.js";
  import {boxCss, contentCss, geomInsets} from "../model/text.js";
  import {renderBody, fitScale, clearFit} from "../text/richtext.js";
  import {applyParagraphLooks} from "../../show/paragraphs.js";  // (agent-show)

  let {el, body} = $props();
  const ctx = getContext("slide");
  let box = $state(), content = $state();
  const editing = $derived(ctx.mode === "edit" && el.id !== undefined && app.editingTextId === el.id);

  /** Command. Shrink-to-fit when the body asks for it, else full size. */
  function fit() {
    if (body.autofit === "shrink") fitScale(box, content); else clearFit(content);
  }

  $effect(() => {  // redraw when the text, theme, mode or box changes
    renderBody(content, body, ctx.theme, {prompt: ctx.mode === "edit" ? el.prompt ?? null : null, fields: ctx.fields});  // (lead) fields: live slide number
    el.w; el.h; boxCss(body, geomInsets(el)); contentCss(body);  // also after the box or flow styles change: their redraw drops --fit
    fit();
  });

  $effect(() => {  // (agent-show) byParagraph animations: each drawn paragraph takes its look from anim[el.id].paragraphs (after the redraw above)
    body; applyParagraphLooks(content, ctx.anim?.[el.id]?.paragraphs ?? null);
  });

  $effect(() => {  // fonts load async: measure again once they are in
    if (body.autofit !== "shrink") return;
    const refit = () => box && fit();
    document.fonts.ready.then(refit);
    document.fonts.addEventListener("loadingdone", refit);
    return () => document.fonts.removeEventListener("loadingdone", refit);
  });
</script>

<div class="tb-box" bind:this={box} style={boxCss(body, geomInsets(el))}>
  <div class="tb-content" class:tb-hidden={editing} bind:this={content} style={contentCss(body)}></div>
</div>
