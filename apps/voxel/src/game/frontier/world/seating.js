/**
 * Stable seating: who holds which place. A seat is the place a person holds in a town (the field a farmer works, his workplace; the same record can later carry a house or a library): once he holds it
 * nobody moves him, whoever joins, leaves or dies. The old rule (schedule.js rankSlot: the rank of the person's id among the crew, rank % places) re-seated every person above a changed id.
 * Every number here is a count of people or places; nothing invented.
 *
 * Glossary: seat = the index of the place a person holds (0 .. count-1); holder = a person with a seat; newcomer = a person with no seat (or one for a place that no longer exists).
 */

/**
 * Pure function. The seats of `ids` over `count` places, given the seats held before: a person who still has his place keeps it; a newcomer takes the place with the fewest holders (ties: the lowest index),
 * newcomers in the order of their ids, so with no seats held before the result is deterministic and is the spread 0, 1, 2, ... of rankSlot. A person in `previous` who is not in `ids` has left: his place is free.
 *
 * @param {Map<number, number>} previous - person id -> place index held before (may hold ids that left and places that are gone)
 * @param {number[]} ids - the people to seat now
 * @param {number} count - places
 * @returns {Map<number, number>} person id -> place index, for every id in `ids` (empty when there are no places)
 *
 * @example [...seatPeople(new Map(), [4, 9, 2, 7], 2)] // [[4, 1], [9, 1], [2, 0], [7, 0]] (id order 2, 4, 7, 9 -> places 0, 1, 0, 1)
 * @example [...seatPeople(new Map([[2, 0], [4, 1], [7, 0], [9, 1]]), [4, 9, 7], 2)] // [[4, 1], [9, 1], [7, 0]] (2 left: nobody else moves)
 * @example [...seatPeople(new Map([[4, 1], [9, 1], [7, 0]]), [4, 9, 7, 5], 2)] // [[4, 1], [9, 1], [7, 0], [5, 0]] (the newcomer takes the place with fewer holders)
 * @example [...seatPeople(new Map([[1, 0]]), [1, 2], 0)] // []
 */
export function seatPeople(previous, ids, count) {
  const seats = new Map(), held = Array(count).fill(0);
  if (count < 1) return seats;
  for (const id of ids) { const at = previous.get(id); if (Number.isInteger(at) && at >= 0 && at < count) { seats.set(id, at); held[at]++; } }
  for (const id of [...ids].sort((a, b) => a - b)) if (!seats.has(id)) { const at = held.indexOf(Math.min(...held)); seats.set(id, at); held[at]++; }
  return new Map(ids.map(id => [id, seats.get(id)]));
}

/**
 * Pure function. The turn of a person among the holders of his place: his order by id among those who hold the same place (0 for the first), the spot he takes there (a furrow, a bench).
 *
 * @param {Map<number, number>} seats - from seatPeople
 * @param {number} id - a person who holds a seat
 * @returns {number}
 *
 * @example turnAt(new Map([[4, 1], [9, 1], [7, 0], [5, 0]]), 9) // 1 (4 holds place 1 too and has the lower id)
 * @example turnAt(new Map([[4, 1], [9, 1], [7, 0], [5, 0]]), 5) // 0
 */
export const turnAt = (seats, id) => [...seats].filter(([other, at]) => at === seats.get(id) && other < id).length;

/**
 * Pure function. How many people hold a place.
 *
 * @param {Map<number, number>} seats - from seatPeople
 * @param {number} at - place index
 * @returns {number}
 *
 * @example holdersAt(new Map([[4, 1], [9, 1], [7, 0]]), 1) // 2
 */
export const holdersAt = (seats, at) => [...seats.values()].filter(a => a === at).length;
