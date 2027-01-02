/* The invented agency of the demo: who is signed in, and the team. */
export const PERSON = {
  memberId: "member-1",
  userId: "user-1",
  name: "Aline Dorsaert",
  email: "aline.dorsaert@example.com"
};
const OTHERS = ["Camille Rostavane", "Thomas Delvorst", "Nora Bexmont", "Lucas Vantriel"];

export const TEAM = {
  name: "Brightmoor Talent",
  /** each member's own accounts, and what they sent */
  accounts: () => {
    /* what left on each day of this week, from Monday to today */
    const day = (new Date().getDay() + 6) % 7,
      of = (i: number) => {
        const week = Array.from({ length: 7 }, (_, d) => (d > day || d > 4 ? 0 : 3 + ((i * 5 + d * 3) % 7)));
        return {
          network: true,
          email: true,
          week,
          today: { inv: Math.min(2, week[day]), msg: Math.max(0, week[day] - 2), inm: 0, mail: 0 }
        };
      };
    return {
      people: {},
      members: Object.fromEntries([PERSON.name, ...OTHERS].map((_, i) => [`member-${i + 1}`, of(i)]))
    };
  },
  screen: () => {
    const since = "2026-03-02",
      member = (memberId: string, name: string, role: string, userId: string, week: number[]) => ({
        memberId,
        name,
        unit: null,
        role,
        since,
        pending: false,
        lastRemindedAt: null,
        moving: null,
        industries: [],
        week: {
          openNeeds: week[0],
          interviews: week[1],
          interviewTarget: 5,
          underPace: week[1] < 3,
          repliesWaiting: week[2]
        },
        accounts: { connected: 2, total: 2, needRepair: 0 },
        sample: false,
        invited: false,
        email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
        userId,
        access: "active",
        inviteEndsAt: null
      }),
      members = [
        member(PERSON.memberId, PERSON.name, "partner", PERSON.userId, [3, 2, 4]),
        ...OTHERS.map((name, i) => member(`member-${i + 2}`, name, "member", `user-${i + 2}`, [2 - (i % 2), 3 - i, i]))
      ];
    return {
      viewer: { memberId: PERSON.memberId, role: "partner", teamId: "team-1", unit: null, canEdit: true },
      team: {
        id: "team-1",
        name: TEAM.name,
        entity: { id: "entity-1", name: TEAM.name },
        partner: { id: PERSON.memberId, name: PERSON.name },
        sample: false
      },
      members,
      totals: { members: members.length, pending: 0, interviews: 8, interviewTarget: 25, openNeeds: 9 }
    };
  }
};
