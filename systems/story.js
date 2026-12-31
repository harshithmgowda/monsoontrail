import {marketScene} from "./market.js";
// systems/story.js
// Complete Story Mode engine for The Monsoon Trail: Echoes of Bharat
// Data-driven 6 Chapters, 21 playable missions, branching reactive dialogue,
// NPC relationship tiers, optional objectives, failure/retry checkpoints,
// persistent Journal, Achievements, Honor reactions, Free Roam isolation,
// Demo Experience mode, Photo Mode, and validated save/checkpoint persistence.

export const CHAPTERS = [
  {
    id: "ch1",
    num: "I",
    title: "The Forgotten Letter",
    region: "Western Ghats Village",
    desc: "On a stormy monsoon evening, a mysterious merchant arrives in Veer's village bearing his missing father Raghav's sealed letter and unfinished journal.",
    art: "loading_art_2.jpg",
    tint: "linear-gradient(135deg, rgba(16,28,22,0.55), rgba(62,32,14,0.72))",
    reward: "The Cartographer's Journal",
    achievement: "the_journey_begins",
    unlockText: "Available from the start",
    requires: null,
  },
  {
    id: "ch2",
    num: "II",
    title: "Secrets of Malabar",
    region: "Malabar Coast",
    desc: "Follow the spice trail to the wooden trading harbour. Uncover a vanished shipment and solve the tide seal puzzle guarding the first map fragment.",
    art: "loading_art.jpg",
    tint: "linear-gradient(135deg, rgba(10,36,44,0.55), rgba(44,24,14,0.72))",
    reward: "Malabar Map Fragment",
    achievement: "explorer_of_malabar",
    unlockText: "Complete Chapter I — The Forgotten Letter",
    requires: "ch1",
  },
  {
    id: "ch3",
    num: "III",
    title: "Whispers of the Sahyadri",
    region: "Sahyadri Mountains",
    desc: "Ascend misty forest roads past roaring waterfalls and ancient stone bridges. Decode the sluice glyphs inside the hidden mountain cave.",
    art: "loading_art_2.jpg",
    tint: "linear-gradient(135deg, rgba(12,38,24,0.58), rgba(14,22,28,0.76))",
    reward: "Sahyadri Map Fragment",
    achievement: "guardian_of_forest",
    unlockText: "Complete Chapter II — Secrets of Malabar",
    requires: "ch2",
  },
  {
    id: "ch4",
    num: "IV",
    title: "The Lost Kingdom",
    region: "Vijayanagara",
    desc: "Ride east down the straight Royal Highway to ancient temples and stone pillars. Piece together Raghav's expedition log and royal inscriptions.",
    art: "title.png",
    tint: "linear-gradient(135deg, rgba(58,28,12,0.54), rgba(22,12,10,0.78))",
    reward: "Final Map Fragment",
    achievement: "secrets_of_vijayanagara",
    unlockText: "Complete Chapter III — Whispers of the Sahyadri",
    requires: "ch3",
  },
  {
    id: "ch5",
    num: "V",
    title: "Echoes of Bharat",
    region: "Forgotten Mountain Sanctuary",
    desc: "Unite all three fragments, ascend to the forgotten sanctuary overlooking the valleys, learn your father's fate, and choose Bharat's legacy.",
    art: "loading_art.jpg",
    tint: "linear-gradient(135deg, rgba(56,36,10,0.50), rgba(18,10,22,0.78))",
    reward: "Legacy of the Route",
    achievement: "echoes_of_bharat",
    unlockText: "Complete Chapter IV — The Lost Kingdom",
    requires: "ch4",
  },
  {
    id: "ch6",
    num: "VI",
    title: "The Shared Road",
    region: "Eastern Frontier & Hampi",
    desc: "Ride east beyond the palace walls to Honnegrove, Hampi, and Santepura. Witness how your choice shapes the living settlements and dedicate the final lantern.",
    art: "title.png",
    tint: "linear-gradient(135deg, rgba(16,46,38,0.54), rgba(52,32,12,0.78))",
    reward: "Seal of the Open Road",
    achievement: "shared_road",
    unlockText: "Complete Chapter V — Echoes of Bharat",
    requires: "ch5",
  },
];

