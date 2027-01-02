/* Invented data: what the people of the demo's pool are made of (pool.ts). Eight job families, each with its employers and four roles; a
   role has its titles from first job to last, what it is good at, what one did in it, studies and certificates. No employer, school or
   person here is meant to name a real one. */
export type Role = {
  titles: string[];
  skills: string[];
  did: string[];
  study: string;
  certificates?: string[];
};
export type Family = { id: string; sector: string[]; employers: string[]; roles: Role[] };

const role = (titles: string, skills: string, study: string, certificates: string, ...did: string[]): Role => ({
  titles: titles.split(" > "),
  skills: skills.split(", "),
  study,
  certificates: certificates ? certificates.split(", ") : [],
  did
});

export const FAMILIES: Family[] = [
  {
    id: "legal",
    sector: ["Infrastructure", "Energy", "Rail", "Construction"],
    employers: ["Orvendal Infra", "Kestrivane Rail", "Vardelune Works", "Brivane Group", "Talmerei", "Nordquay Grid"],
    roles: [
      role(
        "Contract Administrator > Contract Manager > Senior Contract Manager",
        "Contract management, Claim management, FIDIC, NEC4, Negotiation, Procurement, Infrastructure, Risk management",
        "Master in Law",
        "FIDIC contract training",
        "Managed FIDIC and NEC4 contracts on infrastructure projects worth {m} million euros, from signature to final account.",
        "Settled {n} claims with the main contractor and recovered {s} million euros for the client.",
        "Led price negotiations with {n} suppliers and wrote the change orders.",
        "Kept the contract register and warned the project team of each notice date.",
        "Ran the tenders for civil works with the procurement team."
      ),
      role(
        "Junior Legal Counsel > Legal Counsel > Senior Legal Counsel",
        "Commercial contracts, Contract law, Data protection, Negotiation, Corporate law, Compliance, Litigation",
        "Master in Law",
        "Bar admission",
        "Drafted and negotiated {n}0 commercial contracts a year with clients and suppliers.",
        "Advised the board on data protection and set up the GDPR register.",
        "Followed {n} disputes with outside counsel and settled most before trial.",
        "Trained sales teams on contract law and standard terms."
      ),
      role(
        "Paralegal > Compliance Officer > Compliance Manager",
        "Compliance, Anti-money laundering, Internal audit, Risk management, Data protection, Policy writing",
        "Bachelor in Law",
        "Certified compliance officer",
        "Built the compliance programme for {n} countries and reported to the audit committee.",
        "Checked new clients against anti-money laundering rules and closed {n}0 alerts a month.",
        "Wrote the code of conduct and trained {h} employees.",
        "Led internal audits of contracts and payments."
      ),
      role(
        "Buyer > Procurement Manager > Head of Procurement",
        "Procurement, Tenders, Supplier management, Negotiation, Contract management, Cost control, SAP",
        "Master in Business Engineering",
        "CIPS level 4",
        "Bought {m} million euros of services a year and cut costs by {n} percent.",
        "Ran public tenders for energy and rail projects.",
        "Managed contracts with {n}0 suppliers in SAP.",
        "Negotiated frame agreements for maintenance and civil works."
      )
    ]
  },
  {
    id: "software",
    sector: ["Software", "Payments", "Health technology", "Logistics technology"],
    employers: ["Sorrelune Systems", "Quessmoor Labs", "Talmerei Systems", "Pixelvane", "Lumarrow", "Datavelle"],
    roles: [
      role(
        "Software Developer > Backend Engineer > Senior Backend Engineer",
        "Python, PostgreSQL, Kafka, Docker, Kubernetes, AWS, REST APIs, Microservices, Go",
        "Master in Computer Science",
        "AWS Solutions Architect",
        "Built payment services in Python and PostgreSQL that take {h} requests a second.",
        "Moved a monolith to {n} microservices on Kubernetes with no downtime.",
        "Designed event streams with Kafka for orders and refunds.",
        "Wrote the REST APIs that {n}0 partners use, with tests and documentation.",
        "Was on call for the platform on AWS and halved the number of incidents."
      ),
      role(
        "Web Developer > Frontend Engineer > Lead Frontend Engineer",
        "TypeScript, React, CSS, Accessibility, Design systems, Node.js, GraphQL, Testing",
        "Bachelor in Computer Science",
        "",
        "Built the design system in React and TypeScript used by {n} product teams.",
        "Made the customer app pass accessibility checks at level AA.",
        "Cut the first load of the web app by {n}0 percent.",
        "Led a team of {n} frontend engineers and reviewed their code."
      ),
      role(
        "Data Analyst > Data Engineer > Senior Data Engineer",
        "SQL, Python, Spark, Airflow, dbt, Data pipelines, Data warehouse, Snowflake",
        "Master in Statistics",
        "",
        "Built data pipelines in Python and Airflow that load {n}0 sources every night.",
        "Modelled the data warehouse in SQL and dbt for finance and operations.",
        "Moved batch jobs to Spark and cut the run time from hours to minutes.",
        "Set up data quality checks that stop a wrong load."
      ),
      role(
        "System Administrator > DevOps Engineer > Platform Lead",
        "Terraform, Kubernetes, Linux, AWS, Azure, CI/CD, Monitoring, Security",
        "Bachelor in Computer Science",
        "Certified Kubernetes Administrator",
        "Ran {n} Kubernetes clusters on AWS and Azure for {n}0 developers.",
        "Wrote the infrastructure as code in Terraform.",
        "Built the CI/CD pipelines that release {n}0 times a day.",
        "Set up monitoring and led the security review."
      )
    ]
  },
  {
    id: "finance",
    sector: ["Industry", "Retail", "Energy", "Consumer goods"],
    employers: ["Kadenwyck", "Kadenwyck Foods SA", "Ibervane NV", "Ostrelle SA", "Halvenmark", "Corvessa Retail"],
    roles: [
      role(
        "Junior Controller > Financial Controller > Finance Manager",
        "Financial control, Budgeting, Forecasting, IFRS, Month-end closing, SAP, Excel, Cost control",
        "Master in Finance",
        "ACCA",
        "Closed the books of {n} entities in five days each month, under IFRS.",
        "Built the yearly budget of {m} million euros and the monthly forecast.",
        "Moved reporting from Excel to SAP and trained {n}0 colleagues.",
        "Found {s} million euros of savings in cost control of the plants."
      ),
      role(
        "Accountant > Senior Accountant > Chief Accountant",
        "Accounting, General ledger, VAT, Accounts payable, Month-end closing, Audit, Excel, Exact Online",
        "Bachelor in Accounting",
        "Certified accountant",
        "Kept the general ledger and the VAT returns of {n} companies.",
        "Prepared the yearly audit with no remark for {n} years.",
        "Led accounts payable with a team of {n}.",
        "Made month-end closing three days shorter."
      ),
      role(
        "Audit Associate > Auditor > Audit Manager",
        "Audit, IFRS, Internal controls, Risk management, Audit reports, Data analysis, Banking",
        "Master in Accounting and Audit",
        "CPA",
        "Audited {n}0 companies in industry and banking, as lead on {n}.",
        "Tested internal controls and wrote the report to the audit committee.",
        "Led a team of {n} auditors through the busy season.",
        "Advised clients on the move to IFRS."
      ),
      role(
        "Financial Analyst > FP&A Manager > Head of FP&A",
        "Financial modelling, Forecasting, Budgeting, Power BI, SQL, Business partnering, Excel",
        "Master in Business Economics",
        "CFA level 2",
        "Built the five-year model used for a {m} million euro investment.",
        "Made the weekly forecast in Power BI for {n} business units.",
        "Was the finance partner of sales and operations.",
        "Wrote SQL queries that replaced {n}0 spreadsheets."
      )
    ]
  },
  {
    id: "sales",
    sector: ["Software", "Industrial equipment", "Telecom", "Medical devices"],
    employers: ["Ibervane", "Lumenhal SAS", "Velmorra Tech", "Brinecastle", "Tesselmere", "Arvendo Telecom"],
    roles: [
      role(
        "Sales Representative > Account Executive > Senior Account Executive",
        "B2B sales, New business, Negotiation, CRM, Software sales, Pipeline management, Presentations",
        "Bachelor in Business",
        "",
        "Won {n}0 new B2B clients in two years and passed the target by {n} percent.",
        "Sold software to finance and HR directors, with deals of {h} thousand euros.",
        "Kept the pipeline in the CRM and forecast within {n} percent.",
        "Led negotiations with procurement teams in {n} countries."
      ),
      role(
        "Account Coordinator > Key Account Manager > Key Account Director",
        "Key account management, Negotiation, Contract renewals, Cross-selling, CRM, Retail",
        "Master in Marketing",
        "",
        "Looked after {n} key accounts worth {m} million euros a year.",
        "Renewed {n}0 percent of contracts and grew the accounts by a third.",
        "Negotiated yearly terms with retail chains.",
        "Built account plans with marketing and service."
      ),
      role(
        "Sales Engineer > Area Sales Manager > Sales Director",
        "Sales management, Technical sales, Team leadership, Distribution, Coaching, Export",
        "Bachelor in Engineering",
        "",
        "Led {n} sales people in {n} countries and opened two new markets.",
        "Sold industrial equipment through {n}0 distributors.",
        "Coached the team each week on technical sales.",
        "Doubled export sales in three years."
      ),
      role(
        "Customer Support Agent > Customer Success Manager > Head of Customer Success",
        "Customer success, Onboarding, Retention, SaaS, Training, Data analysis, CRM",
        "Bachelor in Communication",
        "",
        "Brought {n}0 SaaS clients live and kept {n}0 percent of them.",
        "Ran onboarding and training for users in {n} countries.",
        "Cut churn by a third with a health score in the CRM.",
        "Built the customer success team from two to {n} people."
      )
    ]
  },
  {
    id: "hotel",
    sector: ["Hotels", "Restaurants", "Resorts", "Events"],
    employers: [
      "Maison Ostrelle",
      "Hotel Lumarelle",
      "Quintavelle Resorts",
      "Brasserie Talmere",
      "Solvane Hotels",
      "Casa Mirelune"
    ],
    roles: [
      role(
        "Hotel Accountant > Hotel Finance Controller > Cluster Finance Controller",
        "Hotel accounting, USALI, Budgeting, Revenue reporting, Opera PMS, Month-end closing, Cost control, Sun Systems",
        "Bachelor in Hotel Management and Finance",
        "CHAE",
        "Ran the finance of a hotel of {h} rooms, with reporting under USALI.",
        "Closed the month in four days and explained each gap to the general manager.",
        "Set the budget of {n} hotels and followed food and labour costs every week.",
        "Linked Opera PMS to Sun Systems, so revenue is checked every night.",
        "Led cost control for {n} restaurants and bars."
      ),
      role(
        "Receptionist > Front Office Manager > Hotel Manager",
        "Front office, Guest relations, Opera PMS, Team leadership, Revenue management, Events",
        "Bachelor in Hotel Management",
        "",
        "Led a front office team of {n}0 in a hotel of {h} rooms.",
        "Raised the guest score from 8.1 to 9.0 in a year.",
        "Set room prices each day with the revenue manager.",
        "Hosted {n}0 events a year, from weddings to congresses."
      ),
      role(
        "Commis Chef > Sous Chef > Head Chef",
        "Kitchen management, Menu design, Food safety, HACCP, Cost control, Team leadership, Purchasing",
        "Diploma in Culinary Arts",
        "HACCP certificate",
        "Led a kitchen of {n} cooks that serves {h} covers a day.",
        "Wrote a new menu each season with local growers.",
        "Kept food costs under 29 percent and passed every HACCP check.",
        "Trained {n} apprentices who stayed in the house."
      ),
      role(
        "Waiter > Restaurant Manager > Food and Beverage Manager",
        "Food and beverage, Restaurant management, Wine service, Staff planning, Stock control, Events",
        "Bachelor in Hotel Management",
        "Wine and spirits level 3",
        "Ran {n} restaurants and a bar with {n}0 staff.",
        "Built the wine list and trained the floor team.",
        "Cut stock losses by half with weekly counts.",
        "Planned staff for banquets of {h} guests."
      )
    ]
  },
  {
    id: "engineering",
    sector: ["Construction", "Manufacturing", "Energy", "Rail"],
    employers: [
      "Lumenhal",
      "Vardelune Works",
      "Brockendal Steel",
      "Aeromere Wind",
      "Kestrivane Rail",
      "Tindrabel Freight"
    ],
    roles: [
      role(
        "Site Engineer > Project Engineer > Project Manager",
        "Project management, Site supervision, Planning, Primavera, Civil works, Safety, Cost control",
        "Master in Civil Engineering",
        "PMP",
        "Delivered a bridge of {m} million euros on time and within budget.",
        "Planned {n} building sites in Primavera and led the weekly meetings.",
        "Supervised civil works with {n}0 workers and no serious accident.",
        "Followed cost control and reported to the client each month."
      ),
      role(
        "Mechanical Designer > Mechanical Engineer > Lead Mechanical Engineer",
        "Mechanical design, SolidWorks, AutoCAD, CAD, Manufacturing, Testing, Product development",
        "Master in Mechanical Engineering",
        "",
        "Designed gearboxes in SolidWorks, from first sketch to series production.",
        "Cut the weight of a machine frame by {n} percent.",
        "Ran the test bench and wrote the product file.",
        "Led {n} designers on a new production line."
      ),
      role(
        "Electrician > Electrical Engineer > Senior Electrical Engineer",
        "Electrical design, High voltage, PLC, EPLAN, Substations, Commissioning, Renewable energy",
        "Bachelor in Electrical Engineering",
        "High voltage permit",
        "Designed substations of 110 kV for {n} wind farms.",
        "Programmed PLC controls and led the commissioning on site.",
        "Drew the electrical plans in EPLAN for {n} factories.",
        "Checked the work of contractors on high voltage lines."
      ),
      role(
        "Maintenance Technician > Maintenance Manager > Plant Manager",
        "Maintenance, Lean manufacturing, Production, Safety, Team leadership, Continuous improvement",
        "Bachelor in Industrial Engineering",
        "Lean Six Sigma green belt",
        "Led maintenance of a plant that runs day and night, with {n}0 technicians.",
        "Cut machine stops by {n}0 percent with planned maintenance.",
        "Brought lean manufacturing to {n} production lines.",
        "Ran the safety programme: {h} days without an accident."
      )
    ]
  },
  {
    id: "health",
    sector: ["Hospitals", "Care homes", "Clinics", "Pharma"],
    employers: [
      "Clinique Aurelune",
      "Ziekenhuis Oosterval",
      "Care Quessmoor",
      "Medivane",
      "Klinik Talbrunn",
      "Pharmavelle"
    ],
    roles: [
      role(
        "Nurse > Senior Nurse > Head Nurse",
        "Patient care, Intensive care, Medication, Team leadership, Shift planning, Wound care, Electronic patient record",
        "Bachelor in Nursing",
        "Registered nurse",
        "Cared for patients in an intensive care unit of {n} beds.",
        "Led a ward of {n}0 nurses and planned their shifts.",
        "Trained new nurses on medication and wound care.",
        "Brought the electronic patient record to {n} wards."
      ),
      role(
        "Physiotherapist > Senior Physiotherapist > Lead Physiotherapist",
        "Physiotherapy, Rehabilitation, Sports injuries, Patient care, Manual therapy, Geriatrics",
        "Master in Physiotherapy",
        "State registered",
        "Treated {n}0 patients a week after surgery or a stroke.",
        "Built the rehabilitation programme of a clinic with {n} doctors.",
        "Worked with sports clubs on injuries and return to play.",
        "Led {n} physiotherapists in two care homes."
      ),
      role(
        "Clinical Research Assistant > Clinical Research Associate > Clinical Trial Manager",
        "Clinical trials, GCP, Site monitoring, Regulatory affairs, Data management, Oncology",
        "Master in Biomedical Sciences",
        "GCP certificate",
        "Monitored {n}0 sites in {n} countries for oncology trials.",
        "Prepared the files for ethics committees and the regulator.",
        "Led a phase 3 trial with {h} patients, closed on time.",
        "Checked trial data under GCP with no major finding."
      ),
      role(
        "Pharmacist Assistant > Pharmacist > Head Pharmacist",
        "Pharmacy, Medication, Quality assurance, Stock control, GMP, Patient advice",
        "Master in Pharmacy",
        "Registered pharmacist",
        "Ran the pharmacy of a hospital of {h} beds.",
        "Checked medication plans with doctors and cut errors by half.",
        "Led quality assurance of production under GMP.",
        "Gave advice to {n}0 patients a day."
      )
    ]
  },
  {
    id: "hr",
    sector: ["Services", "Industry", "Technology", "Staffing"],
    employers: ["Peoplevane", "Quillmere", "Halvenmark", "Ostrelle", "Tesselmere", "Brightollow"],
    roles: [
      role(
        "Recruitment Assistant > Recruiter > Senior Recruiter",
        "Recruitment, Sourcing, Interviewing, Employer branding, Applicant tracking, Technical recruitment",
        "Bachelor in Human Resources",
        "",
        "Filled {n}0 roles a year, from engineers to sales.",
        "Built a pool of {h} technical candidates and answered each one.",
        "Interviewed with hiring managers and cut time to hire to {n}0 days.",
        "Moved the team to a new applicant tracking system."
      ),
      role(
        "HR Officer > HR Business Partner > HR Manager",
        "HR business partnering, Labour law, Employee relations, Performance management, Change management",
        "Master in Human Resources",
        "",
        "Was the HR partner of {n} directors and {h} employees.",
        "Led talks with the unions on a new shift plan.",
        "Set up yearly reviews and pay rounds.",
        "Guided managers through a reorganisation in {n} sites."
      ),
      role(
        "Payroll Assistant > Payroll Specialist > Payroll Manager",
        "Payroll, Labour law, SD Worx, Excel, Benefits, Social security, Pay reports",
        "Bachelor in Accounting",
        "",
        "Ran payroll for {h} employees in {n} countries, with no late payment.",
        "Moved payroll to SD Worx and trained the team.",
        "Answered questions on benefits and social security.",
        "Checked each change of labour law and updated the rules."
      ),
      role(
        "Training Coordinator > Learning and Development Manager > Head of People Development",
        "Training, Learning and development, Coaching, E-learning, Leadership programmes, Workshops",
        "Master in Educational Sciences",
        "Certified coach",
        "Built a leadership programme for {n}0 managers.",
        "Made {n}0 e-learning courses with teams in the field.",
        "Coached new team leads in their first year.",
        "Ran workshops in {n} languages."
      )
    ]
  }
];

