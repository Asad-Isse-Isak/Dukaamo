import { createHash } from 'node:crypto';
import {
  BusinessType,
  MediaAccessMode,
  MediaAssetStatus,
  MediaPurpose,
  MediaResourceType,
  ProductStatus,
  RoleScope,
  UserAccountType,
  UserStatus,
  VerificationStatus,
  type PrismaClient,
} from '@prisma/client';
import { hashPassword } from '../src/auth/crypto.util';
import { mark } from './seed-progress';

const IMAGE_ENDPOINT = 'https://coresg-normal.trae.ai/api/ide/v1/text_to_image';
const CLOUDINARY_UPLOAD_BASE = 'https://api.cloudinary.com/v1_1';

type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

type ImageSize = 'square' | 'square_hd' | 'landscape_16_9' | 'landscape_4_3' | 'portrait_4_3';

type ProductSeed = {
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  categorySlug: string;
  brandSlug?: string;
  retailPrice?: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  stockQty: number;
  isFeatured?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  tags?: string[];
  imagePrompt: string;
};

type StoreSeed = {
  slug: string;
  displayName: string;
  legalName: string;
  businessType: BusinessType;
  region: string;
  city: string;
  district?: string;
  addressLine: string;
  tagline: string;
  description: string;
  cuisineType?: string;
  minOrderUsd?: number;
  contactPhone: string;
  ownerEmail: string;
  ownerName: string;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  logoPrompt: string;
  bannerPrompt: string;
  products: ProductSeed[];
};

