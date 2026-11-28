import { ELEMENT_COLORS, ELEMENT_GLYPHS, ELEMENTS } from "./constants.js";
import { CharacterProfileSchema, type CharacterProfile } from "./schema.js";

type ElementName = (typeof ELEMENTS)[number];

const PALETTES: Record<ElementName, { deep: string; light: string }> = {
  Pyro: { deep: "#42110b", light: "#ffd3c2" },
  Hydro: { deep: "#062a42", light: "#c9f4ff" },
  Cryo: { deep: "#12394b", light: "#e6fbff" },
  Electro: { deep: "#241044", light: "#eadcff" },
  Dendro: { deep: "#17320c", light: "#e4ffd0" },
  Anemo: { deep: "#0b332b", light: "#d4fff5" },
  Geo: { deep: "#3b2a08", light: "#fff0c2" },
};

interface CharacterSeed {
  id: string;
  name: string;
  title: string;
  element: ElementName;
  weapon: CharacterProfile["weapon"];
  rarity: 4 | 5;
  region: string;
  version: string;
  accent?: string;
}

const seeds: CharacterSeed[] = [
  { id: "furina", name: "Furina", title: "Endless Solo of Solitude", element: "Hydro", weapon: "Sword", rarity: 5, region: "Fontaine", version: "4.2", accent: "#7fd4ff" },
  { id: "neuvillette", name: "Neuvillette", title: "Ordainer of Inexorable Judgment", element: "Hydro", weapon: "Catalyst", rarity: 5, region: "Fontaine", version: "4.1", accent: "#67b7ff" },
  { id: "nahida", name: "Nahida", title: "Physic of Purity", element: "Dendro", weapon: "Catalyst", rarity: 5, region: "Sumeru", version: "3.2", accent: "#a7e36b" },
  { id: "raiden", name: "Raiden Shogun", title: "Plane of Euthymia", element: "Electro", weapon: "Polearm", rarity: 5, region: "Inazuma", version: "2.1", accent: "#c7a6ff" },
  { id: "yae-miko", name: "Yae Miko", title: "Astute Amusement", element: "Electro", weapon: "Catalyst", rarity: 5, region: "Inazuma", version: "2.5", accent: "#e7b7ff" },
  { id: "kazuha", name: "Kaedehara Kazuha", title: "Scarlet Leaves Pursue Wild Waves", element: "Anemo", weapon: "Sword", rarity: 5, region: "Inazuma", version: "1.6", accent: "#ff9b8a" },
  { id: "hu-tao", name: "Hu Tao", title: "Fragrance in Thaw", element: "Pyro", weapon: "Polearm", rarity: 5, region: "Liyue", version: "1.3", accent: "#ff6b5b" },
  { id: "zhongli", name: "Zhongli", title: "Vago Mundo", element: "Geo", weapon: "Polearm", rarity: 5, region: "Liyue", version: "1.1", accent: "#e0b35a" },
  { id: "ganyu", name: "Ganyu", title: "Plenilune Gaze", element: "Cryo", weapon: "Bow", rarity: 5, region: "Liyue", version: "1.2", accent: "#a9d9ff" },
  { id: "xiao", name: "Xiao", title: "Alatus Nemeseos", element: "Anemo", weapon: "Polearm", rarity: 5, region: "Liyue", version: "1.3", accent: "#7fffd4" },
  { id: "venti", name: "Venti", title: "Windborne Bard", element: "Anemo", weapon: "Bow", rarity: 5, region: "Mondstadt", version: "1.0", accent: "#8ef0c9" },
  { id: "klee", name: "Klee", title: "Spark Knight", element: "Pyro", weapon: "Catalyst", rarity: 5, region: "Mondstadt", version: "1.0", accent: "#ff8a5c" },
  { id: "diluc", name: "Diluc", title: "The Dawn", element: "Pyro", weapon: "Claymore", rarity: 5, region: "Mondstadt", version: "1.0", accent: "#ff5a45" },
  { id: "jean", name: "Jean", title: "Dandelion Knight", element: "Anemo", weapon: "Sword", rarity: 5, region: "Mondstadt", version: "1.0", accent: "#b7f5df" },
  { id: "mona", name: "Mona", title: "Astral Reflection", element: "Hydro", weapon: "Catalyst", rarity: 5, region: "Mondstadt", version: "1.0", accent: "#7ec8ff" },
  { id: "keqing", name: "Keqing", title: "Driving Thunder", element: "Electro", weapon: "Sword", rarity: 5, region: "Liyue", version: "1.0", accent: "#cba6ff" },
  { id: "ayaka", name: "Kamisato Ayaka", title: "Frostflake Heron", element: "Cryo", weapon: "Sword", rarity: 5, region: "Inazuma", version: "2.0", accent: "#bfe9ff" },
  { id: "yoimiya", name: "Yoimiya", title: "Frolicking Flames", element: "Pyro", weapon: "Bow", rarity: 5, region: "Inazuma", version: "2.0", accent: "#ff9e4d" },
  { id: "kokomi", name: "Sangonomiya Kokomi", title: "Pearl of Wisdom", element: "Hydro", weapon: "Catalyst", rarity: 5, region: "Inazuma", version: "2.1", accent: "#ff9fd6" },
  { id: "itto", name: "Arataki Itto", title: "Hanamizaka Heroics", element: "Geo", weapon: "Claymore", rarity: 5, region: "Inazuma", version: "2.3", accent: "#ffb35c" },
  { id: "shenhe", name: "Shenhe", title: "Lonesome Transcendence", element: "Cryo", weapon: "Polearm", rarity: 5, region: "Liyue", version: "2.4", accent: "#c5e8ff" },
  { id: "yelan", name: "Yelan", title: "Valley Orchid", element: "Hydro", weapon: "Bow", rarity: 5, region: "Liyue", version: "2.7", accent: "#6f9dff" },
  { id: "nilou", name: "Nilou", title: "Dance of Lotuslight", element: "Hydro", weapon: "Sword", rarity: 5, region: "Sumeru", version: "3.1", accent: "#72d6ff" },
  { id: "tighnari", name: "Tighnari", title: "Verdant Strider", element: "Dendro", weapon: "Bow", rarity: 5, region: "Sumeru", version: "3.0", accent: "#9ee05b" },
  { id: "cyno", name: "Cyno", title: "Judicator of Secrets", element: "Electro", weapon: "Polearm", rarity: 5, region: "Sumeru", version: "3.1", accent: "#b48cff" },
  { id: "wanderer", name: "Wanderer", title: "Pupil of the Faraway Sun", element: "Anemo", weapon: "Catalyst", rarity: 5, region: "Sumeru", version: "3.3", accent: "#88d8ff" },
  { id: "alhaitham", name: "Alhaitham", title: "Admonishing Instruction", element: "Dendro", weapon: "Sword", rarity: 5, region: "Sumeru", version: "3.4", accent: "#6fe0b0" },
  { id: "dehya", name: "Dehya", title: "Flame Mane", element: "Pyro", weapon: "Claymore", rarity: 5, region: "Sumeru", version: "3.5", accent: "#ff8c4d" },
  { id: "baizhu", name: "Baizhu", title: "Beyond Mortality", element: "Dendro", weapon: "Catalyst", rarity: 5, region: "Liyue", version: "3.6", accent: "#7ed6a0" },
  { id: "lyney", name: "Lyney", title: "Spectacle of Phantasmagoria", element: "Pyro", weapon: "Bow", rarity: 5, region: "Fontaine", version: "4.0", accent: "#ff6f61" },
  { id: "lynette", name: "Lynette", title: "Elegance in the Shadows", element: "Anemo", weapon: "Sword", rarity: 4, region: "Fontaine", version: "4.0", accent: "#9ae8d8" },
  { id: "freminet", name: "Freminet", title: "Yearning for Unseen Depths", element: "Cryo", weapon: "Claymore", rarity: 4, region: "Fontaine", version: "4.0", accent: "#8fd8ff" },
  { id: "navia", name: "Navia", title: "Rosula Dorata", element: "Geo", weapon: "Claymore", rarity: 5, region: "Fontaine", version: "4.3", accent: "#ffd166" },
  { id: "clorinde", name: "Clorinde", title: "Night Vigil", element: "Electro", weapon: "Sword", rarity: 5, region: "Fontaine", version: "4.7", accent: "#b28cff" },
  { id: "arlecchino", name: "Arlecchino", title: "Dire Balemoon", element: "Pyro", weapon: "Polearm", rarity: 5, region: "Fontaine", version: "4.6", accent: "#ff4d5e" },
  { id: "chasca", name: "Chasca", title: "Skyward Soarer", element: "Anemo", weapon: "Bow", rarity: 5, region: "Natlan", version: "5.2", accent: "#8ff0d2" },
  { id: "mavuika", name: "Mavuika", title: "Night-Sun's Chosen", element: "Pyro", weapon: "Claymore", rarity: 5, region: "Natlan", version: "5.3", accent: "#ff7a3d" },
  { id: "citlali", name: "Citlali", title: "Obsidian Opalstar", element: "Cryo", weapon: "Catalyst", rarity: 5, region: "Natlan", version: "5.3", accent: "#b9e6ff" },
  { id: "mualani", name: "Mualani", title: "Splish-Splash Wavechaser", element: "Hydro", weapon: "Catalyst", rarity: 5, region: "Natlan", version: "5.0", accent: "#5fd8ff" },
  { id: "kinich", name: "Kinich", title: "Turnfire Hunt", element: "Dendro", weapon: "Claymore", rarity: 5, region: "Natlan", version: "5.0", accent: "#a6e85c" },
  { id: "xilonen", name: "Xilonen", title: "Ardent Flames Forge the Soul", element: "Geo", weapon: "Sword", rarity: 5, region: "Natlan", version: "5.1", accent: "#ffd36e" },
  { id: "emilie", name: "Emilie", title: "A Thousand Scents", element: "Dendro", weapon: "Polearm", rarity: 5, region: "Fontaine", version: "4.8", accent: "#a8e6a0" },
  { id: "sigewinne", name: "Sigewinne", title: "Wondrous Dragonheir", element: "Hydro", weapon: "Bow", rarity: 5, region: "Fontaine", version: "4.7", accent: "#8fd9ff" },
  { id: "wriothesley", name: "Wriothesley", title: "Emissary of Solitary Iniquity", element: "Cryo", weapon: "Catalyst", rarity: 5, region: "Fontaine", version: "4.1", accent: "#9fd7e8" },
  { id: "charlotte", name: "Charlotte", title: "Lens of Verity", element: "Cryo", weapon: "Catalyst", rarity: 4, region: "Fontaine", version: "4.2", accent: "#c3e9ff" },
  { id: "chevreuse", name: "Chevreuse", title: "Vigilant Firearm", element: "Pyro", weapon: "Polearm", rarity: 4, region: "Fontaine", version: "4.3", accent: "#ff8a6b" },
  { id: "xianyun", name: "Xianyun", title: "Passerine Herald", element: "Anemo", weapon: "Catalyst", rarity: 5, region: "Liyue", version: "4.4", accent: "#9ae6d2" },
  { id: "chiori", name: "Chiori", title: "The Thundering Heiress", element: "Geo", weapon: "Sword", rarity: 5, region: "Inazuma", version: "4.5", accent: "#ffd27a" },
  { id: "sethos", name: "Sethos", title: "Silent Sands", element: "Electro", weapon: "Bow", rarity: 4, region: "Sumeru", version: "4.7", accent: "#c7a4ff" },
  { id: "kachina", name: "Kachina", title: "Kuku's Companion", element: "Geo", weapon: "Polearm", rarity: 4, region: "Natlan", version: "5.0", accent: "#f2c96e" },
  { id: "ororon", name: "Ororon", title: "Bathed in the Night", element: "Electro", weapon: "Bow", rarity: 4, region: "Natlan", version: "5.2", accent: "#b79bff" },
  { id: "fischl", name: "Fischl", title: "Prinzessin der Verurteilung", element: "Electro", weapon: "Bow", rarity: 4, region: "Mondstadt", version: "1.1", accent: "#c9a0ff" },
  { id: "bennett", name: "Bennett", title: "Trial by Fire", element: "Pyro", weapon: "Sword", rarity: 4, region: "Mondstadt", version: "1.0", accent: "#ff9b5c" },
  { id: "xingqiu", name: "Xingqiu", title: "Juvenile Galant", element: "Hydro", weapon: "Sword", rarity: 4, region: "Liyue", version: "1.0", accent: "#6fc3ff" },
  { id: "beidou", name: "Beidou", title: "Uncrowned Lord of the Ocean", element: "Electro", weapon: "Claymore", rarity: 4, region: "Liyue", version: "1.0", accent: "#b88cff" },
  { id: "xiangling", name: "Xiangling", title: "Exquisite Delicacy", element: "Pyro", weapon: "Polearm", rarity: 4, region: "Liyue", version: "1.0", accent: "#ff7d4d" },
  { id: "noelle", name: "Noelle", title: "Chivalric Blossom", element: "Geo", weapon: "Claymore", rarity: 4, region: "Mondstadt", version: "1.0", accent: "#f4d184" },
  { id: "sucrose", name: "Sucrose", title: "Harmless Sweetie", element: "Anemo", weapon: "Catalyst", rarity: 4, region: "Mondstadt", version: "1.0", accent: "#8fe3c8" },
  { id: "barbara", name: "Barbara", title: "Shining Idol", element: "Hydro", weapon: "Catalyst", rarity: 4, region: "Mondstadt", version: "1.0", accent: "#8fd4ff" },
  { id: "collei", name: "Collei", title: "Sprout of Rebirth", element: "Dendro", weapon: "Bow", rarity: 4, region: "Sumeru", version: "3.0", accent: "#9fdc6c" },
  { id: "faruzan", name: "Faruzan", title: "Enigmatic Machinist", element: "Anemo", weapon: "Bow", rarity: 4, region: "Sumeru", version: "3.2", accent: "#8ee0d0" },
  { id: "layla", name: "Layla", title: "Fantastical Evening Star", element: "Cryo", weapon: "Sword", rarity: 4, region: "Sumeru", version: "3.2", accent: "#b8d9ff" },
  { id: "candace", name: "Candace", title: "Golden Vow", element: "Hydro", weapon: "Polearm", rarity: 4, region: "Sumeru", version: "3.1", accent: "#79d0d8" },
  { id: "kaveh", name: "Kaveh", title: "Ember Knight", element: "Dendro", weapon: "Claymore", rarity: 4, region: "Sumeru", version: "3.6", accent: "#9ee08a" },
  { id: "kirara", name: "Kirara", title: "Cat Upon the Eaves", element: "Dendro", weapon: "Sword", rarity: 4, region: "Inazuma", version: "4.7", accent: "#9ee08a" },
  { id: "gaming", name: "Gaming", title: "Leonine Vanguard", element: "Pyro", weapon: "Claymore", rarity: 4, region: "Liyue", version: "4.4", accent: "#ff8c4d" },
  { id: "yanfei", name: "Yanfei", title: "Wise Innocence", element: "Pyro", weapon: "Catalyst", rarity: 4, region: "Liyue", version: "1.5", accent: "#ff9b6b" },
  { id: "rosaria", name: "Rosaria", title: "Thorny Benevolence", element: "Cryo", weapon: "Polearm", rarity: 4, region: "Mondstadt", version: "1.4", accent: "#b7c8e8" },
  { id: "sayu", name: "Sayu", title: "Muji-Muji Daruma", element: "Anemo", weapon: "Claymore", rarity: 4, region: "Inazuma", version: "2.0", accent: "#9fe0c0" },
  { id: "diona", name: "Diona", title: "Kätzlein Cocktail", element: "Cryo", weapon: "Bow", rarity: 4, region: "Mondstadt", version: "1.1", accent: "#b9e8ff" },
  { id: "thoma", name: "Thoma", title: "Warmth and Vigor", element: "Pyro", weapon: "Polearm", rarity: 4, region: "Inazuma", version: "2.2", accent: "#ff9b6b" },
  { id: "gorou", name: "Gorou", title: "Canine Warrior", element: "Geo", weapon: "Bow", rarity: 4, region: "Inazuma", version: "2.3", accent: "#f2cf7a" },
  { id: "kujou-sara", name: "Kujou Sara", title: "Crowfeather Kaburaya", element: "Electro", weapon: "Bow", rarity: 4, region: "Inazuma", version: "2.1", accent: "#b18cff" },
  { id: "heizou", name: "Shikanoin Heizou", title: "Analytical Harmony", element: "Anemo", weapon: "Catalyst", rarity: 4, region: "Inazuma", version: "2.8", accent: "#8ee0d0" },
  { id: "yun-jin", name: "Yun Jin", title: "Stage Lucida", element: "Geo", weapon: "Polearm", rarity: 4, region: "Liyue", version: "2.4", accent: "#f2d184" },
  { id: "kuki-shinobu", name: "Kuki Shinobu", title: "Mender of Tribulations", element: "Electro", weapon: "Sword", rarity: 4, region: "Inazuma", version: "2.7", accent: "#b18cff" },
];

