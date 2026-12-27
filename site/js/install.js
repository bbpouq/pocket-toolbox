// How to put the app on a phone's or computer's screen. Menu names were checked against
// Apple's and Google's help pages in December 2026; browsers do move them.
import { L } from './tools/kit.js';

/** A step with a picture of the button to look for. */
const icon = (name, en, zh) => ({ ...L(en, zh), icon: name });
const finish = L('Open the new icon once while you’re online, and wait for “Saved offline” at the top. After that it works with no connection.', '联网时先打开一次新图标，等顶部显示“已离线保存”。之后断网也能使用。');

export const guides = {
  ios: {
    name: L('iPhone or iPad', 'iPhone 或 iPad'),
    steps: [
      L('Open this page in Safari.', '在 Safari 浏览器中打开本页面。'),
      icon('share', 'Tap the page menu button next to the address, then Share. If you see the Share button (a square with an arrow pointing up) right away, tap that.', '轻点地址旁的页面菜单按钮，再轻点“共享”。如果直接看到共享按钮（方框加向上箭头），轻点它即可。'),
      icon('plus', 'Scroll down and tap Add to Home Screen.', '向下滚动，轻点“添加到主屏幕”。'),
      L('Keep Open as Web App switched on, then tap Add.', '保持“作为网页 App 打开”为开启状态，然后轻点“添加”。'),
      finish,
    ],
    notes: [L('No Add to Home Screen in the list? Scroll to the bottom, tap Edit Actions and add it.', '列表中没有“添加到主屏幕”？滚动到底部，轻点“编辑操作”进行添加。'),
      L('Opened this from a link inside another app, such as WeChat? Open it in Safari first.', '如果是在微信等 App 内打开的，请先改用 Safari 浏览器打开。')],
  },
  android: {
    name: L('Android', '安卓'),
    steps: [
      L('Open this page in Chrome.', '在 Chrome 中打开本页面。'),
      icon('dots', 'Tap More (the three dots by the address bar).', '点按地址栏旁的“更多”（三个点）。'),
      L('Tap Install and create shortcut, then Install. Older versions call it Add to Home screen.', '点按“安装并创建快捷方式”，再点按“安装”。旧版本中名为“添加到主屏幕”。'),
      finish,
    ],
    notes: [L('Opened this from a link inside another app, such as WeChat? Open it in Chrome first.', '如果是在微信等应用内打开的，请先改用 Chrome 打开。')],
  },
  mac: {
    name: L('Mac', 'Mac'),
    steps: [
      L('Open this page in Safari.', '在 Safari 浏览器中打开本页面。'),
      L('In the menu bar, choose File > Add to Dock.', '在菜单栏选取“文件”>“添加到程序坞”。'),
      L('Click Add.', '点按“添加”。'),
      finish,
    ],
    notes: [L('Safari needs macOS Sonoma 14 or later for this. If you use Chrome, follow the Windows steps instead.', '此功能需要 macOS Sonoma 14 或更高版本。如果使用 Chrome，请参照 Windows 的步骤。')],
  },
  windows: {
    name: L('Windows', 'Windows'),
    steps: [
      L('Open this page in Chrome or Edge.', '在 Chrome 或 Edge 中打开本页面。'),
      icon('download', 'Click the install icon at the right end of the address bar.', '点击地址栏右端的安装图标。'),
      L('Click Install.', '点击“安装”。'),
      finish,
    ],
    notes: [L('No icon in Chrome? Click More (the three dots), then Cast, save, and share, then Install page as app.', 'Chrome 中没有该图标？点击“更多”（三个点），选择“投放、保存和分享”，再选择“将网页安装为应用”。')],
  },
};

/** The guide that fits this device: a key of guides. */
export function detectDevice({ userAgent, maxTouchPoints } = navigator) {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  // iPads introduce themselves as Macs, but Macs have no touchscreen.
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? 'ios' : 'mac';
  return /Android/.test(userAgent) ? 'android' : 'windows';
}

/**
 * Tells whether the app is installed, and whether the browser will install it on request.
 * Returns { installed, offer }: offer is a function that opens the browser's own prompt, or null.
 */
export function watchInstall(onChange) {
  const status = { installed: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, offer: null };
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    // Each event can be used only once.
    status.offer = () => { status.offer = null; event.prompt(); onChange(); };
    onChange();
  });
  addEventListener('appinstalled', () => { Object.assign(status, { installed: true, offer: null }); onChange(); });
  return status;
}
