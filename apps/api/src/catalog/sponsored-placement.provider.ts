import { Injectable } from '@nestjs/common';

/** DI token for the sponsored placement hook used by public discovery. */
export const SPONSORED_PLACEMENT_PROVIDER = Symbol('SPONSORED_PLACEMENT_PROVIDER');

export type SponsoredPlacementContext = {
  query?: string;
  categorySlug?: string;
  brandSlug?: string;
  limit?: number;
};

/**
 * Phase 12 hook — the seam the Advertising Management System (Phase 22) implements.
 *
 * It returns the product ids that should be labelled/sponsored for a discovery request.
 * Until real campaigns exist the default provider returns no placements, so the public
 * marketplace never fabricates sponsored results (no fake production data).
 */
export interface SponsoredPlacementProvider {
  getSponsoredProductIds(context: SponsoredPlacementContext): Promise<string[]>;
}

@Injectable()
export class DefaultSponsoredPlacementProvider implements SponsoredPlacementProvider {
  async getSponsoredProductIds(): Promise<string[]> {
    // Phase 22 (Advertising) replaces this provider with campaign-backed placements.
    return [];
  }
}
