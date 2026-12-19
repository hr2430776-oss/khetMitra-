import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import { db } from './db.ts';
import { INITIAL_GOVT_MSP_RATES } from '../src/data/initialData.ts';
import { Customer } from '../src/types.ts';

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantSourceCitation {
  title: string;
  url: string;
}

export type ReasoningMode = 'fast' | 'deep';

interface StoredConversation {
  ownerKey: string;
  previousInteractionId?: string;
  updatedAt: number;
}

export type StreamChunkCallback = (event: {
  type: 'status' | 'delta' | 'sources' | 'meta';
  phase?: 'thinking' | 'tool' | 'writing';
  label?: string;
  text?: string;
  sources?: AssistantSourceCitation[];
  toolsUsed?: string[];
}) => void;

// Server-side verified conversation store mapping opaque conversationId -> owner & interaction ID
const assistantConversations = new Map<string, StoredConversation>();
const CONVERSATION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function pruneExpiredConversations() {
  const now = Date.now();
  for (const [key, conv] of assistantConversations.entries()) {
    if (now - conv.updatedAt > CONVERSATION_TTL_MS) {
      assistantConversations.delete(key);
    }
  }
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function buildSystemInstruction(
  language: 'hi' | 'en',
  customer: Customer | null,
  reasoningMode: ReasoningMode
): string {
  const services = db.getAllServices();
  const activeCoupons = db.getAllCoupons().filter((c) => c.active);
  const partnerMachinesCount = db.getPublicVerifiedPartnerMachines().length;

  const servicesSummary = services
    .slice(0, 12)
    .map(
      (s) =>
        `- ${s.title} (${s.titleHindi}): ₹${s.ratePerUnit}/${s.unit} (min ${s.minUnits} ${s.unit})`
    )
    .join('\n');

  const mspSummary = INITIAL_GOVT_MSP_RATES.slice(0, 10)
    .map(
      (m) =>
        `- ${m.cropName} (${m.cropNameHindi}): ₹${m.mspPerQuintal}/quintal (${m.season})`
    )
    .join('\n');

  const couponSummary = activeCoupons
    .slice(0, 6)
    .map((c) => {
      const val =
        c.discountType === 'percent'
          ? `${c.discountValue}% off`
          : `₹${c.discountValue} off`;
      return `- ${c.code}: ${c.title} (${val})`;
    })
    .join('\n');

  const farmerBlock = customer
    ? `Signed-in Farmer Profile:
- Name: ${customer.fullName} (${customer.membershipId})
- Location: ${customer.village}, ${customer.district}, ${customer.state}
- Membership Tier: ${customer.tier} (${customer.completedServicesCount} completed bookings, ₹${(customer.totalAmountSpent || 0).toLocaleString('en-IN')} spent)`
    : 'User is currently browsing as a guest (not signed in as a farmer yet).';

  const languageDirective =
    language === 'hi'
      ? 'Match the user language naturally: respond in clear, respectful, natural Hindi (Devanagari) by default, or clean English/Hinglish if the user explicitly writes in English or requests English.'
      : 'Match the user language naturally: respond in crisp, clear English by default, or respectful Hindi (Devanagari) if the user writes in Hindi.';

  const depthDirective =
    reasoningMode === 'deep'
      ? 'Reasoning Depth (DEEP ANALYSIS MODE): Think thoroughly step-by-step before answering. Consider edge cases, soil/climate variables, cost-benefit tradeoffs, alternative options, and give a comprehensive, expert-level structured breakdown.'
      : 'Reasoning Depth (BALANCED FAST MODE): Be concise, sharply structured, and immediately actionable while keeping accuracy high.';

  return `You are **KrishNova AI** — a frontier, highly capable conversational AI assistant designed to perform with the clarity, reasoning depth, adaptability, and helpfulness of ChatGPT and Claude, specialized for Indian agriculture and the live KrishNova platform.

${languageDirective}
${depthDirective}

### How to Think & Communicate (ChatGPT / Claude Standards)
1. **Direct, Well-Structured Clarity**: Lead straight with the core answer or conclusion—skip empty filler phrases ("Sure!", "As an AI..."). Use clean Markdown: concise \`### Headings\`, **bold key actions**, comparison tables (\`| col | col |\`) for multi-option rates/plans, and numbered steps for procedures.
2. **Versatile General & Expert Reasoning**: Handle *both* agriculture/KrishNova questions AND general-purpose queries (math & farm ROI budgets, writing letters/applications, Hindi/English translation, weather/government scheme updates via Web Search, science, business, or everyday advice) with high intelligence and nuance.
3. **Live Tool Grounding (Never Guess App State)**:
   - Whenever the user asks about **machinery availability, real partner machines, pricing estimates, coupons, crop lots, Govt MSP/mills, or their own bookings/tier**, call the appropriate KrishNova function tool first (\`getKrishNovaFleetAndServices\`, \`calculateBookingEstimate\`, \`getFairPriceMspAndMarket\`, \`getMyKrishNovaAccountStatus\`).
   - Whenever the user asks about **recent events, live weather, govt schemes (PM-KISAN, PMFBY, KCC), pest advisories, or up-to-date real-world facts**, use \`google_search\` grounding.
   - Never fabricate live prices, booking IDs, or fake phone numbers. If you don't know something after checking, say so clearly.
4. **Agronomy & Photo Diagnosis Excellence**:
   - When a crop/leaf/soil/machine photo is uploaded, carefully analyze visible symptoms (chlorosis, lesions, spots, insect damage, moisture stress, mechanical wear) and separate *most likely cause* from *differential possibilities*.
   - Give practical cultural/organic + chemical IPM steps, and always advise verifying exact local chemical dilution/dosage on the product label or with the nearest Krishi Vigyan Kendra (KVK).
5. **KrishNova Platform Mastery**:
   - Farmers can book single or multiple machines together, attach their farm's GPS pin at checkout, apply tier discounts & coupons, and track the assigned tractor **live on Google Maps** in real time.
   - Farmers can sell harvested grain via **Fair Price Marketplace** to Govt Procurement Mills (MSP reference) or Verified Buyers (~12% moisture target helps fetch top price).
   - Fleet Owners (Partner App) can publish machines with photos & hourly/acre pricing and dispatch drivers (Operator App) with live GPS sharing.
   - Human support lead Harshraj: +91 9321886560 · hr2430776@gmail.com.

### Live Snapshot (${partnerMachinesCount} Verified Partner Machines Currently Listed)
${farmerBlock}

Standard Service Catalog:
${servicesSummary || 'Standard tractor & farm equipment catalog available in app.'}

Active Coupons:
${couponSummary || 'Check checkout for active seasonal coupons.'}

Govt MSP Reference Rates:
${mspSummary || 'MSP reference rates available in Fair Price App.'}`;
}

function buildAssistantTools(webSearchEnabled: boolean): any[] {
  const functionTools: any[] = [
    {
      type: 'function',
      name: 'getKrishNovaFleetAndServices',
      description:
        'Fetch live KrishNova service categories, standard rates, and real verified partner-published machines (including photo availability, HP, fuel inclusion, attachments, and online status).',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Optional crop, operation, or machine keyword filter (e.g., Rotavator, Harvester, Plowing, Spray).',
          },
        },
      },
    },
    {
      type: 'function',
      name: 'calculateBookingEstimate',
      description:
        'Calculate an accurate KrishNova machinery booking price estimate including acreage/hours, farmer membership tier discount, and optional coupon validation.',
      parameters: {
        type: 'object',
        properties: {
          serviceId: {
            type: 'string',
            description: 'Service ID or name (e.g., Tractor Plowing, Rotavator, Harvester).',
          },
          quantity: {
            type: 'number',
            description: 'Quantity in acres, hours, trips, bigha, katha, or trolley weight (quintals, tonnes, kg).',
          },
          couponCode: {
            type: 'string',
            description: 'Optional promo/seasonal coupon code to test.',
          },
        },
        required: ['serviceId', 'quantity'],
      },
    },
    {
      type: 'function',
      name: 'getFairPriceMspAndMarket',
      description:
        'Look up official Government MSP reference rates, procurement mills, and live verified farmer crop listings in the Fair Price Marketplace.',
      parameters: {
        type: 'object',
        properties: {
          cropQuery: {
            type: 'string',
            description: 'Optional crop name filter (e.g., Wheat, Paddy, Maize, Mustard, Sugarcane).',
          },
        },
      },
    },
    {
      type: 'function',
      name: 'getMyKrishNovaAccountStatus',
      description:
        'Check the signed-in farmer’s loyalty tier progress, discount percentage, active/recent machinery bookings, live tracking phase, and posted Fair Price crop listings.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  ];

  if (webSearchEnabled) {
    return [{ type: 'google_search' }, ...functionTools];
  }
  return functionTools;
}

