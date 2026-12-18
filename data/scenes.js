// Verified local photographic assets and muted excerpts of natural footage.
const verifiedPhotos = [
  {"id": "jade-sea", "label": "Vịnh Hạ Long", "page": "https://commons.wikimedia.org/wiki/File:Ha_Long_Bay_in_2019.jpg", "author": "Taewangkorea", "license": "CC BY-SA 4.0", "mode": 3, "position": "60% 49%", "warm": [220, 230, 197], "cool": [33, 101, 97], "asset": "assets/media/jade-sea.webp", "thumb": "assets/media/jade-sea-thumb.webp", "url": "https://upload.wikimedia.org/wikipedia/commons/7/79/Ha_Long_Bay_in_2019.jpg"},
  {
    "id": "coastal-sunset",
    "label": "Chiều hồng trên biển",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Sunset_near_ocean_with_pink_and_purple_sky.jpg/1280px-Sunset_near_ocean_with_pink_and_purple_sky.jpg",
    "author": "Joshchamas",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Sunset_near_ocean_with_pink_and_purple_sky.jpg",
    "mode": 2,
    "position": "65% 49%",
    "warm": [
      255,
      181,
      146
    ],
    "cool": [
      83,
      65,
      117
    ],
    "asset": "assets/media/coastal-sunset.webp",
    "thumb": "assets/media/coastal-sunset-thumb.webp"
  },
  {
    "id": "tx-night",
    "label": "Đêm trăng trên biển",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Moonlight_Over_The_Sea_%28223535943%29.jpeg/1280px-Moonlight_Over_The_Sea_%28223535943%29.jpeg",
    "author": "Wolfgang Weber",
    "license": "CC BY 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Moonlight_Over_The_Sea_(223535943).jpeg",
    "mode": 4,
    "position": "62% 50%",
    "warm": [
      170,
      192,
      242
    ],
    "cool": [
      24,
      39,
      91
    ],
    "asset": "assets/media/tx-night.webp",
    "thumb": "assets/media/tx-night-thumb.webp"
  },
  {
    "id": "tx-cliffs",
    "label": "Mây phớt hồng",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Pink_clouds_panorama.jpg/1280px-Pink_clouds_panorama.jpg",
    "author": "W.carter",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Pink_clouds_panorama.jpg",
    "mode": 5,
    "position": "62% 50%",
    "warm": [
      249,
      210,
      175
    ],
    "cool": [
      68,
      95,
      128
    ],
    "asset": "assets/media/tx-cliffs.webp",
    "thumb": "assets/media/tx-cliffs-thumb.webp"
  },
  {
    "id": "alpine-ocean",
    "label": "Ánh chiều Dolomites",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Baita_Segantini_and_Dolomites_-_Sunset_Glow.jpg/1280px-Baita_Segantini_and_Dolomites_-_Sunset_Glow.jpg",
    "author": "Eric Kilby",
    "license": "CC BY-SA 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Baita_Segantini_and_Dolomites_-_Sunset_Glow.jpg",
    "mode": 6,
    "position": "62% 43%",
    "warm": [
      255,
      195,
      144
    ],
    "cool": [
      57,
      88,
      129
    ],
    "asset": "assets/media/alpine-ocean.webp",
    "thumb": "assets/media/alpine-ocean-thumb.webp"
  },
  {
    "id": "ocean-of-clouds",
    "label": "Biển mây Langtang",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Langtang_and_sea_of_clouds.jpg/1280px-Langtang_and_sea_of_clouds.jpg",
    "author": "Sangyam adventurer",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Langtang_and_sea_of_clouds.jpg",
    "mode": 7,
    "position": "72% 50%",
    "warm": [
      220,
      225,
      245
    ],
    "cool": [
      55,
      82,
      128
    ],
    "asset": "assets/media/ocean-of-clouds.webp",
    "thumb": "assets/media/ocean-of-clouds-thumb.webp"
  },
  {
    "id": "twilight-memories",
    "label": "Chạng vạng Glacier",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Mountain_Landscape_at_Sunset_-_Flickr_-_GlacierNPS.jpg/1280px-Mountain_Landscape_at_Sunset_-_Flickr_-_GlacierNPS.jpg",
    "author": "GlacierNPS",
    "license": "Public domain",
    "page": "https://commons.wikimedia.org/wiki/File:Mountain_Landscape_at_Sunset_-_Flickr_-_GlacierNPS.jpg",
    "mode": 8,
    "position": "64% 42%",
    "warm": [
      223,
      171,
      133
    ],
    "cool": [
      40,
      58,
      110
    ],
    "asset": "assets/media/twilight-memories.webp",
    "thumb": "assets/media/twilight-memories-thumb.webp"
  },
  {
    "id": "silver-morning",
    "label": "Bình minh trên mây",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Sunset_in_the_mountain.jpg/1280px-Sunset_in_the_mountain.jpg",
    "author": "Opmar15",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Sunset_in_the_mountain.jpg",
    "mode": 9,
    "position": "53% 46%",
    "warm": [
      255,
      221,
      155
    ],
    "cool": [
      83,
      88,
      126
    ],
    "asset": "assets/media/silver-morning.webp",
    "thumb": "assets/media/silver-morning-thumb.webp"
  }
];
const verifiedFilms = [
  {
    "id": "shore",
    "label": "Bờ Nam · Sóng tràn bờ",
    "file": "DJI_0147_Soothing_South_Coast_Waves.webm",
    "credit": "The No Nonsense Group · CC BY-SA 4.0",
    "scene": "champagne-surf",
    "source": "https://upload.wikimedia.org/wikipedia/commons/7/7d/DJI_0147_Soothing_South_Coast_Waves.webm",
    "url": "assets/media/shore.webm",
    "poster": "assets/media/shore-poster.webp",
    "start": 7.85,
    "seconds": 9.25,
    "endpointRmse": 24.93
  },
  {
    "id": "sunset",
    "label": "Mazatlán · Hoàng hôn",
    "file": "Atardecer_mzt.webm",
    "credit": "Williams Osuna · CC BY-SA 4.0",
    "scene": "coastal-sunset",
    "source": "https://upload.wikimedia.org/wikipedia/commons/f/f4/Atardecer_mzt.webm",
    "url": "assets/media/sunset.webm",
    "poster": "assets/media/sunset-poster.webp",
    "start": 12.25,
    "seconds": 9.25,
    "endpointRmse": 9.96
  },
  {
    "id": "aerial",
    "label": "Manly · Từ trên cao",
    "file": "Overhead_view_of_waves_on_the_shore.webm",
    "credit": "MGA Photography · CC BY 3.0",
    "scene": "crystal-surf",
    "source": "https://upload.wikimedia.org/wikipedia/commons/c/c7/Overhead_view_of_waves_on_the_shore.webm",
    "url": "assets/media/aerial.webm",
    "poster": "assets/media/aerial-poster.webp",
    "start": 8.5,
    "seconds": 9.0,
    "endpointRmse": 17.91
  },
  {
    "id": "rocks",
    "label": "Kalaloch · Chiều trên bờ đá",
    "file": "Waves_crashing_on_rocks_off_Beach_4,_Kalaloch_Beach,_Washington_01.webm",
    "credit": "Joe Mabel · CC BY-SA 4.0",
    "scene": "tx-cliffs",
    "source": "https://upload.wikimedia.org/wikipedia/commons/2/24/Waves_crashing_on_rocks_off_Beach_4%2C_Kalaloch_Beach%2C_Washington_01.webm",
    "url": "assets/media/rocks.webm",
    "poster": "assets/media/rocks-poster.webp",
    "start": 23.0,
    "seconds": 10.25,
    "endpointRmse": 9.43
  },
  {
    "id": "seaside",
    "label": "Seaside · Sương ven biển",
    "file": "Seaside_Beach_-_October_2022_-_Sarah_Stierch_04.webm",
    "credit": "Sarah Stierch · CC BY 4.0",
    "scene": "silver-morning",
    "tone": "day",
    "warm": [232, 231, 219],
    "cool": [82, 103, 127],
    "source": "https://upload.wikimedia.org/wikipedia/commons/c/cc/Seaside_Beach_-_October_2022_-_Sarah_Stierch_04.webm",
    "url": "assets/media/seaside.webm",
    "poster": "assets/media/seaside-poster.webp"
  },
  {
    "id": "billudden",
    "label": "Billudden · Triều trên bãi sỏi",
    "file": "Naturschutzgebiet_Billudden_lub_2025-07-14_mov02.webm",
    "credit": "Lukas Beck · CC BY 4.0",
    "scene": "silver-morning",
    "tone": "day",
    "warm": [218, 210, 188],
    "cool": [68, 99, 114],
    "source": "https://upload.wikimedia.org/wikipedia/commons/a/aa/Naturschutzgebiet_Billudden_lub_2025-07-14_mov02.webm",
    "url": "assets/media/billudden.webm",
    "poster": "assets/media/billudden-poster.webp"
  }
];
