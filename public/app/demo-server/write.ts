/* The messages of the demo: first contacts, follow-ups and replies, written from the person's profile and from what they wrote last, in
   English, French or Dutch. Each press gives another wording. What a template does not know of the person it leaves out. */
import type { WriteMessageBody } from "../../../src/screen-types-answers.ts";

type Words = { [name: string]: string };
type Set3 = { en: string[]; fr: string[]; nl: string[] };

const FIRST: Set3 = {
  en: [
    "Hello {first},\n\nYour work as {title} at {company} caught my eye. We are looking for a {need} for {client}, and the role is close to what you do today.\n\nWould a call of 15 minutes suit you this week?",
    "Hello {first},\n\nI read your profile with a {need} role in mind, at {client}. What you did at {company} is what the team asks for.\n\nMay I send you the description?",
    "Hello {first},\n\n{client} is looking for a {need}. With your years as {title}, I thought of you first.\n\nAre you open to a short call? I keep it to ten minutes."
  ],
  fr: [
    "Bonjour {first},\n\nVotre parcours de {title} chez {company} a retenu mon attention. Nous cherchons un profil {need} pour {client}, proche de ce que vous faites aujourd'hui.\n\nUn appel de 15 minutes vous conviendrait-il cette semaine ?",
    "Bonjour {first},\n\nJ'ai lu votre profil en pensant à un poste de {need} chez {client}. Votre travail chez {company} correspond à ce que l'équipe demande.\n\nPuis-je vous envoyer la description ?"
  ],
  nl: [
    "Hallo {first},\n\nUw werk als {title} bij {company} viel me op. Wij zoeken een {need} voor {client}, en dat ligt dicht bij wat u vandaag doet.\n\nPast een gesprek van 15 minuten deze week?",
    "Hallo {first},\n\nIk las uw profiel met een functie van {need} in gedachten, bij {client}. Wat u bij {company} deed, is wat het team vraagt.\n\nMag ik u de beschrijving sturen?"
  ]
};
const FOLLOW: Set3 = {
  en: [
    "Hello {first},\n\nA short follow-up on my message about the {need} role at {client}. Is it the timing, or the role itself? One line is enough.",
    "Hello {first},\n\nI wrote to you a few days ago about a {need} role. If now is not a good moment, tell me when I may write again."
  ],
  fr: [
    "Bonjour {first},\n\nJe reviens vers vous au sujet du poste de {need} chez {client}. Est-ce le moment, ou le poste ? Une ligne suffit."
  ],
  nl: [
    "Hallo {first},\n\nEen korte opvolging van mijn bericht over de functie van {need} bij {client}. Is het het moment, of de functie? Eén zin volstaat."
  ]
};
/** what a person asked, and what is answered to it */
const ABOUT: { of: RegExp; en: string; fr: string; nl: string }[] = [
  {
    of: /on site|office|remote|home|days|sur place|télétravail|thuis|kantoor/i,
    en: "The team is on site two or three days a week, and the rest is free to plan.",
    fr: "L'équipe est sur place deux ou trois jours par semaine, le reste s'organise librement.",
    nl: "Het team is twee of drie dagen per week op kantoor, de rest plant u zelf."
  },
  {
    of: /salary|rate|pay|budget|salaire|loon|tarief/i,
    en: "I will give you the range on the phone, so that we look at the whole offer.",
    fr: "Je vous donne la fourchette au téléphone, pour regarder l'offre dans son ensemble.",
    nl: "De vork geef ik u aan de telefoon, dan bekijken we het hele aanbod."
  },
  {
    of: /fixed|permanent|freelance|contract|cdi|vast/i,
    en: "It is a permanent contract with {client}.",
    fr: "Il s'agit d'un contrat à durée indéterminée chez {client}.",
    nl: "Het is een vast contract bij {client}."
  },
  {
    of: /description|more about|tell me more|details|plus d'informations|meer/i,
    en: "I send you the description of the {need} role today.",
    fr: "Je vous envoie aujourd'hui la description du poste de {need}.",
    nl: "Ik stuur u vandaag de beschrijving van de functie van {need}."
  },
  {
    of: /cv|resume/i,
    en: "Thank you for the CV, I read it with the {need} role in mind.",
    fr: "Merci pour le CV, je l'ai lu en pensant au poste de {need}.",
    nl: "Bedankt voor de cv, ik las hem met de functie van {need} in gedachten."
  }
];
const NO = /not looking|no thank|not interested|not now|started a new|pas intéress|niet geïnteresseerd/i;
const REPLY: { [kind: string]: Set3 } = {
  yes: {
    en: [
      "Hello {first},\n\nThank you for your answer. {about}\n\nWould Thursday at 10:00 or Friday at 14:00 suit you for a short call?",
      "Hello {first},\n\nGood to hear from you. {about}\n\nTell me when you are free this week, and I call you.",
      "Hello {first},\n\nThanks for writing back. {about}\n\nYour experience at {company} is what {client} looks for, so I would like to speak soon. Does tomorrow after 17:00 work?"
    ],
    fr: [
      "Bonjour {first},\n\nMerci pour votre réponse. {about}\n\nJeudi à 10 h ou vendredi à 14 h vous conviendrait pour un court appel ?",
      "Bonjour {first},\n\nRavie de vous lire. {about}\n\nDites-moi quand vous êtes libre cette semaine, je vous appelle."
    ],
    nl: [
      "Hallo {first},\n\nBedankt voor uw antwoord. {about}\n\nPast donderdag om 10 uur of vrijdag om 14 uur voor een kort gesprek?",
      "Hallo {first},\n\nFijn om van u te horen. {about}\n\nZeg me wanneer u deze week vrij bent, dan bel ik u."
    ]
  },
  short: {
    en: [
      "Hello {first}, thank you. {about} Thursday at 10:00 for a call?",
      "Thanks, {first}. {about} When may I call you?"
    ],
    fr: ["Bonjour {first}, merci. {about} Jeudi à 10 h pour un appel ?"],
    nl: ["Hallo {first}, bedankt. {about} Donderdag om 10 uur bellen?"]
  },
  no: {
    en: [
      "Hello {first},\n\nThank you for telling me, and good luck at {company}. I will not write about this role again.\n\nMay I contact you in a year?",
      "Hello {first},\n\nThat is clear, thank you. If you know somebody for a {need} role, I would be glad of a name."
    ],
    fr: [
      "Bonjour {first},\n\nMerci de me l'avoir dit, et bonne continuation chez {company}. Puis-je vous recontacter dans un an ?"
    ],
    nl: [
      "Hallo {first},\n\nBedankt om het te laten weten, en veel succes bij {company}. Mag ik u over een jaar opnieuw contacteren?"
    ]
  }
};

