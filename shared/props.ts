/** Prop catalog. Disguisable props are 1×1 and never block movement (so a disguised hider behaves exactly like a real prop). */

export type RoomType = "living" | "kitchen" | "bedroom" | "bathroom" | "study" | "store" | "hallway" | "balcony";

export const ROOM_NAMES: Record<RoomType, string> = {
  living: "Living Room",
  kitchen: "Kitchen",
  bedroom: "Bedroom",
  bathroom: "Bathroom",
  study: "Study",
  store: "Store Room",
  hallway: "Hallway",
  balcony: "Balcony",
};

export interface PropDef {
  id: string;
  name: string;
  emoji: string;
  /** footprint in tiles (w × h) before rotation */
  w: number;
  h: number;
  /** visual height in metres */
  height: number;
  /** room type → spawn weight (absent = never spawns there, so it's "out of place") */
  rooms: Partial<Record<RoomType, number>>;
  disguisable: boolean;
  /** max copies per room before it looks like a duplicate (disguisable only) */
  maxPerRoom: number;
  /** blocks movement */
  collider: boolean;
  /** key the client uses to build the low-poly mesh */
  mesh: string;
  /** main colour (hex) for the procedural mesh */
  color: number;
}

const D = (
  id: string, name: string, emoji: string, height: number, rooms: PropDef["rooms"], maxPerRoom: number, color: number,
): PropDef => ({ id, name, emoji, w: 1, h: 1, height, rooms, disguisable: true, maxPerRoom, collider: false, mesh: id, color });

const F = (
  id: string, name: string, w: number, h: number, height: number, rooms: PropDef["rooms"], color: number,
): PropDef => ({ id, name, emoji: "", w, h, height, rooms, disguisable: false, maxPerRoom: 1, collider: true, mesh: id, color });

