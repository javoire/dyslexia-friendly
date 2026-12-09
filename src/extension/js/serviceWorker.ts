import { debug } from './lib/util';
import { store, UserConfig } from './lib/store';

interface RuntimeMessage {
  message: string;
  data?: UserConfig | Partial<UserConfig>;
}

function sendConfigToActiveTab(config: UserConfig): void {
  debug('notifying contentscript', config);
  chrome.tabs.query(
    { active: true, lastFocusedWindow: true },
    function (tabs: chrome.tabs.Tab[]) {
      const tab = tabs[0];
      if (!tab || !tab.id) {
        return;
      }
      chrome.tabs.sendMessage(
        tab.id,
        { message: 'applyConfigOnPage', config },
        function (response?: unknown) {
          if (response) {
            debug('contentscript OK reply');
          } else {
            debug('contentscript no reply', chrome.runtime.lastError?.message);
          }
        },
      );
    },
  );
}

// listen for messages from popup
chrome.runtime.onMessage.addListener(function (
  request: RuntimeMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) {
  switch (request.message) {
    case 'updateConfig':
      debug('updateConfig event', request.data);
      if (request.data) {
        store.update(request.data, sendResponse);
      }
      break;
    case 'getConfig':
      debug('getConfig event');
      store.getAll(sendResponse);
      break;
    case 'sendConfigToActiveTab':
      debug('sendConfigToActiveTab event');
      if (request.data) {
        sendConfigToActiveTab(request.data as UserConfig);
      }
      break;
  }
  return true; // so sendResponse can be called async
});