/** towns with their country, its language and one of its invented schools */
export const PLACES: { town: string; country: string; speaks: string[]; school: string }[] = [
  ["Brussels", "Belgium", "French, Dutch", "Hogeschool Zennevale"],
  ["Ghent", "Belgium", "Dutch, French", "Hogeschool Zennevale"],
  ["Antwerp", "Belgium", "Dutch, French", "University of Scheldemond"],
  ["Liège", "Belgium", "French", "Haute école de Meusarive"],
  ["Leuven", "Belgium", "Dutch", "University of Scheldemond"],
  ["Paris", "France", "French", "Université de Seinevale"],
  ["Lyon", "France", "French", "École de Rhônedor"],
  ["Nice", "France", "French", "Université de Seinevale"],
  ["Amsterdam", "Netherlands", "Dutch", "Hogeschool Amstelrade"],
  ["Rotterdam", "Netherlands", "Dutch", "Hogeschool Amstelrade"],
  ["Berlin", "Germany", "German", "Hochschule Spreewalden"],
  ["Munich", "Germany", "German", "Hochschule Isarthal"],
  ["Hamburg", "Germany", "German", "Hochschule Spreewalden"],
  ["London", "United Kingdom", "English", "Thamesbourne University"],
  ["Dublin", "Ireland", "English", "Liffeyvale College"],
  ["Madrid", "Spain", "Spanish", "Universidad de Montesol"],
  ["Barcelona", "Spain", "Spanish, Catalan", "Universidad de Montesol"],
  ["Lisbon", "Portugal", "Portuguese", "Universidade de Tejomar"],
  ["Milan", "Italy", "Italian", "Università di Valpadana"],
  ["Rome", "Italy", "Italian", "Università di Valpadana"],
  ["Vienna", "Austria", "German", "Hochschule Donauheim"],
  ["Zurich", "Switzerland", "German, French", "Hochschule Limmatau"],
  ["Geneva", "Switzerland", "French", "Haute école du Lémanor"],
  ["Copenhagen", "Denmark", "Danish", "Øresundby University"],
  ["Stockholm", "Sweden", "Swedish", "Mälarvik University"],
  ["Warsaw", "Poland", "Polish", "Wisłogród University"],
  ["Prague", "Czech Republic", "Czech", "Vltavín University"],
  ["Luxembourg", "Luxembourg", "French, German", "Haute école de Meusarive"]
].map(([town, country, speaks, school]) => ({ town, country, speaks: speaks.split(", "), school }));

