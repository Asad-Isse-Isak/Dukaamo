import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web exposes search discovery with facets, typeahead suggestions and sponsored labeling', () => {
  const search = fs.readFileSync(path.join(srcDir, 'app/search/page.tsx'), 'utf8');
  assert.match(search, /getDiscoveryFacets/);
  assert.match(search, /getCatalogSearchSuggestions/);
  assert.match(search, /listCatalogProducts/);
  assert.match(search, /SponsoredBadge/);
  assert.match(search, /filtersLabel/);
  assert.match(search, /suggestionsLabel/);
  assert.match(search, /setTimeout/);

  const products = fs.readFileSync(path.join(srcDir, 'app/products/page.tsx'), 'utf8');
  assert.match(products, /SponsoredBadge/);

  const chrome = fs.readFileSync(path.join(srcDir, 'components/marketplace-chrome.tsx'), 'utf8');
  assert.match(chrome, /submitSearch/);
  assert.match(chrome, /\/search\?q=/);
});
