<script>
  import { timer, toggleTimer, resetTimer, addMinute, setTimerMinutes, fmt } from './timer.svelte.js';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';
  const pct = $derived(timer.total ? (timer.remaining / timer.total) * 100 : 0);
</script>

<div class={{ timer: true, run: timer.running, fin: timer.finished }} role="group" aria-label="Timer">
  <Icon name="clock" size={16} />
  <span class="t" data-testid="timer-text" aria-live="off">{fmt(timer.remaining)}</span>
  <button class="b" title="Start or pause the timer (T)" aria-label={timer.running ? 'Pause timer' : 'Start timer'} data-testid="timer-toggle" onclick={toggleTimer}><Icon name={timer.running ? 'pause' : 'play'} size={15} /></button>
  <button class="b" title="Add one minute" aria-label="Add one minute" data-testid="timer-plus" onclick={addMinute}><Icon name="plus" size={15} /></button>
  <button class="b" title="Reset timer" aria-label="Reset timer" onclick={resetTimer}><Icon name="reset" size={15} /></button>
  <Menu
    iconOnly
    small
    icon="down"
    title="Choose timer length"
    items={[1, 3, 5, 10, 15].map((m) => ({ label: m + ' minute' + (m > 1 ? 's' : ''), run: () => setTimerMinutes(m) }))}
  />
  <span class="bar" style="width:{pct}%"></span>
</div>

<style>
  .timer {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px 5px 10px;
    border: 1px solid var(--line);
    background: var(--panel);
    border-radius: 12px;
    overflow: hidden;
  }
  .t {
    font: 700 1.05rem ui-monospace, 'SFMono-Regular', Menlo, monospace;
    min-width: 3.4ch;
  }
  .b {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink);
    cursor: pointer;
  }
  .b:hover {
    background: var(--hover);
  }
  .bar {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    background: var(--c-teal);
    transition: width 0.3s linear;
  }
  .run .bar {
    background: var(--c-green);
  }
  .fin {
    border-color: var(--c-red);
  }
  .fin .t {
    color: var(--c-red);
  }
</style>
