export type Survey = {
  id: string;
  title: string;
  /** Gross payout to the platform's user before take rate, integer cents. */
  payCents: number;
  /** Honest length if the user qualifies. */
  minutes: number;
  /** Chance a user like this one qualifies, 0..1. */
  qualifyProb: number;
  /** Minutes lost when screened out. */
  screenOutMinutes: number;
};

export interface SurveyProvider {
  readonly name: string;
  listInventory(): Survey[];
}
