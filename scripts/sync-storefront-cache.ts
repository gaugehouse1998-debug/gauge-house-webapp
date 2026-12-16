import fs from 'node:fs';
import path from 'node:path';
import firebaseConfig from '../firebase-applet-config.json';

type FirestoreDocument = {
  name?: string;
  fields?: Record<string, unknown>;
};

function decodeValue(value: any): any {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('referenceValue' in value) return value.referenceValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('geoPointValue' in value) {
    return {
      latitude: value.geoPointValue.latitude,
      longitude: value.geoPointValue.longitude,
    };
  }
  if ('arrayValue' in value) {
    return (value.arrayValue.values || []).map(decodeValue);
  }
  if ('mapValue' in value) {
    return decodeFields(value.mapValue.fields || {});
  }
  return null;
}

function decodeFields(fields: Record<string, unknown>): Record<string, any> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeValue(value)])
  );
}

function decodeDocument(document: FirestoreDocument): Record<string, any> {
  const id = (document.name || '').split('/').filter(Boolean).pop() || '';
  return {
    id,
    ...decodeFields((document.fields || {}) as Record<string, unknown>),
  };
}

function firestoreUrl(documentPath: string): URL {
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const endpoint =
    'https://firestore.googleapis.com/v1/projects/' +
    encodeURIComponent(projectId) +
    '/databases/' +
    encodeURIComponent(databaseId) +
    '/documents/' +
    documentPath;
  const url = new URL(endpoint);
  url.searchParams.set('key', firebaseConfig.apiKey);
  return url;
}

async function fetchCollection(collectionName: string): Promise<Record<string, any>[]> {
  const documents: Record<string, any>[] = [];
  let pageToken = '';

  do {
    const url = firestoreUrl(collectionName);
    url.searchParams.set('pageSize', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const response = await fetch(url, {
      headers: {
        Referer: 'https://gaugehouse1998-debug.github.io/gauge-house-webapp/',
        Origin: 'https://gaugehouse1998-debug.github.io',
      },
    });
    if (!response.ok) {
      const responseBody = await response.text();
      throw new Error(
        'Firestore ' + collectionName + ' read failed: ' +
        response.status + ' ' + response.statusText + ' ' + responseBody.slice(0, 600)
      );
    }

    const payload = await response.json() as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };

    documents.push(...(payload.documents || []).map(decodeDocument));
    pageToken = payload.nextPageToken || '';
  } while (pageToken);

  return documents;
}

async function fetchSettings(): Promise<Record<string, any> | null> {
  const response = await fetch(firestoreUrl('settings/general'), {
    headers: {
      Referer: 'https://gaugehouse1998-debug.github.io/gauge-house-webapp/',
      Origin: 'https://gaugehouse1998-debug.github.io',
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    const responseBody = await response.text();
    throw new Error(
      'Firestore settings read failed: ' +
      response.status + ' ' + response.statusText + ' ' + responseBody.slice(0, 600)
    );
  }
  return decodeDocument(await response.json() as FirestoreDocument);
}

async function main() {
  try {
    const [products, categories] = await Promise.all([
      fetchCollection('products'),
      fetchCollection('categories'),
    ]);
    const [banners, settings] = await Promise.all([
      fetchCollection('banners').catch((error) => {
        console.warn('Optional banner snapshot could not be refreshed:', error);
        return [];
      }),
      fetchSettings().catch((error) => {
        console.warn('Optional settings snapshot could not be refreshed:', error);
        return null;
      }),
    ]);

    // Never replace a previously generated snapshot with an accidental empty catalogue.
    if (products.length === 0) {
      throw new Error('Firestore returned zero products; keeping the previous storefront snapshot.');
    }

    const publishedProducts = products.filter((product) => product.published !== false);
    const activeCategories = categories.filter((category) => category.active !== false);
    const activeBanners = banners.filter((banner) => banner.active !== false);

    publishedProducts.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    );

    const snapshot = {
      version: 1,
      generatedAt: new Date().toISOString(),
      products: publishedProducts,
      categories: activeCategories,
      banners: activeBanners,
      settings: settings || null,
    };

    const publicDir = path.resolve(process.cwd(), 'public');
    fs.mkdirSync(publicDir, { recursive: true });
    const outputPath = path.join(publicDir, 'storefront-data.json');
    fs.writeFileSync(outputPath, JSON.stringify(snapshot), 'utf8');

    console.info(
      'Storefront cache generated: ' + products.length + ' products, ' +
      categories.length + ' categories, ' + banners.length + ' banners.'
    );
  } catch (error) {
    // Do not block normal local builds if Firestore is temporarily unavailable.
    // Visitors will still get the live Firestore subscription and their browser cache.
    console.warn('Could not refresh the static storefront cache; continuing the build.', error);
  }
}

main();
