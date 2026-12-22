"""Good Company: sincere hosts, difficult companions. Original characters, played completely straight."""
LOOK = ("Homemade instructional video shot on a cheap consumer camcorder around 2009, live action, soft flat room light, slightly dull colour, plain video texture. "
        "One continuous shot, fixed view, camera absolutely motionless, medium shot from the waist up behind a table, face large and clear, host centred and looking into the lens. "
        "Calm, warm, completely sincere performance with no winking or smirking. Close clear voice, quiet room tone. No music, no text, no titles, no cuts. ")
SHOTS = {
 "turtle": dict(scene=LOOK + "Dale, a slim soft-spoken man of about seventy with thin white hair, large square glasses and a mustard cardigan over a buttoned shirt, stands in a wood-panelled den. "
   "On the table on a folded blue bath towel sits a big old snapping turtle with a rough dark shell, alive and barely moving. A hand-cut felt banner of green leaves is pinned to the panelling.",
   beats=[('Dale rests one hand gently on the shell, looks into the lens and says warmly: "A turtle can hold a grudge for ninety years."', 9),
          ("Dale is silent, mouth closed. He slowly looks down at the turtle. The turtle slowly turns its head away from him.", 4),
          ('Dale looks back into the lens and says quietly: "And she has."', 6)]),
 "goose": dict(scene=LOOK + "Bev, a sturdy woman in her sixties with a long grey braid over one shoulder, a weathered friendly face and a faded denim work shirt, sits at a folding table in a tidy garage. "
   "A large live white goose with an orange beak stands on the table close beside her, looking around. Behind them is a pegboard of tools decorated with paper flowers.",
   beats=[('Bev looks into the lens and says gently, like a nurse: "Never discuss your divorce in front of the goose."', 9),
          ("Bev is silent, mouth closed. The goose turns its head and stares at her. She glances at the goose.", 4),
          ('Bev looks back into the lens and says softly: "She took his side."', 6)]),
 "cloud": dict(scene=LOOK + "Walter, a big gentle man in his fifties with a bald head, a trimmed grey beard and a pale green knitted sweater vest, stands in a small laundry room with yellow wallpaper. "
   "On the table is a white plastic laundry basket lined with a baby blanket. Inside the basket floats a small dark grey storm cloud the size of a cat, soft and slowly churning, spilling a little over the rim.",
   beats=[('Walter cups his hands around the small cloud, looks into the lens and says tenderly: "When your cloud gets fussy, don\'t shush it. Just hold it."', 10),
          ("Walter is silent, mouth closed. The little cloud flickers with tiny lightning inside and gives a low soft rumble of thunder. He pats it.", 5),
          ('Walter smiles down at the cloud and murmurs: "There we go."', 4)]),
}

# Second pass: first takes looked like cinema, hosts smiled over the pause, and the turtle had no visible head.
PLAIN = ("Amateur home video from 2009 filmed on a cheap camcorder, live action. Bright flat overhead room light, everything evenly lit, pale washed-out colour, slightly overexposed, "
         "deep focus, ordinary and unglamorous. One continuous shot, fixed view, camera absolutely motionless, medium shot from the waist up behind a table, host looking into the lens. "
         "Dry, serious, matter-of-fact performance, neutral unsmiling face, like a nurse giving instructions. Close clear voice, quiet room tone. No music, no text, no titles, no cuts. ")
SHOTS["turtle2"] = dict(scene=PLAIN + "Dale, a slim soft-spoken man of about seventy with thin white hair, large square glasses and a mustard cardigan over a buttoned shirt, stands in front of a plain cream wall with a crooked banner of green felt leaves. "
   "On the table on a folded blue bath towel sits a large live tortoise facing the camera, its long wrinkled neck stretched out and its head raised high, eyes open, clearly visible in front of the shell.",
   beats=[('Dale rests one hand on the shell, looks into the lens and says seriously: "A tortoise can hold a grudge for ninety years."', 9),
          ("Dale is silent, mouth closed, not smiling. He looks down at the tortoise. The tortoise slowly turns its raised head away from him.", 4),
          ('Dale looks back into the lens, unsmiling, and says quietly: "And she has."', 6)])
