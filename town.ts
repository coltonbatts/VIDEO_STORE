import { price, type Model, type Draft } from "./shared.ts";
export const styleName = "Something Is Off — 1992";
export const townStyle =
  "Bellweather, 1992. Early ’90s American small-town TV drama, shot on 35mm and transferred to VHS. Soft highlights, faint color bleed, muted burgundy and forest green. Warm tungsten lamps compete with pale fluorescent light. One slightly off-center shot with an almost imperceptible optical zoom. Hold a beat too long. Sincere, understated performances. Everyone treats the impossible as routine. Give it real weight, shadows and reflections. Low electrical hum, distant ventilation and local room tone. No music, dialogue, horror cues or modern objects.";
export const townModels = [
  "bytedance/seedance-2.0",
  "google/veo-3.1",
  "alibaba/wan-3.0",
];
export function townSetup(models: Model[], compare: boolean) {
  return townModels.slice(0, compare ? 3 : 1).map((model) => {
    const m = models.find((x) => x.id === model);
    const draft: Draft = {
      model,
      prompt: "",
      aspect_ratio: compare ? "16:9" : "4:3",
      resolution: "720p",
      duration: 8,
      generate_audio: true,
    };
    return { draft, cost: m ? price(m, draft) : null };
  });
}
export const tapes = [
  {
    title: "Late Fees",
    place: "Video store",
    prompt:
      "Rainy Tuesday evening inside an independent video store. Behind a wood laminate counter, a clerk in a burgundy polo and gold name badge tips a black VHS cassette over a beige bucket. A steady stream of dark seawater drains from the tape slot. He waits. A woman in a pink windbreaker holds two more wet tapes. A CRT flickers beside an oscillating fan. Slowly zoom toward his blank face as water taps the plastic.",
  },
  {
    title: "Permanent Press",
    place: "Laundromat",
    prompt:
      "At a strip mall laundromat, a man in work boots opens a front-loading dryer. A thick bank of fog rolls out across the linoleum. He holds the door open with his knee and checks his wristwatch as the fog swallows his boots. Film from a plastic chair across the aisle, low enough to see the fog divide around the legs of a laundry cart.",
  },
  {
    title: "Paper or Plastic",
    place: "Supermarket",
    prompt:
      "At a supermarket checkout, a cashier lifts a long strip of moving black conveyor belt and folds it neatly into a brown paper bag. The belt keeps feeding into her hands. A lemon rides toward her on the same strip. Film from behind the next customer's groceries, keeping the belt and the open bag in view.",
  },
  {
    title: "Just a Trim",
    place: "Barbershop",
    prompt:
      "In a neighborhood barbershop, a customer sits under a striped cape with a small patch of green lawn growing on his head. The barber makes one careful pass with electric clippers. A neat pale track appears in the grass and fresh clippings tumble down the cape. Film over the empty chair beside him. The customer keeps reading the sports section.",
  },
  {
    title: "Window Seat",
    place: "City bus",
    prompt:
      "On a city bus stopped at a red light, a woman in a beige coat wipes a circle in the condensation on her window. Through the clear patch, a large silver fish swims past at eye level. The next window still looks out onto a pharmacy parking lot. She rubs a squeak out of the glass with her cuff. Film from the opposite seat with both windows visible.",
  },
  {
    title: "Exact Change",
    place: "Bank",
    prompt:
      "At a bank counter, a teller tips an ordinary copper penny onto the beige laminate. It lands flat and spins like a coin settling down. With every turn it grows wider until it's the size of a dinner plate. The teller slides it toward the customer with two fingers. Film looking down from the customer's side, keeping the chained pen beside the coin for scale.",
  },
  {
    title: "Soft Serve",
    place: "Car wash",
    prompt:
      "At a self-service car wash, a man in a tucked-in polo holds a waffle cone beneath the bristles of a pink foam brush. He squeezes the handle and thick pink soft serve curls into a perfect spiral on the cone. He gives the cone a practiced little twist to finish the peak. Film through the passenger window of a parked car, with beads of water on the glass.",
  },
  {
    title: "Return Slot",
    place: "Library",
    prompt:
      "At a public library desk, a librarian cracks open a thick green hardcover over a shallow tray. A dozen tiny dry autumn leaves flutter out from between the pages. She taps the spine twice to dislodge the last one. Film from the end of the desk, close enough to see the leaves caught in the binding. A patron waits with another green book.",
  },
  {
    title: "Fresh Paint",
    place: "Apartments",
    prompt:
      "In a beige apartment hallway, a maintenance worker rolls a paint roller up the wall. The wet strip reveals a narrow moving view of ocean waves breaking on a beach. A little seawater runs down onto the baseboard. He catches the drip with a rag. Film from an open apartment doorway, keeping the whole strip in frame.",
  },
  {
    title: "Lost and Found",
    place: "School office",
    prompt:
      "At an elementary school office, a secretary pulls a small fluffy cloud from a cardboard box of lost mittens. She shakes it once over a wastebasket. A brief shower rattles into the plastic liner, then stops. She inspects the underside of the cloud for a name tag. Film through the sliding reception window, with the box and basket in view.",
  },
  {
    title: "Closing Time",
    place: "Tennis court",
    prompt:
      "On a municipal tennis court at dusk, a groundskeeper pinches the end of a painted white baseline and peels it up in one long strip. He winds it around his elbow like an extension cord. Bare green court appears where the line used to be. Film through a chain-link fence, following the point where the paint lifts off the ground.",
  },
  {
    title: "The Carpet Department",
    place: "Department store",
    prompt:
      "From behind a rack of winter coats, watch a department store employee kneel on the carpet to measure a customer's shadow with yellow tape. The shadow stretches another foot. He sighs and slides the tape farther. Three customers wait their turn.",
  },
  {
    title: "Vacancy",
    place: "Motel",
    prompt:
      "At the motel desk a woman in a pink windbreaker slides a brass room key across the counter. A tiny square of rain falls steadily over the key alone. The night clerk slides a saucer beneath it without looking up from his crossword. Hold on the rising water.",
  },
  {
    title: "Free Refills",
    place: "Diner",
    prompt:
      "In a roadside diner, a waitress pours black coffee into a white cup. The liquid climbs back up the stream into the pot. She checks the empty cup, turns it upside down and moves on. A man in a burgundy polo keeps buttering his toast. Cutlery clinks in the kitchen.",
  },
];