const STORES: StoreSeed[] = [
  {
    slug: 'hodan-fresh-market',
    displayName: 'Hodan Fresh Market',
    legalName: 'Hodan Fresh Market LLC',
    businessType: BusinessType.RETAIL_SHOP,
    region: 'Banadir',
    city: 'Mogadishu',
    district: 'Hodan',
    addressLine: 'Makka Al Mukarama Road, Hodan District',
    tagline: 'Daily groceries & household essentials',
    description:
      'Your neighbourhood grocery in Hodan. Fresh staples, cooking essentials and household goods at everyday retail prices, with bulk discounts for restaurants and caterers.',
    contactPhone: '+252615001101',
    ownerEmail: 'hodan.market@dukaamo.so',
    ownerName: 'Amina Yusuf',
    supportsRetail: true,
    supportsWholesale: true,
    logoPrompt:
      'flat modern grocery store logo badge, green emerald color, basket and leaf icon, clean minimal vector, white background',
    bannerPrompt:
      'bright modern grocery store interior aisle with neatly stacked rice bags and cooking oil, emerald and white palette, photorealistic wide banner',
    products: [
      {
        slug: 'premium-basmati-rice-25kg',
        name: 'Premium Basmati Rice 25kg',
        shortDescription: 'Long-grain aromatic rice, 25kg sack',
        description: 'Premium long-grain basmati rice packed in a 25kg sack. Ideal for restaurants, caterers and family households.',
        categorySlug: 'rice-and-grains',
        brandSlug: 'banadir-foods',
        retailPrice: 42,
        wholesalePrice: 36,
        wholesaleMinQty: 10,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 480,
        isFeatured: true,
        ratingAvg: 4.7,
        ratingCount: 128,
        tags: ['staple', 'bulk'],
        imagePrompt: 'stacked 25kg rice sacks in a clean grocery warehouse, warm lighting, photorealistic product shot',
      },
      {
        slug: 'sunflower-cooking-oil-20l',
        name: 'Sunflower Cooking Oil 20L',
        shortDescription: 'Refined sunflower oil, 20 litre jerrycan',
        description: 'Refined sunflower cooking oil in a 20 litre jerrycan. Light taste, high smoke point, perfect for busy kitchens.',
        categorySlug: 'cooking-oil-and-ghee',
        brandSlug: 'juba-trading',
        retailPrice: 28,
        wholesalePrice: 24.5,
        wholesaleMinQty: 8,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 260,
        isFeatured: true,
        ratingAvg: 4.5,
        ratingCount: 74,
        imagePrompt: 'large 20 litre cooking oil jerrycans lined up, golden oil, grocery shelf, photorealistic',
      },
      {
        slug: 'white-sugar-50kg',
        name: 'Refined White Sugar 50kg',
        shortDescription: 'Fine grain white sugar, 50kg bag',
        description: 'Refined white sugar in a 50kg sack, double food-grade lining for safe storage.',
        categorySlug: 'sugar-and-spices',
        brandSlug: 'banadir-foods',
        retailPrice: 38,
        wholesalePrice: 33,
        wholesaleMinQty: 10,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 320,
        ratingAvg: 4.3,
        ratingCount: 41,
        imagePrompt: 'white sugar sack bag stacked in warehouse, close up, clean commercial product photo',
      },
      {
        slug: 'wheat-flour-50kg',
        name: 'Wheat Flour 50kg',
        shortDescription: 'All-purpose baking flour, 50kg bag',
        description: 'High quality all-purpose wheat flour in a 50kg bag for bakeries and households.',
        categorySlug: 'flour-and-baking',
        brandSlug: 'hargeisa-mills',
        retailPrice: 34,
        wholesalePrice: 29.5,
        wholesaleMinQty: 12,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 410,
        ratingAvg: 4.4,
        ratingCount: 57,
        imagePrompt: 'wheat flour sack with wheat grains beside it, bakery setting, photorealistic',
      },
      {
        slug: 'spaghetti-carton-20pack',
        name: 'Spaghetti Pasta (Carton of 20)',
        shortDescription: 'Durum wheat spaghetti, 500g x 20',
        description: 'Durum wheat spaghetti sticks, carton of twenty 500g packs. Store favourite for quick meals.',
        categorySlug: 'flour-and-baking',
        brandSlug: 'shabelle-imports',
        retailPrice: 18,
        wholesalePrice: 15,
        wholesaleMinQty: 6,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 540,
        ratingAvg: 4.2,
        ratingCount: 33,
        imagePrompt: 'carton of spaghetti pasta boxes open with bundles of spaghetti, clean product photo',
      },
    ],
  },
  {
    slug: 'bakara-wholesale-depot',
    displayName: 'Bakara Wholesale Depot',
    legalName: 'Bakara Trading Company',
    businessType: BusinessType.WHOLESALER,
    region: 'Banadir',
    city: 'Mogadishu',
    district: 'Hamar Weyne',
    addressLine: 'Bakara Market, Main Depot Street',
    tagline: 'Bulk beverages & provisions for resellers',
    description:
      'Mogadishu’s trusted wholesale depot for beverages, water and provisions. Container pricing, minimum order quantities and reliable nationwide distribution.',
    contactPhone: '+252615001102',
    ownerEmail: 'bakara.depot@dukaamo.so',
    ownerName: 'Mohamed Ali',
    supportsRetail: false,
    supportsWholesale: true,
    logoPrompt:
      'flat modern wholesale depot logo, warehouse box and arrow icon, emerald green, minimal vector, white background',
    bannerPrompt:
      'large wholesale warehouse with pallets of bottled water and soda cartons, forklift, bright industrial lighting, wide banner',
    products: [
      {
        slug: 'mineral-water-carton-12x1-5l',
        name: 'Mineral Water (Carton of 12 x 1.5L)',
        shortDescription: 'Purified mineral water, 1.5L x 12',
        description: 'Purified mineral water bottles packed 12 per carton. Pallet discounts available for resellers.',
        categorySlug: 'soft-drinks-and-water',
        brandSlug: 'shabelle-imports',
        retailPrice: 6.5,
        wholesalePrice: 5.2,
        wholesaleMinQty: 40,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 3200,
        isFeatured: true,
        ratingAvg: 4.6,
        ratingCount: 96,
        imagePrompt: 'stacked cartons of bottled mineral water in wholesale warehouse, photorealistic',
      },
      {
        slug: 'assorted-soda-crate-24',
        name: 'Assorted Soda (Crate of 24)',
        shortDescription: 'Mixed flavour soda crate, 330ml x 24',
        description: 'Assorted carbonated soft drinks, 330ml cans, crate of 24. Ideal for shops, events and kiosks.',
        categorySlug: 'soft-drinks-and-water',
        retailPrice: 9,
        wholesalePrice: 7.4,
        wholesaleMinQty: 30,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 1850,
        isFeatured: true,
        ratingAvg: 4.4,
        ratingCount: 62,
        imagePrompt: 'crates of colorful soda cans stacked in warehouse, bright lighting, photorealistic',
      },
      {
        slug: 'black-tea-500g-carton',
        name: 'Black Tea 500g (Carton of 24)',
        shortDescription: 'Loose-leaf black tea, 500g x 24',
        description: 'Strong Somali-style loose black tea, 500g packs, carton of 24 for resale.',
        categorySlug: 'tea-and-coffee',
        brandSlug: 'juba-trading',
        retailPrice: 32,
        wholesalePrice: 26,
        wholesaleMinQty: 15,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 720,
        ratingAvg: 4.5,
        ratingCount: 38,
        imagePrompt: 'cartons of black tea packets with loose tea leaves, warehouse product photo',
      },
      {
        slug: 'ground-coffee-1kg-carton',
        name: 'Ground Coffee 1kg (Carton of 12)',
        shortDescription: 'Roasted ground coffee, 1kg x 12',
        description: 'Freshly roasted and ground arabica coffee, 1kg packs, carton of 12.',
        categorySlug: 'tea-and-coffee',
        brandSlug: 'shabelle-imports',
        retailPrice: 44,
        wholesalePrice: 37,
        wholesaleMinQty: 12,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 480,
        ratingAvg: 4.6,
        ratingCount: 27,
        imagePrompt: 'bags of roasted ground coffee with coffee beans, warm tone, product photography',
      },
      {
        slug: 'mango-juice-carton-24',
        name: 'Mango Juice Nectar (Carton of 24)',
        shortDescription: 'Mango nectar 1L x 24',
        description: 'Sweet mango juice nectar, 1 litre tetra packs, carton of 24 for retail resale.',
        categorySlug: 'juices',
        retailPrice: 21,
        wholesalePrice: 17.5,
        wholesaleMinQty: 20,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 960,
        ratingAvg: 4.3,
        ratingCount: 44,
        imagePrompt: 'cartons of mango juice tetra packs with fresh mangoes, bright product photo',
      },
    ],
  },
  {
    slug: 'shabelle-electronics',
    displayName: 'Shabelle Electronics',
    legalName: 'Shabelle Electronics & Solar Ltd',
    businessType: BusinessType.RETAIL_SHOP,
    region: 'Banadir',
    city: 'Mogadishu',
    district: 'Wadajir',
    addressLine: 'Wadajir Business Center, Shop 12',
    tagline: 'Phones, power & solar for every home',
    description:
      'Authorised retailer of mobile phones, accessories, power banks and solar home systems. Genuine products with manufacturer warranty.',
    contactPhone: '+252615001103',
    ownerEmail: 'shabelle.electronics@dukaamo.so',
    ownerName: 'Hassan Omar',
    supportsRetail: true,
    supportsWholesale: false,
    logoPrompt:
      'flat modern electronics shop logo, smartphone and lightning bolt icon, emerald green, minimal vector, white background',
    bannerPrompt:
      'modern electronics shop display with smartphones, power banks and solar panels, emerald accents, wide banner, photorealistic',
    products: [
      {
        slug: 'solar-home-system-300w',
        name: 'Solar Home System 300W',
        shortDescription: '300W panel + battery + inverter kit',
        description: 'Complete solar home system: 300W mono panel, 200Ah battery and pure sine inverter. Includes installation guide.',
        categorySlug: 'solar-and-power',
        brandSlug: 'mogadishu-solar',
        retailPrice: 320,
        wholesalePrice: 285,
        wholesaleMinQty: 5,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 42,
        isFeatured: true,
        ratingAvg: 4.8,
        ratingCount: 54,
        imagePrompt: 'solar panel home system with battery and inverter on white background, photorealistic product shot',
      },
      {
        slug: 'portable-power-bank-20000mah',
        name: 'Portable Power Bank 20000mAh',
        shortDescription: 'Fast-charge dual USB power bank',
        description: '20000mAh power bank with dual USB and USB-C fast charging. Charges a phone up to five times.',
        categorySlug: 'phone-accessories',
        retailPrice: 24,
        wholesalePrice: 19,
        wholesaleMinQty: 20,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 310,
        isFeatured: true,
        ratingAvg: 4.5,
        ratingCount: 89,
        imagePrompt: 'black portable power bank with USB ports on white background, clean product photo',
      },
      {
        slug: 'wireless-bluetooth-headphones',
        name: 'Wireless Bluetooth Headphones',
        shortDescription: 'Over-ear Bluetooth 5.3 headphones',
        description: 'Over-ear wireless headphones with Bluetooth 5.3, 40-hour battery and built-in microphone.',
        categorySlug: 'phone-accessories',
        retailPrice: 39,
        wholesalePrice: 32,
        wholesaleMinQty: 15,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 165,
        ratingAvg: 4.4,
        ratingCount: 61,
        imagePrompt: 'modern over-ear wireless headphones on white background, studio product photography',
      },
      {
        slug: 'smartphone-128gb',
        name: '4G Smartphone 128GB',
        shortDescription: '6.6" display, 128GB, dual SIM',
        description: 'Unlocked 4G smartphone with a 6.6 inch HD display, 128GB storage, dual SIM and 5000mAh battery.',
        categorySlug: 'mobile-phones',
        retailPrice: 149,
        wholesalePrice: 132,
        wholesaleMinQty: 10,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 88,
        isFeatured: true,
        ratingAvg: 4.3,
        ratingCount: 47,
        imagePrompt: 'modern black 4G smartphone front and back on white background, clean product shot',
      },
      {
        slug: 'led-bulb-12w-pack-10',
        name: 'LED Bulb 12W (Pack of 10)',
        shortDescription: 'Energy-saving E27 LED bulbs',
        description: '12W energy-saving E27 LED bulbs, pack of ten. Long life and bright, cool white output.',
        categorySlug: 'solar-and-power',
        retailPrice: 16,
        wholesalePrice: 12.5,
        wholesaleMinQty: 25,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 640,
        ratingAvg: 4.2,
        ratingCount: 30,
        imagePrompt: 'pack of white LED light bulbs on white background, product photography',
      },
    ],
  },
  {
    slug: 'juba-home-living',
    displayName: 'Juba Home & Living',
    legalName: 'Juba Home & Living Trading',
    businessType: BusinessType.MULTI_CHANNEL,
    region: 'Lower Juba',
    city: 'Kismayo',
    district: 'Calanley',
    addressLine: 'Kismayo Main Market, Block C',
    tagline: 'Homeware, cleaning & kitchen essentials',
    description:
      'Retail and bulk supplier of homeware, kitchenware and cleaning products across the Jubaland region.',
    contactPhone: '+252615001104',
    ownerEmail: 'juba.home@dukaamo.so',
    ownerName: 'Fatuma Abdi',
    supportsRetail: true,
    supportsWholesale: true,
    logoPrompt:
      'flat modern home and living store logo, house with cooking pot icon, emerald green, minimal vector, white background',
    bannerPrompt:
      'modern homeware store interior with kitchenware and cleaning products on shelves, warm emerald accents, wide banner',
    products: [
      {
        slug: 'multi-surface-detergent-5l',
        name: 'Multi-Surface Detergent 5L',
        shortDescription: 'Concentrated floor & surface cleaner',
        description: 'Concentrated multi-surface detergent, 5 litre jerrycan. Fresh lemon scent, safe for all floors.',
        categorySlug: 'detergents',
        retailPrice: 12,
        wholesalePrice: 9.5,
        wholesaleMinQty: 20,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 520,
        isFeatured: true,
        ratingAvg: 4.4,
        ratingCount: 52,
        imagePrompt: 'large 5 litre detergent jerrycan with lemon graphic, clean product photo',
      },
      {
        slug: 'stainless-steel-cookware-set',
        name: 'Stainless Steel Cookware Set (7pc)',
        shortDescription: '7-piece pots and pans set',
        description: 'Durable 7-piece stainless steel cookware set with tempered glass lids. Suitable for all stovetops.',
        categorySlug: 'kitchenware',
        retailPrice: 58,
        wholesalePrice: 47,
        wholesaleMinQty: 8,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 140,
        isFeatured: true,
        ratingAvg: 4.6,
        ratingCount: 36,
        imagePrompt: 'stainless steel cookware pots and pans set on white background, product photography',
      },
      {
        slug: 'water-dispenser-20l',
        name: 'Manual Water Dispenser 20L',
        shortDescription: 'Counter-top bottle water pump',
        description: 'Counter-top manual water dispenser that fits standard 20 litre bottles. No electricity required.',
        categorySlug: 'kitchenware',
        retailPrice: 14,
        wholesalePrice: 11,
        wholesaleMinQty: 15,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 260,
        ratingAvg: 4.1,
        ratingCount: 22,
        imagePrompt: 'manual water dispenser pump on a 20 litre bottle, white background, product photo',
      },
      {
        slug: 'food-storage-containers-set',
        name: 'Airtight Food Storage Containers (Set of 6)',
        shortDescription: 'Stackable airtight containers',
        description: 'Set of six stackable airtight food storage containers with clip-lock lids. BPA free.',
        categorySlug: 'kitchenware',
        retailPrice: 19,
        wholesalePrice: 15,
        wholesaleMinQty: 12,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 300,
        ratingAvg: 4.3,
        ratingCount: 28,
        imagePrompt: 'set of airtight food storage containers with colorful lids, white background product photo',
      },
      {
        slug: 'heavy-duty-cleaning-mop',
        name: 'Heavy-Duty Spin Mop',
        shortDescription: 'Spin mop with bucket and wringer',
        description: 'Heavy-duty 360 spin mop with bucket and foot-pedal wringer. Microfibre head included.',
        categorySlug: 'detergents',
        retailPrice: 22,
        wholesalePrice: 17.5,
        wholesaleMinQty: 10,
        supportsRetail: true,
        supportsWholesale: true,
        stockQty: 190,
        ratingAvg: 4.2,
        ratingCount: 19,
        imagePrompt: 'spin mop with bucket and wringer on white background, product photography',
      },
    ],
  },
  {
    slug: 'hargeisa-textiles-traders',
    displayName: 'Hargeisa Textiles Traders',
    legalName: 'Hargeisa Textiles Trading Company',
    businessType: BusinessType.WHOLESALER,
    region: 'Maroodi Jeex',
    city: 'Hargeisa',
    district: 'Ahmed Dhagah',
    addressLine: 'Hargeisa Central Market, Textile Row',
    tagline: 'Wholesale fabrics & readymade garments',
    description:
      'Wholesale supplier of fabrics and readymade clothing. Bulk cartons, bale pricing and container loads for retailers across Somaliland.',
    contactPhone: '+252615001105',
    ownerEmail: 'hargeisa.textiles@dukaamo.so',
    ownerName: 'Khadija Warsame',
    supportsRetail: false,
    supportsWholesale: true,
    logoPrompt:
      'flat modern textile wholesale logo, folded fabric and needle icon, emerald green, minimal vector, white background',
    bannerPrompt:
      'colorful fabric rolls and clothing bales in a wholesale textile warehouse, wide banner, photorealistic',
    products: [
      {
        slug: 'mens-cotton-shirts-carton-24',
        name: "Men's Cotton Shirts (Carton of 24)",
        shortDescription: 'Assorted sizes, carton of 24',
        description: "Assorted men's cotton shirts, mixed sizes, carton of 24 for retail resale.",
        categorySlug: 'mens-clothing',
        retailPrice: 96,
        wholesalePrice: 78,
        wholesaleMinQty: 10,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 240,
        isFeatured: true,
        ratingAvg: 4.4,
        ratingCount: 33,
        imagePrompt: 'stack of folded mens cotton shirts in assorted colors, wholesale carton, photorealistic',
      },
      {
        slug: 'womens-dirac-fabric-roll',
        name: "Women's Dirac Fabric Roll (20m)",
        shortDescription: 'Premium printed dirac, 20 metres',
        description: "Premium printed dirac fabric on a 20 metre roll. Soft, breathable and colour-fast.",
        categorySlug: 'fabrics',
        retailPrice: 54,
        wholesalePrice: 44,
        wholesaleMinQty: 8,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 180,
        isFeatured: true,
        ratingAvg: 4.7,
        ratingCount: 25,
        imagePrompt: 'rolls of colorful printed dirac fabric on display, textile market, photorealistic',
      },
      {
        slug: 'plain-tshirts-carton-50',
        name: 'Plain T-Shirts (Carton of 50)',
        shortDescription: 'Mixed colour tee carton of 50',
        description: 'Plain cotton t-shirts, mixed colours and sizes, carton of 50 for resale.',
        categorySlug: 'mens-clothing',
        retailPrice: 110,
        wholesalePrice: 88,
        wholesaleMinQty: 5,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 300,
        ratingAvg: 4.2,
        ratingCount: 21,
        imagePrompt: 'carton of plain t-shirts in mixed colors stacked, wholesale product photo',
      },
      {
        slug: 'denim-jeans-bale',
        name: 'Denim Jeans Bale (50 pcs)',
        shortDescription: 'Assorted denim bale, 50 pieces',
        description: 'Assorted denim jeans, mixed waist sizes, bale of 50 pieces. Great resale margin.',
        categorySlug: 'mens-clothing',
        retailPrice: 240,
        wholesalePrice: 195,
        wholesaleMinQty: 4,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 96,
        ratingAvg: 4.3,
        ratingCount: 17,
        imagePrompt: 'bale of folded denim jeans stacked, wholesale textile warehouse, photorealistic',
      },
      {
        slug: 'assorted-cotton-fabric-roll',
        name: 'Assorted Cotton Fabric (Roll)',
        shortDescription: 'Solid and printed cotton, 50m roll',
        description: 'Assorted solid and printed cotton fabric on a 50 metre roll, perfect for tailoring businesses.',
        categorySlug: 'fabrics',
        retailPrice: 88,
        wholesalePrice: 71,
        wholesaleMinQty: 6,
        supportsRetail: false,
        supportsWholesale: true,
        stockQty: 130,
        ratingAvg: 4.5,
        ratingCount: 23,
        imagePrompt: 'large rolls of assorted cotton fabric stacked in warehouse, photorealistic',
      },
    ],
  },
  {
    slug: 'laas-geel-kitchen',
    displayName: 'Laas Geel Kitchen',
    legalName: 'Laas Geel Restaurant & Catering',
    businessType: BusinessType.RESTAURANT,
    region: 'Maroodi Jeex',
    city: 'Hargeisa',
    district: 'Jigjiga Yar',
    addressLine: 'Jigjiga Yar Road, Opposite Laas Geel Park',
    tagline: 'Authentic Somali home cooking & catering',
    description:
      'Family restaurant serving authentic Somali dishes — rice, suqaar, grilled meats and fresh juices. Catering available for events.',
    cuisineType: 'Somali & East African',
    minOrderUsd: 5,
    contactPhone: '+252615001106',
    ownerEmail: 'laas.geel.kitchen@dukaamo.so',
    ownerName: 'Abdirahman Farah',
    supportsRetail: true,
    supportsWholesale: false,
    logoPrompt:
      'flat modern somali restaurant logo, plate with steam and fork icon, emerald green, minimal vector, white background',
    bannerPrompt:
      'warm somali restaurant table with platters of spiced rice and grilled meat, inviting lighting, wide banner, photorealistic',
    products: [
      {
        slug: 'somali-lamb-rice-platter',
        name: 'Somali Lamb Rice Platter',
        shortDescription: 'Spiced rice with tender lamb',
        description: 'Fragrant bariis iskukaris with slow-cooked tender lamb shanks and salad.',
        categorySlug: 'rice-and-grains',
        retailPrice: 12,
        supportsRetail: true,
        supportsWholesale: false,
        stockQty: 60,
        isFeatured: true,
        ratingAvg: 4.8,
        ratingCount: 142,
        imagePrompt: 'platter of somali spiced rice with lamb shank, top view, restaurant food photography',
      },
      {
        slug: 'chicken-suqaar',
        name: 'Chicken Suqaar',
        shortDescription: 'Sautéed spiced chicken cubes',
        description: 'Diced chicken sautéed with peppers, onions and Somali spices, served with bread or rice.',
        categorySlug: 'rice-and-grains',
        retailPrice: 9,
        supportsRetail: true,
        supportsWholesale: false,
        stockQty: 75,
        isFeatured: true,
        ratingAvg: 4.6,
        ratingCount: 98,
        imagePrompt: 'bowl of somali chicken suqaar with peppers, close up, food photography',
      },
      {
        slug: 'camel-meat-grill',
        name: 'Grilled Camel Meat',
        shortDescription: 'Charcoal-grilled camel steak',
        description: 'Marinated camel meat grilled over charcoal, served with rice and salad.',
        categorySlug: 'rice-and-grains',
        retailPrice: 15,
        supportsRetail: true,
        supportsWholesale: false,
        stockQty: 40,
        ratingAvg: 4.7,
        ratingCount: 64,
        imagePrompt: 'charcoal grilled camel meat steak on a plate, rustic food photography',
      },
      {
        slug: 'malawah-breakfast',
        name: 'Malawah Breakfast Plate',
        shortDescription: 'Sweet crepes with honey & tea',
        description: 'Somali-style malawah crepes served with honey, butter and sweet spiced tea.',
        categorySlug: 'flour-and-baking',
        retailPrice: 6,
        supportsRetail: true,
        supportsWholesale: false,
        stockQty: 90,
        ratingAvg: 4.5,
        ratingCount: 51,
        imagePrompt: 'stack of somali malawah crepes with honey drizzle and tea, breakfast food photography',
      },
      {
        slug: 'fresh-mango-avocado-juice',
        name: 'Fresh Mango & Avocado Juice',
        shortDescription: 'Blended seasonal fresh juice',
        description: 'Thick blended mango and avocado juice, freshly made to order.',
        categorySlug: 'juices',
        retailPrice: 4,
        supportsRetail: true,
        supportsWholesale: false,
        stockQty: 120,
        ratingAvg: 4.7,
        ratingCount: 88,
        imagePrompt: 'glass of fresh blended mango avocado juice with fruit slices, food photography',
      },
    ],
  },
];