SHOTS["goose2"] = dict(scene=PLAIN + SHOTS["goose"]["scene"][len(LOOK):].replace("a weathered friendly face", "a weathered face"),
   beats=[('Bev looks into the lens and says seriously, like a nurse: "Never discuss your divorce in front of the goose."', 9),
          ("Bev is silent, mouth closed, not smiling. The goose turns its head and stares at her. She glances sideways at the goose.", 4),
          ('Bev looks back into the lens, unsmiling, and says quietly: "She took his side."', 6)])

# Handheld. The camera operator is a friend with a borrowed camcorder: too close, late, bored, breathing.
HAND = ("Raw home VHS camcorder footage from 1996, live action, shot handheld by a careless friend who is standing too close. The camera shakes, sways and drifts constantly, "
        "framing is crooked and sloppy, heads get cut off, the zoom lurches in and out, autofocus hunts and goes soft. Ugly, cheap, real, unposed, found tape. "
        "Muffled camcorder microphone, wind and handling noise, the operator breathing. No music, no text, no cuts. ")
SHOTS["goose-night"] = dict(size=(512, 384), scene=HAND + "Pitch black night on a cracked suburban driveway. The only light is the harsh white lamp on top of the camcorder, blowing out whatever is close and falling off to black. "
   "Bev, a sturdy woman in her sixties with a long grey braid and a dirty denim work shirt, sits on an overturned milk crate with a big live white goose standing against her knee, its eyes shining in the lamp. A dented garage door behind them.",
   beats=[('The camera staggers in toward her face. Bev squints into the lamp and says flatly in a gravelly voice: "Never discuss your divorce in front of the goose."', 9),
          ("Bev is silent, mouth closed, staring. The camera whips clumsily down and zooms in too close on the goose, which stares straight into the light.", 5),
          ('The camera swings back up to Bev, out of focus. She mutters flatly: "She took his side."', 5)])
SHOTS["tortoise-lot"] = dict(size=(512, 384), scene=HAND + "Overcast grey afternoon behind a run-down strip mall, wet asphalt, dumpsters, a chain-link fence. Wide-angle lens held low like a skate video, edges bulging. "
   "Dale, a skinny man of about seventy with thin white hair, big square glasses and a stained mustard cardigan, walks fast across the asphalt carrying a large live tortoise in both arms, its legs paddling and its head stretched out.",
   beats=[('The camera jogs backwards in front of Dale, bouncing hard. Dale keeps walking and says to the camera, out of breath: "A tortoise can hold a grudge for ninety years."', 9),
          ("Dale stops walking and is silent. The camera stumbles in close on the tortoise's wrinkled face. The tortoise slowly blinks.", 5),
          ('The camera tilts crookedly up to Dale. He says flatly: "And she has."', 5)])

# Creepy branch of goose-night: same driveway and lamp, a raccoon, one phrase worn down to nothing.
NIGHT = (HAND + "Pitch black night on a cracked suburban driveway. The only light is the harsh white lamp on top of the camcorder, blowing out whatever is close and falling off to black. "
   "A woman in her late sixties with a long messy grey braid, a deeply lined face and a dirty denim work shirt sits on an overturned milk crate, holding a live raccoon tight against her chest with both arms. "
   "The raccoon is calm and still, its eyes shining bright in the lamp. A dented garage door behind them. She rocks very slightly, eyes wide and fixed, never blinking, never smiling. Crickets far away. ")
SHOTS["raccoon-words"] = dict(size=(512, 384), scene=NIGHT,
   beats=[('The camera creeps unsteadily toward her. Staring past the camera, she mutters fast under her breath: "He knows the door. He knows the door. He knows the door."', 9),
          ('Closer, her face half out of frame. She keeps muttering the same thing, slurring: "He knows the door. He knows the door. Knows the door."', 8),
          ("She stops abruptly, silent, mouth closed. She and the raccoon both stare straight into the lens. The lamp dims.", 5)])
SHOTS["raccoon-mumble"] = dict(size=(512, 384), scene=NIGHT,
   beats=[("The camera creeps unsteadily toward her. She mumbles the same short nonsense phrase over and over in a low hoarse whisper, indecipherable, not a real language, lips barely moving.", 9),
          ("Closer, her face half out of frame. The same indecipherable mumbled phrase loops again and again, faster, like a prayer, whispered into the raccoon's ear.", 8),
          ("She stops abruptly, silent, mouth closed. She and the raccoon both stare straight into the lens. The lamp dims.", 5)])