export const MISSIONS = [
  // ---- CHAPTER I: The Forgotten Letter ----
  {
    id: "c1_m1",
    chapter: "ch1",
    num: 1,
    title: "The Mysterious Traveller",
    location: "Western Ghats Village",
    desc: "A monsoon traveller seeks Veer by the village square. Find Devendra, hear his news, receive Raghav's sealed letter, and read it in your journal.",
    requires: null,
    spawn: { x: -21.5, z: 0.35, yaw: -1.1 },
    reward: { silver: 20, honor: 10, item: "Raghav's Sealed Letter" },
    collectible: "Letter from the Monsoon Road",
    cutscene: {
      video: "cutscenes/01_prologue_letter.mp4",
      endHoldMs: 3000,
      eyebrow: "PROLOGUE · WESTERN GHATS",
      line: "Years after Raghav vanished charting an ancient trade route, a quiet stranger rides into Veer’s village beneath gathering monsoon clouds.",
      cam: [-21, 5.2, 10.5, -29, 2.0, -1],
    },
    objectives: [
      { id: "c1m1_explore", type: "reach", text: "Walk to the village market lantern", x: -25.5, z: -2.0, r: 2.4, label: "Village Square" },
      { id: "c1m1_talk", type: "talk", text: "Speak with the mysterious merchant Devendra", x: -27.8, z: -1.6, r: 3.6, npc: "Devendra", dialogue: "devendra_intro", label: "Devendra" },
      { id: "c1m1_letter", type: "collect", text: "Inspect the sealed packet from Raghav", x: -26.8, z: -2.2, r: 2.6, label: "Sealed Letter", noteTitle: "Raghav's Sealed Letter", noteText: "“Veer, if this reaches you before the rains lift, know I did not lose my way. The old kings hid a shared sea-to-mountain route between Malabar, the Sahyadri passes, and Vijayanagara. Find my journal beneath our house rafters, trust the harbour pilots, and finish the chart.”" },
      { id: "c1m1_read", type: "journal", text: "Open your Journal (J) to read the letter", x: -22.2, z: -0.6, r: 999, label: "Open Journal (J)" },
      { id: "c1m1_opt_pier", optional: true, type: "discover", text: "Check the storm warning at the village pier", x: -34, z: 0, r: 4.5, label: "Village Pier", silver: 10, honor: 6, noteTitle: "Storm Warning at the Pier", noteText: "Fishermen lashed every oar double before dusk—the toll patrol withdrew inland fearing the gale." },
    ],
  },
  {
    id: "c1_m2",
    chapter: "ch1",
    num: 2,
    title: "Memories of Home",
    location: "Veer's Homestead",
    desc: "Step inside Veer's home in the market lane. Inspect family keepsakes, uncover old harbour ledgers, and recover Raghav's hidden journal.",
    requires: "c1_m1",
    spawn: { x: -27.75, z: 1.8, yaw: 0 },
    reward: { silver: 25, honor: 12, item: "The Cartographer's Journal" },
    collectible: "Old Survey Ledger",
    cutscene: {
      eyebrow: "CHAPTER I · MEMORIES OF HOME",
      line: "Inside the timber walls where Veer grew up, the scent of cedar and damp earth still holds traces of his father’s unfinished maps.",
      cam: [-24, 4.8, 3.6, -29, 3.0, -9],
    },
    objectives: [
      { id: "c1m2_enter", type: "reach", text: "Enter Veer's house through the front doorway", x: -27.75, z: -8, r: 1.45, homeOffset: 0.65, label: "Veer's House" },
      { id: "c1m2_keepsake", type: "inspect", text: "Inspect Raghav's brass compass keepsake", x: -28.35, z: -9, r: 1.65, homeOffset: -0.55, label: "Compass Keepsake", noteTitle: "Father's Brass Compass", noteText: "Its needle has been inked with three tiny symbols: a moon wave, a cloud drop, and a golden sun disc." },
      { id: "c1m2_ledger", type: "inspect", text: "Examine the historical trade ledger", x: -29.7, z: -9, r: 1.5, homeOffset: -0.55, label: "Trade Ledger", noteTitle: "Old Survey Ledger", noteText: "Entries mark spices hauled from Malabar piers to Sahyadri bridges before entering Vijayanagara’s southern arch—signed R.C., 1519." },
      { id: "c1m2_journal", type: "collect", text: "Recover Raghav's hidden journal", x: -30.48, z: -9, r: 1.65, homeOffset: 0.05, label: "Hidden Journal", noteTitle: "The Cartographer's Journal", noteText: "Half its pages are torn, leaving three blanks marked: Malabar Fragment, Sahyadri Fragment, and Vijayanagara Fragment." },
      { id: "c1m2_opt_chest", optional: true, type: "inspect", text: "Inspect the weathered travel satchel by the hearth", x: -27.2, z: -9, r: 1.5, homeOffset: -0.35, label: "Travel Satchel", silver: 10, honor: 5, noteTitle: "Childhood Sketch", noteText: "A charcoal sketch of Veer and Raghav watching monsoon clouds roll off the harbour breakwater." },
    ],
  },
  {
    id: "c1_m3",
    chapter: "ch1",
    num: 3,
    title: "The Journey Begins",
    location: "Malabar Village Gate",
    desc: "Consult the village elder, pack provisions for the monsoon road, and ride out toward the coastal harbour of Malabar.",
    requires: "c1_m2",
    spawn: { x: -26, z: 2.2, yaw: -1.35 },
    reward: { silver: 35, honor: 15, item: "Traveller's Provisions" },
    collectible: "Elder's Sea Blessing",
    cutscene: {
      video: "cutscenes/02_leaving_village.mp4",
      eyebrow: "CHAPTER I · FINALE",
      line: "With his father’s journal strapped beneath his cloak, Veer steps past the village lanterns onto the wet road toward Malabar.",
      cam: [-18, 4.8, 8.8, -32, 1.8, 0],
    },
    objectives: [
      { id: "c1m3_elder", type: "talk", text: "Speak with Elder Meera near the pier", x: -34, z: 0, r: 4.5, npc: "Meera", dialogue: "meera_ch1", label: "Elder Meera" },
      { id: "c1m3_supplies", type: "collect", text: "Collect travelling supplies at the market stall", x: -20.5, z: 1.5, r: 3.6, label: "Travel Supplies" },
      { id: "c1m3_route", type: "reach", text: "Reach the coastal road signpost west of the stalls", x: -37.2, z: -1.5, r: 4.4, label: "Malabar Road" },
      { id: "c1m3_opt_lantern", optional: true, type: "inspect", text: "Check the harbour lantern post for departed dhows", x: -39.5, z: 1.8, r: 4.0, label: "Harbour Post", silver: 12, honor: 6, noteTitle: "Departed Dhow Tally", noteText: "Three pepper dhows slipped out before the gale, flying green pilot pennants bound south for Pepper Quay." },
    ],
  },

  // ---- CHAPTER II: Secrets of Malabar ----
  {
    id: "c2_m1",
    chapter: "ch2",
    num: 1,
    title: "The Coastal Arrival",
    location: "Malabar Harbour",
    desc: "Explore the bustling coastal piers, wooden spice dhows, and fishing village bluff overlooking the Arabian Sea.",
    requires: "c1_m3",
    spawn: { x: -36, z: 4.5, yaw: -1.6 },
    reward: { silver: 30, honor: 10 },
    collectible: "Harbour Sounding Chart",
    cutscene: {
      video: "cutscenes/03_malabar_arrival.mp4",
      eyebrow: "CHAPTER II · SECRETS OF MALABAR",
      line: "Salt air carries the scent of pepper and teakwood across the Malabar surf. Every sail here hides a whisper of an older maritime pact.",
      cam: [-46, 6.2, 12, -32, 1.5, 0],
    },
    objectives: [
      { id: "c2m1_harbour", type: "discover", text: "Survey the timber harbour jetty", x: -41, z: 0, r: 5.5, label: "Malabar Jetty" },
      { id: "c2m1_fishing", type: "discover", text: "Sail south to the fishing village jetty", x: -108, z: 125, r: 9.5, label: "Fishing village pier" },
      { id: "c2m1_opt_bell", optional: true, type: "inspect", text: "Examine the harbour pilot marker on the shore", x: -36, z: 12, r: 4.8, label: "Pilot Marker", silver: 15, honor: 6, noteTitle: "Malabar Tide Marker", noteText: "Carved grooves mark safe spring-tide draft heights for boats crossing to Tide Isle." },
    ],
  },
  {
    id: "c2_m2",
    chapter: "ch2",
    num: 2,
    title: "The Spice Merchant",
    location: "Pepper Quay",
    desc: "Locate the seasoned spice trader Devi who last sold provisions to Raghav before his voyage across the tide waters.",
    requires: "c2_m1",
    spawn: { x: -16, z: 32, yaw: 0.2 },
    reward: { silver: 35, honor: 15 },
    collectible: "Pepper Quay Receipt",
    objectives: [
      { id: "c2m2_find", type: "reach", text: "Follow the south quay path to Devi's stall", x: -18, z: 41, r: 5.5, label: "Pepper Quay" },
      { id: "c2m2_talk", type: "talk", text: "Question Devi about Raghav's expedition", x: -18, z: 41, r: 5.2, npc: "Devi", dialogue: "devi_malabar", label: "Devi" },
      { id: "c2m2_opt_spices", optional: true, type: "inspect", text: "Inspect the clove tally board behind Pepper Quay", x: -14, z: 38, r: 4.5, label: "Clove Tally Board", silver: 15, honor: 5, noteTitle: "Pepper Quay Tally", noteText: "Two sacks marked ‘R.C.’ were paid in full—refuting royal rumors that Raghav fled with debts." },
    ],
  },
  {
    id: "c2_m3",
    chapter: "ch2",
    num: 3,
    title: "The Missing Shipment",
    location: "Coastal Shore",
    desc: "Investigate a missing crate of brass astrolabes and dried chart sheets hidden along the western shore.",
    requires: "c2_m2",
    spawn: { x: -30, z: 6, yaw: -1.4 },
    reward: { silver: 40, honor: 14 },
    collectible: "Water-Stained Manifest",
    objectives: [
      { id: "c2m3_manifest", type: "inspect", text: "Inspect the washed-up manifest on the north beach", x: -37, z: -12, r: 4.5, label: "Shipping Manifest", noteTitle: "Water-Stained Manifest", noteText: "“One waxed chest bearing the Cartographer's seal ferried to Tide Isle before the toll blockade.”" },
      { id: "c2m3_witness", type: "talk", text: "Confirm the boat crossing with Harbour Pilot Meera", x: -34, z: 0, r: 4.5, npc: "Meera", dialogue: "meera_shipment", label: "Meera" },
    ],
  },
  {
    id: "c2_m4",
    chapter: "ch2",
    num: 4,
    title: "The Hidden Fragment",
    location: "Tide Isle Store",
    desc: "Sail or swim across the strait to Tide Isle and unlock the tide-dial puzzle protecting the Malabar Map Fragment.",
    requires: "c2_m3",
    spawn: { x: -39, z: 0, yaw: -1.57 },
    reward: { silver: 60, honor: 20, item: "Malabar Map Fragment", fragment: "malabar" },
    collectible: "Malabar Map Fragment",
    cutscene: {
      eyebrow: "DISCOVERY · TIDE ISLE",
      line: "Beneath the stone arch of Tide Isle, bronze rings still remember the moon’s pull over Malabar.",
      cam: [-58, 5.4, 8, -69, 2.2, 0],
    },
    objectives: [
      { id: "c2m4_reach", type: "reach", text: "Cross by boat or swim to Tide Isle", x: -66, z: 0, r: 9.0, label: "Tide Isle" },
      { id: "c2m4_puzzle", type: "puzzle", text: "Read the pilot’s carvings on the Tide Dial", x: -69, z: 0, r: 5.5, label: "Tide Dial", puzzle: { title: "Malabar Tide Dial", prompt: "“We set out when the pale disc rises. The swell carries us, and a single light in the north guides us home.”", order: ["Moon", "Wave", "Star"], options: ["Wave", "Star", "Moon"] } },
      { id: "c2m4_opt_cove", optional: true, type: "discover", text: "Check the western landing stones on Tide Isle", x: -72, z: 4, r: 5.0, label: "Western Cove", silver: 20, honor: 8, noteTitle: "Landing Stone Inscription", noteText: "Pilots etched the names of drowned deckhands into the basalt here so none sail forgotten." },
    ],
  },

  // ---- CHAPTER III: Whispers of the Sahyadri ----
  {
    id: "c3_m1",
    chapter: "ch3",
    num: 1,
    title: "Into the Mountains",
    location: "King's Bridge & Falls",
    desc: "Leave the coast and journey through dense Western Ghats groves to King's Bridge overlooking the roaring Sahyadri waterfall.",
    requires: "c2_m4",
    spawn: { x: 10, z: 2, yaw: 1.57 },
    reward: { silver: 35, honor: 12 },
    collectible: "Ghat Trail Sketch",
    cutscene: {
      video: "cutscenes/04_sahyadri_waterfall.mp4",
      eyebrow: "CHAPTER III · WHISPERS OF THE SAHYADRI",
      line: "Emerald ridges swallow the western horizon. Here the monsoon feeds the rivers—and shelters secrets older than the crown.",
      cam: [33, 9.8, 3, 36.8, 5.5, -18],
    },
    objectives: [
      { id: "c3m1_bridge", type: "discover", text: "Step onto King's Bridge", x: 36.8, z: 0, r: 6.5, label: "King's Bridge" },
      { id: "c3m1_falls", type: "discover", text: "Observe the Sahyadri Waterfall from the north bank", x: 30, z: -8, r: 4.2, label: "Sahyadri Falls" },
      { id: "c3m1_opt_arch", optional: true, type: "inspect", text: "Inspect the stone abutment south of King's Bridge", x: 36.8, z: 7, r: 4.8, label: "Bridge Abutment", silver: 15, honor: 6, noteTitle: "Mason's Flood Notch", noteText: "A dry-stone guild mark shows the bridge was rebuilt twice by hill villages without royal tax funds." },
    ],
  },
  {
    id: "c3_m2",
    chapter: "ch3",
    num: 2,
    title: "The Abandoned Settlement",
    location: "Banyan Grove",
    desc: "Explore the mossy mountain camp and examine weathered survey stones left behind by Raghav's party.",
    requires: "c3_m1",
    spawn: { x: 20, z: -2, yaw: 0.4 },
    reward: { silver: 40, honor: 14 },
    collectible: "Carved Survey Stone",
    objectives: [
      { id: "c3m2_camp", type: "reach", text: "Reach Kannan's forest camp", x: 21, z: 0, r: 5.0, label: "Forest Camp" },
      { id: "c3m2_talk", type: "talk", text: "Speak with Forest Keeper Kannan", x: 21, z: 0, r: 4.5, npc: "Kannan", dialogue: "kannan_ch3", label: "Kannan" },
      { id: "c3m2_stone", type: "inspect", text: "Inspect the overgrown survey cairn", x: 25, z: -10, r: 4.5, label: "Survey Cairn", noteTitle: "Carved Survey Stone", noteText: "“Cloud brings drop, drop swells river. Follow the flood-mark stone below the gorge.”" },
      { id: "c3m2_opt_grove", optional: true, type: "inspect", text: "Find Raghav's dry-season fire ring", x: 18, z: -8, r: 4.5, label: "Old Fire Ring", silver: 15, honor: 7, noteTitle: "Charred Pine Stick", noteText: "A brass surveyor's ferrule still rests beside cold ash—Raghav camped here waiting out the June squalls." },
    ],
  },
  {
    id: "c3_m3",
    chapter: "ch3",
    num: 3,
    title: "The Ancient Cave",
    location: "Flood Mark Gorge",
    desc: "Locate the hidden gorge shrine beside the waterfall and unlock the monsoon sluice symbols.",
    requires: "c3_m2",
    spawn: { x: 25, z: -6, yaw: 0 },
    reward: { silver: 45, honor: 18 },
    collectible: "Gorge Sluice Rubbing",
    objectives: [
      { id: "c3m3_find", type: "reach", text: "Find the Flood Mark shrine beside the falls", x: 23, z: -15, r: 4.5, label: "Flood Mark Shrine" },
      { id: "c3m3_puzzle", type: "puzzle", text: "Trace the path of the monsoon on the sluice", x: 23, z: -15, r: 5.0, label: "Sluice Gate", puzzle: { title: "Sahyadri Sluice Lock", prompt: "“I gather above the peaks, fall alone on a leaf, then run with a thousand others to the sea.”", order: ["Cloud", "Drop", "River"], options: ["River", "Cloud", "Drop"] } },
    ],
  },
  {
    id: "c3_m4",
    chapter: "ch3",
    num: 4,
    title: "The Second Fragment",
    location: "Cloud Shrine",
    desc: "Ascend to the high terrace marker overlooking the river valley to claim the Sahyadri Map Fragment.",
    requires: "c3_m3",
    spawn: { x: 48, z: -36, yaw: 0.6 },
    reward: { silver: 70, honor: 22, item: "Sahyadri Map Fragment", fragment: "sahyadri" },
    collectible: "Sahyadri Map Fragment",
    objectives: [
      { id: "c3m4_shrine", type: "reach", text: "Reach the misty Cloud Shrine", x: 69, z: -63, r: 7.5, label: "Cloud Shrine" },
      { id: "c3m4_claim", type: "collect", text: "Retrieve the Sahyadri Map Fragment", x: 69, z: -63, r: 6.5, label: "Sahyadri Fragment", noteTitle: "Sahyadri Map Fragment", noteText: "Overlaying it with Malabar draws a straight crimson bearing east down the Royal Highway into Vijayanagara." },
    ],
  },

  // ---- CHAPTER IV: The Lost Kingdom ----
  {
    id: "c4_m1",
    chapter: "ch4",
    num: 1,
    title: "Arrival at the Kingdom",
    location: "Royal Temple & Vijayanagara",
    desc: "Ride east across the Royal Highway toward the towering gopuram gates and ancient temple courtyard.",
    requires: "c3_m4",
    spawn: { x: 58, z: 0, yaw: 1.57 },
    reward: { silver: 45, honor: 15 },
    collectible: "Royal Road Rubbing",
    cutscene: {
      video: "cutscenes/05_vijayanagara_gates.mp4",
      eyebrow: "CHAPTER IV · THE LOST KINGDOM",
      line: "Carved sandstone towers catch the late monsoon sun. Here every pillar remembers the caravans that crossed from sea to palace.",
      cam: [68, 6.2, 11, 96, 8.0, 0],
    },
    objectives: [
      { id: "c4m1_gate", type: "discover", text: "Approach the opening bronze gates of the Royal Temple", x: 84, z: 0, r: 7.5, label: "Royal Temple Gate" },
      { id: "c4m1_sanctum", type: "reach", text: "Step inside the sacred inner sanctum", x: 96, z: 0, r: 5.5, label: "Inner Sanctum" },
    ],
  },
  {
    id: "c4_m2",
    chapter: "ch4",
    num: 2,
    title: "Echoes of History",
    location: "Royal Temple Court",
    desc: "Meet historian Revati inside the temple lane and inspect the stone inscriptions flanking the courtyard.",
    requires: "c4_m1",
    spawn: { x: 72, z: 0, yaw: 1.57 },
    reward: { silver: 50, honor: 16 },
    collectible: "Temple Chronicle",
    cutscene: {
      video: "cutscenes/05b_temple_sanctum.mp4",
      eyebrow: "CHAPTER IV · THE INNER SANCTUM",
      line: "Sunlight pours through the ancient bronze doors onto rows of flickering brass lamps—marking the path Raghav walked years before.",
      cam: [78, 5.0, 6.0, 96, 3.0, 0],
    },
    objectives: [
      { id: "c4m2_talk", type: "talk", text: "Speak with historian Revati", x: 68, z: 0, r: 4.2, npc: "Revati", dialogue: "revati_ch4", label: "Revati" },
      { id: "c4m2_pillar", type: "inspect", text: "Study the inscribed temple colonnade pillar", x: 86, z: 5.2, r: 4.5, label: "Inscribed Pillar", noteTitle: "Pillar Inscription", noteText: "“When tide meets river and sun strikes the eastern hill, the three charts point beyond the crown walls.”" },
      { id: "c4m2_opt_courtyard", optional: true, type: "inspect", text: "Inspect the oil-lamp alcove near the sanctum steps", x: 90, z: -4.5, r: 4.5, label: "Lamp Alcove", silver: 20, honor: 8, noteTitle: "Sanctum Donor Plate", noteText: "Carved names list salt fishers, hill masons, and caravan drivers—all equal patrons of the open temple." },
    ],
  },
  {
    id: "c4_m3",
    chapter: "ch4",
    num: 3,
    title: "The Ancient Inscription",
    location: "Sun Watch",
    desc: "Use your collected journal notes to decode the royal cipher dial at the eastern Sun Watch overlook.",
    requires: "c4_m2",
    spawn: { x: 112, z: -12, yaw: 1.2 },
    reward: { silver: 55, honor: 18 },
    collectible: "Star Cipher Plate",
    objectives: [
      { id: "c4m3_reach", type: "reach", text: "Ride to Sun Watch northeast of the temple", x: 116, z: -48, r: 8.5, label: "Sun Watch" },
      { id: "c4m3_puzzle", type: "puzzle", text: "Decode the inscription at Sun Watch", x: 116, z: -48, r: 8.0, label: "Cipher Dial", puzzle: { title: "Vijayanagara Cipher Dial", prompt: "“First I sailed the coast, then I followed the water inland. At the court I learned to read the night sky.”", order: ["Tide", "River", "Star"], options: ["Star", "Tide", "River"] } },
    ],
  },
  {
    id: "c4_m4",
    chapter: "ch4",
    num: 4,
    title: "The Cartographer's Secret",
    location: "Vijayanagara Capital",
    desc: "Follow the straight Royal Highway east into Vijayanagara Capital to recover Raghav's secret final fragment.",
    requires: "c4_m3",
    spawn: { x: 640, z: 0, yaw: 1.57 },
    reward: { silver: 90, honor: 25, item: "Final Map Fragment", fragment: "vijayanagara" },
    collectible: "Final Map Fragment",
    objectives: [
      { id: "c4m4_capital", type: "discover", text: "Enter the colonnade of Vijayanagara Capital", x: 680, z: 0, r: 12.0, label: "Vijayanagara Capital" },
      { id: "c4m4_secret", type: "collect", text: "Recover Raghav's hidden expedition log & fragment", x: 686, z: -6, r: 6.5, label: "Final Fragment", noteTitle: "Raghav's Expedition Log", noteText: "“The court wanted to seal the route for tolls. I carried the key north to the mountain sanctuary—choose wisely when you find me.”" },
      { id: "c4m4_opt_arcade", optional: true, type: "discover", text: "Survey the southern market arcade of Vijayanagara", x: 680, z: 18, r: 7.5, label: "Southern Arcade", silver: 25, honor: 10, noteTitle: "Market Guild Chalk", noteText: "Shopkeepers marked every door open to travellers from the west road—proof the people outlived the toll decree." },
    ],
  },

  // ---- CHAPTER V: Echoes of Bharat ----
  {
    id: "c5_m1",
    chapter: "ch5",
    num: 1,
    title: "The Complete Map",
    location: "Royal Palace Road",
    desc: "Assemble all three map fragments in your Journal to reveal the mountain bearing to the Forgotten Sanctuary.",
    requires: "c4_m4",
    spawn: { x: 990, z: 0, yaw: 1.57 },
    reward: { silver: 60, honor: 15, item: "Complete Chart of Bharat" },
    collectible: "Unified Monsoon Chart",
    objectives: [
      { id: "c5m1_combine", type: "journal", text: "Open your Journal (J) to inspect all 3 fragments", x: 1020, z: 0, r: 999, label: "Open Journal (J)" },
      { id: "c5m1_palace", type: "reach", text: "Stand before the Royal Palace arch", x: 1020, z: 0, r: 12.0, label: "Royal Palace" },
    ],
  },
  {
    id: "c5_m2",
    chapter: "ch5",
    num: 2,
    title: "The Forgotten Sanctuary",
    location: "Ivory Fort & Sanctuary Ridge",
    desc: "Ascend to the ancient stone archive at Ivory Fort overlooking the valleys and discover Raghav's fate.",
    requires: "c5_m1",
    spawn: { x: 310, z: -206, yaw: 0 },
    reward: { silver: 85, honor: 24 },
    collectible: "Raghav's Final Testament",
    cutscene: {

      eyebrow: "CHAPTER V · THE FORGOTTEN SANCTUARY",
      line: "High above the clouds, stone braziers flicker gently around the quiet archive where Raghav hid his life’s work.",
      cam: [318, 46, -202, 310, 5, -220],
    },
    objectives: [
      { id: "c5m2_sanctuary", type: "reach", text: "Enter the sanctuary battlements at Ivory Fort", x: 310, z: -220, r: 10.0, label: "Forgotten Sanctuary" },
      { id: "c5m2_testament", type: "inspect", text: "Read Raghav's final testament beside the altar", x: 310, z: -224, r: 6.0, label: "Final Testament", noteTitle: "Raghav's Final Testament", noteText: "“I stayed among the keepers until the monsoons turned my hair silver. Knowledge belongs neither to tolls nor shadows—Veer, decide what Bharat inherits.”" },
      { id: "c5m2_opt_overlook", optional: true, type: "discover", text: "Look out across the valley from the west battlement", x: 298, z: -220, r: 6.5, label: "West Battlement", silver: 25, honor: 10, noteTitle: "Sanctuary Ridge View", noteText: "From this parapet, the line from Malabar surf to the eastern highway looks like a single silver thread." },
    ],
  },
  {
    id: "c5_m3",
    chapter: "ch5",
    num: 3,
    title: "The Final Choice",
    location: "Sanctuary Altar",
    desc: "Stand at the heart of the sanctuary and decide the fate of the ancient chart connecting all three kingdoms.",
    requires: "c5_m2",
    spawn: { x: 310, z: -214, yaw: 0 },
    reward: { silver: 150, honor: 30, item: "Echoes of Bharat Seal" },
    collectible: "Sanctuary Seal",
    objectives: [
      { id: "c5m3_decide", type: "decision", text: "Make the final choice at the Sanctuary Altar", x: 310, z: -222, r: 7.0, label: "Sanctuary Altar" },
    ],
  },

  // ---- CHAPTER VI: The Shared Road (Eastern Frontier Epilogue) ----
  {
    id: "c6_m1",
    chapter: "ch6",
    num: 1,
    title: "Honey & Highway",
    location: "Honnegrove",
    desc: "Ride east along the straight Royal Highway to Honnegrove. Hear how the road has changed since your choice at the sanctuary and inspect the abandoned toll ledger.",
    requires: "c5_m3",
    spawn: { x: 472, z: 0, yaw: 1.57 },
    reward: { silver: 55, honor: 14, item: "Wax-Sealed Frontier Pass" },
    collectible: "Honnegrove Toll Notice",
    cutscene: {
      eyebrow: "CHAPTER VI · THE SHARED ROAD",
      line: "Beyond the palace arches, the straight frontier highway opens wide across millet fields, stone workshops, and apiary groves.",
      cam: [478, 8.2, 16, 504, 2.2, 0],
    },
    objectives: [
      { id: "c6m1_reach", type: "discover", text: "Arrive at Honnegrove along the Royal Highway", x: 500, z: 0, r: 10.0, label: "Honnegrove" },
      { id: "c6m1_talk", type: "talk", text: "Speak with apiarist Tara about the eastern traffic", x: 500, z: 0, r: 9.0, npc: "Tara", dialogue: "tara_ch6", label: "Tara" },
      { id: "c6m1_ledger", type: "inspect", text: "Inspect the weathered toll-post ledger", x: 512, z: -8, r: 5.5, label: "Toll Ledger", noteTitle: "Honnegrove Toll Notice", noteText: "Crossed out in thick ochre: ‘No cart carrying grain, salt, or books shall pay at this milestone.’" },
      { id: "c6m1_opt_hive", optional: true, type: "inspect", text: "Inspect the painted apiary stone beside the road", x: 488, z: 9, r: 5.2, label: "Apiary Stone", silver: 12, honor: 8, noteTitle: "Apiary Season Sign", noteText: "Locals paint amber stripes before rains so passing riders steer quietly past the hives." },
    ],
  },
  {
    id: "c6_m2",
    chapter: "ch6",
    num: 2,
    title: "Wheels of Stone",
    location: "Hampi",
    desc: "Travel northeast to the carved chariot yard at Hampi. Speak with stonecarver Shilpa and align the Chariot Direction Dial left for eastern travellers.",
    requires: "c6_m1",
    spawn: { x: 1680, z: -272, yaw: 0 },
    reward: { silver: 75, honor: 18, item: "Hampi Mason's Token" },
    collectible: "Chariot Survey Sketch",
    objectives: [
      { id: "c6m2_reach", type: "discover", text: "Reach the stone chariot courtyard at Hampi", x: 1680, z: -300, r: 12.0, label: "Hampi" },
      { id: "c6m2_talk", type: "talk", text: "Speak with stonecarver Shilpa", x: 1680, z: -300, r: 9.5, npc: "Shilpa", dialogue: "shilpa_ch6", label: "Shilpa" },
      { id: "c6m2_puzzle", type: "puzzle", text: "Align the Chariot Direction Dial at Hampi", x: 1680, z: -308, r: 7.0, label: "Chariot Dial", puzzle: { title: "Hampi Chariot Dial", prompt: "“First the chisel sets the wheel, then the dawn warms the stone, then travellers pass the gate.”", order: ["Wheel", "Sun", "Gate"], options: ["Gate", "Wheel", "Sun"] } },
      { id: "c6m2_opt_workshop", optional: true, type: "inspect", text: "Inspect the mason's unfinished wheel at Hampi", x: 1694, z: -294, r: 5.5, label: "Unfinished Wheel", silver: 15, honor: 10, noteTitle: "Apprentice Chisel Mark", noteText: "Tiny carved birds line the rim—Shilpa’s apprentices leave one on every wheel built for travellers." },
    ],
  },
  {
    id: "c6_m3",
    chapter: "ch6",
    num: 3,
    title: "Lanterns of Bharat",
    location: "Santepura Cloth Market",
    desc: "Deliver the final copy of your charter to Indira at Santepura and light the frontier dedication lantern concluding Veer's journey.",
    requires: "c6_m2",
    spawn: { x: 2448, z: 0, yaw: 1.57 },
    reward: { silver: 140, honor: 25, item: "Seal of the Open Road" },
    collectible: "Charter of the Shared Road",
    cutscene: {
      eyebrow: "EPILOGUE · SANTEPURA",
      line: "At the eastern edge of the trade circuit, indigo banners snap gently against warm dusk air as every village prepares a single lantern.",
      cam: [2454, 9.0, 18, 2484, 2.5, 0],
    },
    objectives: [
      { id: "c6m3_reach", type: "discover", text: "Ride into the Santepura cloth market", x: 2480, z: 0, r: 12.0, label: "Santepura" },
      { id: "c6m3_talk", type: "talk", text: "Deliver the Charter to Indira", x: 2480, z: 0, r: 9.5, npc: "Indira", dialogue: "indira_ch6", label: "Indira" },
      { id: "c6m3_dedicate", type: "dedication", text: "Light the eastern lantern and offer your dedication", x: 2480, z: -12, r: 7.0, label: "Frontier Lantern" },
      { id: "c6m3_opt_hasiru", optional: true, type: "discover", text: "Check the millet-road boundary stone near Hasiru", x: 2270, z: 0, r: 9.0, label: "Hasiru Fork", silver: 20, honor: 12, noteTitle: "Hasiru Milestone", noteText: "Farmers leave the outer millet rows for birds and mark shade trees along the road for foot pilgrims." },
    ],
  },
];

