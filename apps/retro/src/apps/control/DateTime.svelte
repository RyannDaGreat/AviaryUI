<!--
  Date & Time: a calendar of this month (today marked) and an analog clock, plus the 24-hour setting.
  The simulated system reads the real clock, so the time itself is not editable.
-->
<script>
  let {os, win, draft = $bindable(), onchange} = $props();

  const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
  const now = $derived(os.now);

  /**
   * Pure function. Calendar cells for a month: leading blanks (null) then day numbers.
   *
   * Examples:
   *   monthCells(2026, 11).slice(0, 3) // [null, null, 1]   (1 December 2026 is a Tuesday)
   *   monthCells(2026, 1).length       // 28                  (February 2026 starts on a Sunday)
   */
  function monthCells(year, month) {
    const first = new Date(year, month, 1).getDay(), days = new Date(year, month + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({length: days}, (_, i) => i + 1)];
  }

  /** Pure function. End point of a clock hand. Example: hand(0, 10).x // 50 */
  function hand(turn, length) {
    const angle = turn * Math.PI * 2 - Math.PI / 2;
    return {x: 50 + Math.cos(angle) * length, y: 50 + Math.sin(angle) * length};
  }

  const hourHand = $derived(hand(((now.getHours() % 12) + now.getMinutes() / 60) / 12, 24));
  const minuteHand = $derived(hand((now.getMinutes() + now.getSeconds() / 60) / 60, 34));
  const secondHand = $derived(hand(now.getSeconds() / 60, 38));
</script>

<div class="datetime">
  <div class="row">
    <fieldset class="r-group">
      <legend>{now.toLocaleDateString([], {month: "long", year: "numeric"})}</legend>
      <div class="calendar r-sunken">
        {#each WEEKDAYS as day}<span class="head">{day}</span>{/each}
        {#each monthCells(now.getFullYear(), now.getMonth()) as day}<span class={["day", {today: day === now.getDate()}]}>{day ?? ""}</span>{/each}
      </div>
    </fieldset>
    <fieldset class="r-group">
      <legend>Time</legend>
      <svg class="clock" viewBox="0 0 100 100" aria-label="Clock">
        <circle cx="50" cy="50" r="46" fill="var(--r-window)" stroke="var(--r-dark)" stroke-width="2" />
        {#each {length: 12} as _, i}{const tick = $derived(hand(i / 12, 40))}<circle cx={tick.x} cy={tick.y} r={i % 3 ? 1.2 : 2.2} fill="var(--r-window-text)" />{/each}
        <line x1="50" y1="50" x2={hourHand.x} y2={hourHand.y} stroke="var(--r-window-text)" stroke-width="4" stroke-linecap="round" />
        <line x1="50" y1="50" x2={minuteHand.x} y2={minuteHand.y} stroke="var(--r-window-text)" stroke-width="2.5" stroke-linecap="round" />
        <line x1="50" y1="50" x2={secondHand.x} y2={secondHand.y} stroke="#c00000" stroke-width="1" />
      </svg>
      <div class="digital r-sunken">{now.toLocaleTimeString([], {hour12: !draft.clock24})}</div>
    </fieldset>
  </div>
  <label class="r-check"><input type="checkbox" checked={draft.clock24} onchange={event => { draft.clock24 = event.currentTarget.checked; onchange?.(); }} />Use a 24-hour clock</label>
</div>

<style>
  .datetime { --gap: 8px; --cell: 22px; --clock: 110px; display: flex; flex-direction: column; gap: var(--gap); }
  .row { display: flex; gap: var(--gap); align-items: flex-start; }
  .calendar { display: grid; grid-template-columns: repeat(7, var(--cell)); }
  .head { text-align: center; font-weight: var(--r-font-bold); }
  .day { text-align: center; line-height: var(--cell); }
  .today { background: var(--r-select); color: var(--r-select-text); }
  .clock { width: var(--clock); height: var(--clock); display: block; }
  .digital { text-align: center; margin-top: var(--gap); }
</style>
