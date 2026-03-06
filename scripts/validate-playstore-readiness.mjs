#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const appJsonPath = path.join(root, 'app.json');
const listingPath = path.join(root, 'PLAY_STORE_LISTING_COPY.md');
const privacyPolicyPath = path.join(root, 'PRIVACY_POLICY.md');
const privacyTemplatePath = path.join(root, 'PRIVACY_POLICY_TEMPLATE.md');
const releasePlanPath = path.join(root, 'MOBILE_SHIP_PLAN.md');

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exitCode = 1;
}

function pass(msg) {
  console.log(`✅ ${msg}`);
}

if (!fs.existsSync(appJsonPath)) {
  fail('app.json missing');
  process.exit(process.exitCode || 1);
}

const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const expo = app.expo || {};
const android = expo.android || {};

if (expo.name) pass(`App name: ${expo.name}`); else fail('expo.name missing');
if (expo.version) pass(`App version: ${expo.version}`); else fail('expo.version missing');
if (android.package && /^[a-zA-Z][a-zA-Z0-9_.]+$/.test(android.package)) pass(`Android package: ${android.package}`); else fail('android.package missing/invalid');
if (Number.isInteger(android.versionCode) && android.versionCode > 0) pass(`Android versionCode: ${android.versionCode}`); else fail('android.versionCode must be positive integer');
if (android.adaptiveIcon?.foregroundImage) pass('Adaptive icon configured'); else fail('android.adaptiveIcon.foregroundImage missing');

if (fs.existsSync(listingPath)) {
  const listing = fs.readFileSync(listingPath, 'utf8');
  if (listing.toLowerCase().includes('short description')) pass('Play listing copy exists');
  else fail('PLAY_STORE_LISTING_COPY.md exists but appears incomplete');
} else {
  fail('PLAY_STORE_LISTING_COPY.md missing');
}

if (fs.existsSync(privacyPolicyPath)) {
  const pp = fs.readFileSync(privacyPolicyPath, 'utf8');
  if (/REPLACE_/i.test(pp)) {
    fail('PRIVACY_POLICY.md still has placeholders (REPLACE_*)');
  } else {
    pass('PRIVACY_POLICY.md present and placeholder-free');
  }
} else if (fs.existsSync(privacyTemplatePath)) {
  const pp = fs.readFileSync(privacyTemplatePath, 'utf8');
  if (/REPLACE_/i.test(pp)) {
    fail('Only template privacy policy found; publish-ready PRIVACY_POLICY.md missing');
  } else {
    pass('Template privacy policy has no placeholders');
  }
} else {
  fail('No privacy policy file found (PRIVACY_POLICY.md)');
}

if (fs.existsSync(releasePlanPath)) {
  pass('MOBILE_SHIP_PLAN.md present');
} else {
  fail('MOBILE_SHIP_PLAN.md missing');
}

if (process.exitCode) {
  console.error('\nPlay Store readiness checks: FAILED');
  process.exit(process.exitCode);
}

console.log('\nPlay Store readiness checks: PASS (baseline)');