export const FIRST: { [language: string]: string[] } = {
  French: "Camille,Élodie,Mathis,Inès,Bastien,Maëlle,Yanis,Solène,Hugo,Clémence,Adrien,Nora".split(","),
  Dutch: "Femke,Jasper,Lotte,Wout,Sanne,Daan,Annelies,Thijs,Marit,Ruben,Elke,Joris".split(","),
  German: "Lena,Jonas,Mareike,Felix,Annika,Moritz,Johanna,Tobias,Leonie,Henrik".split(","),
  English: "Imogen,Callum,Niamh,Rhys,Freya,Owen,Aoife,Declan,Maisie,Theo".split(","),
  Spanish: "Lucía,Álvaro,Marta,Iker,Nerea,Gonzalo,Irene,Rubén".split(","),
  Portuguese: "Beatriz,Tomás,Inês,Duarte,Leonor,Rui".split(","),
  Italian: "Giulia,Matteo,Chiara,Lorenzo,Elisa,Davide,Serena,Pietro".split(","),
  Danish: "Freja,Mikkel,Signe,Rasmus".split(","),
  Swedish: "Ebba,Axel,Linnea,Viktor".split(","),
  Polish: "Zofia,Kacper,Hanna,Jakub".split(","),
  Czech: "Tereza,Ondřej,Klára,Vojtěch".split(",")
};
/* family names that are nobody's: each is made up */
export const LAST: string[] =
  "Vantreck,Halbeck,Brustor,Quellmar,Ondervel,Mavendor,Penhallow,Feltrane,Corvellin,Tolvaneer,Vandaal,Drovanek,Telbrisse,Ambrecourt,Kastelvar,Ounsley,Vrenhalt,Corrowyn,Hasterwick,Marsolier,Brandvelt,Okkerlo,Santorelle,Lindqvar,Moravelle,Zeldenhart,Fenwarde,Drostelaar,Belcorvin,Tresvallon,Marescane,Albrinque,Serravel,Castelvey,Roemervelt,Duvallon,Estrevane,Grimaldane,Hollendrecht,Iversholm,Jorvandel,Klausmeer,Lorvantes,Montclarel,Nyströmvik,Oliverane,Rosvelde,Steenmark,Tavernelle,Ulvstrand,Verlooven,Westrande,Yperveld,Zaborovic,Ardenvelt,Bouvrande,Cortevale,Dellamare,Engelstrom,Fontavel,Gaudrelle,Haverlinck,Jansvelde,Kerremond,Mendrisane,Novarelle,Ostermarck,Pellegrand,Ravensteyn,Salvatrice,Thornevale,Vermandel".split(
    ","
  );
