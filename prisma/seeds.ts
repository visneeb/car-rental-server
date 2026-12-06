// Sample data for local development. Wipes all app tables, then inserts fresh data.
// Run: npm run db:seed
import { db } from "../src/config/database";
import { env } from "../src/config/env";
import type { AddOnInputType } from "../src/modules/add-ons/add-on.types";
import {
  billablePeriod,
  fromCents,
  quote,
  toCents,
  type OptionPricingUnit,
} from "../src/modules/pricing/pricing.service";
import { addBookingConstraints } from "./constraints";
import { PERMISSION_KEYS } from "../src/modules/roles/role.types";
import { hashPassword } from "../src/utils/password";
import { localParts, zonedTimeToUtc } from "../src/utils/date-time";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Currency = "THB" | "JPY" | "USD" | "AUD";
type BookingStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "NO_SHOW";

const SUPER_ADMIN_PASSWORD = "SuperAdmin@123";
const ADMIN_PASSWORD = "Admin@12345";
const CUSTOMER_PASSWORD = "Customer@123";

const countries = [
  {
    code: "TH",
    name: "Thailand",
    currencyCode: "THB",
    defaultTimezone: "Asia/Bangkok",
  },
  {
    code: "JP",
    name: "Japan",
    currencyCode: "JPY",
    defaultTimezone: "Asia/Tokyo",
  },
  {
    code: "US",
    name: "United States",
    currencyCode: "USD",
    defaultTimezone: "America/New_York",
  },
  {
    code: "AU",
    name: "Australia",
    currencyCode: "AUD",
    defaultTimezone: "Australia/Sydney",
  },
] as const;

const locations = [
  {
    country: "TH",
    code: "BKK-SVB",
    name: "Suvarnabhumi Airport",
    city: "Bangkok",
    address: "999 Bang Na-Trat Rd, Racha Thewa, Bang Phli, Samut Prakan 10540",
    timezone: "Asia/Bangkok",
    latitude: "13.690000",
    longitude: "100.750100",
    phone: "+66 2 000 1001",
  },
  {
    country: "TH",
    code: "HKT-APT",
    name: "Phuket International Airport",
    city: "Phuket",
    address: "222 Mai Khao, Thalang, Phuket 83110",
    timezone: "Asia/Bangkok",
    latitude: "8.113200",
    longitude: "98.316900",
    phone: "+66 76 000 1002",
  },
  {
    country: "TH",
    code: "CNX-CITY",
    name: "Chiang Mai Old City",
    city: "Chiang Mai",
    address: "12 Ratchadamnoen Rd, Si Phum, Mueang Chiang Mai 50200",
    timezone: "Asia/Bangkok",
    latitude: "18.788300",
    longitude: "98.985300",
    phone: "+66 53 000 1003",
  },
  {
    country: "JP",
    code: "TYO-SHJ",
    name: "Shinjuku Station West",
    city: "Tokyo",
    address: "1-1-3 Nishi-Shinjuku, Shinjuku-ku, Tokyo 160-0023",
    timezone: "Asia/Tokyo",
    latitude: "35.690000",
    longitude: "139.699700",
    phone: "+81 3 0000 1004",
  },
  {
    country: "JP",
    code: "OSA-UMD",
    name: "Umeda",
    city: "Osaka",
    address: "3-1-1 Umeda, Kita-ku, Osaka 530-0001",
    timezone: "Asia/Tokyo",
    latitude: "34.702500",
    longitude: "135.495900",
    phone: "+81 6 0000 1005",
  },
  {
    country: "US",
    code: "LAX-APT",
    name: "Los Angeles International Airport",
    city: "Los Angeles",
    address: "1 World Way, Los Angeles, CA 90045",
    timezone: "America/Los_Angeles",
    latitude: "33.941600",
    longitude: "-118.408500",
    phone: "+1 310 000 1006",
  },
  {
    country: "US",
    code: "JFK-APT",
    name: "John F. Kennedy International Airport",
    city: "New York",
    address: "Queens, NY 11430",
    timezone: "America/New_York",
    latitude: "40.641300",
    longitude: "-73.778100",
    phone: "+1 718 000 1007",
  },
  {
    country: "AU",
    code: "SYD-APT",
    name: "Sydney Airport",
    city: "Sydney",
    address: "Sydney Airport NSW 2020",
    timezone: "Australia/Sydney",
    latitude: "-33.939900",
    longitude: "151.175300",
    phone: "+61 2 0000 1008",
  },
] as const;

