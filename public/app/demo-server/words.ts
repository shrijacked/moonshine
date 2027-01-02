/* The words the demo knows, in English, French, Dutch and German: languages, towns and countries, skills, job titles. What a text or a
   profile says is looked up here; a word that is not here is never made up. */
import { FAMILIES, PLACES } from "./families.ts";

/** small letters, no accents */
export const flat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l").toLowerCase();
const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** finds a word or its plural in a text already flat, as a word of its own */
export const has = (text: string, word: string) =>
  new RegExp(`(?<![a-z0-9])${plain(flat(word))}(?:s|es|en|n)?(?![a-z0-9])`).exec(text);

export const LANGUAGES: { [name: string]: string[] } = {
  English: ["english", "anglais", "engels", "englisch"],
  French: ["french", "francais", "frans", "franzosisch"],
  Dutch: ["dutch", "neerlandais", "nederlands", "flemish", "niederlandisch"],
  German: ["german", "allemand", "duits", "deutsch"],
  Spanish: ["spanish", "espagnol", "spaans", "spanisch", "castellano"],
  Italian: ["italian", "italien", "italiaans", "italienisch"],
  Portuguese: ["portuguese", "portugais", "portugees", "portugiesisch"],
  Polish: ["polish", "polonais", "pools", "polnisch"],
  Danish: ["danish", "danois", "deens"],
  Swedish: ["swedish", "suedois", "zweeds"],
  Czech: ["czech", "tcheque", "tsjechisch"],
  Catalan: ["catalan"],
  Arabic: ["arabic", "arabe", "arabisch"],
  Mandarin: ["mandarin", "chinese", "chinois"]
};

const COUNTRY: { [name: string]: string[] } = {
  Belgium: ["belgium", "belgique", "belgie", "belgien", "flanders", "wallonia"],
  France: ["france", "frankrijk", "frankreich"],
  Netherlands: ["netherlands", "the netherlands", "pays-bas", "nederland", "holland"],
  Germany: ["germany", "allemagne", "duitsland", "deutschland"],
  "United Kingdom": ["united kingdom", "uk", "england", "royaume-uni"],
  Ireland: ["ireland", "irlande"],
  Spain: ["spain", "espagne", "spanje", "spanien"],
  Portugal: ["portugal"],
  Italy: ["italy", "italie", "italien"],
  Austria: ["austria", "autriche", "oostenrijk"],
  Switzerland: ["switzerland", "suisse", "zwitserland", "schweiz"],
  Denmark: ["denmark", "danemark"],
  Sweden: ["sweden", "suede"],
  Poland: ["poland", "pologne", "polen"],
  "Czech Republic": ["czech republic", "czechia"],
  Luxembourg: ["luxembourg"]
};
const TOWN: { [name: string]: string[] } = {
  Brussels: ["brussels", "bruxelles", "brussel"],
  Ghent: ["ghent", "gent", "gand"],
  Antwerp: ["antwerp", "antwerpen", "anvers"],
  Liège: ["liege", "luik"],
  Leuven: ["leuven", "louvain"],
  Lisbon: ["lisbon", "lisbonne", "lisboa", "lissabon"],
  Milan: ["milan", "milano", "milaan"],
  Rome: ["rome", "roma"],
  Munich: ["munich", "munchen"],
  Vienna: ["vienna", "wien", "vienne"],
  Zurich: ["zurich"],
  Geneva: ["geneva", "geneve", "genf"],
  Copenhagen: ["copenhagen", "copenhague"],
  Warsaw: ["warsaw", "varsovie"],
  Prague: ["prague", "praag"],
  London: ["london", "londres"],
  Barcelona: ["barcelona", "barcelone"]
};
/* towns the pool has nobody in: a text may name them all the same */
const MORE: [string, string][] = [
  ["Bruges", "Belgium"],
  ["Namur", "Belgium"],
  ["Mechelen", "Belgium"],
  ["Hasselt", "Belgium"],
  ["Charleroi", "Belgium"],
  ["Kortrijk", "Belgium"],
  ["Lille", "France"],
  ["Marseille", "France"],
  ["Toulouse", "France"],
  ["Bordeaux", "France"],
  ["Nantes", "France"],
  ["Strasbourg", "France"],
  ["The Hague", "Netherlands"],
  ["Utrecht", "Netherlands"],
  ["Eindhoven", "Netherlands"],
  ["Cologne", "Germany"],
  ["Frankfurt", "Germany"],
  ["Stuttgart", "Germany"],
  ["Düsseldorf", "Germany"],
  ["Manchester", "United Kingdom"],
  ["Birmingham", "United Kingdom"],
  ["Edinburgh", "United Kingdom"],
  ["Valencia", "Spain"],
  ["Seville", "Spain"],
  ["Porto", "Portugal"],
  ["Turin", "Italy"],
  ["Basel", "Switzerland"],
  ["Krakow", "Poland"],
  ["Gothenburg", "Sweden"]
];
export type Place = { name: string; country: string; town: boolean; words: string[] };
export const ALL_PLACES: Place[] = [
  ...PLACES.filter(p => p.town !== "Luxembourg").map(p => ({
    name: p.town,
    country: p.country,
    town: true,
    words: TOWN[p.town] ?? [flat(p.town)]
  })),
  ...MORE.map(([name, country]) => ({ name, country, town: true, words: [flat(name)] })),
  ...Object.entries(COUNTRY).map(([name, words]) => ({ name, country: name, town: false, words }))
];

