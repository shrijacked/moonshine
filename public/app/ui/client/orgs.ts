/* The teams of a client: those a person made here (x.client-teams) and, beside them, those the contacts of the CRM name. */
import type { ClientTeam } from "../../../../src/contracts/documents.ts";
import { AppStore } from "../store.ts";
import { flushed } from "../store-flush.ts";
import { flat, teamSaid } from "./record.ts";
import type { Visit } from "./types.ts";

export type Team = ClientTeam & { made: boolean };
export type Role = ClientTeam["people"][number]["role"];
export const ROLES: { [role in Role]: string } = {
  decides: "Decides",
  approves: "Approves",
  interviews: "Interviews",
  contact: "Contact"
};
const doc = (): ClientTeam[] => AppStore.get("x.client-teams", () => [], 1);

export function teamsOf(v: Visit): Team[] {
  const { id } = v.rec.client,
    made: Team[] = doc()
      .filter(t => t.client === id)
      .map(t => ({ ...t, made: true })),
    said = new Set(made.map(t => flat(t.n))),
    found = [...v.rec.teams.map(t => t.name), ...v.rec.contacts.map(c => teamSaid(c.department))]
      .filter(Boolean)
      .filter((n, i, all) => all.indexOf(n) === i && !said.has(flat(n)));
  return [
    ...made,
    ...found.map((n): Team => ({
      id: `crm:${n}`,
      client: id,
      n,
      made: false,
      people: v.rec.contacts
        .filter(c => !c.removedAt && flat(teamSaid(c.department)) === flat(n))
        .map(c => ({ id: c.id, role: "contact" }))
    }))
  ];
}
/** a team under an unknown or circular one is at the top */
export function children(all: Team[], up: string): Team[] {
  const ids = new Set(all.map(t => t.id)),
    loop = (t: Team) => {
      const seen = new Set<string>();
      let at: Team | undefined = t;
      while (at?.up) {
        if (seen.has(at.id)) return true;
        seen.add(at.id);
        const next: string = at.up;
        at = all.find(x => x.id === next);
      }
      return false;
    };
  return all.filter(t => (t.up && ids.has(t.up) && !loop(t) ? t.up : "") === up);
}
export function addTeam(v: Visit, team: { n: string; up: string; people: string[] }) {
  const list = doc(),
    made: ClientTeam = {
      id: `t${Date.now().toString(36)}`,
      client: v.rec.client.id,
      n: team.n.trim().slice(0, 80),
      ...(team.up ? { up: team.up } : {}),
      people: team.people.map(id => ({ id, role: "contact" }))
    };
  const at = list.push(made) - 1;
  AppStore.save("x.client-teams");
  /* a team the server still refuses is taken back, or every later save of the teams would be refused with it */
  void flushed(AppStore).then(() => {
    if (!AppStore.refused().includes(`Not saved: ${at}.`)) return;
    list.splice(list.indexOf(made), 1);
    AppStore.save("x.client-teams");
  });
  return made.id;
}
