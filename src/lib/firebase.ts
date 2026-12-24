import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const PROVISIONING_APP_NAME = 'kuvend-provisioning';
let cachedProvisioningAuth: Auth | null = null;

function getProvisioningAuth(): Auth {
  if (cachedProvisioningAuth) return cachedProvisioningAuth;
  const secondaryApp = getApps().some((a) => a.name === PROVISIONING_APP_NAME)
    ? getApp(PROVISIONING_APP_NAME)
    : initializeApp(firebaseConfig, PROVISIONING_APP_NAME);
  try {
    cachedProvisioningAuth = initializeAuth(secondaryApp, {
      persistence: inMemoryPersistence,
    });
  } catch {
    cachedProvisioningAuth = getAuth(secondaryApp);
  }
  return cachedProvisioningAuth;
}

export function generateStrongPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export interface ProvisionOwnerResult {
  status: 'created' | 'already-exists' | 'failed';
  verificationSent: boolean;
  resetEmailSent: boolean;
  errorMessage?: string;
}

export async function provisionBusinessOwnerAuth(params: {
  email: string;
  password: string;
  sendVerification: boolean;
  sendResetEmail: boolean;
}): Promise<ProvisionOwnerResult> {
  const cleanEmail = params.email.trim().toLowerCase();
  const secondaryAuth = getProvisioningAuth();
  let verificationSent = false;
  let resetEmailSent = false;

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, params.password);
    if (params.sendVerification) {
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
    }
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup errors on secondary in-memory auth
    }
    if (params.sendResetEmail) {
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        resetEmailSent = true;
      } catch {
        resetEmailSent = false;
      }
    }
    return { status: 'created', verificationSent, resetEmailSent };
  } catch (err) {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup errors
    }
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      if (params.sendResetEmail) {
        try {
          await sendPasswordResetEmail(auth, cleanEmail);
          resetEmailSent = true;
        } catch {
          resetEmailSent = false;
        }
      }
      return { status: 'already-exists', verificationSent: false, resetEmailSent };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        status: 'failed',
        verificationSent: false,
        resetEmailSent: false,
        errorMessage:
          'Aktivizoni Email/Password në Firebase Console → Authentication → Sign-in method.',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        status: 'failed',
        verificationSent: false,
        resetEmailSent: false,
        errorMessage: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere.',
      };
    }
    return {
      status: 'failed',
      verificationSent: false,
      resetEmailSent: false,
      errorMessage:
        err instanceof Error ? err.message : 'Krijimi i llogarisë në Firebase Auth dështoi.',
    };
  }
}

export async function sendBusinessPasswordResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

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
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