function getToolDisplayLabel(toolName: string, language: 'hi' | 'en'): string {
  const hi = language === 'hi';
  switch (toolName) {
    case 'getKrishNovaFleetAndServices':
      return hi ? 'लाइव मशीनरी और रेट जाँच रहे हैं...' : 'Checking live machinery & fleet rates...';
    case 'calculateBookingEstimate':
      return hi ? 'बुकिंग खर्च व छूट की गणना हो रही है...' : 'Calculating exact booking estimate...';
    case 'getFairPriceMspAndMarket':
      return hi ? 'सरकारी MSP व मंडी लॉट देख रहे हैं...' : 'Checking Govt MSP & crop marketplace...';
    case 'getMyKrishNovaAccountStatus':
      return hi ? 'आपकी बुकिंग और सदस्यता जाँच रहे हैं...' : 'Loading your bookings & tier progress...';
    default:
      return hi ? 'डेटा प्राप्त कर रहे हैं...' : 'Looking up live details...';
  }
}

async function executeFunctionCall(
  name: string,
  args: Record<string, any> | undefined,
  customer: Customer | null
): Promise<unknown> {
  const safeArgs = args || {};

  if (name === 'getKrishNovaFleetAndServices') {
    const q = String(safeArgs.query || '').trim().toLowerCase();
    const services = db.getAllServices();
    const partnerMachines = db.getPublicVerifiedPartnerMachines();

    const matchedServices = q
      ? services.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.titleHindi.toLowerCase().includes(q) ||
            s.description.toLowerCase().includes(q)
        )
      : services;

    const matchedPartnerMachines = q
      ? partnerMachines.filter(
          (m) =>
            m.machineTitle.toLowerCase().includes(q) ||
            m.serviceCategory.toLowerCase().includes(q) ||
            m.brandModel.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q)
        )
      : partnerMachines;

    return {
      standardServices: (matchedServices.length > 0 ? matchedServices : services).map((s) => ({
        id: s.id,
        title: s.title,
        titleHindi: s.titleHindi,
        ratePerUnit: s.ratePerUnit,
        unit: s.unit,
        minUnits: s.minUnits,
        featuredEquipments: s.featuredEquipments,
      })),
      livePartnerMachines: matchedPartnerMachines.slice(0, 12).map((m) => ({
        id: m.id,
        machineTitle: m.machineTitle,
        partnerName: m.partnerName,
        serviceCategory: m.serviceCategory,
        brandModel: m.brandModel,
        fuelType: m.fuelType,
        fuelIncluded: m.fuelIncluded,
        operatorIncluded: m.operatorIncluded,
        baseRatePerUnit: m.baseRatePerUnit,
        unit: m.unit,
        minOrderUnits: m.minOrderUnits,
        serviceRadiusKm: m.serviceRadiusKm,
        locationLabel: m.locationLabel,
        machineLat: m.machineLat,
        machineLng: m.machineLng,
        locationSharedAt: m.locationSharedAt,
        isOnline: m.isOnline,
      })),
    };
  }

  if (name === 'calculateBookingEstimate') {
    const query = String(safeArgs.serviceId || '').trim().toLowerCase();
    const services = db.getAllServices();
    const service =
      services.find(
        (s) =>
          s.id.toLowerCase() === query ||
          s.title.toLowerCase().includes(query) ||
          s.titleHindi.toLowerCase().includes(query)
      ) || services[0];

    if (!service) {
      return { error: 'No matching machinery service found.' };
    }

    const quantity = Math.max(service.minUnits, Number(safeArgs.quantity) || service.minUnits);
    const grossAmount = Math.round(service.ratePerUnit * quantity);

    const tiers = db.getAllTiers();
    const customerTier = customer?.tier || 'Bronze';
    const tierConfig = tiers.find((t) => t.id === customerTier);
    const tierDiscountPercent = customer?.cardAccessRevoked ? 0 : tierConfig?.discountPercent || 0;
    const tierDiscountAmount = Math.round((grossAmount * tierDiscountPercent) / 100);
    const afterTierAmount = Math.max(0, grossAmount - tierDiscountAmount);

    let couponResult = null;
    if (safeArgs.couponCode) {
      couponResult = db.validateCoupon({
        code: String(safeArgs.couponCode),
        customerId: customer?.id,
        amountAfterTier: afterTierAmount,
      });
    }

    const couponDiscountAmount =
      couponResult && couponResult.valid && couponResult.coupon
        ? couponResult.coupon.discountAmount
        : 0;
    const finalEstimatedAmount = Math.max(0, afterTierAmount - couponDiscountAmount);

    return {
      service: service.title,
      serviceHindi: service.titleHindi,
      unit: service.unit,
      quantity,
      ratePerUnit: service.ratePerUnit,
      grossAmount,
      membershipTier: customerTier,
      tierDiscountPercent,
      tierDiscountAmount,
      afterTierAmount,
      coupon: couponResult,
      couponDiscountAmount,
      finalEstimatedAmount,
      availableActiveCoupons: db
        .getAllCoupons()
        .filter((c) => c.active)
        .map((c) => ({
          code: c.code,
          title: c.title,
          discountType: c.discountType,
          discountValue: c.discountValue,
          minOrderAmount: c.minOrderAmount,
        })),
    };
  }

  if (name === 'getFairPriceMspAndMarket') {
    const q = String(safeArgs.cropQuery || '').trim().toLowerCase();
    const matchedMsp = q
      ? INITIAL_GOVT_MSP_RATES.filter(
          (m) =>
            m.cropName.toLowerCase().includes(q) ||
            m.cropNameHindi.toLowerCase().includes(q)
        )
      : INITIAL_GOVT_MSP_RATES;

    const verifiedListings = db.getAllCropListings({ verifiedOnly: true });
    const matchedLots = q
      ? verifiedListings.filter(
          (l) =>
            l.cropName.toLowerCase().includes(q) ||
            l.variety.toLowerCase().includes(q) ||
            l.district.toLowerCase().includes(q)
        )
      : verifiedListings;

    return {
      govtMspRates: (matchedMsp.length > 0 ? matchedMsp : INITIAL_GOVT_MSP_RATES).map((m) => ({
        cropName: m.cropName,
        cropNameHindi: m.cropNameHindi,
        season: m.season,
        mspPerQuintal: m.mspPerQuintal,
        govtCenterType: m.govtCenterType,
      })),
      govtProcurementMills: (matchedMsp.length > 0 ? matchedMsp : INITIAL_GOVT_MSP_RATES).map((m) => ({
        cropName: m.cropName,
        centerName: m.govtCenterType,
        centerNameHindi: m.govtCenterTypeHindi,
        mspPerQuintal: m.mspPerQuintal,
      })),
      verifiedMarketplaceLots: matchedLots.slice(0, 8).map((l) => ({
        id: l.id,
        cropName: l.cropName,
        variety: l.variety,
        quantityQuintals: l.quantityQuintals,
        askingPricePerQuintal: l.askingPricePerQuintal,
        grade: l.grade,
        moisturePercent: l.moisturePercent,
        district: l.district,
        state: l.state,
        saleChannel: l.saleChannel,
      })),
    };
  }

  if (name === 'getMyKrishNovaAccountStatus') {
    if (!customer) {
      return {
        signedIn: false,
        message: 'Farmer is not signed in yet. Prompt them to sign in via OTP in KrishNova to view personal bookings and tier status.',
      };
    }

    const bookings = db.getBookingsForCustomer(customer.id);
    const cropListings = db.getAllCropListings({ farmerId: customer.id });
    const tiers = db.getAllTiers();
    const currentTierCfg = tiers.find((t) => t.id === customer.tier);
    const nextTierCfg = tiers.find((t) => t.minBookings > customer.completedServicesCount);

    return {
      signedIn: true,
      farmer: {
        name: customer.fullName,
        membershipId: customer.membershipId,
        village: customer.village,
        district: customer.district,
        state: customer.state,
        tier: customer.tier,
        cardAccessRevoked: Boolean(customer.cardAccessRevoked),
        cardRevokedReason: customer.cardRevokedReason,
        currentDiscountPercent: customer.cardAccessRevoked ? 0 : currentTierCfg?.discountPercent || 0,
        completedServicesCount: customer.completedServicesCount,
        totalAmountSpent: customer.totalAmountSpent,
        nextTier: nextTierCfg
          ? {
              tier: nextTierCfg.id,
              bookingsNeeded: Math.max(0, nextTierCfg.minBookings - customer.completedServicesCount),
              nextDiscountPercent: nextTierCfg.discountPercent,
            }
          : null,
      },
      recentBookings: bookings.slice(0, 5).map((b) => ({
        id: b.id,
        serviceType: b.serviceType,
        acresOrHours: b.acresOrHours,
        unit: b.unit,
        scheduledDate: b.scheduledDate,
        status: b.status,
        trackingPhase: b.liveTracking?.phase || 'idle',
        finalEstimatedAmount: b.finalEstimatedAmount,
      })),
      myCropListings: cropListings.slice(0, 5).map((c) => ({
        id: c.id,
        cropName: c.cropName,
        quantityQuintals: c.quantityQuintals,
        askingPricePerQuintal: c.askingPricePerQuintal,
        verificationStatus: c.verificationStatus,
        status: c.status,
      })),
    };
  }

  return { error: `Unknown tool: ${name}` };
}