# Whispered prompts came back silent, so the voice is made first and LTX performs to it (a2v). Opens on a frame of raccoon-words-1994.
SHOTS["raccoon-voice"] = dict(size=(512, 384), frames=169, audio="data/mixes/good-company/voice/mutter.wav", image="data/mixes/good-company/voice/raccoon-start.png",
   scene=NIGHT.replace("The only light is the harsh white lamp on top of the camcorder, blowing out whatever is close and falling off to black.", "The only light is the headlamp strapped to her forehead, glaring into the lens, falling off to black.")
   + "She mutters the same phrase over and over, fast and slurred, her lips and jaw moving constantly with every word, eyes fixed on nothing. The camera creeps unsteadily closer to her face. At the very end she stops, mouth closed, and stares straight into the lens.",
   beats=[])

# The voice belongs to whoever is filming. She and the raccoon only listen. Opens on the last second of raccoon-voice-1994.
SHOTS["raccoon-behind"] = dict(size=(512, 384), frames=217, audio="data/mixes/good-company/voice/cameraman.wav", image="data/mixes/good-company/voice/behind-start.png",
   scene=HAND + "Pitch black night on a driveway, a garage door behind. Extreme close view of a silent woman in her late sixties with a messy grey braid and a glaring headlamp on her forehead, holding a live raccoon against her chest. "
   "She never speaks. Her lips stay pressed shut the entire time. She stares into the lens, listening, breathing through her nose, and very slowly tilts her head. The raccoon stares into the lens too, ears twitching. "
   "The voice is the unseen man holding the camera, off screen, muttering right beside the microphone. His hands shake, the picture jerks and jostles with his breathing and sways too close to her face, slipping out of focus. "
   "When he stops muttering, the camera goes still and the woman and the raccoon keep staring.",
   beats=[])

# From Colton's Midjourney still: a horned woman holding court with ghouls and a black goat.
SHOTS["court-frame"] = dict(size=(768, 576), image="data/mixes/good-company/stills/court-start.png",
   scene=HAND + "A real night in a dark stone cellar bar, lit by a red lamp and a few candles. A pale woman in her thirties with long black hair, big ribbed black horns and a red laced dress lounges at a crowded table with a glass of dark liquor. "
   "Beside her sit two old ghouls with cracked grey skin. A huge live black goat with long horns stands over her shoulder. Everyone is drunk, bored and at ease. Real skin, real fur, wet eyes. Low murmuring, clinking glass, the goat breathing. ",
   beats=[("The camera sways and jostles as the operator leans in over the table. The woman lazily rolls her head and takes a slow drink. The goat's ear flicks and it chews.", 8),
          ("The camera lurches up too close to the goat's face, losing focus. The goat turns its head and stares straight into the lens.", 5),
          ("The camera drops back down to the woman. Her eyes are open now and she looks straight into the lens, unsmiling.", 6)])
SHOTS["court-real"] = dict(size=(512, 384),
   scene=HAND + "Two in the morning in a cramped wood-panelled basement bar. The only light is the harsh white lamp on top of the camcorder and one bare red bulb, falling off to black. "
   "A pale tired woman in her thirties with long black hair, big ribbed black horns strapped on her head and a cheap red laced dress slumps in a chair at a table covered in beer bottles, holding a glass of dark liquor. "
   "On either side of her sit two silent old men in cracked grey latex ghoul masks and dirty coats. A large live black goat with long curved horns stands on the floor right behind her, eyes shining in the lamp. Low murmuring, clinking bottles, the goat breathing. ",
   beats=[("The camera stumbles in through the dark toward the table and the lamp hits her face, blowing it out white. She squints, annoyed, and takes a slow drink.", 8),
          ("The camera whips sideways, too close to one masked man, who does not move, then finds the goat chewing.", 5),
          ("The camera swings back to the woman, crooked and out of focus. She and the goat both stare straight into the lens.", 6)])

# Seed audition: goose-night cut to 3 seconds with no dialogue. One fixed prompt, many seeds, pick by contact sheet.
SHOTS["goose-audition"] = dict(size=(512, 384), scene=SHOTS["goose-night"]["scene"],
   beats=[("The camera staggers in toward her face. Bev squints into the lamp, silent, mouth closed, unsmiling.", 5),
          ("The camera whips clumsily down and zooms in too close on the goose, which stares straight into the light.", 5)])