/* the same thing in other words, and in French, Dutch and German */
const ALIAS: { [skill: string]: string[] } = {
  "Shift planning": ["night planning", "shifts", "rosters", "planning des equipes", "dienstplanning"],
  "Contract management": [
    "contract manager",
    "contracts",
    "gestion de contrats",
    "contractbeheer",
    "vertragsmanagement"
  ],
  "Claim management": ["claims", "claim", "gestion des reclamations"],
  "Contract law": ["droit des contrats", "contractenrecht"],
  "Data protection": ["gdpr", "rgpd", "avg", "privacy"],
  Procurement: ["purchasing", "achats", "inkoop", "einkauf", "buying"],
  Tenders: ["tender", "tendering", "appels d'offres", "aanbestedingen"],
  Negotiation: ["negotiations", "negotiate", "negotiating", "negociation", "onderhandelen", "verhandlung"],
  Infrastructure: ["infrastructure projects", "infrastructuur", "infrastruktur"],
  "Risk management": ["risk", "risks", "gestion des risques"],
  PostgreSQL: ["postgres", "sql"],
  Kubernetes: ["k8s"],
  Microservices: ["micro-services", "distributed systems"],
  "REST APIs": ["rest api", "api", "apis"],
  AWS: ["amazon web services", "cloud"],
  TypeScript: ["javascript"],
  React: ["react.js", "reactjs"],
  "Data pipelines": ["pipelines", "etl", "elt"],
  "Data warehouse": ["data warehousing", "warehouse"],
  "CI/CD": ["continuous integration", "continuous delivery"],
  "Financial control": ["controlling", "financial controlling", "controle de gestion", "controller"],
  Budgeting: ["budget", "budgets", "begroting"],
  Forecasting: ["forecast", "forecasts", "previsions"],
  "Month-end closing": ["month-end", "closing", "month end", "cloture", "maandafsluiting", "monthly closing"],
  Accounting: ["bookkeeping", "comptabilite", "boekhouding", "buchhaltung"],
  VAT: ["tva", "btw"],
  Audit: ["auditing", "audits"],
  "Cost control": ["costs", "cost", "controle des couts"],
  "Hotel accounting": ["hotel finance", "hospitality finance", "hotel controller"],
  USALI: ["uniform system of accounts"],
  "Opera PMS": ["opera", "pms"],
  "Revenue reporting": ["revenue"],
  "B2B sales": ["b2b", "sales", "vente", "verkoop", "vertrieb"],
  "New business": ["hunting", "prospecting", "prospection"],
  "Key account management": ["key accounts", "key account", "grands comptes"],
  "Customer success": ["customer support", "customer service"],
  "Guest relations": ["guest service", "guests"],
  "Food and beverage": ["f&b"],
  "Kitchen management": ["kitchen", "cuisine", "keuken"],
  "Project management": ["gestion de projet", "projectmanagement", "projektmanagement", "project manager"],
  "Site supervision": ["construction site", "chantier", "werf"],
  Planning: ["scheduling", "planification"],
  Safety: ["hse", "securite", "veiligheid"],
  "Mechanical design": ["mechanical engineering", "mechanics"],
  "Patient care": ["patients", "nursing", "soins", "zorg", "pflege"],
  "Intensive care": ["icu", "soins intensifs", "intensieve zorg"],
  "Clinical trials": ["clinical research", "clinical studies"],
  Recruitment: ["recruiting", "recrutement", "rekrutering", "talent acquisition"],
  "Labour law": ["employment law", "droit social", "sociaal recht"],
  Payroll: ["paie", "loonadministratie", "lohnabrechnung"],
  "Team leadership": [
    "team lead",
    "leading a team",
    "manage a team",
    "people management",
    "leadership",
    "management d'equipe"
  ],
  SAP: []
};
/* said in a job text, and by nobody's list of skills here */
const ONLY_SAID = [
  "Java",
  "JavaScript",
  "C#",
  "C++",
  "PHP",
  "Ruby",
  "Scala",
  "Kotlin",
  "Swift",
  "Rust",
  "Angular",
  "Vue",
  "Google Cloud",
  "MongoDB",
  "Redis",
  "Oracle",
  "Tableau",
  "Revit",
  "BIM",
  "Photoshop",
  "Figma",
  "SEO",
  "Marketing",
  "Logistics",
  "Supply chain",
  "Teaching",
  "Machine learning",
  "Agile",
  "Scrum"
];
export type Skill = { name: string; words: string[]; rare: boolean };
const named = new Map<string, Skill>();
for (const name of FAMILIES.flatMap(f => f.roles.flatMap(r => r.skills)))
  named.set(name, { name, words: [flat(name), ...(ALIAS[name] ?? [])], rare: false });
