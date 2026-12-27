/**
 * Common given names, family names, streets and cities for made-up people.
 * Shared by the username and the dummy-data generators. No list entry points at a
 * particular person.
 */
const w = (s: string) => s.trim().split(/\s+/);

export const NAMES = {
  id: {
    male: w(`Adi Agung Agus Ahmad Aldi Andi Angga Anton Ardi Arief Aris Arya Bagas Bagus Bambang Bayu Bima Budi Cahyo Danang Dani Dedi Deni Dika Dimas Dodi Eko Fajar Farhan Fikri Galih Gilang Guntur Hadi Haris Hendra Heru Ilham Indra Irfan Iwan Jaka Joni Krisna Lukman Made Nanda Nyoman Panji Putra Rahmat Raka Rangga Rendi Reza Ridho Rizal Rizki Roni Satria Sigit Slamet Surya Taufik Teguh Tono Wahyu Wawan Wayan Wira Yoga Yudi Yusuf`),
    female: w(`Aisyah Amelia Anggun Anisa Ayu Bunga Citra Desi Devi Dewi Dian Dina Eka Endang Fitri Gita Hana Ika Indah Intan Ira Kartika Ketut Kirana Laras Lestari Lia Lina Maya Mega Melati Mira Nadia Nia Nina Novi Nurul Putri Rani Ratih Ratna Reni Retno Rina Rini Sari Sekar Shinta Sinta Siska Siti Sri Tari Tiara Tika Tina Utami Vina Wati Winda Wulan Yanti Yuli Yuni Zahra`),
    last: w(`Anggraini Basuki Batubara Damanik Darmawan Firmansyah Ginting Gunawan Hakim Handayani Harahap Hartono Hasibuan Hidayat Hutagalung Irawan Iskandar Kurniawan Kusuma Lesmana Lubis Mahendra Manurung Maulana Mulyadi Nasution Nugroho Pane Permadi Pradana Pramono Prasetyo Pratama Purnama Purnomo Rahardjo Rahayu Rahman Ramadhan Santoso Saputra Setiawan Siahaan Sihombing Simbolon Sinaga Siregar Sitorus Sulistyo Supriyadi Suryadi Susanto Sutanto Syahputra Tambunan Tanjung Triyono Utomo Wibisono Wibowo Wicaksono Wijaya Winata Yulianto Zulkarnain`),
  },
  en: {
    male: w(`Aaron Adam Alan Albert Alex Andrew Anthony Arthur Ben Blake Brandon Brian Caleb Cameron Carl Charles Chris Cole Colin Connor Daniel David Dean Dylan Edward Eli Eric Ethan Evan Finn Frank Gavin George Grant Harry Henry Ian Isaac Jack Jacob James Jason Joel John Jonah Joseph Joshua Kevin Kyle Leo Liam Logan Louis Lucas Luke Marcus Mark Martin Mason Matthew Max Michael Nathan Neil Noah Oliver Oscar Owen Patrick Paul Peter Philip Ray Robert Ryan Sam Scott Sean Simon Steven Theo Thomas Tyler Victor William`),
    female: w(`Abigail Alice Amanda Amber Amy Andrea Angela Anna Ava Beth Brooke Carla Caroline Catherine Chloe Claire Daisy Diana Eleanor Elena Eliza Ella Emily Emma Erin Eva Faith Fiona Freya Gemma Grace Hannah Harper Hazel Heather Helen Holly Isabel Ivy Jane Jenna Jessica Joan Julia Karen Kate Laura Lauren Leah Lily Lucy Lydia Maria Megan Mia Molly Naomi Natalie Nina Nora Olivia Paige Penny Rachel Rebecca Rose Ruby Ruth Sadie Sarah Sophie Stella Susan Tessa Vera Violet Wendy Zoe`),
    last: w(`Adams Allen Anderson Bailey Baker Barnes Bell Bennett Brooks Brown Butler Campbell Carter Clark Coleman Collins Cook Cooper Cox Davis Edwards Evans Fisher Foster Gibson Graham Gray Green Griffin Hall Harris Harrison Hayes Hill Howard Hughes Hunt Jackson Jenkins Johnson Jones Kelly King Lee Lewis Long Marshall Martin Mason Miller Mitchell Moore Morgan Morris Murphy Murray Nelson Palmer Parker Perry Phillips Porter Powell Price Reed Reynolds Richardson Roberts Robinson Rogers Ross Russell Sanders Scott Shaw Simmons Smith Spencer Stewart Taylor Thompson Turner Walker Ward Watson Webb West White Williams Wilson Wood Wright Young`),
  },
} as const;

