# Drum samples: research

Researched 2026-12-19. Goal: replace the synthesized Trap and Boom Bap kits, which sound too
toy-like, with real recorded one-shots.

## Decision so far
- Samples stay **out of git** (a gitignored folder on the user's machine). The license does
  not have to allow redistribution, so the usual free "royalty-free" packs are allowed.
- Bought packs and FL Studio samples are still out.
- I can't listen to anything. The rankings below are based on source reputation, contents and
  license; the user picks the actual sounds by ear.

## The real license trap: "music only" clauses
Most free packs allow use "in your music", which means songs. Some go further and **forbid use
inside software**. That applies to Drum God even when the files never leave the user's
machine, because the app plays the raw samples. That makes it the footgun to watch, and it is
worse than the redistribution question:

- **Samples From Mars**
  ([FAQ](https://samplesfrommars.com/pages/faq), "Can I use your sounds in my music?"). The FAQ
  says the license is non-transferable and the sounds may not be redistributed "in any way, free
  or paid". It also says you "may not use these sounds in any website, application, or software"
  without a separate license. This rules out their free packs, even though they would be ideal
  for boom bap: Free MPC60 From Mars, Free Vinyl Drums From Mars, Free 808 From Mars.
- **MusicRadar SampleRadar**
  ([hub](https://www.musicradar.com/news/tech/sampleradar-free-sample-downloads-217833)). The hub
  says: "you're welcome to use them in your music in any way you like - all we ask is that you
  don't re-distribute them." Software is not mentioned either way, so this is a grey area. It
  is fine in practice for a private, local toy; it would need asking before any public release.
- **CC0** (Freesound): no conditions at all. **CC-BY**: only requires crediting the author.

If Drum God is ever deployed publicly, only CC0/CC-BY samples (or packs whose license names
software use) can ship with it.

## Trap

| # | Pack | License | Rows covered | Format / size | Notes |
|---|------|---------|--------------|---------------|-------|
| 1 | [SampleRadar: 300 free trap samples](https://www.musicradar.com/news/tech/sampleradar-300-free-trap-samples-627140) + [105 free 808 weight samples](https://www.musicradar.com/music-tech/samples/sampleradar-105-free-808-weight-samples) | Royalty-free; no redistribution; "in your music" (see above) | Folders: Beats, Drum Hits, FX, Loops, Stabs. Drum Hits should cover kick, snare, clap, hat, open hat, perc. The 808 weight pack covers 808. | WAV zip, 107 MB (trap) | Made for Future Music magazine's cover DVD (professional producers). Needs a free MusicRadar account. Best reputation of the free options. |
| 2 | [Orange Vintage Drum Kit](https://freesound.org/people/1LOVE/packs/35238/) by 1LOVE (Freesound) | Mixed: 51 sounds [CC0](https://creativecommons.org/publicdomain/zero/1.0/), 11 sounds [CC-BY](https://creativecommons.org/licenses/by/4.0/) (credit "1LOVE") | 11 808s, 11 kicks, 18 snares, 6 snaps/claps, 12 hats, 8 percs (bongos, shaker). No open hat or rim stated. | 24-bit WAV, 62 one-shots, 46 s of audio in total (a few MB) | Laid out exactly like a trap kit and small. The only option that could also ship publicly. Unknown quality: 123 downloads, 2 ratings. Needs a free Freesound account. |
| 3 | [Filthy Drums 808 Analog Drum Hits](https://freesound.org/people/Uberproduktion/packs/25700/) by Uberproduktion (Freesound) | CC0 | 808-style kick, snare, rim, closed hat, open hat, maracas (shaker), cowbell, congas, toms, cymbal | WAV, 16 one-shots, 11 s | "Processed to sound like an 808", not a sampled TR-808. Good filler for the rim, shaker and open hat rows. Ratings 4.5 to 5. |
| - | [Cymatics](https://cymatics.fm/free-download-vault/) free kits (Oracle, Cobra, ...) | Royalty-free; license only ships inside the zip. A [paid-pack license quoted on Freesound](https://freesound.org/forum/legal-help-and-attribution-questions/45171) is single-user and non-transferable. | Full trap kits including 808s | Large zips, email required | Very popular for trap. **Not verified**: read the license in the zip for a software clause before using it. |

**Recommendation:** SampleRadar for sound quality (it has the best reputation), with Orange
Vintage as the alternative if we ever want a CC0 kit that could be published. Filthy Drums
fills the rim, shaker and open hat rows in either case.

## Boom Bap

| # | Pack | License | Rows covered | Format / size | Notes |
|---|------|---------|--------------|---------------|-------|
| 1 | [SampleRadar: 537 free '90s hip-hop samples](https://www.musicradar.com/music-tech/samples/want-to-recreate-the-classic-sound-of-golden-age-90s-hip-hop-download-this-pack-of-537-free-samples-from-sampleradar) | Royalty-free; no redistribution; "in your music" | Drum hits and one-shots (kick, snare, hat, perc), **basslines and multisamples** (the bass row), vinyl crackle (the vinyl idea in `docs/ideas.md`) | WAV zip, 202 MB | Golden-era (late 80s/mid 90s) styling, matching `docs/boom-bap.md`. The only pack found that also covers the bass. |
| 2 | [SampleRadar: 488 free hip-hop essentials](https://www.musicradar.com/news/sampleradar-488-free-hip-hop-essentials-samples) | Same as above | Folders: beats, drum hits, loops, multis, single shots | WAV zip | Second pool from the same source and account. |
| 3 | [BVKER Old School drum kit](https://www.kvraudio.com/news/bvker-releases-free-old-school-hip-hop-sample-pack-via-wavbvkery-49810) (download at wavbvkery.com/boom-bap-drum-kit) | "Royalty-free" according to press. **License not verified**: bvker.com sits behind a bot check that I may not solve. | 30 kicks, 31 snares, 25 hats, 20 percussion | WAV, 106 one-shots | Cut from old vinyl and drum machines. Read the license in the zip. |
| - | [Diginoiz Free Boom Bap Drums](https://www.pluginboutique.com/products/11053-Boom-Bap-Drums) | Not stated on the pages found | 135 drum one-shots | 24-bit WAV, 20 MB | Unverified; listed for completeness. |

**Recommendation:** SampleRadar '90s hip-hop, the best fit for both the sound and the bass
row. Use the 488 hip-hop essentials pack if some row is missing.

## Ruled out
- **Reverb Drum Machines** (TR-808, LinnDrum, DMX and others): free at times in the past, now
  paid ([complete collection](https://reverb.com/item/15980096-reverb-drum-machines-the-complete-collection)
  €61, [TR-808 pack](https://reverb.com/item/4871709-reverb-roland-tr-808-sample-pack) €12).
- **Samples From Mars** free packs: the license forbids software use (see above).
- **Goldbaby** SP-1200 and MPC packs: paid.
- **Splice, LANDR**: subscription, i.e. bought.
- **Freesound in general**: the CC0 trap and boom bap results are mostly loops or one-off
  uploads. Only the two packs above looked like real kits.

## Built (2026-12-19)
- The three SampleRadar packs (trap 300, 808 weight 105, '90s hip-hop 537) are downloaded and
  unpacked into `samples/raw/` (gitignored). Direct links, no account:
  `https://cdn.mos.musicradar.com/audio/samples/musicradar-trap-samples.zip`,
  `https://cdn.mos.musicradar.com/audio/samples/musicradar-808-weight-samples.zip`,
  `https://cdn.mos.musicradar.com/musicradar-90s-hip-hop-samples.zip`.
- `node scripts/curate-samples.ts` copies the picks into `samples/kits/` and writes
  `samples/kits/kits.json` (level per sound, 808 pitch, bass multis per note). Change the picks there.
- `node scripts/analyze-samples.ts <folder> [--pitch]` measures candidates.
- 808s: only ones with a steady pitch (most in the pack glide and can't be tuned). Boom Bap bass
  uses the packs' chromatic multis (C1-C3), so every note is a real recording.
- The app loads them at start (`src/audio/samples.ts`); `tests/samples.test.ts` checks them
  when they are present (level, decay, velocity, tuning).
