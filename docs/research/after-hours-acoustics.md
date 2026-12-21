# How After Hours' listening room should sound

Research for the room acoustic in `src/audio/room.ts`. The question is how a real room of this size and furnishing would sound to someone playing a grand piano in it. It is about 7.5 × 5.6 × 2.62 m, around 110 m³. This was a short pass: one round of web searches, then a calculation. Where only a search summary or a secondary source was available, the text says so.

## 1. How long real rooms ring

**Furnished living rooms ring for about half a second or less.** For decades, 0.5 s was the reference value for a furnished British living room. [Burgess (Institute of Acoustics)](https://www.ioa.org.uk/system/files/publications/M%20BURGESS%20THE%20EFFECTS%20OF%20CURRENT%20REVERBERATION%20TIMES%20IN%20BRITISH%20LIVING%20ROOMS.pdf) finds that today's living rooms measure well below it. A [field study of Korean apartments](https://koreascience.kr/article/JAKO201525961552827.pdf) measured an average of 0.48 s in furnished living rooms and judged the 0.5 s reference in the KS and ISO standards reasonable. Díaz and Pedrero (Applied Acoustics, 2005) measured 3,211 furnished living rooms and found the reverberation time falls fairly evenly as frequency rises. I read only a search summary of that paper, not the paper itself.

**Rooms built for critical listening are drier.** [ITU-R BS.1116-3](https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1116-3-201502-I!!PDF-E.pdf) controls the reverberation time of listening rooms. A [secondary summary](https://cinemaconfig.com/reference/rt60) gives 0.2–0.4 s, averaged over 200 Hz–4 kHz. I did not check that range against the ITU text. A Fraunhofer paper on its listening rooms says the time [should be low and fairly even across frequency, but not zero](https://www.iis.fraunhofer.DE/content/dam/iis/de/doc/ame/conference/AES-126-Convention_Vision_and_TechniquebehindtheNewStudiosandListeningRooms_AES7672.pdf). After Hours is a room for living in, not a studio, so this is the lower bound.

## 2. What the surfaces absorb

Coefficients per octave band, from 125 Hz to 4 kHz:

| Surface in After Hours | Stand-in | 125 | 250 | 500 | 1k | 2k | 4k | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Velvet curtains | Heavy velour, 18 oz/yd², draped to half area | .14 | .35 | .55 | .72 | .70 | .65 | [Master Handbook of Acoustics, App. A](https://www.globalspec.com/reference/69007/203279/appendix-a-selected-absorption-coefficients) |
| Wool rug | Carpet 1.35 kg/m² on felt or foam | .08 | .24 | .57 | .69 | .71 | .73 | [pyroomacoustics database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html) |
| Walnut floor boards, slats | Wood 1.6 cm on 4 cm planks | .18 | .12 | .10 | .09 | .08 | .07 | [pyroomacoustics database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html) |
| Walnut panelling, veneer ceiling | 3/8″ plywood panel | .28 | .22 | .17 | .09 | .10 | .11 | [Sengpiel](https://sengpielaudio.com/calculator-RT60Coeff.htm) |
| Plaster | Hard surface average | .02 | .02 | .03 | .03 | .04 | .05 | [pyroomacoustics database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html) |
| Window, cabinet doors | Glass, 3 mm | .08 | .04 | .03 | .03 | .02 | – | [pyroomacoustics database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html) |

The 4 kHz value for glass was garbled in the search snippet. The calculation below uses .02.

**Thin wood panels absorb bass, not treble.** The plywood row is the reverse of fabric: it takes most at 125 Hz and least above 1 kHz. Walnut panelling and a veneer ceiling are lined boards over a cavity, so they probably behave the same way. Their construction is my assumption.

**No measured data turned up for records on shelves**, or for books as a stand-in. [ASTM C423](https://cdn.standards.iteh.ai/samples/115103/3f416586a59442caa3feab21f618ed3c/ASTM-C423-23.pdf) describes how to measure an object's absorption, but I found no published results for shelving. The calculation uses my own estimate of .10, .20, .30, .35, .40, .40. Leather upholstery, the piano and the player are lumped in as 2–5 m² of absorption, also my estimate.

## 3. What the player hears at the bench

**The open lid aims the mid and upper range away from the player.** [Sound On Sound](https://www.soundonsound.com/node/4924013) explains that the soundboard sets the basic radiation, while reflections from the floor, lid and ceiling complicate it. The open lid mostly affects the mid and upper frequencies, and its reflections favour the open side. With the lid closed, a stronger lobe forms toward the player instead. I did not reach the primary source, Meyer's directivity measurements.

**The soundboard radiates up and down.** At low frequencies the top and underside are out of phase and partly cancel. The open lid [reduces part of that cancellation](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4211142) (US patent 4,211,142). A seated player therefore hears the treble partly through the room, while the floor beneath the case sends sound back from underneath.

**The player sits beyond the critical distance.** From the table above, the critical distance comes to about 0.8 m. That is where the direct sound and the room's sound are equally loud, using the standard 0.057·√(V/T). The player's ears are about 1.5 m from the middle of the soundboard. At the bench, the room's sound is therefore as loud as the direct sound or louder, and louder still in the treble, which the lid sends elsewhere.

**Below about 140 Hz the room behaves as resonances, not a smooth ring.** That is the Schroeder frequency for this room, 2000·√(T/V). Some bass notes will ring longer and louder than others.

## 4. What the recordings already contain

- **Grand and Mellow** come from the Salamander Grand Piano, a Yamaha C5 [recorded with two AKG C414s in an AB pair about 12 cm above the strings](https://github.com/sfzinstruments/SalamanderGrandPiano). Mellow uses Chisato Yamauchi's Noct-Salamander edition of the same recordings, as `tools/prepare-soundfonts.py` shows.
- **Bright** is the Versilian Community Sample Library's Steinway B, taken from its close microphones (`JHPiano_NoSus_Close_*` in `tools/prepare-soundfonts.py`).
- **Felt** is Tom Guder's Fuchs & Möhr felt piano. I found no notes on how it was recorded.

Microphones 12 cm above the strings hear almost none of the room, and the strings far more closely than a seated player does. Adding a room therefore doesn't stack a second room on one already in the recording. Without one, the piano sounds as if your head were inside the case.

## What this means for room.ts

The owner chose the realistic room. `room.ts` now follows the recommendations below at the full 0 dB balance; see [After Hours · Sound](../scenes/after-hours/sound.md).

The ring times below come from the table, with the room's surface areas, the 12.7 m² rug from `src/graphics/rug.json`, and Sabine's formula. The curtains were taken as 6.5 m² of velour. The rest of the walls were split between plaster, slats, glass and records as the plan suggests.

| | 125 | 250 | 500 | 1k | 2k | 4k |
| --- | --- | --- | --- | --- | --- | --- |
| Calculated from the table (s) | 0.62 | 0.63 | 0.55 | 0.57 | 0.55 | 0.54 |
| First version of `room.ts` (s) | 0.70 | 0.70 | 0.70 | 0.70* | 0.38 | 0.38 |

\* The model has two bands, split at 1.5 kHz.

**Sourced:**
- The room should ring for about 0.55 s, close to the 0.5 s measured in furnished living rooms. Measured rooms tend to fall slightly as frequency rises.
- The first version's low band, at 0.70 s, was a little long.
- Its high band, at 0.38 s, was too short, so the room sounded darker than it should. The walnut and plaster reflect treble well, and only the rug, the velvet and the records take much of it.
- Physically, the room is about +3 dB above the direct sound at the bench, which matches the model's own figure. Its default of −6 dB was drier than a real room.
- The recordings are close-miked, so adding the room is right.

**My own reading:**
- Aim for about 0.55 s in the low band and 0.45 s in the high band. That is between the flat result calculated here and the gentle fall measured in real living rooms.
- To get there, give the walnut panelling and the ceiling more bass absorption, as panels have. Give them less treble absorption. Take some treble absorption out of the floor too, as only about a third of it is rug.
- The lid matters for the player. The ceiling reflection straight above should be weaker in the upper range, because the lid is in its way. The lid's beam should come back from the door wall, on the player's right, a little later. The model treats the piano as one point and ignores the lid.
- Try the room level between −3 and 0 dB as well as −6. The lid sends treble away from the bench, so a real player hears more room than the close recordings suggest.
- Uneven bass below 140 Hz is real. Modelling it would make some notes boom. Leave it out unless the room sounds too smooth.