export const DIALOGUES = {
  devendra_intro: {
    npc: "Devendra",
    relKey: "Devendra",
    role: "Mysterious Monsoon Traveller",
    lines: [
      { text: "You have Raghav’s eyes. He sewed this letter into the lining of my saddlebag ten rains ago.", speaker: "Devendra" },
      { text: "I buried an empty urn for him. You let me believe he was dead.", speaker: "Veer" },
      { text: "The toll men searched every boat I took. Yesterday the last watchman left the pier. Read what your father wrote.", speaker: "Devendra" },
    ],
    choices: [
      {
        label: "Thank you, friend. I will protect his work. (+8 Honor)",
        honor: 8,
        bond: 15,
        decision: "devendra_trust",
        reply: "“Then take the packet resting beside the lantern. Look beneath your own roof before chasing the sea.”",
        journalNote: "Devendra entrusted Raghav's letter after sensing Veer's resolve.",
      },
      {
        label: "Who sent you? Why wait so long?",
        honor: 0,
        bond: 5,
        decision: "devendra_caution",
        reply: "“Toll collectors watched every rider out of the capital. Read the letter by the lantern—you will understand.”",
        journalNote: "Devendra warned that royal toll collectors hunted Raghav's chart.",
      },
      {
        label: "Hand it over and move on before trouble finds us. (−5 Honor)",
        honor: -5,
        bond: -10,
        decision: "devendra_cold",
        reply: "“Cold words for a son of Raghav. Still, my promise to him is kept. The packet lies beside the stall.”",
        journalNote: "Veer greeted Devendra with suspicion on the stormy evening.",
      },
    ],
  },
  meera_ch1: {
    npc: "Elder Meera",
    relKey: "Meera",
    role: "Harbour Pilot & Village Elder",
    reactiveLines: (st, p) => st.decisions.devendra_trust
      ? [{ text: "Devendra told me you greeted him with grace before he rode north. Your father would be proud of that steadiness.", speaker: "Elder Meera" }]
      : st.decisions.devendra_cold
        ? [{ text: "Devendra left looking worn—he said anger still guards your door, Veer. Do not carry that sharpness into Malabar.", speaker: "Elder Meera" }]
        : p.honor <= -10
          ? [{ text: "Whispers from the lane travel faster than tidewater. Guard your conduct once you leave home.", speaker: "Elder Meera" }]
          : [],
    lines: [
      { text: "So the journal finally surfaced. Your father often stood at this pier listening to the western tide before storms.", speaker: "Elder Meera" },
      { text: "Gather provisions at the stalls, then take the western pier road. Malabar holds the first piece he hid.", speaker: "Elder Meera" },
    ],
    choices: [
      {
        label: "I will bring back the truth for every village. (+10 Honor)",
        honor: 10,
        bond: 15,
        decision: "meera_oath",
        reply: "“Good. When you reach Malabar, speak softly and trust the salt-stained hands, not the gilded toll masters.”",
        journalNote: "Veer swore to preserve the shared route for every village.",
      },
      {
        label: "What else do you know of his disappearance?",
        honor: 3,
        bond: 6,
        decision: "meera_inquire",
        reply: "“He sailed west with two sealed brass cylinders. Only one merchant at Pepper Quay still remembers their mark.”",
        journalNote: "Elder Meera pointed Veer toward Pepper Quay in Malabar.",
      },
    ],
  },
  devi_malabar: {
    npc: "Devi",
    relKey: "Devi",
    role: "Pepper Quay Merchant",
    reactiveLines: (st, p) => p.honor <= -15
      ? [{ text: "I heard warnings about your temper before your boots touched the quay. Speak plainly and keep your hands off my scales.", speaker: "Devi" }]
      : st.decisions.meera_oath
        ? [{ text: "Meera’s boat runner said Raghav’s boy vowed to keep the sea route free. That buys you a warm cup of ginger tea here.", speaker: "Devi" }]
        : [],
    lines: [
      { text: "Raghav? Aye, he bought dried cloves and oiled linen here before the sea blockade tightened.", speaker: "Devi" },
      { text: "The night his shipment vanished, a fisherman pulled a waxed manifest up by the north rocks.", speaker: "Devi" },
    ],
    choices: [
      {
        label: "Share everything—I pledge the guild fair passage once this ends.",
        minHonor: 15,
        honor: 14,
        bond: 20,
        decision: "devi_ally",
        reply: "“By the monsoon lamps, you truly speak like Raghav! Take my pilot’s mark—no trader on Pepper Quay will shut a door to you.”",
        journalNote: "Veer's strong honor earned Devi's lasting guild alliance at Pepper Quay.",
      },
      {
        label: "I’ll compensate you for your time and help find the cargo. (+10 Honor)",
        honor: 10,
        bond: 14,
        decision: "devi_honest",
        reply: "“An honest traveller! Take my quay sketch too—it marks the cove where the tide boat lands.”",
        journalNote: "Devi shared her quay sketch after Veer offered honest help.",
      },
      {
        label: "Tell me quickly—did the guards take it? (−4 Honor)",
        honor: -4,
        bond: -10,
        decision: "devi_pushy",
        reply: "“Easy with your tone. Check the north beach yourself if you doubt a merchant’s word.”",
        journalNote: "Devi bristled at Veer's impatience on Pepper Quay.",
      },
    ],
  },
  meera_shipment: {
    npc: "Meera",
    relKey: "Meera",
    role: "Harbour Pilot",
    reactiveLines: (st) => st.decisions.devi_ally || st.decisions.devi_honest
      ? [{ text: "Devi sent word you dealt fairly on the quay. Pilots trust a name that merchants speak warmly.", speaker: "Meera" }]
      : st.decisions.devi_pushy
        ? [{ text: "Devi said you rattled her stalls like a toll collector. Remember—fear closes doors faster than storm shutters.", speaker: "Meera" }]
        : [],
    lines: [
      { text: "The waxed chest never sank—the night tide carried it across the channel straight to Tide Isle.", speaker: "Meera" },
      { text: "Board the moored sailboat with E or swim across the shallows. Remember: moon lifts the tide, wave carries the boat, star brings it home.", speaker: "Meera" },
    ],
    choices: [
      {
        label: "Thank you, Meera. I will share what I recover. (+6 Honor)",
        honor: 6,
        bond: 12,
        decision: "meera_tide",
        reply: "“Fair winds, Veer. Turn the dial calmly—no haste defeats the sea.”",
        journalNote: "Meera gave the tidal sequence: Moon → Wave → Star.",
      },
    ],
  },
  kannan_ch3: {
    npc: "Kannan",
    relKey: "Kannan",
    role: "Sahyadri Forest Keeper",
    reactiveLines: (st, p) => p.honor >= 25
      ? [{ text: "Even up in the mist we heard of a traveller paying his way along Malabar. Sit near the brazier—the mountain welcomes you.", speaker: "Kannan" }]
      : p.honor <= -15
        ? [{ text: "The birds went quiet before you crossed the bridge. Step carefully—these woods keep no patience for raiders.", speaker: "Kannan" }]
        : [],
    lines: [
      { text: "Your father stayed three rainy seasons watching our sluice stones above the falls.", speaker: "Kannan" },
      { text: "He said kings measure borders in steel, yet the hills measure them in rain. Inspect the cairn north of here.", speaker: "Kannan" },
    ],
    choices: [
      {
        label: "I swear the sluice markers stay untouched by tax collectors.",
        minHonor: 25,
        honor: 15,
        bond: 22,
        decision: "kannan_sworn",
        reply: "“Then the keepers of Sahyadri are your kin. Remember the flood order: Cloud, Drop, River.”",
        journalNote: "Kannan entrusted the keepers' pledge to Veer above the falls.",
      },
      {
        label: "I will tread lightly and guard these groves. (+10 Honor)",
        honor: 10,
        bond: 14,
        decision: "kannan_respect",
        reply: "“The forest remembers gentle footsteps. Look below the gorge lip once you read the stone.”",
        journalNote: "Kannan respected Veer's pledge to guard the Sahyadri groves.",
      },
      {
        label: "Show me the fastest shortcut to the fragment.",
        honor: 0,
        bond: -4,
        decision: "kannan_direct",
        reply: "“Patience keeps travelers alive in the mist. Read the survey cairn north first.”",
        journalNote: "Kannan directed Veer to the northern survey cairn.",
      },
    ],
  },
  revati_ch4: {
    npc: "Revati",
    relKey: "Revati",
    role: "Royal Temple Historian",
    reactiveLines: (st, p) => st.decisions.kannan_sworn || st.decisions.kannan_respect
      ? [{ text: "A forest runner brought a cedar leaf from Kannan—it means you honoured the Sahyadri stones.", speaker: "Revati" }]
      : p.honor <= -15
        ? [{ text: "The temple bells ring softly for scholars, not brigands. Keep your blade sheathed inside these walls.", speaker: "Revati" }]
        : [],
    lines: [
      { text: "Welcome inside the sandstone gate, Veer. Raghav spent whole nights copying the colonnade verses by oil lamp.", speaker: "Revati" },
      { text: "Read the inscribed pillar beside the east wall, then ride to Sun Watch before dusk seals the cipher.", speaker: "Revati" },
    ],
    choices: [
      {
        label: "I will guard these verses so no palace decree erases them.",
        minHonor: 35,
        honor: 16,
        bond: 22,
        decision: "revati_ally",
        reply: "“You carry more than his compass—you carry his conscience. When you reach Sun Watch, trace Tide, River, then Star.”",
        journalNote: "Revati named Veer guardian of the colonnade rubbings.",
      },
      {
        label: "History belongs to all people—I will record it faithfully. (+12 Honor)",
        honor: 12,
        bond: 14,
        decision: "revati_scholar",
        reply: "“Spoken like your father. May the lamps guide your reading through Vijayanagara.”",
        journalNote: "Revati encouraged Veer to document Vijayanagara's inscriptions.",
      },
      {
        label: "Did the palace guards threaten my father?",
        honor: 0,
        bond: 4,
        decision: "revati_guard",
        reply: "“They feared open trade routes they could not tax. That is why he carried the last key north.”",
        journalNote: "Revati explained why the royal court sought to suppress the chart.",
      },
    ],
  },
  tara_ch6: {
    npc: "Tara",
    relKey: "Tara",
    role: "Forest Apiarist · Honnegrove",
    reactiveLines: (st) => st.ending === "scholar"
      ? [{ text: "Riders already carry inked copies of your father’s chart past my hives! Even young cart-boys hum when they pass the empty toll post.", speaker: "Tara" }]
      : st.ending === "guardian"
        ? [{ text: "The quiet keepers stopped by yesterday—they say the sanctuary ridge stays hidden and safe, while grain carts roll freely below.", speaker: "Tara" }]
        : [{ text: "Word says you refused to sit still even after the sanctuary. Good—roads forget their songs when no one walks them.", speaker: "Tara" }],
    lines: [
      { text: "Listen for the bees before you gather honey. When the pitch rises, put down the basket—same rule holds for kingdoms.", speaker: "Tara" },
      { text: "Check the weathered toll ledger east of my hives. You’ll see what your journey changed.", speaker: "Tara" },
    ],
    choices: [
      {
        label: "May this road always stay sweet for travellers. (+10 Honor)",
        honor: 10,
        bond: 15,
        decision: "tara_blessing",
        reply: "“Take a jar of wild blossom wax for your satchel. Shilpa in Hampi is waiting by the stone chariot.”",
        journalNote: "Tara shared blossom wax and news of open grain carts along the Royal Highway.",
      },
      {
        label: "Are the toll men truly gone from the eastern pass?",
        honor: 3,
        bond: 8,
        decision: "tara_inquire",
        reply: "“Every last pike folded back toward the fort. Read the crossed-out ledger beside the tree line.”",
        journalNote: "Tara confirmed the Honnegrove toll post stands abandoned.",
      },
    ],
  },
  shilpa_ch6: {
    npc: "Shilpa",
    relKey: "Shilpa",
    role: "Chariot Stonecarver · Hampi",
    reactiveLines: (st) => st.decisions.devendra_trust
      ? [{ text: "Old Devendra stopped by our stone yard on his way west! He told me Raghav’s son kept his oath from the very first storm.", speaker: "Shilpa" }]
      : [{ text: "So you are the traveller the whole east road talks about. My father cut these wheels—I kept waiting for a chart worthy of them.", speaker: "Shilpa" }],
    lines: [
      { text: "Before you ride on to Santepura, align our direction dial north of the chariot so new pilgrims never lose the road in monsoon haze.", speaker: "Shilpa" },
      { text: "Remember our carving hymn: first the chisel sets the Wheel, then dawn warms the Sun, then travellers pass the Gate.", speaker: "Shilpa" },
    ],
    choices: [
      {
        label: "Your father’s wheels carry the story further than any crown. (+10 Honor)",
        honor: 10,
        bond: 16,
        decision: "shilpa_praise",
        reply: "“Keep saying that and I’ll carve a compass bird on your saddle! Align the dial and carry the charter east to Indira.”",
        journalNote: "Shilpa taught the Chariot Dial order: Wheel → Sun → Gate.",
      },
      {
        label: "Tell me how to reach Santepura before dusk.",
        honor: 2,
        bond: 6,
        decision: "shilpa_route",
        reply: "“Take the straight road straight through the east bazaar—Indira’s indigo banners catch the wind a mile off.”",
        journalNote: "Shilpa gave clear directions east along the highway to Santepura.",
      },
    ],
  },
  indira_ch6: {
    npc: "Indira",
    relKey: "Indira",
    role: "Cloth Market Steward · Santepura",
    reactiveLines: (st, p) => p.honor >= 50
      ? [{ text: "We weavers hung fresh indigo outside every stall when runners told us an Honorable traveller was coming from the west!", speaker: "Indira" }]
      : st.ending === "scholar"
        ? [{ text: "Our cotton boats will carry your copies all the way down to the coast next season. Raghav’s work breathes again.", speaker: "Indira" }]
        : [{ text: "Here sits the farthest stall on the eastern road—and somehow the stories of Malabar still reached us before you did.", speaker: "Indira" }],
    lines: [
      { text: "A trader once brought indigo through the monsoon and arrived with blue feet. Every road leaves its color on us, Veer.", speaker: "Indira" },
      { text: "Light the brass dedication lantern just north of the bazaar and decide who you walk this road for.", speaker: "Indira" },
    ],
    choices: [
      {
        label: "Thank you for keeping the eastern stalls open to everyone. (+12 Honor)",
        honor: 12,
        bond: 18,
        decision: "indira_warm",
        reply: "“Go light the dusk lantern, friend. Bharat is larger—and kinder—than any single map.”",
        journalNote: "Indira welcomed Veer at the eastern terminus of the trade circuit.",
      },
    ],
  },
};

