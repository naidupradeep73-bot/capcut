import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('DRAFT_firestore.rules', 'utf8');

test('Dirty Dozen security invariants are enforced in Firestore rules', () => {
  // 1. Default deny catch-all
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  // 2. Shadow field prevention (hasOnly)
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  // 3. Identity integrity checks
  assert.match(rulesContent, /incoming\(\)\.ownerId == request\.auth\.uid/);
  // 4. Path variable hardening
  assert.match(rulesContent, /isValidId\(projectId\)/);
  // 5. No blanket allow list: if isSignedIn()
  assert.doesNotMatch(rulesContent, /allow list:\s*if isSignedIn\(\);/);
  // 6. Email verified enforcement
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  // 7. PII isolation
  assert.match(rulesContent, /match \/private\/\{docId\}/);
  // 8. Immutable fields
  assert.match(rulesContent, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  // 9. Server timestamp enforcement
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
  // 10. Creator cannot self-approve templates
  assert.match(rulesContent, /incoming\(\)\.status == 'pending' \|\| isAdmin\(\)/);
  // 11. Bounded list sizes
  assert.match(rulesContent, /data\.clips\.size\(\) <= 250/);
  // 12. Master gate on subcollections
  assert.match(rulesContent, /isProjectMember\(projectId\)/);
});
