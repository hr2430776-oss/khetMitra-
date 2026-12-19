export type MembershipTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface UnlockedGift {
  id: string;
  giftId: string;
  title: string;
  titleHindi: string;
  code: string;
  category: string;
  worth: number;
  status: 'available' | 'redeemed';
  dateAwarded: string;
  dateRedeemed?: string;
}

export interface TierHistoryEntry {
  fromTier: MembershipTier;
  toTier: MembershipTier;
  date: string;
  reason: string;
  verifiedBookingId?: string;
}

export interface Customer {
  id: string;
  fullName: string;
  mobile: string;
  village: string;
  fullAddress: string;
  district: string;
  state: string;
  membershipId: string;
  tier: MembershipTier;
  completedServicesCount: number;
  totalAmountSpent: number;
  createdAt: string;
  updatedAt: string;
  unlockedGifts: UnlockedGift[];
  tierHistory: TierHistoryEntry[];
  profilePhotoDataUrl?: string;
  hasPassword?: boolean;
  cardAccessRevoked?: boolean;
  cardRevokedReason?: string;
  cardRevokedAt?: string;
}

export type ServiceType =
  | 'Tractor Plowing'
  | 'Trolley Haulage'
  | 'Thresher Harvesting'
  | 'Rotavator Tillage'
  | 'Tractor Disc Harrow'
  | 'Combine Harvester'
  | 'Power Sprayer'
  | 'Laser Land Leveler'
  | string;

export interface ServiceDefinition {
  id: string;
  title: string;
  titleHindi: string;
  description: string;
  descriptionHindi: string;
  unit: string;
  unitHindi: string;
  ratePerUnit: number;
  isCustomPrice?: boolean;
  iconName: string;
  imageUrl?: string;
  minUnits: number;
  featuredEquipments: string[];
}

export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'In-Progress'
  | 'Completed'
  | 'Verified'
  | 'Cancelled';

export interface AssignedOperator {
  name: string;
  phone: string;
  equipmentModel: string;
  regNumber: string;
}

export interface BookingVerification {
  verifiedAt: string;
  verifiedBy: string;
  actualWorkUnits: number;
  actualAmountCharged: number;
  technicianNotes: string;
  receiptNo: string;
  fuelUsedLiters?: number;
}

export type BookingTrackingPhase =
  | 'idle'
  | 'dispatched'
  | 'en_route'
  | 'arrived'
  | 'working'
  | 'completed';

export interface BookingLocationPoint {
  lat: number;
  lng: number;
  timestamp: string;
}

export interface BookingLiveTracking {
  trackingActive: boolean;
  phase: BookingTrackingPhase;
  operatorLat?: number;
  operatorLng?: number;
  heading?: number;
  speedKmh?: number;
  accuracyMeters?: number;
  etaMinutes?: number;
  distanceKm?: number;
  lastUpdatedAt?: string;
  sharedByName?: string;
  sharedByRole?: 'operator' | 'partner' | 'admin';
  locationHistory: BookingLocationPoint[];
}

export type BillingUnit =
  | 'acres'
  | 'hours'
  | 'trips'
  | 'bigha'
  | 'katha'
  | 'quintals'
  | 'tonnes'
  | 'kg'
  | string;

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerVillage: string;
  customerDistrict: string;
  customerState: string;
  serviceType: ServiceType;
  acresOrHours: number;
  unit: BillingUnit;
  scheduledDate: string;
  scheduledSlot: string;
  fieldAddress: string;
  fieldLat?: number;
  fieldLng?: number;
  specialInstructions?: string;
  baseRate: number;
  estimatedCost: number;
  tierDiscountPercent: number;
  discountAmount: number;
  couponCode?: string;
  couponTitle?: string;
  couponDiscountAmount?: number;
  finalEstimatedAmount: number;
  bookingGroupId?: string;
  status: BookingStatus;
  assignedOperator?: AssignedOperator;
  verification?: BookingVerification;
  liveTracking?: BookingLiveTracking;
  partnerId?: string;
  assignedOperatorId?: string;
  assignedOperatorEmail?: string;
  rejectedByOperatorIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export type PartnerVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface PartnerDutyEvent {
  action: 'online' | 'offline';
  actorName: string;
  actorRole: 'partner' | 'operator';
  machineTitle?: string;
  timestamp: string;
}

