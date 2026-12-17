/**
 * Seed master bahan (ingredients) dan resep (menu_recipes) untuk rekonsiliasi stok per shift.
 * Tidak menghapus data lain, dan aman dijalankan berulang (upsert bahan, resep diganti per menu).
 * Jalankan SETELAH `npm run db:seed` (menu harus sudah ada). Perintah: npm run db:seed:shift
 *
 * Kolom `source` pada resep:
 *   owner      = jumlah disebut langsung pada menu toko (mis. paket ceker = 5 ceker)
 *   assumption = perkiraan; ganti dengan angka asli dari toko
 * Harga/toleransi bahan juga perkiraan.
 */
import { pool, withTransaction } from '../config/db.js';

// [kode, nama, satuan, toleransi %, toleransi minimum (satuan), harga per satuan, kode bahan di model AI, kemasan beli]
// Kode AI (B01–B24) dan kemasan beli mengikuti dataset_gepuk/master_bahan.xlsx dari tim Data Science.
// Model AI memisah paha atas (B02) dan paha bawah (B03); di sini keduanya digabung sebagai 'Ayam paha' → B02.
const INGREDIENTS = [
  ['ayam_dada', 'Ayam dada', 'potong', 2, 1, 3500, 'B01', 2],
  ['ayam_paha', 'Ayam paha', 'potong', 2, 1, 3100, 'B02', 2],
  ['sayap', 'Sayap', 'potong', 2, 1, 2800, 'B04', 2],
  ['ati_ampela', 'Ati ampela', 'potong', 3, 1, 800, 'B05', 10],
  ['ceker', 'Ceker', 'potong', 3, 1, 400, 'B06', 10],
  ['kulit', 'Kulit', 'potong', 3, 1, 600, 'B07', 10],
  ['brutu', 'Brutu', 'potong', 3, 1, 700, 'B08', 10],
  ['kepala', 'Kepala ayam', 'potong', 3, 1, 600, 'B09', 10],
  ['usus', 'Usus', 'potong', 3, 1, 700, 'B10', 10],
  ['udang', 'Udang', 'ekor', 3, 1, 2000, 'B11', 10],
  ['telur', 'Telur ayam', 'butir', 2, 1, 2200, 'B12', 30],
  ['telur_puyuh', 'Telur puyuh tusuk', 'tusuk', 3, 1, 2800, 'B13', 10],
  ['nila', 'Ikan nila', 'ekor', 3, 1, 6000, 'B14', 5],
  ['gurami', 'Ikan gurami', 'ekor', 3, 1, 7000, 'B15', 3],
  ['lele', 'Ikan lele', 'ekor', 3, 1, 3000, 'B16', 10],
  ['bandeng', 'Ikan bandeng', 'ekor', 3, 1, 4500, 'B17', 5],
  ['ikan_asin', 'Ikan asin', 'potong', 3, 1, 700, 'B18', 10],
  ['tahu', 'Tahu', 'potong', 4, 1, 900, 'B19', 20],
  ['tempe', 'Tempe', 'potong', 4, 1, 875, 'B20', 16],
  ['terong', 'Terong', 'potong', 4, 1, 600, 'B21', 5],
  ['beras', 'Beras', 'kg', 3, 0.5, 14000, 'B22', 10],
  ['minyak', 'Minyak goreng', 'liter', 5, 0.5, 17000, 'B23', 5],
  ['lalapan', 'Lalapan', 'porsi', 8, 1, 300, 'B24', 10],
];

const O = 'owner';
const A = 'assumption';

// Komponen yang ikut setiap paket / menu tanpa nasi (perkiraan)
const PAKET_BASE = [['beras', 0.1, A], ['lalapan', 1, A], ['minyak', 0.04, A]];
const TANPA_NASI_BASE = [['lalapan', 1, A], ['minyak', 0.04, A]];
const GORENG = [['minyak', 0.02, A]];