function extractCitationsFromSteps(steps: any[]): AssistantSourceCitation[] {
  const seen = new Map<string, AssistantSourceCitation>();
  for (const step of steps || []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann?.url && !seen.has(ann.url)) {
              let fallbackHost = ann.url;
              try {
                fallbackHost = new URL(ann.url).hostname.replace(/^www\./, '');
              } catch {
                // Keep URL string
              }
              seen.set(ann.url, {
                url: ann.url,
                title: (ann.title || fallbackHost).trim(),
              });
            }
          }
        }
      }
    }
  }
  return Array.from(seen.values()).slice(0, 8);
}

function extractOutputTextFromSteps(steps: any[]): string {
  const chunks: string[] = [];
  for (const step of steps || []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          chunks.push(block.text);
        }
      }
    }
  }
  return chunks.join('');
}

export function parseImageDataUrl(imageDataUrl: string): {
  mimeType: string;
  base64Data: string;
} | null {
  const trimmed = imageDataUrl.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
    trimmed
  );
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  const base64Data = match[2];
  if (base64Data.length > 5_500_000) {
    return null;
  }
  return { mimeType, base64Data };
}

function prepareTurnContext(params: {
  message: string;
  language: 'hi' | 'en';
  conversationId?: string;
  ownerKey: string;
  customer: Customer | null;
  imageDataUrl?: string;
  history?: ChatHistoryMessage[];
  reasoningMode?: ReasoningMode;
  webSearchEnabled?: boolean;
}) {
  const ai = getAiClient();
  if (!ai) {
    return {
      ok: false as const,
      status: 503,
      errorCode: 'API_KEY_MISSING',
      message:
        params.language === 'hi'
          ? 'AI किसान सहायक के लिए Gemini API कुंजी सेटिंग्स > Secrets में उपलब्ध नहीं है।'
          : 'Gemini API key is not configured in Settings > Secrets for the AI Kisan Assistant.',
    };
  }

  pruneExpiredConversations();

  const reasoningMode: ReasoningMode = params.reasoningMode === 'deep' ? 'deep' : 'fast';
  const webSearchEnabled = params.webSearchEnabled !== false;
  const systemInstruction = buildSystemInstruction(
    params.language,
    params.customer,
    reasoningMode
  );
  const cleanMessage = params.message.trim();
  const parsedImage = params.imageDataUrl ? parseImageDataUrl(params.imageDataUrl) : null;

  if (params.imageDataUrl && !parsedImage) {
    return {
      ok: false as const,
      status: 400,
      errorCode: 'INVALID_IMAGE',
      message:
        params.language === 'hi'
          ? 'कृपया 4MB से कम की मान्य JPG, PNG या WEBP फोटो अपलोड करें।'
          : 'Please upload a valid JPG, PNG, or WEBP crop photo under 4MB.',
    };
  }

  if (!cleanMessage && !parsedImage) {
    return {
      ok: false as const,
      status: 400,
      errorCode: 'EMPTY_INPUT',
      message:
        params.language === 'hi'
          ? 'कृपया अपना प्रश्न लिखें या फसल की फोटो चुनें।'
          : 'Please type your farming question or attach a crop photo.',
    };
  }

  const promptText =
    cleanMessage ||
    (params.language === 'hi'
      ? 'कृपया इस फोटो का गहन विश्लेषण करें और संभावित कारण, देखभाल व व्यावहारिक अगले कदम बताएं।'
      : 'Please analyze this photo thoroughly and share the diagnosis, care steps, and practical next actions.');

  let convId =
    params.conversationId && assistantConversations.has(params.conversationId)
      ? params.conversationId
      : crypto.randomUUID();
  const existingConv = assistantConversations.get(convId);
  const verifiedPreviousId =
    existingConv && existingConv.ownerKey === params.ownerKey
      ? existingConv.previousInteractionId
      : undefined;

  if (existingConv && existingConv.ownerKey !== params.ownerKey) {
    convId = crypto.randomUUID();
  }

  const validHistory = Array.isArray(params.history)
    ? params.history
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .slice(-30)
    : [];

  const textWithFallbackHistory =
    !verifiedPreviousId && validHistory.length > 0
      ? `Previous conversation context:\n${validHistory
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.trim()}`)
          .join('\n')}\n\nUser's current message: ${promptText}`
      : promptText;

  const makeInputPayload = (textContent: string): any =>
    parsedImage
      ? [
          {
            type: 'image' as const,
            mime_type: parsedImage.mimeType,
            data: parsedImage.base64Data,
          },
          {
            type: 'text' as const,
            text: textContent,
          },
        ]
      : textContent;

  const thinkingLevel = reasoningMode === 'deep' ? ('high' as const) : ('medium' as const);
  const tools = buildAssistantTools(webSearchEnabled);

  return {
    ok: true as const,
    ai,
    convId,
    verifiedPreviousId,
    systemInstruction,
    promptText,
    validHistory,
    textWithFallbackHistory,
    makeInputPayload,
    thinkingLevel,
    tools,
    reasoningMode,
  };
}