export const PROPS: PropDef[] = [
  // ---- disguisable (30) ----
  D("pressure_cooker", "Pressure Cooker", "🍲", 0.45, { kitchen: 3 }, 1, 0xc9ced6),
  D("gas_cylinder", "Gas Cylinder", "🧯", 0.75, { kitchen: 3 }, 1, 0xd8443c),
  D("tulsi_pot", "Tulsi Pot", "🌿", 0.8, { balcony: 4, living: 1 }, 1, 0xd9824a),
  D("potted_plant", "Potted Plant", "🪴", 0.9, { living: 3, balcony: 3, study: 2, hallway: 2, bedroom: 1 }, 2, 0x5aa06a),
  D("chair_stack", "Plastic Chair Stack", "🪑", 1.1, { store: 3, balcony: 2, living: 1 }, 1, 0x3f7fd0),
  D("cooler", "Air Cooler", "❄️", 1.1, { bedroom: 2, living: 2 }, 1, 0xe8e4da),
  D("tv_lace", "TV on Lace", "📺", 1.0, { living: 2, bedroom: 1 }, 1, 0x3a3f4a),
  D("rice_sack", "Rice Sack", "🌾", 0.7, { store: 4, kitchen: 2 }, 2, 0xe9d8a6),
  D("bucket_mug", "Bucket & Mug", "🪣", 0.5, { bathroom: 5, balcony: 1 }, 1, 0x3b9fd8),
  D("mosquito_racket", "Mosquito Racket", "🏸", 0.6, { bedroom: 2, living: 1, study: 1 }, 1, 0xf2c94c),
  D("slipper_stand", "Slipper Stand", "🩴", 0.7, { hallway: 4, balcony: 1 }, 1, 0x8a5a3b),
  D("matka", "Matka", "🏺", 0.7, { kitchen: 3, balcony: 1 }, 1, 0xb5643a),
  D("chai_flask", "Chai Flask", "☕", 0.4, { kitchen: 2, living: 1, study: 1 }, 1, 0xd94f6b),
  D("school_bag", "School Bag", "🎒", 0.55, { bedroom: 3, study: 3, hallway: 1 }, 1, 0x4a7bd1),
  D("cricket_bat", "Cricket Bat", "🏏", 0.9, { bedroom: 2, store: 2, balcony: 1 }, 1, 0xe3c08a),
  D("carrom_board", "Carrom Board", "🎯", 0.35, { living: 2, store: 2 }, 1, 0xd9a35e),
  D("laundry_pile", "Laundry Pile", "👕", 0.5, { bedroom: 3, bathroom: 2, balcony: 2 }, 2, 0x9c88c9),
  D("floor_lamp", "Floor Lamp", "💡", 1.4, { living: 3, bedroom: 2, study: 2 }, 1, 0xf3d9a0),
  D("cushion", "Floor Cushion", "🛋️", 0.3, { living: 3, bedroom: 2 }, 3, 0xe07a5f),
  D("stool", "Wooden Stool", "🪵", 0.45, { kitchen: 2, bathroom: 2, balcony: 1, study: 1 }, 2, 0xa0673f),
  D("dustbin", "Dustbin", "🗑️", 0.5, { kitchen: 2, study: 1, hallway: 1, bathroom: 1 }, 1, 0x6b8f71),
  D("pedestal_fan", "Pedestal Fan", "🌀", 1.3, { bedroom: 2, living: 2, study: 1 }, 1, 0xdfe6ee),
  D("steel_trunk", "Steel Trunk", "🧳", 0.5, { store: 4, bedroom: 1 }, 2, 0x8fa3b8),
  D("harmonium", "Harmonium", "🪗", 0.35, { living: 2 }, 1, 0x7a3e2b),
  D("broom", "Broom", "🧹", 1.0, { kitchen: 1, store: 2, hallway: 1, balcony: 1 }, 1, 0xd6b370),
  D("water_filter", "Water Filter", "🚰", 1.0, { kitchen: 3 }, 1, 0x7fc7d9),
  D("toy_box", "Toy Box", "🧸", 0.5, { bedroom: 3 }, 1, 0xf28c8c),
  D("suitcase", "Suitcase", "💼", 0.65, { store: 3, bedroom: 1, hallway: 1 }, 1, 0x5a6b8c),
  D("sewing_machine", "Sewing Machine", "🧵", 0.8, { store: 1, bedroom: 1, study: 1 }, 1, 0x2f3a4a),
  D("book_pile", "Book Pile", "📚", 0.5, { study: 4, bedroom: 1, living: 1 }, 2, 0xb8574f),

  // ---- big furniture (not disguisable, solid) ----
  F("bed", "Bed", 2, 2, 0.6, { bedroom: 1 }, 0xb98a5e),
  F("almirah", "Steel Almirah", 1, 1, 2.0, { bedroom: 1, store: 1 }, 0x9aa9b8),
  F("sofa", "Sofa with Plastic Cover", 2, 1, 0.9, { living: 1 }, 0x8c5a7a),
  F("dining_table", "Dining Table", 2, 1, 0.8, { living: 1, kitchen: 1 }, 0xa87447),
  F("counter", "Kitchen Counter", 3, 1, 0.95, { kitchen: 1 }, 0x6f8a8f),
  F("fridge", "Fridge", 1, 1, 1.8, { kitchen: 1 }, 0xe8eef2),
  F("desk", "Study Desk", 2, 1, 0.78, { study: 1 }, 0x9b6b43),
  F("bookshelf", "Bookshelf", 2, 1, 1.9, { study: 1, living: 1 }, 0x7d5234),
  F("wash_basin", "Wash Basin", 1, 1, 0.9, { bathroom: 1 }, 0xf4f4f0),
  F("shelf_rack", "Storage Rack", 2, 1, 1.8, { store: 1 }, 0x707a84),
  F("jhoola", "Swing Seat", 2, 1, 0.7, { balcony: 1 }, 0xc08a52),
  F("wardrobe", "Wardrobe", 2, 1, 2.1, { bedroom: 1 }, 0x8a5b3a),
  F("tv_cabinet", "TV Cabinet", 2, 1, 0.6, { living: 1 }, 0x6d4a33),
  F("shoe_rack", "Shoe Cabinet", 1, 1, 1.0, { hallway: 1 }, 0x8a6a4a),
];

export const PROP_BY_ID: Record<string, PropDef> = Object.fromEntries(PROPS.map((p) => [p.id, p]));
export const DISGUISABLE = PROPS.filter((p) => p.disguisable);
export const FURNITURE = PROPS.filter((p) => !p.disguisable);

/** Numeric kind index used on the wire (compact snapshots). */
export const KIND_INDEX: Record<string, number> = Object.fromEntries(PROPS.map((p, i) => [p.id, i]));

/** Which big furniture each room type tries to place (in order). */
export const ROOM_FURNITURE: Record<RoomType, string[]> = {
  living: ["sofa", "tv_cabinet", "bookshelf", "dining_table"],
  kitchen: ["counter", "fridge", "dining_table"],
  bedroom: ["bed", "almirah", "wardrobe"],
  bathroom: ["wash_basin"],
  study: ["desk", "bookshelf"],
  store: ["shelf_rack", "almirah"],
  hallway: ["shoe_rack"],
  balcony: ["jhoola"],
};

/** Wall decorations (visual only). */
export const DECOR_KINDS = ["wall_clock", "calendar", "photo_frame", "poster", "mirror"] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];

/** Is this prop kind normal for the room type? */
export function fitsRoom(kind: string, room: RoomType): boolean {
  return (PROP_BY_ID[kind]?.rooms[room] ?? 0) > 0;
}
