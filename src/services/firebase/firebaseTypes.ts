/**
 * Minimal typed driver contract for Firebase Auth & Cloud Firestore.
 * Avoids hard-requiring `firebase` until `npx expo install firebase` is run
 * so Expo Go & Jest stay green while keeping 100% strict TypeScript typing.
 */

export interface FirebaseAuthUser {
  uid: string;
  isAnonymous: boolean;
  email: string | null;
  phoneNumber: string | null;
  displayName: string | null;
}

export interface FirebaseAuthDriver {
  getCurrentUser(): FirebaseAuthUser | null;
  waitForAuthReady?(): Promise<void>;
  onAuthStateChanged?(listener: (user: FirebaseAuthUser | null) => void): () => void;
  signInAnonymously(): Promise<FirebaseAuthUser>;
  signInWithGoogleIdToken(idToken: string): Promise<FirebaseAuthUser>;
  getIdToken(forceRefresh?: boolean): Promise<string | null>;
  deleteCurrentUser(): Promise<void>;
  signOut(): Promise<void>;
}

export interface FirestoreDriver {
  getDoc<T extends Record<string, unknown>>(path: string): Promise<T | null>;
  setDoc(path: string, data: Record<string, unknown>, merge?: boolean): Promise<void>;
  deleteDoc(path: string): Promise<void>;
  queryCollection<T extends Record<string, unknown>>(
    collectionPath: string,
    filters?: Array<{ field: string; op: '==' | '!='; value: unknown }>,
  ): Promise<Array<{ id: string; data: T }>>;
  onDocSnapshot<T extends Record<string, unknown>>(
    path: string,
    callback: (data: T | null) => void,
  ): () => void;
}

export interface FirebaseClientBundle {
  auth: FirebaseAuthDriver;
  firestore: FirestoreDriver;
}