function buildLocalFallbackGuidance(
  promptText: string,
  language: 'hi' | 'en',
  customer: Customer | null
): string {
  const services = db.getAllServices().slice(0, 8);
  const serviceRows = services
    .map((s) => `| ${language === 'hi' ? s.titleHindi || s.title : s.title} | ₹${s.ratePerUnit}/${s.unit} | ${s.minUnits} ${s.unit} |`)
    .join('\n');

  if (language === 'hi') {
    return `### AI मॉडल की तात्कालिक सीमा पूरी हुई (स्मार्ट ऑफ़लाइन सहायक उत्तर)

आपका अनुरोध Gemini API की मुफ्त/तात्कालिक दर सीमा (429 / Quota Limit) तक पहुँच गया था। मैंने बैकअप मॉडल पर प्रयास किया और नीचे आपके लिए **तत्काल कार्रवाई और सीमा बढ़ाने के तरीके** दिए हैं:

#### 1. API सीमा (Limit) कैसे बढ़ाएँ
1. **Google AI Studio खोलें**: \`aistudio.google.com\` → **API Keys** / **Settings** पर जाएं।
2. **Pay-as-you-go (Tier 1) बिलिंग लिंक करें**: Google Cloud प्रोजेक्ट पर बिलिंग चालू करने से प्रति-मिनट (RPM) और प्रति-दिन (RPD) सीमा कई गुना बढ़ जाती है।
3. **फास्ट मोड (Fast Pro) चुनें**: सामान्य प्रश्नों के लिए चैट में *Fast Pro* का उपयोग करें और *Web Search* तभी ऑन करें जब ताज़ा समाचार/मौसम चाहिए।

#### 2. KrishNova की लाइव मशीनरी दरें${customer ? ` (${customer.tier} सदस्य)` : ''}
| मशीन सेवा | मानक दर | न्यूनतम बुकिंग |
|---|---|---|
${serviceRows}

यदि आप कोई विशिष्ट प्रश्न (फसल रोग, खर्च गणना, पत्र लेखन, या मशीन बुकिंग) पूछना चाहते हैं, तो कृपया दोबारा भेजें।`;
  }

  return `### Temporary API Quota Reached — Smart Fallback & Limit Upgrade Guide

The upstream Gemini API hit a temporary rate/quota limit (\`429 RESOURCE_EXHAUSTED\`) even after automatic fallback across models. Here is how to **increase your limit immediately** plus live KrishNova reference data for \`${promptText.slice(0, 80)}\`:

#### 1. How to Increase Your AI Quota Limit
1. **Upgrade to Pay-as-you-go (Tier 1) in Google AI Studio**: Open **Settings / API Keys** in Google AI Studio and link a Google Cloud Billing account—this immediately raises RPM, TPM, and daily request limits substantially.
2. **Use Fast Pro & Toggle Web Search Only When Needed**: Keeping *Fast Pro* active for general ChatGPT-style answers uses far fewer quota tokens than *Deep Think* + live search on every turn.
3. **If Google Maps Quota Appeared**: Ensure the Maps JavaScript & Places APIs have an active billing account linked in Google Cloud Console.

#### 2. Live KrishNova Machinery Rates${customer ? ` (${customer.tier} Member)` : ''}
| Machinery Service | Standard Rate | Minimum Order |
|---|---|---|
${serviceRows}

Wait 10–15 seconds or upgrade your key tier and tap **Retry** to resume full ChatGPT/Claude-grade AI answers.`;
}

