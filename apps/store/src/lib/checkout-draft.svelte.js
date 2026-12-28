/**
 * The checkout form while the shopper moves between the cart and checkout steps. Kept in memory only (never saved):
 * a demo needs no stored addresses.
 */
export const checkout = $state({step: 0, contact: {name: "", email: "", address: "", city: "", postcode: "", note: ""}});
