import test from 'node:test';
import assert from 'node:assert/strict';
import { branchMapUrl, distanceKm, hasCoordinates, isGoogleMapsUrl } from '../src/lib/branch-location.mjs';

test('distance handles missing coordinates, zero, identical and antipodal points', () => {
  assert.equal(hasCoordinates(null, null), false);
  assert.equal(hasCoordinates('14', '100'), false);
  assert.equal(hasCoordinates(0, 0), true);
  assert.equal(hasCoordinates(91, 100), false);
  assert.equal(hasCoordinates(NaN, 100), false);
  assert.equal(distanceKm(0, 0, 0, 0), 0);
  assert.ok(Math.abs(distanceKm(0, 0, 0, 1) - 111.195) < 0.001);
  assert.ok(Math.abs(distanceKm(0, 0, 0, 180) - Math.PI * 6371.0088) < 0.001);
  assert.equal(distanceKm(0, 0, 91, 0), null);
});

test('map URLs reject unsafe/non-Maps URLs and use only known coordinates as fallback', () => {
  for (const url of ['javascript:alert(1)', 'http://maps.google.com', 'https://google.com.evil.example/maps', 'https://www.google.com/redirect', 'https://evil@maps.app.goo.gl/a']) assert.equal(isGoogleMapsUrl(url), false);
  assert.equal(isGoogleMapsUrl('https://maps.app.goo.gl/example'), true);
  assert.equal(isGoogleMapsUrl('https://www.google.com/maps?query=7-Eleven'), true);
  assert.equal(branchMapUrl({}), null);
  assert.equal(branchMapUrl({ latitude: 14.5, longitude: 100.9 }), 'https://www.google.com/maps/search/?api=1&query=14.5%2C100.9');
  assert.equal(branchMapUrl({ googleMapsUrl: 'javascript:alert(1)' }), null);
});