/** puts the words in; a sentence with a word that is not known goes */
export function fill(text: string, words: Words) {
  const known = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].every(([, w]) => words[w]);
  return text
    .split("\n")
    .map(line =>
      line
        .split(/(?<=[.!?])\s+/)
        .filter(known)
        .join(" ")
    )
    .join("\n")
    .replace(/\{(\w+)\}/g, (_, w: string) => words[w] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
const turns = new Map<string, number>();
/** the next wording of a list for one person: each press gives another */
function next(list: string[], key: string) {
  const n = turns.get(key) ?? 0;
  turns.set(key, n + 1);
  return list[n % list.length];
}

/** POST ai/write-message */
export function writeMessage({ person: p, need, step, tone = "", language = "" }: WriteMessageBody) {
  const said = language.slice(0, 2).toLowerCase(),
    lang = said === "fr" || said === "nl" ? said : "en",
    job = p.positions?.[0],
    last = p.lastMessage ?? "",
    first = p.first || (p.name ?? "").split(" ")[0],
    words: Words = {
      first,
      title: p.title || job?.title || "",
      company: p.company || job?.company || "",
      need: need?.title ?? "",
      client: need?.client ?? "",
      me: "Aline"
    },
    intent = step?.intent ?? "",
    key = `${first}|${words.company}|${intent}|${tone === "shorter"}`;
  words.about = last
    ? fill(
        ABOUT.filter(a => a.of.test(last))
          .slice(0, 2)
          .map(a => a[lang])
          .join(" ") || ABOUT[3][lang],
        words
      )
    : "";
  const list = /reply/.test(intent)
    ? REPLY[NO.test(last) ? "no" : /short/.test(tone) && !/warm/.test(tone) ? "short" : "yes"][lang]
    : /follow/.test(intent)
      ? FOLLOW[lang]
      : FIRST[lang];
  return {
    text: fill(next(list, key), words),
    subject: /mail/i.test(step?.channel ?? "")
      ? fill(
          {
            en: "{need}: a role at {client}",
            fr: "{need} : un poste chez {client}",
            nl: "{need}: een functie bij {client}"
          }[lang],
          words
        )
      : null,
    sample: false
  };
}

/** what an invented person writes back to a first message; `turn` picks who is open, who asks and who is not */
export function answerOf(who: { title?: string; company?: string }, turn: number) {
  const words = { title: who.title ?? "", company: who.company ?? "" };
  return fill(
    [
      "Hello Aline, thank you for your message. I am still {title} at {company}, but I am open to hear more. How many days a week is the team on site?",
      "Good morning Aline. The role sounds close to what I do at {company}. Is it a permanent contract, and can you send me the description?",
      "Hello, thanks for writing. I started a new job this year, so I am not looking now.",
      "Hi Aline, yes, happy to talk. I am free on Thursday after 16:00. What is the salary range?"
    ][turn % 4],
    words
  );
}
/** and what they write when they are answered */
export const thanks = (turn: number) =>
  [
    "Perfect, that works for me. My number is in my profile. Until then!",
    "Thank you, that is clear. Friday at 14:00 is good for me.",
    "Great, please send me the invitation."
  ][turn % 3];