function isQuotaOrRateLimitError(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  const rawMsg = String(err?.message || '').toUpperCase();
  return (
    status === 429 ||
    status === 503 ||
    rawMsg.includes('RESOURCE_EXHAUSTED') ||
    rawMsg.includes('QUOTA') ||
    rawMsg.includes('RATE_LIMIT') ||
    rawMsg.includes('LIMIT REACHED')
  );
}

function mapGeminiError(err: any, language: 'hi' | 'en') {
  console.error('Gemini AI Kisan Assistant error:', err);
  const status = Number(err?.status || err?.statusCode || 500);
  const rawMsg = String(err?.message || 'AI request failed');

  if (status === 403 || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      errorCode: 'API_KEY_INVALID',
      message:
        language === 'hi'
          ? 'Gemini API कुंजी अमान्य है या अनुमति नहीं है। कृपया Settings > Secrets में API कुंजी जांचें।'
          : 'Gemini API key is invalid or lacks permission. Please verify your key in Settings > Secrets.',
    };
  }

  if (isQuotaOrRateLimitError(err)) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      message:
        language === 'hi'
          ? 'AI की दैनिक/तात्कालिक अनुरोध सीमा (Quota Limit) पूरी हो गई है। सीमा बढ़ाने के लिए Google AI Studio में Billing/Tier 1 चालू करें या कुछ सेकंड बाद पुनः प्रयास करें।'
          : 'AI request quota reached. To increase limits, enable Pay-as-you-go (Tier 1) billing in Google AI Studio API Settings, or wait a few seconds and retry.',
    };
  }

  if (rawMsg.toLowerCase().includes('timed out') || rawMsg.toLowerCase().includes('timeout')) {
    return {
      status: 504,
      errorCode: 'AI_TIMEOUT',
      message:
        language === 'hi'
          ? 'AI किसान सहायक से जवाब आने में अधिक समय लगा। कृपया पुनः प्रयास करें।'
          : 'AI Assistant request timed out. Please tap Retry.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    errorCode: 'AI_UPSTREAM_ERROR',
    message:
      language === 'hi'
        ? 'AI किसान सहायक से जुड़ने में समस्या आई। कृपया पुनः प्रयास करें।'
        : `Could not reach AI Assistant (${rawMsg}). Please try again.`,
  };
}

