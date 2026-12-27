/**
 * Calories burned from MET values. Pure.
 *
 * MET values: 2024 Adult Compendium of Physical Activities (Herrmann et al.,
 * J Sport Health Sci 2024; pacompendium.com), quoted with their activity code.
 * One MET is about 1 kcal per kg of body weight per hour, the energy of sitting.
 */

export type GroupId = 'foot' | 'bike' | 'gym' | 'sport' | 'water' | 'home' | 'rest';

export const GROUPS: { id: GroupId; name: { en: string; id: string } }[] = [
  { id: 'foot', name: { en: 'Walking & running', id: 'Jalan & lari' } },
  { id: 'bike', name: { en: 'Cycling', id: 'Bersepeda' } },
  { id: 'gym', name: { en: 'Gym & classes', id: 'Gym & kelas' } },
  { id: 'sport', name: { en: 'Sports', id: 'Olahraga' } },
  { id: 'water', name: { en: 'Swimming & water', id: 'Renang & air' } },
  { id: 'home', name: { en: 'Housework & garden', id: 'Pekerjaan rumah & kebun' } },
  { id: 'rest', name: { en: 'Work & rest', id: 'Kerja & istirahat' } },
];

export interface Activity { code: string; met: number; group: GroupId; en: string; id: string }

const x = (group: GroupId, code: string, met: number, en: string, id: string): Activity => ({ code, met, group, en, id });

