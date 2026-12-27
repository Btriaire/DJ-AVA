import { prepGaps } from "./prepGaps";

export function prepGapsTest(): string[] {
    const fails: string[] = [];
    const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

    check(same(prepGaps([], new Set(), new Set()), []), "prepGaps([], new Set(), new Set()) devrait retourner []");

    const completeTrack = [{ id: "a", name: "A", bpm: 120, camelot: "8A" }];
    check(same(prepGaps(completeTrack, new Set(["a"]), new Set(["a"])), []), "Piste complete devrait retourner []");

    const emptyTrack = [{ id: "b", name: "B" }];
    check(same(prepGaps(emptyTrack, new Set(), new Set()), [{ id: "b", name: "B", missing: ["tempo", "tonalité", "stems"] }]), "Piste vide devrait retourner [{ id: 'b', name: 'B', missing: ['tempo', 'tonalité', 'stems'] }]");

    const stemsDoneNoRemix = [{ id: "c", name: "C", bpm: 90, camelot: "1B" }];
    check(same(prepGaps(stemsDoneNoRemix, new Set(["c"]), new Set()), [{ id: "c", name: "C", missing: ["remix"] }]), "Stems faits mais pas de remix devrait retourner [{ id: 'c', name: 'C', missing: ['remix'] }]");

    const invalidBpmTracks = [{ id: "d", name: "D", bpm: 0, camelot: "2A" }, { id: "e", name: "E", bpm: Number.NaN, camelot: "2A" }];
    check(same(prepGaps(invalidBpmTracks, new Set(["d", "e"]), new Set(["d", "e"])), [{ id: "d", name: "D", missing: ["tempo"] }, { id: "e", name: "E", missing: ["tempo"] }]), "bpm 0 et bpm NaN devraient compter comme tempo manquant");

    const emptyCamelotTrack = [{ id: "f", name: "F", bpm: 100, camelot: "" }];
    check(same(prepGaps(emptyCamelotTrack, new Set(["f"]), new Set(["f"])), [{ id: "f", name: "F", missing: ["tonalité"] }]), "camelot vide devrait retourner [{ id: 'f', name: 'F', missing: ['tonalité'] }]");

    const mixedTracks = [{ id: "g", name: "G", bpm: 100, camelot: "3A" }, { id: "h", name: "H" }, { id: "i", name: "I", bpm: 100, camelot: "3A" }];
    check(same(prepGaps(mixedTracks, new Set(["g", "i"]), new Set(["g", "i"])), [{ id: "h", name: "H", missing: ["tempo", "tonalité", "stems"] }]), "Ordre conserve et filtrage devrait retourner seulement h");

    return fails;
}
