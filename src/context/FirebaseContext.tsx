import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../firebase.ts';
import {
  ensureAdminDocIfEligible,
  fetchFleetSnapshotFromFirestore,
  isBootstrapAdminEmail,
  syncFleetSnapshotToFirestore,
} from '../services/firestoreSync.ts';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdminUser: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  connectGoogleSync: () => Promise<boolean>;
  disconnectGoogleSync: () => Promise<void>;
  syncFleetToCloud: (expressToken?: string) => Promise<{
    syncedPartners: number;
    syncedOperators: number;
    syncedMachines: number;
  } | null>;
  restoreFleetFromCloud: (expressToken?: string) => Promise<{
    restoredPartners: number;
    restoredOperators: number;
    restoredMachines: number;
  } | null>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const isAdminUser = Boolean(user?.emailVerified && isBootstrapAdminEmail(user?.email));

  const syncFleetToCloud = useCallback(async (explicitToken?: string) => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return null;
    }

    const token =
      explicitToken ||
      localStorage.getItem('krishnova_admin_token') ||
      localStorage.getItem('krishnova_partner_token') ||
      '';
    if (!token) {
      return null;
    }

    setSyncing(true);
    setSyncError(null);
    try {
      const exportRes = await fetch('/api/sync/export-fleet', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!exportRes.ok) {
        return null;
      }
      const snapshot = await exportRes.json();
      if (!snapshot.success) return null;

      const res = await syncFleetSnapshotToFirestore(snapshot);
      setLastSyncedAt(new Date().toISOString());
      return {
        syncedPartners: res.syncedPartners,
        syncedOperators: res.syncedOperators,
        syncedMachines: res.syncedMachines,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed';
      setSyncError(msg);
      return null;
    } finally {
      setSyncing(false);
    }
  }, []);

  const restoreFleetFromCloud = useCallback(async (explicitToken?: string) => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return null;
    }

    setSyncing(true);
    setSyncError(null);
    try {
      const snapshot = await fetchFleetSnapshotFromFirestore();
      if (
        snapshot.partners.length === 0 &&
        snapshot.operators.length === 0 &&
        snapshot.partnerMachines.length === 0
      ) {
        return { restoredPartners: 0, restoredOperators: 0, restoredMachines: 0 };
      }

      const idToken = await current.getIdToken();
      const expressToken =
        explicitToken ||
        localStorage.getItem('krishnova_admin_token') ||
        localStorage.getItem('krishnova_partner_token') ||
        '';

      const res = await fetch('/api/sync/restore-fleet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(expressToken ? { Authorization: `Bearer ${expressToken}` } : {}),
          'X-Firebase-Id-Token': idToken,
        },
        body: JSON.stringify(snapshot),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Restore failed');
      }
      setLastSyncedAt(new Date().toISOString());
      return {
        restoredPartners: Number(data.restoredPartners) || 0,
        restoredOperators: Number(data.restoredOperators) || 0,
        restoredMachines: Number(data.restoredMachines) || 0,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud restore failed';
      setSyncError(msg);
      return null;
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        try {
          if (isBootstrapAdminEmail(nextUser.email)) {
            await ensureAdminDocIfEligible();
          }
          await restoreFleetFromCloud();
        } catch (err) {
          console.error('Firebase startup restore error:', err);
        }
      }
    });
    return () => unsub();
  }, [restoreFleetFromCloud]);

  const connectGoogleSync = useCallback(async () => {
    setSyncError(null);
    try {
      const cred = await signInWithGoogle();
      if (!cred.user.emailVerified) {
        setSyncError('Verified Google email is required for Cloud Sync.');
        return false;
      }
      if (isBootstrapAdminEmail(cred.user.email)) {
        await ensureAdminDocIfEligible();
      }
      await restoreFleetFromCloud();
      await syncFleetToCloud();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In canceled or failed';
      setSyncError(msg);
      return false;
    }
  }, [restoreFleetFromCloud, syncFleetToCloud]);

  const disconnectGoogleSync = useCallback(async () => {
    await logOutFirebase();
    setSyncError(null);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdminUser,
        syncing,
        lastSyncedAt,
        syncError,
        connectGoogleSync,
        disconnectGoogleSync,
        syncFleetToCloud,
        restoreFleetFromCloud,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebaseSync(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseSync must be used inside FirebaseProvider');
  }
  return ctx;
}