// Nama menu HARUS sama dengan nama di tabel menus (lihat seed.js).
// Menu yang tidak tercantum (Sambal, Bumbu, Srondeng, Kol Goreng, Kerupuk Udang, semua Minuman) tidak dilacak stoknya.
const RECIPES = {
  // Paket (dengan nasi)
  'Paket Ayam Paha': [['ayam_paha', 1, O], ...PAKET_BASE],
  'Paket Ayam Dada': [['ayam_dada', 1, O], ...PAKET_BASE],
  'Paket Sayap': [['sayap', 1, A], ...PAKET_BASE], // pilihan tambahan (tahu/tempe/cakar) belum terwakili
  'Paket Ati Ampela': [['ati_ampela', 2, A], ...PAKET_BASE], // pilihan tambahan belum terwakili
  'Paket Telur': [['telur', 1, O], ...PAKET_BASE],
  'Paket Kulit': [['kulit', 2, O], ...PAKET_BASE],
  'Paket Usus': [['usus', 2, O], ...PAKET_BASE],
  'Paket Kepala': [['kepala', 2, O], ...PAKET_BASE],
  'Paket Ceker': [['ceker', 5, O], ...PAKET_BASE],
  'Paket T3': [['tahu', 2, A], ['tempe', 2, A], ['terong', 1, A], ...PAKET_BASE],
  'Paket Nila': [['nila', 1, O], ...PAKET_BASE],
  'Paket Gurami': [['gurami', 1, O], ...PAKET_BASE],
  'Paket Bandeng': [['bandeng', 1, O], ...PAKET_BASE],
  'Paket Lele': [['lele', 1, O], ...PAKET_BASE],
  'Paket Udang': [['udang', 1, O], ...PAKET_BASE],
  // Tanpa nasi
  'Ayam Tanpa Nasi': [['ayam_dada', 0.4, A], ['ayam_paha', 0.6, A], ...TANPA_NASI_BASE], // bagian ayam dibagi perkiraan 40/60
  'Lele Tanpa Nasi': [['lele', 1, O], ...TANPA_NASI_BASE],
  'Bandeng Tanpa Nasi': [['bandeng', 1, O], ...TANPA_NASI_BASE],
  'Gurami Tanpa Nasi': [['gurami', 1, O], ...TANPA_NASI_BASE],
  'Nila Tanpa Nasi': [['nila', 1, O], ...TANPA_NASI_BASE],
  // Tambahan
  Lalapan: [['lalapan', 1, A]],
  'Nasi Full': [['beras', 0.1, A]],
  'Nasi Setengah': [['beras', 0.05, A]],
  'Ikan Asin': [['ikan_asin', 1, A], ...GORENG],
  'Kepala Ayam': [['kepala', 2, A], ...GORENG],
  Tahu: [['tahu', 1, O], ...GORENG],
  Tempe: [['tempe', 1, O], ...GORENG],
  Terong: [['terong', 1, O], ...GORENG],
  Ceker: [['ceker', 1, O], ...GORENG],
  Usus: [['usus', 2, A], ...GORENG],
  Kulit: [['kulit', 2, A], ...GORENG],
  Brutu: [['brutu', 2, A], ...GORENG],
  Udang: [['udang', 1, A], ...GORENG],
  'Ati Ampela': [['ati_ampela', 2, A], ...GORENG],
  Telur: [['telur_puyuh', 1, A]], // diasumsikan telur tusuk (menu tambahan Rp5.000)
  Sayap: [['sayap', 1, A], ...GORENG],
};

async function seedShift() {
  const summary = await withTransaction(async (client) => {
    const ingredientId = {};
    for (const [code, name, unit, tolPct, tolMin, cost, aiCode, lot] of INGREDIENTS) {
      const { rows } = await client.query(
        `INSERT INTO ingredients (code, name, unit, tolerance_percent, tolerance_min_unit, unit_cost, ai_code, purchase_lot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name, unit = EXCLUDED.unit,
           tolerance_percent = EXCLUDED.tolerance_percent,
           tolerance_min_unit = EXCLUDED.tolerance_min_unit,
           unit_cost = EXCLUDED.unit_cost, ai_code = EXCLUDED.ai_code,
           purchase_lot = EXCLUDED.purchase_lot, updated_at = NOW()
         RETURNING id`,
        [code, name, unit, tolPct, tolMin, cost, aiCode, lot],
      );
      ingredientId[code] = rows[0].id;
    }

    const { rows: menus } = await client.query('SELECT id, name FROM menus');
    const menuId = new Map(menus.map((m) => [m.name, m.id]));

    const menuNotFound = [];
    let recipeLines = 0;
    let recipeMenus = 0;
    for (const [menuName, lines] of Object.entries(RECIPES)) {
      const id = menuId.get(menuName);
      if (!id) {
        menuNotFound.push(menuName);
        continue;
      }
      await client.query('DELETE FROM menu_recipes WHERE menu_id = $1', [id]);
      for (const [code, quantity, source] of lines) {
        await client.query(
          'INSERT INTO menu_recipes (menu_id, ingredient_id, quantity, source) VALUES ($1, $2, $3, $4)',
          [id, ingredientId[code], quantity, source],
        );
        recipeLines += 1;
      }
      recipeMenus += 1;
    }

    const untracked = menus.filter((m) => !(m.name in RECIPES)).map((m) => m.name);
    return { ingredients: INGREDIENTS.length, recipeMenus, recipeLines, menuNotFound, untracked };
  });

  console.log(`✅ Seed shift selesai: ${summary.ingredients} bahan, resep untuk ${summary.recipeMenus} menu (${summary.recipeLines} baris).`);
  if (summary.menuNotFound.length) {
    console.warn(`⚠️  Menu di resep tidak ditemukan di tabel menus: ${summary.menuNotFound.join(', ')}`);
  }
  console.log(`ℹ️  ${summary.untracked.length} menu tidak dilacak stoknya (tanpa resep): ${summary.untracked.join(', ')}`);
}

seedShift()
  .catch((err) => {
    console.error('❌ Seed shift gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
