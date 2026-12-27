import {
  parseSfz,
  foldToChanter,
  pickRegion,
  playbackRate,
  regionGain,
  CHANTER_LOW,
  CHANTER_HIGH,
  type SfzRegion,
} from "./tenebresSfz";
import {
  sampleUrl,
  loopPoints,
  gainFor,
  SAMPLE_RATE,
} from "./audio/tenebresCornemuse";

const FIXTURE = [
  "<global>",
  "ampeg_release=0.5",
  "loop_mode=loop_continuous",
  "<group>",
  "<region>",
  "lokey=36 hikey=47",
  "pitch_keycenter=43",
  "volume=-11",
  "loop_start=1858 loop_end=106496",
  "sample=samples/drone_G2_1.flac",
  "<group>",
  "lokey=64 hikey=65",
  "pitch_keycenter=65",
  "<region>",
  "tune=40",
  "loop_start=52224 loop_end=166144",
  "sample=samples/F4_31.flac",
  "<group>",
  "seq_length=2",
  "lokey=66 hikey=68",
  "pitch_keycenter=67",
  "<region>",
  "seq_position=1",
  "tune=36",
  "loop_start=73798 loop_end=230772",
  "sample=samples/G4_31.flac",
  "<region>",
  "seq_position=2",
  "tune=39",
  "loop_start=91136 loop_end=241664",
  "sample=samples/G4_32.flac",
].join("\n");

export function runTenebresSfzTests(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, message: string): void => { if (!ok) fails.push(message); };

  const regions = parseSfz(FIXTURE);

  // 1
  check(regions.length === 4, "1a: attendu 4 zones");
  check(regions[0].keycenter === 43, "1b: regions[0].keycenter doit valoir 43");
  check(regions[0].loop === true, "1c: regions[0].loop doit valoir true");
  check(regions[0].loopStart === 1858, "1d: regions[0].loopStart doit valoir 1858");
  check(regions[0].volume === -11, "1e: regions[0].volume doit valoir -11");
  check(regions[0].ampegRelease === 0.5, "1f: regions[0].ampegRelease doit valoir 0.5");

  // 2
  check(regions[1].tune === 40, "2a: regions[1].tune doit valoir 40");
  check(regions[1].lokey === 64, "2b: regions[1].lokey doit valoir 64");
  check(regions[1].hikey === 65, "2c: regions[1].hikey doit valoir 65");
  check(regions[1].keycenter === 65, "2d: regions[1].keycenter doit valoir 65");

  // 3
  const p67a = pickRegion(regions, 67, 0);
  const p67b = pickRegion(regions, 67, 1);
  const p67c = pickRegion(regions, 67, 2);
  check(p67a !== null && p67a.sample.endsWith("G4_31.flac"), "3a: pickRegion(67,0) doit donner G4_31");
  check(p67b !== null && p67b.sample.endsWith("G4_32.flac"), "3b: pickRegion(67,1) doit donner G4_32");
  check(p67c !== null && p67c.sample.endsWith("G4_31.flac"), "3c: pickRegion(67,2) doit redonner G4_31");

  // 4
  const p65 = pickRegion(regions, 65, 0);
  const p40 = pickRegion(regions, 40, 0);
  check(p65 !== null && p65.sample.endsWith("F4_31.flac"), "4a: pickRegion(65,0) doit donner la zone F4");
  check(p40 !== null && p40.sample.endsWith("drone_G2_1.flac"), "4b: pickRegion(40,0) doit donner la zone drone");
  check(pickRegion([], 60, 0) === null, "4c: pickRegion([],60,0) doit valoir null");

  // 5
  check(foldToChanter(55) === 67, "5a: foldToChanter(55) doit valoir 67");
  check(foldToChanter(69) === 69, "5b: foldToChanter(69) doit valoir 69");
  check(foldToChanter(62) === 74, "5c: foldToChanter(62) doit valoir 74");
  check(foldToChanter(NaN) === 69, "5d: foldToChanter(NaN) doit valoir 69");
  const folded20 = foldToChanter(20);
  check(folded20 >= CHANTER_LOW && folded20 <= CHANTER_HIGH, "5e: foldToChanter(20) doit rester dans la plage du chanter");

  // 6
  check(Math.abs(playbackRate(regions[1], 65) - 2 ** (40 / 1200)) <= 1e-9, "6a: playbackRate F4 tune");
  check(Math.abs(playbackRate(regions[0], 43) - 1) <= 1e-9, "6b: playbackRate drone au keycenter doit valoir 1");
  check(Math.abs(playbackRate(regions[0], 55) - 2) <= 1e-9, "6c: playbackRate drone +12 doit valoir 2");

  // 7
  check(Math.abs(regionGain(regions[0]) - 10 ** (-11 / 20)) <= 1e-9, "7: regionGain doit valoir 10^(-11/20)");

  // 8
  check(Math.abs(playbackRate(regions[0], regions[0].keycenter + 12) - 2) <= 1e-9, "8: playbackRate keycenter+12 doit valoir 2");

  // 9
  const crlf = FIXTURE.replace(/\n/g, "\r\n");
  check(parseSfz(crlf).length === 4, "9: parsing CRLF doit donner 4 zones");

  // 10
  const control = "<control>\ndefault_path=x/\n<region>\nsample=a.flac\n";
  check(parseSfz(control).length === 1, "10: control + une region doit donner 1 zone");

  // 11
  const url = sampleUrl("full", "samples/F#5_31.flac");
  check(url.endsWith("samples/F%235_31.flac"), "11: sampleUrl doit encoder # en %23");

  // 12
  const lp = loopPoints(regions[0], 10);
  check(lp !== null, "12a: loopPoints(regions[0],10) doit etre non null");
  if (lp !== null) {
    check(Math.abs(lp.start - 1858 / SAMPLE_RATE) <= 1e-12, "12b: debut de boucle en secondes");
    check(Math.abs(lp.end - Math.min(106496 / SAMPLE_RATE, 10)) <= 1e-12, "12c: fin de boucle bornee par la duree");
  }

  // 13
  const noLoop: SfzRegion = { ...regions[1], loop: false };
  check(loopPoints(noLoop, 10) === null, "13: boucle desactivee doit donner null");

  // 14
  // Regle choisie : une duree <= 0 renvoie null (rien a boucler).
  check(loopPoints(regions[0], 0) === null, "14: duree nulle doit donner null");

  // 15
  check(gainFor(regions[0], 0) >= 0.0001, "15a: gainFor vel 0 doit etre >= 0.0001");
  check(gainFor(regions[0], 5) <= 1, "15b: gainFor vel 5 doit etre <= 1");
  check(Math.abs(gainFor(regions[0], 1) - 0.5 * regionGain(regions[0])) <= 1e-9, "15c: gainFor vel 1 doit valoir 0.5 * regionGain");

  return fails;
}
