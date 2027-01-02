/* Takes people of an imported file out of the lists, one by one, at any time: the undo takes the whole import, and for a day only. From
   then on they are as somebody the CRM no longer lists: under "Removed people" for 30 days, brought back by a press, then erased
   (crm-copy/erase.ts), unless the agency still works with them. A line of a CRM is never touched: the CRM says who is in it. */

import { forgetKept } from "../../crm-copy/read/kept.ts";
import { rebuildPeopleReads } from "../../crm-copy/read/people-reads.ts";
import { emptied } from "../../crm-copy/removed.ts";
import { FILE_SOURCE } from "../../crm-copy/sources.ts";
import type { Queryable } from "../../db/database.ts";
import { forgetIndex } from "../../match/store.ts";

export async function removePeople(db: Queryable, { ids, back = false }: { ids: string[]; back?: boolean }) {
  const { rowCount } = await db.query(
    `update crm_person set removed_at = case when $3::boolean then null else now() end
     where id = any($1::text[]) and raw_list ->> 'connector' = $2 and (removed_at is not null) = $3::boolean and not ${emptied()}`,
    [ids, FILE_SOURCE, back]
  );
  if (rowCount) {
    /* no run of a copy tells these that its lines changed */
    forgetKept(db);
    await rebuildPeopleReads(db);
    forgetIndex();
  }
  return { changed: rowCount };
}