export const CHARACTERS: CharacterProfile[] = seeds.map((seed) => {
  const palette = PALETTES[seed.element];
  return CharacterProfileSchema.parse({
    ...seed,
    assetId: `char-${seed.id}`,
    colors: {
      accent: seed.accent ?? ELEMENT_COLORS[seed.element],
      deep: palette.deep,
      light: palette.light,
    },
    placeholder: true,
  });
});

const byId = new Map(CHARACTERS.map((character) => [character.id, character]));

export function getCharacter(id: string | undefined | null): CharacterProfile | undefined {
  return id ? byId.get(id) : undefined;
}

export function getCharacterByAssetId(assetId: string | undefined | null): CharacterProfile | undefined {
  if (!assetId) return undefined;
  return CHARACTERS.find((character) => character.assetId === assetId);
}

export function getElementGlyph(element: ElementName): string {
  return ELEMENT_GLYPHS[element];
}

export function getElementColor(element: ElementName): string {
  return ELEMENT_COLORS[element];
}

export function searchCharacters(
  query: string,
  filters: { element?: ElementName | "All"; weapon?: CharacterProfile["weapon"] | "All"; rarity?: 4 | 5 | "All" } = {},
): CharacterProfile[] {
  const q = query.trim().toLowerCase();
  return CHARACTERS.filter((character) => {
    if (q && !`${character.name} ${character.title} ${character.region}`.toLowerCase().includes(q)) {
      return false;
    }
    if (filters.element && filters.element !== "All" && character.element !== filters.element) return false;
    if (filters.weapon && filters.weapon !== "All" && character.weapon !== filters.weapon) return false;
    if (filters.rarity && filters.rarity !== "All" && character.rarity !== filters.rarity) return false;
    return true;
  });
}
