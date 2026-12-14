import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

// Firebase web config is public by design (security is enforced by Firestore
// rules and Auth authorized domains). Each value can be overridden per deploy
// context with a VITE_FIREBASE_* environment variable on Netlify; otherwise the
// committed firebase-applet-config.json is used.
const env = import.meta.env;
const pick = (value: string | undefined, fallback: string) =>
  value && value.trim() ? value.trim() : fallback;

export const firebaseConfig = {
  apiKey: pick(env.VITE_FIREBASE_API_KEY, appletConfig.apiKey),
  authDomain: pick(env.VITE_FIREBASE_AUTH_DOMAIN, appletConfig.authDomain),
  projectId: pick(env.VITE_FIREBASE_PROJECT_ID, appletConfig.projectId),
  storageBucket: pick(env.VITE_FIREBASE_STORAGE_BUCKET, appletConfig.storageBucket),
  messagingSenderId: pick(env.VITE_FIREBASE_MESSAGING_SENDER_ID, appletConfig.messagingSenderId),
  appId: pick(env.VITE_FIREBASE_APP_ID, appletConfig.appId),
  ...(pick(env.VITE_FIREBASE_MEASUREMENT_ID, appletConfig.measurementId)
    ? { measurementId: pick(env.VITE_FIREBASE_MEASUREMENT_ID, appletConfig.measurementId) }
    : {}),
};

const firestoreDatabaseId = pick(
  env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
  appletConfig.firestoreDatabaseId || '(default)'
);

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app, firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInAdminWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const registerAdminWithEmail = (email: string, password: string) =>
  createUserWithEmailAndPassword(auth, email, password);
export const updateUserDisplayName = (user: User, displayName: string) =>
  updateProfile(user, { displayName });
export const sendVerificationToUser = (user: User) => sendEmailVerification(user);
export const logOut = () => signOut(auth);

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error(
        'Firestore is unreachable. Check the Firebase configuration and that this domain (' +
          window.location.hostname +
          ') is allowed for the Firebase API key.'
      );
    }
  }
}

testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
