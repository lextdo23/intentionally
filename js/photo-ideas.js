// What to photograph, one quiet line above the camera's shutter (alex 2026-12-01, thread "Add tutorial steps for new
// features"). The photo is a picture of the day, not proof of the card: on a card with nothing to photograph (a text,
// some writing, breathing) the line says what to take instead, and every other card gets one too (alex: "i want a line
// on it as well"). Each card is sorted into one kind; a new card needs a kind here (tests/photo-ideas.test.cjs checks).
// Own and library cards, and anything not listed, get "Anything from today".
export const KINDS = {
  talk: "Where you were when you talked",
  message: "Where you were when you sent it",
  write: "Your page, or where you sat to write",
  calm: "What you looked at while you rested",
  phone: "What you did instead",
  plan: "Something you're looking forward to",
  feel: "Something that looks like how you feel",
  place: "Where you are",
  together: "Where you were together",
  food: "What's on the table",
  move: "Where you moved today",
  made: "What you made",
  saw: "What you noticed",
  absorb: "What you got lost in",
  thing: "The thing itself",
  desk: "Where you worked",
};
export const ANY = "Anything from today";

// kind -> live card numbers (js/cards-data.js).
const BY_KIND = {
  talk: [1, 2, 8, 12, 13, 19, 22, 31, 370, 574, 577, 38, 48, 49, 372, 373, 376, 63, 77, 78, 379, 384, 386, 392, 419, 438, 492, 501, 513, 517, 518, 525, 527],
  message: [9, 10, 14, 27, 29, 369, 37, 44, 371, 588, 66, 67, 89, 381, 382, 383, 397, 400, 502, 519, 533],
  write: [58, 70, 76, 83, 380, 387, 404, 564, 411, 412, 413, 414, 416, 421, 429, 430, 432, 434, 435, 436, 439, 440, 441, 443, 444, 445, 446, 448, 451, 452, 567,
    469, 470, 471, 472, 474, 478, 498, 499, 507, 508, 509, 512, 514, 516, 521, 522, 524, 528, 569, 552, 553],
  calm: [41, 374, 166, 167, 173, 181, 183, 189, 402, 406, 570, 410, 442, 581, 487, 503, 497],
  phone: [71, 175, 182, 405, 407, 408, 409, 422, 424, 425, 426, 427, 428, 500, 557, 559, 560, 561, 562],
  plan: [30, 32, 33, 59, 60, 377, 88, 124, 141, 461, 388, 390, 398, 399, 437, 505, 523, 529, 530, 531, 534, 536, 540, 542, 543, 563],
  feel: [39, 40, 385, 415, 417, 418, 420, 433, 447, 449, 450, 580, 473, 491, 511, 549, 583],
  place: [185, 15, 16, 17, 26, 80, 91, 130, 179, 180, 389, 391, 393, 395, 396, 401, 566, 423, 431, 565, 475, 480, 482, 488, 489, 493, 496, 568, 585],
  together: [6, 18, 20, 25, 368, 45, 65, 87, 378, 587, 554],
  food: [46, 57, 64, 186, 394, 490, 556],
  move: [122, 128, 131, 133, 134, 135, 136, 143, 453, 454, 455, 456, 457, 458, 459, 460, 462, 463, 464, 465, 466, 467, 573, 579, 375, 403, 572, 504],
  made: [576, 575, 538, 546, 547, 548, 550, 551, 558, 578],
  saw: [582, 476, 477, 479, 481, 483, 484, 485, 486, 586, 545, 571],
  absorb: [72, 84, 184, 187, 535, 537, 539, 541, 544, 555],
  thing: [495, 43, 54, 55, 468, 494],
  desk: [506, 510, 515, 520, 526, 532, 584, 589],
};
const OF = new Map();
for (const [kind, ids] of Object.entries(BY_KIND)) for (const id of ids) OF.set(id, kind);
export const kindOf = (id) => OF.get(id) || null;
export const lineFor = (id) => KINDS[OF.get(id)] || ANY;
export const listed = () => [...OF.keys()];
