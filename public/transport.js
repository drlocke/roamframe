/** The catalogue of everything that can travel along a route. Pure data without
 * any drawing, so the journey model can validate against it; the artwork lives
 * in vehicles.js.
 *
 * A travel mode comes from the recording (see `travelModes` in model.js). Each
 * mode is drawn by one vehicle, which the film's settings choose. `"car"` in a
 * mode's setting means the journey's own car (`settings.vehicle`). */

const vehicle = (mode, name) => Object.freeze({ mode, name });

export const VEHICLES = Object.freeze({
  bmw: vehicle("drive", "BMW M3 Touring"),
  porsche: vehicle("drive", "Porsche 911"),
  defender: vehicle("drive", "Land Rover Defender"),
  hatchback: vehicle("drive", "Small hatchback"),
  sedan: vehicle("drive", "Saloon car"),
  suv: vehicle("drive", "Family SUV"),
  electric: vehicle("drive", "Electric crossover"),
  convertible: vehicle("drive", "Convertible"),
  classic: vehicle("drive", "Classic car"),
  pickup: vehicle("drive", "Pick-up"),
  van: vehicle("drive", "Camper van"),
  motorhome: vehicle("drive", "Motorhome"),
  motorcycle: vehicle("motorcycle", "Motorcycle"),
  coach: vehicle("bus", "Coach"),
  bicycle: vehicle("cycle", "Bicycle"),
  walker: vehicle("walk", "Walker"),
  train: vehicle("rail", "Regional train"),
  highspeed: vehicle("rail", "High-speed train"),
  tram: vehicle("tram", "Tram"),
  ferry: vehicle("boat", "Ferry"),
  sailboat: vehicle("boat", "Sailing boat"),
  airliner: vehicle("flight", "Airliner"),
  propeller: vehicle("flight", "Propeller plane"),
});
export const VEHICLE_IDS = Object.freeze(Object.keys(VEHICLES));

/** Vehicles that can be the journey's own car. */
export const CARS = Object.freeze(
  VEHICLE_IDS.filter((id) => VEHICLES[id].mode === "drive"),
);

/** The setting that chooses the vehicle of each recorded mode other than
 * driving, and the vehicles it offers besides "car". */
export const MODE_VEHICLES = Object.freeze({
  walk: Object.freeze({ setting: "walkVehicle", choices: ["walker"] }),
  cycle: Object.freeze({ setting: "cycleVehicle", choices: ["bicycle"] }),
  motorcycle: Object.freeze({
    setting: "motorcycleVehicle",
    choices: ["motorcycle"],
  }),
  bus: Object.freeze({ setting: "busVehicle", choices: ["coach"] }),
  rail: Object.freeze({
    setting: "railVehicle",
    choices: ["train", "highspeed", "tram"],
  }),
  tram: Object.freeze({
    setting: "tramVehicle",
    choices: ["tram", "train"],
  }),
  boat: Object.freeze({
    setting: "boatVehicle",
    choices: ["ferry", "sailboat"],
  }),
  flight: Object.freeze({
    setting: "flightVehicle",
    choices: ["airliner", "propeller"],
  }),
});

/** Modes that use public roads: a recording gap in them follows roads. */
export const ROAD_MODES = Object.freeze(["drive", "bus", "motorcycle"]);

/** How the line of a section with its own vehicle runs: as its mode suggests,
 * along the recorded points, straight, or as an arc. */
export const SECTION_PATHS = Object.freeze([
  "auto",
  "recorded",
  "straight",
  "arc",
]);

/** The vehicle that draws a recorded mode in a film with these settings. */
export function vehicleForMode(mode, settings) {
  const entry = MODE_VEHICLES[mode];
  if (!entry || settings.autoTransport === false) return settings.vehicle;
  const chosen = settings[entry.setting];
  return !chosen || chosen === "car" ? settings.vehicle : chosen;
}