function requireCloudinaryConfig(): CloudinaryConfig {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY ?? '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET ?? '').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)');
  }
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join('&');
  return createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

async function fetchGeneratedImage(prompt: string, size: ImageSize): Promise<Buffer> {
  const url = `${IMAGE_ENDPOINT}?prompt=${encodeURIComponent(prompt)}&image_size=${size}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`Image generation failed with status ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error('Image generation returned an empty payload');
  }
  return buffer;
}

type CloudinaryUploadResult = {
  version: number;
  format: string;
  bytes: number;
  width: number;
  height: number;
};

async function uploadImageToCloudinary(
  config: CloudinaryConfig,
  buffer: Buffer,
  folder: string,
  publicId: string,
): Promise<CloudinaryUploadResult> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    { folder, public_id: publicId, timestamp, type: 'upload' },
    config.apiSecret,
  );

  const form = new FormData();
  form.append('file', `data:image/jpeg;base64,${buffer.toString('base64')}`);
  form.append('api_key', config.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('type', 'upload');
  form.append('signature', signature);

  const response = await fetch(`${CLOUDINARY_UPLOAD_BASE}/${encodeURIComponent(config.cloudName)}/image/upload`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) {
    throw new Error(`Cloudinary upload failed with status ${response.status}: ${await response.text()}`);
  }
  const payload = (await response.json()) as CloudinaryUploadResult;
  return payload;
}