const rentalOptions: {
  code: string;
  name: string;
  description: string;
  unit: OptionPricingUnit;
  maxQuantity: number;
  price: Record<Currency, number>;
}[] = [
  {
    code: "GPS",
    name: "GPS Navigation",
    description: "Portable GPS unit with local maps.",
    unit: "PER_DAY",
    maxQuantity: 1,
    price: { THB: 100, JPY: 500, USD: 8, AUD: 10 },
  },
  {
    code: "CHILD_SEAT",
    name: "Child Seat",
    description: "Child safety seat for ages 1-4.",
    unit: "PER_DAY",
    maxQuantity: 2,
    price: { THB: 150, JPY: 700, USD: 10, AUD: 12 },
  },
  {
    code: "EXTRA_DRIVER",
    name: "Additional Driver",
    description: "Register one more licensed driver.",
    unit: "PER_BOOKING",
    maxQuantity: 2,
    price: { THB: 300, JPY: 1500, USD: 15, AUD: 20 },
  },
  {
    code: "FULL_INSURANCE",
    name: "Full Coverage Insurance",
    description: "Zero-excess cover for damage and theft.",
    unit: "PER_DAY",
    maxQuantity: 1,
    price: { THB: 350, JPY: 1800, USD: 25, AUD: 30 },
  },
  {
    code: "POCKET_WIFI",
    name: "Pocket Wi-Fi",
    description: "Unlimited 4G/5G mobile hotspot.",
    unit: "PER_DAY",
    maxQuantity: 1,
    price: { THB: 120, JPY: 600, USD: 7, AUD: 9 },
  },
];

type CarSeed = {
  location: (typeof locations)[number]["code"];
  brand: string;
  model: string;
  year: number;
  category:
    | "ECONOMY"
    | "COMPACT"
    | "SEDAN"
    | "SUV"
    | "PICKUP"
    | "VAN"
    | "LUXURY"
    | "SPORTS"
    | "ELECTRIC";
  transmission: "AUTOMATIC" | "MANUAL";
  fuelType: "PETROL" | "DIESEL" | "HYBRID" | "ELECTRIC";
  seats: number;
  doors: number;
  luggage: number;
  color: string;
  plate: string;
  mileageKm: number;
  features: string[];
  description: string;
  hourly: number;
  daily: number;
  status?: "AVAILABLE" | "MAINTENANCE" | "RETIRED";
  options?: string[]; // defaults to every option
};

