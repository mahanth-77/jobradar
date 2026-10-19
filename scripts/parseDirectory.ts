import fs from 'fs';

const directoryRaw = {
  A: {
    category: 'Big Tech and global product companies',
    items: "Google, Microsoft, Amazon, Apple, Meta, Netflix, NVIDIA, Qualcomm, Intel, AMD, Broadcom, Cisco, IBM, Oracle, Adobe, Salesforce, ServiceNow, SAP, Workday, Intuit, PayPal, LinkedIn, Uber, Airbnb, Atlassian, Booking.com, Expedia Group, Walmart Global Tech, Target, eBay, Dell Technologies, Hewlett Packard Enterprise (HPE), HP Inc., Motorola Solutions, Ericsson, Nokia, Samsung R&D, Sony, Siemens, Bosch, Philips, GE HealthCare, Schneider Electric, Red Hat, VMware / Broadcom, Cloudflare, Akamai, Snowflake, Databricks, MongoDB, Elastic, Confluent, Nutanix, Pure Storage, Rubrik, Cohesity, Palo Alto Networks, Fortinet, CrowdStrike, Zscaler, F5, Juniper Networks, Autodesk, Synopsys, Cadence Design Systems, Arm, Micron Technology, Western Digital, Seagate, Texas Instruments, Applied Materials, Lam Research, KLA, Teradyne"
  },
  B: {
    category: 'Indian product companies — e-commerce, consumer internet and marketplaces',
    items: "Flipkart, Myntra, Meesho, Snapdeal, IndiaMART, Info Edge, Naukri.com, Jeevansathi, 99acres, OLX India, Quikr, Nykaa, FirstCry, Lenskart, BigBasket, JioMart, Blinkit, Zepto, Swiggy, Zomato, Eternal, Dream11, Games24x7, MPL, Acko, Policybazaar, Paisabazaar, NoBroker, Urban Company, Cars24, Spinny, CarDekho, Porter, Delhivery, BlackBuck, Shiprocket, OfBusiness, Moglix, Udaan, Infra.Market, Zetwerk"
  },
  C: {
    category: 'Indian SaaS, enterprise software, developer tools and fintech',
    items: "Zoho, Freshworks, Chargebee, Postman, BrowserStack, Hasura, Whatfix, Druva, Icertis, Innovaccer, LeadSquared, MoEngage, CleverTap, Amagi, Uniphore, Gupshup, Yellow.ai, Exotel, Keka, Darwinbox, PeopleStrong, greytHR, Kissflow, Wingify, Appsmith, Facets.cloud, Newgen Software, Ramco Systems, Tally Solutions, Perfios, Signzy, Juspay, Zeta, Razorpay, Cashfree Payments, Pine Labs, PayU, CCAvenue, BillDesk, PhonePe, Paytm, BharatPe, CRED, Groww, Zerodha, Upstox, Angel One, Navi, slice, Jupiter, Fi, INDmoney, CoinSwitch, CoinDCX"
  },
  D: {
    category: 'Indian technology, telecom, digital platforms and other product businesses',
    items: "Jio Platforms, Reliance Retail Digital, Tata Digital, Tata Elxsi, Tejas Networks, C-DOT, MapmyIndia, ideaForge, Ather Energy, Ola Electric, Ola, Rapido, Netradyne, Exponent Energy, Ample, Skyroot Aerospace, Agnikul Cosmos, Pixxel, Digantara, Sarvam AI, Krutrim, Qure.ai, Fractal Analytics, Tredence, Mu Sigma, LatentView Analytics, Tiger Analytics, Quantiphi, Sigmoid, JioStar, BookMyShow, ShareChat, Moj, VerSe Innovation (Dailyhunt), InMobi, Glance, Gameskraft, Nazara Technologies, MakeMyTrip, ixigo, redBus, Yatra, OYO, Practo, PharmEasy, Tata 1mg, Healthify, Cult.fit, Licious, Country Delight, Fynd, Pepperfry, Wakefit"
  },
  E: {
    category: 'International product companies and engineering employers',
    items: "Goldman Sachs Engineering, JPMorgan Chase, Morgan Stanley, American Express, Visa, Mastercard, Bloomberg, Fidelity Investments, Nasdaq, S&P Global, Moody's, MSCI, BlackRock, UBS, Deutsche Bank, Barclays, HSBC, Wells Fargo, Bank of America, Societe Generale, BNP Paribas, Citi, State Street, Northern Trust, Broadridge, Fiserv, FIS, Temenos, Guidewire, Verisk, Wolters Kluwer, Thomson Reuters, RELX, Elsevier, Gartner, Morningstar, Nielsen, Warner Bros. Discovery, Disney, Sony Interactive Entertainment, Electronic Arts (EA), Ubisoft, Rockstar Games, Zynga, Unity, Epic Games, Take-Two Interactive, Dolby, Harman, Mercedes-Benz Research and Development India, BMW Group Technology Office India, Volkswagen Group Technology Solutions, Volvo Group, Toyota Connected, Ford, General Motors, John Deere, Caterpillar, Honeywell, ABB, Emerson, Rockwell Automation, Airbus, Boeing, RTX, Thales, Lockheed Martin, Medtronic, Siemens Healthineers, Roche, AstraZeneca, Eli Lilly, Novo Nordisk, IQVIA, Optum, UnitedHealth Group, Thermo Fisher Scientific"
  },
  F: {
    category: 'Major IT service companies',
    items: "Tata Consultancy Services (TCS), Infosys, Wipro, HCLTech, Tech Mahindra, Cognizant, Accenture, Capgemini, IBM Consulting, NTT DATA, DXC Technology, CGI, LTIMindtree, Persistent Systems, Mphasis, Hexaware Technologies, Coforge, Birlasoft, L&T Technology Services (LTTS), L&T Infotech legacy organization, KPIT Technologies, Cyient, Sonata Software, Zensar Technologies, eClerx, Happiest Minds, Tata Technologies, UST, Virtusa, EPAM Systems, Globant, Publicis Sapient, Nagarro, Thoughtworks, Endava, Sopra Steria, Atos, Eviden, Kyndryl, Perficient, Slalom, Avanade, Alight Solutions, Genpact, EXL, WNS, Concentrix, Foundever, Sutherland, Teleperformance, Firstsource, Hinduja Global Solutions (HGS), Mastek, R Systems, 3i Infotech, Intellect Design Arena, Datamatics, Cigniti Technologies, Qualitest, GlobalLogic, HARMAN Digital Transformation Solutions, Quest Global, Akkodis, Alten, Bertrandt"
  },
  G: {
    category: 'IT consulting and professional services',
    items: "Deloitte, PwC, EY, KPMG, McKinsey & Company, Boston Consulting Group (BCG), Bain & Company, Kearney, Oliver Wyman, Roland Berger, ZS, Accenture Strategy & Consulting, Capgemini Invent, Protiviti, Grant Thornton, Alvarez & Marsal, Mercer, Aon, Willis Towers Watson, FTI Consulting"
  },
  H: {
    category: 'Engineering and R&D service companies',
    items: "Capgemini Engineering, Bosch Global Software Technologies, Siemens Technology, Tietoevry, Sasken Technologies, eInfochips, VVDN Technologies, MosChip Technologies, Tata Advanced Systems, Expleo, Segula Technologies, Aumovio, Encora"
  },
  I: {
    category: 'Additional GCC employers and global engineering centres',
    items: "Tesco Bengaluru, Lowe's India, Home Depot, Charles Schwab, BNY, Swiss Re, Munich Re, Allianz, AXA, MetLife, Prudential, AIG, Continental, ZF, Aptiv, Visteon, GE Aerospace, LG, Panasonic, Novartis, Pfizer, Sanofi, Johnson & Johnson"
  },
  J: {
    category: 'Indian fintech startups and financial technology companies',
    items: "Setu, M2P Fintech, Decentro, KreditBee, Moneyview, Lendingkart, InsuranceDekho, Fibe, InCred, Yubi, Fam, Stable Money"
  },
  K: {
    category: 'Additional e-commerce, logistics and commerce startups',
    items: "Shadowfax, ElasticRun"
  },
  L: {
    category: 'Additional AI, data, cloud, cybersecurity and SaaS companies',
    items: "Observe.AI, Mad Street Den, CloudSEK, Sequretek, Safe Security, Securonix"
  },
  M: {
    category: 'Additional gaming, media and consumer technology companies',
    items: "WinZO, Pocket FM, Dream Sports, JetSynthesys, Games2win"
  },
  N: {
    category: 'Healthcare, retail, automotive, telecom, manufacturing and other employers',
    items: "Reliance Retail, IKEA, HDFC Bank, ICICI Bank, Axis Bank, Kotak Mahindra Bank, State Bank of India (SBI), IDFC FIRST Bank, ICICI Lombard, HDFC ERGO, Physics Wallah, Unacademy, upGrad, Vedantu, LEAD, Testbook, Airtel, ReNew, Tata Power, BEL, ECIL, RailTel, NIC, C-DAC"
  }
};

let totalRaw = 0;
const allEntries: Array<{ section: string; category: string; name: string }> = [];

for (const [sec, data] of Object.entries(directoryRaw)) {
  const parts = data.items.split(',').map(s => s.trim()).filter(Boolean);
  totalRaw += parts.length;
  for (const p of parts) {
    allEntries.push({ section: sec, category: data.category, name: p });
  }
}

console.log('Total Raw Entries in Directory:', totalRaw);
fs.writeFileSync('scripts/extracted_directory.json', JSON.stringify(allEntries, null, 2));