for (const name of ONLY_SAID) if (!named.has(name)) named.set(name, { name, words: [flat(name)], rare: true });
/** longest words first, so "contract management" is not read as "management" */
export const SKILLS = [...named.values()];

const SAME_JOB: { [title: string]: string[] } = {
  "Contract Manager": ["claims manager", "contract and claims manager", "gestionnaire de contrats", "contractmanager"],
  "Legal Counsel": ["lawyer", "juriste", "jurist", "in-house counsel", "legal advisor", "avocat"],
  "Procurement Manager": ["purchasing manager", "responsable achats", "inkoper", "buyer", "acheteur"],
  "Backend Engineer": [
    "back-end engineer",
    "backend developer",
    "back-end developer",
    "software engineer",
    "developpeur",
    "ontwikkelaar",
    "softwareentwickler",
    "programmer"
  ],
  "Frontend Engineer": ["front-end engineer", "frontend developer", "front-end developer", "web developer"],
  "Data Engineer": ["data scientist", "ingenieur de donnees"],
  "DevOps Engineer": ["site reliability engineer", "sre", "cloud engineer", "platform engineer"],
  "Financial Controller": [
    "finance controller",
    "controleur de gestion",
    "controleur financier",
    "business controller"
  ],
  Accountant: ["comptable", "boekhouder", "buchhalter", "bookkeeper"],
  "FP&A Manager": ["financial analyst", "finance analyst"],
  "Account Executive": ["sales executive", "sales manager", "commercial", "business developer", "sales representative"],
  "Hotel Finance Controller": ["hotel controller", "hotel financial controller", "hotel finance manager"],
  "Front Office Manager": ["receptionist", "receptionniste", "reception manager"],
  "Head Chef": ["chef", "cook", "cuisinier", "kok"],
  "Restaurant Manager": ["waiter", "serveur", "f&b manager"],
  "Project Engineer": [
    "project manager",
    "chef de projet",
    "projectleider",
    "civil engineer",
    "construction manager",
    "werfleider"
  ],
  "Mechanical Engineer": ["ingenieur mecanique", "design engineer"],
  "Electrical Engineer": ["electrician", "electricien", "elektricien"],
  "Maintenance Manager": ["maintenance technician", "technicien de maintenance", "plant manager"],
  Nurse: ["infirmier", "infirmiere", "verpleegkundige", "krankenpfleger"],
  Physiotherapist: ["kinesitherapeute", "kinesist", "kinesitherapeut"],
  Pharmacist: ["pharmacien", "apotheker"],
  "Clinical Research Associate": ["cra", "clinical research manager"],
  Recruiter: ["talent acquisition specialist", "recruteur", "headhunter"],
  "HR Business Partner": ["hr manager", "human resources manager", "drh", "responsable rh", "hr generalist"],
  "Payroll Specialist": ["payroll officer", "gestionnaire de paie"],
  "Learning and Development Manager": ["training manager", "trainer", "formateur"]
};
export type Job = { name: string; words: string[]; role: string };
/** every job title of the pool and its other names; role: the three titles of one career, which find one another */
export const JOBS: Job[] = FAMILIES.flatMap(f =>
  f.roles.flatMap(r =>
    r.titles.map(name => ({
      name,
      role: r.titles.join("|"),
      words: [flat(name), ...(SAME_JOB[name] ?? [])]
    }))
  )
);