const cars: CarSeed[] = [
  {
    location: "BKK-SVB",
    brand: "Toyota",
    model: "Yaris Ativ",
    year: 2024,
    category: "ECONOMY",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 5,
    doors: 4,
    luggage: 2,
    color: "White",
    plate: "1กข 1234",
    mileageKm: 12000,
    features: ["A/C", "Bluetooth", "Apple CarPlay", "Rear Camera"],
    description: "Fuel-efficient city sedan, ideal for Bangkok traffic.",
    hourly: 150,
    daily: 1100,
  },
  {
    location: "BKK-SVB",
    brand: "Toyota",
    model: "Fortuner",
    year: 2023,
    category: "SUV",
    transmission: "AUTOMATIC",
    fuelType: "DIESEL",
    seats: 7,
    doors: 5,
    luggage: 4,
    color: "Black",
    plate: "2กค 5678",
    mileageKm: 34000,
    features: ["A/C", "Bluetooth", "4WD", "Cruise Control", "7 Seats"],
    description: "Spacious 7-seat SUV for family trips and upcountry roads.",
    hourly: 300,
    daily: 2500,
  },
  {
    location: "BKK-SVB",
    brand: "BYD",
    model: "Atto 3",
    year: 2024,
    category: "ELECTRIC",
    transmission: "AUTOMATIC",
    fuelType: "ELECTRIC",
    seats: 5,
    doors: 5,
    luggage: 3,
    color: "Blue",
    plate: "3กง 9012",
    mileageKm: 8000,
    features: [
      "A/C",
      "Panoramic Roof",
      "Apple CarPlay",
      "Android Auto",
      "~420 km range",
    ],
    description: "All-electric compact SUV with fast-charging support.",
    hourly: 250,
    daily: 1900,
  },
  {
    location: "HKT-APT",
    brand: "Honda",
    model: "City",
    year: 2023,
    category: "SEDAN",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 5,
    doors: 4,
    luggage: 2,
    color: "Silver",
    plate: "ภก 4455",
    mileageKm: 21000,
    features: ["A/C", "Bluetooth", "Rear Camera"],
    description: "Comfortable sedan for exploring the island.",
    hourly: 160,
    daily: 1200,
  },
  {
    location: "HKT-APT",
    brand: "Toyota",
    model: "Hilux Revo",
    year: 2022,
    category: "PICKUP",
    transmission: "MANUAL",
    fuelType: "DIESEL",
    seats: 4,
    doors: 4,
    luggage: 4,
    color: "Grey",
    plate: "ภข 7788",
    mileageKm: 58000,
    features: ["A/C", "4WD", "Tow Hitch"],
    description: "Rugged pickup for beach gear and rough roads.",
    hourly: 220,
    daily: 1600,
    status: "MAINTENANCE",
  },
  {
    location: "CNX-CITY",
    brand: "Mitsubishi",
    model: "Xpander",
    year: 2023,
    category: "VAN",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 7,
    doors: 5,
    luggage: 3,
    color: "Red",
    plate: "ชม 2233",
    mileageKm: 27000,
    features: ["A/C", "Bluetooth", "7 Seats", "Rear A/C"],
    description: "Roomy MPV for mountain trips around Chiang Mai.",
    hourly: 200,
    daily: 1500,
  },
  {
    location: "CNX-CITY",
    brand: "Honda",
    model: "Jazz",
    year: 2018,
    category: "COMPACT",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 5,
    doors: 5,
    luggage: 2,
    color: "Orange",
    plate: "ชม 0001",
    mileageKm: 142000,
    features: ["A/C"],
    description: "Retired from the fleet; kept for booking history.",
    hourly: 120,
    daily: 800,
    status: "RETIRED",
  },
  {
    location: "TYO-SHJ",
    brand: "Toyota",
    model: "Prius",
    year: 2023,
    category: "COMPACT",
    transmission: "AUTOMATIC",
    fuelType: "HYBRID",
    seats: 5,
    doors: 5,
    luggage: 2,
    color: "White",
    plate: "品川 300 あ 12-34",
    mileageKm: 15000,
    features: ["A/C", "Navigation (EN)", "ETC Card Reader", "Bluetooth"],
    description: "Efficient hybrid with ETC reader for Japanese expressways.",
    hourly: 1500,
    daily: 8800,
  },
  {
    location: "TYO-SHJ",
    brand: "Nissan",
    model: "Serena e-POWER",
    year: 2024,
    category: "VAN",
    transmission: "AUTOMATIC",
    fuelType: "HYBRID",
    seats: 8,
    doors: 5,
    luggage: 4,
    color: "Pearl White",
    plate: "品川 300 い 56-78",
    mileageKm: 9000,
    features: [
      "A/C",
      "Navigation (EN)",
      "ETC Card Reader",
      "Power Sliding Doors",
      "8 Seats",
    ],
    description: "Family minivan with power sliding doors.",
    hourly: 2200,
    daily: 14000,
  },
  {
    location: "OSA-UMD",
    brand: "Honda",
    model: "Fit",
    year: 2022,
    category: "COMPACT",
    transmission: "AUTOMATIC",
    fuelType: "HYBRID",
    seats: 5,
    doors: 5,
    luggage: 2,
    color: "Yellow",
    plate: "なにわ 500 う 90-12",
    mileageKm: 31000,
    features: ["A/C", "Navigation (EN)", "ETC Card Reader"],
    description: "Nimble hatchback that fits Osaka's narrow streets.",
    hourly: 1200,
    daily: 6900,
  },
  {
    location: "LAX-APT",
    brand: "Tesla",
    model: "Model 3",
    year: 2024,
    category: "ELECTRIC",
    transmission: "AUTOMATIC",
    fuelType: "ELECTRIC",
    seats: 5,
    doors: 4,
    luggage: 2,
    color: "Midnight Silver",
    plate: "9ABC123",
    mileageKm: 11000,
    features: [
      "Autopilot",
      "Supercharger Access",
      "Premium Audio",
      "Heated Seats",
    ],
    description: "Long-range EV with Supercharger access across California.",
    hourly: 25,
    daily: 89,
  },
  {
    location: "LAX-APT",
    brand: "Ford",
    model: "Mustang Convertible",
    year: 2023,
    category: "SPORTS",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 4,
    doors: 2,
    luggage: 1,
    color: "Race Red",
    plate: "8XYZ789",
    mileageKm: 19000,
    features: ["Convertible", "Apple CarPlay", "Premium Audio"],
    description: "Drop the top for a Pacific Coast Highway road trip.",
    hourly: 35,
    daily: 139,
    options: ["GPS", "EXTRA_DRIVER", "FULL_INSURANCE"],
  },
  {
    location: "JFK-APT",
    brand: "Toyota",
    model: "RAV4 Hybrid",
    year: 2024,
    category: "SUV",
    transmission: "AUTOMATIC",
    fuelType: "HYBRID",
    seats: 5,
    doors: 5,
    luggage: 4,
    color: "Blueprint",
    plate: "KJD4821",
    mileageKm: 14000,
    features: ["AWD", "Apple CarPlay", "Adaptive Cruise", "E-ZPass"],
    description: "All-weather hybrid SUV with E-ZPass for NY tolls.",
    hourly: 22,
    daily: 79,
  },
  {
    location: "SYD-APT",
    brand: "Toyota",
    model: "Corolla Hybrid",
    year: 2023,
    category: "SEDAN",
    transmission: "AUTOMATIC",
    fuelType: "HYBRID",
    seats: 5,
    doors: 4,
    luggage: 2,
    color: "Glacier White",
    plate: "CX12AB",
    mileageKm: 22000,
    features: ["A/C", "Apple CarPlay", "Lane Assist"],
    description: "Reliable, economical sedan for getting around Sydney.",
    hourly: 20,
    daily: 75,
  },
  {
    location: "SYD-APT",
    brand: "Mercedes-Benz",
    model: "C 300",
    year: 2024,
    category: "LUXURY",
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    seats: 5,
    doors: 4,
    luggage: 3,
    color: "Obsidian Black",
    plate: "LX88MB",
    mileageKm: 6000,
    features: [
      "Leather Seats",
      "Burmester Audio",
      "Heated Seats",
      "Ambient Lighting",
    ],
    description: "Executive sedan for business travel in comfort.",
    hourly: 45,
    daily: 169,
  },
];