function buildPublicUrl(config: CloudinaryConfig, publicId: string, version: number): string {
  return `https://res.cloudinary.com/${config.cloudName}/image/upload/f_auto,q_auto/v${version}/${publicId}`;
}

const mediaStats = { uploaded: 0, fallback: 0, reused: 0 };
// Set once Cloudinary rejects an upload (e.g. API key without the "create" permission). All
// subsequent assets then skip the fetch+upload round trip and use the stable generated-image URL.
let cloudinaryBlocked = false;

function generatedImageUrl(prompt: string, size: ImageSize): string {
  return `${IMAGE_ENDPOINT}?prompt=${encodeURIComponent(prompt)}&image_size=${encodeURIComponent(size)}`;
}

async function ensureMediaAsset(
  prisma: PrismaClient,
  config: CloudinaryConfig,
  params: {
    ownerUserId: string;
    businessId: string;
    purpose: MediaPurpose;
    folder: string;
    publicId: string;
    prompt: string;
    size: ImageSize;
  },
): Promise<string> {
  const assetKey = `${params.folder}/${params.publicId}`;
  const fullPublicId = `${params.folder}/${params.publicId}`;

  const existing = await prisma.mediaAsset.findUnique({ where: { assetKey } });
  if (existing?.secureUrl && existing.status === MediaAssetStatus.READY) {
    mediaStats.reused += 1;
    return assetKey;
  }

  const buffer = cloudinaryBlocked ? null : await fetchGeneratedImage(params.prompt, params.size);

  let upload: CloudinaryUploadResult | null = null;
  if (buffer) {
    try {
      upload = await uploadImageToCloudinary(config, buffer, params.folder, params.publicId);
      mediaStats.uploaded += 1;
    } catch (error) {
      // Cloudinary API keys may be restricted without the "create" permission. Fall back to the
      // stable generated-image URL so the catalog still renders.
      cloudinaryBlocked = true;
      mediaStats.fallback += 1;
      console.warn(
        `  ! Cloudinary upload unavailable (${(error as Error).message}) — using generated image URLs for the remaining assets.`,
      );
    }
  } else {
    mediaStats.fallback += 1;
  }

  const format = upload?.format ?? 'jpg';
  const secureUrl = upload
    ? buildPublicUrl(config, fullPublicId, upload.version)
    : generatedImageUrl(params.prompt, params.size);

  const data = {
    businessId: params.businessId,
    purpose: params.purpose,
    publicId: fullPublicId,
    fileName: `${params.publicId}.${format}`,
    mimeType: format === 'jpg' ? 'image/jpeg' : `image/${format}`,
    byteSize: upload?.bytes ?? buffer?.byteLength ?? 0,
    width: upload?.width ?? null,
    height: upload?.height ?? null,
    format,
    cloudinaryVersion: upload ? String(upload.version) : null,
    secureUrl,
    status: MediaAssetStatus.READY,
    confirmedAt: new Date(),
  };

  await prisma.mediaAsset.upsert({
    where: { assetKey },
    update: data,
    create: {
      ownerUserId: params.ownerUserId,
      accessMode: MediaAccessMode.PUBLIC,
      resourceType: MediaResourceType.IMAGE,
      provider: 'cloudinary',
      assetKey,
      ...data,
    },
  });

  return assetKey;
}

