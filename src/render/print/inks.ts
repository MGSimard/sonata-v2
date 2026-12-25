/** The paper, and every ink as it rests, as it looks fresh from the block, and the accent that runs in when the music is loud. */
const PAPER = "#f6e8cd"
const TABLE = {
  key: ["#17263c", "#101c33", "#101c33"], paper: [PAPER, "#fcedd4", "#ffe6c2"], keySoft: ["#5d6f7d", "#476b86", "#2f6f95"], keyWarm: ["#a9785a", "#c0603f", "#d6452b"],
  skyTop: ["#2f6b8e", "#15609f", "#2b45a5"], skyMid: ["#93bfb6", "#55c2c6", "#fbd3a0"], blush: ["#f0b48f", "#f58a62", "#ee5a40"], mist: ["#f8ead1", "#fdebcf", "#ffdcb0"],
  far: ["#9fbfba", "#74c4bd", "#86a8dc"], farFoot: ["#e9dfc6", "#f3dcbb", "#f9c9a0"], mid: ["#4d8389", "#16898f", "#2f62b5"], midFoot: ["#bcd0bf", "#96d3c4", "#f6b27c"],
  near: ["#254b5c", "#15506b", "#23307c"], nearFoot: ["#6f9a98", "#36a8a0", "#f08a58"], back: ["#1f3f66", "#123f7e", "#2b2f8f"], flank: ["#3f7f9b", "#12a0b4", "#ee6a44"],
  belly: ["#efe2c9", "#fbe6c4", "#ffd08c"], veil: ["#2b5a80", "#1467a0", "#3a3aa0"], pale: ["#f3dcc0", "#f8dcb4", "#ffd39a"], tip: ["#e8764f", "#ef5a3c", "#f7b23f"],
  gold: ["#dba94c", "#f3b52f", "#ffe08a"], pine: ["#23594c", "#0f6a53", "#0f7f80"], needle: ["#5f9569", "#54b070", "#d8c44c"], bark: ["#8a5a42", "#a9512f", "#c8452a"],
  stone: ["#cdb48a", "#dfb56c", "#ee9a5a"], water: ["#6fa9bb", "#2f9cc4", "#2b57b0"], shade: ["#a8957a", "#b98a55", "#c8653c"], red: ["#c4503a", "#e2432c", "#f2932f"],
  hill: ["#7a9a58", "#86ad5c", "#e0b04a"], hillFoot: ["#e4e0b6", "#ebe7b4", "#ffdc9c"],
  aqua: ["#bfe0d3", "#9fdcd6", "#f9c898"], peach: ["#f7cda6", "#ffbe8c", "#ff9a66"],
} as const
export type Ink = keyof typeof TABLE
export const INKS = Object.keys(TABLE) as Ink[]

const light = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
export const paper = light(PAPER)
/** What each ink lets through of the paper's light. Its root is kept, because eight bits hold too few dark steps otherwise. */
export const inkData = Float32Array.from(Object.values(TABLE).flat().flatMap(hex => [...light(hex).map((v, i) => Math.sqrt(Math.min(1, v / paper[i]!))), 1]))
