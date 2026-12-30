import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app exposes search discovery with facets, typeahead suggestions and sponsored labeling', () => {
  const search = fs.readFileSync(path.join(appRoot, 'app/search.tsx'), 'utf8');
  assert.match(search, /getDiscoveryFacets/);
  assert.match(search, /getCatalogSearchSuggestions/);
  assert.match(search, /listCatalogProducts/);
  assert.match(search, /MobileSponsoredBadge/);
  assert.match(search, /filtersLabel|suggestionsLabel/);
  assert.match(search, /setTimeout/);

  const products = fs.readFileSync(path.join(appRoot, 'app/products.tsx'), 'utf8');
  assert.match(products, /MobileSponsoredBadge/);
  assert.match(products, /\/search/);
});
