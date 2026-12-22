/*
 * BUNKER — who sits behind each profession. One 3D person per profession id (assets/chars3d).
 * sex and age describe the face and body as built in assets/src/chars3d/cast.py, so the
 * biology card the engine deals never contradicts the person on screen.
 *   sex: "m" | "f"      exact
 *   age: [from, to]     ages this face can pass for
 * The keys are the profession ids of content/deck.js and the file names in assets/chars3d/cast.
 *   as: another id      this profession is played by the person of that one (same clothes, same things on the table),
 *                       so the two are never dealt at the same table
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.BUNKER_PEOPLE = factory();
})(typeof window !== "undefined" ? window : globalThis, function () {
return {
  surgeon:       { sex:"m", age:[36, 52] },
  nurse:         { sex:"f", age:[26, 40] },
  vet:           { sex:"f", age:[24, 36] },
  dentist:       { sex:"m", age:[28, 42] },
  pharmacist:    { sex:"f", age:[56, 72] },
  psychologist:  { sex:"m", age:[34, 48] },
  electrician:   { sex:"m", age:[27, 42] },
  plumber:       { sex:"m", age:[38, 55] },
  civileng:      { sex:"f", age:[27, 40] },
  mecheng:       { sex:"m", age:[19, 24] },
  locksmith:     { sex:"m", age:[70, 85] },
  tailor:        { sex:"f", age:[34, 50] },
  farmer:        { sex:"m", age:[50, 68] },
  chef:          { sex:"m", age:[34, 50] },
  butcher:       { sex:"m", age:[40, 56] },
  baker:         { sex:"f", age:[36, 54] },
  beekeeper:     { sex:"m", age:[64, 82] },
  hunter:        { sex:"m", age:[42, 60] },
  soldier:       { sex:"f", age:[21, 34] },
  police:        { sex:"m", age:[32, 48] },
  guard:         { sex:"m", age:[52, 66] },
  chemist:       { sex:"f", age:[23, 35] },
  biologist:     { sex:"m", age:[26, 40] },
  physicist:     { sex:"m", age:[62, 80] },
  developer:     { sex:"f", age:[22, 34] },
  teacher:       { sex:"f", age:[44, 60] },
  comedian:      { sex:"m", age:[30, 46] },
  tamada:        { sex:"m", age:[42, 58] },
  bartender:     { sex:"f", age:[22, 34] },
  influencer:    { sex:"f", age:[18, 27] },
  crypto:        { sex:"m", age:[21, 33] },
  lawyer:        { sex:"f", age:[28, 42] },
  politician:    { sex:"m", age:[50, 66] },
  taxi:          { sex:"m", age:[42, 60] },
  archaeologist: { sex:"f", age:[30, 46] },
  pilot:         { sex:"f", age:[28, 42] },

  teahouse:      { as:"tamada",       sex:"m", age:[42, 58] }, // skullcap, robe and teapot
  market:        { as:"farmer",       sex:"m", age:[50, 68] }, // pumpkin and carrots
  nurserycook:   { as:"baker",        sex:"f", age:[36, 54] }, // headscarf and apron
  midwife:       { as:"nurse",        sex:"f", age:[28, 40] },
  healer:        { as:"beekeeper",    sex:"m", age:[66, 80] }, // white beard and honey
  mechanic:      { as:"mecheng",      sex:"m", age:[20, 24] }, // the cogwheel
  builder:       { as:"electrician",  sex:"m", age:[28, 42] }, // helmet and cable
  crane:         { as:"civileng",     sex:"f", age:[27, 40] }, // helmet and safety vest
  callcentre:    { as:"developer",    sex:"f", age:[22, 34] }, // headphones and laptop
  bouncer:       { as:"crypto",       sex:"m", age:[23, 33] }, // sunglasses and a gold chain
  shepherd:      { as:"hunter",       sex:"m", age:[42, 60] }, // fur hat and lantern
  singer:        { as:"comedian",     sex:"m", age:[30, 46] }, // pink jacket and microphone
  forecaster:    { as:"politician",   sex:"m", age:[50, 66] }, // suit and microphones
  matchmaker:    { as:"tailor",       sex:"f", age:[36, 50] }  // silk dress
};
});