export interface PartnerOwner {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  mobile: string;
  village: string;
  district: string;
  state: string;
  fleetCountDeclared: number;
  documentProofRef: string;
  verificationStatus: PartnerVerificationStatus;
  verificationNote?: string;
  verifiedAt?: string;
  isOnline: boolean;
  lastDutyChangeAt?: string;
  dutyHistory: PartnerDutyEvent[];
  createdAt: string;
}

export interface MachineComponentItem {
  id: string;
  name: string;
  specOrQty: string;
  priceAmount: number;
}

export interface PartnerMachineListing {
  id: string;
  partnerId: string;
  partnerName: string;
  machineTitle: string;
  serviceCategory: string;
  brandModel: string;
  regNumber: string;
  horsepowerOrCapacity?: string;
  fuelType: 'Diesel' | 'Electric' | 'Hybrid' | 'Tractor PTO';
  fuelIncluded: boolean;
  operatorIncluded: boolean;
  unit: BillingUnit;
  baseRatePerUnit: number;
  minOrderUnits: number;
  serviceRadiusKm: number;
  description: string;
  photoDataUrl?: string;
  components?: MachineComponentItem[];
  locationLabel?: string;
  machineLat?: number;
  machineLng?: number;
  locationSharedAt?: string;
  isOnline: boolean;
  priceVerificationStatus?: MachinePriceVerificationStatus;
  priceVerificationNote?: string;
  priceVerifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type MachinePriceVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface OperatorOrderDecision {
  id: string;
  bookingId: string;
  customerName: string;
  customerVillage: string;
  serviceType: string;
  scheduledDate: string;
  scheduledSlot: string;
  acresOrHours: number;
  unit: string;
  amount: number;
  decision: 'accepted' | 'rejected';
  reason?: string;
  decidedAt: string;
}

export interface PartnerOperator {
  id: string;
  partnerId: string;
  partnerBusinessName: string;
  name: string;
  email: string;
  phone: string;
  assignedMachineId?: string;
  assignedMachineTitle?: string;
  assignedRegNumber?: string;
  isOnline: boolean;
  lastDutyChangeAt?: string;
  acceptedCount: number;
  rejectedCount: number;
  orderHistory: OperatorOrderDecision[];
  active: boolean;
  createdAt: string;
}

export interface TierConfig {
  id: MembershipTier;
  name: string;
  nameHindi: string;
  minBookings: number;
  minSpend: number;
  discountPercent: number;
  perks: string[];
  perksHindi: string[];
  giftReward: string;
  giftRewardHindi: string;
  accentHex: string;
  badgeLabel: string;
}

export interface GiftCatalogItem {
  id: string;
  title: string;
  titleHindi: string;
  description: string;
  descriptionHindi: string;
  category: 'Maintenance' | 'Agri Inputs' | 'Subsidy' | 'Seasonal Reward';
  minTier: MembershipTier;
  couponCode: string;
  worth: number;
  active: boolean;
}

export interface CouponDefinition {
  id: string;
  code: string;
  title: string;
  titleHindi: string;
  description: string;
  descriptionHindi: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxDiscount?: number;
  minOrderAmount?: number;
  isSeasonal: boolean;
  seasonLabel?: string;
  seasonLabelHindi?: string;
  validUntil?: string;
  active: boolean;
}

export interface BusinessStats {
  totalCustomers: number;
  totalBookings: number;
  verifiedBookings: number;
  inProgressBookings: number;
  totalVerifiedRevenue: number;
  tierDistribution: {
    Bronze: number;
    Silver: number;
    Gold: number;
    Platinum: number;
  };
  recentUpgradesCount: number;
}

export interface MaintenanceChecklistItem {
  task: string;
  taskHindi: string;
  recommendedPartOrGrade?: string;
}

export interface MaintenanceMilestone {
  id: string;
  hours: number;
  title: string;
  titleHindi: string;
  description: string;
  descriptionHindi: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  checklist: MaintenanceChecklistItem[];
}

export interface EquipmentServiceRecord {
  id: string;
  date: string;
  hoursAtService: number;
  serviceType: string;
  serviceTypeHindi?: string;
  cost?: number;
  notes: string;
  technicianName?: string;
  invoiceOrJobCardNo?: string;
}

export type EquipmentCategory =
  | 'Tractor'
  | 'Tillage'
  | 'Harvester'
  | 'Sprayer'
  | 'Pump'
  | 'Laser Leveler'
  | 'Seeder';

export interface EquipmentItem {
  id: string;
  customerId?: string; // If null, represents KrishNova community fleet machinery
  ownerType: 'farmer' | 'fleet';
  name: string;
  brand: string;
  model: string;
  regOrSerialNo: string;
  category: EquipmentCategory;
  currentHours: number;
  lastServiceDate: string;
  lastServiceHours: number;
  nextServiceDueHours: number;
  nextMilestoneTitle: string;
  nextMilestoneTitleHindi: string;
  status: 'Healthy' | 'Due Soon' | 'Overdue';
  fuelEfficiencyRating?: string; // e.g. "4.2 L/acre (Optimal)"
  assignedVillageOrHub?: string;
  serviceHistory: EquipmentServiceRecord[];
  upcomingMilestones: MaintenanceMilestone[];
  notes?: string;
}

export type CropSaleChannel = 'govt_mill' | 'direct_buyer' | 'both';

export type CropVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface GovtMspRate {
  id: string;
  cropName: string;
  cropNameHindi: string;
  mspPerQuintal: number;
  season: string;
  govtCenterType: string;
  govtCenterTypeHindi: string;
}

export interface CropListing {
  id: string;
  farmerId: string;
  farmerName: string;
  farmerMobile: string;
  village: string;
  district: string;
  state: string;
  cropName: string;
  variety: string;
  harvestStage: string;
  quantityQuintals: number;
  moisturePercent?: number;
  grade: 'A' | 'B' | 'C';
  askingPricePerQuintal: number;
  govtMspReference?: number;
  saleChannel: CropSaleChannel;
  preferredGovtMillName?: string;
  pickupAddress: string;
  description: string;
  photoDataUrl: string;
  verificationStatus: CropVerificationStatus;
  verificationNote?: string;
  verifiedAt?: string;
  status: 'open' | 'sold' | 'withdrawn';
  soldToBuyerName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CropBuyer {
  id: string;
  fullName: string;
  businessName: string;
  buyerType: 'Mandi Trader' | 'Grain / Rice / Sugar Mill' | 'FPO / Procurement Agent' | 'Agro Processor';
  email: string;
  mobile: string;
  district: string;
  state: string;
  licenseRef: string;
  verificationStatus: CropVerificationStatus;
  verificationNote?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface CropPurchaseInquiry {
  id: string;
  cropListingId: string;
  cropName: string;
  farmerId: string;
  farmerName: string;
  farmerMobile: string;
  buyerId: string;
  buyerName: string;
  buyerBusinessName: string;
  buyerMobile: string;
  buyerDistrict: string;
  channel: 'direct_buyer' | 'govt_mill';
  offeredPricePerQuintal: number;
  quantityQuintals: number;
  totalOfferAmount: number;
  pickupDate: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface SupportContact {
  name: string;
  nameHindi: string;
  mobile: string;
  whatsappNumber: string;
  email: string;
  updatedAt?: string;
}

