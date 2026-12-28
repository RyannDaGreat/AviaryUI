<!--
  FormatBar — the second bar: paragraph style, font and size, character and paragraph formats, the things to insert.
  Every button is a registered command (so its key and state match the menus and palette). Table and picture tools
  are always in the bar and switch on when the caret is in a table or a picture is selected, so nothing moves.
-->
<script>
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Menu from "../aviary/svelte/Menu.svelte";
  import ColorMenu from "./ColorMenu.svelte";
  import {commands, tip} from "../lib/commands.js";
  import {FORMAT_MENUS, menuItems} from "../lib/menus.js";
  import {PARAGRAPH_STYLES, FONTS, FONT_SIZES} from "../lib/doc/styles.js";
  import {getEditor} from "../lib/state.svelte.js";

  let {context} = $props();

  const STYLE_ITEMS = PARAGRAPH_STYLES.map(style => ({value: style.id, label: style.label}));
  const FONT_ITEMS = FONTS.map(font => ({value: font.label, label: font.label}));
  const SIZE_ITEMS = FONT_SIZES.map(size => ({value: size, label: String(size)}));

  const stateOf = id => commands.get(id).state?.(context) === true;
  /** Query. A size as the bar shows it: whole points without a decimal. @example shown(11) // "11" */
  const shown = size => String(Math.round(size * 10) / 10);
</script>

{#snippet tool(id, group = "")}
  {@const command = commands.get(id)}
  <button class="icon-button theme-control {group}" type="button" class:active={stateOf(id)} aria-pressed={command.state ? stateOf(id) : undefined} aria-label={command.label} title={tip(id)}
    disabled={!commands.available(id, context)} onclick={() => commands.run(id, context)}><iconify-icon icon={command.icon}></iconify-icon></button>
{/snippet}

<div class="theme-toolbar format scroll-bar" aria-label="Format bar" use:scrollEdges>
  <div class="bar-slot sq-4"><Dropdown items={STYLE_ITEMS} value={context.styleId} ariaLabel="Paragraph style" onchange={id => commands.run(`style.${id}`, context)} /></div>
  <div class="bar-slot sq-5 long-list">
    <Dropdown items={FONT_ITEMS} value={context.fontLabel} ariaLabel="Font" onchange={label => commands.run(`font.${label}`, context)}>
      {#snippet item(entry)}<span style:font-family={FONTS.find(font => font.label === entry.label).css}>{entry.label}</span>{/snippet}
    </Dropdown>
  </div>
  <div class="bar-slot sq-2 long-list">
    <Dropdown items={SIZE_ITEMS} value={context.size} ariaLabel="Text size" onchange={size => commands.run(`size.${size}`, context)}>
      {#snippet trigger()}<span class="dd-trigger-label">{shown(context.size)}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
    </Dropdown>
  </div>
  {@render tool("format.bold")}
  {@render tool("format.italic")}
  {@render tool("format.underline")}
  <div class="bar-slot sq-1"><Menu label="More text formats" icon="mdi:dots-horizontal" squares={8} items={menuItems(FORMAT_MENUS.more, context)} /></div>
  <div class="bar-slot sq-1"><ColorMenu label="Text colour" icon="mdi:format-color-text" value={context.color} onpick={colour => { const chain = getEditor().chain().focus(); (colour ? chain.setColor(colour) : chain.unsetColor()).run(); }} /></div>
  <div class="bar-slot sq-1"><ColorMenu label="Highlight" icon="mdi:format-color-highlight" palette="highlight" noneLabel="No highlight" value={context.highlight}
    onpick={colour => { const chain = getEditor().chain().focus(); (colour ? chain.setHighlight({color: colour}) : chain.unsetHighlight()).run(); }} /></div>
  {@render tool("para.align.left")}
  {@render tool("para.align.center")}
  {@render tool("para.align.right")}
  {@render tool("para.align.justify")}
  {@render tool("para.bullets")}
  {@render tool("para.numbers")}
  {@render tool("para.tasks")}
  <div class="bar-slot sq-1"><Menu label="Paragraph" icon="mdi:format-line-spacing" squares={8} items={menuItems(FORMAT_MENUS.paragraph, context)} /></div>
  {@render tool("insert.link")}
  {@render tool("insert.image")}
  {@render tool("insert.table")}
  {@render tool("insert.footnote")}
  <div class="bar-fill"></div>
  <div class="bar-slot sq-1"><Menu label="Table tools" icon="mdi:table-edit" squares={9} disabled={!context.inTable} items={menuItems(FORMAT_MENUS.table, context)} /></div>
  <div class="bar-slot sq-1"><Menu label="Picture tools" icon="mdi:image-edit-outline" squares={9} disabled={!context.picture} items={menuItems(FORMAT_MENUS.picture, context)} /></div>
  <div class="bar-slot sq-1"><Menu label="Style set" icon="mdi:palette-swatch-outline" squares={7} items={menuItems(FORMAT_MENUS.styleSet, context)} /></div>
</div>

<style>
  /* a long list shows sixteen rows, then scrolls. Set on the dropdown itself: its own rule would win over a value set on the slot around it */
  .long-list :global(.dd) { --dd-menu-max-height: calc(16 * var(--menu-row-height)); }
</style>
