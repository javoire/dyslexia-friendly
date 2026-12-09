import { DEFAULT_CONFIG, store, updateChangedConfigValues } from '../store';
import { describe, expect, jest, test } from '@jest/globals';

describe('store', () => {
  test('getAll() supplies defaults without writing them on a fresh profile', () => {
    const set = jest.fn();
    global.chrome = {
      storage: {
        sync: {
          get: function (key, fn) {
            fn({});
          },
          set,
        },
      },
    };
    const onConfig = jest.fn();
    store.getAll(onConfig);
    expect(onConfig).toHaveBeenCalledWith(DEFAULT_CONFIG);
    expect(set).not.toHaveBeenCalled();
  });
  test('getAll() uses saved settings and fills missing fields without rewriting storage', () => {
    const mockConfig = {
      fontChoice: 'comicsans',
      fontSize: 1.3,
      backgroundEnabled: true,
      backgroundChoice: 'cream',
      rulerEnabled: false,
    };
    const set = jest.fn();
    global.chrome = {
      storage: {
        sync: {
          get: function (key, fn) {
            fn({ config: mockConfig });
          },
          set,
        },
      },
    };
    const onConfig = jest.fn();
    store.getAll(onConfig);
    expect(onConfig).toHaveBeenCalledWith({ ...DEFAULT_CONFIG, ...mockConfig });
    expect(set).not.toHaveBeenCalled();
  });
  test('get() returns the value', (done) => {
    const mockConfig = { rulerEnabled: false };
    global.chrome = {
      storage: {
        sync: {
          get: function (key, fn) {
            fn({ config: { ...mockConfig } });
          },
        },
      },
    };
    store.get('rulerEnabled', function (value) {
      try {
        expect(value).toBe(false);
        done();
      } catch (error) {
        done(error);
      }
    });
  });
  test('update() returns updated config', (done) => {
    const mockConfig = { rulerEnabled: false };
    const mockNewConfigValues = { fontChoice: 'opendyslexicalta' };
    const mockUpdatedConfig = { ...DEFAULT_CONFIG, ...mockConfig, ...mockNewConfigValues };
    global.chrome = {
      storage: {
        sync: {
          get: function (key, fn) {
            fn({ config: { ...mockConfig } });
          },
          set: function (obj, fn) {
            fn();
          },
        },
      },
    };
    store.update(mockNewConfigValues, function (config) {
      try {
        expect(config).toEqual(mockUpdatedConfig);
        done();
      } catch (error) {
        done(error);
      }
    });
  });
  test('updateChangedConfigValues preserves fields absent from a partial update', () => {
    const storedConfig = {
      extensionEnabled: true,
      fontChoice: 'opendyslexic',
      fontEnabled: false,
      backgroundEnabled: true,
      backgroundChoice: 'cream',
    };

    const newConfigValues = {
      fontChoice: 'comicsans',
      fontEnabled: true,
      backgroundChoice: 'softblue',
    };

    const updatedConfig = {
      ...DEFAULT_CONFIG,
      extensionEnabled: true,
      fontChoice: 'comicsans',
      fontEnabled: true,
      backgroundEnabled: true,
      backgroundChoice: 'softblue',
    };

    expect(updateChangedConfigValues(storedConfig, newConfigValues)).toEqual(
      updatedConfig,
    );
  });

  // A newly injected page must honor an explicitly disabled ruler.
  test('subscribe() primes the callback with stored config, not defaults', (done) => {
    const storedConfig = { ...DEFAULT_CONFIG, rulerEnabled: false };
    global.chrome = {
      storage: {
        sync: {
          onChanged: { addListener() {} },
          get: function (key, fn) {
            fn({ config: { ...storedConfig } });
          },
        },
      },
    };
    store.subscribe(function (config) {
      try {
        expect(config).toEqual(storedConfig);
        expect(config.rulerEnabled).toBe(false);
        done();
      } catch (error) {
        done(error);
      }
    });
  });

  test('default config includes background options', () => {
    expect(DEFAULT_CONFIG.backgroundEnabled).toBe(false);
    expect(DEFAULT_CONFIG.backgroundChoice).toBe('none');
    expect(DEFAULT_CONFIG.customBackgroundColor).toBe('#fdf6e3');
  });

  test('updates custom background color', () => {
    const storedConfig = { ...DEFAULT_CONFIG };
    const newConfigValues = {
      backgroundChoice: 'custom',
      customBackgroundColor: '#ffcc00',
    };
    const result = updateChangedConfigValues(storedConfig, newConfigValues);
    expect(result.backgroundChoice).toBe('custom');
    expect(result.customBackgroundColor).toBe('#ffcc00');
  });

  test('default config includes font color options', () => {
    expect(DEFAULT_CONFIG.fontColorEnabled).toBe(false);
    expect(DEFAULT_CONFIG.fontColor).toBe('#000000');
  });

  test('updates font color', () => {
    const storedConfig = { ...DEFAULT_CONFIG };
    const newConfigValues = {
      fontColorEnabled: true,
      fontColor: '#cc0033',
    };
    const result = updateChangedConfigValues(storedConfig, newConfigValues);
    expect(result.fontColorEnabled).toBe(true);
    expect(result.fontColor).toBe('#cc0033');
  });

  // RAN-21: per-site blacklist
  test('default config includes an empty disabledSites array', () => {
    expect(DEFAULT_CONFIG.disabledSites).toEqual([]);
  });

  test('disabledSites survives a partial settings update', () => {
    const storedConfig = {
      ...DEFAULT_CONFIG,
      disabledSites: ['example.com'],
    };
    // A boolean-only update preserves the array.
    const result = updateChangedConfigValues(storedConfig, {
      fontEnabled: true,
    });
    expect(result.disabledSites).toEqual(['example.com']);
  });

  test('updateChangedConfigValues can write disabledSites', () => {
    const storedConfig = { ...DEFAULT_CONFIG };
    const result = updateChangedConfigValues(storedConfig, {
      disabledSites: ['127.0.0.1', 'foo.test'],
    });
    expect(result.disabledSites).toEqual(['127.0.0.1', 'foo.test']);
  });

  // RAN-21: flipping an unrelated switch goes through the form-submit path,
  // i.e. updateChangedConfigValues(storedConfig, formToConfig(form)). The
  // form payload has NO disabledSites key (and, after the util fix, no stray
  // '' key), so the previously-stored array must survive that round-trip.
  test('form-submit path preserves stored disabledSites', () => {
    const storedConfig = {
      ...DEFAULT_CONFIG,
      disabledSites: ['example.com'],
    };
    // payload mimics formToConfig output for flipping the font switch off:
    // booleans present, but no disabledSites key.
    const formPayload = {
      extensionEnabled: true,
      fontEnabled: false,
      paragraphShadingEnabled: false,
      fontSizeEnabled: true,
      rulerEnabled: true,
      backgroundEnabled: false,
      fontChoice: 'opendyslexic',
    };
    const result = updateChangedConfigValues(storedConfig, formPayload);
    expect(result.disabledSites).toEqual(['example.com']);
    expect(result.fontEnabled).toBe(false);
    expect(result.paragraphShadingEnabled).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(result, '')).toBe(false);
  });

  test('supports all background color options', () => {
    const supportedBackgrounds = ['none', 'classic', 'cream', 'softblue', 'paleyellow', 'custom'];
    
    // Test that updateChangedConfigValues works with all background options
    supportedBackgrounds.forEach(background => {
      const storedConfig = { ...DEFAULT_CONFIG };
      const newConfigValues = { backgroundChoice: background };
      const result = updateChangedConfigValues(storedConfig, newConfigValues);
      expect(result.backgroundChoice).toBe(background);
    });
  });
});
