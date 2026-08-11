import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function getFirebaseConfigProjectId() {
  if (!process.env.FIREBASE_CONFIG) {
    return undefined;
  }

  try {
    const config = JSON.parse(process.env.FIREBASE_CONFIG) as {
      projectId?: string;
      project_id?: string;
    };

    return config.projectId || config.project_id;
  } catch {
    return undefined;
  }
}

const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  process.env.GCLOUD_PROJECT ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  getFirebaseConfigProjectId();
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

export function isFirebaseAdminConfigured() {
  return Boolean(projectId);
}

export function getAdminDb() {
  if (!projectId) {
    return null;
  }

  if (!getApps().length) {
    const credential =
      clientEmail && privateKey
        ? cert({
            projectId,
            clientEmail,
            privateKey,
          })
        : applicationDefault();

    initializeApp({
      credential,
      projectId,
    });
  }

  return getFirestore();
}

export function getAdminAuth() {
  if (!getAdminDb()) {
    return null;
  }

  return getAuth();
}