export const ACHIEVEMENTS = [
  { id: "the_journey_begins", icon: "📜", name: "The Journey Begins", desc: "Complete Chapter I — The Forgotten Letter.", cond: "Finish all 3 Chapter I missions." },
  { id: "village_friend", icon: "🤝", name: "Village Friend", desc: "Earn the trust of the people through honorable deeds.", cond: "Reach Honor +25 or higher." },
  { id: "explorer_of_malabar", icon: "⛵", name: "Explorer of Malabar", desc: "Complete Chapter II — Secrets of Malabar.", cond: "Finish all 4 Chapter II missions." },
  { id: "guardian_of_forest", icon: "🌿", name: "Guardian of the Forest", desc: "Complete Chapter III — Whispers of the Sahyadri.", cond: "Finish all 4 Chapter III missions." },
  { id: "secrets_of_vijayanagara", icon: "🏛", name: "Secrets of Vijayanagara", desc: "Complete Chapter IV — The Lost Kingdom.", cond: "Finish all 4 Chapter IV missions." },
  { id: "master_cartographer", icon: "🧭", name: "Master Cartographer", desc: "Unite all three ancient map fragments.", cond: "Collect Malabar, Sahyadri & Vijayanagara fragments (3/3)." },
  { id: "honorable_traveller", icon: "☀", name: "Honorable Traveller", desc: "Walk the monsoon road with great integrity.", cond: "Reach Honor +50 or higher." },
  { id: "treasure_of_history", icon: "💎", name: "Treasure of History", desc: "Gather rare letters, inscriptions, and relics.", cond: "Discover 5+ journal entries or relics." },
  { id: "echoes_of_bharat", icon: "✨", name: "Echoes of Bharat", desc: "Reach the Forgotten Sanctuary and choose Bharat's legacy.", cond: "Complete Chapter V — The Final Choice." },
  { id: "shared_road", icon: "🪔", name: "Keeper of the Shared Road", desc: "Complete Chapter VI across the Eastern Frontier and light the Santepura lantern.", cond: "Finish all 3 Chapter VI missions." },
  { id: "complete_journey", icon: "🏆", name: "The Complete Journey", desc: "Complete every single mission in the campaign.", cond: "Complete all 21 story missions." },
];

export const NPC_CODEX = [
  { name: "Veer", role: "Protagonist · Traveller", bio: "Son of missing cartographer Raghav. Sets out across Malabar, Sahyadri, Vijayanagara, and the Eastern Frontier to uncover the truth behind an ancient shared route." },
  { name: "Raghav", role: "Missing Royal Cartographer", bio: "Documented the free coastal-to-kingdom trade route before vanishing ten monsoons ago to keep the chart out of toll collectors' hands." },
  { name: "Devendra", relKey: "Devendra", role: "Mysterious Monsoon Merchant", bio: "A weathered courier who carried Raghav's sealed packet through ten stormy seasons to deliver it to Veer." },
  { name: "Elder Meera", relKey: "Meera", role: "Harbour Pilot · Malabar", bio: "Keeper of coastal tide lore who remembers Raghav's departure and guards the village lanterns." },
  { name: "Devi", relKey: "Devi", role: "Pepper Quay Trader", bio: "Sharp-eyed spice merchant who last supplied Raghav before his voyage across the strait." },
  { name: "Kannan", relKey: "Kannan", role: "Forest Keeper · Sahyadri", bio: "Steward of the misty mountain groves and the ancient rainwater sluice shrine beside the falls." },
  { name: "Revati", relKey: "Revati", role: "Historian · Vijayanagara", bio: "Scholar of temple colonnade inscriptions who preserved the final clues pointing north to Ivory Fort." },
  { name: "Tara", relKey: "Tara", role: "Forest Apiarist · Honnegrove", bio: "Keeper of roadside hives who watches the eastern Royal Highway stay free of toll collectors." },
  { name: "Shilpa", relKey: "Shilpa", role: "Stonecarver · Hampi", bio: "Daughter of the stone chariot's master mason, guiding travellers east toward Santepura." },
  { name: "Indira", relKey: "Indira", role: "Cloth Market Steward · Santepura", bio: "Host of the eastern cloth market whose dusk lantern unites the coastal and frontier roads." },
];

export function validateStory(raw) {
  if (raw && typeof raw === "object" && raw._v === 1 &&
    ["completedMissions","notes","fragments","dialogueHistory","discoveredLocations"].every(k=>Array.isArray(raw[k])) &&
    ["completedObjectives","bestTimes","achievements","decisions"].every(k=>raw[k] && typeof raw[k]==="object")) {
    raw.relationships = raw.relationships && typeof raw.relationships === "object" ? raw.relationships : {};
    raw.completedOptional = raw.completedOptional && typeof raw.completedOptional === "object" ? raw.completedOptional : {};
    raw.failedMission ??= null;
    return raw;
  }
  const base = {
    _v: 1,
    mode: "story", // "story" | "freeroam" | "demo"
    chapterId: "ch1",
    activeMissionId: null,
    completedMissions: [],
    completedObjectives: {}, // missionId -> [objId...]
    completedOptional: {}, // missionId -> [optId...]
    bestTimes: {}, // missionId -> seconds
    missionStartAt: 0,
    fragments: [], // "malabar", "sahyadri", "vijayanagara"
    notes: [], // [{ title, text, date }]
    decisions: {}, // key -> label
    relationships: {}, // npcRelKey -> score (-20..100)
    dialogueHistory: [], // [{ speaker, text }]
    achievements: {}, // id -> ISO date string
    discoveredLocations: [],
    ending: null,
    dedication: null,
    failedMission: null,
    playtime: 0,
    checkpoint: null,
    journalUnread: false,
  };
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    _v: 1,
    completedMissions: Array.isArray(raw.completedMissions) ? raw.completedMissions : [],
    completedObjectives: raw.completedObjectives && typeof raw.completedObjectives === "object" ? raw.completedObjectives : {},
    completedOptional: raw.completedOptional && typeof raw.completedOptional === "object" ? raw.completedOptional : {},
    bestTimes: raw.bestTimes && typeof raw.bestTimes === "object" ? raw.bestTimes : {},
    fragments: Array.isArray(raw.fragments) ? raw.fragments : [],
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    decisions: raw.decisions && typeof raw.decisions === "object" ? raw.decisions : {},
    relationships: raw.relationships && typeof raw.relationships === "object" ? raw.relationships : {},
    dialogueHistory: Array.isArray(raw.dialogueHistory) ? raw.dialogueHistory : [],
    achievements: raw.achievements && typeof raw.achievements === "object" ? raw.achievements : {},
    discoveredLocations: Array.isArray(raw.discoveredLocations) ? raw.discoveredLocations : [],
  };
}

