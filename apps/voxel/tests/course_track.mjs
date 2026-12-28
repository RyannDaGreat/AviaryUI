// The whole Track of a plan's packed course (coasters/plan.js packCourse), for tests that read every sample of a coaster (a plan keeps only the packed form).
import {Track} from "../src/game/rails/track.js";
import {samplesOf} from "../src/game/coasters/plan.js";

/** Query. A Track through all samples of a packed course (the Track spaces its samples again, so it may differ from the course by one sample: a rounding of its length). */
export function trackOfCourse(course, id = "course") {
  const track = new Track({pts: samplesOf(course.P, 0, course.n - 1), ups: samplesOf(course.U, 0, course.n - 1), zones: course.zones, id, flags: {coaster: true, great: true}});
  if (Math.abs(track.n - course.n) > 1) throw new Error(`trackOfCourse: ${track.n} samples, the course has ${course.n}`);
  return track;
}
