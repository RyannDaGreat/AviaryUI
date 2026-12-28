<!-- Controls and a short guide. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";
  import {ACTIONS, bindingLabel} from "../game/input.js";
  let {bindings, onclose} = $props();
  let modal;
  onMount(() => modal.open());
  export const close = () => modal.close();
  const GUIDE = [
    ["Dig", "Hold the mine button on a block. Each tool digs faster; ores need a stronger pickaxe."],
    ["Craft", "Open the pack, use Craft. Benches, furnaces and forges work when you stand near them."],
    ["Sprint", "Tap W twice and hold it, or hold R (you can change the key in Settings). Sprinting stops when you let go of W, hit a wall or get too hungry."],
    ["R, in context", "R does what fits the moment. With a chest, crate or urn open it takes everything into your pack (if the pack fills up it stops and says so). With a gun in your hand it reloads (Sneak and R picks the next ammo). With a wand or staff in your hand it picks the next spell (Sneak and R the one before). Otherwise it is Sprint. X still reloads. Shift+R over an item in an open chest shows how to make it."],
    ["Camera", "Press F5 or V to see yourself: third person from behind, third person from the front, then back to first person. The camera stops at walls. You can also pick the view in Settings."],
    ["Hang glider", "A rigid wing, made at the bench from planks, sticks, fluff and rope. Hold it and right click: the wing is up, and it opens when you step off a ramp or a cliff and fall a couple of blocks. It flies faster than the leaf glider but falls steeper. Look down to speed up and look up to climb and slow down; A and D bank and turn. Go too slow, or look too high, and the wing stalls and drops until it has speed again: look down. Warm air rises in columns by day, and the wing climbs in them. Shift folds it. Racks of hang gliders stand at the top of the big mountain, beside a launch ramp."],
    ["Submarine", "Make it at the bench from iron, copper, glass, a lantern and a Ship Helm. Hold it, aim at deep water (about 6 blocks) and right click to set it afloat. Right click any part of the hull to climb in. W and S drive, A and D turn, Space rises, Shift dives, and it holds its depth when you let go of the keys. You look out through the glass. The air tank lasts 5 minutes under water and refills at the surface; when it is empty the ballast blows and the submarine floats up by itself. Right click lets go and you climb out on top. Sneak and right click the hull to pack it up."],
    ["Toboggan", "A long sled with two seats, made at the bench from planks, sticks and rope. Put it on the ground and right click it to sit in front. A dog or tamed wolf that is following you hops on behind and hops off when you do. It slides like a sled but steers slower."],
    ["Leaf glider", "Put the Leaf Glider in the chest slot of the pack to wear it on your back. Press Space again while you fall to open the wings. Look down to gain speed and look up to climb and slow down; turning banks the view. Landing, water, a ladder, a wall or Shift folds the wings. A Firework Rocket used while gliding gives a boost."],
    ["Chat and commands", "Press T or / to type. A line that starts with / is a command: /creative, /survival, /spectator, /time set noon, /tp x y z, /give item count. /help lists them all. Tab completes a name, Up and Down bring back earlier lines."],
    ["Warp", "Press J, use the Warp button in the top bar, or type /warp. One search finds every place in the world (cities, the mall, towns, castles, the Cinderlands, caves, sky islands, scenes, the Danger zones) and, online, every player. Pick a place to go to the nearest one. Online, Go to goes next to a player and Bring here asks them to come to you: they move after 3 seconds unless they type /stay. Commands: /warp cinder, /tp Moss, /bring Moss, /bringme auto|ask|off sets who may bring you (ask makes you type /accept). A place in another world (an Age, the Moon) ends online play first and asks you before it does."],
    ["Play online", "Play online (title screen, or World > Play online) puts you in one shared world with everyone else who plays. Your browser keeps its own copy of the changes and swaps them with the players you meet, so the world spreads from player to player; there is no server. The dialog shows who is here and how far away, with a Go button for each, and says when you last synced. In chat: /players lists everyone, /msg name text whispers, /tp name goes to a player. The time follows the clock, so /time cannot set it. If nobody else is online you keep playing on your newest copy and your changes spread when someone connects. Nothing is checked, so anyone can change anything. It needs the https page; offline play does not."],
    ["Music", "The music follows the place, the time, the weather and danger. A Music Box records the music of the place where you use it and plays it on repeat. Right click it again to wipe it. Settings has the music frequency."],
    ["Fly", "In creative mode, tap Space twice to fly. Shift goes down."],
    ["Spectator mode", "N, /spectator or the mode button: fly through anything and look around without touching the world. Forward goes where you look, Space and Shift go up and down, the mouse wheel sets the speed, Sprint triples it. Nothing can hurt you and creatures do not notice you. N again, /survival or /creative brings you back."],
    ["Photo mode", "F2 or /photo. The interface hides, you fly like a spectator, and the background blurs. The blur is sharp on whatever the crosshair points at. [ and ] change the blur, and 0 turns it off. Enter saves the picture as a PNG file. Press F2 again to leave."],
    ["Passport", "The Field Guide in the pack has a Passport page. Every region you walk into gets a stamp with its name, its biome and the day. Regions of every size count, from a huge one down to a small glade."],
    ["Performance report", "F4 or /perfreport copies a report with your frame time, draw calls, place and graphics card, to paste to us. /perfreport save downloads it as a text file."],
    ["Buddy jobs", "Right click your Buddy with an empty hand to give it a job. Haul carries items lying near its post to a crate, Guard keeps watch and fights what comes near, Farm picks ripe crops and plants them again, Fetch brings you items lying near you. Haul, Guard and Farm work where your Buddy stands now. Its card shows what it is doing. Sneak and right click makes it wait or follow."],
    ["Gnomes","Gnomes trade brass coins. Use the place button on one."],
    ["Guns", "Guns fire with the mine button and take ammo from your pack."],
    ["Warped noise", "P shows the world as random noise that moves with every pixel and stays stuck to it (the method of the paper Infinite-Resolution Integral Noise Warping). Shift+P opens its options: plain noise, noise over the picture, a black and white dither, the motion of every pixel, or a starfield, and red and cyan glasses."],
    ["Magic", "Hold a wand or a staff and press the right button to cast the spell in the selected slot. R picks the next spell; hold Y for a wheel of the spells. Casting costs Mana (the blue bar above your health), which comes back when you rest; Glow Dust in your hand and Mana Potions refill it. A spell that costs too much fizzles and costs nothing; sneak while casting a small spell to push it, and you are slowed for a moment. Learn spells from spellbooks (read to the last page, press Learn), then put them in the slots of your wand or staff in the pack, Spells tab. In creative mode Mana is unlimited and every spell is known."],
    ["Gadgets", "Reel Hook pulls you to a block. Zip Handle links two Zip Posts. Bridge Roll and Glimmer Wand lay a bridge ahead of you."],
  ];
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close" {onclose}>
  <div class="section-title">Controls</div>
  <div class="keys-grid">
    {#each ACTIONS.filter(a => !a.id.startsWith("slot")) as a}<div class="key-row"><span>{a.label}</span><KeyCombo keys={[bindingLabel(bindings[a.id])]} /></div>{/each}
    <div class="key-row"><span>Hotbar</span><KeyCombo keys={["1 to 9", "wheel"]} /></div>
    <div class="key-row"><span>Warped noise view</span><KeyCombo keys={["P"]} /></div>
    <div class="key-row"><span>Warped noise options</span><KeyCombo keys={["Shift", "P"]} /></div>
  </div>
  <div class="section-title">Guide</div>
  {#each GUIDE as [title, text]}<p><strong>{title}.</strong> {text}</p>{/each}
</Modal>
