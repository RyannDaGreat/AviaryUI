/**
 * The ribbon tabs, in order. Each component renders one bar's worth of controls as direct children of the ribbon bar
 * (so the kit's bar rules apply): no wrapper element, whole squares, groups split by .ribbon-gap.
 */
import HomeTab from "../ribbon/HomeTab.svelte";
import InsertTab from "../ribbon/InsertTab.svelte";
import DesignTab from "../ribbon/DesignTab.svelte";
import TransitionsTab from "../ribbon/TransitionsTab.svelte";
import AnimationsTab from "../ribbon/AnimationsTab.svelte";
import ShowTab from "../ribbon/ShowTab.svelte";
import ArrangeTab from "../ribbon/ArrangeTab.svelte";
import ViewTab from "../ribbon/ViewTab.svelte";

export const RIBBON_TABS = [
  {id: "home", label: "Home", component: HomeTab},
  {id: "insert", label: "Insert", component: InsertTab},
  {id: "design", label: "Design", component: DesignTab},
  {id: "transitions", label: "Transitions", component: TransitionsTab},
  {id: "animations", label: "Animations", component: AnimationsTab},
  {id: "show", label: "Slide Show", component: ShowTab},
  {id: "arrange", label: "Arrange", component: ArrangeTab},
  {id: "view", label: "View", component: ViewTab},
];