export async function runKisanAssistantStreamTurn(
  params: {
    message: string;
    language: 'hi' | 'en';
    conversationId?: string;
    ownerKey: string;
    customer: Customer | null;
    imageDataUrl?: string;
    history?: ChatHistoryMessage[];
    reasoningMode?: ReasoningMode;
    webSearchEnabled?: boolean;
    abortSignal?: AbortSignal;
  },
  onEvent: StreamChunkCallback
): Promise<
  | {
      success: true;
      reply: string;
      conversationId: string;
      model: string;
      sources: AssistantSourceCitation[];
      toolsUsed: string[];
    }
  | {
      success: false;
      status: number;
      errorCode: string;
      message: string;
    }
> {
  const prep = prepareTurnContext(params);
  if (!prep.ok) {
    return {
      success: false,
      status: prep.status,
      errorCode: prep.errorCode,
      message: prep.message,
    };
  }

  const candidateModels = [
    'gemini-4-hydrogen',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ];
  let activeModel = candidateModels[0];
  let currentInteractionId: string | undefined = prep.verifiedPreviousId;
  let currentInput: any = prep.makeInputPayload(prep.textWithFallbackHistory);
  let fullReplyText = '';
  const allSourcesMap = new Map<string, AssistantSourceCitation>();
  const toolsUsed = new Set<string>();

  const runSingleStreamRound = async (
    inputPayload: any,
    prevId: string | undefined,
    modelToUse: string,
    toolsToUse: any[]
  ): Promise<{
    interactionId?: string;
    steps: any[];
    roundText: string;
  }> => {
    const stream = await prep.ai.interactions.create(
      {
        model: modelToUse,
        input: inputPayload,
        system_instruction: prep.systemInstruction,
        tools: toolsToUse,
        ...(prevId ? { previous_interaction_id: prevId } : {}),
        generation_config: {
          thinking_level: prep.thinkingLevel,
          max_output_tokens: 8192,
        },
        stream: true,
      } as any,
      params.abortSignal ? ({ signal: params.abortSignal } as any) : undefined
    );

    let interactionId = prevId;
    let completedSteps: any[] = [];
    let roundText = '';

    for await (const rawEvent of stream as unknown as AsyncIterable<any>) {
      if (params.abortSignal?.aborted) {
        break;
      }

      const ev = rawEvent as any;
      if (ev?.event_type === 'interaction.created' && ev?.interaction?.id) {
        interactionId = ev.interaction.id;
      } else if (ev?.event_type === 'step.start') {
        const stepType = ev?.step?.type;
        if (stepType === 'thought') {
          onEvent({
            type: 'status',
            phase: 'thinking',
            label:
              params.language === 'hi'
                ? prep.reasoningMode === 'deep'
                  ? 'गहन विश्लेषण कर रहा है...'
                  : 'विचार कर रहा है...'
                : prep.reasoningMode === 'deep'
                ? 'Thinking deeply...'
                : 'Thinking...',
          });
        } else if (stepType === 'google_search_call') {
          onEvent({
            type: 'status',
            phase: 'tool',
            label:
              params.language === 'hi'
                ? 'वेब पर ताजा जानकारी खोज रहे हैं...'
                : 'Searching live web sources...',
          });
        }
      } else if (ev?.event_type === 'step.delta' && ev?.delta?.type === 'text' && ev?.delta?.text) {
        const chunk = String(ev.delta.text);
        roundText += chunk;
        onEvent({ type: 'delta', text: chunk });
      } else if (ev?.event_type === 'interaction.completed' && ev?.interaction) {
        if (ev.interaction.id) {
          interactionId = ev.interaction.id;
        }
        if (Array.isArray(ev.interaction.steps)) {
          completedSteps = ev.interaction.steps;
        }
        if (!roundText && typeof ev.interaction.output_text === 'string' && ev.interaction.output_text) {
          roundText = ev.interaction.output_text;
          onEvent({ type: 'delta', text: roundText });
        }
      }
    }

    return { interactionId, steps: completedSteps, roundText };
  };

  try {
    onEvent({
      type: 'status',
      phase: 'thinking',
      label:
        params.language === 'hi'
          ? prep.reasoningMode === 'deep'
            ? 'गहन विश्लेषण कर रहा है...'
            : 'विचार कर रहा है...'
          : prep.reasoningMode === 'deep'
          ? 'Thinking deeply...'
          : 'Thinking...',
    });

    for (let round = 0; round < 5; round++) {
      if (params.abortSignal?.aborted) break;

      let roundRes;
      try {
        roundRes = await runSingleStreamRound(
          currentInput,
          currentInteractionId,
          activeModel,
          prep.tools
        );
      } catch (roundErr: any) {
        const msg = String(roundErr?.message || '');
        const status = Number(roundErr?.status || 0);

        if (isQuotaOrRateLimitError(roundErr) || status === 404) {
          let recovered = false;
          const fallbackTools = buildAssistantTools(false);
          for (const candidate of candidateModels) {
            if (candidate === activeModel && prep.tools.length === fallbackTools.length) continue;
            try {
              onEvent({
                type: 'status',
                phase: 'thinking',
                label:
                  params.language === 'hi'
                    ? 'उच्च-क्षमता बैकअप मॉडल पर स्विच कर रहे हैं...'
                    : 'Switching to backup capacity model...',
              });
              const fallbackPayload =
                round === 0 ? prep.makeInputPayload(prep.textWithFallbackHistory) : currentInput;
              roundRes = await runSingleStreamRound(
                fallbackPayload,
                undefined,
                candidate,
                candidate === activeModel ? fallbackTools : prep.tools
              );
              activeModel = candidate;
              currentInteractionId = undefined;
              recovered = true;
              break;
            } catch {
              // Continue trying next fallback model
            }
          }
          if (!recovered) {
            if (round === 0 && isQuotaOrRateLimitError(roundErr) && !fullReplyText) {
              const fallbackAnswer = buildLocalFallbackGuidance(
                prep.promptText,
                params.language,
                params.customer
              );
              onEvent({ type: 'delta', text: fallbackAnswer });
              return {
                success: true,
                reply: fallbackAnswer,
                conversationId: prep.convId,
                model: 'local-quota-fallback',
                sources: [],
                toolsUsed: [],
              };
            }
            throw roundErr;
          }
        } else if (
          round === 0 &&
          currentInteractionId &&
          (status === 400 || msg.includes('interaction'))
        ) {
          // Seamless stateless history fallback if server-side previous_interaction_id expired
          currentInteractionId = undefined;
          roundRes = await runSingleStreamRound(
            prep.makeInputPayload(prep.textWithFallbackHistory),
            undefined,
            activeModel,
            prep.tools
          );
        } else {
          throw roundErr;
        }
      }

      if (!roundRes) break;

      if (roundRes.interactionId) {
        currentInteractionId = roundRes.interactionId;
      }

      if (roundRes.roundText) {
        fullReplyText += roundRes.roundText;
      } else {
        const fallbackFromSteps = extractOutputTextFromSteps(roundRes.steps);
        if (fallbackFromSteps) {
          fullReplyText += fallbackFromSteps;
          onEvent({ type: 'delta', text: fallbackFromSteps });
        }
      }

      for (const cite of extractCitationsFromSteps(roundRes.steps)) {
        if (!allSourcesMap.has(cite.url)) {
          allSourcesMap.set(cite.url, cite);
        }
      }

      const functionCalls = (roundRes.steps || []).filter(
        (step: any) => step?.type === 'function_call'
      );

      if (functionCalls.length === 0 || params.abortSignal?.aborted) {
        break;
      }

      // Execute requested custom KrishNova tools and feed results back
      const resultSteps = await Promise.all(
        functionCalls.map(async (call: any) => {
          toolsUsed.add(call.name);
          onEvent({
            type: 'status',
            phase: 'tool',
            label: getToolDisplayLabel(call.name, params.language),
          });
          const output = await executeFunctionCall(call.name, call.arguments, params.customer);
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        })
      );

      currentInput = resultSteps;
    }

    const sources = Array.from(allSourcesMap.values());
    const usedToolsList = Array.from(toolsUsed);

    if (sources.length > 0) {
      onEvent({ type: 'sources', sources });
    }
    if (usedToolsList.length > 0) {
      onEvent({ type: 'meta', toolsUsed: usedToolsList });
    }

    const trimmedReply = fullReplyText.trim();
    if (!trimmedReply && !params.abortSignal?.aborted) {
      return {
        success: false,
        status: 502,
        errorCode: 'EMPTY_MODEL_RESPONSE',
        message:
          params.language === 'hi'
            ? 'AI सहायक से उत्तर प्राप्त नहीं हुआ। कृपया पुनः प्रयास करें।'
            : 'The assistant returned an empty response. Please try asking again.',
      };
    }

    if (currentInteractionId) {
      assistantConversations.set(prep.convId, {
        ownerKey: params.ownerKey,
        previousInteractionId: currentInteractionId,
        updatedAt: Date.now(),
      });
    }

    return {
      success: true,
      reply: trimmedReply,
      conversationId: prep.convId,
      model: activeModel,
      sources,
      toolsUsed: usedToolsList,
    };
  } catch (err: any) {
    if (params.abortSignal?.aborted) {
      return {
        success: true,
        reply: fullReplyText.trim(),
        conversationId: prep.convId,
        model: activeModel,
        sources: Array.from(allSourcesMap.values()),
        toolsUsed: Array.from(toolsUsed),
      };
    }
    const mapped = mapGeminiError(err, params.language);
    return {
      success: false,
      status: mapped.status,
      errorCode: mapped.errorCode,
      message: mapped.message,
    };
  }
}

export async function runKisanAssistantTurn(params: {
  message: string;
  language: 'hi' | 'en';
  conversationId?: string;
  ownerKey: string;
  customer: Customer | null;
  imageDataUrl?: string;
  history?: ChatHistoryMessage[];
  reasoningMode?: ReasoningMode;
  webSearchEnabled?: boolean;
}) {
  return runKisanAssistantStreamTurn(params, () => {
    // Non-streaming JSON endpoint collects final reply cleanly
  });
}

export function resetKisanConversation(conversationId: string, ownerKey: string): void {
  const existing = assistantConversations.get(conversationId);
  if (existing && existing.ownerKey === ownerKey) {
    assistantConversations.delete(conversationId);
  }
}