/** where the towns are, in degrees: near is near, across a border too */
const AT: { [town: string]: [north: number, east: number] } = {
  Brussels: [50.8, 4.4],
  Ghent: [51.1, 3.7],
  Antwerp: [51.2, 4.4],
  Liège: [50.6, 5.6],
  Leuven: [50.9, 4.7],
  Bruges: [51.2, 3.2],
  Namur: [50.5, 4.9],
  Mechelen: [51, 4.5],
  Hasselt: [50.9, 5.3],
  Charleroi: [50.4, 4.4],
  Kortrijk: [50.8, 3.3],
  Paris: [48.9, 2.4],
  Lyon: [45.8, 4.8],
  Nice: [43.7, 7.3],
  Lille: [50.6, 3.1],
  Marseille: [43.3, 5.4],
  Toulouse: [43.6, 1.4],
  Bordeaux: [44.8, -0.6],
  Nantes: [47.2, -1.6],
  Strasbourg: [48.6, 7.8],
  Amsterdam: [52.4, 4.9],
  Rotterdam: [51.9, 4.5],
  "The Hague": [52.1, 4.3],
  Utrecht: [52.1, 5.1],
  Eindhoven: [51.4, 5.5],
  Berlin: [52.5, 13.4],
  Munich: [48.1, 11.6],
  Hamburg: [53.6, 10],
  Cologne: [50.9, 7],
  Frankfurt: [50.1, 8.7],
  Stuttgart: [48.8, 9.2],
  Düsseldorf: [51.2, 6.8],
  London: [51.5, -0.1],
  Manchester: [53.5, -2.2],
  Birmingham: [52.5, -1.9],
  Edinburgh: [55.9, -3.2],
  Dublin: [53.3, -6.3],
  Madrid: [40.4, -3.7],
  Barcelona: [41.4, 2.2],
  Valencia: [39.5, -0.4],
  Seville: [37.4, -6],
  Lisbon: [38.7, -9.1],
  Porto: [41.1, -8.6],
  Milan: [45.5, 9.2],
  Rome: [41.9, 12.5],
  Turin: [45.1, 7.7],
  Vienna: [48.2, 16.4],
  Zurich: [47.4, 8.5],
  Geneva: [46.2, 6.1],
  Basel: [47.6, 7.6],
  Copenhagen: [55.7, 12.6],
  Stockholm: [59.3, 18.1],
  Gothenburg: [57.7, 12],
  Warsaw: [52.2, 21],
  Krakow: [50.1, 19.9],
  Prague: [50.1, 14.4],
  Luxembourg: [49.6, 6.1]
};
/** the kilometres between two towns; null when one is not known */
export function kilometres(a: string, b: string) {
  const [x, y] = [AT[a], AT[b]];
  if (!x || !y) return null;
  const north = (x[0] - y[0]) * 111,
    east = (x[1] - y[1]) * 111 * Math.cos(((x[0] + y[0]) / 2) * (Math.PI / 180));
  return Math.round(Math.hypot(north, east));
}
