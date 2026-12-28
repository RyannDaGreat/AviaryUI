/**
 * Carjacking (owner R267: "make city cars carjackable too"). A street car of the lanes (traffic.js) is a drawn driver and a pose copied from the lane network: no health, no controls. When the
 * player right clicks it, presses C beside it, or shoots it, it leaves the lanes and becomes a real `car` vehicle (models.js VEHICLES.car, the same drive.js code as the jeep) at the same place,
 * heading and speed; the driver steps out alive and runs from the car (no harm, no gore: it is an ordinary gnome from then on). The player takes the wheel, except when a shot scared the driver
 * out: then the car stays, empty, for you to take. Other cars keep to their lanes and stop for a parked or driven car on the street (traffic.js `obstacles`).
 */
import {ejectCrew} from "./seats.js";
import {SEATS} from "./seatdata.js";
import {carPalette} from "./models.js";
import {yawOf} from "./lanes.js";

/** A driver that jumped out runs from the car for this many seconds (mobs.js `fleeTimer`; the same as a creature that was hit). */
export const DRIVER_RUN_SECONDS = 6;
/** The creature a street car's driver becomes. */
export const DRIVER_KIND = "gnome";

/**
 * Pure function. The pose of a lane car as a vehicle's state: the middle of its footprint at floor level, the heading and the speed it was driving.
 *
 * @param {{x: number, z: number, hx: number, hz: number, speed: number}} car - a lane car @param {number} floorY - height of the car's floor
 * @returns {{centre: number[], yaw: number, speed: number}}
 * @example carPose({x: 10, z: 20, hx: 0, hz: -1, speed: 6}, 65) // {centre: [10, 65, 20], yaw: 0, speed: 6}
 */
export const carPose = (car, floorY) => ({centre: [car.x, floorY, car.z], yaw: yawOf(car.hx, car.hz), speed: car.speed});

/**
 * Command. Takes a street car out of the lanes and puts a drivable car in its place. The driver (if the car had a figure at the wheel) steps out as a gnome and runs.
 * Mutates the traffic lists, the assemblies and the creature list.
 *
 * @param {object} g - the game
 * @param {object} asm - a street car assembly (`kind` "traffic_car", `look` set by traffic.js build)
 * @returns {object|null} the new vehicle assembly, or null when the car is no longer on the streets
 */
export function jackCar(g, asm) {
  const traffic = g.military.vehicles.traffic, car = traffic.cars.find(c => c.asm === asm);
  if (!car) return null;
  const {centre, yaw, speed} = carPose(car, asm.pos[1]), {style, colour, taxi} = asm.look;
  if (asm.seatState) { // a car with a driver figure behind the glass: that gnome steps out (a van or a truck has no figure drawn, but somebody drives it too)
    asm.controller.crewShown = 1;
  } else asm.seatState = {seats: SEATS.car};
  const driver = ejectCrew(asm, g, {kind: DRIVER_KIND, count: 1})[0];
  Object.assign(driver, {fleeTimer: DRIVER_RUN_SECONDS, fleeFrom: {x: centre[0], z: centre[2]}});
  traffic.release(car);
  return g.military.vehicles.spawn("car", centre, yaw, carPalette(style, colour, taxi), undefined, {speed});
}