// More units of models above, so the catalog has several cars per model.
const sameModel = (plate: string, changes: Partial<CarSeed>): CarSeed => ({
  ...cars.find((c) => c.plate === plate)!,
  ...changes,
});
cars.push(
  sameModel("1กข 1234", { plate: "1กข 1235", color: "Red", mileageKm: 9000 }),
  sameModel("1กข 1234", {
    plate: "1กข 1236",
    color: "Grey",
    mileageKm: 21000,
    status: "MAINTENANCE",
  }),
  sameModel("2กค 5678", {
    plate: "2กค 5679",
    color: "White",
    mileageKm: 15000,
  }),
);

const customers = [
  {
    email: "somchai@example.com",
    firstName: "Somchai",
    lastName: "Jaidee",
    phone: "+66 81 234 5678",
    dateOfBirth: "1990-04-12",
    address: "88 Sukhumvit Rd, Bangkok",
    licenseCountry: "TH",
  },
  {
    email: "yuki@example.com",
    firstName: "Yuki",
    lastName: "Tanaka",
    phone: "+81 90 1234 5678",
    dateOfBirth: "1988-09-30",
    address: "2-5 Shibuya, Tokyo",
    licenseCountry: "JP",
  },
  {
    email: "emily@example.com",
    firstName: "Emily",
    lastName: "Carter",
    phone: "+1 415 555 0134",
    dateOfBirth: "1995-01-22",
    address: "500 Market St, San Francisco, CA",
    licenseCountry: "US",
  },
  {
    email: "liam@example.com",
    firstName: "Liam",
    lastName: "Nguyen",
    phone: "+61 412 345 678",
    dateOfBirth: "1992-06-05",
    address: "10 George St, Sydney NSW",
    licenseCountry: "AU",
  },
  {
    email: "mark@example.com",
    firstName: "Mark",
    lastName: "Spencer",
    phone: "+44 7700 900123",
    dateOfBirth: "1985-11-17",
    address: "221B Baker St, London",
    licenseCountry: "GB",
    status: "SUSPENDED" as const,
  },
];

// Times are local to the pick-up branch, relative to today, so the data stays "current".
type BookingSeed = {
  customer: string;
  plate: string;
  returnLocation?: string;
  pickup: [dayOffset: number, time: string];
  return: [dayOffset: number, time: string];
  status: BookingStatus;
  options?: Record<string, number>;
  note?: string;
  reason?: string;
};