async function seedStore(prisma: PrismaClient, config: CloudinaryConfig, store: StoreSeed): Promise<void> {
  const passwordHash = await hashPassword('Seller@12345');
  mark(`  store ${store.slug}: hash done`);

  const owner = await prisma.user.upsert({
    where: { email: store.ownerEmail },
    update: {
      fullName: store.ownerName,
      accountType: UserAccountType.SELLER,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    create: {
      fullName: store.ownerName,
      email: store.ownerEmail,
      passwordHash,
      accountType: UserAccountType.SELLER,
      status: UserStatus.ACTIVE,
      locale: 'en',
      emailVerifiedAt: new Date(),
    },
  });

  const business = await prisma.business.upsert({
    where: { slug: store.slug },
    update: {
      displayName: store.displayName,
      legalName: store.legalName,
      businessType: store.businessType,
      verificationStatus: VerificationStatus.APPROVED,
      isPubliclyActive: true,
      approvedAt: new Date(),
      contactPhone: store.contactPhone,
      contactEmail: store.ownerEmail,
      region: store.region,
      city: store.city,
    },
    create: {
      ownerUserId: owner.id,
      legalName: store.legalName,
      displayName: store.displayName,
      slug: store.slug,
      businessType: store.businessType,
      verificationStatus: VerificationStatus.APPROVED,
      isPubliclyActive: true,
      approvedAt: new Date(),
      contactPhone: store.contactPhone,
      contactEmail: store.ownerEmail,
      region: store.region,
      city: store.city,
    },
  });

  mark(`  store ${store.slug}: business upserted`);

  // Business-scoped seller role so the owner can manage the store.
  const sellerRole = await prisma.role.findUnique({ where: { code: 'SELLER_OWNER' } });
  if (sellerRole) {
    const existingRole = await prisma.userRole.findFirst({
      where: { userId: owner.id, roleId: sellerRole.id, businessId: business.id },
    });
    if (!existingRole) {
      await prisma.userRole.create({
        data: { userId: owner.id, roleId: sellerRole.id, businessId: business.id, assignedBy: owner.id },
      });
    }
  }

  const isRestaurant = store.businessType === BusinessType.RESTAURANT;

  const logoAssetKey = await ensureMediaAsset(prisma, config, {
    ownerUserId: owner.id,
    businessId: business.id,
    purpose: isRestaurant ? MediaPurpose.RESTAURANT_LOGO : MediaPurpose.SHOP_LOGO,
    folder: isRestaurant ? 'dukaamo/restaurants/logos' : 'dukaamo/shops/logos',
    publicId: store.slug,
    prompt: store.logoPrompt,
    size: 'square',
  });
  mark(`  store ${store.slug}: logo media done`);

  const bannerAssetKey = await ensureMediaAsset(prisma, config, {
    ownerUserId: owner.id,
    businessId: business.id,
    purpose: isRestaurant ? MediaPurpose.RESTAURANT_BANNER : MediaPurpose.SHOP_BANNER,
    folder: isRestaurant ? 'dukaamo/restaurants/banners' : 'dukaamo/shops/banners',
    publicId: store.slug,
    prompt: store.bannerPrompt,
    size: 'landscape_16_9',
  });
  mark(`  store ${store.slug}: banner media done`);

  if (isRestaurant) {
    await prisma.restaurantProfile.upsert({
      where: { businessId: business.id },
      update: {
        displayName: store.displayName,
        slug: store.slug,
        cuisineType: store.cuisineType ?? 'Somali',
        description: store.description,
        logoAssetKey,
        bannerAssetKey,
        region: store.region,
        city: store.city,
        district: store.district ?? null,
        addressLine: store.addressLine,
        minOrderUsd: store.minOrderUsd ?? 0,
        isPublished: true,
        publishedAt: new Date(),
      },
      create: {
        businessId: business.id,
        displayName: store.displayName,
        slug: store.slug,
        cuisineType: store.cuisineType ?? 'Somali',
        description: store.description,
        logoAssetKey,
        bannerAssetKey,
        region: store.region,
        city: store.city,
        district: store.district ?? null,
        addressLine: store.addressLine,
        minOrderUsd: store.minOrderUsd ?? 0,
        operatingHours: {
          mon: '08:00-22:00',
          tue: '08:00-22:00',
          wed: '08:00-22:00',
          thu: '08:00-22:00',
          fri: '14:00-22:00',
          sat: '08:00-22:00',
          sun: '08:00-22:00',
        },
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  } else {
    await prisma.shopProfile.upsert({
      where: { businessId: business.id },
      update: {
        displayName: store.displayName,
        slug: store.slug,
        tagline: store.tagline,
        description: store.description,
        logoAssetKey,
        bannerAssetKey,
        region: store.region,
        city: store.city,
        district: store.district ?? null,
        addressLine: store.addressLine,
        supportsRetail: store.supportsRetail,
        supportsWholesale: store.supportsWholesale,
        isPublished: true,
        publishedAt: new Date(),
      },
      create: {
        businessId: business.id,
        displayName: store.displayName,
        slug: store.slug,
        tagline: store.tagline,
        description: store.description,
        logoAssetKey,
        bannerAssetKey,
        region: store.region,
        city: store.city,
        district: store.district ?? null,
        addressLine: store.addressLine,
        operatingHours: {
          mon: '08:00-20:00',
          tue: '08:00-20:00',
          wed: '08:00-20:00',
          thu: '08:00-20:00',
          fri: '08:00-12:00',
          sat: '08:00-20:00',
          sun: '09:00-18:00',
        },
        returnPolicy: 'Returns accepted within 7 days for unopened goods in original packaging.',
        shippingPolicy: 'Same-day delivery within the city; regional dispatch within 48 hours.',
        supportsRetail: store.supportsRetail,
        supportsWholesale: store.supportsWholesale,
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  }

  for (const product of store.products) {
    mark(`  store ${store.slug}: product start ${product.slug}`);
    const category = await prisma.category.findUnique({ where: { slug: product.categorySlug } });
    if (!category) {
      console.warn(`  ! category ${product.categorySlug} missing, skipping ${product.name}`);
      continue;
    }
    const brand = product.brandSlug
      ? await prisma.brand.findUnique({ where: { slug: product.brandSlug } })
      : null;

    const productSlug = `${store.slug}-${product.slug}`;

    const saved = await prisma.product.upsert({
      where: { slug: productSlug },
      update: {
        name: product.name,
        categoryId: category.id,
        brandId: brand?.id ?? null,
        shortDescription: product.shortDescription,
        description: product.description,
        status: ProductStatus.PUBLISHED,
        retailPrice: product.retailPrice ?? null,
        wholesalePrice: product.wholesalePrice ?? null,
        wholesaleMinQty: product.wholesaleMinQty ?? null,
        supportsRetail: product.supportsRetail,
        supportsWholesale: product.supportsWholesale,
        stockQty: product.stockQty,
        isFeatured: product.isFeatured ?? false,
        ratingAvg: product.ratingAvg ?? 0,
        ratingCount: product.ratingCount ?? 0,
        tags: product.tags ?? [],
        publishedAt: new Date(),
      },
      create: {
        businessId: business.id,
        categoryId: category.id,
        brandId: brand?.id ?? null,
        name: product.name,
        slug: productSlug,
        sku: productSlug.toUpperCase().replace(/-/g, '_').slice(0, 64),
        shortDescription: product.shortDescription,
        description: product.description,
        status: ProductStatus.PUBLISHED,
        currency: 'USD',
        retailPrice: product.retailPrice ?? null,
        wholesalePrice: product.wholesalePrice ?? null,
        wholesaleMinQty: product.wholesaleMinQty ?? null,
        supportsRetail: product.supportsRetail,
        supportsWholesale: product.supportsWholesale,
        stockQty: product.stockQty,
        lowStockThreshold: 10,
        isFeatured: product.isFeatured ?? false,
        ratingAvg: product.ratingAvg ?? 0,
        ratingCount: product.ratingCount ?? 0,
        tags: product.tags ?? [],
        publishedAt: new Date(),
      },
    });

    const productAssetKey = await ensureMediaAsset(prisma, config, {
      ownerUserId: owner.id,
      businessId: business.id,
      purpose: MediaPurpose.PRODUCT_IMAGE,
      folder: 'dukaamo/products',
      publicId: productSlug,
      prompt: product.imagePrompt,
      size: 'square',
    });

    await prisma.productImage.deleteMany({ where: { productId: saved.id } });
    await prisma.productImage.create({
      data: {
        productId: saved.id,
        assetKey: productAssetKey,
        altText: product.name,
        sortOrder: 0,
        isPrimary: true,
      },
    });
  }
}

export async function seedCommerce(prisma: PrismaClient): Promise<void> {
  const config = requireCloudinaryConfig();
  for (const store of STORES) {
    mark(`store start: ${store.slug}`);
    console.log(`Seeding store: ${store.displayName} (${store.products.length} products)`);
    await seedStore(prisma, config, store);
    mark(`store done: ${store.slug}`);
  }
  console.log(
    `Commerce seed complete: ${STORES.length} stores. Images — cloudinary uploads: ${mediaStats.uploaded}, reused: ${mediaStats.reused}, url fallback: ${mediaStats.fallback}.`,
  );
}

export async function seedPlatformAdmin(
  prisma: PrismaClient,
  params: { email: string; password: string; fullName?: string },
): Promise<void> {
  const email = params.email.trim().toLowerCase();
  const passwordHash = await hashPassword(params.password);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      accountType: UserAccountType.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    create: {
      fullName: params.fullName ?? 'DUKAAMO Super Admin',
      email,
      passwordHash,
      accountType: UserAccountType.ADMIN,
      status: UserStatus.ACTIVE,
      locale: 'en',
      emailVerifiedAt: new Date(),
      mfaEnabled: false,
    },
  });

  const superAdminRole = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  if (!superAdminRole) {
    throw new Error('SUPER_ADMIN role not found; ensure SYSTEM_ROLES were seeded first');
  }
  const existing = await prisma.userRole.findFirst({
    where: { userId: admin.id, roleId: superAdminRole.id, businessId: null },
  });
  if (!existing) {
    await prisma.userRole.create({
      data: { userId: admin.id, roleId: superAdminRole.id, businessId: null, assignedBy: admin.id },
    });
  }
  console.log(`Admin account ready: ${email}`);
}
