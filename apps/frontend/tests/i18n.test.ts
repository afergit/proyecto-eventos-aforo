import { describe, it, expect, beforeEach } from 'bun:test';
import { useI18nStore } from '../src/lib/i18n/useI18n';
import { es, en } from '../src/lib/i18n/translations';

describe('Custom Multilanguage Engine (Zero-External-APIs)', () => {
  beforeEach(() => {
    useI18nStore.getState().setLocale('es');
  });

  it('initializes with Spanish by default', () => {
    const state = useI18nStore.getState();
    expect(state.locale).toBe('es');
    expect(state.t.common.appName).toBe(es.common.appName);
    expect(state.t.nav.catalog).toBe('Catálogo de Eventos');
  });

  it('switches to English when setLocale is called', () => {
    useI18nStore.getState().setLocale('en');
    const state = useI18nStore.getState();
    expect(state.locale).toBe('en');
    expect(state.t.common.appName).toBe(en.common.appName);
    expect(state.t.nav.catalog).toBe('Event Catalog');
  });

  it('toggles seamlessly between ES and EN via toggleLocale', () => {
    expect(useI18nStore.getState().locale).toBe('es');
    useI18nStore.getState().toggleLocale();
    expect(useI18nStore.getState().locale).toBe('en');
    useI18nStore.getState().toggleLocale();
    expect(useI18nStore.getState().locale).toBe('es');
  });

  it('contains identical dictionary structures for ES and EN without missing keys', () => {
    const esKeys = Object.keys(es) as (keyof typeof es)[];
    const enKeys = Object.keys(en) as (keyof typeof en)[];

    expect(esKeys.sort()).toEqual(enKeys.sort());

    for (const section of esKeys) {
      const subEs = Object.keys(es[section]);
      const subEn = Object.keys(en[section]);
      expect(subEs.sort()).toEqual(subEn.sort());
    }
  });
});
