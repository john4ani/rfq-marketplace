import { Injectable } from '@angular/core';

/** Criteria produced by the AI assistant: CPV prefixes + canonical county names. */
export interface SeapAiCriteria {
  cpvPrefixes: string[];
  counties: string[];
}

/**
 * Transient handoff of the AI criteria from `/seap/match` to the Anunțuri SEAP feed (Group 3).
 *
 * Deliberately in-memory and single-consumption: nothing is persisted, nothing goes into the URL and nothing is
 * written to the company profile. A page refresh loses it — exactly the transient semantics of navigation state
 * (which this router version no longer exposes while a route activates). Group 4 replaces this with URL criteria.
 */
@Injectable({ providedIn: 'root' })
export class SeapCriteriaHandoffService {
  private pending: SeapAiCriteria | null = null;

  provide(criteria: SeapAiCriteria): void {
    this.pending = { cpvPrefixes: [...criteria.cpvPrefixes], counties: [...criteria.counties] };
  }

  /** Returns the pending criteria once and clears them; every later call returns null. */
  consume(): SeapAiCriteria | null {
    const criteria = this.pending;
    this.pending = null;
    return criteria;
  }
}