export const ACTIVITIES: Activity[] = [
  x('foot', '17152', 2.8, 'Walking, slow (3.2–3.9 km/h)', 'Jalan santai (3,2–3,9 km/jam)'),
  x('foot', '17190', 3.8, 'Walking, moderate (4.5–5.5 km/h)', 'Jalan sedang (4,5–5,5 km/jam)'),
  x('foot', '17200', 4.8, 'Walking, brisk (5.6–6.3 km/h)', 'Jalan cepat (5,6–6,3 km/jam)'),
  x('foot', '17220', 5.5, 'Walking, very brisk (6.4–7 km/h)', 'Jalan sangat cepat (6,4–7 km/jam)'),
  x('foot', '17131', 6.8, 'Climbing stairs', 'Naik tangga'),
  x('foot', '17070', 3.5, 'Going down stairs', 'Turun tangga'),
  x('foot', '17082', 5.3, 'Hiking through fields and hills', 'Hiking di ladang dan perbukitan'),
  x('foot', '17035', 7, 'Climbing hills, 6–10% slope', 'Mendaki bukit, kemiringan 6–10%'),
  x('foot', '12020', 7.5, 'Jogging, your own pace', 'Joging, kecepatan sendiri'),
  x('foot', '12030', 8.5, 'Running, 8 km/h (7:30 /km)', 'Lari 8 km/jam (7:30 /km)'),
  x('foot', '12050', 9.3, 'Running, 9.7 km/h (6:13 /km)', 'Lari 9,7 km/jam (6:13 /km)'),
  x('foot', '12070', 11, 'Running, 11.3 km/h (5:20 /km)', 'Lari 11,3 km/jam (5:20 /km)'),
  x('foot', '12090', 12, 'Running, 12.9 km/h (4:40 /km)', 'Lari 12,9 km/jam (4:40 /km)'),
  x('foot', '12120', 14.8, 'Running, 16.1 km/h (3:44 /km)', 'Lari 16,1 km/jam (3:44 /km)'),
  x('bike', '01010', 4, 'Cycling, easy (under 16 km/h)', 'Bersepeda santai (di bawah 16 km/jam)'),
  x('bike', '01020', 6.8, 'Cycling, light (16–19 km/h)', 'Bersepeda ringan (16–19 km/jam)'),
  x('bike', '01030', 8, 'Cycling, moderate (19–22 km/h)', 'Bersepeda sedang (19–22 km/jam)'),
  x('bike', '01040', 10, 'Cycling, fast (22.5–25.5 km/h)', 'Bersepeda cepat (22,5–25,5 km/jam)'),
  x('bike', '01009', 8.5, 'Mountain biking', 'Sepeda gunung'),
  x('bike', '01200', 6.8, 'Exercise bike', 'Sepeda statis'),
  x('bike', '01270', 9, 'Spinning class', 'Kelas spinning'),
  x('gym', '02000', 7.3, 'Aerobics', 'Senam aerobik'),
  x('gym', '02310', 6.5, 'Zumba class', 'Kelas Zumba'),
  x('gym', '02054', 3.5, 'Weight training, 8–15 reps', 'Latihan beban, 8–15 repetisi'),
  x('gym', '02050', 6, 'Weight lifting, hard', 'Angkat beban berat'),
  x('gym', '02022', 3.8, 'Push-ups, sit-ups, lunges, moderate', 'Push-up, sit-up, lunge, sedang'),
  x('gym', '02020', 7.5, 'Push-ups, burpees, jumping jacks, hard', 'Push-up, burpee, jumping jack, berat'),
  x('gym', '02214', 11, 'HIIT or Tabata', 'HIIT atau Tabata'),
  x('gym', '02048', 5, 'Elliptical trainer, moderate', 'Mesin elliptical, sedang'),
  x('gym', '02071', 5, 'Rowing machine, moderate', 'Mesin dayung, sedang'),
  x('gym', '15551', 11.8, 'Jumping rope (100–120 a minute)', 'Lompat tali (100–120 per menit)'),
  x('gym', '02175', 2.3, 'Yoga', 'Yoga'),
  x('gym', '02105', 2.8, 'Pilates', 'Pilates'),
  x('gym', '03025', 4.5, 'Traditional or cultural dance', 'Tari tradisional'),
  x('sport', '15030', 5.5, 'Badminton, for fun', 'Bulu tangkis (badminton), santai'),
  x('sport', '15020', 7, 'Badminton, competitive', 'Bulu tangkis (badminton), kompetitif'),
  x('sport', '15195', 7.8, 'Futsal', 'Futsal'),
  x('sport', '15610', 7, 'Football (soccer), casual', 'Sepak bola, santai'),
  x('sport', '15605', 9.5, 'Football (soccer), match', 'Sepak bola, pertandingan'),
  x('sport', '15055', 7.5, 'Basketball', 'Bola basket'),
  x('sport', '15720', 3, 'Volleyball, for fun', 'Bola voli, santai'),
  x('sport', '15711', 6, 'Volleyball, match', 'Bola voli, pertandingan'),
  x('sport', '15675', 6.8, 'Tennis', 'Tenis'),
  x('sport', '15660', 4, 'Table tennis', 'Tenis meja'),
  x('sport', '15430', 10.3, 'Martial arts (karate, judo, taekwondo)', 'Bela diri (karate, judo, taekwondo)'),
  x('sport', '15110', 5.8, 'Boxing, punching bag', 'Tinju, samsak'),
  x('sport', '15537', 5.8, 'Rock climbing', 'Panjat tebing'),
  x('sport', '15580', 5, 'Skateboarding', 'Skateboard'),
  x('sport', '15255', 4.5, 'Golf', 'Golf'),
  x('water', '18310', 6, 'Swimming, leisurely', 'Berenang santai'),
  x('water', '18240', 5.8, 'Swimming laps, slow freestyle', 'Renang gaya bebas, pelan'),
  x('water', '18230', 9.8, 'Swimming laps, fast freestyle', 'Renang gaya bebas, cepat'),
  x('water', '18265', 5.3, 'Swimming, breaststroke', 'Renang gaya dada'),
  x('water', '18355', 5.5, 'Water aerobics', 'Senam air'),
  x('water', '18210', 5, 'Snorkelling', 'Snorkeling'),
  x('water', '18220', 3, 'Surfing', 'Berselancar'),
  x('home', '05010', 3.3, 'Sweeping the floor', 'Menyapu lantai'),
  x('home', '05021', 3.5, 'Mopping', 'Mengepel'),
  x('home', '05041', 2, 'Washing dishes', 'Mencuci piring'),
  x('home', '05049', 3.5, 'Cooking, active', 'Memasak'),
  x('home', '05092', 4, 'Laundry, moderate effort', 'Mencuci pakaian, usaha sedang'),
  x('home', '05070', 1.8, 'Ironing', 'Menyetrika'),
  x('home', '05020', 3.5, 'Washing the car, heavy cleaning', 'Mencuci mobil, bersih-bersih berat'),
  x('home', '05175', 3.5, 'Playing actively with children', 'Bermain aktif dengan anak'),
  x('home', '08245', 3.8, 'Gardening', 'Berkebun'),
  x('home', '05120', 5.8, 'Moving furniture and boxes', 'Memindahkan perabot dan kardus'),
  x('rest', '11582', 1.3, 'Computer work, sitting', 'Kerja di depan komputer'),
  x('rest', '16030', 2.8, 'Riding a motorcycle or scooter', 'Mengendarai motor'),
  x('rest', '16010', 2, 'Driving a car', 'Menyetir mobil'),
  x('rest', '07021', 1, 'Sitting quietly', 'Duduk santai'),
  x('rest', '07030', 1, 'Sleeping', 'Tidur'),
];

const round = (n: number) => Math.round(n * 1000) / 1000;

/** `total` includes what the body burns at rest anyway; `extra` leaves that out. */
export function burned(met: number, kg: number, minutes: number): { total: number; extra: number } {
  const h = minutes / 60;
  return { total: round(met * kg * h), extra: round(Math.max(0, met - 1) * kg * h) };
}

/** Minutes of an activity that burn `kcal` in total. */
export const minutesFor = (kcal: number, met: number, kg: number): number => (kcal / (met * kg)) * 60;

export function searchActivities(query: string): Activity[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ACTIVITIES.filter(a => { const hay = `${a.en} ${a.id}`.toLowerCase(); return words.every(w => hay.includes(w)); });
}

export function checkEntry(kg: number, minutes: number[]): 'weight' | 'minutes' | null {
  if (!(kg >= 15 && kg <= 400)) return 'weight';
  return minutes.every(m => m >= 0 && m <= 1440) ? null : 'minutes';
}