const bookings: BookingSeed[] = [
  {
    customer: "somchai@example.com",
    plate: "1กข 1234",
    pickup: [3, "10:00"],
    return: [3, "12:00"],
    status: "PENDING",
    note: "Short city errand.",
  }, // 2 hours
  {
    customer: "somchai@example.com",
    plate: "2กค 5678",
    pickup: [5, "10:00"],
    return: [5, "15:00"],
    status: "APPROVED",
    options: { GPS: 1 },
  }, // returned after 14:00 -> 1 day
  {
    customer: "yuki@example.com",
    plate: "ภก 4455",
    pickup: [7, "10:00"],
    return: [8, "11:00"],
    status: "PENDING",
    options: { CHILD_SEAT: 1, FULL_INSURANCE: 1 },
  }, // 1 day + 1 hour
  {
    customer: "liam@example.com",
    plate: "CX12AB",
    pickup: [14, "09:00"],
    return: [17, "09:00"],
    status: "PENDING",
    options: { EXTRA_DRIVER: 1 },
  }, // 3 days
  {
    customer: "emily@example.com",
    plate: "9ABC123",
    pickup: [-2, "08:00"],
    return: [1, "12:00"],
    status: "IN_PROGRESS",
    options: { FULL_INSURANCE: 1 },
  },
  {
    customer: "emily@example.com",
    plate: "KJD4821",
    pickup: [10, "09:00"],
    return: [12, "18:00"],
    status: "REJECTED",
    reason: "Driver licence could not be verified.",
  },
  {
    customer: "yuki@example.com",
    plate: "品川 300 あ 12-34",
    pickup: [-10, "09:00"],
    return: [-7, "10:30"],
    status: "COMPLETED",
    options: { GPS: 1, POCKET_WIFI: 1 },
  },
  {
    customer: "somchai@example.com",
    plate: "ชม 2233",
    returnLocation: "BKK-SVB",
    pickup: [-20, "10:00"],
    return: [-17, "10:00"],
    status: "CANCELLED",
    reason: "Change of travel plans.",
  }, // one-way
  {
    customer: "yuki@example.com",
    plate: "なにわ 500 う 90-12",
    pickup: [-30, "13:00"],
    return: [-29, "13:00"],
    status: "NO_SHOW",
  },
  {
    customer: "somchai@example.com",
    plate: "3กง 9012",
    pickup: [-40, "10:00"],
    return: [-38, "13:00"],
    status: "COMPLETED",
    options: { POCKET_WIFI: 1 },
  },
  {
    customer: "liam@example.com",
    plate: "LX88MB",
    pickup: [-5, "07:00"],
    return: [-5, "17:00"],
    status: "COMPLETED",
  }, // 10h -> 1 day
  {
    customer: "emily@example.com",
    plate: "8XYZ789",
    pickup: [20, "10:00"],
    return: [22, "10:00"],
    status: "APPROVED",
    options: { GPS: 1, EXTRA_DRIVER: 1 },
  },
];

// ---------------------------------------------------------------- helpers

const inputTypeFor = (o: { maxQuantity: number }): AddOnInputType =>
  o.maxQuantity === 1 ? "CHECKBOX" : "QUANTITY";

function localDateTime(
  [dayOffset, time]: [number, string],
  timeZone: string,
): Date {
  const today = localParts(new Date(), timeZone);
  const day = new Date(
    Date.UTC(today.year, today.month - 1, today.day + dayOffset),
  );
  return zonedTimeToUtc(`${day.toISOString().slice(0, 10)}T${time}`, timeZone);
}

// FK-safe order: children first.
async function wipe(tx: Tx) {
  const t = tx.orm.public;
  await t.AuditLog.where((m) => m.id.isNotNull()).deleteAll();
  await t.BookingStatusHistory.where((m) => m.id.isNotNull()).deleteAll();
  await t.BookingOption.where((m) => m.id.isNotNull()).deleteAll();
  await t.Booking.where((m) => m.id.isNotNull()).deleteAll();
  await t.CarOption.where((m) => m.id.isNotNull()).deleteAll();
  await t.Car.where((m) => m.id.isNotNull()).deleteAll();
  await t.CarModelRate.where((m) => m.id.isNotNull()).deleteAll();
  await t.CarModelImage.where((m) => m.id.isNotNull()).deleteAll();
  await t.CarModel.where((m) => m.id.isNotNull()).deleteAll();
  await t.RentalOption.where((m) => m.id.isNotNull()).deleteAll();
  await t.Location.where((m) => m.id.isNotNull()).deleteAll();
  await t.Country.where((m) => m.id.isNotNull()).deleteAll();
  await t.AuthSession.where((m) => m.id.isNotNull()).deleteAll();
  await t.UserCredential.where((m) => m.id.isNotNull()).deleteAll();
  await t.UserProfile.where((m) => m.id.isNotNull()).deleteAll();
  await t.UserRole.where((m) => m.userId.isNotNull()).deleteAll();
  await t.User.where((m) => m.id.isNotNull()).deleteAll();
  await t.Role.where((m) => m.id.isNotNull()).deleteAll();
}

