import { describe, expect, it } from 'vitest';
import { isBackendConfigured, isFirebaseConfigured, type AppConfig } from '../config';

const base: AppConfig = {
  apiBaseUrl: '',
  assignmentsUrl: '',
  firebase: { apiKey: '', authDomain: '', projectId: '', appId: '' },
};

describe('config guards', () => {
  it('reports firebase as unconfigured when empty', () => {
    expect(isFirebaseConfigured(base)).toBe(false);
  });

  it('reports firebase as configured when the public web keys are present', () => {
    expect(
      isFirebaseConfigured({
        ...base,
        firebase: { apiKey: 'k', authDomain: 'a.firebaseapp.com', projectId: 'p', appId: 'x' },
      }),
    ).toBe(true);
  });

  it('reports backend configuration correctly', () => {
    expect(isBackendConfigured(base)).toBe(false);
    expect(isBackendConfigured({ ...base, apiBaseUrl: 'https://api.example.com' })).toBe(true);
  });
});
