// IMPORTANT: No top-level import/export to keep this ambient
declare namespace Questopedia
{
  interface Configuration
  {
    quests: OmniQuest[];
    tags: OmniTag[];
    categories: OmniCategory[];
  }

  //region quests
  interface OmniQuest
  {
    name: string;
    key: string;
    categoryKey: string;
    tagKeys: string[];
    unknownHint: string;
    overview: string;
    recommendedLevel: number;
    objectives: OmniObjective[];
  }

  interface OmniObjective
  {
    // the name events reach this objective by, unique within its quest; its place in the list is its order.
    key: string;
    // Inline import type – this does NOT make the file a module
    type: import('../../core/enums/OmniObjectiveType.ts').OmniObjectiveType;
    description: string;
    logs: OmniObjectiveLogs;
    fulfillment: OmniFulfillmentData;
    hiddenByDefault: boolean;
    isOptional: boolean;
  }

  interface OmniObjectiveLogs
  {
    inactive: string;
    active: string;
    completed: string;
    failed: string;
    missed: string;
  }

  interface OmniFulfillmentData
  {
    indiscriminate: IndiscriminateData;
    destination: DestinationData;
    fetch: FetchData;
    slay: SlayData;
    quest: QuestData;
  }

  //region fulfillment data
  interface IndiscriminateData
  {
    hint: string;
  }

  interface DestinationData
  {
    mapId: number;
    x1: number;
    x2: number;
    y1: number;
    y2: number;
  }

  interface FetchData
  {
    type: number;
    id: number;
    amount: number;
  }

  interface SlayData
  {
    // the one enemy this objective hunts, or -1 to hunt mutants instead.
    id: number;
    amount: number;
    // a mutant hunt only counts mutants whose stripes reach this tier; 0 counts any.
    minTier: number;
    // a mutant hunt that counts any mutant at all.
    mutant: boolean;
    // a mutant hunt only counts mutants wearing at least one of these states; empty requires none.
    stateIds: number[];
    // what the quest log calls a mutant hunt's targets.
    label: string;
  }

  interface QuestData
  {
    keys: string[];
  }

  //endregion fulfillment data
  //endregion quests

  //region tags
  interface OmniTag
  {
    key: string;
    name: string;
    iconIndex: number;
  }

  //endregion tags

  //region categories
  interface OmniCategory
  {
    key: string;
    name: string;
    iconIndex: number;
  }

  //endregion categories
}