export function createStoryEngine(api) {
  const {
    T, scene, group, floor, height, dist, say, panel, button, close, save,
    honor, chime, tone, getP, setFocus, setPin, getTime, getCam, setCamFree,
    setCut, setMode, isActive, openSettings, openWorldMap, openPause, returnToMenu,
    openSideQuests, toggleFull, getActors, getResidentByName, setHeroTransform,
    getGameState, onJournalOpen,
  } = api;

  let beacons = [];
  const drawMarket=marketScene(api);
  const incident=st=>st?.activeMissionId==="c1_m1" && st.market && !st.market.outcome ? st.market : null;
  const riderPace=11.25;
  function marketTarget(event){
    const [x,z,label,text]={
      choice:[-25.5,-2,"Festival alarm","E · Decide who to help at the market lantern"],
      rescue:[-16.9,1.22,"Overturned cart","Reach the cart and press E to free the vendor"],
      escort:event.waiting?[event.vx,event.vz,"Vendor","Return to the vendor to resume the escort"]:[-35,0,"Pier shelter","Lead the vendor west to the pier. Stay within 7 m."],
      chase:[event.x,0,"Toll rider","Hold W + Shift to catch the rider before the temple"],
      lost:[64,0,"Dropped seal","Recover the seal on the temple road with E"]
    }[event.stage];
    return {x,z,label,text,id:"market_"+event.stage,type:"market"};
  }
  function resolveMarket(outcome){
    const p=ensure(),st=p.story,e=incident(st);
    if(!e)return;
    e.outcome=outcome;
    const [silver,renown,line]={
      rescued:[30,15,"The vendor slipped me a pouch of silver. Her mother once ferried Father across the backwaters."],
      caught:[45,5,"I caught the toll rider. The seal bears a broken sun. His trail saddle now belongs to me."],
      recovered:[12,2,"The rider escaped but dropped the seal. Someone has filed the sun in half."],
      stayed:[0,0,"I stayed with Devendra. The ferry crew went to help the vendor."]
    }[outcome];
    if(outcome==="caught")p.saddle=true;
    if(!st.marketRewarded){
      p.silver+=silver;
      if(renown)honor(renown,"Festival of Lights");
      if(silver)st.marketRewarded=true;
      if(silver)showToast("ach",outcome==="caught"?"Trail saddle earned":"The lantern road","+"+silver+" silver · +"+renown+" honor");
    }
    addJournalNote("The lantern road · "+outcome,line);
    drawMarket(p,null,getTime(),0);
    chime(740);
    syncBeacons();save();
    if(outcome==="caught" || outcome==="rescued"){
      const caught=outcome==="caught";
      const x=p.x,z=p.z,h=floor(x,z);
      const line=caught?"The rider dropped his saddlebag. A broken sun on the seal… Devendra will know whose mark it is.":"She’s safe. Her mother ferried Father across these waters. I need to speak to Devendra.";
      api.setHeroTransform(x,z,caught?-Math.PI/2:Math.PI/2);
      playCutscene({eyebrow:caught?"King’s road · Seal recovered":"Malabar · Safe at the pier",
        speaker:"Veer",line,dur:4.8,cam:[x+(caught?-3:3),h+2.25,z+2.3,x,h+(caught?1.85:1.32),z]},
        ()=>say("Return to Devendra at the market lantern"));
    }else say(outcome==="stayed"?"E · Speak to Devendra":"Return to Devendra at the market lantern");
  }
  function marketChoice(){
    const e=incident(ensure().story);
    if(!e || e.stage!=="choice")return;
    panel("The lantern road","<p>A toll rider has taken Devendra’s seal. His horse knocked over a spice cart. A vendor is pinned beneath the shaft.</p><p>The ferry crew can help her, but the rider is heading for King’s Bridge.</p>",null);
    const start=stage=>{
      close();
      e.stage=stage;
      setPin(null);
      if(stage==="chase"){
        e.x=-11;e.ready=1.25;
        api.setHeroTransform(-22,0,Math.PI/2);
        setMode("horse");
      }else{
        api.setHeroTransform(-24,0,Math.PI/2);
        setMode("foot");
      }
      syncBeacons();save();
    };
    button("Chase the rider · Win a trail saddle",()=>start("chase"));
    button("Free the vendor · Earn 15 honor",()=>start("rescue"));
    button("Stay with Devendra",()=>{close();setMode("foot");api.setHeroTransform(-25.5,-1.6,-Math.PI/2);resolveMarket("stayed")});
  }
  function marketTick(p,e,dt){
    if(e.stage==="choice"){setFocus(["Choose who to help",marketChoice]);return;}
    if(e.stage==="chase"){
      if(e.ready>0){
        if(api.getGameState().forward)e.ready=0;
        else {e.ready=Math.max(0,e.ready-dt);return;}
      }
      e.x=Math.min(64,e.x+riderPace*dt);
      if(p.mode==="horse" && Math.hypot(e.x-p.x,p.z)<3.3)return resolveMarket("caught");
      if(e.x>=64){
        e.stage="lost";syncBeacons();save();say("The rider dropped the seal near the temple");
      }else if(beacons[0])beacons[0].mesh.position.set(e.x,floor(e.x,0),0);
    }else if(e.stage==="escort"){
      const gap=Math.hypot(p.x-e.vx,p.z-e.vz);
      if(gap>7){
        if(!e.waiting){e.waiting=true;syncBeacons();say("Return to the vendor");}
        return;
      }
      if(e.waiting){e.waiting=false;syncBeacons();}
      if(gap>1.35){
        const step=Math.min(gap-1.35,dt*5.3)/gap;
        e.vx+=(p.x-e.vx)*step;e.vz+=(p.z-e.vz)*step;
      }
      if(Math.hypot(e.vx+35,e.vz)<4 && Math.hypot(p.x+35,p.z)<3.5)resolveMarket("rescued");
    }else if(dist(p,marketTarget(e))<2.9){
      if(e.stage==="lost")setFocus(["Recover the seal",()=>resolveMarket("recovered")]);
      else setFocus(["Lift the cart shaft",()=>{
        e.stage="escort";e.vx=-16.9;e.vz=1.22;
        api.setHeroTransform(p.x,p.z,-Math.PI/2);
        syncBeacons();save();say("Walk west with the vendor");
      }]);
    }
  }
  let devendraMesh = null;
  let toastTimer = null;
  let achQueue = [];
  let achShowing = false;
  let photoActive = false;
  let photoFilterIdx = 0, photoBase = "";
  let loading = false;
  // Resolve the house after the seeded village has been built. Keep the exported data immutable.
  const missions = MISSIONS.map(m => ({...m, objectives: m.objectives.map(o =>
    o.homeOffset == null ? o : {...o, z: api.homeZ + o.homeOffset})}));
  function currentObjective() {
    const st = getP()?.story;
    if (!st?.activeMissionId || st.mode === "freeroam") return null;
    if(incident(st))return marketTarget(st.market);
    return missionById(st.activeMissionId)?.objectives.find(o => !o.optional && !st.completedObjectives[st.activeMissionId]?.includes(o.id));
  }
  function pendingOptionals(m, st) {
    if (!m) return [];
    const doneOpt = st.completedOptional?.[m.id] || [];
    return m.objectives.filter(o => o.optional && !doneOpt.includes(o.id));
  }
  function relationshipScore(key, st = ensure().story) {
    return Math.max(-20, Math.min(100, st.relationships?.[key] || 0));
  }
  function relationshipTier(score) {
    if (score <= -5) return "Strained";
    if (score < 10) return "Stranger";
    if (score < 25) return "Acquaintance";
    if (score < 45) return "Trusted";
    return "Sworn Ally";
  }
  function adjustRelationship(key, delta) {
    if (!key || !delta) return;
    const p = ensure();
    const st = p.story;
    st.relationships ??= {};
    const next = Math.max(-20, Math.min(100, (st.relationships[key] || 0) + delta));
    st.relationships[key] = next;
    if (p.bonds) p.bonds[key] = (p.bonds[key] || 0) + delta;
    showToast("journal", `${key} · Trust ${delta > 0 ? "+" : ""}${delta}`, `${relationshipTier(next)} (${next})`);
  }
  let activeDialogue = null;
  let activeCutscene = null;
  let typingTimer = null;

  const ensure = () => {
    const p = getP();
    if (p.story?._v !== 1) p.story = validateStory(p.story);
    return p;
  };

  function missionById(id) { return missions.find((m) => m.id === id); }
  function chapterById(id) { return CHAPTERS.find((c) => c.id === id); }
  function chapterMissions(chId) { return missions.filter((m) => m.chapter === chId); }

  function isChapterUnlocked(chId, st) {
    const ch = chapterById(chId);
    if (!ch || !ch.requires) return true;
    return chapterMissions(ch.requires).every((m) => st.completedMissions.includes(m.id));
  }
  function isMissionUnlocked(m, st) {
    if (!m.requires) return true;
    return st.completedMissions.includes(m.requires);
  }
  function chapterStats(chId, st) {
    const list = chapterMissions(chId);
    const done = list.filter((m) => st.completedMissions.includes(m.id)).length;
    const pct = list.length ? Math.round((done / list.length) * 100) : 0;
    const unlocked = isChapterUnlocked(chId, st);
    const status = !unlocked ? "Locked" : done === list.length ? "Completed" : list.some((m) => m.id === st.activeMissionId) || done > 0 ? "In Progress" : "Available";
    return { done, total: list.length, pct, unlocked, status };
  }

  function formatTime(sec) {
    if (!sec || sec <= 0) return "—";
    const m = Math.floor(sec / 60), s = Math.round(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  // ---- Toast notifications (Journal / Achievement / Honor) ----
  function showToast(kind, title, sub) {
    let host = document.getElementById("storyToasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "storyToasts";
      document.body.appendChild(host);
    }
    const el = document.createElement("div");
    el.className = "stToast " + kind;
    el.innerHTML = `<div class="stIcon">${kind === "ach" ? "🏆" : kind === "journal" ? "📜" : "✦"}</div><div><strong>${title}</strong><small>${sub || ""}</small></div>`;
    while (host.childElementCount >= 2) host.firstElementChild.remove();
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add("in"));
    setTimeout(() => {
      el.classList.remove("in");
      setTimeout(() => el.remove(), 420);
    }, kind === "ach" ? 4200 : 3000);
  }

  function unlockAchievement(id) {
    const p = ensure();
    const st = p.story;
    if (st.achievements[id]) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    st.achievements[id] = new Date().toLocaleDateString();
    chime(587.33);
    setTimeout(() => chime(880), 220);
    showToast("ach", "Achievement Unlocked · " + def.name, def.desc);
    save();
  }

  function checkAutoAchievements() {
    const p = ensure();
    const st = p.story;
    if (p.honor >= 25) unlockAchievement("village_friend");
    if (p.honor >= 50) unlockAchievement("honorable_traveller");
    if (st.fragments.length >= 3) unlockAchievement("master_cartographer");
    if ((st.notes.length + (p.loot?.length || 0)) >= 5) unlockAchievement("treasure_of_history");
    if (chapterStats("ch1", st).done === 3) unlockAchievement("the_journey_begins");
    if (chapterStats("ch2", st).done === 4) unlockAchievement("explorer_of_malabar");
    if (chapterStats("ch3", st).done === 4) unlockAchievement("guardian_of_forest");
    if (chapterStats("ch4", st).done === 4) unlockAchievement("secrets_of_vijayanagara");
    if (chapterStats("ch6", st).done === 3) unlockAchievement("shared_road");
    if (st.completedMissions.length >= MISSIONS.length) unlockAchievement("complete_journey");
    if (st.ending) unlockAchievement("echoes_of_bharat");
  }

  function addJournalNote(title, text) {
    const p = ensure();
    const st = p.story;
    if (st.notes.some((n) => n.title === title)) return;
    st.notes.push({ title, text, date: new Date().toLocaleDateString() });
    st.journalUnread = true;
    showToast("journal", "Journal Updated", title);
    checkAutoAchievements();
  }

  // ---- 3D Objective Beacons & Devendra NPC ----
  function clearBeacons() {
    for (const b of beacons) {
      scene.remove(b.mesh);
      b.mesh.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    }
    beacons = [];
    if (devendraMesh) { devendraMesh.visible = false; }
  }

  function spawnDevendra(x, z) {
    if (!devendraMesh) {
      devendraMesh = api.person(0x6b281c);
    }
    devendraMesh.position.set(x, floor(x, z), z);
    devendraMesh.visible = true;
    devendraMesh.rotation.y = -0.7;
  }

  function addBeacon(obj, isOptional = false) {
    const g = group(scene, obj.x, floor(obj.x, obj.z), obj.z);
    const ring = new T.Mesh(
      new T.TorusGeometry(isOptional ? 0.42 : 0.54, 0.016, 8, 28).rotateX(Math.PI / 2),
      new T.MeshBasicMaterial({ color: isOptional ? 0x5ed6be : 0xf4c455, transparent: true, opacity: isOptional ? 0.62 : 0.72 }),
    );
    ring.position.y = 0.08;
    g.add(ring);
    const diam = new T.Mesh(
      new T.OctahedronGeometry(isOptional ? 0.13 : 0.17),
      new T.MeshBasicMaterial({ color: isOptional ? 0x93f2df : 0xffe28a, transparent: true, opacity: isOptional ? 0.82 : 0.92 }),
    );
    diam.position.y = isOptional ? 2.2 : 2.65;
    g.add(diam);
    // Physical clues at the marked site, all owned and disposed by this beacon.
    if (["collect", "inspect"].includes(obj.type) && !/pillar|stone/.test(obj.id)) {
      const clue = new T.Group();
      g.add(clue);
      const compass = obj.id === "c1m2_keepsake";
      const book = /ledger|journal/.test(obj.id);
      const supplies = obj.id === "c1m3_supplies";
      const part = (geo, color, y, metalness = 0) => {
        const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({color, metalness, roughness: metalness ? .28 : .78}));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.y = y;
        clue.add(mesh);
        return mesh;
      };
      if (compass) {
        part(new T.CylinderGeometry(.135,.14,.045,40),0xc79643,.028,.82);
        part(new T.CylinderGeometry(.116,.116,.01,40),0xffebbd,.055);
        part(new T.BoxGeometry(.022,.01,.208),0x982815,.066,.25).rotation.y=.4;
      } else {
        const thick = supplies ? .27 : book ? .08 : .025;
        part(new T.BoxGeometry(.39,thick,.29), supplies ? 0x946239 : 0xf1dbac,thick/2);
        if (book) {
          part(new T.BoxGeometry(.42,.02,.31),0x562719,thick);
          part(new T.BoxGeometry(.42,.014,.31),0x562719,0);
          part(new T.BoxGeometry(.025,thick,.31),0x401b0b,thick*.5).position.x=-.196;
          for(const side of [-1,1]){
            part(new T.BoxGeometry(.36,.003,.005),0xc68c3a,thick+.011,.55).position.z=side*.128;
            part(new T.BoxGeometry(.005,.003,.258),0xc68c3a,thick+.011,.55).position.x=side*.18;
          }
          for(let i=0;i<5;i++)
            part(new T.BoxGeometry(.392,.002,.291),0xbd9e64,.015+i*.012);
        }
        part(new T.BoxGeometry(.035,.035+thick,.31),0x6c3623,thick/2);
        part(new T.CylinderGeometry(.05,.052,.023,24),0x962114,thick+.025);
        part(new T.CylinderGeometry(.034,.034,.005,8),0xc38f41,thick+.038,.52);
      }
      clue.position.y = compass ? .52 : book ? .246 : .035;
      clue.rotation.y = .32;
    }
    beacons.push({ mesh: g, diam, ring, obj, isOptional });
  }

  function syncBeacons() {
    clearBeacons();
    const p = ensure();
    const st = p.story;
    if (st.mode === "freeroam" || !st.activeMissionId) return;
    const m = missionById(st.activeMissionId);
    const curObj = currentObjective();
    if (!curObj) return;
    if(incident(st)){addBeacon(curObj,false);return;}
    if (curObj.id.startsWith("c1m1_")) spawnDevendra(-27.8, -1.6);
    if (curObj.type !== "journal") addBeacon(curObj, false);
    for (const opt of pendingOptionals(m, st)) addBeacon(opt, true);
  }

  // ---- Overlay Helper (Full-screen dark translucent antique-gold UI screens) ----
  function getStoryOverlay() {
    const v = document.getElementById("veil");
    if (v) v.hidden = true;
    let ov = document.getElementById("storyUI");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "storyUI";
      document.body.appendChild(ov);
    }
    ov.hidden = false;
    api.freeze();
    // Exit pointer lock AFTER ov.hidden=false so pointerlockchange knows an overlay is open & won't trigger pause()!
    try { document.exitPointerLock?.(); } catch {}
    return ov;
  }
  function closeStoryOverlay() {
    api.voices?.stop();
    document.body.classList.remove("veerMaran");
    const ov = document.getElementById("storyUI");
    if (ov) { ov.hidden = true; ov.className = ""; ov.innerHTML = ""; ov.style.backgroundImage = ""; }
    if (typingTimer) { clearInterval(typingTimer); typingTimer = null; }
    activeDialogue = null;
    api.resumeIfInGame?.();
  }

  function showLoaderBrief(title, sub, cb) {
    let ov = document.getElementById("missionLoad");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "missionLoad";
      document.body.appendChild(ov);
    }
    ov.innerHTML = `<div class="mlBox"><small>${sub}</small><h2>${title}</h2><div class="mlBar"><i></i></div></div>`;
    ov.classList.add("show");
    setTimeout(() => {
      cb?.();
      setTimeout(() => ov.classList.remove("show"), 350);
    }, 680);
  }

  // ---- Cinematic Cutscene Player (Streams lazy-loaded MP4 with automatic 3D camera fallback!) ----
  function ensureCutCss() {
    if (document.getElementById("cutVideoCss")) return;
    const st = document.createElement("style");
    st.id = "cutVideoCss";
    st.textContent = `
      #cutVideo{position:fixed;inset:0;z-index:28;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .4s ease}
      #cutVideo.on{opacity:1}
      #cutVideo video{width:100%;height:100%;object-fit:contain;background:#000}
      #cutVideo .cvBarTop,#cutVideo .cvBarBot{position:fixed;left:0;right:0;height:8.5vh;background:#000;z-index:29;pointer-events:none}
      #cutVideo .cvBarTop{top:0}
      #cutVideo .cvBarBot{bottom:0}
      #cutVideo .cvCap{position:fixed;left:50%;bottom:10.5vh;transform:translateX(-50%);width:min(900px,90vw);text-align:center;z-index:30;pointer-events:none;text-shadow:0 2px 12px #000,0 0 24px #000c}
      #cutVideo .cvCap small{display:block;font:bold 11px Arial;letter-spacing:.26em;text-transform:uppercase;color:#f3cb72;margin-bottom:6px}
      #cutVideo .cvCap p{margin:0;font:clamp(15px,2.2vw,22px)/1.45 Georgia;color:#fff4da}
      #cutVideo .cvSkip{position:fixed;top:2.4vh;right:2.6vw;z-index:31;margin:0;padding:8px 16px;background:rgba(16,10,8,.76);border:1px solid #e6ba6499;border-radius:99px;color:#ffe6aa;font:11px Arial;letter-spacing:.18em;text-transform:uppercase;cursor:pointer}
      #cutVideo .cvSkip:hover{background:rgba(124,36,22,.88);border-color:#ffd980;color:#fff}
    `;
    document.head.appendChild(st);
  }
  let endTimer;
  function closeCutVideo() {
    clearTimeout(endTimer);
    const ov = document.getElementById("cutVideo");
    if (!ov) return;
    ov.classList.remove("on");
    const vid = ov.querySelector("video");
    if (vid) {
      vid.onerror = null;
      vid.onended = null;
      try { vid.pause(); vid.removeAttribute("src"); vid.load(); } catch {}
    }
    setTimeout(() => { if (!ov.classList.contains("on")) ov.remove(); }, 380);
  }
  function playCutscene(cfg, onDone) {
    if (!cfg) return onDone?.();
    api.clearInput();
    for (const b of beacons) b.diam.visible = b.ring.visible = false;
    try { document.exitPointerLock?.(); } catch {}
    const hud = document.getElementById("hud");
    const vl = document.getElementById("veil");
    if (hud) hud.hidden = true;
    if (vl) vl.hidden = true;
    if (cfg.video) {
      ensureCutCss();
      const prev = document.getElementById("cutVideo");
      if (prev) prev.remove();
      const ov = document.createElement("div");
      ov.id = "cutVideo";
      ov.innerHTML = `<div class="cvBarTop"></div><video playsinline autoplay preload="auto"></video><div class="cvBarBot"></div><div class="cvCap"><small>${cfg.eyebrow || "THE MONSOON TRAIL"}</small><p>${cfg.line || ""}</p></div><button class="cvSkip" type="button">Skip Cutscene (Space)</button>`;
      document.body.appendChild(ov);
      const vid = ov.querySelector("video");
      const skipBtn = ov.querySelector(".cvSkip");
      const playing = activeCutscene = { ...cfg, isVideo: true, start: getTime(), dur: 30, onDone };
      setCut?.(activeCutscene);
      requestAnimationFrame(() => { if (activeCutscene === playing) ov.classList.add("on"); });
      skipBtn.onclick = skipCutscene;
      vid.onended = () => {
        if (activeCutscene !== playing) return;
        clearTimeout(watchdog);
        if (!playing.endHoldMs) return skipCutscene();
        // Hold the last frame for reading. Space and the button still advance immediately.
        endTimer=setTimeout(()=>{
          if(activeCutscene===playing) skipCutscene();
        },playing.endHoldMs);
        vid.onwaiting = null;
        skipBtn.textContent = "Continue (Space)";
      };
      const fallback3D = () => {
        if (activeCutscene !== playing) return;
        closeCutVideo();
        activeCutscene = { ...cfg, isVideo: false, start: getTime(), dur: (cfg.dur || 5.2) + (cfg.endHoldMs || 0)/1000, onDone };
        const film = document.getElementById("film");
        if (film) {
          film.hidden = false;
          film.innerHTML = `<small>${cfg.eyebrow || "THE MONSOON TRAIL"}</small><p>${cfg.line || ""}</p><small>Space · ${cfg.endHoldMs ? "Continue" : "Skip cutscene"}</small>`;
        }
        setCut?.(activeCutscene);
      };
      vid.onerror = fallback3D;
      // A stalled download must never trap the player behind a black screen.
      let watchdog;
      const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(fallback3D, 6500); };
      vid.onwaiting = arm;
      vid.onplaying = () => clearTimeout(watchdog);
      arm();
      vid.src = cfg.video;
      vid.play().catch((err) => {
        if (activeCutscene !== playing) return;
        if (err && err.name === "AbortError") return;
        // If browser blocks unmuted autoplay after loader delay, retry muted smoothly
        vid.muted = true;
        vid.play().catch((e2) => {
          if (e2 && e2.name === "AbortError") return;
          fallback3D();
        });
      });
      return;
    }
    activeCutscene = { ...cfg, start: getTime(), dur: cfg.dur || 5.2, onDone };
    if(cfg.speaker){
      const scene=activeCutscene;
      scene.speaking=true;
      if(api.voices)api.voices.play([[cfg.speaker,cfg.line]],null,()=>{scene.speaking=false});
      else scene.speaking=false;
    }
    const film = document.getElementById("film");
    if (film) {
      film.hidden = false;
      film.innerHTML = `<small>${cfg.eyebrow || "THE MONSOON TRAIL"}</small><p>${cfg.line || ""}</p><small>Space · Skip cutscene</small>`;
    }
    setCut?.(activeCutscene);
  }
  function skipCutscene() {
    if (!activeCutscene) return;
    api.voices?.stop();
    const cb = activeCutscene.onDone;
    for (const b of beacons) b.diam.visible = b.ring.visible = true;
    api.clearInput();
    activeCutscene = null;
    closeCutVideo();
    const film = document.getElementById("film");
    const hud = document.getElementById("hud");
    if (film) film.hidden = true;
    if (hud && isActive()) hud.hidden = false;
    setCut?.(null);
    cb?.();
  }

  // ---- Interactive Branching Typewriter Dialogue System ----
  function openDialogue(dialogueKey, onComplete) {
    const dlg = DIALOGUES[dialogueKey];
    if (!dlg) return onComplete?.();
    const p = ensure();
    const st = p.story;
    const relKey = dlg.relKey || dlg.npc;
    const lines = [...(dlg.reactiveLines ? dlg.reactiveLines(st, p) : []), ...dlg.lines];
    activeDialogue = { key: dialogueKey, idx: 0, onComplete };
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyDlgMode";
    const actor = dlg.npc === "Devendra" ? devendraMesh :
      getActors()[{ Devi: 0, Meera: 3, "Elder Meera": 3, Kannan: 4, Revati: 5 }[dlg.npc]] ||
      getResidentByName?.(relKey)?.o;
    if (actor) api.frameSpeaker(actor);

    function renderLine() {
      if (typingTimer) { clearInterval(typingTimer); typingTimer = null; }
      const atChoices = activeDialogue.idx >= lines.length;
      const line = atChoices ? lines[lines.length - 1] : lines[activeDialogue.idx];
      api.voices?.stop();
      api.setTalking(false);
      const relScore = relationshipScore(relKey, st);
      const relTier = relationshipTier(relScore);
      const honorTag = p.honor >= 50 ? "Honorable" : p.honor >= 25 ? "Respected Traveller" : p.honor <= -15 ? "Wary Reputation" : "Neutral Standing";
      ov.innerHTML = `
        <div class="dlgBox">
          <div class="dlgHead">
            <div class="dlgEmblem">${dlg.npc[0]}</div>
            <div><strong>${dlg.npc}</strong><small>${dlg.role} · ${relTier} (${relScore}) · ${honorTag}</small></div>
            <div class="dlgActions">
              <button class="dlgMini" id="dlgReplayBtn">Replay</button>
              <button class="dlgMini" id="dlgHistBtn">History</button>
              <button class="dlgMini" id="dlgSkipBtn">Skip</button>
            </div>
          </div>
          <div class="speaking">${line.speaker}</div><p class="dlgText" id="dlgText"></p>
          <div class="dlgHist" id="dlgHist" hidden></div>
          <div class="dlgFoot" id="dlgFoot"></div>
        </div>`;
      const txtEl = ov.querySelector("#dlgText");
      const foot = ov.querySelector("#dlgFoot");
      const hist = ov.querySelector("#dlgHist");

      ov.querySelector("#dlgHistBtn").onclick = () => {
        hist.hidden = !hist.hidden;
        if (!hist.hidden) {
          hist.innerHTML = st.dialogueHistory.slice(-10).map((h) => `<div><b>${h.speaker}:</b> ${h.text}</div>`).join("") || "<em>No earlier remarks.</em>";
        }
      };
      ov.querySelector("#dlgSkipBtn").onclick = () => {
        if (typingTimer) { clearInterval(typingTimer); typingTimer = null; }
        finishDialogue();
      };

      const full = line.text;
      const replay=ov.querySelector("#dlgReplayBtn");
      replay.hidden=!api.voices?.enabled();
      replay.onclick=()=>api.voices?.play([[line.speaker,full]]);
      if (!atChoices) {
        st.dialogueHistory.push({ speaker: line.speaker, text: full });
        replay.onclick();
        let ci = 0;
        typingTimer = setInterval(() => {
          ci += 2;
          txtEl.textContent = full.slice(0, ci);
          if (ci >= full.length) {
            clearInterval(typingTimer);
            typingTimer = null;
          }
        }, 18);
        txtEl.onclick = () => {
          if (typingTimer) { clearInterval(typingTimer); typingTimer = null; txtEl.textContent = full; }
        };
        const nextBtn = document.createElement("button");
        nextBtn.className = "sBtn primary";
        nextBtn.textContent = "Continue";
        nextBtn.onclick = () => { activeDialogue.idx++; renderLine(); };
        foot.appendChild(nextBtn);
      } else {
        txtEl.textContent = full;
        (dlg.choices || []).forEach((ch) => {
          const locked = ch.minHonor != null && p.honor < ch.minHonor;
          const btn = document.createElement("button");
          btn.className = "dlgChoice" + (locked ? " lockedChoice" : ch.minHonor != null ? " honorChoice" : "");
          btn.disabled = locked;
          btn.innerHTML = (ch.minHonor != null ? `<span class="chTag">${locked ? "Requires Honor +" + ch.minHonor : "Honor +" + ch.minHonor + " Unlocked"}</span>` : "") + ch.label;
          btn.onclick = () => {
            if (locked) return;
            if (ch.honor) honor(ch.honor, relKey);
            if (ch.bond) adjustRelationship(relKey, ch.bond);
            if (ch.decision) st.decisions[ch.decision] = ch.label;
            if (ch.journalNote) addJournalNote(dlg.npc + " — Conversation", ch.journalNote);
            st.dialogueHistory.push({ speaker: "Veer", text: ch.label });
            st.dialogueHistory.push({ speaker: dlg.npc, text: ch.reply });
            const display=(name,text)=>{
              ov.querySelector(".speaking").textContent=name;
              txtEl.textContent=text;
            };
            const reply=()=>display(dlg.npc,ch.reply);
            reply();
            replay.onclick=()=>{
              if(api.voices?.enabled())display("Veer",ch.label.replace(/\s*\([^)]*honor\)/gi,""));
              api.voices?.play([["Veer",ch.label],[dlg.npc,ch.reply]],display,reply);
            };
            replay.onclick();
            foot.innerHTML = "";
            const doneBtn = document.createElement("button");
            doneBtn.className = "sBtn primary";
            doneBtn.textContent = "Continue";
            doneBtn.onclick = finishDialogue;
            foot.appendChild(doneBtn);
            save();
          };
          foot.appendChild(btn);
        });
      }
    }

    function finishDialogue() {
      const cb = activeDialogue?.onComplete;
      activeDialogue = null;
      closeStoryOverlay();
      cb?.();
    }
    renderLine();
  }

  // ---- Puzzle Modal ----
  function openPuzzle(pz, onSolved) {
    let seq = [];
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyModalMode";
    function draw(err = false) {
      ov.innerHTML = `
        <div class="sPanel narrow">
          <div class="sEyebrow">ANCIENT MECHANISM</div>
          <h2>${pz.title}</h2>
          <p class="sLead">${pz.prompt}</p>
          <div class="pzSeq">${err ? "<span class='pzErr'>Sequence reset — listen to your clues and try again.</span>" : (seq.join("  ◆  ") || "Select the three symbols in order")}</div>
          <div class="pzBtns"></div>
          <button class="sBtn ghost" id="pzCancel">Leave</button>
        </div>`;
      const row = ov.querySelector(".pzBtns");
      pz.options.forEach((opt) => {
        const b = document.createElement("button");
        b.className = "sBtn";
        b.textContent = opt;
        b.disabled = seq.includes(opt);
        b.onclick = () => {
          tone(340 + seq.length * 110, 0.28);
          if (pz.order[seq.length] !== opt) { seq = []; return draw(true); }
          seq.push(opt);
          if (seq.length === pz.order.length) {
            chime(523);
            closeStoryOverlay();
            onSolved?.();
          } else draw(false);
        };
        row.appendChild(b);
      });
      ov.querySelector("#pzCancel").onclick = closeStoryOverlay;
    }
    draw();
  }

  // ---- Final Moral Choice Ending ----
  function openFinalChoice() {
    const p = ensure();
    const st = p.story;
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyModalMode";
    ov.innerHTML = `
      <div class="sPanel">
        <div class="sEyebrow">CHAPTER V · THE FINAL CHOICE</div>
        <h2>Echoes of Bharat</h2>
        <p class="sLead">Before you lies the complete chart linking Malabar, the Sahyadri Mountains, and Vijayanagara — along with Raghav’s final testament. Your current honor is <strong>${p.honor}</strong>. What destiny do you choose?</p>
        <div class="choiceGrid">
          <button class="chEnd" data-end="guardian"><strong>The Guardian Ending</strong><small>Preserve the sanctuary and protect its hidden knowledge from royal courts.</small></button>
          <button class="chEnd" data-end="scholar"><strong>The Scholar Ending</strong><small>Copy and share the discoveries freely with historians, pilots, and every village.</small></button>
          <button class="chEnd" data-end="wanderer"><strong>The Wanderer Ending</strong><small>Carry the compass onward across Bharat, documenting forgotten roads forever.</small></button>
        </div>
      </div>`;
    ov.querySelectorAll("[data-end]").forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.end;
        st.ending = key;
        st.decisions.final_choice = key;
        closeStoryOverlay();
        completeMissionObjective("c5_m3", "c5m3_decide");
        const endings = {
          guardian: { video: "cutscenes/06_ending_guardian.mp4", title: "The Guardian Ending", line: "“The sanctuary stays quiet beneath the monsoon mist. By dawn, only trusted pilots and keepers know the path among the peaks.”" },
          scholar: { video: "cutscenes/07_ending_scholar.mp4", title: "The Scholar Ending", line: "“Within a single season, copies reach Malabar harbours, forest hamlets, and Vijayanagara scholars. Raghav’s chart belongs to every traveller.”" },
          wanderer: { video: "cutscenes/08_ending_wanderer.mp4", title: "The Wanderer Ending", line: "“Veer folds the unified chart beside his father’s brass compass and rides east beyond the trade route—where new maps wait to be drawn.”" },
        };
        const chosen = endings[key];
        unlockAchievement("echoes_of_bharat");
        playCutscene(
          { video: chosen.video, eyebrow: chosen.title.toUpperCase() + " · HONOR " + p.honor, line: chosen.line, cam: [324, 16, -196, 310, 5, -220], dur: 6.5 },
          () => {
            const eov = getStoryOverlay();
            eov.hidden = false;
            eov.className = "storyModalMode";
            eov.innerHTML = `<div class="sPanel narrow"><div class="sEyebrow">ACT I COMPLETE · EPILOGUE UNLOCKED</div><h2>${chosen.title}</h2><p class="sLead">${chosen.line.replace(/[“”]/g, "")}</p><p class="sMeta">Missions Completed: ${st.completedMissions.length} / ${MISSIONS.length} · Map Fragments: ${st.fragments.length} / 3 · Final Honor: ${p.honor}</p><div class="sRow"><button class="sBtn primary" id="endCh6">Begin Chapter VI · The Shared Road</button><button class="sBtn" id="endKeep">Continue Exploring</button><button class="sBtn" id="endChapters">Story Chapters</button><button class="sBtn ghost" id="endMenu">Main Menu</button></div></div>`;
            eov.querySelector("#endCh6").onclick = () => startMission("c6_m1");
            eov.querySelector("#endKeep").onclick = () => { closeStoryOverlay(); };
            eov.querySelector("#endChapters").onclick = () => { closeStoryOverlay(); openChapters(); };
            eov.querySelector("#endMenu").onclick = () => { closeStoryOverlay(); returnToMenu(); };
          },
        );
      };
    });
  }

  // ---- Chapter VI Epilogue Dedication ----
  function openDedicationChoice() {
    const p = ensure();
    const st = p.story;
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyModalMode";
    ov.innerHTML = `
      <div class="sPanel">
        <div class="sEyebrow">CHAPTER VI · SANTEPURA DUSK LANTERN</div>
        <h2>Lanterns of Bharat</h2>
        <p class="sLead">Indira pours warm oil into the brass wick at the edge of the eastern circuit. Your standing is <strong>${p.honor}</strong>. Who do you dedicate this final light to?</p>
        <div class="choiceGrid">
          <button class="chEnd" data-ded="raghav"><strong>For Raghav</strong><small>Honour the father who risked his place at court so no single ruler owned the road.</small></button>
          <button class="chEnd" data-ded="villages"><strong>For Every Village</strong><small>Dedicate the open highway to the pilots, keepers, masons, and farmers who built it.</small></button>
          <button class="chEnd" data-ded="travellers"><strong>For Future Travellers</strong><small>Leave the lamp burning for riders who will map roads beyond Santepura tomorrow.</small></button>
        </div>
      </div>`;
    ov.querySelectorAll("[data-ded]").forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.ded;
        st.dedication = key;
        st.decisions.epilogue_dedication = key;
        closeStoryOverlay();
        completeMissionObjective("c6_m3", "c6m3_dedicate");
        const lines = {
          raghav: "The golden flame climbs steadily into the dusk wind—answered softly by lanterns down the Santepura lane. For Raghav, who kept faith with the horizon.",
          villages: "Every stall keeper along the eastern market lifts a matching wick. From Malabar surf to Santepura cloth yards, the road belongs to its people.",
          travellers: "Brass catches the last ember of sunset as Veer turns eastward toward unmarked hills. Tomorrow, another rider will follow this light.",
        };
        unlockAchievement("shared_road");
        playCutscene(
          { eyebrow: "THE MONSOON TRAIL · EPILOGUE COMPLETE", line: lines[key], cam: [2460, 12, 18, 2480, 2.5, -6], dur: 6.0 },
          () => {
            const eov = getStoryOverlay();
            eov.hidden = false;
            eov.className = "storyModalMode";
            eov.innerHTML = `<div class="sPanel narrow"><div class="sEyebrow">CAMPAIGN COMPLETE · ALL VI CHAPTERS</div><h2>The Shared Road</h2><p class="sLead">${lines[key]}</p><p class="sMeta">Missions: ${st.completedMissions.length} / ${MISSIONS.length} · Fragments: ${st.fragments.length} / 3 · Final Honor: ${p.honor} · Ending: ${(st.ending || "—").toUpperCase()}</p><div class="sRow"><button class="sBtn primary" id="epKeep">Continue Exploring</button><button class="sBtn" id="epChapters">Story Chapters</button><button class="sBtn ghost" id="epMenu">Main Menu</button></div></div>`;
            eov.querySelector("#epKeep").onclick = closeStoryOverlay;
            eov.querySelector("#epChapters").onclick = () => { closeStoryOverlay(); openChapters(); };
            eov.querySelector("#epMenu").onclick = () => { closeStoryOverlay(); returnToMenu(); };
          },
        );
      };
    });
  }

  // ---- Dramatic "VEER MARAN" Death Screen (WASTED / DEAD style) ----
  function showVeerMaran(eyebrow, subtitle, buttons) {
    const p = ensure();
    p.hp = 100;
    clearBeacons();
    save();
    try {
      tone(58, 1.35);
      setTimeout(() => tone(40, 1.65), 140);
    } catch {}
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "veerMaranMode";
    document.body.classList.add("veerMaran");
    ov.innerHTML = `
      <div class="vmWrap">
        <div class="vmBand">
          <div class="vmEye">${eyebrow}</div>
          <h1 class="vmTitle">VEER MARAN</h1>
          <p class="vmSub">${subtitle}</p>
        </div>
        <div class="vmBtns">${buttons}</div>
      </div>`;
    return ov;
  }

  // ---- Mission Failed / Retry from Checkpoint ----
  function failMission(reason = "Veer fell during the mission.", killerLabel = "") {
    const p = ensure();
    const st = p.story;
    const m = missionById(st.activeMissionId);
    if (!m) return false;
    st.failedMission = { id: m.id, reason, killer: killerLabel, at: new Date().toLocaleTimeString() };
    const sub = killerLabel
      ? `Struck down by ${killerLabel} during ${m.title}. Your checkpoint is saved.`
      : reason;
    const ov = showVeerMaran(
      `MISSION FAILED · ${m.title.toUpperCase()}`,
      sub,
      `<button class="sBtn primary" id="fmRetry">Retry from Checkpoint</button>
       <button class="sBtn" id="fmCh">Story Chapters</button>
       <button class="sBtn ghost" id="fmRoam">Continue Exploring</button>`,
    );
    ov.querySelector("#fmRetry").onclick = () => {
      st.failedMission = null;
      startMission(m.id, { restart: true });
    };
    ov.querySelector("#fmCh").onclick = () => {
      st.failedMission = null;
      closeStoryOverlay();
      openChapters();
    };
    ov.querySelector("#fmRoam").onclick = () => {
      st.failedMission = null;
      st.activeMissionId = null;
      closeStoryOverlay();
      save();
    };
    return true;
  }

  function onPlayerDefeated(killerLabel = "") {
    if (activeCutscene) return false;
    const p = ensure();
    const st = p.story;
    if (st.mode !== "freeroam" && st.activeMissionId) {
      return failMission("Veer was overwhelmed on the road. Return to the last checkpoint to try again.", killerLabel);
    }
    const sub = killerLabel
      ? `Struck down by ${killerLabel}. Travelers will carry Veer back to the nearest camp.`
      : "Veer fell along the monsoon road. Travelers will carry him to safety.";
    const ov = showVeerMaran(
      "FALLEN ON THE ROAD",
      sub,
      `<button class="sBtn primary" id="vmRespawn">Respawn at Camp</button>
       <button class="sBtn ghost" id="vmMenu">Main Menu</button>`,
    );
    ov.querySelector("#vmRespawn").onclick = () => {
      const rx = p.x > 40 ? 57 : -26;
      p.hp = 100;
      setMode("foot");
      setHeroTransform(rx, 0, rx > 40 ? 1.57 : -1.1);
      closeStoryOverlay();
      save();
      say("Travelers carried Veer back to camp");
    };
    ov.querySelector("#vmMenu").onclick = () => {
      const rx = p.x > 40 ? 57 : -26;
      p.hp = 100;
      setMode("foot");
      setHeroTransform(rx, 0, 0);
      closeStoryOverlay();
      save();
      returnToMenu();
    };
    return true;
  }

  // ---- Start / Complete Mission Lifecycle ----
  function startMission(missionId, opts = {}) {
    const p = ensure();
    const st = p.story;
    const m = missionById(missionId);
    if (!m || loading || !isMissionUnlocked(m, st)) return;
    const same = st.activeMissionId === m.id && !opts.replay;
    const checkpoint = opts.onTrail ? {x:p.x, z:p.z, yaw:api.getYaw(), mode:p.mode}
      : same && st.checkpoint?.missionId === m.id ? st.checkpoint : m.spawn;
    if (same && !opts.restart) {
      closeStoryOverlay();
      document.getElementById("cover").hidden = true;
      document.getElementById("hud").hidden = false;
      close();
      syncBeacons();
      return;
    }
    loading = true;
    closeStoryOverlay();
    const cv0 = document.getElementById("cover");
    if (cv0) cv0.hidden = true;
    close();
    api.freeze();
    showLoaderBrief(m.title, `CHAPTER ${chapterById(m.chapter).num} · ${m.location.toUpperCase()}`, () => {
      loading = false;
      api.resumeIfInGame();
      st.mode = opts.demo || st.mode === "demo" ? "demo" : "story";
      st.chapterId = m.chapter;
      st.activeMissionId = m.id;
      if (opts.replay || (!same && st.completedMissions.includes(m.id))) {
        if(m.id==="c1_m1")delete st.market;
        st.completedObjectives[m.id] = [];
        if (st.completedOptional) st.completedOptional[m.id] = [];
      }
      st.failedMission = null;
      if (!same) st.missionSeconds = 0;
      setPin(null);
      st.completedObjectives[m.id] ??= [];
      st.completedOptional ??= {};
      st.completedOptional[m.id] ??= [];
      st.missionStartAt = getTime();
      st.checkpoint = { ...checkpoint, missionId: m.id };
      if (!st.discoveredLocations.includes(m.location)) st.discoveredLocations.push(m.location);
      const cv = document.getElementById("cover");
      const hd = document.getElementById("hud");
      if (cv) cv.hidden = true;
      if (hd) hd.hidden = false;
      setHeroTransform(checkpoint.x, checkpoint.z, checkpoint.yaw);
      setMode(checkpoint.mode || "foot");
      syncBeacons();
      save();
      const intro = () => say(m.title + " · " + (currentObjective()?.text || m.location));
      if (m.cutscene && !same && !arrivalScenes[m.id]) playCutscene(m.cutscene, intro);
      else intro();
    });
  }

  // Establish the place when Veer actually arrives. The final film belongs only to the ending.
  const arrivalScenes = {
    c2_m1: "c2m1_harbour", c3_m1: "c3m1_bridge", c4_m1: "c4m1_gate",
    c4_m2: "c4m2_talk", c5_m2: "c5m2_sanctuary",
    c6_m1: "c6m1_reach", c6_m3: "c6m3_reach",
  };
  const reveals = {
    c1m2_ledger: ["Veer · The missing pages", "There’s an imprint in the ledger. Father pressed so hard I can read it through the paper. ‘Look under the mat.’"],
    c3m3_find: ["The flood mark", "Three cuts in the stone. The highest is worn smooth by rain. The lowest still holds water."],
    c4m3_reach: ["Sun Watch", "From the dial I can see the old road slipping between the fields. The toll gate is on the wrong road."]
  };
  function afterClue(m, obj) {
    if(obj.id==="c1m1_explore"){
      const p=ensure();
      p.story.market={stage:"choice"};
      syncBeacons();save();
      drawMarket(p,p.story.market,getTime(),.016);
      playCutscene({eyebrow:"Malabar · The lantern road",speaker:"Veer",
        line:"He took Devendra’s seal! Wait… someone’s under that cart!",dur:4,
        cam:[-21,4.9,-1,-15,2.45,1.4]},marketChoice);
      return;
    }
    const reveal = reveals[obj.id];
    if (arrivalScenes[m.id] === obj.id) playCutscene(m.cutscene);
    else if (reveal) {
      const h = floor(obj.x, obj.z);
      playCutscene({eyebrow: reveal[0], line: reveal[1], speaker:"Veer", dur: 5.6,
        cam: [obj.x+2.6,h+2.8,obj.z+3.5,obj.x,h+.65,obj.z],
        interior: obj.homeOffset != null});
    }
  }

  function completeOptionalObjective(missionId, optId) {
    const p = ensure();
    const st = p.story;
    const m = missionById(missionId);
    const opt = m?.objectives.find((o) => o.optional && o.id === optId);
    if (!opt || st.activeMissionId !== missionId) return;
    st.completedOptional ??= {};
    st.completedOptional[m.id] ??= [];
    if (st.completedOptional[m.id].includes(optId)) return;
    st.completedOptional[m.id].push(optId);
    if (opt.silver) p.silver = (p.silver || 0) + opt.silver;
    if (opt.honor) honor(opt.honor, opt.label || m.title);
    if (opt.noteTitle) addJournalNote(opt.noteTitle, opt.noteText);
    chime(784);
    showToast("journal", "Optional Complete · " + opt.label, `+${opt.silver || 0} silver · +${opt.honor || 0} honor`);
    syncBeacons();
    checkAutoAchievements();
    save();
  }

  function completeMissionObjective(missionId, objId) {
    const p = ensure();
    const st = p.story;
    const m = missionById(missionId);
    if (!m || st.activeMissionId !== missionId || currentObjective()?.id !== objId) return;
    st.completedObjectives[m.id] ??= [];
    if (st.completedObjectives[m.id].includes(objId)) return;
    st.completedObjectives[m.id].push(objId);
    chime(659.25);

    const obj = m.objectives.find((o) => o.id === objId);
    if (obj?.noteTitle) addJournalNote(obj.noteTitle, obj.noteText);

    const mainObjs = m.objectives.filter((o) => !o.optional);
    const allDone = mainObjs.every((o) => st.completedObjectives[m.id].includes(o.id));
    if (allDone) {
      if (!st.completedMissions.includes(m.id)) st.completedMissions.push(m.id);
      const elapsed = Math.max(1, st.missionSeconds ?? getTime() - (st.missionStartAt || 0));
      if (!st.bestTimes[m.id] || elapsed < st.bestTimes[m.id]) st.bestTimes[m.id] = elapsed;
      const honorMult = p.honor >= 50 ? 1.2 : p.honor >= 25 ? 1.1 : p.honor <= -15 ? 0.85 : 1;
      const baseSilver = m.reward?.silver || 0;
      const silverEarned = Math.round(baseSilver * honorMult);
      const bonusNote = honorMult > 1 ? ` (Honor +${Math.round((honorMult - 1) * 100)}%)` : honorMult < 1 ? " (Wary −15%)" : "";
      if (silverEarned) p.silver = (p.silver || 0) + silverEarned;
      if (m.reward?.honor) honor(m.reward.honor, m.title);
      if (m.reward?.item) addJournalNote(m.reward.item, `Earned in ${m.title} (${m.location}).`);
      if (m.reward?.fragment && !st.fragments.includes(m.reward.fragment)) st.fragments.push(m.reward.fragment);
      if (m.collectible) addJournalNote(m.collectible, `Collected during ${m.title}.`);
      st.activeMissionId = null;
      st.checkpoint = null;
      st.failedMission = null;
      clearBeacons();
      checkAutoAchievements();
      save();

      // Next mission offer (final choices handle their own cinematic ending/epilogue screens)
      if (m.id !== "c5_m3" && m.id !== "c6_m3") {
        const nextIdx = MISSIONS.findIndex((x) => x.id === m.id) + 1;
        const nextM = MISSIONS[nextIdx];
        const ch = chapterById(m.chapter);
        const chComplete = chapterStats(m.chapter, st).done === chapterMissions(m.chapter).length;
        showToast("ach", `Mission Complete · ${m.title}`, `+${silverEarned} silver${bonusNote} · +${m.reward?.honor || 0} honor`);
        {
          const ov = getStoryOverlay();
          ov.hidden = false;
          ov.className = "storyModalMode";
          ov.innerHTML = `
            <div class="sPanel narrow">
              <div class="sEyebrow">${chComplete ? "CHAPTER " + ch.num + " COMPLETE" : "MISSION COMPLETE"}</div>
              <h2>${m.title}</h2>
              <p class="sLead">${chComplete ? `You earned <strong>${ch.reward}</strong> and unlocked the next chapter.` : `Reward: +${silverEarned} silver${bonusNote}, +${m.reward?.honor || 0} honor${m.reward?.item ? " · " + m.reward.item : ""}.`}</p>
              <p class="sMeta">${formatTime(elapsed)} · ${st.completedMissions.length} / ${MISSIONS.length} missions</p>
              ${nextM ? `<section class="nextLeg"><div class="sEyebrow">Next · ${nextM.location}</div>
                <h3>${nextM.title}</h3><p>${nextM.desc}</p></section>` : ""}
              <div class="sRow">
                ${nextM ? `<button class="sBtn primary" id="mcTrail">Travel from here</button><button class="sBtn" id="mcNext">Start nearby</button>` : ""}
                <button class="sBtn" id="mcCh">Story Chapters</button>
                <button class="sBtn ghost" id="mcKeep">Keep Exploring</button>
              </div>
            </div>`;
          ov.querySelector("#mcTrail")?.addEventListener("click", () => startMission(nextM.id, {onTrail:true}));
          ov.querySelector("#mcNext")?.addEventListener("click", () => startMission(nextM.id));
          ov.querySelector("#mcCh").onclick = () => { closeStoryOverlay(); openChapters(); };
          ov.querySelector("#mcKeep").onclick = closeStoryOverlay;
        }
      }
    } else {
      const nextObj = mainObjs.find((o) => !st.completedObjectives[m.id].includes(o.id));
      if(objId!=="c1m1_explore")showToast("journal", "Objective Complete", nextObj ? "Next: " + nextObj.text : "");
      st.checkpoint = { missionId: m.id, x: p.x, z: p.z, mode: p.mode, yaw: api.getYaw() };
      syncBeacons();
      save();
      afterClue(m, obj);
    }
  }

  // ---- Tick inside game loop ----
  function tick(dt) {
    const p = ensure();
    const st = p.story;
    const t = getTime();

    if (isActive() && !activeCutscene && !loading) {
      st.playtime = (st.playtime || 0) + dt;
      if (st.activeMissionId) st.missionSeconds = (st.missionSeconds || 0) + dt;
    }
    drawMarket(p,incident(st),t,dt);
    // Animate glowing objective beacons
    for (const b of beacons) {
      b.diam.rotation.y = t * 2.2;
      b.diam.position.y = 2.6 + Math.sin(t * 2.8) * 0.28;
    }
    if (devendraMesh && devendraMesh.visible && devendraMesh.pose) devendraMesh.pose(t, 0, false);

    if (activeCutscene || loading || p.vault || st.mode === "freeroam" || !st.activeMissionId || !isActive()) return;
    const m = missionById(st.activeMissionId);
    const cur = currentObjective();
    if (!cur) return;

    if(incident(st))return marketTick(p,st.market,dt);
    const insideHomeOk = (o) => o.homeOffset == null || (p.mode === "foot" && Math.abs(p.z - api.homeZ) <= 1.93 && Math.abs(p.x + 29) <= 2.32);

    // Check uncompleted optional objectives cleanly (non-blocking bonuses)
    let matchedMain = false;
    const d = dist(p, cur);
    const interactR = cur.r || 4;
    if (insideHomeOk(cur)) {
      if ((cur.type === "reach" || cur.type === "discover") && d < cur.r) {
        if (!st.discoveredLocations.includes(cur.label)) st.discoveredLocations.push(cur.label);
        completeMissionObjective(m.id, cur.id);
        return;
      } else if ((cur.type === "talk" || cur.type === "inspect" || cur.type === "collect" || cur.type === "puzzle" || cur.type === "decision" || cur.type === "dedication") && d < interactR) {
        matchedMain = true;
        const label =
          cur.type === "talk" ? "Talk to " + cur.npc
          : cur.type === "inspect" ? "Inspect " + cur.label
          : cur.type === "collect" ? "Collect " + cur.label
          : cur.type === "puzzle" ? "Examine " + cur.label
          : cur.type === "dedication" ? "Light the Dedication Lantern"
          : "Make the Final Choice";
        setFocus([label, () => {
          if (cur.type === "talk") openDialogue(cur.dialogue, () => completeMissionObjective(m.id, cur.id));
          else if (cur.type === "puzzle") openPuzzle(cur.puzzle, () => completeMissionObjective(m.id, cur.id));
          else if (cur.type === "decision") openFinalChoice();
          else if (cur.type === "dedication") openDedicationChoice();
          else completeMissionObjective(m.id, cur.id);
        }]);
      }
    }

    if (!matchedMain) {
      for (const opt of pendingOptionals(m, st)) {
        if (!insideHomeOk(opt)) continue;
        const od = dist(p, opt);
        if (opt.type === "discover" && od < (opt.r || 4.5)) {
          completeOptionalObjective(m.id, opt.id);
          break;
        } else if (opt.type === "inspect" && od < (opt.r || 4.5)) {
          setFocus(["Optional · Inspect " + opt.label, () => completeOptionalObjective(m.id, opt.id)]);
          break;
        }
      }
    }
  }

  // Called after the normal follow camera. Use the terrain height at each end of the shot.
  function directCamera() {
    if (!activeCutscene || activeCutscene.isVideo) return;
    const u = Math.min(1, (getTime() - activeCutscene.start) / activeCutscene.dur);
    if (u >= 1 && (!activeCutscene.speaking || getTime()-activeCutscene.start>14)) return skipCutscene();
    const [cx,cy,cz,lx,ly,lz] = activeCutscene.cam;
    const camera = getCam();
    const eased = u*u*(3-2*u);
    if (activeCutscene.interior) {
      camera.position.set(lx+.58-eased*.55, ly+.9, lz+1.38);
      camera.lookAt(lx-.55-.23*eased, ly-.36, lz+.42);
      return;
    }
    const x = cx + Math.sin(eased*1.5)*2.25, z = cz-eased*1.6;
    camera.position.set(x, Math.max(cy, floor(x,z)+2.6) + 1.35*(1-eased), z);
    camera.lookAt(lx, Math.max(ly, floor(lx,lz)+1.15), lz);
  }

  function getActiveHudMission() {
    const p = ensure();
    const st = p.story;
    if (st.mode === "freeroam") return { title: "Free Roam", obj: "Explore Bharat · P Photo Mode · J Journal" };
    if (!st.activeMissionId) {
      const next = missions.find(m => !st.completedMissions.includes(m.id));
      return next ? {title: "The Monsoon Trail", obj: "Open Story Chapters to begin " + next.title} :
        {title: "Journey complete", obj: "Explore Bharat · J Journal"};
    }
    const m = missionById(st.activeMissionId);
    if (!m) return null;
    const mainObjs = m.objectives.filter((o) => !o.optional);
    const done = st.completedObjectives[m.id] || [];
    if(incident(st)){
      const e=st.market,target=marketTarget(e);
      const optional=e.stage==="chase"?Math.ceil((64-e.x)/riderPace)+" s to intercept":e.stage==="escort"?"Vendor · "+Math.round(Math.hypot(p.x-e.vx,p.z-e.vz))+" m":null;
      return {title:"The lantern road",obj:target.text,optional,live:true,target,location:m.location};
    }
    const cur = mainObjs.find((o) => !done.includes(o.id));
    const opt = pendingOptionals(m, st)[0];
    return { title: m.title, obj: cur ? cur.text : "Return to chapter menu", step: done.length+1, total: mainObjs.length,
      optional: opt ? opt.text : null,
      chapter: chapterById(m.chapter).num, location: m.location, target: cur?.type === "journal" ? null : cur };
  }

  // ---- Story Chapters Screen ----
  function openChapters() {
    const p = ensure();
    const st = p.story;
    const totalDone = st.completedMissions.length;
    const totalPct = Math.round((totalDone / MISSIONS.length) * 100);
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyFullMode";
    const nextMission = missionById(st.activeMissionId) || missions.find((m) => !st.completedMissions.includes(m.id));
    const hasCp = !!(st.checkpoint?.missionId && st.checkpoint.missionId === st.activeMissionId);
    ov.innerHTML = `
      <div class="sfWrap">
        <div class="sfTop">
          <div>
            <div class="sEyebrow">CAMPAIGN SELECTION · ${CHAPTERS.length} CHAPTERS</div>
            <h1>Story Chapters</h1>
          </div>
          <div class="sfProg">
            <span>Overall Progress · ${totalDone} / ${MISSIONS.length} Missions (${totalPct}%)</span>
            <div class="sfBar"><i style="width:${totalPct}%"></i></div>
          </div>
          <div class="sfActions">
            ${nextMission ? `<button class="sBtn primary" id="chContinue">${hasCp ? "Resume Checkpoint" : st.activeMissionId ? "Continue Mission" : "Continue Story"}</button>` : ""}
            <button class="sBtn ghost" id="chBack">← Main Menu</button>
          </div>
        </div>
        <div class="chGrid">
          ${CHAPTERS.map((ch) => {
            const s = chapterStats(ch.id, st);
            const achDef = ACHIEVEMENTS.find((a) => a.id === ch.achievement);
            const achDone = !!st.achievements[ch.achievement];
            return `
              <div class="chCard ${s.unlocked ? "" : "locked"}" data-ch="${ch.id}" style="background-image:${ch.tint},url(${ch.art})">
                <div class="chTop"><span class="chNum">${ch.num}</span><span class="chBadge ${s.status.toLowerCase().replace(" ", "")}">${s.unlocked ? s.status : "🔒 Locked"}</span></div>
                <h3>${ch.title}</h3>
                <div class="chReg">${ch.region}</div>
                <p>${ch.desc}</p>
                <div class="chMeta">
                  <span>Missions: <b>${s.done} / ${s.total}</b> (${s.pct}%)</span>
                  <span>${achDone ? "🏆" : "○"} ${achDef?.name || ""}</span>
                </div>
                <div class="sfBar sm"><i style="width:${s.pct}%"></i></div>
                <div class="chFoot">
                  ${s.unlocked
                    ? `<button class="sBtn primary">${s.status === "Completed" ? "Replay Chapter" : s.status === "In Progress" ? "Continue" : "Open Chapter"}</button>`
                    : `<small class="lockReq">${ch.unlockText}</small>`}
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    const inGame = document.getElementById("cover").hidden;
    if (inGame) ov.querySelector("#chBack").textContent = "← Return to journey";
    ov.querySelector("#chContinue")?.addEventListener("click", () => {
      if (nextMission) startMission(nextMission.id, hasCp ? { restart: true } : {});
    });
    ov.querySelector("#chBack").onclick = () => { closeStoryOverlay(); if (!inGame) returnToMenu(); };
    ov.querySelectorAll(".chCard:not(.locked)").forEach((card) => {
      card.onclick = () => openChapterMissions(card.dataset.ch);
    });
  }

  // ---- Individual Mission Selection Page ----
  function openChapterMissions(chId) {
    const p = ensure();
    const st = p.story;
    const ch = chapterById(chId);
    const list = chapterMissions(chId);
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyFullMode";
    ov.style.backgroundImage = `${ch.tint},url(${ch.art})`;
    ov.style.backgroundSize = "cover";
    ov.style.backgroundPosition = "center";
    ov.innerHTML = `
      <div class="sfWrap">
        <div class="sfTop">
          <div>
            <div class="sEyebrow">CHAPTER ${ch.num} · ${ch.region.toUpperCase()}</div>
            <h1>${ch.title}</h1>
          </div>
          <button class="sBtn ghost" id="msBack">← Back to Chapters</button>
        </div>
        <div class="msGrid">
          ${list.map((m) => {
            const done = st.completedMissions.includes(m.id);
            const active = st.activeMissionId === m.id;
            const unlocked = isMissionUnlocked(m, st);
            const status = done ? "Completed" : active ? "Active" : unlocked ? "Available" : "Locked";
            const compObjs = st.completedObjectives[m.id] || [];
            const compOpt = st.completedOptional?.[m.id] || [];
            const mainObjs = m.objectives.filter((o) => !o.optional);
            const optObjs = m.objectives.filter((o) => o.optional);
            const hasCp = !!(st.checkpoint?.missionId === m.id && active);
            return `
              <div class="msCard ${unlocked ? "" : "locked"}">
                <div class="chTop"><span class="msNum">MISSION ${m.num}</span><span class="chBadge ${status.toLowerCase()}">${unlocked ? status : "🔒 Locked"}</span></div>
                <h3>${m.title}</h3>
                <div class="chReg">${m.location}</div>
                <p>${m.desc}</p>
                <ul class="msObjs">
                  ${mainObjs.map((o) => `<li class="${compObjs.includes(o.id) || done ? "ok" : ""}">${compObjs.includes(o.id) || done ? "✓" : "◇"} ${o.text}</li>`).join("")}
                </ul>
                ${optObjs.length ? `<div class="msOptHead">Optional Bonus</div><ul class="msObjs opt">${optObjs.map((o) => `<li class="${compOpt.includes(o.id) ? "ok" : ""}">${compOpt.includes(o.id) ? "✓" : "◆"} ${o.text} (+${o.silver || 0}s)</li>`).join("")}</ul>` : ""}
                <div class="msMeta">
                  <span>Reward: +${m.reward.silver} silver, +${m.reward.honor} honor${m.reward.item ? " · " + m.reward.item : ""}</span>
                  <span>Collectible: ${m.collectible || "—"}</span>
                  <span>Best Time: ${formatTime(st.bestTimes[m.id])}</span>
                </div>
                <div class="msAct">
                  ${unlocked
                    ? `<button class="sBtn primary" data-start="${m.id}" data-replay="${done ? "1" : "0"}">${done ? "Replay Mission" : active ? "Continue Mission" : "Start Mission"}</button>${hasCp ? ` <button class="sBtn ghost" data-cp="${m.id}">Resume Checkpoint</button>` : ""}`
                    : `<small class="lockReq">Complete previous mission first</small>`}
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    ov.querySelector("#msBack").onclick = () => {
      ov.style.backgroundImage = "";
      openChapters();
    };
    ov.querySelectorAll("[data-start]").forEach((btn) => {
      btn.onclick = () => {
        ov.style.backgroundImage = "";
        startMission(btn.dataset.start, { replay: btn.dataset.replay === "1" });
      };
    });
    ov.querySelectorAll("[data-cp]").forEach((btn) => {
      btn.onclick = () => {
        ov.style.backgroundImage = "";
        startMission(btn.dataset.cp, { restart: true });
      };
    });
  }

  // ---- Interactive Antique-Paper Journal ----
  function openJournal(tab = "story") {
    const p = ensure();
    const st = p.story;
    st.journalUnread = false;
    const pending = currentObjective();
    const reading = pending?.type === "journal" && tab === "story";
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyModalMode";
    const tabs = [
      ["story", "Main Story"],
      ["missions", "Missions"],
      ["discoveries", "Discoveries"],
      ["people", "People"],
      ["notes", "Notes & Choices"],
    ];
    let body = "";
    if (tab === "story") {
      body = `
        <h3>Veer's Journey</h3>
        <p>Veer’s father, royal cartographer <b>Raghav</b>, disappeared charting an ancient trade route uniting the <b>Malabar Coast</b>, <b>Sahyadri Mountains</b>, and <b>Vijayanagara</b>. Armed with Raghav’s journal, Veer follows clues across monsoon-drenched villages, coastal piers, misty waterfalls, and sandstone temples to uncover the truth.</p>
        <div class="jnRow"><b>Current Honor:</b> ${p.honor} · <b>Fragments:</b> ${st.fragments.length} / 3 · <b>Playtime:</b> ${formatTime(st.playtime)}</div>
        <div class="jnRow"><b>Map Fragments:</b> ${["malabar", "sahyadri", "vijayanagara"].map((f) => st.fragments.includes(f) ? `✓ ${f[0].toUpperCase() + f.slice(1)}` : `◇ ${f[0].toUpperCase() + f.slice(1)}`).join("  ·  ")}</div>
        ${st.notes.length ? `<h4>Collected Letters & Clues</h4>` + st.notes.map((n) => `<div class="jnCard"><strong>${n.title}</strong><small>${n.date || ""}</small><p>${n.text}</p></div>`).join("") : "<p><em>Begin Chapter I to collect your father's letter.</em></p>"}`;
    } else if (tab === "missions") {
      const activeM = missionById(st.activeMissionId);
      const compOpt = activeM ? (st.completedOptional?.[activeM.id] || []) : [];
      body = `
        <h3>Active Mission</h3>
        ${activeM ? `<div class="jnCard"><strong>${activeM.title} — ${activeM.location}</strong><p>${activeM.desc}</p><ul>${activeM.objectives.map((o) => `<li>${((o.optional ? compOpt : (st.completedObjectives[activeM.id] || [])).includes(o.id)) ? "✓" : o.optional ? "◆" : "◇"} ${o.optional ? "<em>Optional:</em> " : ""}${o.text}</li>`).join("")}</ul></div>` : "<p><em>No active story mission right now. Open Story Chapters to begin or replay.</em></p>"}
        <h3>Completed Missions (${st.completedMissions.length} / ${MISSIONS.length})</h3>
        ${st.completedMissions.length ? st.completedMissions.map((id) => { const m = missionById(id); return m ? `<div class="jnRow">✓ <b>${m.title}</b> · ${m.location} · Best: ${formatTime(st.bestTimes[id])}</div>` : ""; }).join("") : "<p><em>None completed yet.</em></p>"}`;
    } else if (tab === "discoveries") {
      body = `
        <h3>Historical Discoveries & Relics</h3>
        <div class="jnRow"><b>Relics Found:</b> ${p.loot?.length || 0} / 3 · ${(p.loot || []).join(" · ") || "None yet"}</div>
        <div class="jnRow"><b>Locations Discovered:</b> ${st.discoveredLocations.join(", ") || "Western Ghats Village"}</div>
        <h4>Inscriptions & Fragments</h4>
        ${st.notes.map((n) => `<div class="jnCard"><strong>${n.title}</strong><p>${n.text}</p></div>`).join("") || "<p><em>Inspect artifacts, shrines, and ledgers across Bharat.</em></p>"}`;
    } else if (tab === "people") {
      body = `<h3>People of the Trail &amp; Trust</h3>` + NPC_CODEX.map((np) => {
        if (!np.relKey) return `<div class="jnCard"><strong>${np.name}</strong><small>${np.role}</small><p>${np.bio}</p></div>`;
        const score = relationshipScore(np.relKey, st);
        const tier = relationshipTier(score);
        const pct = Math.max(0, Math.min(100, Math.round(((score + 20) / 120) * 100)));
        return `<div class="jnCard"><span class="relBadge ${tier.toLowerCase().replace(" ", "")}">${tier} · ${score}</span><strong>${np.name}</strong><small>${np.role}</small><div class="relBar"><i style="width:${pct}%"></i></div><p>${np.bio}</p></div>`;
      }).join("");
    } else {
      const decs = Object.entries(st.decisions);
      body = `<h3>Decisions & Personal Notes</h3>` +
        (decs.length ? decs.map(([k, v]) => `<div class="jnRow">◆ <b>${k.replace(/_/g, " ")}:</b> ${v}</div>`).join("") : "<p><em>Your moral choices during dialogues and the finale will appear here.</em></p>") +
        (st.ending ? `<div class="jnCard"><strong>Ending Reached</strong><p>${st.ending.toUpperCase()} ENDING</p></div>` : "");
    }
    ov.innerHTML = `
      <div class="jnBook">
        <div class="jnHead">
          <div><div class="jnSub">THE CARTOGRAPHER'S JOURNAL</div><h2>Field Ledger of Veer</h2></div>
          <button class="jnClose" id="jnClose">✕ Close</button>
        </div>
        <div class="jnTabs">${tabs.map(([id, label]) => `<button class="jnTab ${tab === id ? "on" : ""}" data-tab="${id}">${label}</button>`).join("")}</div>
        <div class="jnBody">${body}</div>
        <div class="jnFoot">${reading ? '<button class="sBtn primary" id="jnRead">' + (pending.id === "c5m1_combine" ? "Join the three fragments" : "Finish reading the letter") + '</button>' : ""}<button class="sBtn ghost" id="jnSide">Open Side Quests (10)</button><button class="sBtn" id="jnCh">Story Chapters</button></div>
      </div>`;
    ov.querySelector("#jnRead")?.addEventListener("click", () => {
      closeStoryOverlay();
      completeMissionObjective(st.activeMissionId, pending.id);
    });
    ov.querySelector("#jnClose").onclick = () => { closeStoryOverlay(); onJournalOpen?.(); };
    ov.querySelector("#jnSide").onclick = () => { closeStoryOverlay(); openSideQuests?.(); };
    ov.querySelector("#jnCh").onclick = () => { closeStoryOverlay(); openChapters(); };
    ov.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => openJournal(b.dataset.tab); });
  }

  // ---- Dedicated Achievements Gallery ----
  function openAchievements() {
    const p = ensure();
    const st = p.story;
    checkAutoAchievements();
    const unlockedCount = Object.keys(st.achievements).length;
    const ov = getStoryOverlay();
    ov.hidden = false;
    ov.className = "storyFullMode";
    ov.innerHTML = `
      <div class="sfWrap">
        <div class="sfTop">
          <div><div class="sEyebrow">ACCOLADES</div><h1>Achievements (${unlockedCount} / ${ACHIEVEMENTS.length})</h1></div>
          <button class="sBtn ghost" id="achBack">← Back</button>
        </div>
        <div class="achGrid">
          ${ACHIEVEMENTS.map((a) => {
            const dt = st.achievements[a.id];
            const prog =
              a.id === "master_cartographer" ? `${st.fragments.length} / 3`
              : a.id === "complete_journey" ? `${st.completedMissions.length} / ${MISSIONS.length}`
              : a.id === "village_friend" ? `${Math.max(0, p.honor)} / 25`
              : a.id === "honorable_traveller" ? `${Math.max(0, p.honor)} / 50`
              : a.id === "treasure_of_history" ? `${st.notes.length + (p.loot?.length || 0)} / 5`
              : dt ? "1 / 1" : "0 / 1";
            return `
              <div class="achCard ${dt ? "unlocked" : "locked"}">
                <div class="achIcon">${a.icon}</div>
                <div>
                  <strong>${a.name}</strong>
                  <p>${a.desc}</p>
                  <small>${dt ? "Unlocked · " + dt : "Condition: " + a.cond}</small>
                  <span class="achProg">${prog}</span>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    ov.querySelector("#achBack").onclick = () => {
      closeStoryOverlay();
      if (!isActive()) returnToMenu();
    };
  }

  // ---- Photography Mode (Free Roam / Pause) ----
  function togglePhotoMode() {
    photoActive = !photoActive;
    const hud = document.getElementById("hud");
    let bar = document.getElementById("photoBar");
    const cv = document.querySelector("body > canvas");
    if (photoActive) {
      close();
      closeStoryOverlay();
      api.clearInput();
      document.exitPointerLock?.();
      photoBase = cv.style.filter;
      photoFilterIdx = 0;
      if (hud) hud.hidden = true;
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "photoBar";
        document.body.appendChild(bar);
      }
      bar.hidden = false;
      const filters = ["Natural", "Vintage Sepia", "Monsoon Vivid", "Noir"];
      bar.innerHTML = `<button id="phFilt">Filter: ${filters[photoFilterIdx]}</button><button id="phShot">Capture PNG</button><button id="phUltra" title="Tiled 7680 × 4320 direct render">8K PNG</button><button id="phExit">Exit Photo Mode (P)</button>`;
      bar.querySelector("#phFilt").onclick = (e) => {
        photoFilterIdx = (photoFilterIdx + 1) % filters.length;
        const css = [photoBase, "sepia(0.68) contrast(1.08)", "contrast(1.08) saturate(1.32)", "grayscale(1) contrast(1.2)"];
        if (cv) cv.style.filter = css[photoFilterIdx];
        e.target.textContent = "Filter: " + filters[photoFilterIdx];
      };
      for (const id of ["phShot","phUltra"]) {
        const btn = bar.querySelector("#"+id);
        btn.onclick = async () => {
          const text = btn.textContent;
          bar.querySelectorAll("button").forEach(b=>b.disabled=true);
          try {
            await api.takePhoto(id==="phUltra", i=>btn.textContent="Rendering "+i+"/16");
            btn.textContent=text;
          } catch (error) {
            console.warn(error);
            btn.textContent="Capture failed · Retry";
          } finally {
            bar.querySelectorAll("button").forEach(b=>b.disabled=false);
          }
        };
      }
      bar.querySelector("#phExit").onclick = togglePhotoMode;
    } else {
      if (bar) bar.hidden = true;
      if (hud && isActive()) hud.hidden = false;
      if (cv) cv.style.filter = photoBase;
      close();
    }
  }

  function resetStory() {
    drawMarket(ensure(),null,getTime(),0);
    clearBeacons();
    closeStoryOverlay();
    photoActive = false;
    const bar = document.getElementById("photoBar");
    if (bar) bar.hidden = true;
    activeCutscene = null;
    activeDialogue = null;
    const p = ensure();
    if (p.story.activeMissionId) syncBeacons();
  }

  return {
    CHAPTERS,
    MISSIONS,
    ACHIEVEMENTS,
    ensure,
    syncBeacons,
    clearBeacons,
    startMission,
    openChapters,
    openChapterMissions,
    openJournal,
    openAchievements,
    openDialogue,
    openPuzzle,
    togglePhotoMode,
    skipCutscene,
    directCamera,
    currentObjective,
    isLoading: () => loading,
    isVideo: () => !!activeCutscene?.isVideo,
    isCutsceneActive: () => !!activeCutscene,
    isOverlayOpen: () => { const ov = document.getElementById("storyUI"); return !!(ov && !ov.hidden); },
    isDefeatedOpen: () => { const ov = document.getElementById("storyUI"); return !!(ov && !ov.hidden && ov.classList.contains("veerMaranMode")); },
    closeOverlay: closeStoryOverlay,
    getActiveHudMission,
    unlockAchievement,
    checkAutoAchievements,
    addJournalNote,
    completeOptionalObjective,
    failMission,
    onPlayerDefeated,
    relationshipTier,
    tick,
    resetStory,
    restartCheckpoint: () => {
      const p = ensure();
      const cp = p.story.checkpoint;
      if (cp?.missionId && cp.missionId === p.story.activeMissionId) startMission(cp.missionId, { restart: true });
      else say("No checkpoint saved yet");
    },
    isPhotoMode: () => photoActive,
    formatTime,
  };
}
