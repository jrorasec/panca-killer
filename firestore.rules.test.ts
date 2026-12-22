import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import fs from 'fs';

const PROJECT_ID = 'panca-killer-rules-test';
let testEnv: RulesTestEnvironment;

async function setup() {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });
}

async function seedVerifiedUser(uid: string, email = 'user@example.com') {
  const ctx = testEnv.authenticatedContext(uid, { email, email_verified: true });
  await assertSucceeds(
    setDoc(doc(ctx.firestore(), 'users', uid), {
      id: uid,
      name: 'Teste',
      email,
      authMethod: 'google',
      onboardingCompleted: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  return ctx.firestore();
}

export async function runDirtyDozenSuite() {
  await setup();
  try {
    const dbA = await seedVerifiedUser('uid_a', 'a@example.com');
    const dbB = await seedVerifiedUser('uid_b', 'b@example.com');
    const dbUnverified = testEnv.authenticatedContext('uid_u', {
      email: 'u@example.com',
      email_verified: false,
    }).firestore();

    // Seed valid program, reviewed week, and review for uid_a
    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'uid_a', 'programs', 'prg_1'), {
        id: 'prg_1',
        userId: 'uid_a',
        startDate: '2026-12-21',
        availableDays: ['mon', 'wed', 'fri'],
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'uid_a', 'programWeeks', 'wk_1'), {
        id: 'wk_1',
        userId: 'uid_a',
        programId: 'prg_1',
        weekNumber: 1,
        startDate: '2026-12-21',
        endDate: '2026-12-27',
        reviewStatus: 'reviewed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'uid_a', 'weeklyReviews', 'rev_1'), {
        id: 'rev_1',
        userId: 'uid_a',
        programWeekId: 'wk_1',
        status: 'confirmed',
        confirmedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 1. Cross-tenant GET
    await assertFails(getDoc(doc(dbB, 'users', 'uid_a')));

    // 2. Cross-tenant LIST
    await assertFails(
      getDocs(query(collection(dbB, 'users', 'uid_a', 'workoutSessions'), where('userId', '==', 'uid_a')))
    );

    // 3. Identity spoofing on CREATE
    await assertFails(
      setDoc(doc(dbA, 'users', 'uid_a', 'programs', 'prg_spoof'), {
        id: 'prg_spoof',
        userId: 'uid_b',
        startDate: '2026-12-21',
        availableDays: ['mon'],
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 4. Unverified email spoofing
    await assertFails(
      setDoc(doc(dbUnverified, 'users', 'uid_u'), {
        id: 'uid_u',
        name: 'Fake',
        email: 'u@example.com',
        authMethod: 'google',
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 5. Shadow field injection
    await assertFails(
      setDoc(doc(dbUnverified, 'users', 'uid_shadow'), {
        id: 'uid_shadow',
        name: 'Shadow',
        email: 's@example.com',
        authMethod: 'google',
        onboardingCompleted: false,
        isAdmin: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 6. ID Poisoning (>128 chars / invalid chars)
    const badId = `bad$!_${'x'.repeat(140)}`;
    await assertFails(
      setDoc(doc(dbA, 'users', 'uid_a', 'exerciseLogs', badId), {
        id: badId,
        userId: 'uid_a',
        sessionExerciseId: 'se_1',
        actualQuantity: 10,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 7. Timestamp forgery
    await assertFails(
      setDoc(doc(dbA, 'users', 'uid_a', 'exerciseLogs', 'log_backdated'), {
        id: 'log_backdated',
        userId: 'uid_a',
        sessionExerciseId: 'se_1',
        actualQuantity: 10,
        createdAt: new Date('2020-01-01T00:00:00Z'),
        updatedAt: new Date('2020-01-01T00:00:00Z'),
      })
    );

    // 8. Immutable field mutation
    await assertFails(
      updateDoc(doc(dbA, 'users', 'uid_a', 'programs', 'prg_1'), {
        userId: 'uid_b',
        updatedAt: serverTimestamp(),
      })
    );

    // 9. Terminal state violation (reviewed ProgramWeek)
    await assertFails(
      updateDoc(doc(dbA, 'users', 'uid_a', 'programWeeks', 'wk_1'), {
        reviewStatus: 'open',
        updatedAt: serverTimestamp(),
      })
    );

    // 10. Immutable record tampering (WeeklyReview)
    await assertFails(deleteDoc(doc(dbA, 'users', 'uid_a', 'weeklyReviews', 'rev_1')));

    // 11. Value poisoning (huge string)
    await assertFails(
      setDoc(doc(dbA, 'users', 'uid_a', 'weeklyReviewItems', 'rvi_huge'), {
        id: 'rvi_huge',
        userId: 'uid_a',
        weeklyReviewId: 'rev_1',
        routineExerciseId: 're_1',
        previousTarget: 10,
        suggestedTarget: 12,
        confirmedTarget: 12,
        effort: 'easy',
        action: 'increment',
        recommendationReason: 'A'.repeat(2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 12. Array overflow (8 items / invalid day)
    await assertFails(
      updateDoc(doc(dbA, 'users', 'uid_a', 'programs', 'prg_1'), {
        availableDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'funday'],
        updatedAt: serverTimestamp(),
      })
    );
  } finally {
    await testEnv.cleanup();
  }
}