export const ADJECTIVES = {
  id: w(`awan biru bulan bintang cerah ceria damai embun hening hijau hujan jenaka jingga kilat lincah lucu manis merah mungil nakal pagi pelangi perak ramah rimba santai senja sunyi tenang ungu`),
  en: w(`amber brave bright calm clever cosmic cozy crimson daring dreamy electric fuzzy gentle golden happy hidden icy jolly keen lucky lunar mellow mighty misty noble quick quiet rapid royal rusty shiny silent silver sleepy sly smooth snowy solar sunny swift tiny velvet vivid wandering wild witty`),
} as const;

export const NOUNS = {
  id: w(`badak bambu beruang cendrawasih durian elang garuda harimau kancil kapal karang kelapa kelinci kopi kucing kunang kura laut layang lumba macan mangga merak merpati musang naga ombak panda pinguin rubah rusa semut serigala singa tupai ubur zebra`),
  en: w(`acorn badger bear bison cactus comet coyote dolphin dragon eagle ember falcon fern fox gecko hawk heron ibex jaguar koala lemur lion lynx maple meteor moth narwhal orca otter owl panda panther pebble penguin phoenix pixel puffin quokka rabbit raven river robin rocket sparrow stone storm tiger turtle walrus willow wolf wombat`),
} as const;

export const PLACES = {
  id: {
    streets: w(`Merdeka Sudirman Diponegoro Melati Mawar Kenanga Anggrek Cempaka Flamboyan Kamboja Merpati Rajawali Garuda Mangga Rambutan Durian Cendana Mahoni Pahlawan Veteran Pemuda Pelajar Gajah_Mada Ahmad_Yani Kartini`).map(s => s.replace('_', ' ')),
    /** city, province, first two digits of postal codes in the area */
    cities: [
      ['Jakarta Selatan', 'DKI Jakarta', '12'], ['Bandung', 'Jawa Barat', '40'], ['Bogor', 'Jawa Barat', '16'], ['Bekasi', 'Jawa Barat', '17'], ['Semarang', 'Jawa Tengah', '50'],
      ['Surakarta', 'Jawa Tengah', '57'], ['Yogyakarta', 'DI Yogyakarta', '55'], ['Surabaya', 'Jawa Timur', '60'], ['Malang', 'Jawa Timur', '65'], ['Denpasar', 'Bali', '80'], ['Medan', 'Sumatera Utara', '20'],
      ['Padang', 'Sumatera Barat', '25'], ['Palembang', 'Sumatera Selatan', '30'], ['Pontianak', 'Kalimantan Barat', '78'], ['Balikpapan', 'Kalimantan Timur', '76'], ['Makassar', 'Sulawesi Selatan', '90'], ['Manado', 'Sulawesi Utara', '95'],
    ],
  },
  en: {
    streets: ['Main Street', 'Oak Avenue', 'Maple Street', 'Cedar Lane', 'Park Road', 'Pine Street', 'Elm Street', 'Lake Drive', 'Hill Road', 'River Road', 'Church Street', 'Mill Lane', 'Station Road', 'Sunset Boulevard', 'Willow Way', 'Birch Court', 'Meadow Drive', 'High Street'],
    /** city, state, first two digits of ZIP codes in the area */
    cities: [
      ['Austin', 'TX', '78'], ['Boston', 'MA', '02'], ['Chicago', 'IL', '60'], ['Columbus', 'OH', '43'], ['Denver', 'CO', '80'], ['Madison', 'WI', '53'], ['Nashville', 'TN', '37'],
      ['Portland', 'OR', '97'], ['Raleigh', 'NC', '27'], ['Sacramento', 'CA', '95'], ['Seattle', 'WA', '98'], ['Tucson', 'AZ', '85'],
    ],
  },
} as const;
