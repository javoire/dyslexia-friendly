import { debug } from './util';

export interface UserConfig {
  extensionEnabled: boolean;
  fontEnabled: boolean;
  fontSizeEnabled: boolean;
  rulerEnabled: boolean;
  paragraphShadingEnabled: boolean;
  wordHighlightEnabled: boolean;
  rulerSize: number;
  rulerColor: string;
  rulerOpacity: number;
  fontChoice: string;
  fontSize: number;
  backgroundEnabled: boolean;
  backgroundChoice: string;
  customBackgroundColor: string;
  fontColorEnabled: boolean;
  fontColor: string;
  // hostnames where the extension is disabled (per-site blacklist, RAN-21)
  disabledSites: string[];
}

export type ConfigKey = keyof UserConfig;
export type ConfigValue = UserConfig[ConfigKey];

// default user config
export const DEFAULT_CONFIG: UserConfig = {
  // inputs:
  // these are the `name="something-checkbox"` etc,
  // names need to be manually in sync...
  extensionEnabled: true,
  fontEnabled: true,
  fontSizeEnabled: true,
  rulerEnabled: true,
  paragraphShadingEnabled: true,
  wordHighlightEnabled: false,
  rulerSize: 30,
  rulerColor: '#000000',
  rulerOpacity: 0.1,
  fontChoice: 'opendyslexic',
  fontSize: 1.0,
  backgroundEnabled: false,
  backgroundChoice: 'none',
  customBackgroundColor: '#fdf6e3',
  fontColorEnabled: false,
  fontColor: '#000000',
  disabledSites: [],
};

type ConfigCallback = (config: UserConfig) => void;

export const updateChangedConfigValues = (
  config: Partial<UserConfig>,
  newConfigValues: Partial<UserConfig>,
): UserConfig => ({ ...DEFAULT_CONFIG, ...config, ...newConfigValues });

export const store = {
  update(newConfigValues: Partial<UserConfig>, callback?: ConfigCallback): void {
    store.getAll((config) => {
      const updatedConfig = updateChangedConfigValues(config, newConfigValues);
      chrome.storage.sync.set({ config: updatedConfig }, () => {
        debug('saved updated config', updatedConfig);
        callback?.(updatedConfig);
      });
    });
  },

  get(key: ConfigKey, callback: (value: ConfigValue) => void): void {
    store.getAll((config) => callback(config[key]));
  },

  getAll(callback: ConfigCallback): void {
    chrome.storage.sync.get('config', (storageData: { config?: Partial<UserConfig> }) => {
      callback({ ...DEFAULT_CONFIG, ...storageData.config });
    });
  },

  subscribe(callback: ConfigCallback): void {
    // Stored settings apply in every injected document, including ones that
    // are not the active tab, such as a Vivaldi Web Panel.
    let receivedChange = false;
    chrome.storage.sync.onChanged.addListener(({ config }) => {
      if (config) {
        receivedChange = true;
        callback({ ...DEFAULT_CONFIG, ...config.newValue });
      }
    });
    store.getAll((config) => {
      if (!receivedChange) callback(config);
    });
  },
};
