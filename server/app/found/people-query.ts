/* The people-search query helpers, from the one place that holds them. A route imports this door, not a vendor folder. */

export {
  cleanFields,
  EXCLUDE_MAX,
  KEY_GROUP_WORDS_MAX,
  KEY_GROUPS_MAX,
  KEY_WORD_CHARS_MAX,
  keyGroupsOf,
  keywordsCutOf,
  SIMILAR_SKILLS,
  WHEN_FIELDS,
  WIDEN_KINDS,
  whenOf,
  widenOf
} from "../../../connectors/people-search/pdl/lib/build-query.ts";
export { LIST_MAP, VENDOR_VALUES } from "../../../connectors/people-search/pdl/lib/query-fields.ts";