// ---------------------------------------------------------------- seed

async function seed(tx: Tx) {
  const t = tx.orm.public;
  await wipe(tx);
  await addBookingConstraints(tx); // after the wipe, so old rows can't block them

  // Roles & users
  const superAdminRole = await t.Role.create({
    name: "SUPER_ADMIN",
    description: "Full access; passes every role check",
  });
  const adminRole = await t.Role.create({
    name: "ADMIN",
    description: "Back-office staff: cars, bookings, members, reports",
  });
  for (const permission of PERMISSION_KEYS)
    await t.RolePermission.create({ roleId: adminRole.id, permission });
  const customerRole = await t.Role.create({
    name: "CUSTOMER",
    description: "Can browse cars and make bookings",
  });

  const [superAdminHash, adminHash, customerHash] = await Promise.all([
    hashPassword(SUPER_ADMIN_PASSWORD),
    hashPassword(ADMIN_PASSWORD),
    hashPassword(CUSTOMER_PASSWORD),
  ]);

  const superAdmin = await t.User.create({
    email: "superadmin@carrental.local",
  });
  await t.UserCredential.create({
    userId: superAdmin.id,
    passwordHash: superAdminHash,
  });
  await t.UserProfile.create({
    userId: superAdmin.id,
    firstName: "Super",
    lastName: "Admin",
  });
  await t.UserRole.create({ userId: superAdmin.id, roleId: superAdminRole.id });

  const admin = await t.User.create({
    email: "admin@carrental.local",
    lastLoginAt: new Date(),
  });
  await t.UserCredential.create({ userId: admin.id, passwordHash: adminHash });
  await t.UserProfile.create({
    userId: admin.id,
    firstName: "System",
    lastName: "Admin",
    phone: "+66 2 000 0000",
  });
  await t.UserRole.create({ userId: admin.id, roleId: adminRole.id });

  const users = new Map<
    string,
    {
      id: string;
      name: string;
      email: string;
      phone: string;
      licenseCountry: string;
    }
  >();
  for (const c of customers) {
    const user = await t.User.create({
      email: c.email,
      status: c.status ?? "ACTIVE",
    });
    await t.UserCredential.create({
      userId: user.id,
      passwordHash: customerHash,
    });
    await t.UserProfile.create({
      userId: user.id,
      firstName: c.firstName,
      lastName: c.lastName,
      phone: c.phone,
      dateOfBirth: c.dateOfBirth, // @db.Date takes a "YYYY-MM-DD" string
      address: c.address,
    });
    await t.UserRole.create({ userId: user.id, roleId: customerRole.id });
    users.set(c.email, {
      id: user.id,
      name: `${c.firstName} ${c.lastName}`,
      email: c.email,
      phone: c.phone,
      licenseCountry: c.licenseCountry,
    });
  }

  // Countries & locations
  const countryIds = new Map<string, string>();
  for (const c of countries)
    countryIds.set(c.code, (await t.Country.create(c)).id);

  const locationRows = new Map<
    string,
    { id: string; timezone: string; currency: Currency }
  >();
  for (const { country, ...l } of locations) {
    const row = await t.Location.create({
      ...l,
      countryId: countryIds.get(country)!,
    });
    const currency = countries.find((c) => c.code === country)!.currencyCode;
    locationRows.set(l.code, { id: row.id, timezone: l.timezone, currency });
  }

  // Option catalog
  const optionIds = new Map<string, string>();
  for (const o of rentalOptions) {
    optionIds.set(
      o.code,
      (
        await t.RentalOption.create({
          code: o.code,
          name: o.name,
          description: o.description,
          inputType: inputTypeFor(o),
        })
      ).id,
    );
  }

  // Car models (with images and a price per currency), then the cars and their options
  type Rate = { hourlyRate: string; dailyRate: string };
  type CarRow = {
    id: string;
    locationCode: string;
    rate: Rate;
    options: Map<string, { id: string; price: string }>;
  };
  const carRows = new Map<string, CarRow>();
  const modelIds = new Map<string, string>();
  const modelRates = new Map<string, Rate>(); // key: model id + currency
  const rateStart = new Date(Date.now() - 365 * 24 * 3600 * 1000); // covers every seeded booking
  for (const c of cars) {
    const loc = locationRows.get(c.location)!;
    // Cars with the same brand, model and year share one model; the first entry supplies its details.
    const key = `${c.brand}|${c.model}|${c.year}`;
    let modelId = modelIds.get(key);
    if (!modelId) {
      modelId = (
        await t.CarModel.create({
          brand: c.brand,
          model: c.model,
          year: c.year,
          category: c.category,
          transmission: c.transmission,
          fuelType: c.fuelType,
          seats: c.seats,
          doors: c.doors,
          luggageCapacity: c.luggage,
          features: c.features,
          description: c.description,
        })
      ).id;
      modelIds.set(key, modelId);

      const label = encodeURIComponent(`${c.brand} ${c.model}`);
      await t.CarModelImage.create({
        modelId,
        url: `https://placehold.co/1200x750/png?text=${label}`,
        altText: `${c.brand} ${c.model} front view`,
        sortOrder: 0,
        isPrimary: true,
      });
      await t.CarModelImage.create({
        modelId,
        url: `https://placehold.co/1200x750/png?text=${label}+Interior`,
        altText: `${c.brand} ${c.model} interior`,
        sortOrder: 1,
        isPrimary: false,
      });
    }

    let rate = modelRates.get(modelId + loc.currency);
    if (!rate) {
      rate = await t.CarModelRate.create({
        modelId,
        currencyCode: loc.currency,
        hourlyRate: fromCents(toCents(c.hourly)),
        dailyRate: fromCents(toCents(c.daily)),
        effectiveFrom: rateStart,
        createdById: admin.id,
      });
      modelRates.set(modelId + loc.currency, rate);
    }

    const car = await t.Car.create({
      modelId,
      locationId: loc.id,
      color: c.color,
      licensePlate: c.plate,
      mileageKm: c.mileageKm,
      status: c.status ?? "AVAILABLE",
      deletedAt: c.status === "RETIRED" ? new Date() : null,
    });

    const offered = new Map<string, { id: string; price: string }>();
    for (const o of rentalOptions.filter(
      (o) => !c.options || c.options.includes(o.code),
    )) {
      const row = await t.CarOption.create({
        carId: car.id,
        optionId: optionIds.get(o.code)!,
        currencyCode: loc.currency,
        price: fromCents(toCents(o.price[loc.currency])),
        pricingUnit: o.unit,
        maxQuantity: o.maxQuantity,
      });
      offered.set(o.code, { id: row.id, price: row.price });
    }
    carRows.set(c.plate, {
      id: car.id,
      locationCode: c.location,
      rate,
      options: offered,
    });
  }

  // Bookings, priced with the same rules the API uses
  for (const [i, b] of bookings.entries()) {
    const user = users.get(b.customer)!;
    const car = carRows.get(b.plate)!;
    const pickupLoc = locationRows.get(car.locationCode)!;
    const returnLoc = locationRows.get(b.returnLocation ?? car.locationCode)!;
    const pickupAt = localDateTime(b.pickup, pickupLoc.timezone);
    const returnAt = localDateTime(b.return, pickupLoc.timezone);
    const period = billablePeriod(pickupAt, returnAt, pickupLoc.timezone);

    const selected = Object.entries(b.options ?? {}).map(([code, quantity]) => {
      const offered = car.options.get(code);
      if (!offered) throw new Error(`Car ${b.plate} does not offer ${code}`);
      const def = rentalOptions.find((o) => o.code === code)!;
      return {
        carOptionId: offered.id,
        name: def.name,
        inputType: inputTypeFor(def),
        pricingUnit: def.unit,
        unitPrice: offered.price,
        quantity,
      };
    });
    const { options: lines, ...price } = quote(period, car.rate, selected);

    // Pending ones are made recent, or the server would expire them as soon as it starts.
    const anHourAgo = Date.now() - 3600 * 1000;
    const createdAt = new Date(
      b.status === "PENDING"
        ? anHourAgo
        : Math.min(pickupAt.getTime() - 3 * 24 * 3600 * 1000, anHourAgo),
    );
    const reviewedAt = new Date(createdAt.getTime() + 2 * 3600 * 1000);
    const reviewed = b.status !== "PENDING" && b.status !== "CANCELLED";

    const booking = await t.Booking.create({
      bookingNumber: `BK-${String(i + 1).padStart(6, "0")}`,
      userId: user.id,
      carId: car.id,
      pickupLocationId: pickupLoc.id,
      returnLocationId: returnLoc.id,
      pickupAt,
      returnAt,
      timezone: pickupLoc.timezone,
      customerName: user.name,
      customerEmail: user.email,
      customerPhone: user.phone,
      driverLicenseNumber: `DL-${100000 + i}`,
      driverLicenseCountry: user.licenseCountry,
      status: b.status,
      currencyCode: pickupLoc.currency,
      ...price,
      customerNote: b.note ?? null,
      reviewedById: reviewed ? admin.id : null,
      reviewedAt: reviewed ? reviewedAt : null,
      rejectionReason: b.status === "REJECTED" ? b.reason! : null,
      cancelledAt: b.status === "CANCELLED" ? reviewedAt : null,
      cancellationReason: b.status === "CANCELLED" ? b.reason! : null,
      createdAt,
      updatedAt: reviewed ? reviewedAt : createdAt,
    });

    for (const line of lines)
      await t.BookingOption.create({ bookingId: booking.id, ...line });

    // Status trail: PENDING -> (APPROVED -> IN_PROGRESS ->) final status
    const trail: [BookingStatus | null, BookingStatus, string][] = [
      [null, "PENDING", user.id],
    ];
    if (["APPROVED", "IN_PROGRESS", "COMPLETED", "NO_SHOW"].includes(b.status))
      trail.push(["PENDING", "APPROVED", admin.id]);
    if (b.status === "IN_PROGRESS" || b.status === "COMPLETED")
      trail.push(["APPROVED", "IN_PROGRESS", admin.id]);
    if (b.status === "COMPLETED")
      trail.push(["IN_PROGRESS", "COMPLETED", admin.id]);
    if (b.status === "NO_SHOW") trail.push(["APPROVED", "NO_SHOW", admin.id]);
    if (b.status === "REJECTED") trail.push(["PENDING", "REJECTED", admin.id]);
    if (b.status === "CANCELLED") trail.push(["PENDING", "CANCELLED", user.id]);

    for (const [step, [fromStatus, toStatus, changedById]] of trail.entries()) {
      await t.BookingStatusHistory.create({
        bookingId: booking.id,
        fromStatus,
        toStatus,
        changedById,
        reason:
          toStatus === "REJECTED" || toStatus === "CANCELLED"
            ? (b.reason ?? null)
            : null,
        createdAt: new Date(createdAt.getTime() + step * 2 * 3600 * 1000),
      });
    }

    if (b.status === "APPROVED" || b.status === "REJECTED") {
      await t.AuditLog.create({
        actorId: admin.id,
        action: b.status === "APPROVED" ? "APPROVE" : "REJECT",
        entityType: "Booking",
        entityId: booking.id,
        changes: { before: { status: "PENDING" }, after: { status: b.status } },
        ipAddress: "127.0.0.1",
        createdAt: reviewedAt,
      });
    }
  }

  return {
    users: customers.length + 2,
    countries: countries.length,
    locations: locations.length,
    carModels: modelIds.size,
    cars: cars.length,
    options: rentalOptions.length,
    bookings: bookings.length,
  };
}

async function main() {
  // The host check holds even when NODE_ENV is wrong on a real server pointing at a remote database.
  const { hostname } = new URL(process.env["DATABASE_URL"]!);
  if (
    env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(hostname)
  )
    throw new Error(
      "Refusing to seed: this script wipes all data and runs only against a local, non-production database.",
    );
  const counts = await db.transaction(seed);
  console.log("Seeded:", counts);
  console.log(
    `Super admin:     superadmin@carrental.local / ${SUPER_ADMIN_PASSWORD}`,
  );
  console.log(`Admin login:     admin@carrental.local / ${ADMIN_PASSWORD}`);
  console.log(
    `Customer logins: ${customers
      .filter((c) => !c.status)
      .map((c) => c.email)
      .join(", ")} / ${CUSTOMER_PASSWORD}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
